import { foodById } from '../data/meals';
import type { Macros, Meal, MealIngredient } from '../data/types';

/** 4, 4 and 9 kcal per gram. Used for targets, and for entries that have macros but no calorie figure of their own. */
export const kcalOf = (m: Macros) => m.protein * 4 + m.carbs * 4 + m.fat * 9;
export const addMacros = (a: Macros, b: Macros): Macros => ({ protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat });
export const NO_MACROS: Macros = { protein: 0, carbs: 0, fat: 0 };

export type DayTotal = Macros & { kcal: number };
export const entryKcal = (e: Macros & { kcal?: number }) => e.kcal ?? kcalOf(e);
/** Uses each food's own calories where they are known, so fiber and alcohol count properly. */
export const sumDay = (entries: (Macros & { kcal?: number })[]): DayTotal =>
  entries.reduce<DayTotal>((a, e) => ({ ...addMacros(a, e), kcal: a.kcal + entryKcal(e) }), { ...NO_MACROS, kcal: 0 });

export type Sex = 'male' | 'female';
export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: number;
  /** Daily kcal above or below maintenance, -500 to 300. */
  goal: number;
  proteinPerKg: number;
  fatPerKg: number;
  /** Maintenance worked out from your own logs. Replaces the formula while it is set. */
  maintenance?: number;
}

export const ACTIVITY = [
  { factor: 1.2, name: 'Sedentary', detail: 'Desk job, little exercise' },
  { factor: 1.375, name: 'Light', detail: 'Exercise 1 to 3 days a week' },
  { factor: 1.55, name: 'Moderate', detail: 'Exercise 3 to 5 days a week' },
  { factor: 1.725, name: 'Active', detail: 'Hard exercise 6 to 7 days a week' },
  { factor: 1.9, name: 'Very active', detail: 'Physical job plus hard training' },
] as const;

/** Mifflin-St Jeor resting energy, in kcal a day. */
export const restingKcal = (p: Pick<Profile, 'sex' | 'age' | 'heightCm' | 'weightKg'>) =>
  10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);

export interface Targets extends Macros {
  resting: number;
  maintenance: number;
  kcal: number;
  /** Protein and fat alone already exceed the calorie target. */
  overBudget: boolean;
  belowResting: boolean;
}

export function targetsFor(p: Profile): Targets {
  const resting = restingKcal(p);
  const maintenance = p.maintenance ?? resting * p.activity;
  const kcal = Math.round(maintenance + p.goal);
  const protein = p.weightKg * p.proteinPerKg;
  const fat = p.weightKg * p.fatPerKg;
  const left = kcal - protein * 4 - fat * 9;
  return { resting, maintenance, kcal, protein, fat, carbs: Math.max(0, left / 4), overBudget: left < 0, belowResting: kcal < resting };
}

/* Meal scaling ----------------------------------------------------------- */

export type ScaleMode = 'whole' | 'protein';
export type ScaleBy = 'protein' | 'kcal';

export function ingredientMacros({ foodId, grams }: Pick<MealIngredient, 'foodId' | 'grams'>): DayTotal {
  const food = foodById.get(foodId);
  if (!food) throw new Error(`Unknown food "${foodId}"`);
  const k = grams / 100;
  return { kcal: food.per100.kcal * k, protein: food.per100.protein * k, carbs: food.per100.carbs * k, fat: food.per100.fat * k };
}

export const totalMacros = (items: Pick<MealIngredient, 'foodId' | 'grams'>[]) => sumDay(items.map(ingredientMacros));
const measure = (items: MealIngredient[], by: ScaleBy) => totalMacros(items)[by];

/**
 * Scales a meal to a protein or calorie target. "whole" keeps the recipe's
 * proportions. "protein" changes only the protein foods and leaves the rest.
 */
export function scaleMeal(meal: Meal, by: ScaleBy, target: number, mode: ScaleMode): MealIngredient[] {
  const moves = (x: MealIngredient) => mode === 'whole' || x.role === 'protein';
  const moving = measure(meal.ingredients.filter(moves), by);
  const fixed = measure(meal.ingredients.filter((x) => !moves(x)), by);
  const factor = Math.min(6, Math.max(0.2, moving > 0 ? (target - fixed) / moving : 1));
  return meal.ingredients.map((x) => (moves(x) ? { ...x, grams: x.grams * factor } : x));
}
