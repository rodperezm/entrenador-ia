import { clockDate, clockNow } from '@/domain/clock';
import { equipmentAt, HEALTH_ALERTS, MEDICAL_CONDITIONS, RESTRICTION_FLAGS } from '@/domain/catalog';
import { kettlebellLevel, usesKettlebell } from '@/domain/experience';
import { trainingStamp } from '@/domain/profileStamp';
import { zoneLabel } from '@/domain/checkIn';
import { cycleGuide, cycleInfo, markDeload, previousBlockExercises } from '@/domain/cycle';
import { effortKind, effortNote } from '@/domain/effort';
import { filterExercisesForUser } from '@/domain/filter';
import {
  avoidedIds,
  restingIds,
  MAX_COMPLEXITY as KETTLEBELL_MAX_COMPLEXITY,
  recentExerciseIds,
  weekLocks,
} from '@/domain/generator';
import { hardLog, wasTooHard } from '@/domain/progression';
import { LADDER_LENGTH, ladderGuide, ladderOpen } from '@/domain/ladder';
import { dayIntensity, focusGuide, strengthRole, weekFocus } from '@/domain/strength';
import { leadPart, partBudgets, partCount } from '@/domain/timeBudget';
import { DAY_PARTS, effectiveDay, isMobilityDay } from '@/domain/week';
import { sportGuide } from '@/domain/sports';
import {
  type BlockType,
  type Exercise,
  type LocalProfile,
  painOf,
  type StoredWeekPlan,
  type WeekConfig,
  type WorkoutSession,
} from '@/domain/schema';

// Arma el pedido para la Edge Function generate-plan: solo ejercicios ya
// filtrados por restricciones/equipamiento, más perfil, semana e historial.

const BLOCKS: BlockType[] = ['warmup', 'prehab', 'main_strength', 'cooldown'];
const HISTORY_SESSIONS = 8;

export type BodySnapshot = { imc: number | null; ice: number | null; fatPct: number | null; weightKg: number | null };

function ageFrom(birth: string | null) {
  if (!birth) return null;
  const now = clockDate();
  let age = now.getFullYear() - Number(birth.slice(0, 4));
  if (now.toISOString().slice(5, 10) < birth.slice(5)) age--;
  return age;
}

export function buildAiRequest(
  week: WeekConfig,
  profile: LocalProfile,
  exercises: Exercise[],
  allHistory: WorkoutSession[],
  body: BodySnapshot | null,
  plan: StoredWeekPlan | null = null,
  // Fecha de referencia: la de hoy; los casos fijos de la IA usan la suya.
  now = clockNow(),
) {
  // Las sesiones de descarga se marcan: su esfuerzo no es referencia para la carga (ver markDeload).
  const history = markDeload(allHistory, week.days, new Date(now));
  const forConditions = new Set(
    profile.conditions.flatMap((c) => MEDICAL_CONDITIONS.find((m) => m.id === c.conditionId)?.prehabExerciseIds ?? []),
  );

  // Candidatos: por cada bloque, lo que el usuario puede hacer en ese bloque, en casa o en el
  // parque (cada día dice qué equipamiento tiene disponible).
  // Con dolor fuerte reciente o si lo marcó «No puedo hacerlo», el ejercicio ni siquiera se le ofrece a la IA.
  const anywhere = {
    ...profile,
    equipment: [...new Set([...profile.equipment, ...equipmentAt('park', profile)])],
    excludedExerciseIds: [...profile.excludedExerciseIds, ...avoidedIds(history, trainingStamp(profile), now)],
  };
  const allowed = new Map<string, Set<BlockType>>();
  for (const block of BLOCKS) {
    for (const e of filterExercisesForUser(exercises, anywhere, block)) {
      if (!allowed.has(e.id)) allowed.set(e.id, new Set());
      allowed.get(e.id)!.add(block);
    }
  }
  // En Fuerza solo entran patrones principales, y con kettlebell solo lo abierto en la fila técnica
  // (paso ganado, familia, prerrequisitos y dificultad), igual que en las reglas. Los remates
  // balísticos no se le ofrecen.
  const cycle = cycleInfo(history, profile, week.days, new Date(now));
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const fitsStrength = (e: Exercise) =>
    strengthRole(e) === 'A' ||
    strengthRole(e) === 'B' ||
    (strengthRole(e) === 'C' && !e.restrictionFlags.includes('ballistic'));
  const resting = restingIds(exercises, history);
  const tooTechnical = (e: Exercise) =>
    usesKettlebell(e) && !ladderOpen(e, cycle.stage, KETTLEBELL_MAX_COMPLEXITY[kettlebellLevel(profile)], byId);
  for (const e of exercises) {
    if (!fitsStrength(e) || resting.includes(e.id) || tooTechnical(e)) allowed.get(e.id)?.delete('main_strength');
  }

  const candidates = exercises
    .filter((e) => allowed.has(e.id) && allowed.get(e.id)!.size > 0)
    .map((e) => ({
      id: e.id,
      name: e.name.es,
      blocks: [...allowed.get(e.id)!],
      muscleGroups: e.muscleGroups,
      primaryMuscles: e.anatomy.primary.map((m) => m.muscle),
      pattern: e.movementPattern,
      strengthRole: strengthRole(e),
      complexity: e.complexityLevel,
      kettlebell: e.equipment.required.includes('kettlebell'),
      equipment: e.equipment.required,
      laterality: e.laterality,
      kettlebells: e.kettlebellCount,
      dumbbells: e.dumbbellGuide?.count ?? 0,
      chain: e.progression.chainId,
      defaults: {
        sets: e.prescription.sets,
        repRange: e.prescription.repRange,
        durationSec: e.prescription.durationSec,
        restSec: e.prescription.restSec,
      },
      suggestedKgByLevel: e.dumbbellGuide?.suggestedWeightKg ?? e.kettlebellGuide?.suggestedWeightKg ?? null,
      cooldownStretchIds: e.cooldownStretchIds,
      forConditions: forConditions.has(e.id),
    }));

  const kindOf = (id: string) => {
    const e = byId.get(id);
    return e ? effortKind(e) : 'reps';
  };

  // Historial: la última vez que hizo cada ejercicio (de las sesiones recientes).
  const seen = new Set<string>();
  const lastByExercise = history.slice(0, HISTORY_SESSIONS).flatMap((s) => {
    // Un día elegido por la persona o una semana de descarga no cuentan para su progresión: de ellos
    // solo va lo que dolió.
    // Tampoco si le costó demasiado: eso sí es una señal para no subir.
    const counted =
      s.chosenByUser || s.deload ? s.sets.filter((l) => painOf(l) > 0 || (!l.format && hardLog(l))) : s.sets;
    const ids = [...new Set(counted.map((l) => l.exerciseId))].filter((id) => !seen.has(id));
    ids.forEach((id) => seen.add(id));
    return ids.map((id) => ({
      exerciseId: id,
      name: byId.get(id)?.name.es ?? id, // con dolor fuerte no está en candidatos: sin esto la IA deduce el nombre del id
      date: s.finishedAt.slice(0, 10),
      tooHard: wasTooHard(id, history),
      sets: s.sets
        .filter((l) => l.exerciseId === id)
        .map((l) => ({
          targetReps: l.targetReps,
          repsDone: l.repsDone,
          durationSec: l.durationSec,
          weightKg: l.weightKg,
          rpe: l.rpe,
          // Cómo respondió el usuario (según el tipo de ejercicio), además del RPE.
          effort: effortNote(kindOf(id), l.rpe).replace(' · ', '') || null,
          pain: ['nada', 'leve', 'moderado', 'fuerte'][painOf(l)],
          ...(l.format ? { format: l.format } : {}),
          ...(l.painSide ? { painSide: { left: 'izquierdo', right: 'derecho', both: 'ambos' }[l.painSide] } : {}),
        })),
    }));
  });

  // Dentro del ciclo: misma semana, se conserva la Fuerza; semana nueva, solo las anclas y el resto rota.
  const { lockedByDay: fixedByDay, rotate } = weekLocks(plan, cycle.blockStart, exercises, week.days);

  return {
    cycle: {
      ...cycle,
      // La fila técnica va en la guía: la función de la IA ya la lee y así no hay que cambiarla.
      guide: `${cycleGuide(cycle, profile)} ${ladderGuide(cycle.stage)}`,
      // Marca de que "stage" es el paso de la fila de 15 (los pedidos anteriores al 25-11-2026 usaban
      // las 6 etapas antiguas; el revisor de casos lo distingue por esta marca).
      ladderSteps: LADDER_LENGTH,
      previousBlockExercises: [...previousBlockExercises(history, cycle)],
      fixedByDay,
      // true: fixedByDay son solo las anclas del día; el resto de main_strength rota respecto de la semana pasada.
      rotateOthers: rotate,
    },
    profile: {
      level: profile.level,
      // Condición física en "level"; manejo de la kettlebell aparte (null = no declarado, usar "level").
      kettlebellExperience: profile.kettlebellExperience ?? null,
      sex: profile.sex,
      age: ageFrom(profile.birthDate),
      heightCm: profile.heightCm,
      equipment: profile.equipment,
      kettlebellWeightsKg: profile.kettlebellWeightsKg,
      kettlebellPairsKg: profile.kettlebellPairsKg,
      dumbbellWeightsKg: profile.dumbbellWeightsKg,
      dumbbellPairsKg: profile.dumbbellPairsKg,
      conditions: profile.conditions.map((c) => ({
        name: MEDICAL_CONDITIONS.find((m) => m.id === c.conditionId)?.name ?? c.conditionId,
        avoid: c.activeFlags.map((f) => RESTRICTION_FLAGS[f]),
      })),
      // Alertas de salud que marcó al empezar (dijo que consultaría a un médico): la IA va con más cuidado.
      healthAlerts: (profile.healthAlerts ?? []).map((a) => HEALTH_ALERTS[a]),
    },
    // Los días de Movilidad los arman las reglas de la app (calentamiento corto y movilidad): no se piden a la IA.
    week: week.days
      .map((d) => effectiveDay(d, profile.conditions.length > 0))
      .filter((d) => d.active && !isMobilityDay(d))
      // El deporte guardado no se manda tal cual: puede ser de otra semana (los puntuales quedan guardados).
      // Lo que vale para esta semana va en "sportGuide", "focus" e "intensity" (incidente del 13-12-2026).
      .map(({ active: _active, sport: _sport, ...d }) => ({
        ...d,
        // La cantidad de ejercicios de cada parte la calcula la app con los minutos (salvo que la persona la fije).
        blocks: Object.fromEntries(
          DAY_PARTS.map((p) => [
            p,
            { ...d.blocks[p], exerciseCount: partCount(p, { ...d, active: true }, profile.level) },
          ]),
        ) as typeof d.blocks,
        availableEquipment: equipmentAt(d.location, profile),
        intensity: dayIntensity(week.days, d.day, profile.level),
        // Con 4 a 6 días de Fuerza la semana se divide por zonas: cada día dice cuál le toca y cómo se arma.
        ...(() => {
          const zone = weekFocus(week.days)[d.day];
          const guide = zone && focusGuide(zone.focus, zone.turn);
          return zone && guide ? { focus: zone.focus, focusGuide: guide } : {};
        })(),
        // Otro deporte ese día o en los vecinos (pádel, fútbol…): qué cambia en la Fuerza, en palabras.
        // La zona y la exigencia ya vienen ajustadas en "focus" e "intensity".
        ...(() => {
          const guide = sportGuide(week.days, d.day);
          return guide ? { sportGuide: guide } : {};
        })(),
        leadPart: leadPart({ ...d, active: true }),
        minutesByPart: Object.fromEntries(
          Object.entries(partBudgets({ ...d, active: true }, profile.level)).map(([part, sec]) => [
            part,
            Math.round(sec / 60),
          ]),
        ),
      })),
    candidates,
    history: lastByExercise,
    // Lo que hizo en los últimos 8 días: calentamiento, lesión y elongación deben variar respecto de esto.
    recentExercises: [...recentExerciseIds(history)],
    // Lo que dijo la persona: cómo llegó, cómo se sintió tras calentar, cómo estuvo y cómo amaneció.
    recentFeelings: history.slice(0, HISTORY_SESSIONS).flatMap((s) =>
      s.checkIn || s.feeling || s.painFollowUp
        ? [
            {
              date: s.finishedAt.slice(0, 10),
              arrival: s.checkIn?.arrival ?? null,
              painZone: s.checkIn?.painZone ? zoneLabel(s.checkIn.painZone) : null,
              painAtArrival: s.checkIn?.painLevel ? ['', 'leve', 'moderado', 'fuerte'][s.checkIn.painLevel] : null,
              afterWarmup: s.checkIn?.afterWarmup ?? null,
              feeling: s.feeling ?? null,
              painNextDay: s.painFollowUp ?? null,
              completed: s.completed,
            },
          ]
        : [],
    ),
    // Cierres recientes y cómo le fue, para elegir el de esta semana con su evolución.
    recentFinishers: history.slice(0, HISTORY_SESSIONS).flatMap((s) => {
      const sets = s.sets.filter((l) => l.format);
      const format = sets[0]?.format;
      if (!format) return [];
      const rpes = sets.map((l) => l.rpe).filter((v): v is number => v != null);
      return [
        {
          date: s.finishedAt.slice(0, 10),
          format,
          effortRpe: rpes.length ? Math.max(...rpes) : null,
          pain: ['nada', 'leve', 'moderado', 'fuerte'][Math.max(...sets.map(painOf))],
          ...(format === 'hiit' ? { intervals: sets.length } : {}),
          ...(s.amrap
            ? {
                amrap: {
                  minutes: s.amrap.minutes,
                  exercises: s.amrap.exerciseIds.map((id) => byId.get(id)?.name.es ?? id),
                  rounds: s.amrap.rounds,
                  extraReps: s.amrap.extraReps,
                  // Mejor marca anterior del mismo desafío, para saber si mejoró.
                  previousBest:
                    history
                      .filter(
                        (o) =>
                          o.finishedAt < s.finishedAt &&
                          o.amrap?.minutes === s.amrap!.minutes &&
                          o.amrap.exerciseIds.join(',') === s.amrap!.exerciseIds.join(','),
                      )
                      .map((o) => o.amrap!)
                      .sort((a, b) => b.rounds * 1000 + b.extraReps - (a.rounds * 1000 + a.extraReps))[0] ?? null,
                },
              }
            : {}),
        },
      ];
    }),
    body,
  };
}
