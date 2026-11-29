import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES, EXERCISES_BY_ID } from '@/data/exercises.seed';
import { guardAiPlan } from '@/domain/aiGuard';
import { generateDayByRules, generateWeekByRules } from '@/domain/generator';
import { type DayOfWeek, type DayPlan, type LocalProfile, WeekConfig } from '@/domain/schema';
import {
  applyDayChoice,
  CARE_DAY,
  dayConfigHash,
  dayChoiceOf,
  dayKindOf,
  defaultWeekConfig,
  effectiveDay,
  isMobilityDay,
  MOBILITY_DAY,
  STRENGTH_DAY,
  type DayChoice,
} from '@/domain/week';
import { buildAiRequest } from '@/features/planner/aiRequest';

// Día de Movilidad: un calentamiento corto y un bloque de movilidad (movilidad activa y después
// elongación), sin elongación aparte. Sin lesión, todo día de apoyo con prehab es de Movilidad; con
// lesión, se elige aparte de Lesión. En ningún día se repite un ejercicio.

const LOW_BACK = [{ conditionId: 'low_back_pain', activeFlags: ['spinal_flexion_loaded'] }];
const profile = (conditions: unknown[] = []) =>
  ({
    displayName: 'P',
    level: 'intermediate',
    equipment: ['kettlebell', 'mat'],
    parkEquipment: [],
    kettlebellWeightsKg: [12],
    kettlebellPairsKg: [],
    dumbbellWeightsKg: [],
    dumbbellPairsKg: [],
    conditions,
    excludedExerciseIds: [],
    updatedAt: 'x',
    disclaimerAcceptedAt: 'x',
  }) as unknown as LocalProfile;

// Lunes y viernes de Fuerza; el miércoles, el día de apoyo que se pruebe.
const weekWith = (wed: DayChoice, minutes = 30): WeekConfig => ({
  days: defaultWeekConfig().days.map((d) =>
    d.day === 'wed'
      ? { ...applyDayChoice(d, wed), availableMinutes: minutes }
      : applyDayChoice(d, ['mon', 'fri'].includes(d.day) ? STRENGTH_DAY : []),
  ),
});
const wedOf = (week: WeekConfig) => week.days.find((d) => d.day === 'wed')!;
const ids = (d: DayPlan) => d.blocks.flatMap((b) => b.slots.map((s) => s.exerciseId));
const patternOf = (id: string) => EXERCISES_BY_ID.get(id)!.movementPattern;

test('Movilidad se guarda con su marca, sin elongación aparte, y se lee igual', () => {
  const cfg = wedOf(weekWith(MOBILITY_DAY));
  assert.equal(cfg.mobility, true);
  assert.equal(cfg.blocks.prehab.enabled, true);
  assert.equal(cfg.blocks.cooldown.enabled, false);
  assert.deepEqual(dayChoiceOf(cfg), MOBILITY_DAY);
  // Al pasar a Lesión, la marca se va.
  const care = applyDayChoice(cfg, CARE_DAY);
  assert.equal(care.mobility, undefined);
  assert.deepEqual(dayChoiceOf(care), CARE_DAY);
});

test('la huella del día de Movilidad no cambia al guardar y volver a leer la semana', () => {
  const week = weekWith(MOBILITY_DAY);
  const reloaded = WeekConfig.parse(JSON.parse(JSON.stringify(week)));
  assert.equal(dayConfigHash(wedOf(reloaded), 'x', reloaded), dayConfigHash(wedOf(week), 'x', week));
});

test('sin lesión, un día de apoyo guardado antes se lee como Movilidad; con lesión, sigue siendo Lesión', () => {
  const old = wedOf(weekWith(CARE_DAY));
  assert.equal(isMobilityDay(effectiveDay(old, false)), true);
  assert.equal(effectiveDay(old, false).blocks.cooldown.enabled, false);
  assert.equal(isMobilityDay(effectiveDay(old, true)), false);
  assert.equal(dayKindOf(CARE_DAY, false), 'mobility');
  assert.equal(dayKindOf(CARE_DAY, true), 'care');
});

for (const [title, conditions] of [
  ['sin lesión', []],
  ['con lesión lumbar', LOW_BACK],
] as const) {
  test(`día de Movilidad ${title}: calentamiento y movilidad, primero se mueve y después se estira`, () => {
    const week = weekWith(MOBILITY_DAY);
    for (let seed = 1; seed <= 30; seed++) {
      const day = generateDayByRules(wedOf(week), [], profile([...conditions]), EXERCISES, [], seed, [], week.days);
      assert.deepEqual(
        day.blocks.map((b) => b.type),
        ['warmup', 'prehab'],
      );
      const mobility = day.blocks[1].slots.map((s) => patternOf(s.exerciseId));
      assert.ok(mobility.every((p) => p === 'mobility' || p === 'stretch'), mobility.join());
      assert.ok(mobility.includes('mobility') && mobility.includes('stretch'), mobility.join());
      assert.equal(mobility.indexOf('stretch'), mobility.length - mobility.filter((p) => p === 'stretch').length);
      assert.equal(new Set(ids(day)).size, ids(day).length, `repetido con semilla ${seed}`);
    }
  });
}

test('en ningún día de la semana se repite un ejercicio entre sus partes', () => {
  const week = weekWith(CARE_DAY);
  for (let seed = 1; seed <= 20; seed++) {
    const plan = generateWeekByRules(week, profile(LOW_BACK), EXERCISES, [], seed);
    for (const day of plan.days) assert.equal(new Set(ids(day)).size, ids(day).length, `${day.day}, semilla ${seed}`);
  }
});

test('la IA no recibe los días de Movilidad: los arman las reglas y vuelven a la semana', () => {
  const week = weekWith(MOBILITY_DAY);
  const p = profile(LOW_BACK);
  const request = buildAiRequest(week, p, EXERCISES, [], null);
  assert.deepEqual(
    request.week.map((d) => d.day),
    ['mon', 'fri'] as DayOfWeek[],
  );
  // Lo que respondería la IA: solo los días pedidos.
  const answer = generateWeekByRules(week, p, EXERCISES, [], 3);
  const fromAi = { ...answer, days: answer.days.filter((d) => d.day !== 'wed') };
  const guarded = guardAiPlan(fromAi, {
    days: week.days,
    profile: p,
    exercises: EXERCISES,
    history: [],
    lockedByDay: {},
    mainCandidates: request.candidates.filter((c) => c.blocks.includes('main_strength')).map((c) => c.id),
  });
  assert.deepEqual(
    guarded.days.map((d) => d.day),
    ['mon', 'wed', 'fri'] as DayOfWeek[],
  );
  assert.deepEqual(
    guarded.days[1].blocks.map((b) => b.type),
    ['warmup', 'prehab'],
  );
});
