import type { FoodItem, Nutrition } from '../data/types';
import { kcalOf } from './nutrition';
import { round } from './units';

/** Open Food Facts: packaged products entered by volunteers, free to use under the ODbL. */
const API = 'https://world.openfoodfacts.org';
const SEARCH = 'https://search.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_en,brands,quantity,serving_size,serving_quantity,nutriments';

interface Product {
  code?: unknown;
  product_name?: unknown;
  product_name_en?: unknown;
  brands?: unknown;
  quantity?: unknown;
  serving_size?: unknown;
  serving_quantity?: unknown;
  nutriments?: Record<string, unknown>;
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, '’').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const number = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** Volunteers make typing mistakes, so anything impossible is dropped rather than shown. */
export function readProduct(p: Product): FoodItem | null {
  const code = text(p.code, 32);
  // The main server sends "MuscleBlaze, MB". The second one sends ["xx:muscleblaze"].
  const brand = text(Array.isArray(p.brands) ? p.brands[0] : p.brands, 60).split(',')[0]!.replace(/^[a-z]{2}:/, '').replace(/^[a-z]/, (c) => c.toUpperCase()).trim();
  const name = text(p.product_name, 90) || text(p.product_name_en, 90);
  const n = p.nutriments ?? {};
  const protein = number(n.proteins_100g);
  const carbs = number(n.carbohydrates_100g);
  const fat = number(n.fat_100g);
  if (!/^\d{4,}$/.test(code) || !name || protein === undefined || carbs === undefined || fat === undefined) return null;
  if (protein + carbs + fat > 105) return null;
  const kj = number(n['energy-kj_100g']);
  const kcal = number(n['energy-kcal_100g']) ?? (kj === undefined ? kcalOf({ protein, carbs, fat }) : kj / 4.184);
  if (kcal > 930 || (kcal === 0 && protein + carbs + fat > 2)) return null;
  const per100: Nutrition = { kcal: round(kcal, 1), protein: round(protein, 1), carbs: round(carbs, 1), fat: round(fat, 1) };
  for (const [key, field] of [['fiber', 'fiber_100g'], ['sugar', 'sugars_100g'], ['satFat', 'saturated-fat_100g'], ['salt', 'salt_100g']] as const) {
    const v = number(n[field]);
    if (v !== undefined && v <= 100) per100[key] = round(v, 1);
  }
  const size = text(p.serving_size, 60);
  const unit = /\d\s*(ml|cl|l|litres?|liters?)\b/i.test(size || text(p.quantity, 40)) ? 'ml' : 'g';
  const grams = number(p.serving_quantity) ?? number(/([\d.]+)\s*(?:g|gm|gms|grams?|ml)\b/i.exec(size)?.[1]);
  const label = size.replace(/[([]?\s*[\d.,]+\s*(g|gm|gms|grams?|ml)\b\.?\s*[)\]]?/gi, '').replace(/[()[\]|=~≈]/g, ' ').trim().replace(/^(1|one)\s+/i, '').replace(/\s+/g, ' ').toLowerCase();
  return {
    id: `o:${code}`,
    name,
    ...(brand && { brand }),
    per100,
    servings: grams && grams >= 1 && grams <= 1500 ? [{ label: /[a-z]/.test(label) ? label.slice(0, 30) : 'serving', grams: round(grams, 1) }] : [],
    unit,
    source: 'brand',
  };
}

export type BrandResult = { ok: true; foods: FoodItem[] } | { ok: false; reason: 'offline' | 'busy' };
const cache = new Map<string, FoodItem[]>();
export const isBarcode = (q: string) => /^\d{8,14}$/.test(q.replace(/\s/g, ''));

interface Answer {
  products?: Product[];
  hits?: Product[];
  product?: Product;
}
/** The parsed answer, or why there is none. */
async function ask(url: string): Promise<Answer | 'offline' | 'busy'> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok && response.status !== 404) return 'busy';
    return (await response.json()) as Answer;
  } catch (e) {
    // An overloaded server can also answer with a web page instead of data.
    if (e instanceof SyntaxError || (e instanceof DOMException && e.name === 'TimeoutError')) return 'busy';
    return navigator.onLine ? 'busy' : 'offline';
  }
}
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** One server after another, until one gives an answer. */
async function firstAnswer(urls: string[]): Promise<Product[] | 'offline' | 'busy'> {
  for (const [i, url] of urls.entries()) {
    if (i > 0) await pause(i * 600);
    const answer = await ask(url);
    if (answer === 'offline') return 'offline';
    if (answer !== 'busy') return answer.product ? [answer.product] : (answer.products ?? answer.hits ?? []);
  }
  return 'busy';
}
const mainSearch = (q: string, india: boolean) =>
  `${API}/cgi/search.pl?${new URLSearchParams({ search_terms: q, search_simple: '1', action: 'process', json: '1', page_size: '40', fields: FIELDS, app_name: 'KINETIX', ...(india && { countries_tags_en: 'india' }) })}`;
const backupSearch = (q: string, india: boolean) => `${SEARCH}/search?${new URLSearchParams({ q: india ? `${q} countries_tags:"en:india"` : q, page_size: '40', fields: FIELDS })}`;

/** Fewer good results than this from India, and the whole world is searched as well. */
export const ENOUGH = 3;

/**
 * Runs only when someone asks for it: the service allows about ten searches a minute.
 * Products sold in India come first. The main search is the most complete but is sometimes overloaded, so a second
 * server and one retry back it up.
 */
export async function searchBrands(query: string): Promise<BrandResult> {
  const q = query.trim().toLowerCase();
  const known = cache.get(q);
  if (known) return { ok: true, foods: known };
  const code = isBarcode(q) ? q.replace(/\s/g, '') : null;
  const seen = new Set<string>();
  const usable = (products: Product[]) =>
    products.map(readProduct).filter((f): f is FoodItem => {
      if (!f) return false;
      const key = `${f.brand} ${f.name} ${f.per100.kcal} ${f.per100.protein}`.toLowerCase();
      return !seen.has(key) && Boolean(seen.add(key));
    });
  let foods: FoodItem[] = [];
  if (code) {
    const direct = `${API}/api/v2/product/${code}.json?fields=${FIELDS}&app_name=KINETIX`;
    const answer = await firstAnswer([direct, backupSearch(`code:${code}`, false), direct]);
    if (typeof answer === 'string') return { ok: false, reason: answer };
    foods = usable(answer);
  } else {
    const local = await firstAnswer([mainSearch(q, true), backupSearch(q, true)]);
    if (local === 'offline') return { ok: false, reason: 'offline' };
    if (local !== 'busy') foods = usable(local);
    if (foods.length < ENOUGH) {
      const world = await firstAnswer([mainSearch(q, false), backupSearch(q, false), mainSearch(q, false)]);
      // A few Indian results are better than an error about the rest.
      if (typeof world !== 'string') foods = [...foods, ...usable(world)];
      else if (!foods.length) return { ok: false, reason: world };
    }
  }
  cache.set(q, foods);
  return { ok: true, foods };
}
