import { exerciseById } from '../data/exercises';
import { DAYS, type Combo, type FoodItem, type FoodLogEntry, type LoggedSet, type PlannedExercise, type Session, type WeekPlan, type WeighIn } from '../data/types';
import { ACTIVITY, type Profile } from './nutrition';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isExercise = (v: unknown): v is string => typeof v === 'string' && exerciseById.has(v);

const isSet = (v: unknown): v is LoggedSet => isObj(v) && isNum(v.kg, 0, 2000) && isNum(v.reps, 0, 3600) && (v.warmup === undefined || v.warmup === true);
const isPlanned = (v: unknown): v is PlannedExercise => isObj(v) && isText(v.uid) && isExercise(v.exerciseId) && isNum(v.sets, 1, 20) && isNum(v.reps, 1, 600);

export const isPlan = (v: unknown): v is WeekPlan =>
  isObj(v) && DAYS.every((d) => { const day = v[d]; return isObj(day) && isText(day.title) && Array.isArray(day.items) && day.items.every(isPlanned); });

const isSession = (v: unknown): v is Session =>
  isObj(v) && isText(v.id) && isDate(v.date) && isText(v.title) && isNum(v.seconds, 0, 172800) &&
  Array.isArray(v.entries) && v.entries.every((e) => isObj(e) && isExercise(e.exerciseId) && Array.isArray(e.sets) && e.sets.every(isSet));
export const isSessions = (v: unknown): v is Session[] => Array.isArray(v) && v.every(isSession);

export const isProfile = (v: unknown): v is Profile =>
  isObj(v) && (v.sex === 'male' || v.sex === 'female') && isNum(v.age, 18, 100) && isNum(v.heightCm, 120, 230) && isNum(v.weightKg, 30, 300) &&
  ACTIVITY.some((a) => a.factor === v.activity) && isNum(v.goal, -500, 300) && isNum(v.proteinPerKg, 1, 3) && isNum(v.fatPerKg, 0.4, 1.5) &&
  (v.maintenance === undefined || isNum(v.maintenance, 500, 10000));

const isCooking = (v: unknown) => isObj(v) && (v.style === 'low' || v.style === 'standard' || v.style === 'rich') && isNum(v.tsp, 0, 20);
/** A log entry without its id and date, which is also what a combo stores. */
const isLogItem = (v: unknown): v is Combo['items'][number] =>
  isObj(v) && isText(v.name) && isText(v.detail, 500) && isNum(v.protein, 0, 2000) && isNum(v.carbs, 0, 2000) && isNum(v.fat, 0, 2000) &&
  (v.kcal === undefined || isNum(v.kcal, 0, 20000)) && (v.foodId === undefined || isText(v.foodId)) && (v.grams === undefined || isNum(v.grams, 0, 20000)) && (v.cook === undefined || isCooking(v.cook));
const isEntry = (v: unknown): v is FoodLogEntry => isLogItem(v) && 'id' in v && isText(v.id) && 'date' in v && isDate(v.date);
export const isCombos = (v: unknown): v is Combo[] =>
  Array.isArray(v) && v.every((c) => isObj(c) && isText(c.id) && isText(c.name) && Array.isArray(c.items) && c.items.length > 0 && c.items.every(isLogItem));
export const isWeights = (v: unknown): v is WeighIn[] =>
  Array.isArray(v) && v.every((w) => isObj(w) && isDate(w.date) && isNum(w.kg, 20, 400)) && new Set(v.map((w: WeighIn) => w.date)).size === v.length;

const isNutrition = (v: unknown) =>
  isObj(v) && isNum(v.kcal, 0, 20000) && isNum(v.protein, 0, 2000) && isNum(v.carbs, 0, 2000) && isNum(v.fat, 0, 2000) &&
  [v.fiber, v.sugar, v.satFat, v.salt].every((n) => n === undefined || isNum(n, 0, 2000));
const isFood = (v: unknown): v is FoodItem =>
  isObj(v) && isText(v.id) && isText(v.name) && (v.brand === undefined || isText(v.brand)) && isNutrition(v.per100) && (v.unit === 'g' || v.unit === 'ml') &&
  (v.source === 'brand' || v.source === 'mine') && (v.noWeight === undefined || typeof v.noWeight === 'boolean') &&
  (v.barcode === undefined || (typeof v.barcode === 'string' && /^\d{8,14}$/.test(v.barcode))) &&
  Array.isArray(v.servings) && v.servings.every((s) => isObj(s) && isText(s.label) && isNum(s.grams, 0.1, 5000));
export const isFoods = (v: unknown): v is FoodItem[] => Array.isArray(v) && v.every(isFood);
export const isFoodLog = (v: unknown): v is FoodLogEntry[] => Array.isArray(v) && v.every(isEntry);
