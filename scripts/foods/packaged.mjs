// Builds src/data/foods-packaged.json from the official Open Food Facts download (ODbL).
//
//   node scripts/foods/packaged.mjs --extract products.csv.gz india.tsv   keeps the Indian rows and the columns below
//   node scripts/foods/packaged.mjs --build india.tsv                     checks them and writes the pack
//
// Get the file from https://world.openfoodfacts.org/data ("CSV data export"). It is about 0.9 GB. Please do not
// collect the same data through their search pages or API: they ask for the download to be used instead.
import { createReadStream, createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

const COLUMNS = ['code', 'product_name', 'brands', 'quantity', 'serving_size', 'serving_quantity', 'countries_tags', 'unique_scans_n', 'completeness', 'last_modified_t', 'energy-kcal_100g', 'energy_100g', 'proteins_100g', 'carbohydrates_100g', 'fat_100g', 'fiber_100g', 'sugars_100g', 'saturated-fat_100g', 'salt_100g'];
/** 890 is the barcode prefix that GS1 India gives out. */
const indian = (row) => row.countries_tags.split(',').includes('en:india') || /^890\d{10}$/.test(row.code);

async function extract(from, to) {
  const lines = createInterface({ input: createReadStream(from).pipe(createGunzip()), crlfDelay: Infinity });
  const out = createWriteStream(to);
  let at;
  let read = 0;
  let kept = 0;
  out.write(`${COLUMNS.join('\t')}\n`);
  for await (const line of lines) {
    const cells = line.split('\t');
    if (!at) {
      at = Object.fromEntries(COLUMNS.map((c) => [c, cells.indexOf(c)]));
      const missing = COLUMNS.filter((c) => at[c] < 0);
      if (missing.length) throw new Error(`Columns not in the file: ${missing.join(', ')}`);
      continue;
    }
    read++;
    const row = Object.fromEntries(COLUMNS.map((c) => [c, cells[at[c]] ?? '']));
    if (!indian(row)) continue;
    kept++;
    out.write(`${COLUMNS.map((c) => row[c]).join('\t')}\n`);
  }
  await new Promise((done) => out.end(done));
  console.log(`${read} products read, ${kept} sold in India`);
}

/** Brands people look for at the gym and in quick-commerce apps. Everything that passes the checks is kept for these. */
const BRANDS = [
  ['Amul', /^amul\b/], ['Mother Dairy', /^mother ?dairy/], ['Milky Mist', /^milky ?mist/], ['Epigamia', /^epigamia/], ['iD Fresh', /^(id|id fresh( food)?|id fresh foods.*)$/],
  ['Akshayakalpa', /^akshayakalpa/], ['Country Delight', /^country delight/], ['Nandini', /^nandini/], ['Heritage', /^heritage/], ['Aavin', /^aavin/], ['Verka', /^verka/], ['Gowardhan', /^(gowardhan|go cheese|go$)/],
  ['Pintola', /^pintola/], ['MyFitness', /^my ?fitness$/], ['Alpino', /^alpino/], ['The Health Factory', /^(the )?health factory/], ['Britannia', /^brit+an+ia/], ['Yoga Bar', /^yoga ?bar/],
  ['The Whole Truth', /^(the )?whole truth/], ['RiteBite', /^rite ?bite|^max protein/], ['SuperYou', /^super ?you/], ['MuscleBlaze', /^muscle ?blaze/], ['Avvatar', /^avvatar/],
  ['Optimum Nutrition', /^(optimum nutrition|on$)/], ['Nakpro', /^nakpro/], ['AS-IT-IS', /^as[- ]?it[- ]?is/], ['Nutrabay', /^nutrabay/], ['FuelOne', /^fuel ?one/], ['MyProtein', /^my ?protein$/], ['Cosmix', /^cosmix/],
  ['True Elements', /^true elements/], ['Saffola', /^saffola/], ['Quaker', /^quaker/], ["Kellogg's", /^kellogg/], ['Haldiram’s', /^(haldiram|halirams)/], ['Bikaji', /^bikaji/], ['Bikano', /^bikano/], ['Parle', /^parle/],
  ['Sunfeast', /^sunfeast/], ['Aashirvaad', /^aas?h?irvaad/], ['Maggi', /^maggi/], ['MTR', /^mtr\b/], ['Tata', /^tata\b/], ['Patanjali', /^patanjali/], ['Cadbury', /^cadbury/], ["Lay's", /^lay['’]?s/],
  ['Kurkure', /^kurkure/], ['Too Yumm', /^too yum/], ['Paper Boat', /^paper ?boat/], ['Raw Pressery', /^raw pressery/], ['Slurrp Farm', /^slurrp/], ['Happilo', /^happilo/], ['Farmley', /^farmley/], ['Modern', /^modern( bread)?$/],
  ['English Oven', /^english oven/], ['Harvest Gold', /^harvest gold/], ['Unibic', /^unibic/], ['Veeba', /^veeba/], ['Kissan', /^kissan/], ['Dabur', /^dabur/], ['Horlicks', /^horlicks/], ['Bournvita', /^bournvita/], ['Wingreens', /^wingreens/],
];
/** [what the name says, lowest and highest believable kcal per 100 g]. The first match counts. */
const RANGES = [
  [/peanut butter|almond butter|cashew butter|nut butter/i, 430, 720], [/butter ?milk|chaa?s\b|mattha/i, 8, 90], [/butter (cookie|biscuit|chicken|masala|naan|murukku|crunch)|paneer butter/i, 60, 600],
  [/\bghee\b(?!.*(roast|ladd?oo|cookie|biscuit|mysore|sohan|soan|papdi|halwa|podi))|sunflower oil|mustard oil|olive oil|groundnut oil|rice bran oil|coconut oil|cooking oil/i, 800, 930], [/\bbutter\b/i, 380, 770],
  [/gainer|whey|isolate|casein|plant protein|protein powder/i, 300, 440], [/milk ?shake|lassi|flavou?red milk|cold coffee|kool|smoothie/i, 30, 160], [/milk powder|dairy whitener|condensed/i, 300, 530], [/milk chocolate|choco|chocolate/i, 60, 640],
  [/shrikhand|ice ?cream|kulfi|misti|mishti/i, 80, 350], [/dahi|curd|yogh?urt/i, 30, 190], [/paneer(?!.*(tikka|masala|momo|paratha|pizza|makhani|samosa|roll))/i, 140, 380], [/cheese (slice|block|cube|spread)|mozzarella|cheddar/i, 170, 440],
  [/\bmilk\b/i, 28, 130], [/biscuit|cookie|cracker|rusk|marie|parle-?g|good ?day/i, 340, 600], [/bhujia|sev\b|namkeen|mixture|chips|wafers|kurkure|murukku|chakli|mathri/i, 300, 660], [/bread|pav\b|bun\b|kulcha|naan|paratha|parot|roti|chapati/i, 190, 430],
  [/ketchup/i, 70, 170], [/\bjam\b/i, 180, 320], [/batter/i, 90, 220], [/muesli|granola|oats|corn ?flakes|chocos|flakes/i, 300, 560], [/noodle|pasta|vermicelli/i, 60, 520], [/juice|nectar|soda|cola/i, 0, 120], [/\bbar\b/i, 250, 620], [/atta|flour|maida|besan|\bdal\b|rice|poha|sooji|rava/i, 90, 480],
];

/** The last digit of a real EAN or UPC is worked out from the others. */
const realCode = (code) => /^\d{8}$|^\d{12,13}$/.test(code) && (10 - ([...code].slice(0, -1).reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 1 : 3), 0) % 10)) % 10 === Number(code.at(-1));
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Tidies shouting and lower-case names without touching mixed ones. */
const title = (s) => (s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : s);

async function build(from) {
  // Vite reads the app's own TypeScript, so the pack passes exactly the same checks as a live search.
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  const { readProduct } = await vite.ssrLoadModule('/src/lib/brands.ts');
  const [head, ...lines] = readFileSync(from, 'utf8').split('\n').filter(Boolean);
  const columns = head.split('\t');
  const dropped = {};
  const drop = (why) => { dropped[why] = (dropped[why] ?? 0) + 1; };
  const kept = new Map();
  for (const line of lines) {
    const row = Object.fromEntries(line.split('\t').map((v, i) => [columns[i], v]));
    const number = (key) => (row[key] === '' ? undefined : Number(row[key]));
    const food = readProduct({
      code: row.code, product_name: row.product_name, brands: row.brands, quantity: row.quantity, serving_size: row.serving_size, serving_quantity: row.serving_quantity || undefined,
      nutriments: Object.fromEntries([['energy-kcal_100g', number('energy-kcal_100g')], ['energy-kj_100g', number('energy_100g')], ...COLUMNS.slice(12).map((c) => [c, number(c)])]),
    });
    if (!food) { drop('no name, missing macros or impossible values'); continue; }
    if (!realCode(row.code)) { drop('barcode fails its check digit'); continue; }
    const raw = plain(row.brands.split(',')[0]);
    const known = BRANDS.find(([, test]) => test.test(row.brands.split(',')[0].trim().toLowerCase()) || test.test(raw));
    const brand = known?.[0] ?? title(food.brand ?? '');
    let name = title(food.name.replace(/\s*[-–|,(]?\s*\b\d+(\.\d+)?\s*(g|gm|gms|kg|ml|l|ltr)\b\.?\)?\s*$/i, '').trim());
    if (/[^\x00-\u024f\u2010-\u2027™®]/.test(name) || !/[a-z]{3}/i.test(name) || !plain(name) || plain(name) === plain(brand)) { drop('name unusable or in another script'); continue; }
    if (!brand) { drop('no brand'); continue; }
    const { kcal, protein, carbs, fat, fiber = 0 } = food.per100;
    const most = protein * 4 + carbs * 4 + fat * 9;
    const least = most - fiber * 4;
    const room = Math.max(12, kcal * 0.12);
    if (kcal > most + room || kcal < least - room) { drop('calories and macros disagree'); continue; }
    if (protein + carbs + fat < 0.5 && !known) { drop('nothing in it'); continue; }
    const range = RANGES.find(([test]) => test.test(name));
    if (range && (kcal < range[1] || kcal > range[2])) { drop('not believable for that kind of food'); continue; }
    const scans = Number(row.unique_scans_n) || 0;
    // Any other brand has to be one that several people have looked up.
    if (!known && scans < 2) { drop('little-known brand, never scanned twice'); continue; }
    // "100 g" as a serving is only the basis of the table, not something people eat.
    const serving = food.servings[0]?.grams === 100 && food.servings[0].label === 'serving' ? undefined : food.servings[0];
    const v = food.per100;
    kept.set(row.code, { known: Boolean(known), scans, row: [row.code, name.slice(0, 70), brand, v.kcal, v.protein, v.carbs, v.fat, v.fiber ?? null, v.sugar ?? null, v.satFat ?? null, v.salt ?? null, serving ? [serving.label, serving.grams] : null, food.unit] });
  }
  await vite.close();
  const list = [...kept.values()].sort((x, y) => x.row[2].localeCompare(y.row[2]) || x.row[1].localeCompare(y.row[1]) || x.row[0].localeCompare(y.row[0])).map((k) => k.row);
  writeFileSync(new URL('../../src/data/foods-packaged.json', import.meta.url), `[\n${list.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
  console.log(`${lines.length} products read, ${list.length} kept`, dropped);
}

const [mode, a, b] = process.argv.slice(2);
if (mode === '--extract' && a && b) await extract(a, b);
else if (mode === '--build' && a) await build(a);
else throw new Error('Use --extract products.csv.gz india.tsv, or --build india.tsv');
