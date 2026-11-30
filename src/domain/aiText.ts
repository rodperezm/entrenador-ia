import type { CycleInfo } from './cycle';
import { lastSessionOf } from './progression';
import type { DayPlan, Exercise, WorkoutSession } from './schema';
import { weightLabel } from './sides';

// Los textos de la IA solo se muestran en lo que no se puede inventar. El banco de pruebas mostró que
// la IA describe mal el pasado («completaste 10 con esfuerzo 8» de un ejercicio que nunca hizo, «una
// serie menos» cuando sube, «llegas con energía» sin saberlo), y una regla en las instrucciones no
// bastó. La app ya muestra lo que hiciste y lo que toca con los datos reales; de la IA se quedan la
// técnica y el propósito.

const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Frases que afirman algo del pasado, de un cambio o de cómo llega la persona.
const CLAIM =
  /\b(ultima vez|la vez anterior|vez pasada|semana pasada|semana anterior|(lunes|martes|miercoles|jueves|viernes|sabado|domingo) pasado|hiciste|completaste|lograste|marcaste|reportaste|registraste|anotaste|mantenemos|mantienes|mantengo|mantiene|repetimos|repites|subimos|sumamos|bajamos|quitamos|agregamos|una serie (mas|menos)|la mitad|igual que antes|como antes|te costo|te quedo|te parecio|llegas|vienes|te sientes|confirm(ar|as|es|a|e)? tu tecnica)\b/;

const sentences = (t: string) =>
  t
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

const keep = (t: string | null | undefined, ok: (sentence: string) => boolean) => {
  if (!t) return null;
  const kept = sentences(t).filter(ok);
  return kept.length ? kept.join(' ') : null;
};

// Nota de un ejercicio: solo las frases de técnica o propósito.
export const withoutClaims = (t: string | null | undefined) => keep(t, (s) => !CLAIM.test(fold(s)));

// Semana del ciclo nombrada en el resumen: tiene que ser la de verdad.
const WEEK_WORDS: [RegExp, CycleInfo['week']][] = [
  [/introductori/, 1],
  [/maxima intensidad/, 3],
  [/descarga/, 4],
];

// Resumen de la semana: sin afirmaciones del pasado, sin ejercicios que no están en la semana y sin
// nombrar otra semana o ciclo que el real.
export function cleanSummary(summary: string, days: DayPlan[], exercises: Exercise[], cycle: CycleInfo) {
  const inPlan = new Set(days.flatMap((d) => d.blocks.flatMap((b) => b.slots.map((s) => s.exerciseId))));
  const absent = exercises.filter((e) => !inPlan.has(e.id)).map((e) => fold(e.name.es));
  const ok = (s: string) => {
    const f = fold(s);
    if (CLAIM.test(f)) return false;
    if (absent.some((name) => f.includes(name))) return false;
    const week = f.match(/\bsemana (\d)\b/);
    if (week && Number(week[1]) !== cycle.week) return false;
    const block = f.match(/\bciclo (\d)\b/);
    if (block && Number(block[1]) !== cycle.block) return false;
    return !WEEK_WORDS.some(([re, w]) => re.test(f) && w !== cycle.week);
  };
  return keep(summary, ok) ?? '';
}

// Lo que hizo la última vez, con los datos registrados: reemplaza lo que la IA decía del pasado.
export function lastTimeNote(e: Exercise, history: WorkoutSession[]): string | null {
  const logs = lastSessionOf(e.id, history)?.logs.filter((l) => !l.format) ?? [];
  if (!logs.length) return null;
  const reps = Math.max(...logs.map((l) => l.repsDone ?? l.targetReps ?? 0));
  const sec = Math.max(...logs.map((l) => l.durationSec ?? 0));
  const kg = Math.max(...logs.map((l) => l.weightKg ?? 0));
  const rpes = logs.map((l) => l.rpe).filter((v): v is number => v != null);
  const effort = rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 2) / 2 : null;
  const work = reps ? `${reps}` : sec ? `${sec} s` : null;
  if (!work) return null;
  return (
    `La última vez: ${logs.length} × ${work}` +
    (kg ? ` · ${weightLabel(e.id, kg)}` : '') +
    (effort != null ? `, esfuerzo ${String(effort).replace('.', ',')}` : '') +
    '.'
  );
}
