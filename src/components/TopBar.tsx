import { setSettings, useUnit } from '../state/data';
import { openTab, TABS, ui, useLive, useUi } from '../state/ui';
import { GearIcon, SearchIcon, Segmented } from './ui';

export const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgent);

const Emblem = () => (
  <svg width="30" height="26" viewBox="0 0 30 26" aria-hidden="true">
    <path d="M14 3C7 1 2 4 1 10c-1 7 4 12 10 12 2.5 0 3-1.5 3-4Z" fill="#ff4d4d" />
    <path d="M16 3c7-2 12 1 13 7 1 7-4 12-10 12-2.5 0-3-1.5-3-4Z" fill="#8b1e24" />
    <path d="M3 11c4 1 8 0 11-3M4 15c4 0 7-1 10-4" stroke="#111" strokeWidth="1.1" fill="none" strokeOpacity="0.6" />
  </svg>
);

function Tabs({ className, item }: { className: string; item: string }) {
  const tab = useUi((s) => s.tab);
  const working = useLive((s) => s.workout !== null);
  return (
    <nav aria-label="Workspaces" className={className}>
      {TABS.map((t) => (
        <a
          key={t.id}
          href={`#${t.id}`}
          aria-current={t.id === tab ? 'page' : undefined}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            openTab(t.id);
          }}
          className={`relative flex items-center justify-center font-medium whitespace-nowrap transition-colors ${item} ${t.id === tab ? 'text-ink' : 'text-muted hover:text-ink'}`}
        >
          {t.label}
          {t.id === 'week' && working && <i className="ml-1.5 size-1.5 rounded-full bg-coral" title="Workout in progress" />}
          {t.id === tab && <i className="absolute inset-x-3 h-0.5 rounded-full bg-coral max-lg:top-0 lg:-bottom-px" />}
        </a>
      ))}
    </nav>
  );
}

export function TopBar() {
  const unit = useUnit();
  return (
    <>
      <header className="sticky top-0 z-35 border-b border-line bg-canvas pt-[env(safe-area-inset-top)]">
        <div className="flex h-16 items-center gap-2 px-4 lg:gap-4 lg:px-6">
          <a href="#atlas" onClick={(e) => { e.preventDefault(); openTab('atlas'); }} className="mr-auto flex items-center gap-2.5 text-lg font-bold tracking-[0.02em]"><Emblem />KINETIX</a>
          <Tabs className="hidden h-full lg:flex" item="h-full px-3 text-sm" />
          <button type="button" onClick={() => ui.set({ palette: { mode: 'go' } })} aria-label="Search exercises" className="flex min-h-10 items-center gap-2 rounded-full px-2.5 text-sm text-muted hover:text-ink lg:border lg:border-edge lg:px-3.5">
            <SearchIcon /><kbd className="num hidden lg:inline">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          <Segmented label="Weight unit" value={unit} onChange={(u) => setSettings({ unit: u })} options={[{ value: 'kg', label: 'kg', name: 'Kilograms' }, { value: 'lbs', label: 'lbs', name: 'Pounds' }]} />
          <button type="button" onClick={() => ui.set({ settings: true })} aria-label="Settings and backup" className="grid size-10 place-items-center rounded-full text-muted hover:text-ink"><GearIcon /></button>
        </div>
      </header>
      <Tabs className="fixed inset-x-0 bottom-0 z-35 grid h-(--dock) grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] border-line bg-canvas lg:hidden" item="text-[13px]" />
    </>
  );
}
