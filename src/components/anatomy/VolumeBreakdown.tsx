import { muscleById } from '../../data/muscles';
import type { MuscleId, WeekPlan } from '../../data/types';
import { BANDS, bandOf, formatSets, volumeParts, volumeSum } from '../../lib/training';
import { openExercise, openTab, ui } from '../../state/ui';
import { CloseIcon } from '../ui';

/** Shows where a muscle's weekly score comes from. Sits away from the half of the body it describes. */
export function VolumeBreakdown({ plan, muscle }: { plan: WeekPlan; muscle: MuscleId }) {
  const m = muscleById[muscle];
  const parts = volumeParts(plan, muscle);
  const total = parts.reduce((n, p) => n + p.sets * p.factor, 0);
  return (
    <section aria-label={`${m.name} weekly sets`} aria-live="polite" className={`rise absolute inset-x-2 z-30 max-h-[46%] overflow-y-auto rounded-2xl border border-edge bg-card p-4 sm:right-4 sm:left-auto sm:w-80 ${m.lower ? 'top-3' : 'bottom-28 sm:bottom-20'}`}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-semibold"><i className="size-3 shrink-0 rounded-sm" style={{ background: BANDS[bandOf(total)].color }} />{m.name}<span className="num font-medium text-muted">{formatSets(total)} sets</span></h2>
        <button type="button" aria-label="Close breakdown" onClick={() => ui.set({ breakdown: false })} className="-mt-2 -mr-2 grid size-10 shrink-0 place-items-center rounded-full text-muted hover:text-ink"><CloseIcon /></button>
      </div>
      {parts.length > 0 ? (
        <>
          <p className="sr-only">{volumeSum(parts)}</p>
          <table className="mt-1 w-full text-sm">
            <tbody>
              {parts.map((p) => (
                <tr key={p.exerciseId} className="border-t border-line">
                  <th scope="row" className="pr-2 text-left font-medium"><button type="button" className="min-h-10 py-1 text-left hover:text-coral-text" onClick={() => { ui.set({ breakdown: false }); openExercise(p.exerciseId); }}>{p.name} <span className="font-normal text-muted">{p.days.join(', ')}</span></button></th>
                  <td className="num py-2 text-right whitespace-nowrap text-muted">{p.factor === 0.5 && `${p.sets} × 0.5 helper`}</td>
                  <td className="num w-12 py-2 text-right font-medium">{formatSets(p.sets * p.factor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted">Nothing in My Week trains this yet. <button type="button" className="font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => openTab('week')}>Open My Week</button></p>
      )}
    </section>
  );
}
