import { useEffect } from 'react';
import { android } from '../lib/native';
import { createStore, useStore } from '../lib/store';
import { useData } from './data';
import { useLive } from './ui';

/** Chrome's install event. Not in the standard DOM types. */
interface InstallEvent extends Event {
  prompt: () => Promise<unknown>;
}

const inBrowser = typeof window !== 'undefined';
const standalone = () =>
  inBrowser && (android !== undefined || matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true));

/** iPhones and iPads. Recent iPads call themselves Macs, but Macs have no touch screen. */
export const isApple = inBrowser && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1));
export const canKeepAwake = android !== undefined || (inBrowser && 'wakeLock' in navigator);

const device = createStore<{ installed: boolean; offline: boolean; prompt: InstallEvent | null }>({ installed: standalone(), offline: false, prompt: null });
export const useDevice = <S,>(selector: (s: { installed: boolean; offline: boolean; prompt: InstallEvent | null }) => S) => useStore(device, selector);

if (inBrowser) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    device.set({ prompt: e as InstallEvent });
  });
  window.addEventListener('appinstalled', () => device.set({ installed: true, prompt: null }));
}

export async function install() {
  const { prompt } = device.get();
  // The browser lets each prompt be used once.
  device.set({ prompt: null });
  await prompt?.prompt();
}

/** Keeps a copy of the app for offline use. Quietly does nothing where that is not possible. */
export async function startOffline() {
  // The Android app carries its own files.
  if (android || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    device.set({ offline: true });
    // An installed app may ask the browser not to clear its data when space runs low.
    if (standalone()) await navigator.storage?.persist?.();
  } catch {
    // Embedded pages and private windows can refuse. The app works online as before.
  }
}

/** Holds the screen on while a workout is open. The browser drops the lock when the page is hidden, so ask again on return. */
export function useKeepAwake() {
  const wanted = useData((s) => s.settings.keepAwake);
  const working = useLive((s) => s.open && s.workout !== null);
  const active = wanted && working;
  useEffect(() => {
    if (!active || !canKeepAwake) return;
    if (android) {
      android.keepAwake(true);
      return () => android?.keepAwake(false);
    }
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (over) await next.release();
        else lock = next;
      } catch {
        // Refused, usually by battery saver. The rest timer still keeps correct time.
      }
    };
    void hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [active]);
}
