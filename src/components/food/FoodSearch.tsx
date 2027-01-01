import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Cooking, FoodItem } from '../../data/types';
import { formatDate, today } from '../../lib/dates';
import { isRealCode, cleanCode, lookupBarcode } from '../../lib/barcode';
import { isBarcode, searchBrands, type BrandResult } from '../../lib/brands';
import { amountText, BASIC_FOODS, cooked, cookText, defaultGrams, findFood, loadFoods, loadIndia, loadPack, provenance, searchTiers, toEntry } from '../../lib/foods';
import { sumDay, targetsFor } from '../../lib/nutrition';
import { data, keepFood, logFood, removeFood, useData } from '../../state/data';
import { openTab, toast, ui, useUi } from '../../state/ui';
import { CloseIcon, PlusIcon, ScanIcon, SearchIcon, Segmented } from '../ui';
import { ComboRow, CopyYesterday, PantryList } from './Pantry';

/** Logs a food to the chosen day, with undo. Brands are kept, so they are there next time without a connection. */
export function addFood(food: FoodItem, grams: number, serving?: FoodItem['servings'][number], cook?: Cooking) {
  const { logDate } = ui.get();
  if (food.source === 'brand') keepFood(food);
  logFood(toEntry(food, grams, serving, cook), logDate ?? today());
  const id = data.get().foodLog.at(-1)!.id;
  toast(`${food.name} added to ${logDate ? formatDate(logDate, { weekday: 'long' }) : 'today'}`, () => removeFood(id));
}

type Filter = 'all' | 'indian' | 'packaged' | 'pantry';
const FILTERS: { value: Filter; label: string }[] = [{ value: 'all', label: 'All' }, { value: 'indian', label: 'Indian' }, { value: 'packaged', label: 'Packaged' }, { value: 'pantry', label: 'My Pantry' }];
const NOTHING = { pantry: [], indian: [], packaged: [], usda: [] };

export function FoodSearch() {
  const mine = useData((s) => s.myFoods);
  const combos = useData((s) => s.combos);
  const log = useData((s) => s.foodLog);
  const profile = useData((s) => s.profile);
  const logDate = useUi((s) => s.logDate);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  // Counts the lists as they arrive, so results fill in without waiting for the slowest.
  const [lists, setLists] = useState(0);
  const ready = lists > 2;
  const [brands, setBrands] = useState<{ query: string; result: BrandResult | null } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let here = true;
    const count = () => here && setLists((n) => n + 1);
    void loadIndia().then(count);
    void loadPack().then(count);
    void loadFoods().then(count);
    return () => { here = false; };
  }, []);

  const typed = query.trim();
  const number = isBarcode(typed);
  // `lists` is here so results refresh as each list arrives.
  const hits = useMemo(() => (number || !typed ? NOTHING : searchTiers(typed, mine)), [typed, number, mine, lists]);
  const shows = (tier: Filter) => filter === 'all' || filter === tier;
  const own = !shows('pantry') ? [] : typed ? hits.pantry : [...mine].sort((a, b) => Number(b.source === 'mine') - Number(a.source === 'mine'));
  const count = (shows('pantry') ? hits.pantry.length : 0) + (shows('indian') ? hits.indian.length : 0) + (shows('packaged') ? hits.packaged.length : 0) + (filter === 'all' ? hits.usda.length : 0);
  const sets = combos.filter((c) => shows('pantry') && ( !typed || typed.toLowerCase().split(' ').every((w) => `${c.name} ${c.items.map((i) => i.name).join(' ')}`.toLowerCase().includes(w))));
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  const shown = all || typed || filter === 'pantry' ? own : own.slice(0, 8);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const list: Listed[] = [];
    for (let i = log.length - 1; i >= 0 && list.length < 8; i--) {
      const { foodId, grams, cook } = log[i]!;
      if (!foodId || !grams || seen.has(foodId)) continue;
      seen.add(foodId);
      const food = findFood(foodId, mine);
      if (food) list.push({ food, grams, cook });
    }
    return list;
  }, [log, mine, lists]);

  const day = logDate ?? today();
  const budget = targetsFor(profile);
  const eaten = sumDay(log.filter((e) => e.date === day));
  const left = Math.round(budget.kcal - eaten.kcal);
  const proteinLeft = Math.round(budget.protein - eaten.protein);

  const findBrands = async () => {
    if (typed.length < 2) return;
    setBrands({ query: typed, result: null });
    if (number) {
      const code = cleanCode(typed);
      const answer = await lookupBarcode(code, mine);
      if (answer.found) ui.set({ sheet: { kind: 'food', food: answer.food } });
      else if (answer.reason === 'missing' && isRealCode(code)) ui.set({ sheet: { kind: 'form', barcode: code } });
      const result: BrandResult = answer.found ? { ok: true, foods: [answer.food] } : answer.reason === 'missing' ? { ok: true, foods: [] } : { ok: false, reason: answer.reason };
      return setBrands((b) => (b?.query === typed ? { query: typed, result } : b));
    }
    const result = await searchBrands(typed);
    setBrands((b) => (b?.query === typed ? { query: typed, result } : b));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    input.current?.blur();
    void findBrands();
  };
  const addOwn = () => ui.set({ sheet: { kind: 'form', ...(number ? (isRealCode(cleanCode(typed)) ? { barcode: cleanCode(typed) } : {}) : { name: typed }) } });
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
          <input ref={input} aria-label="Search foods" value={query} onChange={(e) => { setMore(false); setQuery(e.target.value); }} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={80} placeholder="Food, dish or brand" className="h-13 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted" />
          {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(''); input.current?.focus(); }} className="grid size-12 place-items-center text-muted hover:text-ink"><CloseIcon /></button>}
          <button type="button" aria-label="Scan a barcode" title="Scan a barcode" onClick={() => ui.set({ scanner: true })} className="grid size-13 shrink-0 place-items-center rounded-r-2xl border-l border-line hover:bg-raised"><ScanIcon /></button>
        </form>
        <Segmented label="Show" value={filter} onChange={setFilter} options={FILTERS} className="mt-3 w-full sm:w-auto" />
        <div className="mt-3 flex items-center justify-between gap-3 lg:hidden">
          <p className="text-sm text-muted"><span className="num text-ink">{Math.abs(left).toLocaleString('en-US')}</span> kcal {left < 0 ? 'over' : 'left'}, <span className="num text-ink">{Math.max(0, proteinLeft)}</span> g protein to go</p>
          <button type="button" className="pill pill-line shrink-0 px-3" onClick={addOwn}><PlusIcon />Add your own</button>
        </div>

        {!typed && filter === 'all' && <CopyYesterday date={day} className="mt-4 w-full sm:w-auto" />}
        {(sets.length > 0 || own.length > 0) && (
          <PantryList>
            {sets.map((c) => <ComboRow key={c.id} combo={c} date={day} />)}
            {shown.map((food) => <Row key={food.id} food={food} />)}
            {shown.length < own.length && <li><button type="button" className="min-h-11 text-sm font-medium text-muted hover:text-ink" onClick={() => setAll(true)}>Show all {own.length} foods</button></li>}
          </PantryList>
        )}
        {filter === 'pantry' && !sets.length && !own.length && <p className="mt-5 text-muted">{typed ? `Nothing in My Pantry matches “${typed}”.` : 'Nothing saved yet. Brands you log, foods you add and combos you save all land here.'}</p>}
        {typed ? (
          <>
            <div className="mt-3" aria-live="polite">
              {!current && shows('packaged') && (
                <button type="button" className="pill pill-line w-full whitespace-normal py-2 sm:w-auto" disabled={typed.length < 2} onClick={() => void findBrands()}>{number ? 'Look up this barcode' : `Search online brands for “${typed}”`}</button>
              )}
              {current && !result && <p className="text-muted">Searching brands. This can take a few seconds.</p>}
              {result?.ok && result.foods.length > 0 && shows('packaged') && <Rows label={number ? 'This barcode' : 'Online brands'} foods={result.foods.map((food) => ({ food }))} />}
              {result?.ok && !result.foods.length && <p className="text-muted">No packaged product with full nutrition facts matches. Add it from the label instead: tap “Add your own”.</p>}
              {result && !result.ok && (
                <p className="flex flex-wrap items-center gap-3 text-amber">{result.reason === 'offline' ? 'Brand search needs an internet connection.' : 'The brand database is not answering right now.'}<button type="button" className="pill pill-line" onClick={() => void findBrands()}>Try again</button></p>
              )}
            </div>
            {shows('indian') && hits.indian.length > 0 && <Rows label="Indian and everyday" foods={hits.indian.map((food) => ({ food }))} />}
            {shows('packaged') && hits.packaged.length > 0 && (
              <>
                <Rows label="Packaged in India" foods={(more || filter === 'packaged' ? hits.packaged : hits.packaged.slice(0, 8)).map((food) => ({ food }))} />
                {!more && filter !== 'packaged' && hits.packaged.length > 8 && <button type="button" className="min-h-11 text-sm font-medium text-muted hover:text-ink" onClick={() => setMore(true)}>Show more brands</button>}
              </>
            )}
            {filter === 'all' && hits.usda.length > 0 && <Rows label="More foods, USDA" foods={hits.usda.map((food) => ({ food }))} />}
            {!count && !number && filter !== 'pantry' && <p className="mt-5 text-muted">{ready ? <>Nothing in the built-in list matches “{typed}”.{!current && ' Search online, or add it yourself.'}</> : 'Loading the full list.'}</p>}
          </>
        ) : (
          <>
            {filter === 'all' && recent.length > 0 && <Rows label="Recent" foods={recent} />}
            {filter === 'all' && recent.length < 4 && <Rows label="Everyday foods" foods={STARTERS} />}
            {filter === 'indian' && <Rows label="Popular Indian foods" foods={POPULAR} />}
            {filter === 'packaged' && <p className="mt-5 text-muted">Type a brand or product, such as “amul” or “whey”, or scan the packet. Thousands of products sold in India are stored on your device.</p>}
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
          Foods tagged <span className="text-ink">Sourced</span> come from USDA FoodData Central or a packet label. Dishes are an <span className="text-ink">Estimate</span> from typical recipes. Packaged foods contain data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="underline decoration-edge underline-offset-4 hover:text-ink">Open Food Facts</a>, available under the Open Database License. Volunteers fill it in, so compare with the packet. Online search sends only the words or number you enter.
        </p>
      </aside>
    </div>
  );
}

const pick = (...ids: string[]) => ids.map((id) => ({ food: BASIC_FOODS.find((f) => f.id === id)! }));
const STARTERS = pick('c:boiled-egg', 'd:roti', 'd:steamed-rice', 'd:toor-dal-tadka', 'c:chicken-breast-cooked', 'c:paneer', 'c:whole-milk', 'c:banana');
const POPULAR = pick('d:roti', 'd:steamed-rice', 'd:toor-dal-tadka', 'd:rajma-masala', 'd:chole', 'd:palak-paneer', 'd:chicken-curry', 'd:egg-bhurji', 'd:idli', 'd:masala-dosa', 'd:poha', 'd:plain-paratha', 'd:khichdi', 'd:chicken-biryani', 'd:samosa');

interface Listed {
  food: FoodItem;
  grams?: number;
  /** Carried over from the last time it was logged, so a repeat is exact. */
  cook?: Cooking;
}

const Rows = ({ label, foods }: { label: string; foods: Listed[] }) => (
  <section className="mt-6" aria-label={label}>
    <h2 className="text-sm text-muted">{label}</h2>
    <ul className="mt-1 border-t border-line">{foods.map((f) => <Row key={f.food.id} {...f} />)}</ul>
  </section>
);

function Row({ food, grams, cook }: Listed) {
  const amount = grams ?? defaultGrams(food);
  const n = cooked(food, amount, cook);
  const text = [amountText(food, amount), cookText(cook)].filter(Boolean).join(', ');
  return (
    <li className="flex items-center gap-1 border-b border-line">
      <button type="button" className="min-w-0 flex-1 py-3 text-left hover:text-coral-text" onClick={() => ui.set({ sheet: { kind: 'food', food, grams: amount, cook } })}>
        <span className="block font-medium [overflow-wrap:anywhere]">{food.name}{food.brand && <span className="font-normal text-muted"> {food.brand}</span>}{' '}<span className={`ml-1 rounded-md bg-raised px-1.5 py-0.5 text-xs font-medium ${food.source === 'mine' ? 'text-ink' : 'text-muted'}`}>{provenance(food).tag}</span></span>
        <span className="num mt-0.5 block text-sm text-muted">{text}: {Math.round(n.kcal)} kcal, {Math.round(n.protein)} g protein</span>
      </button>
      <button type="button" aria-label={`Log ${text} of ${food.name}`} onClick={() => addFood(food, amount, undefined, cook)} className="grid size-11 shrink-0 place-items-center rounded-full border border-edge hover:border-ink"><PlusIcon /></button>
    </li>
  );
}
