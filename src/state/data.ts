import { demoSessions } from '../data/demo';
import { exerciseById } from '../data/exercises';
import type { Day, DayPlan, FoodItem, FoodLogEntry, PlannedExercise, Session, WeekPlan } from '../data/types';
import { today } from '../lib/dates';
import { emptyPlan, newId } from '../lib/generator';
import type { Profile } from '../lib/nutrition';
import { load, save } from '../lib/storage';
import { createStore, useStore } from '../lib/store';
import type { WeightUnit } from '../lib/units';
import { isFoodLog, isFoods, isPlan, isProfile, isSessions } from '../lib/validate';

export interface Settings {
  unit: WeightUnit;
  restSeconds: number;
  sound: boolean;
  /** Keep the screen on during a workout. */
  keepAwake: boolean;
}
export const REST_CHOICES = [60, 90, 120, 180] as const;
/** Accepts settings saved before keepAwake existed. withDefaults fills the gap. */
type SavedSettings = Omit<Settings, 'keepAwake'> & Partial<Pick<Settings, 'keepAwake'>>;
const isSettings = (v: unknown): v is SavedSettings =>
  !!v && typeof v === 'object' && 'unit' in v && (v.unit === 'kg' || v.unit === 'lbs') &&
  'restSeconds' in v && REST_CHOICES.some((r) => r === v.restSeconds) && 'sound' in v && typeof v.sound === 'boolean' &&
  (!('keepAwake' in v) || typeof v.keepAwake === 'boolean');

export const DEFAULT_SETTINGS: Settings = { unit: 'kg', restSeconds: 90, sound: true, keepAwake: true };
const withDefaults = (s: SavedSettings): Settings => ({ ...DEFAULT_SETTINGS, ...s });
export const DEFAULT_PROFILE: Profile = { sex: 'male', age: 28, heightCm: 175, weightKg: 75, activity: 1.55, goal: 0, proteinPerKg: 1.8, fatPerKg: 0.8 };

/** Everything that is saved in the browser and included in a backup. */
export interface AppData {
  settings: Settings;
  plan: WeekPlan;
  sessions: Session[];
  profile: Profile;
  foodLog: FoodLogEntry[];
  /** Foods people made themselves, and packaged brands they have logged. */
  myFoods: FoodItem[];
}

export const data = createStore<AppData>({
  settings: withDefaults(load<SavedSettings>('settings', DEFAULT_SETTINGS, isSettings)),
  plan: load('plan', emptyPlan(), isPlan),
  sessions: load('sessions', [], isSessions),
  profile: load('profile', DEFAULT_PROFILE, isProfile),
  foodLog: load('foodLog', [], isFoodLog),
  myFoods: load('myFoods', [], isFoods),
});
export const useData = <S,>(selector: (s: AppData) => S) => useStore(data, selector);

const KEYS = ['settings', 'plan', 'sessions', 'profile', 'foodLog', 'myFoods'] as const;
let previous = data.get();
let onSaveError: (() => void) | undefined;
export const whenSaveFails = (fn: () => void) => { onSaveError = fn; };
data.subscribe(() => {
  const next = data.get();
  const ok = KEYS.filter((k) => next[k] !== previous[k]).every((k) => save(k, next[k]));
  previous = next;
  if (!ok) onSaveError?.();
});

/* Settings and profile */
export const setSettings = (patch: Partial<Settings>) => data.set((s) => ({ settings: { ...s.settings, ...patch } }));
export const setProfile = (patch: Partial<Profile>) => data.set((s) => ({ profile: { ...s.profile, ...patch } }));
export const useUnit = () => useData((s) => s.settings.unit);

/* Plan */
export const setPlan = (plan: WeekPlan) => data.set({ plan });
const editDay = (day: Day, change: (d: DayPlan) => DayPlan) => data.set((s) => ({ plan: { ...s.plan, [day]: change(s.plan[day]) } }));

export function addToDay(day: Day, exerciseId: string) {
  const x = exerciseById.get(exerciseId);
  if (!x) return;
  editDay(day, (d) => ({
    title: d.items.length === 0 && d.title === 'Rest' ? 'Workout' : d.title,
    items: [...d.items, { uid: newId(), exerciseId, sets: x.sets, reps: x.reps }],
  }));
}
export const updateItem = (day: Day, uid: string, patch: Partial<Pick<PlannedExercise, 'sets' | 'reps' | 'exerciseId'>>) =>
  editDay(day, (d) => ({ ...d, items: d.items.map((i) => (i.uid === uid ? { ...i, ...patch } : i)) }));
export const removeItem = (day: Day, uid: string) =>
  editDay(day, (d) => {
    const items = d.items.filter((i) => i.uid !== uid);
    return { title: items.length ? d.title : 'Rest', items };
  });
export const renameDay = (day: Day, title: string) => editDay(day, (d) => ({ ...d, title }));
export const moveItem = (day: Day, uid: string, by: -1 | 1) =>
  editDay(day, (d) => {
    const from = d.items.findIndex((i) => i.uid === uid);
    const to = from + by;
    if (from < 0 || to < 0 || to >= d.items.length) return d;
    const items = [...d.items];
    [items[from], items[to]] = [items[to]!, items[from]!];
    return { ...d, items };
  });
export function sendToDay(from: Day, uid: string, to: Day) {
  const item = data.get().plan[from].items.find((i) => i.uid === uid);
  if (!item || from === to) return;
  removeItem(from, uid);
  editDay(to, (d) => ({ title: d.title === 'Rest' ? 'Workout' : d.title, items: [...d.items, item] }));
}

/* Sessions */
export const addSession = (session: Session) => data.set((s) => ({ sessions: [...s.sessions, session] }));
export const removeSession = (id: string) => data.set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) }));
export const loadDemo = () => data.set((s) => ({ sessions: [...s.sessions.filter((x) => !x.demo), ...demoSessions(today())] }));
export const removeDemo = () => data.set((s) => ({ sessions: s.sessions.filter((x) => !x.demo) }));
export const clearSessions = () => data.set({ sessions: [] });

/* Food */
export const logFood = (entry: Omit<FoodLogEntry, 'id' | 'date'>, date = today()) => data.set((s) => ({ foodLog: [...s.foodLog, { ...entry, id: newId(), date }] }));
export const updateFoodEntry = (id: string, entry: Omit<FoodLogEntry, 'id' | 'date'>) => data.set((s) => ({ foodLog: s.foodLog.map((x) => (x.id === id ? { ...entry, id, date: x.date } : x)) }));
export const removeFood = (id: string) => data.set((s) => ({ foodLog: s.foodLog.filter((x) => x.id !== id) }));

/** Adds a food, or replaces the one with the same id. */
export const keepFood = (food: FoodItem) => data.set((s) => ({ myFoods: [food, ...s.myFoods.filter((f) => f.id !== food.id)] }));
export const forgetFood = (id: string) => data.set((s) => ({ myFoods: s.myFoods.filter((f) => f.id !== id) }));

export const clearEverything = () =>
  data.set({ settings: DEFAULT_SETTINGS, plan: emptyPlan(), sessions: [], profile: DEFAULT_PROFILE, foodLog: [], myFoods: [] });

export { isSettings, withDefaults };
