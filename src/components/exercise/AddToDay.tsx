import { exerciseById } from '../../data/exercises';
import { DAYS, type Day } from '../../data/types';
import { addToDay, removeItem, data, useData } from '../../state/data';
import { toast } from '../../state/ui';

const FULL: Record<Day, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

export function addWithToast(day: Day, exerciseId: string) {
  addToDay(day, exerciseId);
  const added = data.get().plan[day].items.at(-1);
  toast(`${exerciseById.get(exerciseId)?.name} added to ${FULL[day]}`, () => added && removeItem(day, added.uid));
}

/** One tap per day. Days that already hold the exercise are marked. */
export function AddToDay({ exerciseId, onDone }: { exerciseId: string; onDone?: () => void }) {
  const plan = useData((s) => s.plan);
  return (
    <div role="group" aria-label="Add to a day" className="grid grid-cols-7 gap-1">
      {DAYS.map((d) => {
        const has = plan[d].items.some((i) => i.exerciseId === exerciseId);
        return (
          <button
            key={d}
            type="button"
            aria-label={`Add to ${FULL[d]}${has ? ', already there' : ''}`}
            onClick={() => {
              addWithToast(d, exerciseId);
              onDone?.();
            }}
            className={`min-h-11 rounded-lg border text-sm font-medium ${has ? 'border-green text-green' : 'border-edge hover:border-ink'}`}
          >
            {d}
          </button>
        );
      })}
    </div>
  );
}
