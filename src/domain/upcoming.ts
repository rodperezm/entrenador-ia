import type { StoredWeekPlan, UpcomingWeekPlan } from './schema';
import { mondayKey } from './week';

// La semana siguiente se arma desde el domingo en la noche (ver canArmUpcoming) y espera dentro de la
// semana guardada, en `upcoming`, sin tocar la semana en curso ni la sesión del domingo. El lunes pasa
// a ser la semana vigente.

// La semana que viene ya armada, si es para el lunes de `monday`.
export const upcomingFor = (plan: StoredWeekPlan | null, monday: Date) =>
  plan?.upcoming && plan.upcoming.forWeek === mondayKey(monday) ? plan.upcoming : null;

// Si ya llegó su semana, la que esperaba pasa a ser la vigente. Devuelve el mismo objeto si no cambia.
export function promoteUpcoming(plan: StoredWeekPlan | null, now = new Date()): StoredWeekPlan | null {
  if (!plan?.upcoming || plan.upcoming.forWeek > mondayKey(now)) return plan;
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
