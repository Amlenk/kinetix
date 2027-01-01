// Writes src/data/foods.json (dishes and everyday foods), src/data/foods-india.json (many more Indian ones), src/data/recipe-foods.json (recipe ingredients) and src/data/foods-usda.json (everything else).
// Run with `npm run foods` after editing lists.mjs.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { INDIA_DISHES, INDIA_EXTRA, INDIA_INGREDIENTS, INDIA_OWN, INDIA_STAPLES } from './india.mjs';
import { COMMON, DISHES, EXTRA, INGREDIENTS, OWN, RECIPE_FOODS } from './lists.mjs';

const root = new URL('../../', import.meta.url);
const rows = JSON.parse(readFileSync(new URL('node_modules/tempo-food-db/data/tempolife-foods.json', root), 'utf8')).filter((r) => r.source === 'usda_sr_legacy');
const values = (r) => [r.kcal_per_100g, r.protein_g, r.carbs_g, r.fat_g, r.fiber_g, r.sugar_g, r.saturated_fat_g, r.salt_g];
const byName = new Map();
for (const r of rows) byName.set(r.name, [...(byName.get(r.name) ?? []), values(r)]);
const usda = (key) => {
  const [name, kcal] = key.split(' @');
  const found = (byName.get(name) ?? []).filter((v) => !kcal || v[0] === Number(kcal));
  if (!found.length) throw new Error(`Not in the USDA data: ${key}`);
  if (found.some((v) => [0, 1, 2, 3].some((i) => v[i] !== found[0][i]))) throw new Error(`Two USDA foods are called "${name}". Add @ and the kcal of the right one: ${found.map((v) => v[0]).join(' or ')}`);
  return found[0];
};
const tidy = (v) => v.map((n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const SWEET = /\bsweet\b/;
const names = { ...INGREDIENTS, ...INDIA_INGREDIENTS };
const extras = { ...EXTRA, ...INDIA_EXTRA };
const ingredient = (key) => extras[key] ?? usda(names[key] ?? key);
const FATS = ['oil', 'ghee', 'butter', 'mustardoil', 'coconutoil'];
const dish = (([name, also, parts, cooked, servings, unit]) => {
  const total = Array(7).fill(0);
  for (const [key, grams] of Object.entries(parts)) ingredient(key).slice(0, 7).forEach((n, i) => (total[i] += ((n ?? 0) * grams) / 100));
  // Salt is left out: everyone salts to taste.
  // Fat that the cook adds, which is what changes between a home and a restaurant version. Sweets and drinks are left alone.
  const added = SWEET.test(also) || unit ? 0 : FATS.reduce((sum, k) => sum + (parts[k] ?? 0), 0);
  return [`d:${slug(name)}`, name, also, ...tidy(total.map((n) => (n * 100) / cooked)), null, servings, unit ?? 'g', ...(added ? tidy([(added * 100) / cooked]) : [])];
});
const staple = ([key, name, also, servings, unit]) => [`c:${slug(name)}`, name, also, ...tidy(usda(key)), servings, unit ?? 'g'];
const typical = ([name, also, v, servings]) => [`c:${slug(name)}`, name, also, ...tidy(v), null, servings, 'g'];
const basics = [...COMMON.map(staple), ...OWN.map(typical), ...DISHES.map(dish)];
const india = [...INDIA_DISHES.map(dish), ...INDIA_STAPLES.map(([key, name, also, ...rest]) => staple([key, name, /, raw/.test(key) ? `${also} raw` : also, ...rest])), ...INDIA_OWN.map(typical)];
if (new Set([...basics, ...india].map((b) => b[0])).size !== basics.length + india.length) throw new Error('Two foods share a name');

// The rest of the USDA set, minus butcher's variants, baby food and near-duplicates.
const SKIP = /separable|trimmed to|imported|baby ?food|babyfood|infant formula|child formula|commodity|alaska native|navajo|hopi|apache|shoshone|plains indians|southwest\)|industrial|principal uses|formulated bar|usda|, prime|, select|, choice|carcass|composite of|variety meats|rendered|unprepared|dry mix|protein fortified|enriched, .*unenriched|leavening|gelatin|shortening|for reference/i;
const used = new Set([...COMMON, ...INDIA_STAPLES].map((c) => c[0].split(' @')[0]));
const seen = new Set();
const kept = new Map();
const close = (a, b) => Math.abs(a[0] - b[0]) <= Math.max(8, a[0] * 0.05) && [1, 2, 3].every((i) => Math.abs((a[i] ?? 0) - (b[i] ?? 0)) <= 2);
const rest = [];
for (const r of rows) {
  if (SKIP.test(r.name) || used.has(r.name) || r.kcal_per_100g === null || r.kcal_per_100g > 905) continue;
  const v = tidy(values(r));
  const plain = r.name.replace(/, (with|without)( added)? salt( added)?$/i, '').replace(/ \((Unsalted|Includes foods for USDA.*)\)$/i, '');
  const key = `${plain.toLowerCase()}|${v[0]}`;
  if (seen.has(key)) continue;
  seen.add(key);
  // Same name and nearly the same numbers: one line is enough.
  const twins = kept.get(plain.toLowerCase()) ?? [];
  if (twins.some((t) => close(t, v))) continue;
  kept.set(plain.toLowerCase(), [...twins, v]);
  rest.push([`u:${createHash('sha1').update(key).digest('hex').slice(0, 8)}`, plain, ...v]);
}
rest.sort((a, b) => a[1].localeCompare(b[1]));
if (new Set(rest.map((b) => b[0])).size !== rest.length) throw new Error('Two USDA foods share an id');
// [kcal, protein, carbs, fat] per 100 g for each recipe ingredient.
const byId = new Map(basics.map((b) => [b[0], b.slice(3, 7)]));
const recipe = Object.fromEntries(Object.entries(RECIPE_FOODS).map(([id, from]) => {
  const v = /^[cd]:/.test(from) ? byId.get(from) : tidy(usda(from)).slice(0, 4);
  if (!v) throw new Error(`Recipe ingredient "${id}" points at a missing food: ${from}`);
  return [id, v];
}));
const lines = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`;
writeFileSync(new URL('src/data/foods.json', root), lines(basics));
writeFileSync(new URL('src/data/foods-india.json', root), lines(india));
writeFileSync(new URL('src/data/foods-usda.json', root), lines(rest));
writeFileSync(new URL('src/data/recipe-foods.json', root), `${JSON.stringify(recipe, null, 1).replace(/\n\s+(?=[\d\]])/g, ' ')}\n`);
console.log(`${basics.length} everyday foods and dishes, ${india.length} more Indian ones, ${rest.length} more from USDA`);
