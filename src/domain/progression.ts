import { WEAK_SIDE_LABEL, weakSideCue } from './balance';
import { clockNow } from './clock';
import { effortKind } from './effort';
import { weightsFor } from './filter';
import { evenAlternatingReps } from './sides';
import { MAIN_MAX_SETS } from './timeBudget';
import {
  type Exercise,
  type ExerciseSlot,
  type LocalProfile,
  painOf,
  type SetLog,
  type WorkoutSession,
} from './schema';

// Progresión a partir del historial: doble progresión (primero repeticiones,
// luego la siguiente kettlebell que el usuario tenga; si el salto pasa del 20 %, antes
// una serie más y tempo lento). Con molestia leve se mantiene
// la carga; con dolor moderado o fuerte se baja.

const EASY_RPE = 8; // esfuerzo máximo para considerar que se puede progresar
const WANTED_MORE_RPE = 9; // con «Me quedé con ganas», hasta 1 repetición en reserva
const TOO_HARD_RPE = 9.5;
const TIME_STEP_SEC = 5;
export const BIG_JUMP = 1.2; // subir más de un 20 % de peso de una vez pide peldaños antes

// Le costó demasiado: esfuerzo 9,5 o más, no completó las repeticiones o bajó el peso planificado.
export const hardLog = (l: SetLog) =>
  (l.rpe != null && l.rpe >= TOO_HARD_RPE) ||
  (l.targetReps != null && l.repsDone != null && l.repsDone < l.targetReps) ||
  (l.plannedWeightKg != null && l.weightKg != null && l.weightKg < l.plannedWeightKg);

export function lastSessionOf(exerciseId: string, history: WorkoutSession[]) {
  for (const s of history) {
    // En HIIT y AMRAP cambian el peso y la fatiga; un día elegido por la persona y una semana de
    // descarga no cuentan para su progresión: de esas sesiones solo importa si hubo dolor o si le
    // costó demasiado (si la carga liviana ya fue mucho, la de antes no puede subir).
    const counts = !s.chosenByUser && !s.deload;
    const logs = s.sets.filter(
      (l) => l.exerciseId === exerciseId && ((!l.format && (counts || hardLog(l))) || painOf(l) > 0),
    );
    if (logs.length) return { session: s, logs };
  }
  return null;
}

const lastLogs = (exerciseId: string, history: WorkoutSession[]): SetLog[] =>
  lastSessionOf(exerciseId, history)?.logs ?? [];

// Sesiones seguidas, desde la más reciente, al tope de repeticiones con el mismo peso y esfuerzo controlado.
function topStreak(exerciseId: string, history: WorkoutSession[], weight: number | null, maxReps: number) {
  let streak = 0;
  for (const s of history) {
    if (s.chosenByUser || s.deload) continue;
    const logs = s.sets.filter((l) => l.exerciseId === exerciseId && !l.format);
    if (!logs.length) continue;
    const rpes = logs.map((l) => l.rpe).filter((v): v is number => v != null);
    const easy = !rpes.length || rpes.reduce((a, b) => a + b, 0) / rpes.length <= EASY_RPE;
    const atTop = logs.every((l) => (l.repsDone ?? 0) >= maxReps) && (logs[0].weightKg ?? null) === weight;
    if (!atTop || !easy) break;
    streak++;
  }
  return streak;
}

// La última vez que hizo el ejercicio dijo «Fue mucho» o «Con lo justo»: no se exige más.
// También cuenta si la última vez lo hizo modificado («No puedo hacerlo» → más fácil): no se sube la carga.
// Y si la última vez marcó que un lado le costó más: la carga espera al lado débil.
export const feltTooMuch = (exerciseId: string, history: WorkoutSession[]) => {
  const last = lastSessionOf(exerciseId, history);
  const session = last?.session;
  const weakMarked = !!last?.logs.some((l) => l.weakSide === 'left' || l.weakSide === 'right');
  return (
    session?.feeling === 'too_much' ||
    session?.feeling === 'tight' ||
    !!session?.modified?.includes(exerciseId) ||
    weakMarked
  );
};

// «Fue mucho» en las dos últimas sesiones: se baja una serie.
const tooMuchTwice = (history: WorkoutSession[]) =>
  history.length >= 2 && history.slice(0, 2).every((s) => s.feeling === 'too_much');

// Quedó muy pesado: sin repeticiones de reserva, sin completarlas o bajando el peso planificado.
export function wasTooHard(exerciseId: string, history: WorkoutSession[]) {
  const logs = lastLogs(exerciseId, history);
  const rpes = logs.map((l) => l.rpe).filter((v): v is number => v != null);
  const avgRpe = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : 0;
  return (
    avgRpe >= TOO_HARD_RPE ||
    logs.some((l) => l.targetReps != null && l.repsDone != null && l.repsDone < l.targetReps) ||
    logs.some((l) => l.plannedWeightKg != null && l.weightKg != null && l.weightKg < l.plannedWeightKg)
  );
}

// La última vez le costó más de lo que permite subir (esfuerzo promedio sobre 8, o sobre 9 si dijo
// «Me quedé con ganas»). Devuelve ese esfuerzo, o null si se puede subir. Lo usa la guardia de la IA.
export function effortBlocksRaise(exerciseId: string, history: WorkoutSession[]): number | null {
  const last = lastSessionOf(exerciseId, history);
  const rpes = (last?.logs ?? []).map((l) => l.rpe).filter((v): v is number => v != null);
  if (!last || !rpes.length) return null;
  const avg = rpes.reduce((a, b) => a + b, 0) / rpes.length;
  return avg > (last.session.feeling === 'wanted_more' ? WANTED_MORE_RPE : EASY_RPE) ? avg : null;
}

// Molestia leve repetida: tres sesiones seguidas con molestia en el mismo ejercicio ya no es
// casualidad. Se trata como dolor moderado (baja la carga) antes de que duela de verdad.
const MILD_STREAK = 3;
export function mildPainStreak(exerciseId: string, history: WorkoutSession[]) {
  const pains = history
    .map((s) => s.sets.filter((l) => l.exerciseId === exerciseId))
    .filter((logs) => logs.length > 0)
    .slice(0, MILD_STREAK)
    .map((logs) => Math.max(...logs.map(painOf)));
  return pains.length === MILD_STREAK && pains.every((p) => p >= 1);
}

const nextUp = (owned: number[], w: number) => owned.filter((x) => x > w).sort((a, b) => a - b)[0] ?? null;
const nextDown = (owned: number[], w: number) => owned.filter((x) => x < w).sort((a, b) => b - a)[0] ?? null;

export function progressSlot(
  slot: ExerciseSlot,
  e: Exercise,
  profile: LocalProfile,
  history: WorkoutSession[],
): ExerciseSlot {
  const last = lastSessionOf(e.id, history);
  if (!last) return slot;
  const { logs } = last;
  const feeling = last.session.feeling;

  const owned = weightsFor(e, profile);
  const lastWeight = logs.find((l) => l.weightKg != null)?.weightKg ?? slot.weightKg;
  const rpes = logs.map((l) => l.rpe).filter((v): v is number => v != null);
  const avgRpe = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;
  const range = e.prescription.repRange;

  const pain = Math.max(...logs.map(painOf));

  // Dolor moderado o fuerte: bajar la exigencia y avisarlo. (Con dolor fuerte el
  // generador además prefiere cambiar el ejercicio; si vuelve, llega aquí más suave.)
  const repeatedMild = pain === 1 && mildPainStreak(e.id, history);
  if (pain >= 2 || repeatedMild) {
    const lighter = lastWeight != null ? nextDown(owned, lastWeight) : null;
    return {
      ...slot,
      reps: range ? range.min : slot.reps,
      durationSec: slot.durationSec != null ? Math.max(10, slot.durationSec - TIME_STEP_SEC) : null,
      weightKg: lighter ?? (lastWeight != null ? Math.min(lastWeight, slot.weightKg ?? lastWeight) : slot.weightKg),
      rationale:
        pain === 3
          ? 'Más suave: la última vez marcaste dolor fuerte. Si se repite, consulta a un profesional.'
          : repeatedMild
            ? 'Bajamos la exigencia: marcaste una molestia leve tres veces seguidas. Si sigue, consulta a un profesional.'
            : 'Bajamos la exigencia: la última vez marcaste dolor moderado.',
    };
  }

  // Molestia leve: no subir, repetir la misma carga y vigilar.
  if (pain === 1) {
    return {
      ...slot,
      reps: slot.durationSec != null ? slot.reps : (logs[0].targetReps ?? slot.reps),
      weightKg: lastWeight,
      rationale: 'Mantenemos la carga: la última vez marcaste una molestia leve.',
    };
  }

  // Calentamiento, movilidad, equilibrio y elongación no progresan en carga: se mantienen.
  if (effortKind(e) === 'none') return slot;

  // Un lado le costó más la última vez: se repite igual hasta que el lado débil alcance al otro
  // (la progresión la marca el lado débil).
  const weakMark = logs.flatMap((l) => (l.weakSide && l.weakSide !== 'even' ? [l.weakSide] : [])).at(-1);
  if (weakMark) {
    return {
      ...slot,
      reps: slot.durationSec != null ? slot.reps : (logs[0].targetReps ?? slot.reps),
      durationSec: slot.durationSec,
      weightKg: lastWeight,
      rationale: `Mantenemos la carga: tu lado ${WEAK_SIDE_LABEL[weakMark]} te costó más. ${weakSideCue(weakMark)}`,
    };
  }

  // «Fue mucho»: la próxima vez no sube nada; dos veces seguidas, una serie menos.
  if (feeling === 'too_much') {
    const lastTarget = logs[0].targetReps ?? slot.reps;
    return {
      ...slot,
      sets: tooMuchTwice(history) ? Math.max(1, slot.sets - 1) : slot.sets,
      reps: slot.durationSec != null ? slot.reps : (lastTarget ?? slot.reps),
      durationSec:
        slot.durationSec != null ? Math.max(...logs.map((l) => l.durationSec ?? 0)) || slot.durationSec : null,
      weightKg: lastWeight,
      rationale: tooMuchTwice(history)
        ? 'Una serie menos: las dos últimas veces te pareció mucho.'
        : 'Mantenemos la carga: la última vez te pareció mucho.',
    };
  }

  // «Con lo justo»: lo terminó al límite. Se repite igual, sin quitar nada.
  if (feeling === 'tight') {
    return {
      ...slot,
      reps: slot.durationSec != null ? slot.reps : (logs[0].targetReps ?? slot.reps),
      weightKg: lastWeight,
      rationale: 'Mantenemos la carga: la última vez terminaste con lo justo.',
    };
  }

  // Lo hizo modificado («No puedo hacerlo» → más fácil): se repite igual hasta que lo haga completo.
  if (lastSessionOf(e.id, history)?.session.modified?.includes(e.id)) {
    return {
      ...slot,
      reps: slot.durationSec != null ? slot.reps : (logs[0].targetReps ?? slot.reps),
      weightKg: lastWeight,
      rationale: 'La última vez lo hiciste modificado: repítelo igual y, si puedes, intenta la versión completa.',
    };
  }

  const completed = logs.length >= slot.sets;
  // «Me quedé con ganas» permite subir aunque el esfuerzo marcado haya sido algo alto.
  const easy = avgRpe == null || avgRpe <= (feeling === 'wanted_more' ? WANTED_MORE_RPE : EASY_RPE);

  // Ejercicios por tiempo: +5 s si se completó con holgura.
  if (slot.durationSec != null) {
    const lastSec = Math.max(...logs.map((l) => l.durationSec ?? 0));
    if (completed && easy && lastSec >= slot.durationSec) {
      return {
        ...slot,
        durationSec: lastSec + TIME_STEP_SEC,
        rationale: `Subimos a ${lastSec + TIME_STEP_SEC} s: completaste ${lastSec} s.`,
      };
    }
    return {
      ...slot,
      durationSec: Math.max(slot.durationSec, lastSec || slot.durationSec),
      rationale: avgRpe != null && avgRpe >= 9 ? 'Mantenemos el tiempo: la última vez fue exigente.' : slot.rationale,
    };
  }

  const lastTarget = logs[0].targetReps ?? slot.reps ?? 0;
  const hitTarget = logs.every((l) => (l.repsDone ?? 0) >= lastTarget);

  if (wasTooHard(e.id, history)) {
    return {
      ...slot,
      reps: lastTarget || slot.reps,
      weightKg: lastWeight,
      rationale: 'Mantenemos la carga: la última vez costó demasiado.',
    };
  }

  if (completed && hitTarget && easy && range) {
    if (lastTarget < range.max) {
      const reps = evenAlternatingReps(e.id, Math.min(range.max, lastTarget + 2))!;
      return {
        ...slot,
        reps,
        weightKg: lastWeight,
        rationale: `Subimos a ${reps} reps: completaste ${lastTarget} con esfuerzo controlado.`,
      };
    }
    const heavier = lastWeight != null ? nextUp(owned, lastWeight) : null;
    const bigJump = heavier != null && lastWeight != null && heavier > lastWeight * BIG_JUMP;
    if (heavier && !bigJump) {
      return {
        ...slot,
        reps: range.min,
        weightKg: heavier,
        rationale: `Subimos a ${heavier} kg: llegaste al tope de ${range.max} reps.`,
      };
    }
    // Salto grande de peso o sin kettlebell más pesada: peldaños antes, una serie más y luego
    // bajar más lento con pausa. Cada peldaño se gana con una sesión al tope de repeticiones.
    const cap = MAIN_MAX_SETS[profile.level];
    const streak = topStreak(e.id, history, lastWeight, range.max);
    const withSet = Math.min(cap, slot.sets + 1);
    const at = { ...slot, reps: range.max, weightKg: lastWeight };
    if (streak <= 1 && slot.sets < cap) {
      return {
        ...at,
        sets: withSet,
        rationale: heavier
          ? `Una serie más antes de subir a ${heavier} kg.`
          : 'Una serie más: ya usas tu kettlebell más pesada.',
      };
    }
    if (streak <= 2 || !heavier) {
      return {
        ...at,
        sets: withSet,
        rationale: heavier
          ? `Baja en 4 s con pausa de 1 s abajo; después subimos a ${heavier} kg.`
          : 'Baja en 4 s con pausa de 1 s abajo. Al cambiar de ciclo pasamos a una variante más difícil.',
      };
    }
    return {
      ...slot,
      reps: range.min,
      weightKg: heavier,
      rationale: `Subimos a ${heavier} kg: ya dominas ${lastWeight} kg con más series y tempo lento.`,
    };
  }

  return {
    ...slot,
    reps: lastTarget || slot.reps,
    weightKg: lastWeight,
    rationale: easy
      ? 'Mantenemos la carga para completar todas las series.'
      : 'Mantenemos la carga: la última vez fue exigente.',
  };
}

// Vuelve tras dos semanas o más sin entrenar.
const PAUSE_DAYS = 14;
const DAY_MS = 24 * 3600 * 1000;
export function backFromPause(history: WorkoutSession[], now = clockNow()) {
  const times = history.map((s) => Date.parse(s.finishedAt)).filter(Number.isFinite);
  return times.length > 0 && now - Math.max(...times) >= PAUSE_DAYS * DAY_MS;
}

// Por qué no sube el volumen de un ejercicio, o null si puede subir.
function holdReason(e: Exercise, history: WorkoutSession[], logs: SetLog[], session: WorkoutSession) {
  const pain = Math.max(...logs.map(painOf));
  if (pain >= 2) return 'marcaste dolor';
  if (pain === 1) return 'marcaste una molestia';
  if (wasTooHard(e.id, history)) return 'te costó demasiado';
  if (session.feeling === 'too_much') return 'te pareció mucho';
  if (session.feeling === 'tight') return 'terminaste con lo justo';
  if (session.modified?.includes(e.id)) return 'lo hiciste modificado';
  if (logs.some((l) => l.weakSide === 'left' || l.weakSide === 'right')) return 'un lado te costó más';
  return null;
}

// Cuando la última vez le fue mal en un ejercicio (no lo completó, esfuerzo 9,5 o más, «Fue mucho»,
// «Con lo justo», lo hizo modificado, un lado le costó más o marcó dolor), su volumen no sube: como
// máximo las series que hizo esa vez, y una menos si dijo «Fue mucho» las dos últimas veces (nunca
// bajo 2). Tras una pausa de dos semanas o más tampoco suben las repeticiones, el tiempo ni el peso.
// Va al final, después de repartir los minutos: el ajuste al tiempo suma series para llenarlo y,
// sin esto, se las devolvería a quien acaba de decir que no pudo.
export function holdVolume(slot: ExerciseSlot, e: Exercise, history: WorkoutSession[], now = clockNow()): ExerciseSlot {
  const last = lastSessionOf(e.id, history);
  if (!last || effortKind(e) === 'none') return slot;
  const logs = last.logs.filter((l) => !l.format);
  if (!logs.length) return slot;
  const paused = backFromPause(history, now);
  const reason = holdReason(e, history, last.logs, last.session);
  if (!paused && !reason) return slot;

  const done = logs.length;
  const fewer = reason === 'te pareció mucho' && tooMuchTwice(history);
  const maxSets = fewer ? Math.max(Math.min(done, 2), done - 1) : done;
  const out = { ...slot, sets: Math.min(slot.sets, maxSets) };
  if (paused) {
    const lastReps = logs[0].targetReps;
    const lastSec = Math.max(...logs.map((l) => l.durationSec ?? 0)) || null;
    const lastWeight = logs.find((l) => l.weightKg != null)?.weightKg ?? null;
    if (out.reps != null && lastReps != null) out.reps = Math.min(out.reps, lastReps);
    if (out.durationSec != null && lastSec != null) out.durationSec = Math.min(out.durationSec, lastSec);
    if (out.weightKg != null && lastWeight != null) out.weightKg = Math.min(out.weightKg, lastWeight);
  }
  const changed =
    out.sets !== slot.sets ||
    out.reps !== slot.reps ||
    out.durationSec !== slot.durationSec ||
    out.weightKg !== slot.weightKg;
  if (!changed) return slot;
  // Si ya explica el dolor o la molestia (y, si es fuerte, que consulte), esa explicación se queda.
  const painExplained = reason?.startsWith('marcaste') && /dolor|molestia/.test(slot.rationale ?? '');
  return {
    ...out,
    rationale:
      painExplained && !paused
        ? slot.rationale
        : paused
          ? 'Vuelves después de una pausa: retomamos con lo de tu última vez, sin subir.'
          : fewer
            ? 'Una serie menos: las dos últimas veces te pareció mucho.'
            : `Sin subir series: la última vez ${reason}.`,
  };
}
