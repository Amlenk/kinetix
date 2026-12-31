import type { Day, MuscleId } from './types';

export type Focus = 'Full Body' | 'Upper' | 'Lower' | 'Push' | 'Pull' | 'Legs';
export const FOCUSES: Focus[] = ['Full Body', 'Upper', 'Lower', 'Push', 'Pull', 'Legs'];

/** One exercise to fill. `main` asks for a multi-joint lift. */
export interface Slot {
  muscle: MuscleId;
  main?: boolean;
}
const main = (muscle: MuscleId): Slot => ({ muscle, main: true });
const iso = (muscle: MuscleId): Slot => ({ muscle });

/** Variants rotate when a focus repeats in the week, so days complement each other. */
export const FOCUS_SLOTS: Record<Focus, Slot[][]> = {
  'Full Body': [
    [main('quads'), main('chest'), main('lats'), iso('hamstrings'), iso('side-delts'), iso('upper-abs')],
    [main('hamstrings'), main('front-delts'), main('upper-back'), iso('quads'), iso('biceps'), iso('calves')],
    [main('glutes'), main('chest'), main('lats'), iso('rear-delts'), iso('triceps'), iso('obliques')],
  ],
  Upper: [
    [main('chest'), main('lats'), main('front-delts'), main('upper-back'), iso('side-delts'), iso('biceps'), iso('triceps')],
    [main('lats'), main('chest'), main('upper-back'), iso('side-delts'), iso('rear-delts'), iso('triceps'), iso('biceps')],
  ],
  Lower: [
    [main('quads'), main('hamstrings'), main('glutes'), iso('quads'), iso('calves'), iso('upper-abs')],
    [main('hamstrings'), main('quads'), iso('glutes'), iso('hamstrings'), iso('calves'), iso('lower-abs')],
  ],
  Push: [
    [main('chest'), main('front-delts'), main('chest'), iso('side-delts'), iso('triceps'), iso('triceps')],
    [main('front-delts'), main('chest'), iso('chest'), iso('side-delts'), iso('triceps'), iso('side-delts')],
  ],
  Pull: [
    [main('lats'), main('upper-back'), main('lats'), iso('rear-delts'), iso('biceps'), iso('biceps')],
    [main('upper-back'), main('lats'), iso('lats'), iso('rear-delts'), iso('biceps'), iso('forearms')],
  ],
  Legs: [
    [main('quads'), main('hamstrings'), main('glutes'), iso('quads'), iso('calves'), iso('lower-abs')],
    [main('hamstrings'), main('quads'), iso('hamstrings'), iso('glutes'), iso('calves'), iso('obliques')],
  ],
};

export type SplitId = 'full-3' | 'upper-lower-4' | 'ppl-3' | 'ppl-plus-5' | 'custom';
export interface Split {
  id: SplitId;
  name: string;
  detail: string;
  days: Partial<Record<Day, Focus>>;
}

export const SPLITS: Split[] = [
  { id: 'full-3', name: 'Full Body 3-Day', detail: 'Every muscle three times a week. Best for new lifters and busy weeks.', days: { Mon: 'Full Body', Wed: 'Full Body', Fri: 'Full Body' } },
  { id: 'upper-lower-4', name: 'Upper / Lower 4-Day', detail: 'Each half twice a week, with a rest day in the middle.', days: { Mon: 'Upper', Tue: 'Lower', Thu: 'Upper', Fri: 'Lower' } },
  { id: 'ppl-3', name: 'Push / Pull / Legs', detail: 'Pressing, pulling and legs, once each. Longer sessions.', days: { Mon: 'Push', Wed: 'Pull', Fri: 'Legs' } },
  { id: 'ppl-plus-5', name: 'PPL+ 5-Day', detail: 'Push, pull and legs, then an upper and a lower day.', days: { Mon: 'Push', Tue: 'Pull', Wed: 'Legs', Fri: 'Upper', Sat: 'Lower' } },
];
