import { useId } from 'react';
import type { Cooking, CookStyle, FoodItem } from '../../data/types';
import { styleOil, TSP_GRAMS } from '../../lib/foods';
import { round } from '../../lib/units';
import { MinusIcon, Segmented } from '../ui';

const STYLES: { value: CookStyle; label: string }[] = [
  { value: 'low', label: 'Low oil' },
  { value: 'standard', label: 'Standard' },
  { value: 'rich', label: 'Rich' },
];
const WHO: Record<CookStyle, string> = { low: 'Home style, light on oil', standard: 'As in the built-in recipe', rich: 'Restaurant style' };
const KCAL_PER_TSP = 40;

/** Says exactly how much oil each choice adds or removes for the amount on screen. */
export function CookingStyle({ food, grams, cook, onChange }: { food: FoodItem; grams: number; cook: Cooking; onChange: (c: Cooking) => void }) {
  const oil = round(styleOil(food, grams, cook.style), 1);
  const title = useId();
  return (
    <div className="mt-5" role="group" aria-labelledby={title}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3"><p id={title} className="text-sm font-medium">How it was cooked</p><p className="text-sm text-muted" aria-live="polite">{WHO[cook.style]}{oil !== 0 && <>, <span className="num text-ink">{oil > 0 ? '+' : '−'}{Math.abs(oil)} g</span> oil</>}</p></div>
      <Segmented label="Cooking style" value={cook.style} onChange={(style) => onChange({ ...cook, style })} options={STYLES} className="mt-1.5 w-full" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="pill pill-line px-3" disabled={cook.tsp >= 20} onClick={() => onChange({ ...cook, tsp: cook.tsp + 1 })}>+1 tsp oil or ghee <span className="num font-normal text-muted">(+{KCAL_PER_TSP} kcal)</span></button>
        {cook.tsp > 0 && <><span className="num text-sm">{cook.tsp} tsp, {round(cook.tsp * TSP_GRAMS, 1)} g</span><button type="button" aria-label="One teaspoon less" onClick={() => onChange({ ...cook, tsp: cook.tsp - 1 })} className="grid size-11 place-items-center rounded-full border border-edge hover:border-ink"><MinusIcon /></button></>}
      </div>
    </div>
  );
}
