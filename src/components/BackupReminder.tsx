import { backupDue, markBackedUp, ownSessions, useData } from '../state/data';
import { ui } from '../state/ui';
import { CloseIcon } from './ui';

/** One quiet line after every ten workouts without a backup. Never shown during a workout. */
export function BackupReminder() {
  const due = useData(backupDue);
  const since = useData((s) => ownSessions(s.sessions) - s.settings.backedUp);
  if (!due) return null;
  return (
    <aside aria-label="Backup reminder" className="border-b border-line bg-card">
      <div className="mx-auto flex max-w-[88rem] items-center gap-3 py-1 pr-2 pl-4 text-sm md:pl-8">
        <p className="min-w-0 flex-1 py-1.5"><span className="num">{since}</span> workouts since your last backup. They live only on this device.</p>
        <button type="button" className="min-h-11 shrink-0 font-medium underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => ui.set({ settings: true })}>Back up</button>
        <button type="button" aria-label="Dismiss until ten more workouts" onClick={markBackedUp} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink"><CloseIcon /></button>
      </div>
    </aside>
  );
}
