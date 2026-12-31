import type { Macros } from '../data/types';
import { kcalOf, type DayTotal } from '../lib/nutrition';

export const MACROS = [
  { key: 'protein', name: 'Protein', color: 'var(--color-protein)', kcal: 4 },
  { key: 'carbs', name: 'Carbs', color: 'var(--color-carbs)', kcal: 4 },
  { key: 'fat', name: 'Fat', color: 'var(--color-fat)', kcal: 9 },
] as const;

/** Share of calories by macro, with grams labeled underneath. */
export function MacroBar({ macros }: { macros: Macros }) {
  const total = kcalOf(macros) || 1;
  return (
    <div>
      <div className="flex h-7 gap-0.5" role="img" aria-label={MACROS.map((m) => `${m.name} ${Math.round(((macros[m.key] * m.kcal) / total) * 100)}% of calories`).join(', ')}>
        {MACROS.map((m) => {
          const share = (macros[m.key] * m.kcal) / total;
          return share > 0 && <span key={m.key} className="num flex items-center overflow-hidden rounded-[4px] pl-2 text-sm font-semibold text-canvas transition-[width] duration-200" style={{ width: `${share * 100}%`, background: m.color }}>{share > 0.12 && `${Math.round(share * 100)}%`}</span>;
        })}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {MACROS.map((m) => <div key={m.key}><dt className="flex items-center gap-2 text-sm text-muted"><i className="size-2.5 rounded-sm" style={{ background: m.color }} />{m.name}</dt><dd className="num text-2xl font-medium">{Math.round(macros[m.key])}<span className="text-base text-muted"> g</span></dd></div>)}
      </dl>
    </div>
  );
}

/** Eaten against target. Going over is shown in words as well as color. */
export function BudgetBars({ eaten, target }: { eaten: DayTotal; target: Macros & { kcal: number } }) {
  const rows = [
    { name: 'Calories', eaten: eaten.kcal, target: target.kcal, color: 'var(--color-ink)', unit: 'kcal' },
    ...MACROS.map((m) => ({ name: m.name, eaten: eaten[m.key], target: target[m.key], color: m.color as string, unit: 'g' })),
  ];
  return (
    <ul className="space-y-3">
      {rows.map((r) => {
        const left = Math.round(r.target) - Math.round(r.eaten);
        return (
          <li key={r.name}>
            <div className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium">{r.name}</span><span className="text-muted"><span className="num text-ink">{Math.round(r.eaten).toLocaleString('en-US')}</span> <span className="num">/ {Math.round(r.target).toLocaleString('en-US')} {r.unit}</span>, <span className="num">{Math.abs(left).toLocaleString('en-US')}</span> {left >= 0 ? 'left' : 'over'}</span></div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, r.target > 0 ? (r.eaten / r.target) * 100 : 0)}%`, background: r.color }} /></div>
          </li>
        );
      })}
    </ul>
  );
}
