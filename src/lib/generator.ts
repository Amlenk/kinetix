import { EXERCISES, filterAllows } from '../data/exercises';
import { FOCUS_SLOTS, type Focus } from '../data/splits';
import { DAYS, type Day, type DayPlan, type Equipment, type EquipmentFilter, type Exercise, type Tier, type WeekPlan } from '../data/types';

export const emptyPlan = (): WeekPlan => Object.fromEntries(DAYS.map((d) => [d, { title: 'Rest', items: [] }])) as unknown as WeekPlan;

let counter = 0;
export const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}`;

export interface GeneratorOptions {
  days: Partial<Record<Day, Focus>>;
  equipment: EquipmentFilter;
  level: Tier;
}

/** With a full gym, loadable equipment comes before bodyweight. */
const LOADABLE: Record<Equipment, number> = { barbell: 2, dumbbell: 1.6, machine: 1.4, cable: 1.4, bodyweight: 0 };

function score(x: Exercise, wantsMain: boolean, used: Map<string, number>, options: GeneratorOptions): number {
  let s = 0;
  if (x.compound === wantsMain) s += 6;
  s -= (used.get(x.id) ?? 0) * 5;
  s += LOADABLE[x.equipment];
  s -= Math.abs(x.tier - options.level) * 1.5;
  if (x.timed) s -= 1;
  return s;
}

/**
 * Fills each day's slots with the best match for the equipment and level.
 * Exercises already used this week drop down the ranking, so repeats only
 * happen when the equipment leaves no other choice.
 */
export function generateWeek(options: GeneratorOptions): WeekPlan {
  const plan = emptyPlan();
  const used = new Map<string, number>();
  const seen = new Map<Focus, number>();
  for (const day of DAYS) {
    const focus = options.days[day];
    if (!focus) continue;
    const round = seen.get(focus) ?? 0;
    seen.set(focus, round + 1);
    const variants = FOCUS_SLOTS[focus];
    const slots = variants[round % variants.length]!;
    const today = new Set<string>();
    const items: DayPlan['items'] = [];
    for (const slot of slots) {
      const pool = EXERCISES.filter((x) => x.muscle === slot.muscle && filterAllows(options.equipment, x.equipment) && !today.has(x.id));
      const suitable = pool.filter((x) => x.tier <= options.level);
      const pick = (suitable.length ? suitable : pool)
        .map((x) => ({ x, s: score(x, !!slot.main, used, options) }))
        .sort((a, b) => b.s - a.s)[0]?.x;
      if (!pick) continue;
      today.add(pick.id);
      used.set(pick.id, (used.get(pick.id) ?? 0) + 1);
      const sets = Math.max(2, pick.sets + (options.level === 1 ? -1 : options.level === 3 && pick.compound ? 1 : 0));
      items.push({ uid: newId(), exerciseId: pick.id, sets, reps: pick.reps });
    }
    plan[day] = { title: focus, items };
  }
  return plan;
}

/** Rough session length: work and rest per set, plus setup per exercise. */
export function estimateMinutes(day: DayPlan, restSeconds: number): number {
  const sets = day.items.reduce((n, i) => n + i.sets, 0);
  return Math.round((sets * (40 + restSeconds) + day.items.length * 90) / 60);
}
