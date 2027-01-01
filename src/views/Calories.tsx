import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { BudgetBars, MacroBar } from '../components/Macros';
import { ComboMaker, CopyYesterday } from '../components/food/Pantry';
import { ObservedTdee, WeighIn } from '../components/WeighIn';
import { Chevron, CloseIcon, NumberField, PlusIcon, PageTitle, Segmented, Slider } from '../components/ui';
import type { FoodLogEntry } from '../data/types';
import { findFood, foodFromEntry, loadFoods } from '../lib/foods';
import { addDays, formatDate, today } from '../lib/dates';
import { ACTIVITY, entryKcal, kcalOf, sumDay, targetsFor } from '../lib/nutrition';
import { clamp, cmToFeet, feetToCm, formatWeight, fromUnit, round, toUnit } from '../lib/units';
import { data, logFood, logMany, removeFood, setProfile, useData, useUnit, withoutId } from '../state/data';
import { openTab, toast, ui } from '../state/ui';

const goalName = (g: number) => (g <= -350 ? 'Cut' : g < -25 ? 'Slow cut' : g <= 25 ? 'Maintain' : g < 200 ? 'Slow gain' : 'Lean bulk');
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export function Calories() {
  const profile = useData((s) => s.profile);
  const unit = useUnit();
  const t = useMemo(() => targetsFor(profile), [profile]);
  const height = cmToFeet(profile.heightCm);
  const setHeight = (cm: number) => setProfile({ heightCm: clamp(cm, 120, 230) });

  return (
    <div className="page">
      <PageTitle title="Calories">Your daily target, from the Mifflin-St Jeor equation. Log your weight and meals for two weeks and it can correct itself.</PageTitle>
      <div className="mt-8 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <section className="panel p-5 md:p-7" aria-label="Your target" aria-live="polite">
            <p className="text-muted">Daily target</p>
            <p className="num text-6xl leading-none font-medium tracking-[-0.06em] md:text-7xl">{t.kcal.toLocaleString('en-US')}<span className="ml-2 text-xl tracking-normal text-muted">kcal</span></p>
            <p className="mt-3 text-sm text-muted">Resting <span className="num text-ink">{Math.round(t.resting).toLocaleString('en-US')}</span>, maintenance <span className="num text-ink">{Math.round(t.maintenance).toLocaleString('en-US')}</span>{profile.maintenance ? ' from your logs' : ''}</p>
            <button type="button" className="mt-1 min-h-10 text-left text-sm font-medium underline decoration-edge underline-offset-4 hover:decoration-ink lg:hidden" onClick={() => { const el = document.getElementById('details'); el?.scrollIntoView(); el?.focus({ preventScroll: true }); }}>Based on {formatWeight(round(profile.weightKg, 1), unit)}, age {profile.age}. Change your details</button>
            <div className="mt-6"><MacroBar macros={t} /></div>
            {t.overBudget && <p className="mt-4 rounded-xl bg-raised p-3 text-sm text-amber">Protein and fat alone use more than this target, so no carbs are left. Lower one of them, or eat a little more.</p>}
            {t.belowResting && <p className="mt-4 rounded-xl bg-raised p-3 text-sm text-amber">This is below what your body uses at rest. A smaller deficit is easier to keep up and protects muscle.</p>}
          </section>
          <DayLog target={t} />
          <WeighIn />
          <ObservedTdee />
        </div>
        <div className="space-y-4">
          <section className="panel scroll-mt-20 p-5 outline-none md:p-7" id="details" aria-label="Your details" tabIndex={-1}>
            <h2 className="mb-4 text-lg font-semibold">Your details</h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Field label="Sex" wide><Segmented label="Sex used in the formula" value={profile.sex} onChange={(sex) => setProfile({ sex })} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} className="w-full" /></Field>
              <Field label="Age"><NumberField label="Age in years" value={String(profile.age)} onCommit={(n) => n >= 18 && setProfile({ age: clamp(Math.round(n), 18, 100) })} className="w-full" /></Field>
              <Field label={`Weight, ${unit}`}><NumberField label={`Weight in ${unit}`} value={String(round(toUnit(profile.weightKg, unit), 1))} onCommit={(n) => { const kg = fromUnit(n, unit); if (kg >= 30 && kg <= 300) setProfile({ weightKg: kg }); }} className="w-full" /></Field>
              <Field label="Height" wide>
                {unit === 'kg' ? <NumberField label="Height in centimeters" value={String(Math.round(profile.heightCm))} onCommit={(n) => n >= 120 && n <= 230 && setHeight(n)} className="w-full" /> : (
                  <span className="grid grid-cols-2 gap-2">
                    <select aria-label="Feet" value={height.feet} onChange={(e) => setHeight(feetToCm(Number(e.target.value), height.inches))} className="field num px-3">{[4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} ft</option>)}</select>
                    <select aria-label="Inches" value={height.inches} onChange={(e) => setHeight(feetToCm(height.feet, Number(e.target.value)))} className="field num px-3">{Array.from({ length: 12 }, (_, n) => <option key={n} value={n}>{n} in</option>)}</select>
                  </span>
                )}
              </Field>
              <Field label="Activity" wide><select aria-label="Activity level" value={profile.activity} onChange={(e) => setProfile({ activity: Number(e.target.value) })} className="field w-full px-3">{ACTIVITY.map((a) => <option key={a.factor} value={a.factor}>{a.name}: {a.detail.toLowerCase()}</option>)}</select></Field>
            </div>

            <div className="mt-7 space-y-6">
              <Control label="Goal" value={`${goalName(profile.goal)}, ${signed(profile.goal)} kcal`} ends={['−500 cut', '+300 lean bulk']}><Slider label="Goal in calories a day" value={profile.goal} min={-500} max={300} step={25} text={`${goalName(profile.goal)}, ${signed(profile.goal)} kilocalories`} onChange={(goal) => setProfile({ goal })} /></Control>
              <Control label="Protein" value={`${profile.proteinPerKg.toFixed(1)} g/kg`} note="For building muscle, gains level off at around 1.6 g/kg. Going up to 2.2 is a sensible margin, especially in a cut."><Slider label="Protein per kilogram" value={profile.proteinPerKg} min={1.2} max={2.6} step={0.1} text={`${profile.proteinPerKg} grams per kilogram`} onChange={(proteinPerKg) => setProfile({ proteinPerKg: round(proteinPerKg, 1) })} fill="var(--color-protein)" /></Control>
              <Control label="Fat floor" value={`${profile.fatPerKg.toFixed(1)} g/kg`} note="Carbs take whatever calories are left."><Slider label="Fat per kilogram" value={profile.fatPerKg} min={0.5} max={1.2} step={0.1} text={`${profile.fatPerKg} grams per kilogram`} onChange={(fatPerKg) => setProfile({ fatPerKg: round(fatPerKg, 1) })} fill="var(--color-fat)" /></Control>
            </div>
          </section>
          <p className="px-1 text-sm text-muted">For healthy adults. If you are pregnant, have a medical condition, or have had trouble with eating, set targets with a doctor or dietitian instead.</p>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{formatWeight(profile.weightKg, unit)}</p>
    </div>
  );
}

const Field = ({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) => <div className={wide ? 'col-span-2' : ''}><p className="mb-1.5 text-sm font-medium">{label}</p>{children}</div>;
const Control = ({ label, value, note, ends, children }: { label: string; value: string; note?: string; ends?: [string, string]; children: ReactNode }) => (
  <div>
    <div className="flex items-baseline justify-between gap-3"><span className="font-medium">{label}</span><span className="num">{value}</span></div>
    {children}
    {ends && <div className="num flex justify-between text-sm text-muted"><span>{ends[0]}</span><span>{ends[1]}</span></div>}
    {note && <p className="text-sm text-muted">{note}</p>}
  </div>
);

function DayLog({ target }: { target: ReturnType<typeof targetsFor> }) {
  const log = useData((s) => s.foodLog);
  const [date, setDate] = useState(today());
  const entries = log.filter((e) => e.date === date);
  const eaten = sumDay(entries);
  const isToday = date === today();
  const [adding, setAdding] = useState(false);
  const [combining, setCombining] = useState(false);
  const change = async (e: FoodLogEntry) => {
    await loadFoods();
    const food = findFood(e.foodId!, data.get().myFoods) ?? foodFromEntry(e);
    if (food) ui.set({ sheet: { kind: 'food', food, grams: e.grams, cook: e.cook, entryId: e.id } });
  };
  const search = () => {
    openTab('meals');
    ui.set({ mealsView: 'foods', logDate: isToday ? null : date });
  };
  const arrow = 'grid size-10 place-items-center rounded-full hover:bg-raised disabled:opacity-30';
  return (
    <section className="panel p-5 md:p-7" aria-label="Food log">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{isToday ? 'Today' : formatDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}</h2>
        <div className="flex"><button type="button" className={arrow} aria-label="Previous day" onClick={() => { setCombining(false); setDate(addDays(date, -1)); }}><Chevron turn={180} /></button><button type="button" className={arrow} aria-label="Next day" disabled={isToday} onClick={() => { setCombining(false); setDate(addDays(date, 1)); }}><Chevron /></button></div>
      </div>
      <div className="mt-3"><BudgetBars eaten={eaten} target={target} /></div>
      {entries.length > 0 ? (
        <ul className="mt-5">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 border-t border-line py-2">
              {e.foodId && e.grams ? (
                <button type="button" aria-label={`Change ${e.name}, ${e.detail}`} className="group min-w-0 flex-1 text-left" onClick={() => void change(e)}><span className="block truncate font-medium underline decoration-edge underline-offset-4 group-hover:decoration-ink">{e.name}</span><span className="num block truncate text-sm text-muted">{e.detail}</span></button>
              ) : <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><span className="num block truncate text-sm text-muted">{e.detail}</span></span>}
              <span className="num text-sm">{Math.round(entryKcal(e))}</span>
              {!isToday && <button type="button" aria-label={`Log ${e.name} again today`} onClick={() => toast(`${e.name} added to today`, logMany([withoutId(e)]))} className="-mr-2 grid size-10 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"><PlusIcon /></button>}
              <button type="button" aria-label={`Remove ${e.name}`} onClick={() => { const before = data.get().foodLog; removeFood(e.id); toast(`${e.name} removed`, () => data.set({ foodLog: before })); }} className="grid size-10 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"><CloseIcon /></button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-5 border-t border-line pt-4 text-muted">Nothing logged {isToday ? 'yet today' : 'on this day'}.</p>}
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="pill pill-white" onClick={search}>Add food</button><button type="button" className="pill pill-line" aria-expanded={adding} onClick={() => setAdding(!adding)}>Quick add</button><CopyYesterday date={date} />{entries.length > 0 && <button type="button" className="pill pill-line" aria-expanded={combining} onClick={() => setCombining(!combining)}>Save as combo</button>}</div>
      {combining && <ComboMaker entries={entries} onDone={() => setCombining(false)} />}
      {adding && <QuickAdd date={date} onDone={() => setAdding(false)} />}
    </section>
  );
}

function QuickAdd({ date, onDone }: { date: string; onDone: () => void }) {
  const [name, setName] = useState('');
  const [m, setM] = useState({ kcal: '', protein: '', carbs: '', fat: '' });
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const macros = { protein: Number(m.protein), carbs: Number(m.carbs), fat: Number(m.fat) };
    const kcal = m.kcal === '' ? kcalOf(macros) : Number(m.kcal);
    if ([kcal, ...Object.values(macros)].some((n) => !Number.isFinite(n))) return setError('One of those numbers does not look right.');
    if (kcal > 10000 || Object.values(macros).some((n) => n > 2000)) return setError('That is more than one entry can hold.');
    if (kcal <= 0) return setError('Enter the calories, or at least one macro.');
    const label = name.trim() || 'Quick add';
    logFood({ name: label, detail: kcalOf(macros) ? `${macros.protein} P, ${macros.carbs} C, ${macros.fat} F` : 'Calories only', ...macros, kcal }, date);
    toast(`${label} logged`);
    onDone();
  };
  return (
    <form onSubmit={submit} noValidate className="rise mt-4 grid grid-cols-4 gap-2 sm:gap-3">
      <label className="col-span-4 text-sm font-medium">Name<input id="quick-name" className="field mt-1.5 block w-full px-3 font-normal placeholder:text-muted" placeholder="Two samosas" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
      {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => <label key={k} className={`text-sm font-medium ${k === 'kcal' ? '' : 'capitalize'}`}>{k === 'kcal' ? 'kcal' : `${k}, g`}<input id={`quick-${k}`} inputMode="decimal" className="field num mt-1.5 block w-full px-2 text-center" value={m[k]} onChange={(e) => { setError(''); setM({ ...m, [k]: e.target.value.replace(',', '.').replace(/[^\d.]/g, '') }); }} /></label>)}
      <p role="alert" className="col-span-3 self-center text-sm text-coral-text">{error}</p>
      <button type="submit" className="pill pill-white px-2">Log it</button>
    </form>
  );
}
