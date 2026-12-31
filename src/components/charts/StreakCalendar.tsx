import { DAYS } from '../../data/types';
import { addDays, formatDate, today, weekStart } from '../../lib/dates';

/** One column per week. Filled squares are days with a logged session. */
export function StreakCalendar({ trained, weeks }: { trained: Map<string, string>; weeks: number }) {
  const now = today();
  const first = addDays(weekStart(now), -7 * (weeks - 1));
  const columns = Array.from({ length: weeks }, (_, w) => DAYS.map((_, d) => addDays(first, w * 7 + d)));
  return (
    <div className="flex gap-2">
      <div className="grid grid-rows-7 gap-1 pt-5 text-xs text-muted" aria-hidden="true">{DAYS.map((d, i) => <span key={d} className="flex items-center leading-none">{i % 2 === 0 ? d : ''}</span>)}</div>
      <div role="img" aria-label={`${trained.size} training days in the log. Last ${weeks} weeks shown.`} className="grid flex-1 grid-flow-col gap-1" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {columns.map((days, w) => {
          const month = formatDate(days[0]!, { month: 'short' });
          const isNew = w === 0 ? false : month !== formatDate(columns[w - 1]![0]!, { month: 'short' });
          return (
            <div key={days[0]} className="grid gap-1" style={{ gridTemplateRows: '1rem repeat(7, auto)' }}>
              <span className="overflow-visible text-xs leading-none whitespace-nowrap text-muted">{isNew && month}</span>
              {days.map((d) => {
                const title = trained.get(d);
                return <span key={d} title={`${formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${title ?? 'no session'}`} className={`aspect-square w-full rounded-[4px] ${title ? 'bg-coral' : d > now ? 'border border-line' : 'bg-raised'} ${d === now ? 'outline-1 outline-offset-1 outline-ink' : ''}`} />;
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
