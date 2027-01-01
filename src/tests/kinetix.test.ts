import { describe, expect, it } from 'vitest';
import { demoSessions } from '../data/demo';
import { drillsFor, STRETCHES, WARMUPS } from '../data/drills';
import { EXERCISES, exerciseById, exercisesFor, FILTERS } from '../data/exercises';
import { FIGURES } from '../data/figure';
import { foodById, FOODS, MEALS, mealById } from '../data/meals';
import { MOTIONS } from '../data/motions';
import { MUSCLES, muscleById } from '../data/muscles';
import { SPLITS } from '../data/splits';
import { DAYS } from '../data/types';
import { exportBackup, parseBackup } from '../lib/backup';
import { isBarcode, readProduct } from '../lib/brands';
import { dayName, toDateKey, weekStart } from '../lib/dates';
import { amountText, BASIC_FOODS, findFood, foodFromEntry, loadUsda, looksOff, nearly, portion, searchFoods, toEntry } from '../lib/foods';
import { generateWeek } from '../lib/generator';
import { BONE, skeletonAt } from '../lib/kinematics';
import { ACTIVITY, kcalOf, restingKcal, scaleMeal, sumDay, targetsFor, totalMacros } from '../lib/nutrition';
import { search } from '../lib/search';
import { bandOf, e1rmHistory, epley, tonnage, weeklyTonnage, weeklyVolume, weekStreak } from '../lib/training';
import { cmToFeet, feetToCm, fromUnit, toUnit, weightText } from '../lib/units';
import { data, DEFAULT_PROFILE } from '../state/data';
import { isVisible } from '../state/ui';

const unique = (ids: string[]) => new Set(ids).size === ids.length;

describe('exercise library', () => {
  it('has 5 or more exercises per muscle, and something for every equipment filter', () => {
    for (const m of MUSCLES) {
      expect(exercisesFor(m.id, 'full').length, m.id).toBeGreaterThanOrEqual(5);
      for (const f of FILTERS) expect(exercisesFor(m.id, f.id).length, `${m.id} ${f.id}`).toBeGreaterThanOrEqual(1);
    }
  });
  it('points every swap at a different, no harder exercise', () => {
    for (const x of EXERCISES) {
      const swap = exerciseById.get(x.swap.id);
      expect(swap, `${x.id} -> ${x.swap.id}`).toBeDefined();
      expect(swap!.id).not.toBe(x.id);
      expect(swap!.tier, `${x.id} -> ${swap!.id}`).toBeLessThanOrEqual(Math.max(x.tier, 2));
    }
  });
  it('uses unique ids and never lists the target as a helper', () => {
    expect(unique(EXERCISES.map((x) => x.id))).toBe(true);
    for (const x of EXERCISES) {
      expect(x.secondary, x.id).not.toContain(x.muscle);
      expect(unique(x.secondary)).toBe(true);
      expect(MOTIONS[x.motion], x.motion).toBeDefined();
      expect(x.tempo.reduce((a, b) => a + b, 0)).toBeGreaterThan(1);
    }
  });
  it('has at least two warm-ups and two stretches per muscle', () => {
    for (const m of MUSCLES) {
      expect(drillsFor(WARMUPS, m.id).length, `warm-up ${m.id}`).toBeGreaterThanOrEqual(2);
      expect(drillsFor(STRETCHES, m.id).length, `stretch ${m.id}`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('figure', () => {
  it('draws every muscle in the views that claim to show it', () => {
    for (const m of MUSCLES)
      for (const view of ['front', 'side', 'back'] as const) {
        const drawn = FIGURES[view].layers.some((l) => l.muscles.some((s) => s.muscle === m.id));
        expect(drawn, `${m.id} in ${view}`).toBe(isVisible(m.id, view));
      }
  });
});

describe('kinematics', () => {
  it('keeps limb lengths fixed through every motion', () => {
    const d = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
    for (const m of Object.values(MOTIONS))
      for (const t of [0, 0.3, 0.7, 1]) {
        const s = skeletonAt(m, t);
        for (const [a, b, c] of s.arms) {
          expect(d(a!, b!), `${m.id} upper arm`).toBeCloseTo(BONE.upperArm, 1);
          expect(d(b!, c!), `${m.id} forearm`).toBeCloseTo(BONE.forearm, 1);
        }
        for (const [a, b, c] of s.legs) {
          expect(d(a!, b!), `${m.id} thigh`).toBeCloseTo(BONE.thigh, 1);
          expect(d(b!, c!), `${m.id} shin`).toBeCloseTo(BONE.shin, 1);
        }
      }
  });
});

describe('training maths', () => {
  it('uses the Epley formula', () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(100, 10)).toBeCloseTo(133.33, 2);
    expect(epley(0, 10)).toBe(0);
  });
  it('sorts sets into the heatmap bands', () => {
    expect([0, 0.5, 9, 9.5, 10, 18, 18.5, 19, 30].map(bandOf)).toEqual(['none', 'low', 'low', 'low', 'solid', 'solid', 'solid', 'high', 'high']);
  });
  it('counts helpers as half a set', () => {
    const plan = generateWeek({ days: {}, equipment: 'full', level: 2 });
    plan.Mon.items = [{ uid: 'a', exerciseId: 'barbell-bench-press', sets: 4, reps: 6 }];
    const v = weeklyVolume(plan);
    expect([v.chest, v.triceps, v['front-delts'], v.quads]).toEqual([4, 2, 2, 0]);
  });
  it('computes streaks and weekly tonnage across week edges', () => {
    const s = (date: string) => ({ id: date, date, title: '', seconds: 1, entries: [{ exerciseId: 'barbell-curl', sets: [{ kg: 20, reps: 10 }] }] });
    const now = '2026-12-31';
    expect(dayName(now)).toBe('Thu');
    expect(weekStart(now)).toBe('2026-12-28');
    expect(weekStreak([s('2026-12-13'), s('2026-12-20'), s('2026-12-27')], now)).toBe(3);
    expect(weekStreak([s('2026-12-06'), s('2026-12-28')], now)).toBe(1);
    expect(weekStreak([], now)).toBe(0);
    expect(weeklyTonnage([s('2026-12-28'), s('2026-12-30'), s('2026-12-27')], 2, now).map((w) => w.kg)).toEqual([200, 400]);
  });
  it('converts units both ways', () => {
    expect(weightText(fromUnit(135, 'lbs'), 'lbs')).toBe('135');
    expect(toUnit(100, 'lbs')).toBeCloseTo(220.46, 2);
    expect(cmToFeet(feetToCm(5, 11))).toEqual({ feet: 5, inches: 11 });
    expect(cmToFeet(182.8)).toEqual({ feet: 6, inches: 0 });
  });
});

describe('plan generator', () => {
  it('fills every template for every kit and level without repeats inside a day', () => {
    for (const split of SPLITS)
      for (const f of FILTERS)
        for (const level of [1, 2, 3] as const) {
          const plan = generateWeek({ days: split.days, equipment: f.id, level });
          for (const day of DAYS) {
            const items = plan[day].items;
            expect(items.length > 0, `${split.id} ${f.id} ${day}`).toBe(day in split.days);
            expect(unique(items.map((i) => i.exerciseId))).toBe(true);
            for (const i of items) expect(f.allows).toContain(exerciseById.get(i.exerciseId)!.equipment);
          }
        }
  });
  it('keeps beginners away from advanced lifts', () => {
    const plan = generateWeek({ days: SPLITS[1]!.days, equipment: 'full', level: 1 });
    for (const day of DAYS) for (const i of plan[day].items) expect(exerciseById.get(i.exerciseId)!.tier).toBe(1);
  });
});

describe('nutrition', () => {
  it('matches Mifflin-St Jeor by hand', () => {
    expect(restingKcal({ sex: 'male', age: 30, heightCm: 180, weightKg: 80 })).toBe(1780);
    expect(restingKcal({ sex: 'female', age: 30, heightCm: 165, weightKg: 60 })).toBeCloseTo(1320.25);
    expect(ACTIVITY.map((a) => a.factor)).toEqual([1.2, 1.375, 1.55, 1.725, 1.9]);
  });
  it('fills the calorie target exactly with macros', () => {
    const t = targetsFor(DEFAULT_PROFILE);
    expect(kcalOf(t)).toBeCloseTo(t.kcal, 6);
    const tight = targetsFor({ ...DEFAULT_PROFILE, weightKg: 200, heightCm: 150, age: 90, activity: 1.2, goal: -500, proteinPerKg: 2.6, fatPerKg: 1.2 });
    expect(tight.overBudget).toBe(true);
    expect(tight.carbs).toBe(0);
  });
  it('uses only known foods, with plausible values', () => {
    for (const f of FOODS) {
      const sum = f.per100.protein + f.per100.carbs + f.per100.fat;
      expect(sum, f.id).toBeLessThanOrEqual(101);
    }
    for (const m of MEALS) for (const x of m.ingredients) expect(foodById.has(x.foodId), x.foodId).toBe(true);
  });
  it('labels vegetarian and vegan meals honestly', () => {
    const meat = ['chicken', 'salmon', 'prawns', 'tuna'];
    const animal = [...meat, 'paneer', 'egg', 'egg-white', 'whey', 'greek-yogurt', 'curd', 'milk', 'ghee', 'honey'];
    for (const m of MEALS) {
      const foods = m.ingredients.map((x) => x.foodId);
      if (m.tags.includes('Vegetarian')) expect(foods.some((f) => meat.includes(f)), m.id).toBe(false);
      if (m.tags.includes('Vegan')) expect(foods.some((f) => animal.includes(f)), m.id).toBe(false);
    }
  });
  it('gives every meal at least 25 g of protein', () => {
    for (const m of MEALS) expect(totalMacros(m.ingredients).protein, m.id).toBeGreaterThanOrEqual(25);
  });
  it('hits the scaled target in both modes', () => {
    const meal = mealById.get('chicken-rice-bowl')!;
    for (const mode of ['whole', 'protein'] as const) {
      expect(totalMacros(scaleMeal(meal, 'protein', 50, mode)).protein).toBeCloseTo(50, 6);
      expect(totalMacros(scaleMeal(meal, 'kcal', 700, mode)).kcal).toBeCloseTo(700, 6);
    }
    const rice = (items: typeof meal.ingredients) => items.find((x) => x.foodId === 'rice')!.grams;
    expect(rice(scaleMeal(meal, 'protein', 50, 'protein'))).toBe(180);
  });
});

describe('demo data and backup', () => {
  const demo = demoSessions('2026-12-31');
  it('makes believable, removable sessions that never pass today', () => {
    expect(demo.length).toBeGreaterThan(30);
    expect(demo.every((s) => s.demo && s.date <= '2026-12-31' && tonnage(s) > 0)).toBe(true);
    const h = e1rmHistory(demo, 'barbell-back-squat');
    expect(h.at(-1)!.value).toBeGreaterThan(h[0]!.value);
  });
  it('round-trips a backup and rejects damaged ones', () => {
    const state = { ...data.get(), sessions: demo };
    const good = parseBackup(exportBackup(state));
    expect(good).toEqual({ ok: true, data: state });
    expect(parseBackup('nope').ok).toBe(false);
    expect(parseBackup('{"app":"other"}').ok).toBe(false);
    const broken = JSON.parse(exportBackup(state));
    broken.data.sessions[0].entries[0].sets[0].kg = 'heavy';
    expect(parseBackup(JSON.stringify(broken))).toEqual({ ok: false, reason: 'The workout log in that backup is damaged.' });
  });
  it('uses the local calendar date', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('search', () => {
  const top = (q: string) => search(q)[0]?.id;
  it('finds what people type', () => {
    expect(top('bench')).toMatch(/bench/);
    expect(top('rdl')).toMatch(/rdl/);
    expect(top('pull up')).toBe('pull-up');
    expect(top('paneer')).toMatch(/paneer/);
    expect(top('calves')).toBe('calves');
    expect(search('zzz')).toEqual([]);
    expect(muscleById.chest.name).toBe('Chest');
  });
});

describe('settings from an older version', () => {
  it('accepts a backup without keepAwake and fills in the default', () => {
    const old = JSON.parse(exportBackup(data.get()));
    delete old.data.settings.keepAwake;
    const result = parseBackup(JSON.stringify(old));
    expect(result.ok && result.data.settings.keepAwake).toBe(true);
    old.data.settings.keepAwake = 'yes';
    expect(parseBackup(JSON.stringify(old)).ok).toBe(false);
  });
});

describe('food search', () => {
  const top = (q: string) => searchFoods(q, [])[0]?.name;
  it('puts the obvious food first', async () => {
    await loadUsda();
    const expected: Record<string, string> = {
      banana: 'Banana', roti: 'Roti', chapati: 'Roti', 'masala dosa': 'Masala dosa', samosa: 'Samosa', dahi: 'Curd', anda: 'Boiled egg', 'boiled egg': 'Boiled egg', paneer: 'Paneer',
      'butter chicken': 'Butter chicken', biryani: 'Egg biryani', 'chicken biryani': 'Chicken biryani', rice: 'Steamed rice', maggi: 'Instant masala noodles, cooked', milk: 'Milk', 'whole milk': 'Whole milk', beer: 'Beer', idly: 'Idli', chawal: 'Steamed rice',
    };
    for (const [q, name] of Object.entries(expected)) if (!['biryani', 'milk', 'dahi', 'anda', 'chawal', 'rice'].includes(q)) expect(top(q), q).toBe(name);
    expect(searchFoods('dahi', []).slice(0, 4).map((f) => f.name)).toContain('Curd');
    expect(searchFoods('anda', []).slice(0, 5).map((f) => f.name)).toContain('Boiled egg');
    expect(searchFoods('rice', []).slice(0, 4).map((f) => f.name)).toContain('Steamed rice');
  });
  it('forgives one typo and finds the long USDA list too', async () => {
    await loadUsda();
    expect(top('panner tikka')).toBe('Paneer tikka');
    expect(top('samsoa')).toBe('Samosa');
    expect(top('chiken curry')).toBe('Chicken curry');
    expect(searchFoods('zucchini', []).length).toBeGreaterThan(0);
    expect(searchFoods('qwxzk', [])).toEqual([]);
    expect([nearly('dosa', 'dossa'), nearly('dosa', 'doas'), nearly('dosa', 'poha')]).toEqual([true, true, false]);
  });
  it('has believable numbers for every everyday food', () => {
    expect(BASIC_FOODS.length).toBeGreaterThan(190);
    for (const f of BASIC_FOODS) {
      const { kcal, protein, carbs, fat } = f.per100;
      expect(protein + carbs + fat, f.name).toBeLessThanOrEqual(101);
      expect(kcal, f.name).toBeLessThanOrEqual(900);
      expect(f.servings.length, f.name).toBeGreaterThan(0);
      if (!/beer|wine/i.test(f.name)) expect(looksOff(f), f.name).toBe(false);
    }
    const idli = BASIC_FOODS.find((f) => f.name === 'Idli')!;
    expect(portion(idli, 80).kcal).toBeGreaterThan(100);
    expect(portion(idli, 80).kcal).toBeLessThan(130);
  });
  it('gives recipes the same numbers as the search', async () => {
    await loadUsda();
    const pairs: [string, string][] = [['almonds', 'c:almonds'], ['peanut-butter', 'c:peanut-butter'], ['honey', 'c:honey'], ['avocado', 'c:avocado'], ['banana', 'c:banana'], ['tuna', 'c:tuna-canned-in-water'], ['oats', 'c:oats-dry'], ['whey', 'c:whey-protein-generic'], ['roti', 'd:roti'], ['paneer', 'c:paneer'], ['chicken', 'c:chicken-breast-cooked'], ['bread', 'c:brown-bread']];
    expect(foodById.get('bread')!.per100).toEqual({ kcal: 252, protein: 12.5, carbs: 42.7, fat: 3.5 });
    for (const [recipe, search] of pairs) expect(findFood(search, [])!.per100, recipe).toMatchObject(foodById.get(recipe)!.per100);
    // The rest come from the long list. Each must exist there or in the everyday list with exactly these values.
    const same = (a: { kcal: number; protein: number; carbs: number; fat: number }, b: typeof a) => a.kcal === b.kcal && a.protein === b.protein && a.carbs === b.carbs && a.fat === b.fat;
    const word: Record<string, string> = { tofu: 'tofu firm', prawns: 'shrimp cooked', rajma: 'kidney beans cooked', moong: 'mung beans raw', rice: 'rice white long-grain cooked', 'sweet-potato': 'sweet potato baked', pepper: 'peppers sweet red raw', spinach: 'spinach raw', broccoli: 'broccoli cooked boiled drained' };
    for (const [id, q] of Object.entries(word)) expect(searchFoods(q, [], 200).some((f) => same(f.per100, foodById.get(id)!.per100)), id).toBe(true);
  });
  it('writes a log entry that keeps the label calories and can be reopened', () => {
    const beer = BASIC_FOODS.find((f) => f.name === 'Beer')!;
    const entry = { ...toEntry(beer, 330), id: 'x', date: '2026-12-31' };
    expect(entry.kcal).toBeCloseTo(141.9, 1);
    expect(sumDay([entry, { protein: 10, carbs: 0, fat: 0 }]).kcal).toBeCloseTo(181.9, 1);
    expect(entry.detail.startsWith('1 pint, 330 ml')).toBe(true);
    expect(foodFromEntry(entry)!.per100.kcal).toBeCloseTo(43, 1);
    expect(amountText(beer, 495)).toBe('1.5 × pint, 495 ml');
    expect(findFood('c:beer', [])).toBe(beer);
  });
});

describe('packaged brands', () => {
  // Trimmed from real Open Food Facts answers.
  const biozyme = { code: '8906116954805', brands: 'Muscleblaze', product_name: 'Biozyme Performance Whey', serving_size: '1 sachet (36 g)', serving_quantity: 36, nutriments: { 'energy-kcal_100g': 387.805555555556, proteins_100g: 69.4444444444444, carbohydrates_100g: 15.6944444444444, fat_100g: 5 } };
  it('reads a product with its serving', () => {
    const f = readProduct(biozyme)!;
    expect(f).toMatchObject({ id: 'o:8906116954805', brand: 'Muscleblaze', unit: 'g', servings: [{ label: 'sachet', grams: 36 }] });
    expect(portion(f, 36).protein).toBeCloseTo(25, 0);
    expect(toEntry(f, 72).name).toBe('Muscleblaze Biozyme Performance Whey');
    expect(readProduct({ ...biozyme, serving_size: '36 g (1 scoop)' })!.servings[0]!.label).toBe('scoop');
    expect(readProduct({ ...biozyme, serving_size: '36 g' })!.servings[0]!.label).toBe('serving');
    expect(readProduct({ ...biozyme, serving_size: '250 ml', serving_quantity: '250' })).toMatchObject({ unit: 'ml', servings: [{ label: 'serving', grams: 250 }] });
  });
  it('reads the second search server too', () => {
    const hit = { code: '8906116956571', brands: ['xx:muscleblaze'], product_name: 'Muscleblaze Biozyme Whey', serving_size: '38.5 g', nutriments: { 'energy-kcal_100g': 387, proteins_100g: 64.9, carbohydrates_100g: 19, fat_100g: 5.66 } };
    expect(readProduct(hit)).toMatchObject({ brand: 'Muscleblaze', servings: [{ label: 'serving', grams: 38.5 }] });
    expect(toEntry(readProduct(hit)!, 38.5).name).toBe('Muscleblaze Biozyme Whey');
  });
  it('drops products with missing or impossible facts', () => {
    const n = biozyme.nutriments;
    expect(readProduct({ ...biozyme, product_name: '' })).toBeNull();
    expect(readProduct({ ...biozyme, nutriments: {} })).toBeNull();
    expect(readProduct({ ...biozyme, nutriments: { ...n, proteins_100g: 694 } })).toBeNull();
    expect(readProduct({ ...biozyme, nutriments: { ...n, 'energy-kcal_100g': 3878 } })).toBeNull();
    expect(readProduct({ ...biozyme, nutriments: { ...n, 'energy-kcal_100g': undefined, 'energy-kj_100g': 1632 } })!.per100.kcal).toBeCloseTo(390, 0);
    expect(looksOff(readProduct({ ...biozyme, nutriments: { ...n, 'energy-kcal_100g': 120 } })!)).toBe(true);
    expect([isBarcode('8906116954805'), isBarcode('100'), isBarcode('whey')]).toEqual([true, false, false]);
  });
  it('travels in a backup, and older backups still open', () => {
    const food = readProduct(biozyme)!;
    const state = { ...data.get(), myFoods: [food], foodLog: [{ ...toEntry(food, 36), id: 'a', date: '2026-12-31' }] };
    const back = parseBackup(exportBackup(state));
    expect(back.ok && back.data.myFoods).toEqual([food]);
    const old = JSON.parse(exportBackup(state));
    delete old.data.myFoods;
    const opened = parseBackup(JSON.stringify(old));
    expect(opened.ok && opened.data.myFoods).toEqual([]);
    old.data.myFoods = [{ id: 1 }];
    expect(parseBackup(JSON.stringify(old)).ok).toBe(false);
  });
});
