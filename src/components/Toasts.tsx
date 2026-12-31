import { useStore } from '../lib/store';
import { dismissToast, toasts } from '../state/ui';

export function Toasts() {
  const list = useStore(toasts, (s) => s.list);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+var(--dock))] z-40 flex flex-col items-center gap-2 lg:bottom-20">
      {list.map((t) => (
        <div key={t.id} className="rise pointer-events-auto flex max-w-full items-center gap-3 rounded-full bg-ink py-1.5 pr-1.5 pl-5 text-sm font-medium text-canvas">
          <span className="truncate py-2">{t.text}</span>
          {t.undo ? <button type="button" className="min-h-9 rounded-full bg-canvas px-4 font-semibold text-ink" onClick={() => { t.undo?.(); dismissToast(t.id); }}>Undo</button> : <span className="w-2" />}
        </div>
      ))}
    </div>
  );
}
