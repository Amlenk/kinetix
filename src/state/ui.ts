import { exerciseById } from '../data/exercises';
import { muscleById } from '../data/muscles';
import type { Day, EquipmentFilter, FoodItem, LoggedSet, MuscleId } from '../data/types';
import { today } from '../lib/dates';
import { newId } from '../lib/generator';
import { load, save } from '../lib/storage';
import { createStore, useStore } from '../lib/store';
import { lastSets } from '../lib/training';
import { addSession, data } from './data';

export const TABS = [
  { id: 'atlas', label: 'Atlas' },
  { id: 'week', label: 'My Week' },
  { id: 'progress', label: 'Progress' },
  { id: 'calories', label: 'Calories' },
  { id: 'meals', label: 'Meals' },
] as const;
export type TabId = (typeof TABS)[number]['id'];
export type FigureView = 'front' | 'side' | 'back';
export type PanelTab = 'warmup' | 'exercises' | 'stretch';

export type PaletteMode = { mode: 'go' } | { mode: 'add'; day: Day } | { mode: 'live' };

export type FoodSheetState =
  | { kind: 'food'; food: FoodItem; grams?: number; /** Log entry being changed, when there is one. */ entryId?: string }
  | { kind: 'form'; from?: FoodItem; name?: string };

interface UiState {
  tab: TabId;
  muscle: MuscleId;
  view: FigureView;
  panel: PanelTab;
  filter: EquipmentFilter;
  heatmap: boolean;
  skipLegs: boolean;
  /** Exercise open in the form drawer. */
  exerciseId: string | null;
  mealId: string;
  /** Where a picked exercise goes. */
  palette: PaletteMode | null;
  /** Meals tab: search any food, or scale a recipe. */
  mealsView: 'foods' | 'recipes';
  /** Day that foods are logged to. Null means today. */
  logDate: string | null;
  /** Food open in the amount sheet or the custom food form. */
  sheet: FoodSheetState | null;
  settings: boolean;
  generator: boolean;
}

export const ui = createStore<UiState>({
  tab: 'atlas', muscle: 'chest', view: 'front', panel: 'exercises', filter: 'full', heatmap: false, skipLegs: false,
  exerciseId: null, mealId: 'chicken-rice-bowl', mealsView: 'foods', logDate: null, sheet: null, palette: null, settings: false, generator: false,
});
export const useUi = <S,>(selector: (s: UiState) => S) => useStore(ui, selector);

const setHash = (hash: string) => {
  try {
    history.replaceState(null, '', `#${hash}`);
  } catch {
    // Embedded frames may refuse. Navigation still works.
  }
};

export function openTab(tab: TabId) {
  ui.set({ tab, exerciseId: null, logDate: null });
  setHash(tab);
  window.scrollTo({ top: 0 });
}

/** Which views show each muscle, so switching view only happens when it has to. */
const ALSO_VISIBLE: Partial<Record<MuscleId, FigureView[]>> = {
  chest: ['side'], 'front-delts': ['side'], 'side-delts': ['side', 'back'], 'rear-delts': ['side'], biceps: ['side'], triceps: ['side', 'front'],
  forearms: ['side', 'back'], 'upper-abs': ['side'], 'lower-abs': ['side'], obliques: ['side', 'back'], quads: ['side', 'back'],
  hamstrings: ['side'], glutes: ['side'], calves: ['side', 'front'], lats: ['side', 'front'], 'upper-back': ['side', 'front'], 'lower-back': ['side'],
};
export const isVisible = (muscle: MuscleId, view: FigureView) => muscleById[muscle].view === view || !!ALSO_VISIBLE[muscle]?.includes(view);

export function selectMuscle(muscle: MuscleId) {
  ui.set((s) => ({ muscle, exerciseId: null, view: isVisible(muscle, s.view) ? s.view : muscleById[muscle].view }));
  setHash(`muscle-${muscle}`);
}

/** Opens the form drawer. The figure turns to the view that shows the muscle best. */
export function openExercise(id: string) {
  const x = exerciseById.get(id);
  if (!x) return;
  ui.set({ tab: 'atlas', exerciseId: id, muscle: x.muscle, view: muscleById[x.muscle].view, panel: 'exercises' });
  setHash(`move-${id}`);
  // On a phone the guide sits under the figure, so bring both into view.
  if (window.innerWidth < 1024) window.scrollTo({ top: 0 });
}
export function closeExercise() {
  ui.set({ exerciseId: null });
  setHash(`muscle-${ui.get().muscle}`);
}

export function followHash(hash: string) {
  const raw = hash.replace(/^#/, '');
  const tab = TABS.find((t) => t.id === raw);
  if (tab) return ui.set({ tab: tab.id, exerciseId: null });
  if (raw.startsWith('muscle-') && raw.slice(7) in muscleById) {
    ui.set({ tab: 'atlas' });
    selectMuscle(raw.slice(7) as MuscleId);
  } else if (raw.startsWith('move-')) openExercise(raw.slice(5));
}

/* Toasts ----------------------------------------------------------------- */

export interface Toast {
  id: string;
  text: string;
  undo?: () => void;
}
export const toasts = createStore<{ list: Toast[] }>({ list: [] });
export const dismissToast = (id: string) => toasts.set((s) => ({ list: s.list.filter((t) => t.id !== id) }));
export function toast(text: string, undo?: () => void) {
  const id = newId();
  // One at a time, so Undo always means the last thing you did.
  toasts.set({ list: [{ id, text, undo }] });
  setTimeout(() => dismissToast(id), undo ? 7000 : 3200);
}

/* Live workout ------------------------------------------------------------ */

export interface LiveSet extends LoggedSet {
  done: boolean;
}
export interface LiveExercise {
  uid: string;
  exerciseId: string;
  sets: LiveSet[];
}
export interface LiveWorkout {
  title: string;
  startedAt: number;
  exercises: LiveExercise[];
}

const isLive = (v: unknown): v is LiveWorkout =>
  !!v && typeof v === 'object' && 'startedAt' in v && 'exercises' in v && Array.isArray(v.exercises) &&
  v.exercises.every((e: LiveExercise) => exerciseById.has(e?.exerciseId) && Array.isArray(e.sets));

export const live = createStore<{ workout: LiveWorkout | null; open: boolean }>({
  workout: load<LiveWorkout | null>('live', null, (v): v is LiveWorkout | null => v === null || isLive(v)),
  open: false,
});
export const useLive = <S,>(selector: (s: { workout: LiveWorkout | null; open: boolean }) => S) => useStore(live, selector);
live.subscribe(() => save('live', live.get().workout));

function liveExercise(exerciseId: string, sets: number, reps: number): LiveExercise {
  const last = lastSets(data.get().sessions, exerciseId);
  return {
    uid: newId(),
    exerciseId,
    sets: Array.from({ length: sets }, (_, i) => ({ kg: last?.[Math.min(i, last.length - 1)]?.kg ?? 0, reps, done: false })),
  };
}

export function startWorkout(day: Day) {
  const plan = data.get().plan[day];
  live.set({
    open: true,
    workout: { title: plan.title, startedAt: Date.now(), exercises: plan.items.map((i) => liveExercise(i.exerciseId, i.sets, i.reps)) },
  });
}
const editLive = (change: (w: LiveWorkout) => LiveWorkout) => live.set((s) => (s.workout ? { workout: change(s.workout) } : {}));
const editSets = (uid: string, change: (sets: LiveSet[]) => LiveSet[]) =>
  editLive((w) => ({ ...w, exercises: w.exercises.map((e) => (e.uid === uid ? { ...e, sets: change(e.sets) } : e)) }));

export const updateSet = (uid: string, index: number, patch: Partial<LiveSet>) => editSets(uid, (sets) => sets.map((s, i) => (i === index ? { ...s, ...patch } : s)));
export const addSet = (uid: string) => editSets(uid, (sets) => [...sets, { kg: sets.at(-1)?.kg ?? 0, reps: sets.at(-1)?.reps ?? 10, done: false }]);
export const dropSet = (uid: string) => editSets(uid, (sets) => (sets.length > 1 ? sets.slice(0, -1) : sets));
export const addLiveExercise = (id: string) => {
  const x = exerciseById.get(id);
  if (x) editLive((w) => ({ ...w, exercises: [...w.exercises, liveExercise(id, x.sets, x.reps)] }));
};
export const removeLiveExercise = (uid: string) => editLive((w) => ({ ...w, exercises: w.exercises.filter((e) => e.uid !== uid) }));
export const discardWorkout = () => live.set({ workout: null, open: false });

/** Saves completed sets only. Returns false when nothing was ticked. */
export function finishWorkout(): boolean {
  const w = live.get().workout;
  if (!w) return false;
  const entries = w.exercises
    .map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((s) => s.done && s.reps > 0).map(({ kg, reps }) => ({ kg, reps })) }))
    .filter((e) => e.sets.length > 0);
  if (entries.length === 0) return false;
  addSession({ id: newId(), date: today(), title: w.title, seconds: Math.min(172800, Math.round((Date.now() - w.startedAt) / 1000)), entries });
  discardWorkout();
  return true;
}

/** One step back: closes whatever is on top, then returns to the Atlas. False when there is nothing left to close. */
export function goBack(): boolean {
  const s = ui.get();
  if (s.sheet) ui.set({ sheet: null });
  else if (s.palette) ui.set({ palette: null });
  else if (s.settings) ui.set({ settings: false });
  else if (s.generator) ui.set({ generator: false });
  else if (s.tab === 'atlas' && s.exerciseId) closeExercise();
  else if (s.tab === 'week' && live.get().open) live.set({ open: false });
  else if (s.tab !== 'atlas') openTab('atlas');
  else return false;
  return true;
}
