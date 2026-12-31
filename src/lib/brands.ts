import type { FoodItem, Nutrition } from '../data/types';
import { kcalOf } from './nutrition';
import { round } from './units';

/** Open Food Facts: packaged products entered by volunteers, free to use under the ODbL. */
const API = 'https://world.openfoodfacts.org';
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
    ...(text(p.brands, 60) && { brand: text(p.brands, 60).split(',')[0]!.trim() }),
    per100,
    servings: grams && grams >= 1 && grams <= 1500 ? [{ label: /[a-z]/.test(label) ? label.slice(0, 30) : 'serving', grams: round(grams, 1) }] : [],
    unit,
    source: 'brand',
  };
}

export type BrandResult = { ok: true; foods: FoodItem[] } | { ok: false; reason: 'offline' | 'busy' };
const cache = new Map<string, FoodItem[]>();
export const isBarcode = (q: string) => /^\d{8,14}$/.test(q.replace(/\s/g, ''));

/** Runs only when someone asks for it: the service allows about ten searches a minute. */
export async function searchBrands(query: string): Promise<BrandResult> {
  const q = query.trim().toLowerCase();
  const known = cache.get(q);
  if (known) return { ok: true, foods: known };
  const code = isBarcode(q) ? q.replace(/\s/g, '') : null;
  const url = code
    ? `${API}/api/v2/product/${code}.json?fields=${FIELDS}&app_name=KINETIX`
    : `${API}/cgi/search.pl?${new URLSearchParams({ search_terms: q, search_simple: '1', action: 'process', json: '1', page_size: '40', fields: FIELDS, app_name: 'KINETIX' })}`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(15000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok && response.status !== 404) return { ok: false, reason: 'busy' };
    const body = (await response.json()) as { products?: Product[]; product?: Product };
    const seen = new Set<string>();
    const foods = (code ? (body.product ? [body.product] : []) : (body.products ?? [])).map(readProduct).filter((f): f is FoodItem => {
      if (!f) return false;
      const key = `${f.brand} ${f.name} ${f.per100.kcal} ${f.per100.protein}`.toLowerCase();
      return !seen.has(key) && Boolean(seen.add(key));
    });
    cache.set(q, foods);
    return { ok: true, foods };
  } catch (e) {
    return { ok: false, reason: e instanceof SyntaxError || (e instanceof DOMException && e.name === 'TimeoutError') ? 'busy' : 'offline' };
  }
}
