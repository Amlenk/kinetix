import { useMemo, useState } from 'react';
import { FILTERS } from '../data/exercises';
import { FOCUSES, SPLITS, type Focus, type Split, type SplitId } from '../data/splits';
import { DAYS, type Day, type EquipmentFilter, type Tier } from '../data/types';
import { estimateMinutes, generateWeek } from '../lib/generator';
import { bandOf, BANDS, weeklyVolume } from '../lib/training';
import { MUSCLES } from '../data/muscles';
import { data, setPlan, useData } from '../state/data';
import { openTab, toast, ui, useUi } from '../state/ui';
import { CloseIcon, Modal, Segmented } from './ui';

/** Replaces the week and offers a way back. */
export function applySplit(name: string, days: Partial<Record<Day, Focus>>, equipment: EquipmentFilter, level: Tier) {
  const before = data.get().plan;
  setPlan(generateWeek({ days, equipment, level }));
  openTab('week');
  const had = DAYS.some((d) => before[d].items.length > 0);
  toast(`${name} is ready`, had ? () => setPlan(before) : undefined);
}

const close = () => ui.set({ generator: false });

export function SplitGenerator() {
  const open = useUi((s) => s.generator);
  return <Modal open={open} onClose={close} label="Build my week"><Form /></Modal>;
}

const LEVELS = [
  { value: 1 as Tier, label: 'New' },
  { value: 2 as Tier, label: 'A year or so' },
  { value: 3 as Tier, label: 'Experienced' },
];

function Form() {
  const [split, setSplit] = useState<SplitId>('upper-lower-4');
  const [custom, setCustom] = useState<Partial<Record<Day, Focus>>>({ Mon: 'Upper', Wed: 'Lower', Sat: 'Full Body' });
  const [equipment, setEquipment] = useState<EquipmentFilter>('full');
  const [level, setLevel] = useState<Tier>(2);
  const restSeconds = useData((s) => s.settings.restSeconds);
  const chosen: Split = SPLITS.find((s) => s.id === split) ?? { id: 'custom', name: 'Custom week', detail: '', days: custom };
  const options: { id: SplitId; name: string; detail: string }[] = [...SPLITS, { id: 'custom', name: 'Custom', detail: 'Pick your days and what each one trains.' }];

  const preview = useMemo(() => {
    const plan = generateWeek({ days: chosen.days, equipment, level });
    const trained = DAYS.filter((d) => plan[d].items.length);
    const volume = weeklyVolume(plan);
    return {
      days: trained.length,
      minutes: trained.length ? Math.round(trained.reduce((n, d) => n + estimateMinutes(plan[d], restSeconds), 0) / trained.length) : 0,
      bands: MUSCLES.map((m) => bandOf(volume[m.id])),
    };
  }, [chosen.days, equipment, level, restSeconds]);

  return (
    <div className="flex max-h-[88dvh] flex-col">
      <div className="flex items-center justify-between border-b border-line py-3 pr-3 pl-5">
        <h2 className="text-xl font-semibold">Build my week</h2>
        <button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-full hover:bg-raised"><CloseIcon /></button>
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto p-5">
        <fieldset>
          <legend className="font-semibold">Split</legend>
          <div className="mt-2 grid gap-2">
            {options.map((o) => (
              <label key={o.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${split === o.id ? 'border-ink bg-raised' : 'border-line hover:border-edge'}`}>
                <input type="radio" name="split" value={o.id} checked={split === o.id} onChange={() => setSplit(o.id)} className="mt-1 size-4 accent-coral outline-none" />
                <span><span className="block font-medium">{o.name}</span><span className="block text-sm text-muted">{o.detail}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        {split === 'custom' && (
          <div className="rise grid gap-2 sm:grid-cols-2">
            {DAYS.map((d) => (
              <label key={d} className="flex items-center justify-between gap-3">
                <span className="w-10 font-medium">{d}</span>
                <select value={custom[d] ?? ''} onChange={(e) => setCustom((c) => { const next = { ...c }; if (e.target.value) next[d] = e.target.value as Focus; else delete next[d]; return next; })} className="field flex-1 px-3">
                  <option value="">Rest</option>
                  {FOCUSES.map((f) => <option key={f}>{f}</option>)}
                </select>
              </label>
            ))}
          </div>
        )}

        <div>
          <p className="font-semibold">Equipment</p>
          <div role="group" aria-label="Equipment" className="mt-2 flex flex-wrap gap-2">
            {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={f.id === equipment} onClick={() => setEquipment(f.id)} className={`pill ${f.id === equipment ? 'bg-ink text-canvas' : 'pill-line'}`}>{f.label}</button>)}
          </div>
        </div>
        <div>
          <p className="mb-2 font-semibold">Lifting experience</p>
          <Segmented label="Lifting experience" value={level} options={LEVELS} onChange={setLevel} />
        </div>
      </div>
      <div className="border-t border-line p-5">
        {preview.days > 0 ? (
          <div className="mb-4 flex items-center justify-between gap-4 text-sm">
            <p><span className="num font-medium">{preview.days}</span> days, about <span className="num font-medium">{preview.minutes}</span> min each</p>
            <span className="flex gap-0.5" role="img" aria-label={`${preview.bands.filter((b) => b === 'solid').length} of ${MUSCLES.length} muscles reach 10 to 18 sets`}>{preview.bands.map((b, i) => <i key={i} title={`${MUSCLES[i]!.name}: ${BANDS[b].label}`} className="h-5 w-2 rounded-sm" style={{ background: BANDS[b].color }} />)}</span>
          </div>
        ) : <p className="mb-4 text-sm text-amber">Choose at least one training day.</p>}
        <button type="button" disabled={preview.days === 0} className="pill pill-white min-h-12 w-full text-base disabled:opacity-40" onClick={() => { close(); applySplit(chosen.name, chosen.days, equipment, level); }}>Create this week</button>
      </div>
    </div>
  );
}
