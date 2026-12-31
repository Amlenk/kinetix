import { useEffect, useMemo, useRef, useState } from 'react';
import { MOTIONS } from '../../data/motions';
import type { Exercise, Prop, XY } from '../../data/types';
import { unlockAudio, tickSound } from '../../lib/chime';
import { frameOf, skeletonAt, tracePath } from '../../lib/kinematics';
import { PauseIcon, PlayIcon, SoundIcon } from '../ui';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Phase {
  name: string;
  detail: string;
  seconds: number;
  from: number;
  to: number;
}

/** Splits one rep into its timed phases. A 0 in the tempo removes the phase. */
function phasesOf(x: Exercise): Phase[] {
  const motion = MOTIONS[x.motion];
  const [lift, top, lower, stretch] = x.tempo;
  if (motion.isometric && x.timed) {
    return [
      { name: 'Breathe out', detail: 'Hold', seconds: 3, from: 0, to: 1 },
      { name: 'Breathe in', detail: 'Hold', seconds: 3, from: 1, to: 0 },
    ];
  }
  return [
    { name: motion.verbs[1], detail: 'Eccentric', seconds: lower, from: 1, to: 0 },
    { name: 'Pause', detail: 'Pause', seconds: stretch, from: 0, to: 0 },
    { name: motion.verbs[0], detail: 'Concentric', seconds: lift, from: 0, to: 1 },
    { name: 'Squeeze', detail: 'Squeeze', seconds: top, from: 1, to: 1 },
  ].filter((p) => p.seconds > 0);
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Drives the diagram and the metronome from one clock, so they cannot drift apart. */
function useRepClock(phases: Phase[], playing: boolean, sound: boolean) {
  const total = phases.reduce((n, p) => n + p.seconds, 0);
  const [time, setTime] = useState(0);
  const elapsed = useRef(0);
  const lastBeat = useRef(-1);

  useEffect(() => {
    elapsed.current = 0;
    lastBeat.current = -1;
    setTime(0);
  }, [phases]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      elapsed.current += Math.min(0.1, (now - last) / 1000);
      last = now;
      const beat = Math.floor(elapsed.current);
      if (sound && beat !== lastBeat.current) {
        let start = 0;
        const inRep = beat % total;
        const isNewPhase = phases.some((p) => { const hit = start === inRep; start += p.seconds; return hit; });
        tickSound(isNewPhase);
      }
      lastBeat.current = beat;
      setTime(elapsed.current % total);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, sound, phases, total]);

  let start = 0;
  let index = 0;
  for (let i = 0; i < phases.length; i++) {
    index = i;
    if (time < start + phases[i]!.seconds) break;
    if (i < phases.length - 1) start += phases[i]!.seconds;
  }
  const phase = phases[index]!;
  const within = Math.min(1, (time - start) / phase.seconds);
  return { time, total, index, phase, secondsLeft: Math.max(1, Math.ceil(phase.seconds - (time - start))), position: phase.from + (phase.to - phase.from) * ease(within) };
}

const line = (points: readonly XY[]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function Load({ x, prop, at }: { x: Exercise; prop: Prop; at: ReturnType<typeof skeletonAt> }) {
  if (prop.kind === 'line') return null;
  const [cx, cy] = at.joints[prop.joint];
  if (prop.kind === 'cable') {
    if (x.equipment !== 'cable') return null;
    return <line x1={prop.from[0]} y1={prop.from[1]} x2={cx} y2={cy} stroke="#8e8e93" strokeWidth="1.2" />;
  }
  if (x.equipment === 'bodyweight') return null;
  if (x.equipment === 'cable') return <circle cx={cx} cy={cy} r="3.5" fill="#f5f5f5" />;
  if (x.equipment === 'dumbbell') return <g fill="#f5f5f5"><circle cx={cx} cy={cy} r="5.5" /><circle cx={cx} cy={cy} r="2" fill="#18181a" /></g>;
  const r = prop.kind === 'plate' ? (prop.r ?? 11) : 7;
  return <g><circle cx={cx} cy={cy} r={r} fill="#2f2f34" stroke="#f5f5f5" strokeWidth="1.6" /><circle cx={cx} cy={cy} r="2.2" fill="#f5f5f5" /></g>;
}

export function MotionDiagram({ exercise: x }: { exercise: Exercise }) {
  const motion = MOTIONS[x.motion];
  const phases = useMemo(() => phasesOf(x), [x]);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [sound, setSound] = useState(false);
  const clock = useRepClock(phases, playing, sound);
  const frame = useMemo(() => frameOf(motion), [motion]);
  const path = useMemo(() => tracePath(motion), [motion]);
  const now = skeletonAt(motion, clock.position);
  const ghost = useMemo(() => skeletonAt(motion, 0), [motion]);
  const mark = now.joints[motion.trace];

  return (
    <figure>
      <div className="relative overflow-hidden rounded-xl bg-canvas">
        <svg viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`} className="block w-full" role="img" aria-label={`${x.name} movement path. ${phases.map((p) => `${p.name} for ${p.seconds} seconds`).join(', ')}.`}>
          <line x1={frame.x} x2={frame.x + frame.width} y1="160" y2="160" stroke="#3a3a3f" />
          {motion.props.map((p, i) => p.kind === 'line' && <polyline key={i} points={line(Array.from({ length: p.points.length / 2 }, (_, k): XY => [p.points[k * 2]!, p.points[k * 2 + 1]!]))} fill="none" stroke="#55555c" strokeWidth={p.heavy ? 4 : 2} strokeLinecap="round" />)}
          <Body skeleton={ghost} front={motion.plane === 'front'} ghost />
          {!motion.isometric && (
            <>
              <polyline points={line(path)} fill="none" stroke="#ff4d4d" strokeWidth="1.6" strokeDasharray="1 4" strokeLinecap="round" />
              {[path[0]!, path[path.length - 1]!].map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="2.4" fill="#111" stroke="#ff4d4d" strokeWidth="1.3" />)}
            </>
          )}
          {motion.props.map((p, i) => p.kind === 'cable' && <Load key={i} x={x} prop={p} at={now} />)}
          <Body skeleton={now} front={motion.plane === 'front'} />
          {motion.props.map((p, i) => p.kind !== 'cable' && <Load key={i} x={x} prop={p} at={now} />)}
          {!motion.isometric && <circle cx={mark[0]} cy={mark[1]} r="3" fill="#ff4d4d" />}
        </svg>
        <div className="absolute top-2 right-2 flex gap-1">
          <button type="button" className="grid size-10 place-items-center rounded-full bg-raised hover:bg-line" aria-label={sound ? 'Turn metronome sound off' : 'Turn metronome sound on'} aria-pressed={sound} onClick={() => { unlockAudio(); setSound(!sound); if (!sound) setPlaying(true); }}><SoundIcon on={sound} /></button>
          <button type="button" className="grid size-10 place-items-center rounded-full bg-raised hover:bg-line" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? <PauseIcon /> : <PlayIcon />}</button>
        </div>
      </div>

      <figcaption className="mt-3">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-lg font-semibold whitespace-nowrap">{clock.phase.name} <span className="num text-coral-text">{clock.secondsLeft}</span></p>
          <p className="num text-sm text-muted">{phases.map((p) => `${p.seconds}s ${p.detail}`).join(', ')}</p>
        </div>
        <div className="relative mt-2 flex h-2 gap-0.5" aria-hidden="true">
          {phases.map((p, i) => <span key={p.detail + p.name} className={`rounded-full ${i === clock.index ? 'bg-coral' : 'bg-line'}`} style={{ flexGrow: p.seconds, flexBasis: 0 }} />)}
          <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${(clock.time / clock.total) * 100}%` }} />
        </div>
      </figcaption>
    </figure>
  );
}

function Body({ skeleton: s, front, ghost }: { skeleton: ReturnType<typeof skeletonAt>; front: boolean; ghost?: boolean }) {
  const ink = ghost ? '#34343a' : '#d8d8dc';
  const far = ghost ? '#2a2a2f' : '#8a8a92';
  const [leg, ...others] = s.legs;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {others.map((l, i) => <polyline key={i} points={line(l)} stroke={front ? ink : far} strokeWidth="6.5" />)}
      {s.feet.map((f, i) => <polyline key={i} points={line(f)} stroke={i === 0 || front ? ink : far} strokeWidth="4.5" />)}
      <polyline points={line(leg!)} stroke={ink} strokeWidth="6.5" />
      <polyline points={line(s.spine)} stroke={ink} strokeWidth="9" />
      {front && <polyline points={line([s.arms[0]![0]!, s.arms[1]![0]!])} stroke={ink} strokeWidth="7" />}
      <circle cx={s.joints.head[0]} cy={s.joints.head[1]} r="8.5" fill={ink} stroke="none" />
      {s.arms.map((a, i) => <polyline key={i} points={line(a)} stroke={ghost ? '#34343a' : '#f5f5f5'} strokeWidth="5.5" />)}
    </g>
  );
}
