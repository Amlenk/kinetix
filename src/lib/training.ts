import { exerciseById } from '../data/exercises';
import { MUSCLES } from '../data/muscles';
import { DAYS, type Day, type LoggedSet, type MuscleId, type Session, type WeekPlan } from '../data/types';
import { addDays, today, weekStart } from './dates';

/** Epley: weight x (1 + reps / 30). A single is already a one-rep max. Best below about 10 reps. */
export function epley(kg: number, reps: number): number {
  if (kg <= 0 || reps <= 0) return 0;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

/** Warm-ups are in the log for reference. Nothing below counts them. */
export const workingSets = (sets: LoggedSet[]) => sets.filter((s) => !s.warmup);
export const bestE1rm = (sets: LoggedSet[]) => workingSets(sets).reduce((best, s) => Math.max(best, epley(s.kg, s.reps)), 0);
export const tonnage = (session: Session) =>
  session.entries.reduce((sum, e) => sum + (exerciseById.get(e.exerciseId)?.timed ? 0 : workingSets(e.sets).reduce((a, s) => a + s.kg * s.reps, 0)), 0);

export type Volume = Record<MuscleId, number>;
const emptyVolume = () => Object.fromEntries(MUSCLES.map((m) => [m.id, 0])) as Volume;

/** Weekly sets per muscle. A set counts 1 for the target and 0.5 for each helper. */
export function weeklyVolume(plan: WeekPlan): Volume {
  const volume = emptyVolume();
  for (const day of DAYS)
    for (const item of plan[day].items) {
      const exercise = exerciseById.get(item.exerciseId);
      if (!exercise) continue;
      volume[exercise.muscle] += item.sets;
      for (const m of exercise.secondary) volume[m] += item.sets * 0.5;
    }
  return volume;
}

export interface VolumePart {
  exerciseId: string;
  name: string;
  days: Day[];
  sets: number;
  /** 1 for the target muscle, 0.5 for a helper. */
  factor: 1 | 0.5;
}
/** The exercises behind one muscle's weekly score. The parts always add up to weeklyVolume. */
export function volumeParts(plan: WeekPlan, muscle: MuscleId): VolumePart[] {
  const parts = new Map<string, VolumePart>();
  for (const day of DAYS)
    for (const item of plan[day].items) {
      const x = exerciseById.get(item.exerciseId);
      const factor = x?.muscle === muscle ? 1 : x?.secondary.includes(muscle) ? 0.5 : 0;
      if (!x || !factor) continue;
      const part = parts.get(x.id) ?? { exerciseId: x.id, name: x.name, days: [], sets: 0, factor };
      parts.set(x.id, { ...part, sets: part.sets + item.sets, days: part.days.includes(day) ? part.days : [...part.days, day] });
    }
  return [...parts.values()].sort((a, b) => b.sets * b.factor - a.sets * a.factor);
}
/** "12 sets = Bench Press (4) + Chest Dip (4 × 0.5 helper)" */
export const volumeSum = (parts: VolumePart[]) =>
  `${formatSets(parts.reduce((n, p) => n + p.sets * p.factor, 0))} sets = ${parts.map((p) => `${p.name} (${p.sets}${p.factor === 1 ? '' : ' × 0.5 helper'})`).join(' + ')}`;

export type VolumeBand = 'none' | 'low' | 'solid' | 'high';
export const BANDS: Record<VolumeBand, { label: string; color: string; light: string; dark: string }> = {
  none: { label: '0 sets', color: '#55555c', light: '#6b6b73', dark: '#36363b' },
  low: { label: '1–9 sets', color: '#d99a2b', light: '#f0b84f', dark: '#8a5c10' },
  solid: { label: '10–18 sets', color: '#2fa872', light: '#52cf96', dark: '#17633f' },
  high: { label: '19+ sets', color: '#d3323a', light: '#f2595f', dark: '#7d1519' },
};
export function bandOf(sets: number): VolumeBand {
  if (sets <= 0) return 'none';
  if (sets < 10) return 'low';
  return sets < 19 ? 'solid' : 'high';
}
export const formatSets = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/* Progress --------------------------------------------------------------- */

export const byDate = (sessions: Session[]) => [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

export interface Point {
  date: string;
  value: number;
  set: LoggedSet;
}

/** Best estimated max per training day for one exercise. */
export function e1rmHistory(sessions: Session[], exerciseId: string): Point[] {
  const best = new Map<string, Point>();
  for (const s of sessions)
    for (const entry of s.entries)
      if (entry.exerciseId === exerciseId)
        for (const set of workingSets(entry.sets)) {
          const value = epley(set.kg, set.reps);
          if (value > (best.get(s.date)?.value ?? 0)) best.set(s.date, { date: s.date, value, set });
        }
  return [...best.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function weeklyTonnage(sessions: Session[], weeks: number, now = today()): { week: string; kg: number; sessions: number }[] {
  const first = addDays(weekStart(now), -7 * (weeks - 1));
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(first, i * 7), kg: 0, sessions: 0 }));
  const index = new Map(out.map((w) => [w.week, w]));
  for (const s of sessions) {
    const week = index.get(weekStart(s.date));
    if (week) {
      week.kg += tonnage(s);
      week.sessions += 1;
    }
  }
  return out;
}

/** Weeks in a row with at least one session. The current week only counts once you train. */
export function weekStreak(sessions: Session[], now = today()): number {
  const trained = new Set(sessions.map((s) => weekStart(s.date)));
  let week = weekStart(now);
  if (!trained.has(week)) week = addDays(week, -7);
  let streak = 0;
  while (trained.has(week)) {
    streak += 1;
    week = addDays(week, -7);
  }
  return streak;
}

/** Working sets from the last time this exercise was logged. Days with only warm-ups are skipped. */
export function lastSets(sessions: Session[], exerciseId: string): LoggedSet[] | null {
  for (const session of byDate(sessions).reverse()) {
    const sets = session.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => workingSets(e.sets));
    if (sets.length) return sets;
  }
  return null;
}
