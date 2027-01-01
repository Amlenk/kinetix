import { useMemo, useState } from 'react';
import { BarChart } from '../components/charts/BarChart';
import { LineChart } from '../components/charts/LineChart';
import { StreakCalendar } from '../components/charts/StreakCalendar';
import { WeightChart } from '../components/WeighIn';
import { CloseIcon, ConfirmButton, PageTitle, Toggle, useWidth } from '../components/ui';
import { exerciseById } from '../data/exercises';
import type { Session } from '../data/types';
import { formatDate } from '../lib/dates';
import { byDate, e1rmHistory, tonnage, weeklyTonnage, weekStreak } from '../lib/training';
import { formatWeight, formatWhole, round, toUnit } from '../lib/units';
import { clearSessions, data, loadDemo, removeDemo, removeSession, useData, useUnit } from '../state/data';
import { openTab, toast } from '../state/ui';

export function Progress() {
  const sessions = useData((s) => s.sessions);
  const hasDemo = sessions.some((s) => s.demo);
  const clear = () => {
    const before = data.get().sessions;
    clearSessions();
    toast('Log cleared', () => data.set({ sessions: before }));
  };
  return (
    <div className="page">
      <PageTitle title="Progress" actions={<>
        <Toggle label="Load demo data" on={hasDemo} onChange={(on) => (on ? loadDemo() : removeDemo())} />
        {sessions.length > 0 && <ConfirmButton confirm="Clear every session" onConfirm={clear}>Clear and start fresh</ConfirmButton>}
      </>}>
        {hasDemo ? 'Sample sessions are showing. Turn off demo data to see only your own.' : 'Everything here comes from workouts you finish in My Week.'}
      </PageTitle>
      {sessions.length === 0 ? (
        <div className="panel mt-8 px-6 py-14 text-center">
          <h2 className="text-2xl font-semibold">No sessions yet</h2>
          <p className="mx-auto mt-2 max-w-md text-muted">Finish a workout and your estimated maxes, weekly load and streak appear here. Or look around with sample data first.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2"><button type="button" className="pill pill-white" onClick={() => openTab('week')}>Go to My Week</button><button type="button" className="pill pill-line" onClick={loadDemo}>Load demo data</button></div>
        </div>
      ) : <Dashboard sessions={sessions} />}
      <WeightChart />
    </div>
  );
}

const WEEKS = 12;

function Dashboard({ sessions }: { sessions: Session[] }) {
  const unit = useUnit();
  const lifts = useMemo(() => {
    const ids = new Set(sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)));
    return [...ids]
      .map((id) => ({ id, name: exerciseById.get(id)!.name, timed: exerciseById.get(id)!.timed, history: e1rmHistory(sessions, id) }))
      .filter((l) => l.history.length > 0 && !l.timed)
      .sort((a, b) => b.history.length - a.history.length || b.history.at(-1)!.value - a.history.at(-1)!.value);
  }, [sessions]);
  const [chosen, setChosen] = useState<string | null>(null);
  // Open on a main barbell lift when there is one.
  const main = lifts.find((l) => exerciseById.get(l.id)!.compound && exerciseById.get(l.id)!.equipment === 'barbell');
  const lift = lifts.find((l) => l.id === chosen) ?? main ?? lifts[0];
  const weeks = useMemo(() => weeklyTonnage(sessions, WEEKS), [sessions]);
  const streak = useMemo(() => weekStreak(sessions), [sessions]);
  const trained = useMemo(() => new Map(sessions.map((s) => [s.date, s.title])), [sessions]);
  const [calendar, width] = useWidth<HTMLDivElement>();
  const recent = byDate(sessions).reverse();
  const [all, setAll] = useState(false);
  const first = lift?.history[0];
  const last = lift?.history.at(-1);

  return (
    <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-5">
      <section className="panel min-w-0 p-5 lg:col-span-3" aria-label="Estimated one-rep max">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Estimated one-rep max</h2>
            <p className="text-sm text-muted">Best set each day, by the Epley formula</p>
          </div>
          {lift && <select aria-label="Exercise" value={lift.id} onChange={(e) => setChosen(e.target.value)} className="field max-w-full px-3">{lifts.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
        </div>
        {lift && first && last ? (
          <>
            <p className="mt-4 mb-2 flex flex-wrap items-baseline gap-x-3"><span className="num text-4xl font-medium">{formatWeight(round(last.value, 1), unit)}</span>{lift.history.length > 1 && <span className="text-sm text-muted"><span className={`num font-medium ${last.value >= first.value ? 'text-green' : 'text-amber'}`}>{last.value >= first.value ? '+' : '−'}{formatWeight(round(Math.abs(last.value - first.value), 1), unit)}</span> since {formatDate(first.date)}</span>}</p>
            <LineChart key={lift.id + unit} name={`${lift.name} estimated max`} unit={unit} points={lift.history.map((p) => ({ label: formatDate(p.date), value: toUnit(p.value, unit), detail: `${formatWeight(p.set.kg, unit)} × ${p.set.reps}` }))} />
          </>
        ) : <p className="py-10 text-muted">Log a set with some weight on it to start this chart.</p>}
      </section>

      <section className="panel min-w-0 p-5 lg:col-span-2" aria-label="Streak">
        <h2 className="text-lg font-semibold">Streak</h2>
        <p className="mt-4 mb-4 flex items-baseline gap-3"><span className="num text-4xl font-medium">{streak}</span><span className="text-sm text-muted">{streak === 1 ? 'week' : 'weeks'} in a row with a session. <span className="num">{sessions.length}</span> logged in all.</span></p>
        <div ref={calendar}><StreakCalendar trained={trained} weeks={width > 560 ? 26 : 14} /></div>
      </section>

      <section className="panel min-w-0 p-5 lg:col-span-3" aria-label="Weekly volume load">
        <h2 className="text-lg font-semibold">Weekly volume load</h2>
        <p className="mb-4 text-sm text-muted">Weight × reps across every set. Bodyweight counts only what you add.</p>
        <BarChart name="Weekly volume load" bars={weeks.map((w) => ({ label: formatDate(w.week), value: toUnit(w.kg, unit), detail: formatWhole(w.kg, unit) }))} />
      </section>

      <section className="panel min-w-0 p-5 lg:col-span-2" aria-label="Best lifts">
        <h2 className="text-lg font-semibold">Best lifts</h2>
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-muted"><tr><th className="pb-2 font-normal">Exercise</th><th className="pb-2 text-right font-normal">Best set</th><th className="pb-2 pl-3 text-right font-normal">Est. max</th></tr></thead>
          <tbody>
            {lifts.map((l) => ({ ...l, top: l.history.reduce((a, b) => (b.value > a.value ? b : a)) })).sort((a, b) => b.top.value - a.top.value).slice(0, 7).map((l) => (
              <tr key={l.id} className="border-t border-line">
                <th scope="row" className="py-1 text-left font-medium"><button type="button" className="min-h-9 text-left hover:text-coral-text" onClick={() => setChosen(l.id)}>{l.name}</button></th>
                <td className="num py-1 text-right whitespace-nowrap text-muted">{formatWeight(l.top.set.kg, unit)} × {l.top.set.reps}</td>
                <td className="num py-1 pl-3 text-right font-medium whitespace-nowrap">{Math.round(toUnit(l.top.value, unit))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel p-5 lg:col-span-5" aria-label="Session log">
        <h2 className="text-lg font-semibold">Session log</h2>
        <ul className="mt-2">
          {recent.slice(0, all ? undefined : 6).map((s) => (
            <li key={s.id} className="flex items-center gap-4 border-t border-line py-2.5">
              <span className="num w-16 shrink-0 text-sm text-muted">{formatDate(s.date)}</span>
              <span className="min-w-0 flex-1"><span className="font-medium">{s.title}</span>{s.demo && <span className="ml-2 rounded bg-raised px-1.5 py-0.5 text-xs text-muted">Demo</span>}<span className="block truncate text-sm text-muted">{s.entries.map((e) => exerciseById.get(e.exerciseId)?.name).join(', ')}</span></span>
              <span className="num hidden text-right text-sm sm:block">{Math.round(s.seconds / 60)} min</span>
              <span className="num w-24 text-right text-sm">{formatWhole(tonnage(s), unit)}</span>
              <button type="button" aria-label={`Delete ${s.title} on ${formatDate(s.date)}`} onClick={() => { const before = data.get().sessions; removeSession(s.id); toast('Session deleted', () => data.set({ sessions: before })); }} className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink"><CloseIcon /></button>
            </li>
          ))}
        </ul>
        {recent.length > 6 && <button type="button" className="pill pill-line mt-3" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${recent.length}`}</button>}
      </section>
    </div>
  );
}
