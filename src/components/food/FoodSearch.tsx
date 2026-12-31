import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FoodItem } from '../../data/types';
import { formatDate, today } from '../../lib/dates';
import { isBarcode, searchBrands, type BrandResult } from '../../lib/brands';
import { amountText, BASIC_FOODS, defaultGrams, findFood, loadUsda, portion, searchFoods, toEntry } from '../../lib/foods';
import { sumDay, targetsFor } from '../../lib/nutrition';
import { data, keepFood, logFood, removeFood, useData } from '../../state/data';
import { openTab, toast, ui, useUi } from '../../state/ui';
import { CloseIcon, PlusIcon, SearchIcon } from '../ui';

/** Logs a food to the chosen day, with undo. Brands are kept, so they are there next time without a connection. */
export function addFood(food: FoodItem, grams: number, serving?: FoodItem['servings'][number]) {
  const { logDate } = ui.get();
  if (food.source === 'brand') keepFood(food);
  logFood(toEntry(food, grams, serving), logDate ?? today());
  const id = data.get().foodLog.at(-1)!.id;
  toast(`${food.name} added to ${logDate ? formatDate(logDate, { weekday: 'long' }) : 'today'}`, () => removeFood(id));
}

export function FoodSearch() {
  const mine = useData((s) => s.myFoods);
  const log = useData((s) => s.foodLog);
  const profile = useData((s) => s.profile);
  const logDate = useUi((s) => s.logDate);
  const [query, setQuery] = useState('');
  const [ready, setReady] = useState(false);
  const [brands, setBrands] = useState<{ query: string; result: BrandResult | null } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let here = true;
    void loadUsda().then(() => here && setReady(true));
    return () => { here = false; };
  }, []);

  const typed = query.trim();
  // `ready` is listed so results refresh once the long list arrives.
  const hits = useMemo(() => (isBarcode(typed) ? [] : searchFoods(typed, mine)), [typed, mine, ready]);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const list: { food: FoodItem; grams: number }[] = [];
    for (let i = log.length - 1; i >= 0 && list.length < 8; i--) {
      const { foodId, grams } = log[i]!;
      if (!foodId || !grams || seen.has(foodId)) continue;
      seen.add(foodId);
      const food = findFood(foodId, mine);
      if (food) list.push({ food, grams });
    }
    return list;
  }, [log, mine, ready]);
  const own = mine.filter((f) => f.source === 'mine');

  const day = logDate ?? today();
  const budget = targetsFor(profile);
  const eaten = sumDay(log.filter((e) => e.date === day));
  const left = Math.round(budget.kcal - eaten.kcal);
  const proteinLeft = Math.round(budget.protein - eaten.protein);

  const findBrands = async () => {
    if (typed.length < 2) return;
    setBrands({ query: typed, result: null });
    const result = await searchBrands(typed);
    setBrands((b) => (b?.query === typed ? { query: typed, result } : b));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    input.current?.blur();
    void findBrands();
  };
  const addOwn = () => ui.set({ sheet: { kind: 'form', name: isBarcode(typed) ? '' : typed } });
  const current = brands?.query === typed ? brands : null;
  const result = current?.result;

  return (
    <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        {logDate && (
          <p className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-raised py-1.5 pr-2 pl-4 text-sm">
            <span>Adding to <span className="font-medium">{formatDate(logDate, { weekday: 'long', day: 'numeric', month: 'short' })}</span></span>
            <button type="button" className="min-h-9 rounded-full px-3 font-medium hover:bg-edge/40" onClick={() => ui.set({ logDate: null })}>Switch to today</button>
          </p>
        )}
        <form role="search" onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-edge bg-canvas pl-4 focus-within:border-ink">
          <span className="text-muted"><SearchIcon /></span>
          <input ref={input} aria-label="Search foods" value={query} onChange={(e) => setQuery(e.target.value)} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={80} placeholder="Food, dish, brand or barcode" className="h-13 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted" />
          {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); input.current?.focus(); }} className="grid size-12 place-items-center text-muted hover:text-ink"><CloseIcon /></button>}
        </form>
        <div className="mt-3 flex items-center justify-between gap-3 lg:hidden">
          <p className="text-sm text-muted"><span className="num text-ink">{Math.abs(left).toLocaleString('en-US')}</span> kcal {left < 0 ? 'over' : 'left'}, <span className="num text-ink">{Math.max(0, proteinLeft)}</span> g protein to go</p>
          <button type="button" className="pill pill-line shrink-0 px-3" onClick={addOwn}><PlusIcon />Add your own</button>
        </div>

        {typed ? (
          <>
            <section className="mt-3" aria-label="Packaged brands" aria-live="polite">
              {!current && (
                <button type="button" className="pill pill-line w-full whitespace-normal py-2 sm:w-auto" disabled={typed.length < 2} onClick={() => void findBrands()}>{isBarcode(typed) ? 'Look up this barcode' : `Search packaged brands for “${typed}”`}</button>
              )}
              {current && !result && <p className="text-muted">Searching brands. This can take a few seconds.</p>}
              {result?.ok && result.foods.length > 0 && <Rows label="Packaged brands" foods={result.foods.map((food) => ({ food }))} />}
              {result?.ok && !result.foods.length && <p className="text-muted">No packaged product with full nutrition facts matches. Add it from the label instead: tap “Add your own”.</p>}
              {result && !result.ok && (
                <p className="flex flex-wrap items-center gap-3 text-amber">{result.reason === 'offline' ? 'Brand search needs an internet connection.' : 'The brand database is busy right now.'}<button type="button" className="pill pill-line" onClick={() => void findBrands()}>Try again</button></p>
              )}
            </section>
            {hits.length > 0 && <Rows label="Foods" foods={hits.map((food) => ({ food }))} />}
            {!hits.length && !isBarcode(typed) && <p className="mt-5 text-muted">{ready ? <>Nothing in the built-in list matches “{typed}”. Try the brand search, or add it yourself.</> : 'Loading the full list.'}</p>}
          </>
        ) : (
          <>
            {recent.length > 0 && <Rows label="Recent" foods={recent} />}
            {own.length > 0 && <Rows label="Your foods" foods={own.map((food) => ({ food }))} />}
            {recent.length < 4 && <Rows label="Everyday foods" foods={STARTERS} />}
          </>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20">
        <div className="panel p-5 max-lg:hidden">
          <p className="text-sm text-muted">{logDate ? 'Left that day' : 'Left today'}</p>
          <p className="num text-4xl leading-tight font-medium">{Math.abs(left).toLocaleString('en-US')}<span className="ml-1.5 text-base text-muted">kcal {left < 0 && 'over'}</span></p>
          <p className="text-sm text-muted"><span className="num text-ink">{Math.max(0, proteinLeft)} g</span> protein to go</p>
          <button type="button" className="mt-3 min-h-9 text-sm font-medium underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => openTab('calories')}>See the full log</button>
        </div>
        <button type="button" className="pill pill-white min-h-12 w-full max-lg:hidden" onClick={addOwn}><PlusIcon />Add your own food</button>
        <p className="px-1 text-sm text-muted">
          Built-in foods come from USDA FoodData Central, and dishes are worked out from typical home recipes. Brand search sends only the words you type to <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="underline decoration-edge underline-offset-4 hover:text-ink">Open Food Facts</a>, a free database filled in by volunteers, so compare with the packet.
        </p>
      </aside>
    </div>
  );
}

const STARTERS = ['c:boiled-egg', 'd:roti', 'd:steamed-rice', 'd:toor-dal-tadka', 'c:chicken-breast-cooked', 'c:paneer', 'c:whole-milk', 'c:banana'].map((id) => ({ food: BASIC_FOODS.find((f) => f.id === id)! }));

function Rows({ label, foods }: { label: string; foods: { food: FoodItem; grams?: number }[] }) {
  return (
    <section className="mt-6" aria-label={label}>
      <h2 className="text-sm text-muted">{label}</h2>
      <ul className="mt-1 border-t border-line">
        {foods.map(({ food, grams }) => {
          const amount = grams ?? defaultGrams(food);
          const n = portion(food, amount);
          return (
            <li key={food.id} className="flex items-center gap-1 border-b border-line">
              <button type="button" className="min-w-0 flex-1 py-3 text-left hover:text-coral-text" onClick={() => ui.set({ sheet: { kind: 'food', food, grams: amount } })}>
                <span className="block font-medium [overflow-wrap:anywhere]">{food.name}{food.brand && <span className="font-normal text-muted"> {food.brand}</span>}{food.source === 'mine' && <>{' '}<span className="ml-1 rounded-md bg-raised px-1.5 py-0.5 text-xs font-medium text-ink">Yours</span></>}</span>
                <span className="num mt-0.5 block text-sm text-muted">{amountText(food, amount)}: {Math.round(n.kcal)} kcal, {Math.round(n.protein)} g protein</span>
              </button>
              <button type="button" aria-label={`Log ${amountText(food, amount)} of ${food.name}`} onClick={() => addFood(food, amount)} className="grid size-11 shrink-0 place-items-center rounded-full border border-edge hover:border-ink"><PlusIcon /></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
