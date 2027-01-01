import { muscleById } from '../../data/muscles';
import { BANDS, formatSets, type Volume } from '../../lib/training';
import { ui, useUi, type FigureView } from '../../state/ui';
import { MinusIcon, PlusIcon, Segmented, Toggle } from '../ui';

const VIEWS: { value: FigureView; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'side', label: 'Side' },
  { value: 'back', label: 'Back' },
];
export const ZOOM = { min: 1, max: 2.5, step: 0.25 };

export function ViewportBar({ zoom, onZoom }: { zoom: number; onZoom: (z: number) => void }) {
  const view = useUi((s) => s.view);
  const skipLegs = useUi((s) => s.skipLegs);
  const heatmap = useUi((s) => s.heatmap);
  const round = 'grid size-9 place-items-center rounded-full hover:bg-raised disabled:opacity-35 disabled:hover:bg-transparent';
  return (
    <div className="absolute inset-x-2 bottom-3 z-30 flex justify-center">
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-3xl border border-line bg-card/95 p-1.5 sm:rounded-full">
        <Segmented label="View" value={view} options={VIEWS} onChange={(v) => ui.set({ view: v, breakdown: false })} />
        <div className="flex max-sm:order-2">
        <Toggle label="Skip leg day" on={skipLegs} onChange={(on) => ui.set({ skipLegs: on })} />
        <Toggle label="Heatmap" on={heatmap} onChange={(on) => ui.set({ heatmap: on, breakdown: false })} />
        </div>
        <div className="flex items-center max-sm:order-1" role="group" aria-label="Zoom">
          <button type="button" className={round} aria-label="Zoom out" disabled={zoom <= ZOOM.min} onClick={() => onZoom(Math.max(ZOOM.min, zoom - ZOOM.step))}><MinusIcon /></button>
          <span className="num w-11 text-center text-sm text-muted">{Math.round(zoom * 100)}%</span>
          <button type="button" className={round} aria-label="Zoom in" disabled={zoom >= ZOOM.max} onClick={() => onZoom(Math.min(ZOOM.max, zoom + ZOOM.step))}><PlusIcon /></button>
        </div>
      </div>
    </div>
  );
}

/** Notes that sit over the top corner of the figure. */
export function ViewportNotes({ volume, hovered }: { volume: Volume; hovered: keyof Volume | null }) {
  const skipLegs = useUi((s) => s.skipLegs);
  const heatmap = useUi((s) => s.heatmap);
  const legSets = volume.quads + volume.hamstrings + volume.glutes + volume.calves;
  const total = Object.values(volume).reduce((a, b) => a + b, 0);
  return (
    <div className="pointer-events-none absolute top-4 left-4 z-10 flex max-w-34 flex-col sm:max-w-60 items-start gap-3">
      <p className="h-6 text-sm text-muted">{hovered && <><span className="font-medium text-ink">{muscleById[hovered].name}</span>{heatmap && <span className="num"> {formatSets(volume[hovered])} sets</span>}</>}</p>
      {skipLegs && (
        <p role="status" className="rise rounded-xl bg-amber px-3 py-2 text-[13px] leading-snug font-semibold text-canvas sm:text-sm">
          {legSets > 0 ? `${formatSets(legSets)} planned leg sets would like a word.` : 'Bold choice. Your jeans will tell everyone.'}
        </p>
      )}
      {heatmap && (
        <div className="rise text-sm">
          <ul className="space-y-1">
            {Object.values(BANDS).map((b) => <li key={b.label} className="flex items-center gap-2"><i className="size-3 rounded-sm" style={{ background: b.color }} /><span className="num text-muted">{b.label}</span></li>)}
          </ul>
          <p className="mt-2 max-w-24 text-muted sm:max-w-none">{total === 0 ? 'Your week is empty, so there is nothing to color yet.' : 'Tap a muscle to see its sets.'}</p>
        </div>
      )}
    </div>
  );
}
