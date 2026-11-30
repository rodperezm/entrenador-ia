import type { DayConfig, DayOfWeek, GeneratedWeekPlan, StoredWeekPlan, WorkoutSession } from '@/domain/schema';
import { dayDate, DAYS } from '@/domain/week';

// Días de la semana que aún faltan: activos, de hoy en adelante y sin entrenar todavía.
export function remainingDays(days: DayConfig[], sessions: WorkoutSession[], now = new Date()): DayOfWeek[] {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const trainedToday = sessions.some((s) => new Date(s.finishedAt).toDateString() === now.toDateString());
  return days
    .filter((d) => d.active)
    .map((d) => d.day)
    .filter((day) => {
      const t = dayDate(day, now).getTime();
      return t > todayStart || (t === todayStart && !trainedToday);
    });
}

// Junta la semana guardada con lo que reajustó la IA: los días que faltan se reemplazan (con su huella
// al día) y los que ya pasaron quedan igual, para no cambiar lo que ya entrenó.
export function mergeReadjusted(
  plan: StoredWeekPlan,
  readjusted: GeneratedWeekPlan,
  remaining: DayOfWeek[],
  hashOf: (day: DayOfWeek) => string,
): StoredWeekPlan {
  const order = (d: DayOfWeek) => DAYS.findIndex((x) => x.id === d);
  const fresh = readjusted.days.filter((d) => remaining.includes(d.day));
  const kept = plan.days.filter((d) => !fresh.some((f) => f.day === d.day));
  const hashes = { ...(plan.dayHashes ?? {}) };
  for (const d of fresh) hashes[d.day] = hashOf(d.day);
  return {
    ...plan,
    days: [...kept, ...fresh].sort((a, b) => order(a.day) - order(b.day)),
    summary: readjusted.summary,
    generator: 'llm',
    dayHashes: hashes,
  };
}
