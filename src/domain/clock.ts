// Fecha con que se arma una semana. Casi siempre es la del teléfono. Al armar la semana siguiente el
// domingo en la noche, todo el cálculo (ciclo, descarga, deportes de esa semana, zonas, huellas de los
// días) se hace como si ya fuera el lunes que viene: así sale igual que si se armara el lunes.
//
// Las funciones de dominio usan `clockDate()` / `clockNow()` como fecha por defecto. `planningAt` cambia
// esa fecha solo mientras corre la función que recibe, que debe ser sincrónica (JavaScript no deja que
// otra cosa corra en medio), así que las pantallas nunca ven la fecha cambiada.

let override: number | null = null;

export const clockNow = () => override ?? Date.now();
export const clockDate = () => new Date(clockNow());

export function planningAt<T>(at: Date, fn: () => T): T {
  const previous = override;
  override = at.getTime();
  try {
    const result = fn();
    if (result && typeof (result as { then?: unknown }).then === 'function') {
      throw new Error('planningAt solo acepta funciones sincrónicas');
    }
    return result;
  } finally {
    override = previous;
  }
}
