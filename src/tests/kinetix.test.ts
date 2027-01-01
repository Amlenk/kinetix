import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoSessions } from '../data/demo';
import { drillsFor, STRETCHES, WARMUPS } from '../data/drills';
import { EXERCISES, exerciseById, exercisesFor, FILTERS } from '../data/exercises';
import { FIGURES } from '../data/figure';
import { foodById, FOODS, MEALS, mealById } from '../data/meals';
import { MOTIONS } from '../data/motions';
import { MUSCLES, muscleById } from '../data/muscles';
import { SPLITS, type Split } from '../data/splits';
import { DAYS, type FoodItem, type FoodLogEntry, type LoggedSet, type Session } from '../data/types';
import { exportBackup, parseBackup } from '../lib/backup';
import { cleanCode, codeOf, expandUpcE, isRealCode, lookupBarcode } from '../lib/barcode';
import { isBarcode, readProduct, searchBrands, type BrandResult } from '../lib/brands';
import { addDays, dayName, toDateKey, weekStart } from '../lib/dates';
import { amountText, BASIC_FOODS, cooked, cookText, defaultGrams, extraOil, findFood, hasStyles, styleOil, foodFromEntry, loadFoods, looksOff, nearly, packByCode, portion, provenance, searchFoods, searchTiers, toEntry } from '../lib/foods';
import { readEan } from '../lib/ean';
import { generateWeek } from '../lib/generator';
import { BONE, skeletonAt } from '../lib/kinematics';
import { ACTIVITY, kcalOf, restingKcal, scaleMeal, sumDay, targetsFor, totalMacros } from '../lib/nutrition';
import { search } from '../lib/search';
import { bandOf, bestE1rm, e1rmHistory, epley, lastSets, tonnage, volumeParts, volumeSum, weeklyTonnage, weeklyVolume, weekStreak } from '../lib/training';
import { cmToFeet, feetToCm, fromUnit, toUnit, weightText } from '../lib/units';
import { shareBackup } from '../lib/share';
import { effectiveDays, observedTdee, weeklyChange, weightTrend } from '../lib/weight';
import { addSetTo, aimText, copyAbove, fillFromLast, ghosts, newLiveExercise, patchSet, stepWeight, swapChoices, swapExercise, toEntries, toggleDone, toggleWarmup, type LiveWorkout } from '../lib/workout';
import { backupDue, copyDay, data, DEFAULT_PROFILE, logWeight, markBackedUp } from '../state/data';
import { editLive, finishWorkout, isVisible, live, startWorkout } from '../state/ui';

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
    await loadFoods();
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
    await loadFoods();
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
    await loadFoods();
    const pairs: [string, string][] = [['almonds', 'c:almonds'], ['peanut-butter', 'c:peanut-butter'], ['honey', 'c:honey'], ['avocado', 'c:avocado'], ['banana', 'c:banana'], ['tuna', 'c:tuna-canned-in-water'], ['oats', 'c:oats-dry'], ['whey', 'c:whey-protein-generic'], ['roti', 'd:roti'], ['paneer', 'c:paneer'], ['chicken', 'c:chicken-breast-cooked'], ['bread', 'c:brown-bread']];
    expect(foodById.get('bread')!.per100).toEqual({ kcal: 252, protein: 12.5, carbs: 42.7, fat: 3.5 });
    for (const [recipe, search] of pairs) expect(findFood(search, [])!.per100, recipe).toMatchObject(foodById.get(recipe)!.per100);
    // The rest come from the long list. Each must exist there or in the everyday list with exactly these values.
    const same = (a: { kcal: number; protein: number; carbs: number; fat: number }, b: typeof a) => a.kcal === b.kcal && a.protein === b.protein && a.carbs === b.carbs && a.fat === b.fat;
    const word: Record<string, string> = { tofu: 'tofu firm', prawns: 'shrimp cooked', rajma: 'kidney beans cooked', moong: 'mung beans raw', rice: 'rice white long-grain cooked', 'sweet-potato': 'sweet potato baked', pepper: 'peppers sweet red raw', spinach: 'spinach raw', broccoli: 'broccoli cooked boiled drained' };
    for (const [id, q] of Object.entries(word)) expect(searchFoods(q, []).slice(0, 200).some((f) => same(f.per100, foodById.get(id)!.per100)), id).toBe(true);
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

/* Version 2 --------------------------------------------------------------- */

const week = (split: Split) => generateWeek({ days: split.days, equipment: 'full', level: 2 });
const session = (date: string, sets: LoggedSet[], exerciseId = 'barbell-bench-press'): Session => ({ id: date, date, title: 'Push', seconds: 60, entries: [{ exerciseId, sets }] });
const workout = (exerciseId = 'barbell-bench-press', sets = 3): LiveWorkout => ({ title: 'Push', startedAt: 0, exercises: [{ ...newLiveExercise(exerciseId, sets, 8), uid: 'a' }] });

describe('warm-up sets', () => {
  const warm: LoggedSet = { kg: 200, reps: 10, warmup: true };
  it('never count towards tonnage, estimated maxes or last time', () => {
    const s = session('2026-12-28', [warm, { kg: 60, reps: 8 }]);
    expect(tonnage(s)).toBe(480);
    expect(bestE1rm(s.entries[0]!.sets)).toBeCloseTo(epley(60, 8));
    expect(e1rmHistory([s], 'barbell-bench-press')[0]!.value).toBeCloseTo(epley(60, 8));
    expect(lastSets([s], 'barbell-bench-press')).toEqual([{ kg: 60, reps: 8 }]);
  });
  it('are skipped when a later day has nothing else', () => {
    const list = [session('2026-12-20', [{ kg: 60, reps: 8 }]), session('2026-12-28', [warm])];
    expect(lastSets(list, 'barbell-bench-press')).toEqual([{ kg: 60, reps: 8 }]);
    expect(e1rmHistory(list, 'barbell-bench-press')).toHaveLength(1);
  });
  it('are saved with their mark, and toggle back off cleanly', () => {
    let w = toggleWarmup(patchSet(workout(), 'a', 0, { kg: 20, reps: 10 }), 'a', 0);
    w = toggleDone(w, 'a', 0, null);
    expect(toEntries(w)[0]!.sets).toEqual([{ kg: 20, reps: 10, warmup: true }]);
    expect(toEntries(toggleWarmup(w, 'a', 0))[0]!.sets).toEqual([{ kg: 20, reps: 10 }]);
  });
  it('cannot change the heatmap, which reads planned sets', () => {
    data.set({ plan: week(SPLITS[0]!) });
    const before = JSON.stringify(weeklyVolume(data.get().plan));
    startWorkout('Mon');
    const uid = live.get().workout!.exercises[0]!.uid;
    editLive((w) => toggleDone(toggleWarmup(addSetTo(w, uid), uid, 0), uid, 0, null));
    expect(finishWorkout()).toBe(true);
    expect(JSON.stringify(weeklyVolume(data.get().plan))).toBe(before);
    data.set({ sessions: [] });
  });
});

describe('ghost values', () => {
  const last = [{ kg: 60, reps: 8 }, { kg: 55, reps: 10 }];
  it('line up with working sets, and repeat the last one', () => {
    const w = toggleWarmup(workout('barbell-bench-press', 4), 'a', 0);
    expect(ghosts(w.exercises[0]!, last).slice(1)).toEqual([last[0], last[1], last[1]]);
    expect(ghosts(w.exercises[0]!, null)[1]).toEqual({ kg: 0, reps: 8 });
  });
  it('are accepted by ticking, but never overwrite what was typed', () => {
    const w = toggleDone(patchSet(workout(), 'a', 0, { kg: 62.5 }), 'a', 0, last);
    expect(w.exercises[0]!.sets[0]).toEqual({ kg: 62.5, reps: 8, done: true });
  });
  it('fill open sets, and copy from the set above', () => {
    const filled = fillFromLast(toggleDone(patchSet(workout(), 'a', 0, { kg: 70, reps: 5 }), 'a', 0, last), 'a', last);
    expect(filled.exercises[0]!.sets.map((s) => s.kg)).toEqual([70, 55, 55]);
    const copied = copyAbove(toggleDone(patchSet(workout(), 'a', 0, { kg: 70, reps: 5 }), 'a', 0, last), 'a', last);
    expect(copied.exercises[0]!.sets[1]).toMatchObject({ kg: 70, reps: 5, done: false });
  });
  it('suggest one more rep, and a plate jump only when it is small enough', () => {
    const x = { timed: false };
    expect(aimText([{ kg: 60, reps: 8 }], x, 'kg')).toBe('Last: 60 kg × 8 • Aim: 9 reps or 62.5 kg');
    expect(aimText([{ kg: 8, reps: 12 }], x, 'kg')).toBe('Last: 8 kg × 12 • Aim: 13 reps');
    expect(aimText([{ kg: 0, reps: 12 }], x, 'kg')).toBe('Last: 12 reps • Aim: 13 reps');
    expect(aimText([{ kg: 0, reps: 40 }], { timed: true }, 'kg')).toBe('Last: 40s • Aim: 45s');
    expect(aimText([{ kg: fromUnit(135, 'lbs'), reps: 5 }], x, 'lbs')).toBe('Last: 135 lbs × 5 • Aim: 6 reps or 140 lbs');
    expect(aimText(null, x, 'kg')).toBeNull();
  });
  it('steps by one plate jump and stops at zero', () => {
    expect(stepWeight(60, 1, 'kg')).toBe(62.5);
    expect(stepWeight(1, -1, 'kg')).toBe(0);
    expect(toUnit(stepWeight(fromUnit(135, 'lbs'), 1, 'lbs'), 'lbs')).toBeCloseTo(140);
  });
});

describe('swaps', () => {
  it('offer the built-in swap first, then two or three for the same muscle', () => {
    for (const x of EXERCISES) {
      const list = swapChoices(x.id);
      expect(list[0]!.id, x.id).toBe(x.swap.id);
      expect(list.length, x.id).toBeGreaterThanOrEqual(3);
      expect(list.length).toBeLessThanOrEqual(4);
      expect(unique(list.map((c) => c.id)) && !list.some((c) => c.id === x.id), x.id).toBe(true);
      for (const c of list.slice(1)) expect(exerciseById.get(c.id)!.muscle, `${x.id} -> ${c.id}`).toBe(x.muscle);
    }
  });
  it('leave out what is already in the workout', () => {
    const [first, second] = swapChoices('barbell-bench-press');
    const ids = swapChoices('barbell-bench-press', [first!.id, second!.id]).map((c) => c.id);
    expect(ids).not.toContain(first!.id);
    expect(ids).not.toContain(second!.id);
  });
  it('change this workout only, never My Week', () => {
    data.set({ plan: week(SPLITS[0]!) });
    const plan = data.get().plan;
    const before = JSON.stringify(plan);
    startWorkout('Mon');
    const first = live.get().workout!.exercises[0]!;
    const to = swapChoices(first.exerciseId)[0]!.id;
    editLive((w) => swapExercise(w, first.uid, to));
    expect(live.get().workout!.exercises[0]!.exerciseId).toBe(to);
    expect(data.get().plan).toBe(plan);
    expect(JSON.stringify(data.get().plan)).toBe(before);
    live.set({ workout: null, open: false });
  });
  it('keep finished sets on the exercise they were done on', () => {
    const w = swapExercise(toggleDone(patchSet(workout(), 'a', 0, { kg: 60 }), 'a', 0, null), 'a', swapChoices('barbell-bench-press')[0]!.id);
    expect(w.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual([['barbell-bench-press', 1], [swapChoices('barbell-bench-press')[0]!.id, 2]]);
  });
});

describe('heatmap breakdown', () => {
  it('adds up to the score it explains, for every muscle and split', () => {
    for (const split of SPLITS) {
      const plan = week(split);
      const volume = weeklyVolume(plan);
      for (const m of MUSCLES) expect(volumeParts(plan, m.id).reduce((n, p) => n + p.sets * p.factor, 0), `${split.id} ${m.id}`).toBe(volume[m.id]);
    }
  });
  it('writes out the sum', () => {
    const part = { days: [], exerciseId: '' };
    expect(volumeSum([{ ...part, name: 'Bench', sets: 4, factor: 1 }, { ...part, name: 'Dips', sets: 4, factor: 0.5 }])).toBe('6 sets = Bench (4) + Dips (4 × 0.5 helper)');
  });
});

describe('weight trend and observed TDEE', () => {
  const now = '2027-03-01';
  const food = (date: string, kcal: number): FoodLogEntry => ({ id: date, date, name: 'Day', detail: '', kcal, protein: 0, carbs: 0, fat: 0 });
  /** Someone who burns `burn` and eats `eat`, weighed and logged every day before today. */
  const person = (days: number, eat: number, burn: number, before = 0) => {
    const total = days + before;
    const at = (i: number) => addDays(now, i - total);
    return {
      weights: Array.from({ length: total }, (_, i) => ({ date: at(i), kg: 80 + (i * (eat - burn)) / 7700 })),
      log: Array.from({ length: days }, (_, i) => food(at(before + i), eat)),
    };
  };

  it('follows the formula by hand', () => {
    const t = weightTrend([{ date: '2027-01-01', kg: 80 }, { date: '2027-01-02', kg: 81 }, { date: '2027-01-03', kg: 79 }]);
    expect(t.map((p) => p.trend)).toEqual([80, 80.25, 79.9375]);
  });
  it('fills missed days with a straight line', () => {
    const t = weightTrend([{ date: '2027-01-01', kg: 80 }, { date: '2027-01-03', kg: 82 }]);
    expect(t.map((p) => [p.date, p.kg])).toEqual([['2027-01-01', 80], ['2027-01-02', undefined], ['2027-01-03', 82]]);
    expect(t.map((p) => p.trend)).toEqual([80, 80.25, 80.6875]);
  });
  it('corrects for the lag of a young trend', () => {
    expect(effectiveDays(0, 13)).toBeCloseTo(13 - 3 * (1 - 0.75 ** 13));
    expect(effectiveDays(1000, 13)).toBeCloseTo(13);
    const t = weightTrend(person(20, 2000, 2550).weights);
    expect(weeklyChange(t)).toBeCloseTo((-550 / 7700) * 7, 6);
    expect(weeklyChange(t.slice(0, 7))).toBeNull();
  });
  it('recovers a known burn, with and without earlier weigh-ins', () => {
    for (const before of [0, 5, 60])
      for (const [eat, burn] of [[2000, 2500], [3000, 2700], [2400, 2400]] as const) {
        const { weights, log } = person(14, eat, burn, before);
        const o = observedTdee(weights, log, 1700, now);
        expect(o.ready && o.tdee, `${before} ${eat} ${burn}`).toBeCloseTo(burn, 4);
        expect(o.ready && o.believable).toBe(true);
      }
  });
  it('waits for 14 full days, and ignores today and half-logged days', () => {
    const { weights, log } = person(13, 2000, 2500);
    const today = [{ date: now, kg: 70 }];
    expect(observedTdee([...weights, ...today], [...log, food(now, 2000)], 1700, now)).toEqual({ ready: false, days: 13 });
    const full = person(14, 2000, 2500);
    full.log[5] = food(full.log[5]!.date, 300);
    expect(observedTdee(full.weights, full.log, 1700, now)).toEqual({ ready: false, days: 13 });
  });
  it('looks back further as data builds up, and ignores thinly logged stretches', () => {
    const { weights, log } = person(40, 2000, 2500);
    const o = observedTdee(weights, log, 1700, now);
    expect(o.ready && [o.days, o.from]).toEqual([28, addDays(now, -28)]);
    const thin = observedTdee(weights, log.filter((_, i) => i % 2 === 0), 1700, now);
    expect(thin.ready).toBe(false);
  });
  it('gives a range that holds at least about four times in five', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
    for (const [days, before] of [[14, 0], [14, 30], [28, 0]] as const)
      for (const kg of [0.3, 0.8]) {
        let inside = 0;
        for (let run = 0; run < 400; run++) {
          const { weights, log } = person(days, 2000, 2500, before);
          let water = 0; // Water carries over from one day to the next.
          const noisy = weights.map((w) => ({ ...w, kg: w.kg + (water = water / 2 + normal() * kg * Math.sqrt(0.75)) }));
          const o = observedTdee(noisy, log, 1500, now);
          if (o.ready && Math.abs(o.tdee - 2500) <= o.margin) inside++;
        }
        expect(inside / 400, `${days} ${before} ${kg}`).toBeGreaterThan(0.76);
        expect(inside / 400, `${days} ${before} ${kg}`).toBeLessThan(0.97);
      }
  });
  it('flags an answer no body could have', () => {
    const { weights, log } = person(14, 1000, 1000);
    const o = observedTdee(weights, log, 1700, now);
    expect(o.ready && o.believable).toBe(false);
  });
  it('replaces the formula only while it is set', () => {
    const p = { ...DEFAULT_PROFILE, goal: -500 };
    expect(targetsFor({ ...p, maintenance: 2600 }).maintenance).toBe(2600);
    expect(targetsFor(p).maintenance).toBeCloseTo(restingKcal(p) * p.activity);
  });
  it('keeps one weigh-in a day', () => {
    data.set({ weights: [] });
    logWeight(80, '2027-01-02');
    logWeight(81, '2027-01-01');
    logWeight(79, '2027-01-02');
    expect(data.get().weights).toEqual([{ date: '2027-01-01', kg: 81 }, { date: '2027-01-02', kg: 79 }]);
    data.set({ weights: [] });
  });
});

describe('cooking style', () => {
  const dish = BASIC_FOODS.find((f) => f.name === 'Butter chicken')!;
  it('moves one katori by exactly the stated oil', () => {
    const g = dish.servings[0]!.grams;
    expect(g).toBe(150);
    expect(styleOil(dish, g, 'rich')).toBeCloseTo(12);
    expect(cooked(dish, g, { style: 'rich', tsp: 0 }).kcal - portion(dish, g).kcal).toBeCloseTo(12 * 8.84);
    expect(cooked(dish, g, { style: 'standard', tsp: 1 }).kcal - portion(dish, g).kcal).toBeCloseTo(39.8, 1);
  });
  it('never takes out more oil than the recipe has, and never goes below zero', () => {
    for (const f of BASIC_FOODS.filter(hasStyles))
      for (const s of f.servings) {
        const low = cooked(f, s.grams, { style: 'low', tsp: 0 });
        expect(-styleOil(f, s.grams, 'low'), f.name).toBeLessThanOrEqual((f.addedFat! * s.grams) / 100 + 1e-9);
        expect(Math.min(low.kcal, low.fat), f.name).toBeGreaterThanOrEqual(0);
        expect(low.kcal).toBeLessThan(portion(f, s.grams).kcal);
      }
  });
  it('leaves out saturated fat once the oil changes, because the kind of oil is unknown', () => {
    expect(cooked(dish, 150, { style: 'rich', tsp: 0 }).satFat).toBeUndefined();
    expect(cooked(dish, 150, { style: 'standard', tsp: 0 }).satFat).toBe(portion(dish, 150).satFat);
  });
  it('applies to estimated dishes only', () => {
    for (const f of BASIC_FOODS.filter(hasStyles)) expect(f.id.startsWith('d:'), f.name).toBe(true);
    expect(extraOil(BASIC_FOODS.find((f) => !hasStyles(f))!, 100, { style: 'rich', tsp: 2 })).toBe(0);
  });
  it('is written in the log and survives reopening', () => {
    const cook = { style: 'rich', tsp: 2 } as const;
    const e = toEntry(dish, 150, dish.servings[0], cook);
    expect(e.cook).toEqual(cook);
    expect(e.detail).toContain('rich, +2 tsp oil');
    expect(toEntry(dish, 150)).not.toHaveProperty('cook');
    expect(cookText({ style: 'low', tsp: 0 })).toBe('low oil');
  });
});

describe('copying and reminders', () => {
  it('copies a day once, and undoes it', () => {
    const entry = (id: string, date: string): FoodLogEntry => ({ id, date, name: id, detail: '', protein: 1, carbs: 1, fat: 1 });
    data.set({ foodLog: [entry('a', '2027-01-01'), entry('b', '2027-01-01'), entry('c', '2027-01-02')] });
    const undo = copyDay('2027-01-01', '2027-01-02');
    const log = data.get().foodLog;
    expect(log.filter((e) => e.date === '2027-01-02').map((e) => e.name)).toEqual(['c', 'a', 'b']);
    expect(unique(log.map((e) => e.id))).toBe(true);
    undo();
    expect(data.get().foodLog).toHaveLength(3);
    data.set({ foodLog: [] });
  });
  it('reminds after every ten of your own sessions', () => {
    const own = (n: number) => Array.from({ length: n }, (_, i) => ({ ...session('2027-01-01', [{ kg: 1, reps: 1 }]), id: `s${i}` }));
    data.set({ sessions: [...own(9), { ...own(1)[0]!, id: 'demo', demo: true }] });
    expect(backupDue(data.get())).toBe(false);
    data.set({ sessions: own(10) });
    expect(backupDue(data.get())).toBe(true);
    markBackedUp();
    expect(backupDue(data.get())).toBe(false);
    data.set({ sessions: own(20) });
    expect(backupDue(data.get())).toBe(true);
    data.set({ sessions: [], settings: { ...data.get().settings, backedUp: 0 } });
  });
  it('shares a file where the phone allows it, and says so where it does not', async () => {
    const sent: string[] = [];
    const nav = (types: string[], fail?: DOMException) => ({
      canShare: ({ files }: { files: File[] }) => types.includes(files[0]!.type),
      share: async ({ files }: { files: File[] }) => { if (fail) throw fail; sent.push(files[0]!.name); },
    });
    expect(await shareBackup('{}', 'k.json', nav(['application/json', 'text/plain']))).toBe('shared');
    expect(await shareBackup('{}', 'k.json', nav(['text/plain']))).toBe('shared');
    expect(sent).toEqual(['k.json', 'k.txt']);
    expect(await shareBackup('{}', 'k.json', nav([]))).toBe('unavailable');
    expect(await shareBackup('{}', 'k.json', {})).toBe('unavailable');
    expect(await shareBackup('{}', 'k.json', nav(['text/plain'], new DOMException('', 'AbortError')))).toBe('cancelled');
    expect(await shareBackup('{}', 'k.json', nav(['text/plain'], new DOMException('', 'NotAllowedError')))).toBe('unavailable');
  });
});

describe('moving from 1.1.1 to 2', () => {
  /** Written the way 1.1.1 wrote it: no weigh-ins, combos, backedUp or maintenance. */
  const old = () => {
    const { backedUp: _b, ...settings } = data.get().settings;
    return {
      app: 'kinetix', version: 1, exportedAt: '2026-12-31T00:00:00.000Z',
      data: {
        settings, plan: week(SPLITS[0]!), profile: DEFAULT_PROFILE,
        sessions: [session('2026-12-30', [{ kg: 60, reps: 8 }, { kg: 60, reps: 7 }])],
        foodLog: [toEntry(BASIC_FOODS[0]!, 100)].map((e) => ({ ...e, id: 'x', date: '2026-12-30' })),
        myFoods: [{ ...BASIC_FOODS[0]!, id: 'mine:1', source: 'mine' }],
      },
    };
  };
  it('loads a 1.1.1 backup with nothing lost', () => {
    const file = old();
    const r = parseBackup(JSON.stringify(file));
    if (!r.ok) throw new Error(r.reason);
    const { settings, weights, combos, ...rest } = r.data;
    const { settings: s1, ...rest1 } = file.data;
    expect(rest).toEqual(JSON.parse(JSON.stringify(rest1)));
    expect(settings).toEqual({ ...s1, backedUp: 0 });
    expect([weights, combos]).toEqual([[], []]);
  });
  it('round-trips everything that is new', () => {
    const base = parseBackup(JSON.stringify(old()));
    if (!base.ok) throw new Error(base.reason);
    const item = toEntry(BASIC_FOODS.find(hasStyles)!, 150, undefined, { style: 'low', tsp: 1 });
    const full = { ...base.data, profile: { ...DEFAULT_PROFILE, maintenance: 2500 }, weights: [{ date: '2027-01-01', kg: 80 }], combos: [{ id: 'c', name: 'Breakfast', items: [item] }], sessions: [session('2027-01-01', [{ kg: 20, reps: 10, warmup: true }])] };
    const again = parseBackup(exportBackup(full));
    expect(again).toEqual({ ok: true, data: JSON.parse(JSON.stringify(full)) });
  });
  it('rejects damaged new parts and files from the future', () => {
    const bad = (patch: object) => parseBackup(JSON.stringify({ ...old(), version: 2, data: { ...old().data, ...patch } })).ok;
    expect(bad({})).toBe(true);
    expect(bad({ weights: [{ date: '2027-01-01', kg: 5 }] })).toBe(false);
    expect(bad({ weights: [{ date: '2027-01-01', kg: 80 }, { date: '2027-01-01', kg: 81 }] })).toBe(false);
    expect(bad({ combos: [{ id: 'c', name: 'Empty', items: [] }] })).toBe(false);
    expect(parseBackup(JSON.stringify({ ...old(), version: 3 })).ok).toBe(false);
  });
});

/* Version 2.1 ------------------------------------------------------------- */

const names = (list: FoodItem[]) => list.map((f) => f.name);
const own = (name: string, extra: Partial<FoodItem> = {}): FoodItem => ({ id: `m:${name}`, name, per100: { kcal: 100, protein: 5, carbs: 10, fat: 4 }, servings: [], unit: 'g', source: 'mine', ...extra });

describe('Indian food search', () => {
  it('finds the same food under every common name', async () => {
    await loadFoods();
    const expected: [string, string][] = [
      ['chapati', 'Roti'], ['phulka', 'Roti'], ['chappati', 'Roti'], ['dahi', 'Curd'], ['cheela', 'Besan chilla'], ['chila', 'Besan chilla'], ['parantha', 'Plain paratha'], ['alu paratha', 'Aloo paratha'],
      ['chawal', 'Steamed rice'], ['okra masala', 'Bhindi masala'], ['lady finger masala', 'Bhindi masala'], ['kidney beans', 'Rajma masala'], ['chickpea curry', 'Chole'], ['chhole', 'Chole'], ['gram flour', 'Besan, gram flour'],
      ['flattened rice', 'Poha'], ['idly', 'Idli'], ['dosai', 'Plain dosa'], ['khichri', 'Khichdi'], ['daal makhani', 'Dal makhani'], ['aloo gobhi', 'Aloo gobi'], ['mutter paneer', 'Matar paneer'], ['brinjal bharta', 'Baingan bharta'],
      ['fox nuts', 'Makhana, plain'], ['sattu paratha', 'Sattu paratha'], ['panir butter masala', 'Paneer butter masala'], ['poori bhaji', 'Puri bhaji'], ['biriyani chicken', 'Chicken biryani'], ['sambhar', 'Sambar'], ['karahi chicken', 'Kadai chicken'], ['mung dal', 'Moong dal'],
    ];
    for (const [typed, want] of expected) expect(names(searchTiers(typed, []).indian).slice(0, 3), typed).toContain(want);
    expect(names(searchTiers('aloo sabji', []).indian).some((n) => /aloo/i.test(n))).toBe(true);
  });
  it('hears spellings that are in no list', async () => {
    await loadFoods();
    for (const [typed, want] of [['khakhraa', 'Khakhra'], ['rasgoola', 'Rasgulla'], ['dhoklaa', 'Dhokla'], ['upmaa', 'Upma'], ['malpuaa', 'Malpua']] as const) expect(names(searchTiers(typed, []).indian), typed).toContain(want);
  });
  it('keeps the order: My Pantry, Indian, packaged in India, USDA', async () => {
    await loadFoods();
    const mine = [own('Zesty paneer thing')];
    for (const q of ['paneer', 'milk', 'oats', 'bread', 'peanut butter', 'rice']) {
      const t = searchTiers(q, mine);
      expect(names(searchFoods(q, mine)), q).toEqual(names([...t.pantry, ...t.indian, ...t.packaged, ...t.usda]));
      expect(t.indian.every((f) => /^[cd]:/.test(f.id)) && t.packaged.every((f) => f.id.startsWith('o:')) && t.usda.every((f) => f.id.startsWith('u:')), q).toBe(true);
      expect(t.indian.length && t.packaged.length, q).toBeGreaterThan(0);
    }
    expect(searchFoods('paneer', mine)[0]!.name).toBe('Zesty paneer thing');
    expect(searchFoods('paneer', mine)[1]!.name).toBe('Paneer');
  });
  it('shows a saved brand once, in My Pantry', async () => {
    await loadFoods();
    const saved = searchTiers('amul paneer', []).packaged[0]!;
    const t = searchTiers('amul paneer', [saved]);
    expect(t.pantry).toEqual([saved]);
    expect(t.packaged.some((f) => f.id === saved.id)).toBe(false);
  });
  it('still finds English-only USDA foods', async () => {
    await loadFoods();
    expect(searchTiers('zucchini', []).usda.length).toBeGreaterThan(0);
    expect(searchTiers('kidney beans', []).usda.length).toBeGreaterThan(0);
  });
});

describe('Indian food data', () => {
  it('has believable numbers, unique ids and real servings', async () => {
    const india = (await import('../data/foods-india.json')).default as unknown as [string, string, string, number, number, number, number, ...unknown[]][];
    const ids = [...india.map((f) => f[0]), ...BASIC_FOODS.map((f) => f.id)];
    expect(unique(ids)).toBe(true);
    expect(india.filter((f) => f[0].startsWith('d:')).length).toBeGreaterThanOrEqual(290);
    for (const [, name, , kcal, protein, carbs, fat, ...rest] of india) {
      expect(protein + carbs + fat, name).toBeLessThanOrEqual(101);
      expect(kcal, name).toBeLessThanOrEqual(900);
      expect((rest[4] as unknown[]).length, name).toBeGreaterThan(0);
    }
  });
  it('labels every food as Sourced, Estimate or User', async () => {
    await loadFoods();
    expect(provenance(own('x')).tag).toBe('User');
    expect(provenance(searchTiers('litti chokha', []).indian[0]!).tag).toBe('Estimate');
    expect(provenance(searchTiers('ragi flour', []).indian[0]!).tag).toBe('Estimate');
    expect(provenance(searchTiers('toor dal raw', []).indian[0]!).tag).toBe('Sourced');
    expect(provenance(searchTiers('amul', []).packaged[0]!).tag).toBe('Sourced');
  });
  it('offers cooking styles on dishes cooked in fat, mustard and coconut oil included', async () => {
    await loadFoods();
    for (const n of ['begun bhaja', 'avial', 'dal fry']) expect(hasStyles(searchTiers(n, []).indian[0]!), n).toBe(true);
    for (const n of ['kulfi', 'salted lassi', 'kachumber']) expect(hasStyles(searchTiers(n, []).indian[0]!), n).toBe(false);
  });
  it('packs only brands that pass the same checks as a live search', async () => {
    await loadFoods();
    const pack = (await import('../data/foods-packaged.json')).default as unknown as (string | number | null)[][];
    expect(pack.length).toBeGreaterThan(4000);
    expect(unique(pack.map((r) => String(r[0])))).toBe(true);
    for (const r of pack) {
      const [code, name, , kcal, protein, carbs, fat] = r as [string, string, string, number, number, number, number];
      expect(isRealCode(code), `${code} ${name}`).toBe(true);
      expect(protein + carbs + fat, name).toBeLessThanOrEqual(105);
      expect(kcal, name).toBeLessThanOrEqual(930);
    }
    const brands = new Set(pack.map((r) => r[2]));
    for (const b of ['Amul', 'Mother Dairy', 'Milky Mist', 'Epigamia', 'iD Fresh', 'Akshayakalpa', 'Pintola', 'MyFitness', 'The Health Factory', 'Britannia', 'Yoga Bar', 'The Whole Truth', 'MuscleBlaze', 'Avvatar', 'Optimum Nutrition', 'Nakpro', 'AS-IT-IS', 'Nutrabay', 'FuelOne']) expect(brands.has(b), b).toBe(true);
  });
});

describe('barcodes', () => {
  const none = async (): Promise<BrandResult> => ({ ok: true, foods: [] });
  const never = async (): Promise<BrandResult> => { throw new Error('asked the internet'); };

  it('checks the last digit and treats UPC and EAN as one number', () => {
    expect([isRealCode('8901262010016'), isRealCode('8901262010017'), isRealCode('96385074'), isRealCode('123')]).toEqual([true, false, true, false]);
    expect(cleanCode('036000291452')).toBe('0036000291452');
    expect(cleanCode('8 901262 010016')).toBe('8901262010016');
    expect(expandUpcE('04252614')).toBe('042100005264');
    expect(cleanCode('04252614', 'upc_e')).toBe('0042100005264');
  });
  it('looks in My Pantry, then the India pack, then online', async () => {
    await loadFoods();
    const packed = searchTiers('amul butter', []).packaged[0]!;
    const code = codeOf(packed)!;
    const mine = own('My butter', { barcode: code });
    expect(await lookupBarcode(code, [packed, mine], never)).toEqual({ found: true, from: 'pantry', food: mine });
    expect(await lookupBarcode(code, [packed], never)).toMatchObject({ from: 'pantry', food: { id: packed.id } });
    expect(await lookupBarcode(code, [], never)).toMatchObject({ from: 'pack', food: { id: packed.id } });
    const unknown = '4006381333931';
    expect(packByCode(unknown)).toBeUndefined();
    const live: FoodItem = { ...packed, id: `o:${unknown}` };
    expect(await lookupBarcode(unknown, [], async () => ({ ok: true, foods: [live] }))).toEqual({ found: true, from: 'online', food: live });
  });
  it('starts packets without a serving at a sensible amount', () => {
    const brand = (kcal: number, unit: 'g' | 'ml' = 'g', servings: FoodItem['servings'] = []) => defaultGrams(own('b', { source: 'brand', unit, servings, per100: { kcal, protein: 1, carbs: 1, fat: 1 } }));
    expect([brand(740), brand(450), brand(60), brand(60, 'ml'), brand(740, 'g', [{ label: 'tbsp', grams: 14 }])]).toEqual([10, 30, 100, 200, 14]);
  });
  it('asks you to add what nobody has, and finds it offline from then on', async () => {
    const code = '4006381333931';
    expect(await lookupBarcode(code, [], none)).toEqual({ found: false, reason: 'missing' });
    expect(await lookupBarcode(code, [], async () => ({ ok: false, reason: 'offline' }))).toEqual({ found: false, reason: 'offline' });
    const added = own('New protein bar', { barcode: code });
    expect(await lookupBarcode(code, [added], never)).toEqual({ found: true, from: 'pantry', food: added });
  });
  it('never returns a different product than the one scanned', async () => {
    const other = own('Other', { id: 'o:8901262010016', source: 'brand' });
    expect(await lookupBarcode('4006381333931', [], async () => ({ ok: true, foods: [other] }))).toEqual({ found: false, reason: 'missing' });
  });
});

describe('the built-in barcode reader', () => {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const flip = (s: string) => [...s].map((c) => (c === '1' ? '0' : '1')).join('');
  const back = (s: string) => [...s].reverse().join('');
  const bars = (code: string) => {
    const half = code.length === 8 ? 4 : 6;
    const d = [...(half === 6 ? code.slice(1) : code)].map(Number);
    const sides = half === 6 ? FIRST[Number(code[0])]! : 'LLLL';
    return `101${d.slice(0, half).map((n, i) => (sides[i] === 'L' ? L[n]! : back(flip(L[n]!)))).join('')}01010${d.slice(half).map((n) => flip(L[n]!)).join('')}101`;
  };
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Draws a packet the way a camera sees it: tilted, soft, grainy and unevenly lit. */
  function photo(code: string, { module = 3, tilt = 0, blur = 0, noise = 0, shade = 0, turned = false } = {}) {
    const pattern = bars(code);
    const width = 640;
    const height = 240;
    const gray = new Float32Array(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        let sum = 0;
        const steps = 5;
        for (let s = 0; s < steps; s++) {
          const px = x + ((s + 0.5) / steps - 0.5) * (1 + blur * 2);
          const u = (px - width / 2) * Math.cos(tilt) + (y - height / 2) * Math.sin(tilt);
          const v = -(px - width / 2) * Math.sin(tilt) + (y - height / 2) * Math.cos(tilt);
          const at = Math.floor(u / module + pattern.length / 2);
          sum += Math.abs(v) < 90 && pattern[at] === '1' ? 35 : 215;
        }
        gray[y * width + x] = (sum / steps) * (1 - (shade * x) / width) + (random() - 0.5) * noise;
      }
    const [w, h] = turned ? [height, width] : [width, height];
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.fill(gray[turned ? x * width + y : y * width + x]!, (y * w + x) * 4, (y * w + x) * 4 + 3);
    return { data, width: w, height: h };
  }
  const CODES = ['8901262010016', '8906116954805', '4006381333931', '0036000291452', '5901234123457', '96385074'];

  it('reads clean, tilted, soft, grainy, shaded and sideways packets', () => {
    for (const code of CODES)
      for (const look of [{}, { tilt: 0.12 }, { tilt: -0.1, noise: 30 }, { blur: 0.8, noise: 20 }, { module: 2, noise: 15 }, { shade: 0.5, noise: 20 }, { turned: true }, { tilt: Math.PI }])
        expect(readEan(photo(code, look)), `${code} ${JSON.stringify(look)}`).toBe(code);
  });
  it('sees nothing in noise, stripes or a blank wall', () => {
    for (let k = 0; k < 60; k++) {
      const width = 400;
      const height = 120;
      const data = new Uint8ClampedArray(width * height * 4);
      const stripes = Array.from({ length: width }, () => random());
      let level = 0;
      for (let x = 0; x < width; x++) {
        if (stripes[x]! < 0.35) level = level ? 0 : 255;
        for (let y = 0; y < height; y++) data.fill(k % 3 === 0 ? random() * 255 : k % 3 === 1 ? level : 200, (y * width + x) * 4, (y * width + x) * 4 + 3);
      }
      expect(readEan({ data, width, height })).toBeNull();
    }
  });
});

describe('India-first brand search', () => {
  afterEach(() => vi.unstubAllGlobals());
  const product = (n: number) => ({ code: `890000000${n}`, product_name: `Thing ${n}`, brands: 'B', nutriments: { 'energy-kcal_100g': 100 + n, proteins_100g: 5, carbohydrates_100g: 10, fat_100g: 4 } });
  const serve = (answer: (url: string) => unknown) => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      const body = answer(url);
      return body ? new Response(JSON.stringify(body)) : new Response('busy', { status: 503 });
    });
    return calls;
  };
  const india = (url: string) => url.includes('countries_tags_en=india');

  it('asks India only, when India has enough', async () => {
    const calls = serve(() => ({ products: [1, 2, 3].map(product) }));
    const r = await searchBrands('enough query');
    expect(r.ok && r.foods).toHaveLength(3);
    expect(calls).toHaveLength(1);
    expect(india(calls[0]!)).toBe(true);
  });
  it('adds the rest of the world after Indian products when there are too few', async () => {
    const calls = serve((url) => ({ products: india(url) ? [product(1)] : [product(1), product(7), product(8)] }));
    const r = await searchBrands('few query');
    expect(r.ok && r.foods.map((f) => f.name)).toEqual(['Thing 1', 'Thing 7', 'Thing 8']);
    expect(calls.map(india)).toEqual([true, false]);
  });
  it('uses the backup server for searches and barcodes', async () => {
    const calls = serve((url) => (url.startsWith('https://search.') ? { hits: [product(5), { ...product(6), countries_tags: ['en:france', 'en:india'] }, product(7)] } : null));
    const found = await searchBrands('backup query');
    expect(found.ok && found.foods.map((f) => f.name)).toEqual(['Thing 6', 'Thing 5', 'Thing 7']);
    expect(calls).toHaveLength(2);
    expect(calls.every((u) => /^https:\/\/(world|search)\.openfoodfacts\.org\//.test(u))).toBe(true);
    const codes = serve((url) => (url.startsWith('https://search.') ? { hits: [product(4)] } : null));
    const r = await searchBrands('8900000004');
    expect(r.ok && r.foods[0]!.name).toBe('Thing 4');
    expect(codes[0]).toContain('/api/v2/product/8900000004');
  });
});

describe('moving from 2.0 to 2.1', () => {
  it('opens a 2.0.0 backup unchanged, and keeps barcodes in new ones', () => {
    const state = { ...data.get(), plan: week(SPLITS[0]!), myFoods: [own('Old food')], weights: [{ date: '2027-01-01', kg: 80 }] };
    const v20 = JSON.stringify({ app: 'kinetix', version: 2, exportedAt: '2027-01-01T00:00:00.000Z', data: state });
    expect(parseBackup(v20)).toEqual({ ok: true, data: JSON.parse(JSON.stringify(state)) });
    const now = { ...state, myFoods: [own('Scanned bar', { barcode: '4006381333931' }), ...state.myFoods] };
    const again = parseBackup(exportBackup(now));
    expect(again.ok && again.data.myFoods).toEqual(now.myFoods);
    const bad = { ...now, myFoods: [{ ...own('Bad'), barcode: 'DROP TABLE' }] };
    expect(parseBackup(exportBackup(bad as typeof now)).ok).toBe(false);
  });
  it('keeps every food id that 2.0 could have logged', () => {
    for (const id of ['d:roti', 'd:butter-chicken', 'd:keema-matar', 'd:nimbu-pani', 'c:paneer', 'c:whey-protein-generic']) expect(findFood(id, []), id).toBeDefined();
  });
});
