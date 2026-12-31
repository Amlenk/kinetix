import { playChime, unlockAudio } from '../lib/chime';
import { createStore, useStore } from '../lib/store';
import { data } from './data';

interface RestState {
  label: string;
  duration: number;
  /** Wall-clock end in ms, or null when idle. Survives a throttled background tab. */
  endsAt: number | null;
  finished: boolean;
  now: number;
}
export const rest = createStore<RestState>({ label: '', duration: 90, endsAt: null, finished: false, now: 0 });
export const useRest = <S,>(selector: (s: RestState) => S) => useStore(rest, selector);
export const restLeft = (s: RestState) => (s.endsAt === null ? 0 : Math.max(0, (s.endsAt - s.now) / 1000));

let interval: ReturnType<typeof setInterval> | undefined;
let hide: ReturnType<typeof setTimeout> | undefined;
const stop = () => {
  clearInterval(interval);
  interval = undefined;
};

function tick() {
  const now = Date.now();
  const { endsAt } = rest.get();
  if (endsAt === null) return stop();
  if (now < endsAt) return rest.set({ now });
  stop();
  rest.set({ now, endsAt: null, finished: true });
  if (data.get().settings.sound) playChime();
  hide = setTimeout(() => rest.set({ finished: false }), 8000);
}

export function startRest(seconds = data.get().settings.restSeconds, label = 'Rest') {
  unlockAudio();
  clearTimeout(hide);
  const now = Date.now();
  rest.set({ label, duration: seconds, endsAt: now + seconds * 1000, finished: false, now });
  stop();
  interval = setInterval(tick, 200);
}
export const extendRest = (seconds: number) =>
  rest.set((s) => (s.endsAt === null ? {} : { endsAt: s.endsAt + seconds * 1000, duration: s.duration + seconds }));
export function skipRest() {
  stop();
  clearTimeout(hide);
  rest.set({ endsAt: null, finished: false });
}
