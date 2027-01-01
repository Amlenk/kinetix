import { useState } from 'react';
import { useWidth } from '../ui';
import { niceTicks } from './LineChart';

export interface Bar {
  label: string;
  value: number;
  detail: string;
}
const HEIGHT = 220;
const PAD = { top: 12, right: 4, bottom: 28, left: 46 };
const compact = (n: number) => (n >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : String(n));

/** The latest bar is bright and the rest are quiet, so this week reads first. */
export function BarChart({ bars, name }: { bars: Bar[]; name: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const ticks = niceTicks(0, Math.max(...bars.map((b) => b.value), 1), 3);
  const hi = ticks[ticks.length - 1]!;
  const slot = Math.max(0, width - PAD.left - PAD.right) / bars.length;
  const barWidth = Math.min(28, slot * 0.68);
  const y = (v: number) => PAD.top + (1 - v / hi) * (HEIGHT - PAD.top - PAD.bottom);
  const every = Math.max(1, Math.ceil(52 / Math.max(slot, 1)));
  const current = bars[active ?? bars.length - 1]!;

  return (
    <div ref={ref}>
      <p className="mb-2 flex flex-wrap items-baseline gap-x-3"><span className="num text-2xl font-medium">{current.detail}</span><span className="text-sm text-muted">{active === null || active === bars.length - 1 ? 'This week' : `Week of ${current.label}`}</span></p>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label={`${name}. ${bars.map((b) => `${b.label}: ${b.detail}`).join('. ')}`} onPointerLeave={() => setActive(null)} className="block">
          {ticks.map((t) => <g key={t}><line x1={PAD.left} x2={width} y1={y(t)} y2={y(t)} stroke="#2a2a2d" /><text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="num fill-muted text-xs">{compact(t)}</text></g>)}
          {bars.map((b, i) => {
            const x = PAD.left + slot * i + (slot - barWidth) / 2;
            const top = y(b.value);
            const h = HEIGHT - PAD.bottom - top;
            const r = Math.min(4, h, barWidth / 2);
            const lit = active === null ? i === bars.length - 1 : i === active;
            return (
              <g key={b.label} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
                <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={HEIGHT - PAD.top - PAD.bottom} fill="transparent" />
                {h > 0 && <path d={`M${x} ${HEIGHT - PAD.bottom}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + barWidth - r}Q${x + barWidth} ${top} ${x + barWidth} ${top + r}V${HEIGHT - PAD.bottom}Z`} fill={lit ? '#ff4d4d' : '#6e3336'} />}
                {(bars.length - 1 - i) % every === 0 && <text x={i === bars.length - 1 ? width - PAD.right : PAD.left + slot * (i + 0.5)} y={HEIGHT - 8} textAnchor={i === bars.length - 1 ? 'end' : 'middle'} className="fill-muted text-xs">{b.label}</text>}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
