import { useState, type FormEvent, type ReactNode } from 'react';
import type { Combo, FoodLogEntry } from '../../data/types';
import { addDays, formatDate, today } from '../../lib/dates';
import { sumDay } from '../../lib/nutrition';
import { copyDay, data, logMany, removeCombo, saveCombo, useData, withoutId } from '../../state/data';
import { toast } from '../../state/ui';
import { CloseIcon, PlusIcon } from '../ui';

const when = (date: string) => (date === today() ? 'today' : formatDate(date, { weekday: 'long' }));
const count = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

/** Copies everything from the day before. Hidden when that day is empty. */
export function CopyYesterday({ date, className = '' }: { date: string; className?: string }) {
  const before = addDays(date, -1);
  const log = useData((s) => s.foodLog);
  const items = log.filter((e) => e.date === before);
  if (!items.length) return null;
  const copy = () => {
    const undo = copyDay(before, date);
    toast(`${count(items.length)} copied to ${when(date)}`, undo);
  };
  return <button type="button" className={`pill pill-line whitespace-normal py-2 ${className}`} onClick={copy}>{date === today() ? 'Copy yesterday’s meals' : 'Copy the day before'} <span className="num font-normal whitespace-nowrap text-muted">{Math.round(sumDay(items).kcal).toLocaleString('en-US')} kcal</span></button>;
}

export function ComboRow({ combo, date }: { combo: Combo; date: string }) {
  const total = sumDay(combo.items);
  const log = () => toast(`${combo.name} added to ${when(date)}`, logMany(combo.items, date));
  const remove = () => {
    const before = data.get().combos;
    removeCombo(combo.id);
    toast(`${combo.name} deleted`, () => data.set({ combos: before }));
  };
  return (
    <li className="flex items-center gap-1 border-b border-line">
      <details className="min-w-0 flex-1 py-3">
        <summary className="cursor-pointer list-none hover:text-coral-text [&::-webkit-details-marker]:hidden">
          <span className="block font-medium [overflow-wrap:anywhere]">{combo.name} <span className="ml-1 rounded-md bg-raised px-1.5 py-0.5 text-xs font-medium text-ink">Combo</span></span>
          <span className="num mt-0.5 block text-sm text-muted">{count(combo.items.length)}: {Math.round(total.kcal)} kcal, {Math.round(total.protein)} g protein</span>
        </summary>
        <ul className="mt-2 text-sm text-muted">{combo.items.map((i, n) => <li key={n}>{i.name}, <span className="num">{i.detail}</span></li>)}</ul>
      </details>
      <button type="button" aria-label={`Delete combo ${combo.name}`} onClick={remove} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink"><CloseIcon /></button>
      <button type="button" aria-label={`Log combo ${combo.name}`} onClick={log} className="grid size-11 shrink-0 place-items-center rounded-full border border-edge hover:border-ink"><PlusIcon /></button>
    </li>
  );
}

/** Picks entries from a day and saves them as one combo. */
export function ComboMaker({ entries, onDone }: { entries: FoodLogEntry[]; onDone: () => void }) {
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const chosen = entries.filter((e) => !off.has(e.id));
  const toggle = (id: string) => {
    const next = new Set(off);
    if (!next.delete(id)) next.add(id);
    setError('');
    setOff(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!chosen.length) return setError('Keep at least one food ticked.');
    if (!name.trim()) return setError('Give the combo a name.');
    saveCombo(name.trim(), chosen.map(withoutId));
    toast(`${name.trim()} saved to My Pantry`);
    onDone();
  };
  return (
    <form onSubmit={submit} noValidate className="rise mt-4 rounded-xl bg-raised p-4">
      <fieldset>
        <legend className="text-sm font-medium">Foods in this combo</legend>
        {entries.map((e) => <label key={e.id} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5 shrink-0 accent-coral" checked={!off.has(e.id)} onChange={() => toggle(e.id)} /><span className="min-w-0 flex-1 truncate">{e.name}</span></label>)}
      </fieldset>
      <label className="mt-2 block text-sm font-medium">Name<input value={name} maxLength={60} autoComplete="off" placeholder="Usual breakfast" onChange={(e) => { setError(''); setName(e.target.value); }} className="field mt-1.5 block w-full px-3 font-normal placeholder:text-muted" /></label>
      <p role="alert" className="mt-1 text-sm text-coral-text">{error}</p>
      <div className="mt-2 flex gap-2"><button type="submit" className="pill pill-white">Save combo</button><button type="button" className="pill pill-line" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

export const PantryList = ({ children }: { children: ReactNode }) => (
  <section className="mt-6" aria-label="My Pantry"><h2 className="text-sm text-muted">My Pantry</h2><ul className="mt-1 border-t border-line">{children}</ul></section>
);
