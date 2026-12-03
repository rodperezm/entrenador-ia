// Cuántas semanas con IA le quedan a la persona esta semana, y cómo se le dice. El número lo lleva el
// servidor (función `ai_quota`, migraciones 0003 y 0013); aquí solo se interpreta.

export type AiQuota = { used: number; limit: number | null; unlimited: boolean };

/** Semanas con IA que quedan; null si no tiene límite. */
export function quotaLeft(q: AiQuota): number | null {
  if (q.unlimited || q.limit == null) return null;
  return Math.max(0, q.limit - q.used);
}

/** El texto bajo el botón; null si no hay nada que decir (sin límite, o no se pudo consultar). */
export function quotaNote(q: AiQuota | null): string | null {
  if (!q) return null;
  const left = quotaLeft(q);
  if (left == null) return null;
  if (q.limit === 0) return 'Tu plan no incluye semanas con IA: la app arma tu semana con sus reglas.';
  if (left === 0) {
    return 'Ya usaste tus semanas con IA de esta semana. El domingo desde las 21:00 podrás armar la siguiente.';
  }
  return left === 1 ? 'Te queda 1 semana con IA esta semana.' : `Te quedan ${left} semanas con IA esta semana.`;
}
