import { useEffect, useState } from 'react';
import { CheckIcon, Chevron, CloseIcon, ConfirmButton, MinusIcon, Modal, NumberField, PlusIcon, SwapIcon, Toggle } from '../components/ui';
import { EQUIPMENT_LABEL, exerciseById } from '../data/exercises';
import { muscleById } from '../data/muscles';
import { bestE1rm, e1rmHistory, epley, lastSets } from '../lib/training';
import { formatClock, fromUnit, round, toUnit, weightStep, weightText } from '../lib/units';
import { addSetTo, aimText, copyAbove, copyTarget, dropLastSet, fillFromLast, ghosts, patchSet, stepWeight, swapChoices, swapExercise, toggleDone, toggleWarmup, type LiveExercise, type LiveWorkout } from '../lib/workout';
import { setSettings, useData, useUnit } from '../state/data';
import { canKeepAwake } from '../state/device';
import { skipRest, startRest } from '../state/rest';
import { discardWorkout, editLive, finishWorkout, live, openTab, removeLiveExercise, toast, ui, useUi } from '../state/ui';

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="num">{formatClock((now - since) / 1000)}</span>;
}

export function Workout({ workout }: { workout: LiveWorkout }) {
  const [message, setMessage] = useState('');
  const keepAwake = useData((s) => s.settings.keepAwake);
  const sets = workout.exercises.flatMap((e) => e.sets);
  const done = sets.filter((s) => s.done).length;

  const finish = () => {
    if (!finishWorkout()) return setMessage('Tick at least one set before you finish, or discard the workout.');
    skipRest();
    openTab('progress');
    toast(`Saved. ${done} ${done === 1 ? 'set' : 'sets'} logged`);
  };

  return (
    <div className="page max-w-4xl pb-44">
      <button type="button" onClick={() => live.set({ open: false })} className="-ml-2 flex min-h-11 items-center gap-1 px-2 text-sm text-muted hover:text-ink"><Chevron turn={180} />My Week</button>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold">{workout.title}</h1>
          <p className="mt-1 text-muted"><Elapsed since={workout.startedAt} />, <span className="num">{done}</span> of <span className="num">{sets.length}</span> sets done</p>
        </div>
        <button type="button" className="pill pill-white" onClick={finish}>Finish workout</button>
      </header>
      <div className="mt-4 h-1 rounded-full bg-raised"><div className="h-full rounded-full bg-green transition-[width]" style={{ width: `${sets.length ? (done / sets.length) * 100 : 0}%` }} /></div>
      {canKeepAwake && <div className="-ml-2 mt-2 text-muted"><Toggle label="Keep screen on" on={keepAwake} onChange={(on) => setSettings({ keepAwake: on })} /></div>}
      <p role="alert" className="mt-2 text-sm text-amber">{message}</p>

      <p className="text-sm text-muted">Gray numbers are from last time. Tick a set to accept them. Tap a set number to mark it <span className="num font-medium text-ink">W</span>, a warm-up.</p>

      <div className="mt-4 space-y-4">{workout.exercises.map((e) => <ExerciseLog key={e.uid} entry={e} onTick={() => setMessage('')} />)}</div>
      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <button type="button" className="pill pill-line" onClick={() => ui.set({ palette: { mode: 'live' } })}><PlusIcon />Add exercise</button>
        <ConfirmButton confirm="Discard it" onConfirm={() => { discardWorkout(); skipRest(); }}>Discard workout</ConfirmButton>
      </div>
      <SwapSheet workout={workout} />
    </div>
  );
}

function ExerciseLog({ entry, onTick }: { entry: LiveExercise; onTick: () => void }) {
  const unit = useUnit();
  const sessions = useData((s) => s.sessions);
  const x = exerciseById.get(entry.exerciseId)!;
  const { uid } = entry;
  const last = lastSets(sessions, x.id);
  const ghost = ghosts(entry, last);
  const aim = aimText(last, x, unit);
  const record = Math.max(0, ...e1rmHistory(sessions, x.id).map((p) => p.value));
  const best = x.timed ? 0 : bestE1rm(entry.sets.filter((s) => s.done).map((s) => ({ kg: s.kg ?? 0, reps: s.reps ?? 0, ...(s.warmup && { warmup: s.warmup }) })));
  const isRecord = record > 0 && best > record + 0.01;
  const open = entry.sets.some((s) => !s.done && !s.warmup);
  const cols = 'grid grid-cols-[2.25rem_2.75rem_minmax(3.25rem,1fr)_2.75rem_3.25rem_2.75rem] items-center gap-1 sm:grid-cols-[2.5rem_minmax(0,1fr)_2.75rem_6rem_2.75rem_5rem_5rem_3rem] sm:gap-2';
  const step = 'grid size-11 place-items-center rounded-full border border-edge text-ink hover:border-ink disabled:opacity-35';
  const quick = 'min-h-11 text-sm font-medium text-muted hover:text-ink';
  let working = 0;

  return (
    <section className="panel p-3 sm:p-5" aria-label={x.name}>
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0 pl-1">
          <h2 className="text-lg font-semibold">{x.name}</h2>
        </div>
        <div className="-mt-1 -mr-1 flex shrink-0">
          <button type="button" aria-label={`Swap ${x.name} for this workout`} onClick={() => ui.set({ swap: uid })} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-muted hover:bg-raised hover:text-ink"><SwapIcon />Swap</button>
          <button type="button" aria-label={`Remove ${x.name} from this workout`} onClick={() => removeLiveExercise(uid)} className="grid size-11 place-items-center rounded-full text-muted hover:text-ink"><CloseIcon /></button>
        </div>
      </header>
      {aim && <p className="num mt-1 ml-1 inline-block rounded-lg bg-raised px-2 py-1 text-xs sm:text-sm">{aim}</p>}
      <p className="mt-1 pl-1 text-sm text-muted">{muscleById[x.muscle].name}{best > 0 && <>, estimated max <span className={`num font-medium ${isRecord ? 'text-green' : 'text-ink'}`}>{`${round(toUnit(best, unit), 1)} ${unit}`}</span>{isRecord && <span className="font-medium text-green"> New best</span>}</>}</p>
      <div className={`${cols} mt-3 text-sm text-muted`} aria-hidden="true">
        <span className="pl-2">Set</span><span className="hidden sm:block">Last time</span><span className="col-span-3 text-center">{unit}</span><span className="text-center">{x.timed ? 'Secs' : 'Reps'}</span><span className="hidden text-right sm:block">1RM est.</span><span />
      </div>
      <ol className="mt-1">
        {entry.sets.map((s, i) => {
          const g = ghost[i]!;
          const previous = s.warmup ? undefined : last?.[working];
          if (!s.warmup) working += 1;
          const kg = s.kg ?? g.kg;
          const reps = s.reps ?? g.reps;
          const name = s.warmup ? 'Warm-up' : `Set ${working}`;
          const nudge = (by: -1 | 1) => editLive((w) => patchSet(w, uid, i, { kg: stepWeight(kg, by, unit) }));
          return (
            <li key={i} className={`${cols} rounded-lg py-1 ${s.warmup ? 'opacity-75' : ''}`}>
              <button type="button" aria-pressed={!!s.warmup} aria-label={`${name}, row ${i + 1}. ${s.warmup ? 'Make it a working set' : 'Mark as warm-up'}`} onClick={() => editLive((w) => toggleWarmup(w, uid, i))} className={`num grid size-9 place-items-center rounded-full text-sm font-medium ${s.warmup ? 'bg-amber text-canvas' : 'text-muted hover:bg-raised hover:text-ink'}`}>{s.warmup ? 'W' : working}</button>
              <span className="num hidden truncate text-sm text-muted sm:block">{previous ? `${previous.kg ? `${weightText(previous.kg, unit)} × ` : ''}${previous.reps}${x.timed ? 's' : previous.kg ? '' : ' reps'}` : '–'}</span>
              <button type="button" className={step} aria-label={`${name}, ${weightStep(unit)} ${unit} less`} disabled={kg <= 0} onClick={() => nudge(-1)}><MinusIcon /></button>
              <NumberField allowZero label={`${name} weight in ${unit}`} value={s.kg === null ? '' : weightText(s.kg, unit)} placeholder={weightText(g.kg, unit)} onClear={() => editLive((w) => patchSet(w, uid, i, { kg: null }))} onCommit={(n) => editLive((w) => patchSet(w, uid, i, { kg: Math.min(2000, fromUnit(n, unit)) }))} className="h-11 w-full px-1" />
              <button type="button" className={step} aria-label={`${name}, ${weightStep(unit)} ${unit} more`} onClick={() => nudge(1)}><PlusIcon /></button>
              <NumberField label={`${name} ${x.timed ? 'seconds' : 'reps'}`} value={s.reps === null ? '' : String(s.reps)} placeholder={String(g.reps)} onClear={() => editLive((w) => patchSet(w, uid, i, { reps: null }))} onCommit={(n) => editLive((w) => patchSet(w, uid, i, { reps: Math.min(3600, Math.max(1, Math.round(n))) }))} className="h-11 w-full px-1" />
              <span className="num hidden text-right text-sm sm:block">{!x.timed && !s.warmup && kg > 0 ? round(toUnit(epley(kg, reps), unit), 1) : '–'}</span>
              <button
                type="button"
                role="checkbox"
                aria-checked={s.done}
                aria-label={`${name} done`}
                onClick={() => {
                  editLive((w) => toggleDone(w, uid, i, last));
                  onTick();
                  if (!s.done) startRest();
                }}
                className={`grid size-11 place-items-center justify-self-end rounded-full border transition-colors ${s.done ? 'border-green bg-green text-canvas' : 'border-edge text-transparent hover:border-ink hover:text-muted'}`}
              >
                <CheckIcon />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-1 flex flex-wrap gap-x-5 pl-1">
        {last && open && <button type="button" className={quick} onClick={() => editLive((w) => fillFromLast(w, uid, last))}>Fill from last</button>}
        {copyTarget(entry.sets) >= 0 && <button type="button" className={quick} onClick={() => editLive((w) => copyAbove(w, uid, last))}>Copy set above</button>}
        <button type="button" className={quick} onClick={() => editLive((w) => addSetTo(w, uid))}>Add set</button>
        {entry.sets.length > 1 && <button type="button" className={quick} onClick={() => editLive((w) => dropLastSet(w, uid))}>Remove last set</button>}
      </div>
      {x.equipment === 'bodyweight' && !x.timed && <p className="pl-1 text-sm text-muted">Enter added weight only. Leave 0 for bodyweight.</p>}
    </section>
  );
}

function SwapSheet({ workout }: { workout: LiveWorkout }) {
  const uid = useUi((s) => s.swap);
  const entry = workout.exercises.find((e) => e.uid === uid);
  const from = entry && exerciseById.get(entry.exerciseId);
  const close = () => ui.set({ swap: null });
  const done = entry?.sets.filter((s) => s.done).length ?? 0;
  const choose = (id: string) => {
    const before = live.get().workout;
    editLive((w) => swapExercise(w, uid!, id));
    close();
    toast(`Swapped to ${exerciseById.get(id)!.name}`, () => live.set({ workout: before }));
  };
  return (
    <Modal open={!!from} onClose={close} label="Swap exercise">
      {from && (
        <div className="max-h-[88dvh] overflow-y-auto">
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-card py-3 pr-3 pl-5">
            <div className="py-1.5"><h2 className="text-xl font-semibold">Swap {from.name}</h2><p className="text-sm text-muted">For this workout only. My Week stays as it is.{done > 0 && ` Your ${done} finished ${done === 1 ? 'set stays' : 'sets stay'} logged.`}</p></div>
            <button type="button" onClick={close} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-raised"><CloseIcon /></button>
          </div>
          <ul className="px-5 pb-3">
            {swapChoices(from.id, workout.exercises.map((e) => e.exerciseId)).map(({ id, why }) => {
              const to = exerciseById.get(id)!;
              return (
                <li key={id} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => choose(id)} className="w-full py-3.5 text-left hover:text-coral-text">
                    <span className="block font-medium">{to.name}</span>
                    <span className="block text-sm text-muted">{EQUIPMENT_LABEL[to.equipment]}, {to.region}{why && `. ${why}`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}
