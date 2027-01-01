import { useState, type FormEvent } from 'react';
import type { FoodItem, Nutrition, Serving } from '../../data/types';
import { newId } from '../../lib/generator';
import { codeOf } from '../../lib/barcode';
import { cooked, defaultGrams, hasStyles, isStandard, looksOff, provenance, STANDARD, toEntry } from '../../lib/foods';
import { entryKcal, kcalOf, sumDay, targetsFor } from '../../lib/nutrition';
import { formatDate, today } from '../../lib/dates';
import { round } from '../../lib/units';
import { data, forgetFood, keepFood, updateFoodEntry, useData } from '../../state/data';
import { toast, ui, useUi, type FoodSheetState } from '../../state/ui';
import { MacroBar } from '../Macros';
import { CloseIcon, ConfirmButton, MinusIcon, Modal, NumberField, PlusIcon, Segmented } from '../ui';
import { CookingStyle } from './CookingStyle';
import { addFood } from './FoodSearch';

const close = () => ui.set({ sheet: null });

export function FoodSheet() {
  const sheet = useUi((s) => s.sheet);
  return (
    <Modal open={sheet !== null} onClose={close} label={sheet?.kind === 'form' ? 'Your own food' : 'Food details'}>
      {sheet?.kind === 'food' && <Amount key={sheet.food.id} sheet={sheet} />}
      {sheet?.kind === 'form' && <FoodForm key={sheet.from?.id ?? sheet.barcode ?? 'new'} from={sheet.from} name={sheet.name} barcode={sheet.barcode} />}
    </Modal>
  );
}

const Header = ({ title, note }: { title: string; note?: string }) => (
  <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-card py-3 pr-3 pl-5">
    <div className="min-w-0 py-1.5"><h2 className="text-xl leading-snug font-semibold [overflow-wrap:anywhere]">{title}</h2>{note && <p className="text-sm text-muted">{note}</p>}</div>
    <button type="button" onClick={close} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-raised"><CloseIcon /></button>
  </div>
);

const MORE = [['fiber', 'Fiber'], ['sugar', 'Sugar'], ['satFat', 'Saturated fat'], ['salt', 'Salt']] as const;

function Amount({ sheet }: { sheet: Extract<FoodSheetState, { kind: 'food' }> }) {
  const { food, entryId } = sheet;
  const start = sheet.grams ?? defaultGrams(food);
  const weight: Serving = { label: food.unit === 'ml' ? 'ml' : 'grams', grams: 1 };
  const units = food.noWeight ? food.servings : [...food.servings, weight];
  // Open on the serving that gives a round count, such as 1.5 scoops. Otherwise on grams.
  const [unitAt, setUnitAt] = useState(() => {
    const at = food.servings.findIndex((s) => Math.abs((start / s.grams) * 2 - Math.round((start / s.grams) * 2)) < 0.02);
    return at >= 0 ? at : units.length - 1;
  });
  const [grams, setGrams] = useState(start);
  const serving = units[unitAt] ?? weight;
  const byWeight = serving === units.at(-1) && !food.noWeight;
  const count = round(grams / serving.grams, 2);
  const step = byWeight ? 10 : 0.5;
  const setCount = (n: number) => setGrams(Math.min(5000, Math.max(byWeight ? 1 : 0.25, n) * serving.grams));
  const [cook, setCook] = useState(sheet.cook ?? STANDARD);
  const n = cooked(food, grams, cook);
  // The same cooking, so the two columns always describe one dish.
  const per = isStandard(cook) || !(grams > 0) ? food.per100 : { ...food.per100, kcal: (n.kcal * 100) / grams, fat: (n.fat * 100) / grams };
  const profile = useData((s) => s.profile);
  const log = useData((s) => s.foodLog);
  const logDate = useUi((s) => s.logDate);
  const kept = useData((s) => s.myFoods.some((f) => f.id === food.id));
  const entry = log.find((e) => e.id === entryId);
  const day = entry?.date ?? logDate ?? today();
  const origin = provenance(food);
  const code = codeOf(food);
  const left = Math.round(targetsFor(profile).kcal - sumDay(log.filter((e) => e.date === day)).kcal + (entry ? entryKcal(entry) : 0) - n.kcal);
  const round10 = 'grid size-12 shrink-0 place-items-center rounded-full border border-edge hover:border-ink disabled:opacity-40';

  const save = () => {
    const chosen = byWeight ? undefined : serving;
    if (entry) {
      const before = data.get().foodLog;
      updateFoodEntry(entry.id, toEntry(food, grams, chosen, cook));
      toast(`${food.name} updated`, () => data.set({ foodLog: before }));
    } else addFood(food, grams, chosen, cook);
    close();
  };

  return (
    <div className="max-h-[88dvh] overflow-y-auto">
      <Header title={food.name} note={food.brand} />
      <div className="px-5 pt-5 pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={round10} aria-label="Less" disabled={count <= (byWeight ? 1 : 0.25)} onClick={() => setCount(count - step < step ? (count > step ? step : count / 2) : count - step)}><MinusIcon /></button>
          <NumberField label="Amount" value={String(count)} onCommit={setCount} className="h-12 w-20 text-lg max-sm:flex-1" />
          <button type="button" className={round10} aria-label="More" onClick={() => setCount(count + step)}><PlusIcon /></button>
          <select aria-label="Unit" value={unitAt} onChange={(e) => { const at = Number(e.target.value); const next = units[at]!; setUnitAt(at); setGrams(next === units.at(-1) && !food.noWeight ? Math.round(grams) : next.grams * Math.max(0.5, Math.round((grams / next.grams) * 2) / 2)); }} className="field h-12 min-w-0 flex-1 basis-44 px-3">
            {units.map((u, i) => <option key={`${u.label}-${u.grams}`} value={i}>{u.label}{(i < units.length - 1 && !food.noWeight) ? ` (${round(u.grams, 1)} ${food.unit})` : ''}</option>)}
          </select>
        </div>
        {!byWeight && !food.noWeight && count !== 1 && <p className="num mt-2 text-sm text-muted">{round(grams, 1)} {food.unit}</p>}

        {hasStyles(food) && <CookingStyle food={food} grams={grams} cook={cook} onChange={setCook} />}

        <p className="num mt-6 text-5xl leading-none font-medium" aria-live="polite">{Math.round(n.kcal)}<span className="ml-2 text-lg text-muted">kcal</span></p>
        <div className="mt-4"><MacroBar macros={n} /></div>
        {looksOff(food) && <p className="mt-4 rounded-xl bg-raised p-3 text-sm text-amber">These calories and macros do not add up{food.source === 'brand' ? ', so someone may have mistyped the label. Compare with the packet, then correct a copy below' : '. Alcohol, fiber or sweeteners can explain that'}.</p>}

        <table className="mt-6 w-full text-sm">
          <thead className="text-muted"><tr><th className="pb-1.5 text-left font-normal">Nutrition</th><th className="pb-1.5 text-right font-normal">This amount</th><th className="pb-1.5 text-right font-normal">{food.noWeight ? 'Per serving' : `Per 100 ${food.unit}`}</th></tr></thead>
          <tbody className="num">
            <Line name="Calories" a={n.kcal} b={per.kcal} unit="kcal" />
            <Line name="Protein" a={n.protein} b={per.protein} />
            <Line name="Carbs" a={n.carbs} b={per.carbs} />
            <Line name="Fat" a={n.fat} b={per.fat} />
            {MORE.map(([key, name]) => n[key] !== undefined && <Line key={key} name={name} a={n[key]!} b={food.per100[key]!} />)}
          </tbody>
        </table>

        <p className="mt-4 text-sm text-muted"><span className="font-medium text-ink">{origin.tag}.</span> {origin.note}{code && <> Barcode <span className="num">{code}</span>.</>}</p>

        <button type="button" className="pill pill-white mt-6 min-h-12 w-full text-base" onClick={save}>{entry ? 'Save the change' : logDate ? `Add to ${formatDate(logDate, { weekday: 'long' })}` : 'Add to Today’s Log'}</button>
        <p className="num mt-2 text-center text-sm text-muted">{left >= 0 ? `Leaves ${left.toLocaleString('en-US')} kcal` : `${(-left).toLocaleString('en-US')} kcal over your target`}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2 border-t border-line pt-5">
          {food.source === 'mine'
            ? <button type="button" className="pill pill-line" onClick={() => ui.set({ sheet: { kind: 'form', from: food } })}>Edit this food</button>
            : <button type="button" className="pill pill-line" onClick={() => ui.set({ sheet: { kind: 'form', from: { ...food, id: '', source: 'mine', ...(code && { barcode: code }) } } })}>Correct a copy</button>}
          {kept && <ConfirmButton confirm="Delete it" onConfirm={() => { const before = data.get().myFoods; forgetFood(food.id); close(); toast(`${food.name} deleted`, () => data.set({ myFoods: before })); }}>{food.source === 'mine' ? 'Delete this food' : 'Forget this brand'}</ConfirmButton>}
        </div>
      </div>
    </div>
  );
}

const Line = ({ name, a, b, unit = 'g' }: { name: string; a: number; b: number; unit?: string }) => {
  const show = (v: number) => `${unit === 'kcal' ? Math.round(v) : round(v, 1)} ${unit}`;
  return <tr className="border-t border-line"><th scope="row" className="py-2 text-left font-sans font-medium tracking-normal">{name}</th><td className="py-2 text-right">{show(a)}</td><td className="py-2 text-right text-muted">{show(b)}</td></tr>;
};

type Key = 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'satFat' | 'salt';
const FIELDS: [Key, string][] = [['kcal', 'Calories'], ['protein', 'Protein, g'], ['carbs', 'Carbs, g'], ['fat', 'Fat, g']];
const digits = (s: string) => s.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 7);

function FoodForm({ from, name: typed = '', barcode: scanned }: { from?: FoodItem; name?: string; barcode?: string }) {
  const barcode = scanned ?? from?.barcode;
  const first = from?.servings[0];
  const [name, setName] = useState(from?.name ?? typed);
  const [brand, setBrand] = useState(from?.brand ?? '');
  const [basis, setBasis] = useState<'serving' | 'hundred'>(from && !first ? 'hundred' : 'serving');
  const [label, setLabel] = useState(first?.label ?? 'serving');
  const [size, setSize] = useState(first && !from?.noWeight ? String(first.grams) : '');
  const [unit, setUnit] = useState<'g' | 'ml'>(from?.unit ?? 'g');
  const [error, setError] = useState('');
  const [v, setV] = useState<Record<Key, string>>(() => {
    const k = basis === 'serving' && first ? first.grams / 100 : 1;
    const get = (key: Key) => { const x = from?.per100[key]; return x === undefined ? '' : String(round(x * k, 1)); };
    return { kcal: get('kcal'), protein: get('protein'), carbs: get('carbs'), fat: get('fat'), fiber: get('fiber'), sugar: get('sugar'), satFat: get('satFat'), salt: get('salt') };
  });
  const macros = { protein: Number(v.protein) || 0, carbs: Number(v.carbs) || 0, fat: Number(v.fat) || 0 };
  const worked = Math.round(kcalOf(macros));
  const kcal = v.kcal === '' ? worked : Number(v.kcal);
  const differs = v.kcal !== '' && worked > 0 && Math.abs(worked - kcal) > Math.max(25, kcal * 0.25);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const grams = Number(size) || 0;
    const values = Object.values(v).map((x) => (x === '' ? 0 : Number(x)));
    if (!name.trim()) return setError('Give it a name.');
    if (values.some((x) => !Number.isFinite(x) || x > 5000)) return setError('One of those numbers does not look right.');
    if (!kcal && !worked) return setError('Enter the calories, or at least one macro.');
    if (size !== '' && (grams < 0.1 || grams > 5000)) return setError('The serving size should be between 0.1 and 5,000.');
    const total = macros.protein + macros.carbs + macros.fat;
    if (total > (basis === 'hundred' ? 100 : grams || Infinity) * 1.05) return setError(`Protein, carbs and fat add up to more than ${basis === 'hundred' ? `100 ${unit}` : 'the serving weighs'}.`);
    const noWeight = basis === 'serving' && !grams;
    const weight = noWeight ? 100 : grams;
    const k = basis === 'serving' ? 100 / weight : 1;
    const per100: Nutrition = { kcal: kcal * k, protein: macros.protein * k, carbs: macros.carbs * k, fat: macros.fat * k };
    for (const key of ['fiber', 'sugar', 'satFat', 'salt'] as const) if (v[key] !== '') per100[key] = Number(v[key]) * k;
    const main: Serving[] = weight ? [{ label: label.trim().replace(/^1\s+/, '') || 'serving', grams: weight }] : [];
    const food: FoodItem = {
      id: from?.id || `m:${newId()}`, name: name.trim(), ...(brand.trim() && { brand: brand.trim() }), per100,
      servings: [...main, ...(noWeight ? [] : (from?.servings.slice(1) ?? []))], unit, source: 'mine', ...(noWeight && { noWeight: true }), ...(barcode && { barcode }),
    };
    keepFood(food);
    ui.set({ sheet: { kind: 'food', food } });
    toast(from?.id ? `${food.name} updated` : barcode ? `${food.name} saved. Scanning this packet now finds it, even offline` : `${food.name} saved to My Pantry`);
  };
  const box = 'field mt-1.5 block w-full px-3 font-normal placeholder:text-muted';
  const number = ([key, text]: readonly [Key, string]) => (
    <label key={key} className="text-sm font-medium">{text}<input inputMode="decimal" autoComplete="off" value={v[key]} placeholder={key === 'kcal' && worked ? String(worked) : '0'} onChange={(e) => { setError(''); setV({ ...v, [key]: digits(e.target.value) }); }} className={`${box} num px-2 text-center`} /></label>
  );

  return (
    <form onSubmit={submit} noValidate className="max-h-[88dvh] overflow-y-auto">
      <Header title={from?.id ? 'Edit your food' : scanned ? 'Not found. Add to My Pantry' : 'Add your own food'} note="Copy the numbers from the label. It stays on this device." />
      <div className="space-y-5 px-5 pt-5 pb-6">
        {barcode && <p className="rounded-xl bg-raised px-3 py-2 text-sm">Barcode <span className="num">{barcode}</span> is attached{scanned ? ', so the next scan finds it at once' : ''}.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Name<input value={name} maxLength={80} autoComplete="off" placeholder="Chocolate whey" onChange={(e) => { setError(''); setName(e.target.value); }} className={box} /></label>
          <label className="text-sm font-medium">Brand, optional<input value={brand} maxLength={50} autoComplete="off" onChange={(e) => setBrand(e.target.value)} className={box} /></label>
        </div>
        <Segmented label="Numbers are for" value={basis} onChange={setBasis} options={[{ value: 'serving', label: 'Per serving' }, { value: 'hundred', label: `Per 100 ${unit}` }]} className="w-full" />
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-end gap-3">
          <label className="text-sm font-medium">Serving name<input value={label} maxLength={30} autoComplete="off" placeholder="scoop, bar, bowl" onChange={(e) => setLabel(e.target.value)} className={box} /></label>
          <label className="text-sm font-medium">Size<input inputMode="decimal" autoComplete="off" value={size} placeholder={basis === 'serving' ? 'Any' : 'None'} onChange={(e) => { setError(''); setSize(digits(e.target.value)); }} className={`${box} num px-2 text-center`} /></label>
          <Segmented label="Unit" value={unit} onChange={setUnit} options={[{ value: 'g', label: 'g' }, { value: 'ml', label: 'ml' }]} />
        </div>
        <p className="!mt-2 text-sm text-muted">{basis === 'serving' ? 'If you do not know the weight, leave the size empty and count servings.' : 'Add a size to log by the scoop or piece as well as by weight.'}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{FIELDS.map(number)}</div>
        {v.kcal === '' && worked > 0 && <p className="!mt-2 text-sm text-muted">Calories worked out from the macros: <span className="num text-ink">{worked}</span>.</p>}
        {differs && <p className="!mt-2 text-sm text-amber">The macros add up to about {worked} kcal. Check for a typo. Fiber, sweeteners and alcohol can also explain a gap.</p>}
        <details className="group"><summary className="min-h-10 cursor-pointer content-center text-sm font-medium text-muted hover:text-ink">Fiber, sugar, saturated fat and salt</summary><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{MORE.map(([key, text]) => number([key, `${text}, g`]))}</div></details>
        <div><p role="alert" className="text-sm text-coral-text">{error}</p><button type="submit" className="pill pill-white mt-2 min-h-12 w-full text-base">Save food</button></div>
      </div>
    </form>
  );
}
