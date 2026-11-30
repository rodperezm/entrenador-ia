import { EXERCISES } from '@/data/exercises.seed';
import { generateDayByRules } from '@/domain/generator';
import { trainingStamp } from '@/domain/profileStamp';
import type { DayConfig, DayOfWeek, LocalProfile, StoredWeekPlan, WorkoutSession } from '@/domain/schema';
import { dayConfigHash, dayDate, DAYS } from '@/domain/week';

// Otro deporte (o cualquier cambio de un día) puede cambiar también los días vecinos: sin piernas el
// día antes del pádel, por ejemplo. Los días que estaban al día y quedaron desactualizados por este
// cambio, de hoy en adelante, los rehacen las reglas al tiro, sin gastar IA. Sin nada que rehacer: null.
export function withNeighborsRebuilt(input: {
  base: StoredWeekPlan;
  day: DayOfWeek; // el día que se cambió (ya armado aparte)
  week: { days: DayConfig[] }; // la semana antes del cambio
  nextWeek: { days: DayConfig[] };
  profile: LocalProfile;
  sessions: WorkoutSession[];
  now: Date;
}): StoredWeekPlan | null {
  const { base, day, week, nextWeek, profile, sessions, now } = input;
  const stamp = trainingStamp(profile);
  const hashes = base.dayHashes ?? {};
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const touched = nextWeek.days.filter((d) => {
    const before = week.days.find((w) => w.day === d.day);
    return (
      d.day !== day &&
      d.active &&
      !!before &&
      base.days.some((p) => p.day === d.day) &&
      dayDate(d.day, now).getTime() >= todayStart &&
      hashes[d.day] === dayConfigHash(before, stamp, week) &&
      hashes[d.day] !== dayConfigHash(d, stamp, nextWeek)
    );
  });
  if (!touched.length) return null;
  const order = (d: DayOfWeek) => DAYS.findIndex((x) => x.id === d);
  let days = base.days;
  const newHashes = { ...hashes };
  for (const d of touched) {
    const others = days.filter((p) => p.day !== d.day);
    const rebuilt = generateDayByRules(d, others, profile, EXERCISES, sessions, now.getTime(), [], nextWeek.days);
    days = [...others, rebuilt].sort((a, b) => order(a.day) - order(b.day));
    newHashes[d.day] = dayConfigHash(d, stamp, nextWeek);
  }
  return { ...base, days, dayHashes: newHashes };
}
