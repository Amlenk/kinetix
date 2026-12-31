// Writes src/data/foods.json (dishes and everyday foods) and src/data/foods-usda.json (everything else).
// Run with `npm run foods` after editing lists.mjs.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { COMMON, DISHES, EXTRA, INGREDIENTS, OWN } from './lists.mjs';

const root = new URL('../../', import.meta.url);
const rows = JSON.parse(readFileSync(new URL('node_modules/tempo-food-db/data/tempolife-foods.json', root), 'utf8')).filter((r) => r.source === 'usda_sr_legacy');
const values = (r) => [r.kcal_per_100g, r.protein_g, r.carbs_g, r.fat_g, r.fiber_g, r.sugar_g, r.saturated_fat_g, r.salt_g];
const byName = new Map();
for (const r of rows) if (!byName.has(r.name)) byName.set(r.name, values(r));
const usda = (name) => {
  const v = byName.get(name);
  if (!v) throw new Error(`Not in the USDA data: ${name}`);
  return v;
};
const tidy = (v) => v.map((n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const ingredient = (key) => EXTRA[key] ?? usda(INGREDIENTS[key] ?? key);
const dishes = DISHES.map(([name, also, parts, cooked, servings, unit]) => {
  const total = Array(7).fill(0);
  for (const [key, grams] of Object.entries(parts)) ingredient(key).slice(0, 7).forEach((n, i) => (total[i] += ((n ?? 0) * grams) / 100));
  // Salt is left out: everyone salts to taste.
  return [`d:${slug(name)}`, name, also, ...tidy(total.map((n) => (n * 100) / cooked)), null, servings, unit ?? 'g'];
});
const common = COMMON.map(([key, name, also, servings, unit]) => [`c:${slug(name)}`, name, also, ...tidy(usda(key)), servings, unit ?? 'g']);
const own = OWN.map(([name, also, v, servings]) => [`c:${slug(name)}`, name, also, ...tidy(v), null, servings, 'g']);
const basics = [...common, ...own, ...dishes];
if (new Set(basics.map((b) => b[0])).size !== basics.length) throw new Error('Two foods share a name');

// The rest of the USDA set, minus butcher's variants, baby food and near-duplicates.
const SKIP = /separable|trimmed to|imported|baby ?food|babyfood|infant formula|child formula|commodity|alaska native|navajo|hopi|apache|shoshone|plains indians|southwest\)|industrial|principal uses|formulated bar|usda|, prime|, select|, choice|carcass|composite of|variety meats|rendered|unprepared|dry mix|protein fortified|enriched, .*unenriched|leavening|gelatin|shortening|for reference/i;
const used = new Set(COMMON.map((c) => c[0]));
const seen = new Set();
const rest = [];
for (const r of rows) {
  if (SKIP.test(r.name) || used.has(r.name) || r.kcal_per_100g === null || r.kcal_per_100g > 905) continue;
  const v = tidy(values(r));
  const plain = r.name.replace(/, (with|without)( added)? salt( added)?$/i, '').replace(/ \((Unsalted|Includes foods for USDA.*)\)$/i, '');
  const key = `${plain.toLowerCase()}|${v[0]}`;
  if (seen.has(key)) continue;
  seen.add(key);
  rest.push([`u:${createHash('sha1').update(key).digest('hex').slice(0, 8)}`, plain, ...v]);
}
rest.sort((a, b) => a[1].localeCompare(b[1]));
if (new Set(rest.map((b) => b[0])).size !== rest.length) throw new Error('Two USDA foods share an id');
const lines = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`;
writeFileSync(new URL('src/data/foods.json', root), lines(basics));
writeFileSync(new URL('src/data/foods-usda.json', root), lines(rest));
console.log(`${basics.length} everyday foods and dishes, ${rest.length} more from USDA`);
