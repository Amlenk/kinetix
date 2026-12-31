import { useEffect } from 'react';
import { REST_CHOICES, setSettings, useData } from '../state/data';
import { extendRest, rest, restLeft, skipRest, startRest, useRest } from '../state/rest';
import { formatClock } from '../lib/units';
import { useLive, useUi } from '../state/ui';

const TITLE = typeof document === 'undefined' ? '' : document.title;

/** Docked bar. Shown while a timer runs, and throughout a workout. */
export function RestTimer() {
  const endsAt = useRest((s) => s.endsAt);
  const finished = useRest((s) => s.finished);
  const label = useRest((s) => s.label);
  const duration = useRest((s) => s.duration);
  useRest((s) => s.now);
  const chosen = useData((s) => s.settings.restSeconds);
  const working = useLive((s) => s.open && s.workout !== null);
  const onWeek = useUi((s) => s.tab === 'week');
  const running = endsAt !== null;
  const left = Math.ceil(restLeft(rest.get()));

  useEffect(() => {
    document.title = running ? `${formatClock(left)} ${label}` : finished ? `${label} is over` : TITLE;
  }, [running, left, label, finished]);

  if (!running && !finished && !(working && onWeek)) return null;
  return (
    <aside aria-label="Rest timer" className="rise fixed inset-x-0 bottom-(--dock) z-20 border-t border-line bg-card lg:bottom-0">
      {running && <div className="h-0.5 bg-coral" style={{ width: `${Math.min(100, (left / duration) * 100)}%` }} />}
      <div className="mx-auto flex min-h-16 max-w-4xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5">
        <p role="status" className="sr-only">{finished ? `${label} is over` : ''}</p>
        {running || finished ? (
          <p className="flex min-w-0 flex-1 items-baseline gap-3"><span className={`num text-3xl font-medium ${finished ? 'text-coral-text' : ''}`}>{finished ? 'Go' : formatClock(left)}</span><span className="truncate text-muted">{finished ? `${label} is over` : label}</span></p>
        ) : <p className="flex-1 text-sm text-muted">Rest starts when you tick a set.</p>}
        {running && (
          <div className="flex gap-2 sm:order-last">
            <button type="button" className="pill pill-line num" onClick={() => extendRest(15)}>+15s</button>
            <button type="button" className="pill pill-white" onClick={skipRest}>Skip</button>
          </div>
        )}
        {working && (
          <div role="group" aria-label="Rest length" className={`flex rounded-full bg-raised p-1 ${running ? 'max-sm:hidden' : ''}`}>
            {REST_CHOICES.map((s) => <button key={s} type="button" aria-pressed={s === chosen} onClick={() => { setSettings({ restSeconds: s }); startRest(s); }} className={`num min-h-9 rounded-full px-3 text-sm font-medium ${s === chosen ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'}`}>{s}s</button>)}
          </div>
        )}
      </div>
    </aside>
  );
}
