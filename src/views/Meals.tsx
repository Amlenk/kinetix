import { useMemo, useState } from 'react';
import { FoodSearch } from '../components/food/FoodSearch';
import { MacroBar } from '../components/Macros';
import { NumberField, PageTitle, Segmented, Slider } from '../components/ui';
import { foodById, MEALS, mealById } from '../data/meals';
import type { Meal, MealTag } from '../data/types';
import { today } from '../lib/dates';
import { ingredientMacros, scaleMeal, sumDay, targetsFor, totalMacros, type ScaleBy, type ScaleMode } from '../lib/nutrition';
import { round } from '../lib/units';
import { data, logFood, removeFood, useData } from '../state/data';
import { openTab, toast, ui, useUi } from '../state/ui';

const FILTERS: ('All' | MealTag)[] = ['All', 'Indian', 'Vegetarian', 'Vegan', 'Breakfast', 'Quick'];

export function Meals() {
  const view = useUi((s) => s.mealsView);
  return (
    <div className="page">
      <PageTitle title="Meals" actions={<Segmented label="Meals view" value={view} onChange={(mealsView) => ui.set({ mealsView })} options={[{ value: 'foods', label: 'Search foods' }, { value: 'recipes', label: 'Recipes' }]} />}>
        {view === 'foods' ? 'Search any food or brand, set the amount, and log it.' : 'Choose a recipe, set the protein or calories you need, and every ingredient follows in grams.'}
      </PageTitle>
      {view === 'foods' ? <FoodSearch /> : <Recipes />}
    </div>
  );
}

function Recipes() {
  const mealId = useUi((s) => s.mealId);
  const [filter, setFilter] = useState<'All' | MealTag>('All');
  const list = MEALS.filter((m) => filter === 'All' || m.tags.includes(filter));
  const meal = mealById.get(mealId) ?? MEALS[0]!;
  const choose = (id: string) => {
    ui.set({ mealId: id });
    if (window.innerWidth < 1024) requestAnimationFrame(() => document.getElementById('meal')?.scrollIntoView({ behavior: 'smooth' }));
  };
  return (
    <>
      <div role="group" aria-label="Filter meals" className="mt-6 flex flex-wrap gap-2">{FILTERS.map((f) => <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)} className={`pill ${f === filter ? 'bg-ink text-canvas' : 'pill-line'}`}>{f}</button>)}</div>
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <ul className="border-t border-line max-lg:grid max-lg:gap-x-6 sm:max-lg:grid-cols-2">
          {list.map((m) => {
            const t = totalMacros(m.ingredients);
            const on = m.id === meal.id;
            return (
              <li key={m.id} className="border-b border-line">
                <button type="button" aria-pressed={on} onClick={() => choose(m.id)} className={`w-full py-3 text-left ${on ? 'text-coral-text' : 'hover:text-coral-text'}`}>
                  <span className="block font-medium">{m.name}</span>
                  <span className="num text-sm text-muted">{Math.round(t.protein)} g protein, {Math.round(t.kcal)} kcal, {m.minutes} min</span>
                </button>
              </li>
            );
          })}
        </ul>
        <MealScaler key={meal.id} meal={meal} />
      </div>
    </>
  );
}

const RANGE: Record<ScaleBy, { min: number; max: number; step: number }> = { protein: { min: 15, max: 80, step: 1 }, kcal: { min: 200, max: 1200, step: 10 } };

function MealScaler({ meal }: { meal: Meal }) {
  const base = useMemo(() => totalMacros(meal.ingredients), [meal]);
  const [by, setBy] = useState<ScaleBy>('protein');
  const [target, setTarget] = useState(base.protein);
  const [mode, setMode] = useState<ScaleMode>('whole');
  const items = scaleMeal(meal, by, target, mode);
  const now = totalMacros(items);
  const { kcal } = now;
  const profile = useData((s) => s.profile);
  const log = useData((s) => s.foodLog);
  const budget = targetsFor(profile);
  const left = budget.kcal - sumDay(log.filter((e) => e.date === today())).kcal;
  const after = Math.round(left - kcal);
  const values = { protein: now.protein, kcal };
  const missed = Math.abs(values[by] - target) > (by === 'protein' ? 0.6 : 6);

  /** Moving either slider makes it the one being targeted. */
  const aim = (key: ScaleBy, value: number) => {
    setBy(key);
    setTarget(value);
  };
  const add = () => {
    logFood({ name: meal.name, detail: `${Math.round(now.protein)} P, ${Math.round(now.carbs)} C, ${Math.round(now.fat)} F`, protein: round(now.protein, 1), carbs: round(now.carbs, 1), fat: round(now.fat, 1), kcal: round(kcal, 1) });
    const id = data.get().foodLog.at(-1)!.id;
    toast(`${meal.name} added to today`, () => removeFood(id));
  };

  return (
    <article id="meal" className="panel scroll-mt-20 p-5 md:p-7">
      <h2 className="text-3xl leading-tight font-semibold">{meal.name}</h2>
      <p className="mt-1.5 text-muted">{meal.blurb}</p>

      <div className="mt-6 grid gap-x-10 gap-y-5 md:grid-cols-2">
        {(['protein', 'kcal'] as const).map((key) => {
          const name = key === 'protein' ? 'Target protein' : 'Target calories';
          const unit = key === 'protein' ? 'g' : 'kcal';
          return (
            <div key={key}>
              <div className="flex items-center justify-between gap-3"><span className={`font-medium ${by === key ? '' : 'text-muted'}`}>{name}</span><span className="flex items-center gap-2"><NumberField label={`${name} in ${unit}`} value={String(Math.round(values[key]))} onCommit={(n) => n >= RANGE[key].min && n <= RANGE[key].max && aim(key, n)} className="w-20" /><span className="num w-9 text-sm text-muted">{unit}</span></span></div>
              <Slider label={name} value={Math.round(values[key])} {...RANGE[key]} text={`${Math.round(values[key])} ${unit}`} onChange={(n) => aim(key, n)} fill={by === key ? 'var(--color-coral)' : 'var(--color-edge)'} />
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Segmented label="What to scale" value={mode} onChange={setMode} options={[{ value: 'whole', label: 'Scale the whole meal' }, { value: 'protein', label: 'Protein foods only' }]} />
        <button type="button" className="min-h-10 text-sm font-medium text-muted underline decoration-edge underline-offset-4 hover:text-ink" onClick={() => { setBy('protein'); setTarget(base.protein); setMode('whole'); }}>Reset</button>
      </div>
      {missed && <p className="mt-2 text-sm text-amber">That target is out of reach by changing only the protein foods. This is as close as it gets.</p>}

      <div className="mt-7 grid gap-x-10 gap-y-7 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <table className="w-full">
            <thead className="text-sm text-muted"><tr><th className="pb-2 text-left font-normal">Ingredient</th><th className="pb-2 text-right font-normal">Amount</th>{['P', 'C', 'F'].map((h, i) => <th key={h} className="w-10 pb-2 text-right font-normal" title={['Protein, grams', 'Carbs, grams', 'Fat, grams'][i]}>{h}</th>)}</tr></thead>
            <tbody>
              {items.map((x) => {
                const m = ingredientMacros(x);
                const count = x.unit ? x.grams / x.unit.grams : 0;
                const shown = round(count, 1);
                return (
                  <tr key={x.foodId} className="border-t border-line">
                    <th scope="row" className="py-2.5 pr-2 text-left font-medium">{foodById.get(x.foodId)!.name}</th>
                    <td className="num py-2.5 text-right whitespace-nowrap"><span className="font-medium">{Math.round(x.grams)} g</span>{x.unit && shown > 0 && <span className="block text-sm text-muted">{shown} {shown === 1 ? x.unit.one : x.unit.many}</span>}</td>
                    {[m.protein, m.carbs, m.fat].map((v, i) => <td key={i} className="num py-2.5 text-right text-sm text-muted">{Math.round(v)}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div>
          <p className="num text-5xl leading-none font-medium" aria-live="polite">{Math.round(kcal)}<span className="ml-2 text-lg text-muted">kcal</span></p>
          <div className="mt-4"><MacroBar macros={now} /></div>
          <button type="button" className="pill pill-white mt-5 min-h-12 w-full text-base" onClick={add}>Add to Today’s Log</button>
          <p className="mt-3 text-sm text-muted">{after >= 0 ? <>Leaves <span className="num text-ink">{after.toLocaleString('en-US')} kcal</span> of today’s {budget.kcal.toLocaleString('en-US')}.</> : <>Takes you <span className="num text-amber">{(-after).toLocaleString('en-US')} kcal</span> over today’s {budget.kcal.toLocaleString('en-US')}.</>}{' '}<button type="button" className="font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => openTab('calories')}>See today</button></p>
        </div>
      </div>

      <h3 className="mt-8 text-lg font-semibold">Method</h3>
      <ol className="mt-2 max-w-2xl space-y-2">{meal.steps.map((s, i) => <li key={s} className="grid grid-cols-[1.75rem_1fr]"><span className="num text-coral-text">{i + 1}</span>{s}</li>)}</ol>
      <p className="mt-6 text-sm text-muted">Typical values. Brands differ, so check the label on whey, paneer and soya chunks.</p>
    </article>
  );
}
