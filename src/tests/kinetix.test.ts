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
import { dayName, toDateKey, weekStart } from '../lib/dates';
import { generateWeek } from '../lib/generator';
import { BONE, skeletonAt } from '../lib/kinematics';
import { ACTIVITY, kcalOf, restingKcal, scaleMeal, targetsFor, totalMacros } from '../lib/nutrition';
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
      expect(kcalOf(totalMacros(scaleMeal(meal, 'kcal', 700, mode)))).toBeCloseTo(700, 6);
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
