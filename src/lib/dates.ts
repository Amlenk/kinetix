import { DAYS, type Day } from '../data/types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date. Never uses UTC, so late-night sessions land on the right day. */
export const toDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toDateKey(new Date());

export function fromDateKey(key: string): Date {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/** Monday of the week that contains the date. */
export const weekStart = (key: string) => addDays(key, -((fromDateKey(key).getDay() + 6) % 7));
export const dayName = (key: string): Day => DAYS[(fromDateKey(key).getDay() + 6) % 7]!;

export const formatDate = (key: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  fromDateKey(key).toLocaleDateString(undefined, options);
