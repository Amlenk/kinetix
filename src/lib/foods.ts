import BASICS from '../data/foods.json';
import type { Cooking, CookStyle, FoodItem, FoodLogEntry, Nutrition, Serving } from '../data/types';
import { kcalOf } from './nutrition';
import { round } from './units';

type Value = number | null;
type UsdaRow = [id: string, name: string, kcal: number, protein: Value, carbs: Value, fat: Value, fiber: Value, sugar: Value, satFat: Value, salt: Value];
type BasicRow = [id: string, name: string, also: string, kcal: number, protein: Value, carbs: Value, fat: Value, fiber: Value, sugar: Value, satFat: Value, salt: Value, servings: [string, number][], unit: 'g' | 'ml', addedFat?: number];

const nutrition = (v: Value[]): Nutrition => {
  const [kcal, protein, carbs, fat, fiber, sugar, satFat, salt] = v;
  const n: Nutrition = { kcal: kcal ?? 0, protein: protein ?? 0, carbs: carbs ?? 0, fat: fat ?? 0 };
  if (typeof fiber === 'number') n.fiber = fiber;
  if (typeof sugar === 'number') n.sugar = sugar;
  if (typeof satFat === 'number') n.satFat = satFat;
  if (typeof salt === 'number') n.salt = salt;
  return n;
};

interface Indexed {
  food: FoodItem;
  title: string;
  also: string;
}
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'.]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
const index = (food: FoodItem, also = ''): Indexed => ({ food, title: plain(food.name), also: plain(`${food.brand ?? ''} ${also}`) });

/** Everyday foods and dishes, always ready. */
const basics = (BASICS as unknown as BasicRow[]).map(([id, name, also, ...rest]) =>
  index({ id, name, per100: nutrition(rest.slice(0, 8) as Value[]), servings: (rest[8] as [string, number][]).map(([label, grams]) => ({ label, grams })), unit: rest[9] as 'g' | 'ml', source: 'basic', ...(typeof rest[10] === 'number' && { addedFat: rest[10] }) }, also));
export const BASIC_FOODS = basics.map((b) => b.food);

let usda: Indexed[] = [];
let loading: Promise<void> | undefined;
/** The long USDA list loads the first time someone opens food search. */
export const loadUsda = () =>
  (loading ??= import('../data/foods-usda.json').then(
    (m) => {
      usda = (m.default as unknown as UsdaRow[]).map(([id, name, ...v]) => index({ id, name, per100: nutrition(v), servings: [], unit: /^(beverages|milk,|alcoholic)/i.test(name) && !/powder|dry/i.test(name) ? 'ml' : 'g', source: 'usda' }));
    },
    () => {
      loading = undefined;
    },
  ));

const SPELLING: Record<string, string> = { yoghurt: 'yogurt', panner: 'paneer', daal: 'dal', dhal: 'dal', chappati: 'chapati', chapathi: 'chapati', biriyani: 'biryani', briyani: 'biryani', omlette: 'omelette', omelet: 'omelette', curd: 'curd', parantha: 'paratha', omellete: 'omelette' };

/** True when two words differ by one letter added, missing, changed or swapped. */
export function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

function score(words: string[], { title, also }: Indexed, loose: boolean): number {
  let total = 0;
  for (const w of words) {
    if (title === w) total += 16;
    else if (title.startsWith(w)) total += title[w.length] === ' ' || title.length === w.length ? 14 : 11;
    else if (` ${title} `.includes(` ${w} `)) total += 10;
    else if (title.includes(` ${w}`)) total += 8;
    else if (` ${also} `.includes(` ${w} `)) total += 7;
    else if (` ${also}`.includes(` ${w}`)) total += 5;
    else if (w.length > 3 && title.includes(w)) total += 3;
    else if (loose && w.length > 3 && `${title} ${also}`.split(' ').some((t) => t.length > 3 && nearly(w, t))) total += 4;
    else return 0;
  }
  return total / words.length - title.length / 40;
}

/** What people most often mean by a short word such as "rice" or "egg". */
const STAPLES = new Set(['steamed-rice', 'roti', 'toor-dal-tadka', 'chicken-curry', 'plain-paratha', 'masala-chai-with-sugar', 'boiled-egg', 'whole-milk', 'toned-milk-2-fat', 'curd', 'paneer', 'chicken-breast-cooked', 'brown-bread', 'white-bread', 'oats-dry', 'boiled-potato', 'whey-protein-generic', 'cheddar-cheese', 'cheese-pizza', 'black-coffee', 'soya-chunks-dry', 'chicken-biryani', 'veg-biryani', 'apple', 'almonds']);
const staple = (id: string) => (STAPLES.has(id.slice(2)) && !id.startsWith('u:') ? 5 : 0);

/** Your own foods first, then everyday foods and dishes, then the USDA list. */
export function searchFoods(query: string, mine: FoodItem[], limit = 30): FoodItem[] {
  const words = plain(query).split(' ').filter(Boolean).map((w) => SPELLING[w] ?? w);
  if (!words.length) return [];
  const pools: [Indexed[], number][] = [[mine.map((f) => index(f)), 8], [basics, 5], [usda, 0]];
  const run = (loose: boolean) => pools.flatMap(([list, bonus]) => list.map((x) => ({ food: x.food, points: score(words, x, loose), bonus: bonus + staple(x.food.id) })).filter((x) => x.points > 0));
  let hits = run(false);
  if (hits.length < 3) hits = run(true);
  return hits.sort((a, b) => b.points + b.bonus - a.points - a.bonus || a.food.name.length - b.food.name.length).slice(0, limit).map((x) => x.food);
}

export const findFood = (id: string, mine: FoodItem[]) =>
  mine.find((f) => f.id === id) ?? basics.find((x) => x.food.id === id)?.food ?? usda.find((x) => x.food.id === id)?.food;

/** Rebuilds a food from a log entry, for foods that have since been deleted. */
export function foodFromEntry(e: FoodLogEntry): FoodItem | undefined {
  if (!e.foodId || !e.grams) return undefined;
  const k = 100 / e.grams;
  return { id: e.foodId, name: e.name, per100: { kcal: (e.kcal ?? kcalOf(e)) * k, protein: e.protein * k, carbs: e.carbs * k, fat: e.fat * k }, servings: [], unit: 'g', source: 'mine' };
}

export function portion({ per100 }: FoodItem, grams: number): Nutrition {
  const k = grams / 100;
  const n: Nutrition = { kcal: per100.kcal * k, protein: per100.protein * k, carbs: per100.carbs * k, fat: per100.fat * k };
  for (const key of ['fiber', 'sugar', 'satFat', 'salt'] as const) if (per100[key] !== undefined) n[key] = per100[key] * k;
  return n;
}

/* Cooking style ----------------------------------------------------------- */

/** USDA cooking oil: 884 kcal per 100 g, all of it fat. A teaspoon is 4.5 g, or 40 kcal. */
const OIL_KCAL = 8.84;
export const TSP_GRAMS = 4.5;
/** Oil added or removed for one serving of 150 g, in grams. */
export const STYLE_OIL: Record<CookStyle, number> = { low: -5, standard: 0, rich: 12 };
const FULL_SERVING = 150;
export const STANDARD: Cooking = { style: 'standard', tsp: 0 };
export const isStandard = (c?: Cooking) => !c || (c.style === 'standard' && c.tsp === 0);
/** Only estimated dishes cooked in fat have a style to choose. */
export const hasStyles = (food: FoodItem) => (food.addedFat ?? 0) > 0;

/**
 * Grams of oil the style adds or removes. Small pieces get a share of the full amount, and "low oil" can never
 * take out more than the recipe put in.
 */
export function styleOil(food: FoodItem, grams: number, style: CookStyle): number {
  const size = food.servings[0]?.grams ?? 100;
  const oil = STYLE_OIL[style] * Math.min(1, size / FULL_SERVING) * (grams / size);
  return Math.max(oil, (-(food.addedFat ?? 0) * grams) / 100);
}
export const extraOil = (food: FoodItem, grams: number, cook?: Cooking) => (cook && hasStyles(food) ? styleOil(food, grams, cook.style) + cook.tsp * TSP_GRAMS : 0);

/** A portion with its cooking style worked in. */
export function cooked(food: FoodItem, grams: number, cook?: Cooking): Nutrition {
  const n = portion(food, grams);
  const oil = extraOil(food, grams, cook);
  if (oil === 0) return n;
  // Ghee and sunflower oil differ about fivefold in saturated fat, so that line is left out rather than guessed.
  const { satFat: _unknown, ...rest } = n;
  return { ...rest, kcal: Math.max(0, n.kcal + oil * OIL_KCAL), fat: Math.max(0, n.fat + oil) };
}
export const cookText = (cook?: Cooking) =>
  isStandard(cook) ? '' : [cook!.style === 'low' ? 'low oil' : cook!.style === 'rich' ? 'rich' : '', cook!.tsp ? `+${cook!.tsp} tsp oil` : ''].filter(Boolean).join(', ');

export const defaultGrams = (food: FoodItem) => food.servings[0]?.grams ?? 100;

/** "2 × scoop, 72 g" or "150 g". Matches the largest serving that fits in halves. */
export function amountText(food: FoodItem, grams: number, serving?: Serving): string {
  const weight = `${round(grams, 1)} ${food.unit}`;
  const s = serving ?? food.servings.find((x) => Math.abs((grams / x.grams) * 2 - Math.round((grams / x.grams) * 2)) < 0.01 && grams / x.grams >= 0.5);
  if (!s) return weight;
  const count = round(grams / s.grams, 2);
  const text = count === 1 && !/^\d/.test(s.label) ? `1 ${s.label}` : count === 1 ? s.label : `${count} × ${s.label}`;
  return food.noWeight ? text : `${text}, ${weight}`;
}

export function toEntry(food: FoodItem, grams: number, serving?: Serving, cook?: Cooking): Omit<FoodLogEntry, 'id' | 'date'> {
  const n = cooked(food, grams, cook);
  const macros = { protein: round(n.protein, 1), carbs: round(n.carbs, 1), fat: round(n.fat, 1) };
  return {
    name: (food.brand && !food.name.toLowerCase().includes(food.brand.toLowerCase()) ? `${food.brand} ${food.name}` : food.name).slice(0, 120),
    detail: `${[amountText(food, grams, serving), cookText(cook)].filter(Boolean).join(', ')}: ${Math.round(n.protein)} P, ${Math.round(n.carbs)} C, ${Math.round(n.fat)} F`,
    ...macros, kcal: round(n.kcal, 1), foodId: food.id, grams: round(grams, 2), ...(!isStandard(cook) && { cook }),
  };
}

/** The label's calories and macros disagree by more than rounding, fiber or sweeteners explain. */
export const looksOff = ({ per100: n }: FoodItem) => Math.abs(kcalOf(n) - n.kcal) > Math.max(25, n.kcal * 0.25);
