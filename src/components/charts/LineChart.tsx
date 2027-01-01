import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useWidth } from '../ui';

/** Round numbers that cover the range in about four steps. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const raw = Math.max((max - min) / count, 1e-6);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = Math.floor(min / step) * step; v < max + step * 0.999; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

export interface LinePoint {
  label: string;
  value: number;
  detail: string;
  /** A single reading behind the line, drawn as a loose dot. */
  raw?: number;
}

const HEIGHT = 260;
const PAD = { top: 16, right: 16, bottom: 30, left: 46 };

export function LineChart({ points, unit, name }: { points: LinePoint[]; unit: string; name: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const values = points.flatMap((p) => (p.raw === undefined ? [p.value] : [p.value, p.raw]));
  const loose = points.some((p) => p.raw !== undefined);
  const spread = Math.max(...values) - Math.min(...values) || Math.max(...values) * 0.1 || 1;
  const ticks = niceTicks(Math.max(0, Math.min(...values) - spread * 0.15), Math.max(...values) + spread * 0.1);
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const inner = Math.max(1, width - PAD.left - PAD.right);
  const x = (i: number) => PAD.left + (points.length === 1 ? inner / 2 : (i / (points.length - 1)) * inner);
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (HEIGHT - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(inner / 76))));
  const shown = active === null ? null : points[active];

  const track = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().x;
    setActive(Math.min(points.length - 1, Math.max(0, Math.round(((px - PAD.left) / inner) * (points.length - 1)))));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const from = active ?? points.length - 1;
    setActive(Math.min(points.length - 1, Math.max(0, active === null ? from : from + (e.key === 'ArrowRight' ? 1 : -1))));
  };

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" tabIndex={0} aria-label={`${name}, from ${points[0]!.detail} on ${points[0]!.label} to ${points[points.length - 1]!.detail} on ${points[points.length - 1]!.label}. Use the arrow keys to read each point.`} onPointerMove={track} onPointerDown={track} onPointerLeave={() => setActive(null)} onKeyDown={onKeyDown} onBlur={() => setActive(null)} className="block touch-pan-y">
          {ticks.map((t) => <g key={t}><line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#2a2a2d" /><text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="num fill-muted text-xs">{t}</text></g>)}
          {points.map((p, i) => i % every === 0 && <text key={p.label + i} x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 ? 'start' : 'middle'} className="fill-muted text-xs">{p.label}</text>)}
          {points.map((p, i) => p.raw !== undefined && <circle key={`raw-${i}`} cx={x(i)} cy={y(p.raw)} r="2.5" fill="#8e8e93" />)}
          <path d={path} fill="none" stroke="#ff4d4d" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {points.length < 28 && !loose && points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r="3" fill="#ff4d4d" stroke="#18181a" strokeWidth="2" />)}
          {active !== null && shown && <><line x1={x(active)} x2={x(active)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="#8e8e93" strokeOpacity="0.6" /><circle cx={x(active)} cy={y(shown.value)} r="5.5" fill="#ff4d4d" stroke="#f5f5f5" strokeWidth="2" /></>}
        </svg>
      )}
      {active !== null && shown && (
        <div role="status" className="pointer-events-none absolute top-1 rounded-lg bg-ink px-3 py-1.5 text-sm text-canvas" style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}>
          <span className="num block font-semibold">{Math.round(shown.value * 10) / 10} {unit}</span><span className="num block whitespace-nowrap">{shown.detail}</span><span className="block">{shown.label}</span>
        </div>
      )}
    </div>
  );
}
