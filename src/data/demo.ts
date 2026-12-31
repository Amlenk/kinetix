import { addDays, weekStart } from '../lib/dates';
import type { Session } from './types';

/** Starting loads in kg and the weekly jump that the sample lifter manages. */
const PROGRAM: { offset: number; title: string; lifts: [id: string, start: number, gain: number, reps: number][] }[] = [
  { offset: 0, title: 'Upper', lifts: [['barbell-bench-press', 60, 1.25, 6], ['barbell-row', 55, 1.25, 8], ['db-shoulder-press', 18, 0.5, 10], ['lat-pulldown', 50, 1.25, 10], ['db-lateral-raise', 8, 0.25, 15], ['barbell-curl', 25, 0.5, 10]] },
  { offset: 1, title: 'Lower', lifts: [['barbell-back-squat', 80, 2.5, 6], ['barbell-rdl', 70, 2.5, 8], ['leg-press', 120, 5, 10], ['seated-leg-curl', 35, 1.25, 12], ['standing-calf-machine', 60, 2.5, 12]] },
  { offset: 3, title: 'Upper', lifts: [['incline-db-press', 22, 0.75, 10], ['pull-up', 0, 0.75, 6], ['barbell-overhead-press', 35, 0.75, 6], ['seated-cable-row', 50, 1.25, 10], ['rope-pushdown', 20, 0.75, 12]] },
  { offset: 4, title: 'Lower', lifts: [['barbell-deadlift', 100, 2.5, 5], ['bulgarian-split-squat', 14, 0.75, 8], ['barbell-hip-thrust', 80, 3.75, 8], ['leg-extension', 40, 1.25, 12], ['cable-crunch', 30, 1.25, 12]] },
];

/** Repeatable pseudo-random numbers, so the demo looks the same every time. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Ten weeks of sample sessions that end today, flagged so they can be removed cleanly. */
export function demoSessions(today: string): Session[] {
  const random = seeded(42);
  const first = addDays(weekStart(today), -9 * 7);
  const out: Session[] = [];
  for (let week = 0; week < 10; week++) {
    const deload = week === 5;
    for (const day of PROGRAM) {
      const date = addDays(first, week * 7 + day.offset);
      const skip = random() < 0.07;
      const wobble = random();
      if (date > today || skip) continue;
      out.push({
        id: `demo-${date}`,
        date,
        title: day.title,
        seconds: Math.round(2900 + wobble * 1300),
        demo: true,
        entries: day.lifts.map(([exerciseId, start, gain, reps]) => {
          const target = (start + gain * week) * (deload ? 0.85 : 1);
          const kg = Math.round(target / 1.25) * 1.25;
          return {
            exerciseId,
            sets: [0, 1, 2].map((n) => ({ kg, reps: Math.max(3, reps + (n === 0 && random() > 0.6 ? 1 : 0) - (n === 2 && random() > 0.5 ? 1 : 0)) })),
          };
        }),
      });
    }
  }
  return out;
}
