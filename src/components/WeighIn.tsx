import { useMemo, useState, type FormEvent } from 'react';
import { addDays, formatDate, today } from '../lib/dates';
import { restingKcal } from '../lib/nutrition';
import { formatWeight, fromUnit, round, toUnit } from '../lib/units';
import { NEEDED, observedTdee, weeklyChange, weightTrend } from '../lib/weight';
import { data, logWeight, removeWeight, setProfile, useData, useUnit } from '../state/data';
import { openTab, toast } from '../state/ui';
import { LineChart } from './charts/LineChart';
import { CloseIcon } from './ui';

const signed = (kg: number, text: string) => `${kg > 0 ? '+' : kg < 0 ? '−' : ''}${text}`;

/** One number a day. The field shows the last weigh-in until you type. */
export function WeighIn() {
  const unit = useUnit();
  const weights = useData((s) => s.weights);
  const done = weights.find((w) => w.date === today());
  const last = weights.at(-1);
  const show = (kg: number) => String(round(toUnit(kg, unit), 1));
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const trend = useMemo(() => weightTrend(weights), [weights]);
  const change = weeklyChange(trend);
  const now = trend.at(-1)?.trend;
  const profileKg = useData((s) => s.profile.weightKg);
  const drifted = now !== undefined && Math.abs(now - profileKg) >= 1 && now >= 30 && now <= 300;
  const useTrend = () => {
    const before = data.get().profile;
    setProfile({ weightKg: round(now!, 1) });
    toast(`Your details now say ${formatWeight(round(now!, 1), unit)}`, () => data.set({ profile: before }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const kg = fromUnit(Number(text), unit);
    if (!text || !Number.isFinite(kg) || kg < 30 || kg > 300) return setError(`Enter your weight in ${unit}.`);
    const before = data.get().weights;
    logWeight(kg);
    setText('');
    toast(`${formatWeight(round(kg, 2), unit)} logged for today`, () => data.set({ weights: before }));
  };

  return (
    <section className="panel p-5 md:p-7" aria-label="Morning weight">
      <h2 className="text-lg font-semibold">Morning weight</h2>
      <form onSubmit={submit} noValidate className="mt-3 flex gap-2">
        <label className="min-w-0 flex-1"><span className="sr-only">Today’s weight in {unit}</span><input inputMode="decimal" autoComplete="off" value={text} placeholder={done ? show(done.kg) : last ? show(last.kg) : unit} onChange={(e) => { setError(''); setText(e.target.value.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 6)); }} className="field num h-12 w-full px-3 text-lg placeholder:text-muted" /></label>
        <button type="submit" className="pill pill-white min-h-12">{done ? 'Change' : 'Log'} {unit}</button>
      </form>
      <p role="alert" className="text-sm text-coral-text">{error}</p>
      {trend.length > 0 ? (
        <p className="mt-2 text-sm text-muted">Trend <span className="num font-medium text-ink">{formatWeight(round(trend.at(-1)!.trend, 1), unit)}</span>{change !== null && <>, <span className="num text-ink">{signed(round(change, 2), formatWeight(round(Math.abs(change), 2), unit))}</span> a week</>}. <button type="button" className="font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => openTab('progress')}>See the chart</button></p>
      ) : <p className="mt-2 text-sm text-muted">Weigh in after you wake up, before you eat. The trend smooths out day-to-day water.</p>}
      {drifted && <p className="mt-2 text-sm text-muted">Your target still uses <span className="num text-ink">{formatWeight(round(profileKg, 1), unit)}</span>. <button type="button" className="font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={useTrend}>Use the trend</button></p>}
    </section>
  );
}

/** Maintenance worked out from your own logs, offered as a replacement for the formula. */
export function ObservedTdee() {
  const profile = useData((s) => s.profile);
  const weights = useData((s) => s.weights);
  const foodLog = useData((s) => s.foodLog);
  const unit = useUnit();
  const resting = restingKcal(profile);
  const o = useMemo(() => observedTdee(weights, foodLog, resting, today()), [weights, foodLog, resting]);
  const formula = Math.round(resting * profile.activity);
  const number = (n: number) => Math.round(n).toLocaleString('en-US');
  const offer = o.ready ? Math.round(o.tdee / 10) * 10 : 0;
  const use = (maintenance: number | undefined) => {
    const before = data.get().profile;
    setProfile({ maintenance });
    toast(maintenance ? `Target now uses ${number(maintenance)} kcal maintenance` : 'Back to the formula', () => data.set({ profile: before }));
  };
  if (!weights.length && !profile.maintenance) return null;
  return (
    <section className="panel p-5 md:p-7" aria-label="Observed TDEE">
      <h2 className="text-lg font-semibold">Observed TDEE</h2>
      {o.ready ? (
        <>
          <p className="num mt-2 text-4xl leading-tight font-medium">{number(o.tdee)}<span className="ml-1.5 text-base text-muted">kcal a day</span></p>
          <p className="mt-1 text-sm text-muted">You ate <span className="num text-ink">{number(o.intake)}</span> a day on average while your trend moved <span className="num text-ink">{signed(round(o.kgPerWeek, 2), formatWeight(round(Math.abs(o.kgPerWeek), 2), unit))}</span> a week, from {formatDate(o.from)} to {formatDate(o.to)}. The formula says <span className="num text-ink">{number(formula)}</span>.</p>
          {o.believable ? (
            <p className="mt-2 text-sm text-muted">Give or take about <span className="num text-ink">{number(Math.max(100, Math.ceil(o.margin / 50) * 50))}</span>, judging by how much your scale jumps around. {o.days < 24 && 'It gets sharper up to 28 days. '}Early in a diet you also lose water, which makes it read high.</p>
          ) : <p className="mt-3 rounded-xl bg-raised p-3 text-sm text-amber">This is outside the normal range, so some meals or weigh-ins are probably missing. Keep logging before you use it.</p>}
          {o.believable && offer !== profile.maintenance && <button type="button" className="pill pill-white mt-3" onClick={() => use(offer)}>Use {number(offer)} for my target</button>}
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted"><span className="num text-ink">{o.days} of {NEEDED}</span> days with both a weigh-in and a full food log. After {NEEDED}, this shows what your body really burns.</p>
          <div className="mt-3 h-1 rounded-full bg-raised"><div className="h-full rounded-full bg-green" style={{ width: `${(o.days / NEEDED) * 100}%` }} /></div>
        </>
      )}
      {profile.maintenance && <p className="mt-3 text-sm text-muted">Your target uses <span className="num text-ink">{number(profile.maintenance)}</span> kcal maintenance from your logs. <button type="button" className="font-medium text-ink underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => use(undefined)}>Go back to the formula</button></p>}
    </section>
  );
}

const SHOWN_DAYS = 90;
export function WeightChart() {
  const unit = useUnit();
  const weights = useData((s) => s.weights);
  const trend = useMemo(() => weightTrend(weights), [weights]);
  const from = addDays(today(), -SHOWN_DAYS);
  const points = trend.filter((p) => p.date >= from);
  const change = weeklyChange(trend);
  const [open, setOpen] = useState(false);
  if (!points.length) return null;
  return (
    <section className="panel mt-4 min-w-0 p-5" aria-label="Body weight">
      <h2 className="text-lg font-semibold">Body weight</h2>
      <p className="text-sm text-muted">The line is the trend. Gray dots are single weigh-ins.</p>
      <p className="mt-4 mb-2 flex flex-wrap items-baseline gap-x-3"><span className="num text-4xl font-medium">{formatWeight(round(trend.at(-1)!.trend, 1), unit)}</span>{change !== null && <span className="text-sm text-muted"><span className="num font-medium text-ink">{signed(round(change, 2), formatWeight(round(Math.abs(change), 2), unit))}</span> a week</span>}</p>
      <LineChart key={unit} name="Body weight trend" unit={unit} points={points.map((p) => ({ label: formatDate(p.date), value: toUnit(p.trend, unit), detail: p.kg === undefined ? 'No weigh-in' : `Scale ${formatWeight(round(p.kg, 1), unit)}`, ...(p.kg !== undefined && { raw: toUnit(p.kg, unit) }) }))} />
      <button type="button" className="mt-2 min-h-10 text-sm font-medium text-muted hover:text-ink" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide weigh-ins' : 'Show weigh-ins'}</button>
      {open && (
        <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {[...weights].reverse().slice(0, 60).map((w) => <li key={w.date} className="flex items-center gap-3 border-t border-line py-1 text-sm"><span className="num flex-1 text-muted">{formatDate(w.date)}</span><span className="num">{formatWeight(round(w.kg, 1), unit)}</span><button type="button" aria-label={`Delete weigh-in on ${formatDate(w.date)}`} onClick={() => { const before = data.get().weights; removeWeight(w.date); toast('Weigh-in deleted', () => data.set({ weights: before })); }} className="grid size-10 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"><CloseIcon /></button></li>)}
        </ul>
      )}
    </section>
  );
}
