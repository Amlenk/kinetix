import { useMemo, useState } from 'react';
import { applySplit } from '../components/SplitGenerator';
import { Chevron, CloseIcon, PageTitle, PlusIcon, Stepper } from '../components/ui';
import { exerciseById } from '../data/exercises';
import { MUSCLES, muscleById } from '../data/muscles';
import { SPLITS } from '../data/splits';
import { DAYS, type Day, type PlannedExercise } from '../data/types';
import { dayName, today } from '../lib/dates';
import { emptyPlan, estimateMinutes } from '../lib/generator';
import { bandOf, BANDS, formatSets, weeklyVolume } from '../lib/training';
import { data, moveItem, removeItem, renameDay, sendToDay, setPlan, updateItem, useData } from '../state/data';
import { live, openExercise, openTab, startWorkout, toast, ui, useLive } from '../state/ui';

export function Week() {
  const plan = useData((s) => s.plan);
  const restSeconds = useData((s) => s.settings.restSeconds);
  const workout = useLive((s) => s.workout);
  const isEmpty = DAYS.every((d) => plan[d].items.length === 0);
  const now = dayName(today());

  const clear = () => {
    const before = data.get().plan;
    setPlan(emptyPlan());
    toast('Week cleared', () => setPlan(before));
  };

  return (
    <div className="page">
      <PageTitle title="My Week" actions={<>
        <button type="button" className="pill pill-white" onClick={() => ui.set({ generator: true })}>Build my week</button>
        {!isEmpty && <button type="button" className="pill pill-line" onClick={clear}>Clear week</button>}
      </>}>
        Plan your days here, or add moves from the Atlas with the plus button.
      </PageTitle>

      {workout && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-crimson px-5 py-4">
          <p className="font-medium">Workout in progress: {workout.title}</p>
          <button type="button" className="pill pill-white" onClick={() => live.set({ open: true })}>Resume workout</button>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm text-muted">Start from a template</span>
        {SPLITS.map((s) => <button key={s.id} type="button" className="pill pill-line" onClick={() => applySplit(s.name, s.days, 'full', 2)}>{s.name}</button>)}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 xl:gap-2.5">
        {DAYS.map((d) => <DayCard key={d} day={d} title={plan[d].title} items={plan[d].items} isToday={d === now} minutes={estimateMinutes(plan[d], restSeconds)} busy={workout !== null} />)}
      </div>
      <VolumeSummary />
    </div>
  );
}

function DayCard({ day, title, items, isToday, minutes, busy }: { day: Day; title: string; items: PlannedExercise[]; isToday: boolean; minutes: number; busy: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section aria-label={day} className={`panel flex min-w-0 flex-col ${isToday ? 'border-edge' : ''}`}>
      <header className="px-3.5 pt-3.5">
        <p className={`text-sm ${isToday ? 'font-semibold text-coral-text' : 'text-muted'}`}>{day}{isToday && ', today'}</p>
        {items.length ? (
          <input aria-label={`${day} name`} value={title} maxLength={30} onChange={(e) => renameDay(day, e.target.value)} onBlur={(e) => !e.target.value.trim() && renameDay(day, 'Workout')} className="-mx-1 w-full rounded-md bg-transparent px-1 text-lg font-semibold hover:bg-raised focus:bg-raised" />
        ) : <p className="text-lg font-semibold text-muted">Rest</p>}
        {items.length > 0 && <p className="num text-sm text-muted">{items.reduce((n, i) => n + i.sets, 0)} sets, ~{minutes} min</p>}
      </header>
      <ul className="mt-2 flex-1 px-2">
        {items.map((item, i) => (
          <PlanItem key={item.uid} day={day} item={item} first={i === 0} last={i === items.length - 1} open={open === item.uid} onToggle={() => setOpen(open === item.uid ? null : item.uid)} />
        ))}
      </ul>
      <div className="space-y-2 p-3">
        <button type="button" className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-medium text-muted hover:bg-raised hover:text-ink" onClick={() => ui.set({ palette: { mode: 'add', day } })}><PlusIcon />Add exercise</button>
        {items.length > 0 && <button type="button" disabled={busy} title={busy ? 'Finish the workout in progress first' : undefined} className="pill pill-white w-full px-2 disabled:opacity-40" onClick={() => { startWorkout(day); window.scrollTo({ top: 0 }); }}>Start workout</button>}
      </div>
    </section>
  );
}

function PlanItem({ day, item, first, last, open, onToggle }: { day: Day; item: PlannedExercise; first: boolean; last: boolean; open: boolean; onToggle: () => void }) {
  const x = exerciseById.get(item.exerciseId);
  if (!x) return null;
  const small = 'grid size-9 place-items-center rounded-full hover:bg-line disabled:opacity-35';
  return (
    <li className={`rounded-lg ${open ? 'my-1 bg-raised' : ''}`}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start justify-between gap-2 rounded-lg px-1.5 py-2 text-left hover:bg-raised">
        <span className="min-w-0"><span className="block text-sm leading-snug font-medium">{x.name}</span><span className="num text-[13px] text-muted">{item.sets} × {item.reps}{x.timed && 's'}</span></span>
        <span className="mt-0.5 text-muted"><Chevron turn={open ? 270 : 90} /></span>
      </button>
      {open && (
        <div className="rise px-1.5 pb-2.5 text-sm">
          <div className="flex items-center justify-between"><span className="text-muted">Sets</span><Stepper label="sets" value={item.sets} min={1} max={10} onChange={(sets) => updateItem(day, item.uid, { sets })} /></div>
          <div className="flex items-center justify-between"><span className="text-muted">{x.timed ? 'Secs' : 'Reps'}</span><Stepper label={x.timed ? 'seconds' : 'reps'} value={item.reps} min={x.timed ? 5 : 1} max={x.timed ? 300 : 50} step={x.timed ? 5 : 1} onChange={(reps) => updateItem(day, item.uid, { reps })} /></div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <button type="button" className={small} disabled={first} aria-label={`Move ${x.name} up`} onClick={() => moveItem(day, item.uid, -1)}><Chevron turn={270} /></button>
            <button type="button" className={small} disabled={last} aria-label={`Move ${x.name} down`} onClick={() => moveItem(day, item.uid, 1)}><Chevron turn={90} /></button>
            <select aria-label={`Move ${x.name} to another day`} value={day} onChange={(e) => sendToDay(day, item.uid, e.target.value as Day)} className="field h-9 min-w-0 flex-1 px-1.5 text-sm">{DAYS.map((d) => <option key={d}>{d}</option>)}</select>
            <button type="button" className={small} aria-label={`Remove ${x.name}`} onClick={() => { const before = data.get().plan; removeItem(day, item.uid); toast(`${x.name} removed`, () => setPlan(before)); }}><CloseIcon /></button>
          </div>
          <button type="button" className="mt-1.5 min-h-9 px-1 font-medium underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => openExercise(x.id)}>Form guide</button>
        </div>
      )}
    </li>
  );
}

const SCALE_MAX = 24;
function VolumeSummary() {
  const plan = useData((s) => s.plan);
  const volume = useMemo(() => weeklyVolume(plan), [plan]);
  const low = MUSCLES.filter((m) => volume[m.id] < 10);
  const high = MUSCLES.filter((m) => volume[m.id] >= 19);
  const isEmpty = MUSCLES.every((m) => volume[m.id] === 0);
  return (
    <section className="panel mt-8 p-5 md:p-7" aria-label="Weekly volume">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold">Weekly volume</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">Sets per muscle. A set counts 1 for the muscle it targets and ½ for each helper.</p>
        </div>
        <button type="button" className="pill pill-line" onClick={() => { ui.set({ heatmap: true }); openTab('atlas'); }}>See it on the body</button>
      </div>
      <p className="mt-4">
        {isEmpty ? 'Add some exercises and this fills in as you go.' : high.length ? `${high.map((m) => m.name).join(', ')} may be more than you can recover from. Consider trimming a set or two.` : low.length ? `${low.length} ${low.length === 1 ? 'muscle sits' : 'muscles sit'} under 10 sets, which is fine for maintenance and light for growth.` : 'Every muscle lands in the 10 to 18 range.'}
      </p>
      <ul className="mt-5 grid gap-x-10 gap-y-1 md:grid-cols-2">
        {MUSCLES.map((m) => {
          const v = volume[m.id];
          const band = BANDS[bandOf(v)];
          return (
            <li key={m.id} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3 text-sm">
              <button type="button" className="min-h-9 truncate text-left hover:text-coral-text" onClick={() => { openTab('atlas'); ui.set({ muscle: m.id, view: muscleById[m.id].view }); }}>{m.name}</button>
              <span className="relative h-2.5 rounded-full bg-raised" title={band.label}>
                <span className="block h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, (v / SCALE_MAX) * 100)}%`, background: band.color }} />
                {[10, 19].map((t) => <i key={t} className="absolute -top-0.5 h-3.5 w-px bg-edge" style={{ left: `${(t / SCALE_MAX) * 100}%` }} />)}
              </span>
              <span className="num text-right font-medium">{formatSets(v)}</span>
            </li>
          );
        })}
      </ul>
      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">{Object.values(BANDS).map((b) => <li key={b.label} className="flex items-center gap-2"><i className="size-2.5 rounded-sm" style={{ background: b.color }} /><span className="num">{b.label}</span></li>)}</ul>
    </section>
  );
}
