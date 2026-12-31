import { useState } from 'react';
import { drillsFor, STRETCHES, WARMUPS } from '../../data/drills';
import { EQUIPMENT_LABEL, exerciseById, exercisesFor, FILTERS, TIER_LABEL } from '../../data/exercises';
import { MUSCLES, muscleById } from '../../data/muscles';
import type { Drill, Exercise, MuscleId } from '../../data/types';
import { formatClock } from '../../lib/units';
import { startRest } from '../../state/rest';
import { openExercise, selectMuscle, ui, useUi, type PanelTab } from '../../state/ui';
import { Chevron, PlayIcon, PlusIcon, UnderlineTabs } from '../ui';
import { AddToDay } from './AddToDay';
import { FormDrawer } from './FormDrawer';

const TABS: { id: PanelTab; label: string }[] = [
  { id: 'warmup', label: 'Warm-up' },
  { id: 'exercises', label: 'Exercises' },
  { id: 'stretch', label: 'Stretch' },
];

export function ExercisePanel() {
  const muscle = useUi((s) => s.muscle);
  const tab = useUi((s) => s.panel);
  const filter = useUi((s) => s.filter);
  const exerciseId = useUi((s) => s.exerciseId);
  const info = muscleById[muscle];
  const list = exercisesFor(muscle, filter);
  const open = exerciseId ? exerciseById.get(exerciseId) : undefined;

  // On a phone the form guide takes the place of the list. On a desktop it slides over it.
  const hidden = open ? 'max-lg:hidden' : '';

  return (
    <div className="relative flex h-full min-h-[36rem] flex-col bg-card">
      <div className={`px-5 pt-5 ${hidden}`}>
        <div className="flex items-center justify-between gap-3">
          <div data-leader-target="" className="relative flex w-fit min-w-0 items-center gap-2 rounded-lg focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-ink">
            <h1 className="truncate text-3xl leading-tight font-semibold">{info.name}</h1>
            <Chevron turn={90} />
            <select aria-label="Muscle" value={muscle} onChange={(e) => selectMuscle(e.target.value as MuscleId)} className="absolute inset-0 w-full appearance-none text-base opacity-0">
              {MUSCLES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <button type="button" className="pill pill-line shrink-0" disabled={!list[0]} onClick={() => list[0] && openExercise(list[0].id)}>Show the move</button>
        </div>
        <p className="mt-1.5 text-sm text-muted">{info.job}</p>
        <div className="mt-3 border-b border-line"><UnderlineTabs label="Section" value={tab} options={TABS} onChange={(id) => ui.set({ panel: id })} /></div>
        {tab === 'exercises' && (
          <div role="group" aria-label="Equipment" className="-mx-5 flex gap-0.5 overflow-x-auto px-3 pt-3 pb-1 no-scrollbar">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={f.id === filter} onClick={() => ui.set({ filter: f.id })} className={`min-h-9 shrink-0 rounded-full px-2.5 text-sm font-medium ${f.id === filter ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}>{f.label}</button>
            ))}
          </div>
        )}
      </div>

      <div key={`${muscle}-${tab}-${filter}`} className={`flex-1 overflow-y-auto px-5 lg:overscroll-contain ${hidden}`}>
        {tab === 'exercises' && <ul>{list.map((x) => <ExerciseRow key={x.id} exercise={x} />)}</ul>}
        {tab === 'warmup' && <DrillList drills={drillsFor(WARMUPS, muscle)} intro="Do two or three of these, then a light set or two of your first exercise." />}
        {tab === 'stretch' && <DrillList drills={drillsFor(STRETCHES, muscle)} intro="Best after training or on its own. Ease in until you feel a mild pull, never pain." />}
      </div>

      <div className={`sticky bottom-0 border-t border-line bg-card px-5 py-4 max-lg:bottom-(--dock) ${hidden}`}>
        <button type="button" className="pill pill-white min-h-12 w-full text-base" onClick={() => ui.set({ generator: true })}>Build my week</button>
      </div>
      {open && <FormDrawer exercise={open} />}
    </div>
  );
}

function ExerciseRow({ exercise: x }: { exercise: Exercise }) {
  const [adding, setAdding] = useState(false);
  return (
    <li className="border-b border-line">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => openExercise(x.id)} className="group min-w-0 flex-1 py-3.5 text-left">
          <span className="block font-medium group-hover:text-coral-text">{x.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
            <span className="rounded-md bg-raised px-2 py-0.5 text-ink">{x.region}</span>
            {EQUIPMENT_LABEL[x.equipment]}, {TIER_LABEL[x.tier].toLowerCase()}
          </span>
        </button>
        <button type="button" aria-expanded={adding} aria-label={`Add ${x.name} to my week`} onClick={() => setAdding(!adding)} className={`grid size-11 shrink-0 place-items-center rounded-full border ${adding ? 'rotate-45 border-ink' : 'border-edge hover:border-ink'} transition-transform`}><PlusIcon /></button>
      </div>
      {adding && <div className="rise pb-4"><AddToDay exerciseId={x.id} onDone={() => setAdding(false)} /></div>}
    </li>
  );
}

function DrillList({ drills, intro }: { drills: Drill[]; intro: string }) {
  return (
    <>
      <p className="py-3.5 text-sm text-muted">{intro}</p>
      <ul className="border-t border-line">
        {drills.map((x) => (
          <li key={x.id} className="flex items-start gap-3 border-b border-line py-3.5">
            <div className="flex-1">
              <h3 className="font-medium">{x.name}</h3>
              <p className="num text-sm text-coral-text">{x.dose}</p>
              <p className="mt-1 text-sm text-muted">{x.how}</p>
            </div>
            <button type="button" className="pill pill-line px-3.5" aria-label={`Start ${x.name} timer, ${x.seconds} seconds`} onClick={() => startRest(x.seconds, x.name)}><PlayIcon /><span className="num">{formatClock(x.seconds)}</span></button>
          </li>
        ))}
      </ul>
    </>
  );
}
