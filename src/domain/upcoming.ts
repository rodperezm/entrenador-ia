import type { StoredWeekPlan, UpcomingWeekPlan } from './schema';
import { mondayKey, planWeekKey } from './week';

// La semana siguiente se arma desde el domingo en la noche (ver canArmUpcoming). Desde la 1.34.0 pasa a
// ser la vigente apenas está lista: la semana anterior terminó y ya no se muestra (ver aheadMonday).
// Hasta la 1.33.0 esperaba guardada en `upcoming` hasta el lunes; lo guardado así se pasa a vigente al
// cargarlo.

// La semana que viene ya armada, si es para el lunes de `monday`: la vigente si ya pasó a serlo, o la
// que espera en `upcoming` (guardada por una versión anterior).
export function upcomingFor(plan: StoredWeekPlan | null, monday: Date) {
  const key = mondayKey(monday);
  if (plan?.upcoming?.forWeek === key) return plan.upcoming;
  return plan?.forWeek && planWeekKey(plan) === key ? plan : null;
}

// La semana que esperaba pasa a ser la vigente. Devuelve el mismo objeto si no cambia. `_now` queda
// por compatibilidad: ya no se espera al lunes.
export function promoteUpcoming(plan: StoredWeekPlan | null, _now?: Date): StoredWeekPlan | null {
  if (!plan?.upcoming) return plan;
  return { ...plan.upcoming, ...(plan.plannedByWeek ? { plannedByWeek: plan.plannedByWeek } : {}) };
}

// Guarda la semana siguiente sin tocar la vigente. Sin semana guardada, queda una vacía y antigua
// (como si la anterior fuera de otra semana): la app sigue igual que antes hasta el lunes.
export function withUpcoming(plan: StoredWeekPlan | null, upcoming: UpcomingWeekPlan): StoredWeekPlan {
  const base: StoredWeekPlan = plan ?? {
    days: [],
    summary: '',
    generatedAt: new Date(0).toISOString(),
    generator: 'rules',
    configHash: '',
  };
  return { ...base, upcoming };
}

// Al guardar la semana vigente se conserva la que espera, salvo que ya le haya llegado su semana.
export const keepUpcoming = (current: StoredWeekPlan | null, now = new Date()) =>
  current?.upcoming && current.upcoming.forWeek > mondayKey(now) ? { upcoming: current.upcoming } : {};
