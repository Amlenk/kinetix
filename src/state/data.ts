import { demoSessions } from '../data/demo';
import { exerciseById } from '../data/exercises';
import type { Combo, Day, DayPlan, FoodItem, FoodLogEntry, PlannedExercise, Session, WeekPlan, WeighIn } from '../data/types';
import { today } from '../lib/dates';
import { emptyPlan, newId } from '../lib/generator';
import type { Profile } from '../lib/nutrition';
import { load, save } from '../lib/storage';
import { createStore, useStore } from '../lib/store';
import type { WeightUnit } from '../lib/units';
import { isCombos, isFoodLog, isFoods, isPlan, isProfile, isSessions, isWeights } from '../lib/validate';

export interface Settings {
  unit: WeightUnit;
  restSeconds: number;
  sound: boolean;
  /** Keep the screen on during a workout. */
  keepAwake: boolean;
  /** How many of your own sessions the last backup covered. Drives the reminder. */
  backedUp: number;
}
export const REST_CHOICES = [60, 90, 120, 180] as const;
type Later = 'keepAwake' | 'backedUp';
/** Accepts settings saved before these existed. withDefaults fills the gaps. */
type SavedSettings = Omit<Settings, Later> & Partial<Pick<Settings, Later>>;
const isSettings = (v: unknown): v is SavedSettings =>
  !!v && typeof v === 'object' && 'unit' in v && (v.unit === 'kg' || v.unit === 'lbs') &&
  'restSeconds' in v && REST_CHOICES.some((r) => r === v.restSeconds) && 'sound' in v && typeof v.sound === 'boolean' &&
  (!('keepAwake' in v) || typeof v.keepAwake === 'boolean') &&
  (!('backedUp' in v) || (typeof v.backedUp === 'number' && v.backedUp >= 0));

export const DEFAULT_SETTINGS: Settings = { unit: 'kg', restSeconds: 90, sound: true, keepAwake: true, backedUp: 0 };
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
  /** One per day, oldest first. */
  weights: WeighIn[];
  combos: Combo[];
}

export const data = createStore<AppData>({
  settings: withDefaults(load<SavedSettings>('settings', DEFAULT_SETTINGS, isSettings)),
  plan: load('plan', emptyPlan(), isPlan),
  sessions: load('sessions', [], isSessions),
  profile: load('profile', DEFAULT_PROFILE, isProfile),
  foodLog: load('foodLog', [], isFoodLog),
  myFoods: load('myFoods', [], isFoods),
  weights: load('weights', [], isWeights),
  combos: load('combos', [], isCombos),
});
export const useData = <S,>(selector: (s: AppData) => S) => useStore(data, selector);

const KEYS = ['settings', 'plan', 'sessions', 'profile', 'foodLog', 'myFoods', 'weights', 'combos'] as const;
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
export const clearSessions = () => data.set((s) => ({ sessions: [], settings: { ...s.settings, backedUp: 0 } }));

/* Food */
export const logFood = (entry: Omit<FoodLogEntry, 'id' | 'date'>, date = today()) => data.set((s) => ({ foodLog: [...s.foodLog, { ...entry, id: newId(), date }] }));
export const updateFoodEntry = (id: string, entry: Omit<FoodLogEntry, 'id' | 'date'>) => data.set((s) => ({ foodLog: s.foodLog.map((x) => (x.id === id ? { ...entry, id, date: x.date } : x)) }));
export const removeFood = (id: string) => data.set((s) => ({ foodLog: s.foodLog.filter((x) => x.id !== id) }));

/** Adds a food, or replaces the one with the same id. */
export const keepFood = (food: FoodItem) => data.set((s) => ({ myFoods: [food, ...s.myFoods.filter((f) => f.id !== food.id)] }));
export const forgetFood = (id: string) => data.set((s) => ({ myFoods: s.myFoods.filter((f) => f.id !== id) }));

/** Logs several foods in one change, and returns an undo. */
export function logMany(items: Omit<FoodLogEntry, 'id' | 'date'>[], date = today()) {
  const added = items.map((item) => ({ ...item, id: newId(), date }));
  const ids = new Set(added.map((e) => e.id));
  data.set((s) => ({ foodLog: [...s.foodLog, ...added] }));
  return () => data.set((s) => ({ foodLog: s.foodLog.filter((e) => !ids.has(e.id)) }));
}
export const withoutId = ({ id: _id, date: _date, ...item }: FoodLogEntry): Omit<FoodLogEntry, 'id' | 'date'> => item;
export const copyDay = (from: string, to: string) => logMany(data.get().foodLog.filter((e) => e.date === from).map(withoutId), to);

export const saveCombo = (name: string, items: Combo['items']) => data.set((s) => ({ combos: [{ id: newId(), name, items }, ...s.combos] }));
export const removeCombo = (id: string) => data.set((s) => ({ combos: s.combos.filter((c) => c.id !== id) }));

/* Body weight */
/** One weigh-in per day. A second one replaces the first. */
export const logWeight = (kg: number, date = today()) => data.set((s) => ({ weights: [...s.weights.filter((w) => w.date !== date), { date, kg }].sort((a, b) => a.date.localeCompare(b.date)) }));
export const removeWeight = (date: string) => data.set((s) => ({ weights: s.weights.filter((w) => w.date !== date) }));

/* Backup reminder */
export const REMIND_EVERY = 10;
export const ownSessions = (sessions: Session[]) => sessions.reduce((n, s) => n + (s.demo ? 0 : 1), 0);
export const backupDue = (s: Pick<AppData, 'sessions' | 'settings'>) => ownSessions(s.sessions) - s.settings.backedUp >= REMIND_EVERY;
/** Call before exporting, or when the reminder is dismissed. */
export const markBackedUp = () => setSettings({ backedUp: ownSessions(data.get().sessions) });

export const clearEverything = () =>
  data.set({ settings: DEFAULT_SETTINGS, plan: emptyPlan(), sessions: [], profile: DEFAULT_PROFILE, foodLog: [], myFoods: [], weights: [], combos: [] });

export { isSettings, withDefaults };
