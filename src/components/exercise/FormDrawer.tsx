import { useEffect, useRef } from 'react';
import { EQUIPMENT_LABEL, exerciseById, TIER_LABEL } from '../../data/exercises';
import { muscleById } from '../../data/muscles';
import type { Exercise } from '../../data/types';
import { closeExercise, openExercise } from '../../state/ui';
import { CloseIcon } from '../ui';
import { AddToDay } from './AddToDay';
import { MotionDiagram } from './MotionDiagram';

export function FormDrawer({ exercise: x }: { exercise: Exercise }) {
  const swap = exerciseById.get(x.swap.id)!;
  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('dialog[open]') && closeExercise();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [x]);

  return (
    <aside aria-label={`Form guide: ${x.name}`} className="drawer flex flex-col bg-card lg:absolute lg:inset-0 lg:z-10">
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 pt-5 pb-4">
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} data-leader-target="" className="w-fit text-2xl leading-tight font-semibold outline-none">{x.name}</h2>
          <p className="mt-1 text-sm text-muted">{TIER_LABEL[x.tier]}, {EQUIPMENT_LABEL[x.equipment].toLowerCase()}. <span className="num">{x.sets} × {x.reps}{x.timed && 's'}</span></p>
        </div>
        <button type="button" onClick={closeExercise} aria-label="Close form guide" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-raised"><CloseIcon /></button>
      </div>

      <div ref={scroller} className="flex-1 space-y-7 overflow-y-auto overscroll-contain px-5 py-5">
        <MotionDiagram key={x.id} exercise={x} />

        <section>
          <h3 className="font-semibold">Muscles worked</h3>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            <li className="flex items-center gap-2 rounded-full bg-raised px-3 py-1.5"><i className="size-2.5 rounded-full bg-coral" />{muscleById[x.muscle].name}<span className="text-muted">{x.region}</span></li>
            {x.secondary.map((m) => <li key={m} className="flex items-center gap-2 rounded-full bg-raised px-3 py-1.5"><i className="size-2.5 rounded-full bg-amber" />{muscleById[m].name}</li>)}
          </ul>
        </section>

        <section>
          <h3 className="font-semibold">Do it well</h3>
          <ol className="mt-2 space-y-2.5">
            {x.cues.map((cue, i) => <li key={cue} className="grid grid-cols-[1.5rem_1fr]"><span className="num text-coral-text">{i + 1}</span>{cue}</li>)}
          </ol>
        </section>

        <section className="rounded-xl bg-raised p-4">
          <h3 className="text-sm text-muted">Joint-safe alternative</h3>
          <p className="mt-1 text-lg font-semibold">{swap.name}</p>
          <p className="mt-1">{x.swap.why}</p>
          <button type="button" onClick={() => openExercise(swap.id)} className="pill pill-line mt-3">See this move</button>
        </section>
        <p className="text-sm text-muted">Stop if you feel sharp or spreading pain. General guidance only, not medical advice.</p>
      </div>

      <div className="border-t border-line px-5 py-4">
        <p className="mb-2 text-sm font-medium">Add to my week</p>
        <AddToDay exerciseId={x.id} />
      </div>
    </aside>
  );
}
