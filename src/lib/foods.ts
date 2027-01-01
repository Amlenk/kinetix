import BASICS from '../data/foods.json';
import type { Cooking, CookStyle, FoodItem, FoodLogEntry, Nutrition, Serving } from '../data/types';
import { sameAs, sound, withPhrases } from './hinglish';
import { kcalOf } from './nutrition';
import { round } from './units';

type Value = number | null;
type UsdaRow = [id: string, name: string, kcal: number, protein: Value, carbs: Value, fat: Value, fiber: Value, sugar: Value, satFat: Value, salt: Value];
type PackRow = [code: string, name: string, brand: string, kcal: number, protein: Value, carbs: Value, fat: Value, fiber: Value, sugar: Value, satFat: Value, salt: Value, serving: [string, number] | null, unit: 'g' | 'ml'];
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
  /** Every word as it sounds. Left out for the English-only USDA list. */
  sounds?: string;
}
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'.]/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
const index = (food: FoodItem, also = '', spoken = true): Indexed => {
  const title = plain(food.name);
  const more = plain(`${food.brand ?? ''} ${also}`);
  return { food, title, also: more, ...(spoken && { sounds: ` ${`${title} ${more}`.split(' ').map(sound).join(' ')} ` }) };
};

const fromBasic = ([id, name, also, ...rest]: BasicRow) =>
  index({ id, name, per100: nutrition(rest.slice(0, 8) as Value[]), servings: (rest[8] as [string, number][]).map(([label, grams]) => ({ label, grams })), unit: rest[9] as 'g' | 'ml', source: 'basic', ...(typeof rest[10] === 'number' && { addedFat: rest[10] }) }, also);
/** Everyday foods and dishes, always ready. */
const basics = (BASICS as unknown as BasicRow[]).map(fromBasic);
export const BASIC_FOODS = basics.map((b) => b.food);

let india: Indexed[] = [];
let pack: Indexed[] = [];
let usda: Indexed[] = [];
const packIndex = new Map<string, FoodItem>();

/** Loads a list once. If it fails, the next call tries again. */
function once(load: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | undefined;
  return () =>
    (running ??= load().catch(() => {
      running = undefined;
    }));
}
export const loadIndia = once(async () => {
  india = ((await import('../data/foods-india.json')).default as unknown as BasicRow[]).map(fromBasic);
});
/** Packaged foods sold in India, with their barcodes. Works without a connection. */
export const loadPack = once(async () => {
  pack = ((await import('../data/foods-packaged.json')).default as unknown as PackRow[]).map(([code, name, brand, ...rest]) => {
    const serving = rest[8] as [string, number] | null;
    return index({ id: `o:${code}`, name, brand, per100: nutrition(rest.slice(0, 8) as Value[]), servings: serving ? [{ label: serving[0], grams: serving[1] }] : [], unit: rest[9] as 'g' | 'ml', source: 'brand' });
  });
  for (const { food } of pack) packIndex.set(food.id.slice(2).padStart(13, '0'), food);
});
const loadUsda = once(async () => {
  usda = ((await import('../data/foods-usda.json')).default as unknown as UsdaRow[]).map(([id, name, ...v]) => index({ id, name, per100: nutrition(v), servings: [], unit: /^(beverages|milk,|alcoholic)/i.test(name) && !/powder|dry/i.test(name) ? 'ml' : 'g', source: 'usda' }, '', false));
});
/** All three long lists. They load the first time someone opens food search. */
export const loadFoods = () => Promise.all([loadIndia(), loadPack(), loadUsda()]).then(() => undefined);
export const packByCode = (code: string) => packIndex.get(code.padStart(13, '0'));

/** True when two words differ by one letter added, missing, changed or swapped. */
export function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) return true;
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
}

/** How well one typed word fits a food. Zero means not at all. */
function fit(w: string, { title, also }: Indexed): number {
  if (title === w) return 16;
  if (title.startsWith(w)) return title[w.length] === ' ' ? 14 : 11;
  if (` ${title} `.includes(` ${w} `)) return 10;
  if (title.includes(` ${w}`)) return 8;
  if (` ${also} `.includes(` ${w} `)) return 7;
  if (` ${also}`.includes(` ${w}`)) return 5;
  return w.length > 3 && title.includes(w) ? 3 : 0;
}
interface Word {
  text: string;
  others: readonly string[];
  heard: string;
}
const toWords = (query: string): Word[] => query.split(' ').filter(Boolean).map((text) => ({ text, others: sameAs(text), heard: sound(text) }));

function score(words: Word[], x: Indexed, loose: boolean): number {
  const all = `${x.title} ${x.also}`;
  // Most foods have nothing to do with the query, and this finds that out quickly.
  if (!loose) for (const { text, others, heard } of words) if (!all.includes(text) && !others.some((o) => all.includes(o)) && !x.sounds?.includes(heard)) return 0;
  let total = 0;
  for (const { text, others, heard } of words) {
    let best = fit(text, x);
    // Another name for the same food counts almost as much as the one that was typed.
    // Whole words only: "chila" must not find "enchilada".
    for (const other of others) {
      const points = best < 16 ? fit(other, x) : 0;
      if (points >= 7) best = Math.max(best, points * 0.9);
    }
    if (!best && x.sounds && heard.length > 2) best = x.sounds.includes(` ${heard} `) ? 6 : heard.length > 3 && x.sounds.includes(` ${heard}`) ? 4 : 0;
    if (!best && loose && text.length > 3 && `${x.title} ${x.also}`.split(' ').some((t) => t.length > 3 && nearly(text, t))) best = 4;
    if (!best) return 0;
    total += best;
  }
  return total / words.length - x.title.length / 40;
}

/** What people most often mean by a short word such as "rice" or "egg". */
const STAPLES = new Set(['steamed-rice', 'roti', 'toor-dal-tadka', 'chicken-curry', 'plain-paratha', 'masala-chai-with-sugar', 'boiled-egg', 'whole-milk', 'toned-milk-2-fat', 'curd', 'paneer', 'chicken-breast-cooked', 'brown-bread', 'white-bread', 'oats-dry', 'boiled-potato', 'whey-protein-generic', 'cheddar-cheese', 'cheese-pizza', 'black-coffee', 'soya-chunks-dry', 'chicken-biryani', 'veg-biryani', 'apple', 'almonds', 'idli', 'plain-dosa', 'chole', 'rajma-masala', 'poha', 'fish-curry', 'mutton-curry', 'besan-chilla', 'khichdi', 'samosa']);
const staple = (id: string) => (STAPLES.has(id.slice(2)) && !id.startsWith('u:') ? 5 : 0);

export interface Found {
  pantry: FoodItem[];
  /** Everyday foods, Indian dishes and staples. */
  indian: FoodItem[];
  /** Brands sold in India, stored on the device. */
  packaged: FoodItem[];
  usda: FoodItem[];
}
const LIMIT = { pantry: 20, indian: 20, packaged: 40, usda: 15 };

/** Always in this order: your own foods, Indian and everyday foods, brands sold in India, then the long USDA list. */
export function searchTiers(query: string, mine: FoodItem[]): Found {
  const typed = plain(query);
  const queries = [...new Set([typed, withPhrases(typed)])].map(toWords).filter((w) => w.length);
  const own = new Set(mine.map((f) => f.id));
  const lists: [keyof Found, Indexed[]][] = [['pantry', mine.map((f) => index(f))], ['indian', [...basics, ...india]], ['packaged', pack], ['usda', usda]];
  const run = (loose: boolean): Found => {
    const found: Found = { pantry: [], indian: [], packaged: [], usda: [] };
    for (const [tier, list] of lists) {
      const hits: { food: FoodItem; points: number }[] = [];
      for (const x of list) {
        if (tier !== 'pantry' && own.has(x.food.id)) continue;
        const points = Math.max(0, ...queries.map((words) => score(words, x, loose)));
        if (points > 0) hits.push({ food: x.food, points: points + staple(x.food.id) });
      }
      hits.sort((a, b) => b.points - a.points || a.food.name.length - b.food.name.length);
      // The same product in several pack sizes is one line. Each size still answers to its own barcode.
      const seen = new Set<string>();
      for (const { food } of hits) {
        if (found[tier].length >= LIMIT[tier]) break;
        const key = tier === 'packaged' ? plain(`${food.brand} ${food.name}`) : food.id;
        if (seen.has(key)) continue;
        seen.add(key);
        found[tier].push(food);
      }
    }
    return found;
  };
  const strict = run(false);
  return Object.values(strict).reduce((n, l) => n + l.length, 0) < 3 ? run(true) : strict;
}
/** The same results as one list. */
export const searchFoods = (query: string, mine: FoodItem[]): FoodItem[] => Object.values(searchTiers(query, mine)).flat();

export const findFood = (id: string, mine: FoodItem[]) =>
  mine.find((f) => f.id === id) ?? basics.find((x) => x.food.id === id)?.food ?? india.find((x) => x.food.id === id)?.food ?? (id.startsWith('o:') ? packByCode(id.slice(2)) : undefined) ?? usda.find((x) => x.food.id === id)?.food;

/* Where the numbers come from --------------------------------------------- */

export type Provenance = 'Sourced' | 'Estimate' | 'User';
/** Common foods that USDA does not list, so a typical value stands in. */
const TYPICAL = new Set(['c:paneer', 'c:soya-chunks-dry', 'c:ragi-flour', 'c:jowar-flour']);
export function provenance({ id, source }: FoodItem): { tag: Provenance; note: string } {
  if (source === 'mine') return { tag: 'User', note: 'You entered this food.' };
  if (source === 'brand') return { tag: 'Sourced', note: 'From Open Food Facts, entered by volunteers from the packet.' };
  if (id.startsWith('d:')) return { tag: 'Estimate', note: 'Worked out from a typical recipe and its cooked weight. Yours may differ.' };
  if (TYPICAL.has(id)) return { tag: 'Estimate', note: 'A typical value from packet labels and published tables.' };
  return { tag: 'Sourced', note: 'Measured values from USDA FoodData Central.' };
}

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

/**
 * The amount one tap logs. Many packets list no serving, and 100 g of butter is never what someone means,
 * so those start at a small, plain amount that the row shows before you tap.
 */
export function defaultGrams(food: FoodItem): number {
  const listed = food.servings[0]?.grams;
  if (listed) return listed;
  if (food.source !== 'brand') return 100;
  if (food.unit === 'ml') return 200;
  return food.per100.kcal >= 650 ? 10 : food.per100.kcal >= 300 ? 30 : 100;
}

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
