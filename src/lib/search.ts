import { EQUIPMENT_LABEL, EXERCISES } from '../data/exercises';
import { MEALS } from '../data/meals';
import { MUSCLES, muscleById } from '../data/muscles';

export type SearchHit =
  | { kind: 'exercise'; id: string; title: string; detail: string }
  | { kind: 'muscle'; id: string; title: string; detail: string }
  | { kind: 'meal'; id: string; title: string; detail: string };

const INDEX: { hit: SearchHit; terms: string }[] = [
  ...EXERCISES.map((x) => ({
    hit: { kind: 'exercise' as const, id: x.id, title: x.name, detail: `${muscleById[x.muscle].name}, ${EQUIPMENT_LABEL[x.equipment].toLowerCase()}` },
    terms: `${x.region} ${x.secondary.map((m) => muscleById[m].name).join(' ')}`,
  })),
  ...MUSCLES.map((m) => ({ hit: { kind: 'muscle' as const, id: m.id, title: m.name, detail: 'Muscle' }, terms: m.job })),
  ...MEALS.map((m) => ({ hit: { kind: 'meal' as const, id: m.id, title: m.name, detail: 'Meal' }, terms: m.tags.join(' ') })),
];

const ALIASES: Record<string, string> = { rdl: 'romanian', ohp: 'overhead press', bb: 'barbell', db: 'dumbbell', pec: 'chest', pecs: 'chest', traps: 'traps', abs: 'abs', delt: 'delts' };
const normalize = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[-/&,]/g, ' ').replace(/\s+/g, ' ').trim();

function scoreWord(word: string, title: string, rest: string): number {
  if (title.startsWith(word)) return 12;
  if (title.includes(` ${word}`)) return 9;
  if (title.includes(word)) return 5;
  if (` ${rest}`.includes(` ${word}`)) return 3;
  return 0;
}

/** Every word must match. Exercise names outrank muscles and helper muscles. */
export function search(query: string, limit = 30): SearchHit[] {
  const words = normalize(query).split(' ').filter(Boolean).flatMap((w) => (ALIASES[w] ?? w).split(' '));
  if (!words.length) return [];
  return INDEX.map(({ hit, terms }) => {
    const title = normalize(hit.title);
    const rest = normalize(`${hit.detail} ${terms}`);
    const scores = words.map((w) => scoreWord(w, title, rest));
    return { hit, score: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0) + (title === words.join(' ') ? 10 : 0) - title.length / 100 };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.hit);
}
