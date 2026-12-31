import { useEffect, useState } from 'react';
import { CheckIcon, Chevron, CloseIcon, ConfirmButton, NumberField, PlusIcon, Toggle } from '../components/ui';
import { exerciseById } from '../data/exercises';
import { muscleById } from '../data/muscles';
import { bestE1rm, e1rmHistory, epley, lastSets } from '../lib/training';
import { formatClock, fromUnit, round, toUnit, weightText } from '../lib/units';
import { setSettings, useData, useUnit } from '../state/data';
import { canKeepAwake } from '../state/device';
import { skipRest, startRest } from '../state/rest';
import { addSet, discardWorkout, dropSet, finishWorkout, live, openTab, removeLiveExercise, toast, ui, updateSet, type LiveExercise, type LiveWorkout } from '../state/ui';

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

      <div className="mt-4 space-y-4">{workout.exercises.map((e) => <ExerciseLog key={e.uid} entry={e} onTick={() => setMessage('')} />)}</div>
      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <button type="button" className="pill pill-line" onClick={() => ui.set({ palette: { mode: 'live' } })}><PlusIcon />Add exercise</button>
        <ConfirmButton confirm="Discard it" onConfirm={() => { discardWorkout(); skipRest(); }}>Discard workout</ConfirmButton>
      </div>
    </div>
  );
}

function ExerciseLog({ entry, onTick }: { entry: LiveExercise; onTick: () => void }) {
  const unit = useUnit();
  const sessions = useData((s) => s.sessions);
  const x = exerciseById.get(entry.exerciseId)!;
  const last = lastSets(sessions, x.id);
  const record = Math.max(0, ...e1rmHistory(sessions, x.id).map((p) => p.value));
  const best = x.timed ? 0 : bestE1rm(entry.sets.filter((s) => s.done));
  const isRecord = record > 0 && best > record + 0.01;
  const cols = 'grid grid-cols-[1.75rem_minmax(0,1fr)_4.75rem_4rem_2.75rem] items-center gap-2 sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_6rem_6rem_3rem] sm:gap-3';

  return (
    <section className="panel p-4 sm:p-5" aria-label={x.name}>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{x.name}</h2>
          <p className="text-sm text-muted">{muscleById[x.muscle].name}{best > 0 && <>, estimated max <span className={`num font-medium ${isRecord ? 'text-green' : 'text-ink'}`}>{`${round(toUnit(best, unit), 1)} ${unit}`}</span>{isRecord && <span className="font-medium text-green"> New best</span>}</>}</p>
        </div>
        <button type="button" aria-label={`Remove ${x.name} from this workout`} onClick={() => removeLiveExercise(entry.uid)} className="-mt-1 -mr-2 grid size-11 place-items-center rounded-full text-muted hover:text-ink"><CloseIcon /></button>
      </header>
      <div className={`${cols} mt-3 text-sm text-muted`} aria-hidden="true">
        <span>Set</span><span>Last time</span><span className="text-center">{unit}</span><span className="text-center">{x.timed ? 'Secs' : 'Reps'}</span><span className="hidden text-right sm:block">1RM est.</span><span />
      </div>
      <ol className="mt-1">
        {entry.sets.map((s, i) => {
          const previous = last?.[i];
          return (
            <li key={i} className={`${cols} rounded-lg py-1.5 ${s.done ? 'text-ink' : ''}`}>
              <span className="num pl-1 text-muted">{i + 1}</span>
              <span className="num truncate text-sm text-muted">{previous ? `${previous.kg ? `${weightText(previous.kg, unit)} × ` : ''}${previous.reps}${x.timed ? 's' : previous.kg ? '' : ' reps'}` : '–'}</span>
              <NumberField allowZero label={`Set ${i + 1} weight in ${unit}`} value={weightText(s.kg, unit)} onCommit={(n) => updateSet(entry.uid, i, { kg: Math.min(2000, fromUnit(n, unit)) })} className="w-full" />
              <NumberField label={`Set ${i + 1} ${x.timed ? 'seconds' : 'reps'}`} value={String(s.reps)} onCommit={(n) => updateSet(entry.uid, i, { reps: Math.min(3600, Math.round(n)) })} className="w-full" />
              <span className="num hidden text-right text-sm sm:block">{!x.timed && s.kg > 0 ? round(toUnit(epley(s.kg, s.reps), unit), 1) : '–'}</span>
              <button
                type="button"
                role="checkbox"
                aria-checked={s.done}
                aria-label={`Set ${i + 1} done`}
                onClick={() => {
                  updateSet(entry.uid, i, { done: !s.done });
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
      <div className="mt-2 flex gap-4 text-sm font-medium">
        <button type="button" className="min-h-10 text-muted hover:text-ink" onClick={() => addSet(entry.uid)}>Add set</button>
        {entry.sets.length > 1 && <button type="button" className="min-h-10 text-muted hover:text-ink" onClick={() => dropSet(entry.uid)}>Remove last set</button>}
      </div>
      {x.equipment === 'bodyweight' && !x.timed && <p className="text-sm text-muted">Enter added weight only. Leave 0 for bodyweight.</p>}
    </section>
  );
}
