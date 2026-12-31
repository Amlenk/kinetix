import { isSettings, withDefaults, type AppData } from '../state/data';
import { isFoodLog, isPlan, isProfile, isSessions } from './validate';

const APP = 'kinetix';
const VERSION = 1;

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
  if (!('version' in file) || file.version !== VERSION) return { ok: false, reason: 'That backup comes from a different version.' };
  const d = file.data as Partial<Record<keyof AppData, unknown>> | null;
  if (!d || typeof d !== 'object') return { ok: false, reason: 'The backup is empty.' };
  if (!isSettings(d.settings)) return { ok: false, reason: 'The settings in that backup are damaged.' };
  if (!isPlan(d.plan)) return { ok: false, reason: 'The weekly plan in that backup is damaged.' };
  if (!isSessions(d.sessions)) return { ok: false, reason: 'The workout log in that backup is damaged.' };
  if (!isProfile(d.profile)) return { ok: false, reason: 'The calorie profile in that backup is damaged.' };
  if (!isFoodLog(d.foodLog)) return { ok: false, reason: 'The food log in that backup is damaged.' };
  return { ok: true, data: { settings: withDefaults(d.settings), plan: d.plan, sessions: d.sessions, profile: d.profile, foodLog: d.foodLog } };
}
