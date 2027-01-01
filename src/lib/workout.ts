import { EXERCISES, exerciseById } from '../data/exercises';
import type { Exercise, LoggedExercise, LoggedSet } from '../data/types';
import { newId } from './generator';
import { formatWeight, fromUnit, round, toUnit, weightStep, weightText, type WeightUnit } from './units';

/** Empty fields are null. They show the ghost value from last time until something is typed or ticked. */
export interface LiveSet {
  kg: number | null;
  reps: number | null;
  done: boolean;
  warmup?: true;
}
export interface LiveExercise {
  uid: string;
  exerciseId: string;
  sets: LiveSet[];
  /** Planned reps, used when there is no history. */
  reps?: number;
}
export interface LiveWorkout {
  title: string;
  startedAt: number;
  exercises: LiveExercise[];
}

export const newLiveExercise = (exerciseId: string, sets: number, reps: number): LiveExercise => ({
  uid: newId(), exerciseId, reps, sets: Array.from({ length: Math.max(1, sets) }, () => ({ kg: null, reps: null, done: false })),
});

/** What each set would be logged as if nobody typed anything. `last` holds working sets only. */
export function ghosts(entry: LiveExercise, last: LoggedSet[] | null): LoggedSet[] {
  const reps = entry.reps ?? exerciseById.get(entry.exerciseId)?.reps ?? 10;
  let working = 0;
  return entry.sets.map((s) => {
    // Warm-ups have no target: last week's working weight would be a bad suggestion.
    if (s.warmup) return { kg: 0, reps };
    const from = last?.[Math.min(working, last.length - 1)];
    working += 1;
    return from ? { kg: from.kg, reps: from.reps } : { kg: 0, reps };
  });
}
const settle = (s: LiveSet, ghost: LoggedSet): LiveSet => ({ ...s, kg: s.kg ?? ghost.kg, reps: s.reps ?? ghost.reps });

const change = (w: LiveWorkout, uid: string, edit: (e: LiveExercise) => LiveExercise): LiveWorkout => ({ ...w, exercises: w.exercises.map((e) => (e.uid === uid ? edit(e) : e)) });
const changeSets = (w: LiveWorkout, uid: string, edit: (sets: LiveSet[], e: LiveExercise) => LiveSet[]) => change(w, uid, (e) => ({ ...e, sets: edit(e.sets, e) }));

export const patchSet = (w: LiveWorkout, uid: string, index: number, patch: Partial<LiveSet>) => changeSets(w, uid, (sets) => sets.map((s, i) => (i === index ? { ...s, ...patch } : s)));

/** Ticking an empty set accepts its ghost values, so repeating last time takes one tap. */
export const toggleDone = (w: LiveWorkout, uid: string, index: number, last: LoggedSet[] | null) =>
  changeSets(w, uid, (sets, e) => sets.map((s, i) => (i !== index ? s : s.done ? { ...s, done: false } : { ...settle(s, ghosts(e, last)[i]!), done: true })));

export const toggleWarmup = (w: LiveWorkout, uid: string, index: number) =>
  changeSets(w, uid, (sets) => sets.map((s, i) => {
    if (i !== index) return s;
    const { warmup, ...rest } = s;
    return warmup ? rest : { ...rest, warmup: true };
  }));

/** Writes last session's numbers into every working set that is still open. */
export const fillFromLast = (w: LiveWorkout, uid: string, last: LoggedSet[] | null) =>
  changeSets(w, uid, (sets, e) => {
    const ghost = ghosts(e, last);
    return sets.map((s, i) => (s.done || s.warmup ? s : { ...s, ...ghost[i]! }));
  });

/** The next open set that has one above it, which is where "Copy set above" writes. */
export const copyTarget = (sets: LiveSet[]) => sets.findIndex((s, i) => i > 0 && !s.done && !s.warmup && !sets[i - 1]!.warmup);
export const copyAbove = (w: LiveWorkout, uid: string, last: LoggedSet[] | null) =>
  changeSets(w, uid, (sets, e) => {
    const at = copyTarget(sets);
    if (at < 0) return sets;
    const above = settle(sets[at - 1]!, ghosts(e, last)[at - 1]!);
    return sets.map((s, i) => (i === at ? { ...s, kg: above.kg, reps: above.reps } : s));
  });

export const addSetTo = (w: LiveWorkout, uid: string) => changeSets(w, uid, (sets) => [...sets, { kg: null, reps: null, done: false }]);
export const dropLastSet = (w: LiveWorkout, uid: string) => changeSets(w, uid, (sets) => (sets.length > 1 ? sets.slice(0, -1) : sets));

/** One plate jump up or down, from whatever the field shows. */
export function stepWeight(shownKg: number, by: -1 | 1, unit: WeightUnit): number {
  const next = round(toUnit(shownKg, unit), 2) + by * weightStep(unit);
  return Math.min(2000, Math.max(0, fromUnit(next, unit)));
}

/* Targets ----------------------------------------------------------------- */

/** Heaviest working set, then most reps. */
export const topSet = (sets: LoggedSet[]) => sets.filter((s) => !s.warmup).reduce<LoggedSet | null>((a, b) => (!a || b.kg > a.kg || (b.kg === a.kg && b.reps > a.reps) ? b : a), null);

/** A jump above this share of the weight is too big to suggest. 2.5 kg is fine on a 60 kg bench, not on an 8 kg raise. */
export const MAX_JUMP = 0.1;

/** "Last: 60 kg × 8 • Aim: 9 reps or 62.5 kg" */
export function aimText(last: LoggedSet[] | null, x: Pick<Exercise, 'timed'>, unit: WeightUnit): string | null {
  const top = last && topSet(last);
  if (!top) return null;
  const load = top.kg > 0 ? `${formatWeight(top.kg, unit)} × ` : '';
  if (x.timed) return `Last: ${load}${top.reps}s • Aim: ${top.reps + 5}s`;
  const shown = toUnit(top.kg, unit);
  const heavier = top.kg > 0 && weightStep(unit) <= shown * MAX_JUMP + 1e-9;
  return `Last: ${load}${top.reps}${load ? '' : top.reps === 1 ? ' rep' : ' reps'} • Aim: ${top.reps + 1} reps${heavier ? ` or ${weightText(stepWeight(top.kg, 1, unit), unit)} ${unit}` : ''}`;
}

/* Swaps ------------------------------------------------------------------- */

export interface SwapChoice {
  id: string;
  /** Only the library's own pick comes with a reason. */
  why?: string;
}

/**
 * The exercise's own swap, then up to three others for the same muscle. Other equipment comes first,
 * because the usual reason to swap is that this machine is taken.
 */
export function swapChoices(exerciseId: string, inUse: readonly string[] = []): SwapChoice[] {
  const x = exerciseById.get(exerciseId);
  if (!x) return [];
  const taken = new Set([...inUse, exerciseId]);
  const points = (y: Exercise) => (y.equipment !== x.equipment ? 3 : 0) + (y.compound === x.compound ? 2 : 0) + (y.timed === x.timed ? 2 : 0) + (y.region === x.region ? 1 : 0) - Math.abs(y.tier - x.tier) - (y.tier > x.tier ? 1 : 0);
  const others = EXERCISES.filter((y) => y.muscle === x.muscle && !taken.has(y.id) && y.id !== x.swap.id).sort((a, b) => points(b) - points(a) || a.name.localeCompare(b.name)).slice(0, 3);
  return [...(taken.has(x.swap.id) ? [] : [{ id: x.swap.id, why: x.swap.why }]), ...others.map((y) => ({ id: y.id }))];
}

/**
 * Replaces an exercise in this workout only. Sets already ticked stay with the exercise they were done on,
 * and the new one gets the sets that are left.
 */
export function swapExercise(w: LiveWorkout, uid: string, toId: string): LiveWorkout {
  const to = exerciseById.get(toId);
  if (!to) return w;
  return {
    ...w,
    exercises: w.exercises.flatMap((e) => {
      if (e.uid !== uid) return [e];
      const from = exerciseById.get(e.exerciseId);
      const done = e.sets.filter((s) => s.done);
      const left = e.sets.filter((s) => !s.done && !s.warmup).length;
      const reps = from?.timed === to.timed ? (e.reps ?? to.reps) : to.reps;
      const next = newLiveExercise(toId, left || 1, reps);
      return done.length ? [{ ...e, sets: done }, next] : [next];
    }),
  };
}

/** Ticked sets only, in the shape the log stores. */
export const toEntries = (w: LiveWorkout): LoggedExercise[] =>
  w.exercises
    .map((e) => ({
      exerciseId: e.exerciseId,
      sets: e.sets.filter((s) => s.done && (s.reps ?? 0) > 0).map(({ kg, reps, warmup }): LoggedSet => ({ kg: kg ?? 0, reps: reps ?? 0, ...(warmup && { warmup }) })),
    }))
    .filter((e) => e.sets.length > 0);
