import type { FoodLogEntry, WeighIn } from '../data/types';
import { addDays, fromDateKey } from './dates';
import { sumDay } from './nutrition';

/** Weight of the newest day in the trend. 0.25 follows roughly the last week. */
export const ALPHA = 0.25;
/** Rough energy in a kilogram of body-weight change. */
export const KCAL_PER_KG = 7700;
/** Days with both a weigh-in and a full food log that the estimate needs. */
export const NEEDED = 14;
/** The estimate looks back this far once the data is there. Longer is steadier, older says less about now. */
export const WINDOW = 28;
/** Share of days in the window that need both, so gaps cannot hide too much eating. */
const COVERAGE = 2 / 3;
/** Turns the scatter of the weigh-ins into a range that holds at least four times out of five. Set by simulation. */
const SPREAD = 1.65;

export interface TrendPoint {
  date: string;
  trend: number;
  /** Missing on days without a weigh-in. */
  kg?: number;
}

const daysBetween = (a: string, b: string) => Math.round((fromDateKey(b).getTime() - fromDateKey(a).getTime()) / 86_400_000);

/**
 * trend(t) = 0.25 x weight(t) + 0.75 x trend(t-1), starting at the first weigh-in.
 * Missed days are filled with a straight line between the weigh-ins around them, so a skipped
 * morning does not slow the trend down.
 */
export function weightTrend(weights: WeighIn[]): TrendPoint[] {
  const list = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  const out: TrendPoint[] = [];
  let trend = list[0]?.kg ?? 0;
  list.forEach((w, i) => {
    const before = list[i - 1];
    if (before) {
      const gap = daysBetween(before.date, w.date);
      for (let d = 1; d < gap; d++) {
        trend = ALPHA * (before.kg + ((w.kg - before.kg) * d) / gap) + (1 - ALPHA) * trend;
        out.push({ date: addDays(before.date, d), trend });
      }
      trend = ALPHA * w.kg + (1 - ALPHA) * trend;
    }
    out.push({ date: w.date, trend, kg: w.kg });
  });
  return out;
}

/**
 * The trend runs behind the real weight, and starts with no lag at all, so early on it moves less than the
 * scale does. For a steady change, `days` of scale movement show up as this many days of trend movement.
 */
export function effectiveDays(fromStart: number, days: number): number {
  const lag = (k: number) => ((1 - ALPHA) / ALPHA) * (1 - (1 - ALPHA) ** k);
  return days - (lag(fromStart + days) - lag(fromStart));
}

/** Steady change in kg a week over the last two weeks of trend, or null with less than a week of it. */
export function weeklyChange(trend: TrendPoint[]): number | null {
  const at = Math.max(0, trend.length - 15);
  const days = trend.length - 1 - at;
  if (days < 7) return null;
  return ((trend.at(-1)!.trend - trend[at]!.trend) / effectiveDays(at, days)) * 7;
}

export type Observed =
  | { ready: false; days: number }
  | {
      ready: true;
      tdee: number;
      /** Kcal either way, from how much your own weigh-ins jump around the line. */
      margin: number;
      intake: number;
      kgPerWeek: number;
      from: string;
      to: string;
      days: number;
      believable: boolean;
    };

/** Typical distance of the weigh-ins from the straight line through them, in kg. */
function scatter(points: { day: number; kg: number }[]): number {
  const n = points.length;
  const mx = points.reduce((a, p) => a + p.day, 0) / n;
  const my = points.reduce((a, p) => a + p.kg, 0) / n;
  const slope = points.reduce((a, p) => a + (p.day - mx) * (p.kg - my), 0) / points.reduce((a, p) => a + (p.day - mx) ** 2, 0);
  return Math.sqrt(points.reduce((a, p) => a + (p.kg - my - slope * (p.day - mx)) ** 2, 0) / (n - 2));
}

/**
 * Average intake minus the energy that went into weight change.
 * Today is left out because it is not over. A day under half of resting needs counts as only partly logged.
 */
export function observedTdee(weights: WeighIn[], foodLog: FoodLogEntry[], resting: number, now: string): Observed {
  const trend = weightTrend(weights.filter((w) => w.date < now));
  const index = new Map(trend.map((p, i) => [p.date, i]));
  const byDay = new Map<string, FoodLogEntry[]>();
  for (const e of foodLog) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);

  // Walk back from yesterday, and keep the longest stretch that is well enough covered.
  let both = 0;
  let sum = 0;
  let fedDays = 0;
  let best: { from: string; days: number; intake: number } | null = null;
  for (let back = 1; back <= WINDOW; back++) {
    const date = addDays(now, -back);
    const kcal = sumDay(byDay.get(date) ?? []).kcal;
    if (kcal < resting / 2) continue;
    sum += kcal;
    fedDays += 1;
    if (trend[index.get(date) ?? -1]?.kg === undefined) continue;
    both += 1;
    if (both >= NEEDED && both / back >= COVERAGE) best = { from: date, days: both, intake: sum / fedDays };
  }
  if (!best) return { ready: false, days: Math.min(both, NEEDED - 1) };

  const { from, days, intake } = best;
  const a = index.get(from)!;
  const b = trend.length - 1;
  const span = effectiveDays(a, b - a);
  const kgPerDay = (trend[b]!.trend - trend[a]!.trend) / span;
  const tdee = intake - kgPerDay * KCAL_PER_KG;
  const noise = scatter(trend.slice(a).flatMap((p, day) => (p.kg === undefined ? [] : [{ day, kg: p.kg }])));
  return { ready: true, tdee, margin: (SPREAD * noise * KCAL_PER_KG) / span, intake, kgPerWeek: kgPerDay * 7, from, to: trend[b]!.date, days, believable: tdee >= resting && tdee <= resting * 2.5 };
}
