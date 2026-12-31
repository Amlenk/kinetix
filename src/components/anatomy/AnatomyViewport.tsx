import { memo, useCallback, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react';
import { FIGURE_HEIGHT, FIGURE_WIDTH, FIGURES, type FigureLayer, type MuscleShape } from '../../data/figure';
import { muscleById } from '../../data/muscles';
import type { MuscleId } from '../../data/types';
import { BANDS, bandOf, formatSets, type Volume } from '../../lib/training';
import { clamp } from '../../lib/units';

/**
 * The only file that knows how the body is drawn.
 *
 * To swap in a Three.js .glb model, replace this component and keep the props
 * and the handle. Map mesh names to MuscleId, call onSelect from a raycast,
 * and project the selected mesh's center to client coordinates in anchor().
 * No other file, and no state, has to change.
 */
export interface AnatomyViewportProps {
  view: 'front' | 'side' | 'back';
  selected: MuscleId;
  /** Helper muscles, drawn in amber while an exercise is open. */
  secondary: MuscleId[];
  /** Weekly sets per muscle. When present, the figure becomes a heatmap. */
  heat: Volume | null;
  dimLower: boolean;
  /** Fades everything not involved in the open exercise. */
  focus: boolean;
  zoom: number;
  onSelect: (muscle: MuscleId) => void;
  onHover: (muscle: MuscleId | null) => void;
  ref?: Ref<AnatomyHandle>;
}
export interface AnatomyHandle {
  /** Center of the selected muscle in client pixels, or null when it is hidden. */
  anchor: () => { x: number; y: number } | null;
}

type Paint = 'base' | 'hover' | 'selected' | 'secondary' | 'inert' | 'none' | 'low' | 'solid' | 'high';
const PAINT: Record<Paint, [light: string, mid: string, dark: string]> = {
  base: ['#b2333a', '#8b1e24', '#5a1115'],
  hover: ['#e2565a', '#bf3338', '#7d1b20'],
  selected: ['#ff9187', '#ff4d4d', '#c22b2f'],
  secondary: ['#ffd491', '#e0a33a', '#94631a'],
  inert: ['#5b2a2c', '#43201f', '#2b1414'],
  none: [BANDS.none.light, BANDS.none.color, BANDS.none.dark],
  low: [BANDS.low.light, BANDS.low.color, BANDS.low.dark],
  solid: [BANDS.solid.light, BANDS.solid.color, BANDS.solid.dark],
  high: [BANDS.high.light, BANDS.high.color, BANDS.high.dark],
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Alternating light and dark strands, about 2.6 units apart, bowed to follow the belly of the muscle. */
function fiberPaths({ fibers, bow = 0 }: MuscleShape): { light: string; dark: string } | null {
  if (!fibers) return null;
  const [ax0, ay0, ax1, ay1, bx0, by0, bx1, by1] = fibers;
  const count = Math.max(3, Math.round(Math.max(Math.hypot(ax1 - ax0, ay1 - ay0), Math.hypot(bx1 - bx0, by1 - by0)) / 2.6));
  let light = '';
  let dark = '';
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const [x0, y0, x1, y1] = [mix(ax0, ax1, t), mix(ay0, ay1, t), mix(bx0, bx1, t), mix(by0, by1, t)];
    const d = `M${x0.toFixed(1)} ${y0.toFixed(1)}Q${((x0 + x1) / 2 - (y1 - y0) * bow).toFixed(1)} ${((y0 + y1) / 2 + (x1 - x0) * bow).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    if (i % 2) dark += d;
    else light += d;
  }
  return { light, dark };
}

const Shape = memo(function Shape({ shape, id, paint }: { shape: MuscleShape; id: string; paint: Paint }) {
  const fibers = useMemo(() => fiberPaths(shape), [shape]);
  return (
    <>
      <path d={shape.d} fill={`url(#paint-${paint})`} />
      {fibers && (
        <g clipPath={`url(#${id})`} fill="none" strokeWidth="0.8" pointerEvents="none">
          <path d={fibers.light} stroke="#fff" strokeOpacity="0.16" />
          <path d={fibers.dark} stroke="#000" strokeOpacity="0.34" />
        </g>
      )}
      <path d={shape.d} fill="none" stroke="#0e0506" strokeWidth="1.1" pointerEvents="none" />
    </>
  );
});

const Mirror = ({ on, children }: { on: boolean; children: React.ReactNode }) => (
  <>
    {children}
    {on && <g transform={`translate(${FIGURE_WIDTH} 0) scale(-1 1)`}>{children}</g>}
  </>
);

export function AnatomyViewport({ view, selected, secondary, heat, dimLower, focus, zoom, onSelect, onHover, ref }: AnatomyViewportProps) {
  const svg = useRef<SVGSVGElement>(null);
  const [hovered, setHovered] = useState<MuscleId | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; from: { x: number; y: number }; moved: boolean } | null>(null);
  const figure = FIGURES[view];

  useImperativeHandle(ref, () => ({
    anchor: () => {
      const shapes = [...(svg.current?.querySelectorAll<SVGPathElement>(`[data-muscle="${selected}"] [data-shape]`) ?? [])];
      if (!shapes.length) return null;
      const boxes = shapes.map((s) => s.getBoundingClientRect());
      // Point at the biggest part on the side nearest the panel.
      const right = Math.max(...boxes.map((b) => b.x + b.width / 2));
      const middle = svg.current!.getBoundingClientRect();
      const near = boxes.filter((b) => b.x + b.width / 2 >= Math.min(right, middle.x + middle.width / 2) - 1);
      const best = (near.length ? near : boxes).reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
      const center = { x: best.x + best.width / 2, y: best.y + best.height / 2 };
      // Another part can cover the center (the arm does, from the side), so use the nearest spot that shows.
      const shows = (p: { x: number; y: number }) => {
        const top = document.elementFromPoint(p.x, p.y);
        return !top || !svg.current!.contains(top) || top.closest('[data-muscle]')?.getAttribute('data-muscle') === selected;
      };
      if (shows(center)) return center;
      const spots: { x: number; y: number }[] = [];
      for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) spots.push({ x: best.x + (best.width * i) / 16, y: best.y + (best.height * j) / 16 });
      const far = (p: { x: number; y: number }) => Math.hypot(p.x - center.x, p.y - center.y);
      return spots.sort((a, b) => far(a) - far(b)).find(shows) ?? center;
    },
  }), [selected]);

  const hover = useCallback((m: MuscleId | null) => {
    setHovered(m);
    onHover(m);
  }, [onHover]);

  const paintFor = (muscle: MuscleId | null): Paint => {
    if (!muscle) return heat ? 'none' : 'inert';
    if (heat) return bandOf(heat[muscle]);
    if (muscle === selected) return 'selected';
    if (secondary.includes(muscle)) return 'secondary';
    return muscle === hovered ? 'hover' : 'base';
  };
  const fade = (muscle: MuscleId | null, lower: boolean) => {
    if (dimLower && lower) return 0.14;
    if (focus && !heat && muscle !== selected && !(muscle && secondary.includes(muscle))) return 0.42;
    return 1;
  };

  const limit = (zoom - 1) * 180;
  const offset = zoom === 1 ? { x: 0, y: 0 } : { x: clamp(pan.x, -limit, limit), y: clamp(pan.y, -limit * 1.6, limit * 1.6) };

  const onPointerDown = (e: PointerEvent) => {
    if (zoom === 1) return;
    drag.current = { x: e.clientX, y: e.clientY, from: offset, moved: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) (e.currentTarget as Element).setPointerCapture(e.pointerId);
    d.moved = true;
    setPan({ x: d.from.x + dx, y: d.from.y + dy });
  };
  const endDrag = () => {
    // Cleared after the click event, so a drag never also selects a muscle.
    setTimeout(() => (drag.current = null), 0);
  };
  const pick = (muscle: MuscleId) => {
    if (!drag.current?.moved) onSelect(muscle);
  };

  return (
    <div
      className={`absolute inset-0 overflow-hidden ${zoom > 1 ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <svg
        ref={svg}
        viewBox={`0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}`}
        role="group"
        aria-label={`Muscular figure, ${view} view`}
        className="mx-auto block h-full w-full transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`, transitionDuration: drag.current?.moved ? '0ms' : undefined }}
      >
        <defs>
          {(Object.keys(PAINT) as Paint[]).map((p) => (
            <radialGradient key={p} id={`paint-${p}`} cx="0.45" cy="0.38" r="0.78">
              <stop offset="0" stopColor={PAINT[p][0]} />
              <stop offset="0.55" stopColor={PAINT[p][1]} />
              <stop offset="1" stopColor={PAINT[p][2]} />
            </radialGradient>
          ))}
          <linearGradient id="paint-body" x1="0" x2="1" y1="0" y2="0.3">
            <stop offset="0" stopColor="#303035" />
            <stop offset="1" stopColor="#1f1f23" />
          </linearGradient>
          <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="11" /></filter>
          <radialGradient id="ground"><stop offset="0" stopColor="#000" stopOpacity="0.55" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
          {figure.layers.flatMap((l, li) => l.muscles.map((s, i) => <clipPath key={`${li}-${i}`} id={`clip-${view}-${li}-${i}`}><path d={s.d} /></clipPath>))}
        </defs>
        <ellipse cx="200" cy="848" rx="120" ry="14" fill="url(#ground)" />
        {figure.layers.map((layer, li) => (
          <Layer key={`${view}-${li}`} layer={layer} index={li} view={view} mirrored={figure.mirrored} paintFor={paintFor} fade={fade} dimLower={dimLower} selected={selected} heat={heat} onPick={pick} onHover={hover} />
        ))}
      </svg>
    </div>
  );
}

interface LayerProps {
  layer: FigureLayer;
  index: number;
  view: string;
  mirrored: boolean;
  dimLower: boolean;
  selected: MuscleId;
  heat: Volume | null;
  paintFor: (m: MuscleId | null) => Paint;
  fade: (m: MuscleId | null, lower: boolean) => number;
  onPick: (m: MuscleId) => void;
  onHover: (m: MuscleId | null) => void;
}

/** Decorative shapes that start below this line belong to the legs. */
const LEG_LINE = 405;
const topOf = (d: string) => Number(/M[\d.]+ ([\d.]+)/.exec(d)?.[1] ?? 0);

function Layer({ layer, index, view, mirrored, dimLower, selected, heat, paintFor, fade, onPick, onHover }: LayerProps) {
  const groups = useMemo(() => {
    const map = new Map<MuscleId, { shape: MuscleShape; id: string }[]>();
    const inert: { shape: MuscleShape; id: string }[] = [];
    layer.muscles.forEach((shape, i) => {
      const item = { shape, id: `clip-${view}-${index}-${i}` };
      if (shape.muscle) map.set(shape.muscle, [...(map.get(shape.muscle) ?? []), item]);
      else inert.push(item);
    });
    return { muscles: [...map], inert };
  }, [layer, index, view]);
  const glow = !heat ? groups.muscles.find(([m]) => m === selected) : undefined;

  return (
    <g transform={layer.transform}>
      <g stroke="#45454c" strokeWidth="2.4" strokeLinejoin="round"><Mirror on={mirrored}>{layer.body.map((d) => <path key={d} d={d} />)}</Mirror></g>
      <Mirror on={mirrored}>{layer.body.map((d) => <path key={d} d={d} fill="url(#paint-body)" />)}</Mirror>
      {glow && (
        <g filter="url(#glow)" fill="#ff4d4d" opacity="0.55" pointerEvents="none">
          <Mirror on={mirrored}>{glow[1].map(({ shape, id }) => <path key={id} d={shape.d} />)}</Mirror>
        </g>
      )}
      <Mirror on={mirrored}>
        {groups.inert.map(({ shape, id }) => <g key={id} opacity={fade(null, topOf(shape.d) > LEG_LINE)}><Shape shape={shape} id={id} paint={paintFor(null)} /></g>)}
      </Mirror>
      {groups.muscles.map(([muscle, shapes]) => {
        const info = muscleById[muscle];
        const paint = paintFor(muscle);
        const isSelected = muscle === selected;
        return (
          <g
            key={muscle}
            data-muscle={muscle}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            aria-label={heat ? `${info.name}, ${formatSets(heat[muscle])} sets a week` : info.name}
            opacity={fade(muscle, info.lower)}
            className="cursor-pointer outline-none transition-opacity duration-200 focus-visible:[&_.ring]:opacity-100"
            onClick={() => onPick(muscle)}
            onKeyDown={(e: KeyboardEvent) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              onPick(muscle);
            }}
            onPointerEnter={() => onHover(muscle)}
            onPointerLeave={() => onHover(null)}
          >
            <Mirror on={mirrored}>
              {shapes.map(({ shape, id }) => (
                <g key={id}>
                  <Shape shape={shape} id={id} paint={paint} />
                  <path data-shape="" d={shape.d} fill="none" stroke="#fff" strokeWidth={heat && isSelected ? 1.8 : 2} pointerEvents="none" className={`ring ${heat && isSelected ? 'opacity-100' : 'opacity-0'}`} />
                </g>
              ))}
            </Mirror>
          </g>
        );
      })}
      <g pointerEvents="none">
        <Mirror on={mirrored}>
          {layer.pale.map((d) => <path key={d} d={d} fill="#cfc6bb" fillOpacity="0.5" opacity={dimLower && topOf(d) > LEG_LINE ? 0.14 : 1} />)}
          {layer.lines.map((d) => <path key={d} d={d} fill="none" stroke="#6a6a72" strokeWidth="1" strokeLinecap="round" />)}
        </Mirror>
      </g>
    </g>
  );
}
