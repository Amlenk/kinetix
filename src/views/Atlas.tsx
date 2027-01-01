import { useMemo, useRef, useState } from 'react';
import { AnatomyViewport, type AnatomyHandle } from '../components/anatomy/AnatomyViewport';
import { VolumeBreakdown } from '../components/anatomy/VolumeBreakdown';
import { LeaderLine } from '../components/anatomy/LeaderLine';
import { ViewportBar, ViewportNotes } from '../components/anatomy/ViewportBar';
import { ExercisePanel } from '../components/exercise/ExercisePanel';
import { exerciseById } from '../data/exercises';
import type { MuscleId } from '../data/types';
import { weeklyVolume } from '../lib/training';
import { useData } from '../state/data';
import { selectMuscle, ui, useUi } from '../state/ui';

export function Atlas() {
  const view = useUi((s) => s.view);
  const muscle = useUi((s) => s.muscle);
  const heatmap = useUi((s) => s.heatmap);
  const skipLegs = useUi((s) => s.skipLegs);
  const exerciseId = useUi((s) => s.exerciseId);
  const breakdown = useUi((s) => s.breakdown && s.heatmap);
  const plan = useData((s) => s.plan);
  const volume = useMemo(() => weeklyVolume(plan), [plan]);
  const [zoom, setZoom] = useState(1);
  const [hovered, setHovered] = useState<MuscleId | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const figure = useRef<AnatomyHandle>(null);
  const exercise = exerciseId ? exerciseById.get(exerciseId) : undefined;

  return (
    <div ref={stage} className="relative grid grid-cols-1 lg:h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(25rem,29rem)]">
      <div className="relative h-[62dvh] min-h-[27rem] bg-[radial-gradient(ellipse_at_50%_42%,#232327,#111_68%)] lg:h-full">
        <div className="absolute inset-x-0 top-4 bottom-29 sm:bottom-20">
          <AnatomyViewport
            ref={figure}
            view={view}
            selected={muscle}
            secondary={exercise?.secondary ?? []}
            heat={heatmap ? volume : null}
            dimLower={skipLegs}
            focus={!!exercise}
            zoom={zoom}
            onSelect={(m) => { selectMuscle(m); if (heatmap) ui.set({ breakdown: true }); }}
            onHover={setHovered}
          />
        </div>
        <ViewportNotes volume={volume} hovered={hovered} />
        {breakdown && <VolumeBreakdown plan={plan} muscle={muscle} />}
        <ViewportBar zoom={zoom} onZoom={setZoom} />
      </div>
      <section aria-label="Exercises" className="border-line max-lg:border-t lg:min-h-0 lg:border-l"><ExercisePanel /></section>
      <LeaderLine stage={stage} figure={figure} watch={`${view}-${muscle}-${exerciseId}-${zoom}`} />
    </div>
  );
}
