import { cleanSummary, lastTimeNote, withoutClaims } from './aiText';
import { equipmentAt, MEDICAL_CONDITIONS } from './catalog';
import { techniqueFirst } from './experience';
import { type CycleInfo, cycleInfo, markDeload } from './cycle';
import { filterExercisesForUser, isUnsafeWeight } from './filter';
import {
  generateDayByRules,
  hadPain,
  injuryActivation,
  isGentle,
  lastWeightOf,
  pickWeight,
  prescribe,
} from './generator';
import {
  backFromPause,
  BIG_JUMP,
  effortBlocksRaise,
  feltTooMuch,
  holdVolume,
  progressSlot,
  wasTooHard,
} from './progression';
import { BASE_STEPS, LADDER } from './ladder';
import { dayIntensity, MIN_REST_SEC, offZone, POWER_REPS_MAX, slotRole, sortByRole, weekFocus } from './strength';
import { fitPart, withMinCount } from './timeBudget';
import { withSetRest } from './setRest';
import { dayNeeds, prepares, stretchesMuscle } from './coverage';
import type {
  BlockType,
  DayConfig,
  DayPlan,
  Exercise,
  ExerciseSlot,
  GeneratedWeekPlan,
  LocalProfile,
  PlannedBlock,
  WorkoutSession,
} from './schema';
import { DAYS, type DayPart, effectiveDay, isMobilityDay } from './week';
import { sportFlags } from './sports';

// Última revisión de lo que entrega la IA. Ella elige, pero aquí se asegura lo que no
// puede quedar a su criterio: ejercicios fijos del bloque, partes y orden del día, fuerza
// suave, dosis (series, repeticiones y descansos), no subir carga cuando no corresponde y
// que cada parte quepa en sus minutos.

type GuardInput = {
  days: DayConfig[];
  profile: LocalProfile;
  exercises: Exercise[];
  history: WorkoutSession[];
  lockedByDay: Partial<Record<DayConfig['day'], string[]>>;
  mainCandidates: string[]; // lo que la IA pudo elegir en Fuerza
  rotate?: boolean; // semana nueva del ciclo: lockedByDay son solo las anclas
};

// Si la IA cambió ejercicios de Fuerza a mitad del ciclo, se restauran y se dice por qué. Su resumen
// no se usa porque podría hablar de los ejercicios que se quitaron; la explicación de la semana la
// arma la app con los datos reales.
const REZONED_SUMMARY =
  'Entrenas 4 días o más: la Fuerza va dividida en tren inferior y tren superior. Ajustamos los días en que la IA mezcló zonas, para que cada una descanse.';
const FIXED_KEPT_SUMMARY =
  'La IA propuso cambiar tus ejercicios ancla de Fuerza a mitad del ciclo; los mantuvimos para que puedas medir tu avance.';
const PARTS: [BlockType, DayPart][] = [
  ['warmup', 'warmup'],
  ['prehab', 'prehab'],
  ['main_strength', 'main'],
  ['cooldown', 'cooldown'],
];

const lower = (a: number | null, b: number | null) => (a != null && b != null ? Math.min(a, b) : a);

// Un ejercicio fijo solo puede cambiar si dejó de estar disponible (dolor, etapa o equipamiento).
function changedWithoutReason(day: DayPlan, cfg: DayConfig, input: GuardInput) {
  const fixed = input.lockedByDay[day.day];
  if (!fixed?.length) return false;
  const available = new Set<string>(equipmentAt(cfg.location, input.profile));
  const canStay = (id: string) => {
    const e = input.exercises.find((x) => x.id === id);
    return !!e && input.mainCandidates.includes(id) && e.equipment.required.every((q) => available.has(q));
  };
  // Lo fijo (todo, en la misma semana; solo las anclas, en una semana nueva) tiene que estar. Lo demás
  // puede variar: en una semana nueva, rotar es lo esperado.
  const slots = day.blocks.filter((b) => b.type === 'main_strength').flatMap((b) => b.slots);
  return fixed.some((id) => canStay(id) && !slots.some((s) => s.exerciseId === id));
}

function limitLoad(proposed: ExerciseSlot, input: GuardInput): ExerciseSlot {
  const { profile, exercises, history } = input;
  const e = exercises.find((x) => x.id === proposed.exerciseId);
  if (!e) return proposed;
  // Con dos kettlebells o carga delicada, el peso debe ser uno que el ejercicio admita.
  const slot = isUnsafeWeight(e, profile, proposed.weightKg)
    ? { ...proposed, weightKg: pickWeight(e, profile) }
    : proposed;
  if (hadPain(e.id, history) || wasTooHard(e.id, history) || feltTooMuch(e.id, history)) {
    const safe = progressSlot(slot, e, profile, history);
    const limited = {
      ...slot,
      reps: lower(slot.reps, safe.reps),
      durationSec: lower(slot.durationSec, safe.durationSec),
      weightKg: lower(slot.weightKg, safe.weightKg),
    };
    const changed =
      limited.reps !== slot.reps || limited.durationSec !== slot.durationSec || limited.weightKg !== slot.weightKg;
    return changed ? { ...limited, rationale: safe.rationale } : slot;
  }
  const { week } = cycleInfo(history, profile, input.days);
  const noRaise = week === 4 || (week === 3 && techniqueFirst(profile));
  const last = lastWeightOf(e.id, history);
  if (last == null || slot.weightKg == null || slot.weightKg <= last) return slot;
  // Con un esfuerzo alto la última vez (por ejemplo 9 de 10), el peso no sube, como en las reglas.
  const effort = effortBlocksRaise(e.id, history);
  if (effort != null) {
    return {
      ...slot,
      weightKg: last,
      rationale: `Mantenemos el peso: la última vez el esfuerzo fue ${Math.round(effort * 10) / 10} de 10.`,
    };
  }
  if (!noRaise) {
    if (week !== 3 || slot.weightKg <= last * BIG_JUMP) return slot;
    return {
      ...slot,
      weightKg: last,
      rationale: 'Semana de máxima intensidad: misma pesa; el salto a la siguiente es grande.',
    };
  }
  return {
    ...slot,
    weightKg: last,
    rationale:
      week === 4
        ? 'Semana de descarga: sin subir el peso.'
        : 'Semana de máxima intensidad: mismo peso, prioridad a la técnica.',
  };
}

// Con barra de activación, todo día de fuerza prepara el hombro en el calentamiento, como en
// las reglas. Si la IA no lo puso, reemplaza el último ejercicio del calentamiento para no alargarlo.
function ensureShoulderPrep(blocks: PlannedBlock[], cfg: DayConfig, input: GuardInput): PlannedBlock[] {
  const warmup = blocks.find((b) => b.type === 'warmup');
  const hasMain = blocks.some((b) => b.type === 'main_strength' && b.slots.length > 0);
  if (!warmup?.slots.length || !hasMain) return blocks;
  const byId = new Map(input.exercises.map((e) => [e.id, e]));
  if (warmup.slots.some((s) => byId.get(s.exerciseId)?.tags.includes('shoulder_prep'))) return blocks;
  const dayProfile = { ...input.profile, equipment: equipmentAt(cfg.location, input.profile) };
  const used = new Set(blocks.flatMap((b) => b.slots.map((s) => s.exerciseId)));
  const prep = filterExercisesForUser(input.exercises, dayProfile, 'warmup').find(
    (e) => e.tags.includes('shoulder_prep') && !used.has(e.id),
  );
  if (!prep) return blocks;
  const slots = [prescribe(prep, input.profile, null), ...warmup.slots.slice(0, -1)];
  return blocks.map((b) => (b === warmup ? { ...b, slots } : b));
}

// Todo día con trabajo de cadera parte con la bisagra en el calentamiento, como en las reglas (y
// quien está en el paso 1 de la fila, siempre). Si la IA no la puso, entra primero y sale el último.
function ensureHingeDrill(blocks: PlannedBlock[], cfg: DayConfig, input: GuardInput, cycle: CycleInfo): PlannedBlock[] {
  const warmup = blocks.find((b) => b.type === 'warmup');
  const main = blocks.find((b) => b.type === 'main_strength')?.slots ?? [];
  if (!warmup?.slots.length || !main.length) return blocks;
  const byId = new Map(input.exercises.map((e) => [e.id, e]));
  const hinged = main.some((s) => byId.get(s.exerciseId)?.movementPattern === 'hinge') || cycle.stage === 1;
  if (!hinged || warmup.slots.some((s) => byId.get(s.exerciseId)?.tags.includes('hinge_drill'))) return blocks;
  const dayProfile = { ...input.profile, equipment: equipmentAt(cfg.location, input.profile) };
  const drill = filterExercisesForUser(input.exercises, dayProfile, 'warmup').find((e) =>
    e.tags.includes('hinge_drill'),
  );
  if (!drill) return blocks;
  const slots = [prescribe(drill, input.profile, null), ...warmup.slots.slice(0, -1)];
  return blocks.map((b) => (b === warmup ? { ...b, slots } : b));
}

// El paso actual de la fila tiene que estar en la semana para poder confirmarlo. Si la IA no lo puso
// en ningún día, entra en el primer día de Fuerza donde corresponde, en lugar de un ejercicio del
// mismo rol que no sea fijo (o se suma).
function ensureLadderStep(days: DayPlan[], input: GuardInput, cycle: CycleInfo): DayPlan[] {
  const byId = new Map(input.exercises.map((e) => [e.id, e]));
  const zones = weekFocus(input.days);
  const groups =
    cycle.stage <= BASE_STEPS ? LADDER.slice(1, BASE_STEPS).map((s) => s.ids) : [LADDER[cycle.stage - 1].ids];
  let out = days;
  for (const ids of groups) {
    const inWeek = out.some((d) =>
      d.blocks.some((b) => b.type === 'main_strength' && b.slots.some((s) => ids.includes(s.exerciseId))),
    );
    if (inWeek) continue;
    const pick = ids.map((id) => byId.get(id)).find((e) => !!e && input.mainCandidates.includes(e.id));
    if (!pick) continue;
    const role = slotRole(pick, cycle.stage) ?? 'B';
    let done = false;
    out = out.map((d) => {
      const cfg = input.days.find((c) => c.day === d.day);
      if (done || !cfg || cfg.gentleStrength) return d;
      const focus = zones[d.day]?.focus ?? 'full';
      if (offZone(pick, focus)) return d;
      const available = new Set<string>(equipmentAt(cfg.location, input.profile));
      if (!pick.equipment.required.every((q) => available.has(q))) return d;
      if (role === 'A' && dayIntensity(input.days, d.day, input.profile.level) === 'light') return d;
      const main = d.blocks.find((b) => b.type === 'main_strength');
      if (!main) return d;
      const fixed = input.lockedByDay[d.day] ?? [];
      const slot = { ...prescribe(pick, input.profile, null), role };
      const slots = [...main.slots];
      const at = slots.findIndex((s) => !fixed.includes(s.exerciseId) && s.role === role);
      if (at >= 0) slots.splice(at, 1);
      done = true;
      return { ...d, blocks: d.blocks.map((b) => (b === main ? { ...b, slots: [slot, ...slots] } : b)) };
    });
  }
  return out;
}

// Con una lesión, el día de Fuerza no lleva bloque de Lesión: el calentamiento parte activando esa
// zona con uno de sus ejercicios indicados. Si la IA no lo puso, entra primero y sale el último.
function ensureInjuryActivation(blocks: PlannedBlock[], cfg: DayConfig, input: GuardInput): PlannedBlock[] {
  const warmup = blocks.find((b) => b.type === 'warmup');
  const hasMain = blocks.some((b) => b.type === 'main_strength' && b.slots.length > 0);
  if (!warmup?.slots.length || !hasMain || cfg.blocks.prehab.enabled || !input.profile.conditions.length) return blocks;
  const own = new Set(
    input.profile.conditions.flatMap(
      (c) => MEDICAL_CONDITIONS.find((m) => m.id === c.conditionId)?.prehabExerciseIds ?? [],
    ),
  );
  if (warmup.slots.some((s) => own.has(s.exerciseId))) return blocks;
  const dayProfile = { ...input.profile, equipment: equipmentAt(cfg.location, input.profile) };
  const used = blocks.flatMap((b) => b.slots.map((s) => s.exerciseId));
  const activation = injuryActivation(
    input.profile,
    filterExercisesForUser(input.exercises, dayProfile, 'prehab'),
    used,
  );
  if (!activation) return blocks;
  const slots = [prescribe(activation, input.profile, null), ...warmup.slots.slice(0, -1)];
  return blocks.map((b) => (b === warmup ? { ...b, slots } : b));
}

// La variedad no descuida el objetivo: si lo que entregó la IA deja un movimiento de Fuerza sin un
// calentamiento que lo prepare, o un músculo clave sin estirar, se cambia un ejercicio que no cubre
// nada por uno que sí. Lo que cubre va primero, para que el ajuste a los minutos no lo saque.
function ensureCoverage(blocks: PlannedBlock[], cfg: DayConfig, input: GuardInput): PlannedBlock[] {
  const byId = new Map(input.exercises.map((e) => [e.id, e]));
  const exOf = (type: BlockType) =>
    (blocks.find((b) => b.type === type)?.slots ?? []).flatMap((s) => byId.get(s.exerciseId) ?? []);
  // Lo que hay que preparar y estirar: la Fuerza del día o, en un día de Lesión, el trabajo de lesión.
  const main = exOf('main_strength');
  const worked = main.length ? main : exOf('prehab');
  if (!worked.length) return blocks;
  const needs = dayNeeds(worked);
  const dayProfile = { ...input.profile, equipment: equipmentAt(cfg.location, input.profile) };
  const used = new Set(blocks.flatMap((b) => b.slots.map((s) => s.exerciseId)));

  const fix = <N>(current: PlannedBlock[], type: BlockType, list: N[], covers: (e: Exercise, n: N) => boolean) =>
    current.map((b) => {
      if (b.type !== type || !b.slots.length) return b;
      const slots = [...b.slots];
      const ex = (s: ExerciseSlot) => byId.get(s.exerciseId);
      const isNeeded = (s: ExerciseSlot) => {
        const e = ex(s);
        return !!e && (e.tags.includes('shoulder_prep') || list.some((n) => covers(e, n)));
      };
      for (const need of list) {
        if (slots.some((s) => ex(s) && covers(ex(s)!, need))) continue;
        const pick = filterExercisesForUser(input.exercises, dayProfile, type).find(
          (e) => !used.has(e.id) && covers(e, need),
        );
        if (!pick) continue;
        used.add(pick.id);
        const slot = prescribe(pick, input.profile, null);
        const spare = slots
          .map((s, i) => (isNeeded(s) ? -1 : i))
          .filter((i) => i >= 0)
          .pop();
        if (spare != null) slots[spare] = slot;
        else slots.push(slot);
      }
      return { ...b, slots: [...slots.filter(isNeeded), ...slots.filter((s) => !isNeeded(s))] };
    });

  const warmed = fix(blocks, 'warmup', needs.movements, prepares);
  return fix(warmed, 'cooldown', needs.topMuscles, (e, m) => stretchesMuscle(e, m) || stretchesMuscle(e, m, true));
}

// Día de fuerza suave (lesión): solo ejercicios sencillos, sin balísticos ni saltos. Si la IA no
// dejó ninguno que cumpla, Fuerza de ese día se arma por reglas.
function keepGentle(blocks: PlannedBlock[], cfg: DayConfig, input: GuardInput, byRules: () => DayPlan) {
  if (!cfg.gentleStrength) return blocks;
  const byId = new Map(input.exercises.map((e) => [e.id, e]));
  return blocks.map((b) => {
    if (b.type !== 'main_strength') return b;
    const slots = b.slots.filter((s) => {
      const e = byId.get(s.exerciseId);
      return !!e && isGentle(e);
    });
    if (slots.length) return { ...b, slots };
    return byRules().blocks.find((r) => r.type === 'main_strength') ?? { ...b, slots };
  });
}

// Dosis dentro de los márgenes de las reglas: repeticiones hasta el tope del ejercicio
// (10 en potencia), descanso mínimo según el rol y el rol A/B/C marcado en Fuerza. Fuera de la
// Fuerza, el descanso mínimo entre series según el tipo de ejercicio: la IA a veces sube una serie
// y deja el descanso en 0.
function withinLimits(slot: ExerciseSlot, block: BlockType, input: GuardInput, cycle: CycleInfo): ExerciseSlot {
  const e = input.exercises.find((x) => x.id === slot.exerciseId);
  if (!e) return slot;
  const role = block === 'main_strength' ? slotRole(e, cycle.stage) : null;
  const maxReps = role === 'A' ? POWER_REPS_MAX : e.prescription.repRange?.max;
  const reps = slot.reps != null && maxReps != null ? Math.min(slot.reps, maxReps) : slot.reps;
  if (!role) return withSetRest({ ...slot, reps }, e, block);
  return { ...slot, reps, role, restSec: Math.max(slot.restSec, MIN_REST_SEC[role]) };
}

export function guardAiPlan(plan: GeneratedWeekPlan, rawInput: GuardInput): GeneratedWeekPlan {
  // Las sesiones de descarga no sirven de referencia para la carga (ver markDeload).
  // Los días de Movilidad no se le piden a la IA: los arman las reglas (ver buildAiRequest).
  const effective = rawInput.days.map((d) => effectiveDay(d, rawInput.profile.conditions.length > 0));
  const input = { ...rawInput, days: effective, history: markDeload(rawInput.history, rawInput.days) };
  const { days, profile, exercises, history, lockedByDay } = input;
  const cycle = cycleInfo(history, profile, days);
  const recovering = history[0]?.feeling === 'too_much' || backFromPause(history);
  let restored = false;
  const zones = weekFocus(days);
  let rezoned = false;
  // De las notas de la IA solo quedan la técnica y el propósito: lo que dice del pasado lo pone la app
  // con los datos reales (ver aiText.ts).
  const aiDays = plan.days.map((d) => ({
    ...d,
    blocks: d.blocks.map((b) => ({
      ...b,
      slots: b.slots.map((s) => ({ ...s, rationale: withoutClaims(s.rationale) })),
    })),
  }));
  const withStep = ensureLadderStep(
    aiDays.filter((d) => !days.some((c) => c.day === d.day && isMobilityDay(c))),
    input,
    cycle,
  );
  const guarded = withStep.map((day) => {
    const cfg = days.find((d) => d.day === day.day);
    if (!cfg) return day;
    let blocks = day.blocks;
    const others = withStep.filter((d) => d.day !== day.day);
    const byRules = () =>
      generateDayByRules(cfg, others, profile, exercises, history, 1, lockedByDay[day.day], days, !!input.rotate);
    if (changedWithoutReason(day, cfg, input)) {
      restored = true;
      const main = byRules().blocks.find((b) => b.type === 'main_strength');
      blocks = main ? blocks.map((b) => (b.type === 'main_strength' ? main : b)) : blocks;
    }
    // Semana dividida por zonas: si la IA mezcló zonas en un día (piernas en el de tren superior,
    // por ejemplo), la Fuerza de ese día la arman las reglas. Sin eso no hay recuperación entre días.
    const focus = (!cfg.gentleStrength && zones[day.day]?.focus) || 'full';
    const mixed = blocks
      .filter((b) => b.type === 'main_strength')
      .flatMap((b) => b.slots)
      .some((s) => {
        const e = exercises.find((x) => x.id === s.exerciseId);
        return !!e && offZone(e, focus);
      });
    if (mixed) {
      rezoned = true;
      const main = byRules().blocks.find((b) => b.type === 'main_strength');
      blocks = main ? blocks.map((b) => (b.type === 'main_strength' ? main : b)) : blocks;
    }
    // Cada día lleva exactamente sus partes y en su orden: si la IA omitió una, se arma por reglas.
    const wanted = PARTS.filter(([, part]) => cfg.blocks[part].enabled).map(([type]) => type);
    const rules = wanted.some((type) => !blocks.some((b) => b.type === type)) ? byRules() : null;
    blocks = wanted
      .map((type) => blocks.find((b) => b.type === type) ?? rules?.blocks.find((b) => b.type === type))
      .filter((b): b is PlannedBlock => !!b);
    // Otro deporte el mismo día: si la IA puso algo que ese deporte carga (brazos sobre la cabeza
    // antes del pádel, por ejemplo), esa parte la arman las reglas.
    const fromSport = sportFlags(cfg);
    if (fromSport.length) {
      // La elongación no carga: no se revisa.
      const breaks = (b: PlannedBlock) =>
        b.type !== 'cooldown' &&
        b.slots.some((s) =>
          exercises.find((e) => e.id === s.exerciseId)?.restrictionFlags.some((f) => fromSport.includes(f)),
        );
      if (blocks.some(breaks)) {
        const rules = byRules();
        blocks = blocks.map((b) => (breaks(b) ? (rules.blocks.find((r) => r.type === b.type) ?? b) : b));
      }
    }
    blocks = keepGentle(blocks, cfg, input, byRules);
    blocks = ensureShoulderPrep(blocks, cfg, input);
    blocks = ensureHingeDrill(blocks, cfg, input, cycle);
    blocks = ensureInjuryActivation(blocks, cfg, input);
    blocks = ensureCoverage(blocks, cfg, input);
    blocks = blocks.map((b) => {
      const slots = b.slots.map((s) => withinLimits(s, b.type, input, cycle));
      return b.type === 'main_strength' ? { ...b, slots: slots.map((s) => limitLoad(s, input)) } : { ...b, slots };
    });
    // Al final, cada parte se ajusta a sus minutos como en las reglas: series y, si sobra, ejercicios.
    // Tras «Fue mucho» en la última sesión o una pausa, un día intenso pasa a moderado: no suma
    // ejercicios aunque sobre tiempo y su tope de series baja en uno.
    const planned = cycle.preparation ? 'light' : dayIntensity(days, day.day, profile.level);
    const intensity = planned === 'intense' && recovering ? 'moderate' : planned;
    // Como en las reglas: un estiramiento por cada músculo clave de la Fuerza (o de la Lesión), aunque los minutos dieran menos.
    const slotsEx = (type: BlockType) =>
      (blocks.find((b) => b.type === type)?.slots ?? []).flatMap(
        (s) => exercises.find((e) => e.id === s.exerciseId) ?? [],
      );
    const workedEx = slotsEx('main_strength').length ? slotsEx('main_strength') : slotsEx('prehab');
    const cooldownCfg = withMinCount(cfg, 'cooldown', dayNeeds(workedEx).topMuscles.length, profile.level);
    blocks = blocks.map((b) => {
      const part = PARTS.find(([type]) => type === b.type)![1];
      const slots = part === 'main' ? sortByRole(b.slots) : b.slots;
      return {
        ...b,
        slots: fitPart(
          part,
          slots,
          part === 'cooldown' ? cooldownCfg : cfg,
          profile.level,
          cycle,
          intensity,
          part === 'main' && focus !== 'full',
        ),
      };
    });
    // Y lo que le fue mal la última vez no sube de volumen, aunque sobren minutos (ver holdVolume).
    blocks = blocks.map((b) =>
      b.type === 'main_strength'
        ? {
            ...b,
            slots: b.slots.map((s) => {
              const e = exercises.find((x) => x.id === s.exerciseId);
              if (!e) return s;
              const held = holdVolume(s, e, history);
              return held.rationale ? held : { ...held, rationale: lastTimeNote(e, history) };
            }),
          }
        : b,
    );
    return { ...day, blocks };
  });
  const mobilityDays = days
    .filter(isMobilityDay)
    .map((cfg) => generateDayByRules(cfg, guarded, profile, exercises, history, 1, [], days, !!input.rotate));
  const order = (d: DayPlan) => DAYS.findIndex((x) => x.id === d.day);
  const all = [...guarded, ...mobilityDays].sort((a, b) => order(a) - order(b));
  return {
    ...plan,
    days: all,
    summary: restored
      ? FIXED_KEPT_SUMMARY
      : rezoned
        ? REZONED_SUMMARY
        : cleanSummary(plan.summary, all, exercises, cycle),
  };
}
