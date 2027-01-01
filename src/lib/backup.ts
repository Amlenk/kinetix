import { isSettings, withDefaults, type AppData } from '../state/data';
import { isCombos, isFoodLog, isFoods, isPlan, isProfile, isSessions, isWeights } from './validate';

const APP = 'kinetix';
/** 2 added weigh-ins, combos, warm-up sets and cooking styles. Files from version 1 still open. */
const VERSION = 2;
const READABLE: unknown[] = [1, 2];

export const exportBackup = (state: AppData, now = new Date()) => JSON.stringify({ app: APP, version: VERSION, exportedAt: now.toISOString(), data: state }, null, 2);

export type ImportResult = { ok: true; data: AppData } | { ok: false; reason: string };

/** Checks every part before accepting any of it, so a bad file never half-replaces your data. */
export function parseBackup(text: string): ImportResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'That is not valid JSON.' };
  }
  if (!file || typeof file !== 'object' || !('app' in file) || file.app !== APP || !('data' in file))
    return { ok: false, reason: 'That is not a KINETIX backup.' };
  if (!('version' in file) || !READABLE.includes(file.version)) return { ok: false, reason: 'That backup comes from a newer version of KINETIX. Update the app, then try again.' };
  const d = file.data as Partial<Record<keyof AppData, unknown>> | null;
  if (!d || typeof d !== 'object') return { ok: false, reason: 'The backup is empty.' };
  if (!isSettings(d.settings)) return { ok: false, reason: 'The settings in that backup are damaged.' };
  if (!isPlan(d.plan)) return { ok: false, reason: 'The weekly plan in that backup is damaged.' };
  if (!isSessions(d.sessions)) return { ok: false, reason: 'The workout log in that backup is damaged.' };
  if (!isProfile(d.profile)) return { ok: false, reason: 'The calorie profile in that backup is damaged.' };
  if (!isFoodLog(d.foodLog)) return { ok: false, reason: 'The food log in that backup is damaged.' };
  // Backups from before food search have no saved foods.
  const myFoods = d.myFoods ?? [];
  if (!isFoods(myFoods)) return { ok: false, reason: 'The saved foods in that backup are damaged.' };
  const weights = d.weights ?? [];
  if (!isWeights(weights)) return { ok: false, reason: 'The weigh-ins in that backup are damaged.' };
  const combos = d.combos ?? [];
  if (!isCombos(combos)) return { ok: false, reason: 'The saved combos in that backup are damaged.' };
  return { ok: true, data: { settings: withDefaults(d.settings), plan: d.plan, sessions: d.sessions, profile: d.profile, foodLog: d.foodLog, myFoods, weights, combos } };
}
