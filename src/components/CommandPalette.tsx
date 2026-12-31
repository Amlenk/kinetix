import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { MuscleId } from '../data/types';
import { search, type SearchHit } from '../lib/search';
import { addLiveExercise, openExercise, openTab, selectMuscle, ui, useUi, type PaletteMode } from '../state/ui';
import { addWithToast } from './exercise/AddToDay';
import { CloseIcon, Modal, SearchIcon } from './ui';

const close = () => ui.set({ palette: null });

export function CommandPalette() {
  const palette = useUi((s) => s.palette);
  return <Modal open={palette !== null} onClose={close} label="Search" className="mt-[8dvh]">{palette && <Palette target={palette} />}</Modal>;
}

const TITLES: Record<PaletteMode['mode'], string> = { go: 'Search exercises, muscles and meals', add: 'Add an exercise', live: 'Add to this workout' };
const SUGGESTIONS = ['bench', 'squat', 'pull up', 'rdl', 'curl', 'plank'];

function Palette({ target }: { target: PaletteMode }) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const hits = useMemo(() => search(query).filter((h) => target.mode === 'go' || h.kind === 'exercise'), [query, target]);

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor, hits]);

  const choose = (hit: SearchHit | undefined) => {
    if (!hit) return;
    close();
    if (target.mode === 'add') return addWithToast(target.day, hit.id);
    if (target.mode === 'live') return addLiveExercise(hit.id);
    if (hit.kind === 'exercise') openExercise(hit.id);
    else if (hit.kind === 'muscle') {
      openTab('atlas');
      selectMuscle(hit.id as MuscleId);
    } else {
      openTab('meals');
      ui.set({ mealId: hit.id, mealsView: 'recipes' });
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length) setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(hits[cursor]);
    }
  };

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <SearchIcon />
        <input
          autoFocus
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls="palette-results"
          aria-activedescendant={hits[cursor] ? `hit-${cursor}` : undefined}
          aria-label={TITLES[target.mode]}
          placeholder={target.mode === 'add' ? `Add an exercise to ${target.day}` : TITLES[target.mode]}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
          onKeyDown={onKeyDown}
          className="h-15 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted"
        />
        <button type="button" onClick={close} aria-label="Close search" className="grid size-10 place-items-center text-muted hover:text-ink"><CloseIcon /></button>
      </div>
      {query.trim() === '' ? (
        <div className="p-4">
          <p className="text-sm text-muted">Try one of these</p>
          <div className="mt-2 flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} type="button" className="pill pill-line" onClick={() => setQuery(s)}>{s}</button>)}</div>
        </div>
      ) : (
        <ul ref={list} id="palette-results" role="listbox" aria-label="Results" className="max-h-[55dvh] overflow-y-auto overscroll-contain p-2">
          {hits.map((h, i) => (
            <li key={`${h.kind}-${h.id}`} id={`hit-${i}`} role="option" aria-selected={i === cursor} onPointerMove={() => i !== cursor && setCursor(i)} onClick={() => choose(h)} className={`flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-1.5 ${i === cursor ? 'bg-raised' : ''}`}>
              <span className="font-medium">{h.title}</span><span className="shrink-0 text-right text-sm text-muted">{h.detail}</span>
            </li>
          ))}
          {hits.length === 0 && <li className="px-3 py-6 text-muted">Nothing matches “{query}”. Try a muscle or a piece of equipment.</li>}
        </ul>
      )}
    </div>
  );
}
