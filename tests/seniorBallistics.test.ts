import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES, EXERCISES_BY_ID } from '@/data/exercises.seed';
import { cycleInfo } from '@/domain/cycle';
import { noBallistics } from '@/domain/experience';
import { filterExercisesForUser } from '@/domain/filter';
import { generateWeekByRules } from '@/domain/generator';
import { LADDER, ladderNextNote, ladderStep, nextLadderStep } from '@/domain/ladder';
import type { LocalProfile, WorkoutSession } from '@/domain/schema';
import { applyDayChoice, defaultWeekConfig, STRENGTH_DAY } from '@/domain/week';
import { buildAiRequest } from '@/features/planner/aiRequest';

// Principiante mayor de 65 (30-11-2026): sin balísticos en las reglas ni en lo que se le ofrece a la
// IA, y su fila técnica salta los pasos con impulso. El banco de pruebas mostró que la IA le ponía
// swing y hike pass a un principiante de 70.

const NOW = new Date('2026-11-30T12:00:00');
const person = (patch: Partial<LocalProfile> = {}) =>
  ({
    displayName: 'P',
    birthDate: '1956-08-08', // 70 años
    level: 'beginner',
    kettlebellExperience: 'none',
    equipment: ['kettlebell', 'mat'],
    parkEquipment: [],
    kettlebellWeightsKg: [8, 12],
    kettlebellPairsKg: [],
    dumbbellWeightsKg: [],
    dumbbellPairsKg: [],
    conditions: [],
    excludedExerciseIds: [],
    updatedAt: 'x',
    disclaimerAcceptedAt: 'x',
    ...patch,
  }) as unknown as LocalProfile;
const isBallistic = (id: string) => EXERCISES_BY_ID.get(id)!.restrictionFlags.includes('ballistic');

test('solo el principiante con más de 65 años queda sin balísticos', () => {
  assert.equal(noBallistics(person(), NOW), true);
  assert.equal(noBallistics(person({ level: 'intermediate' }), NOW), false, 'con otra condición física, no');
  assert.equal(noBallistics(person({ birthDate: '1961-01-01' }), NOW), false, '65 años cumplidos: todavía no');
  assert.equal(noBallistics(person({ birthDate: '1960-11-30' }), NOW), true, 'cumple 66 hoy');
  assert.equal(noBallistics(person({ birthDate: '1960-12-01' }), NOW), false, 'cumple 66 mañana');
  assert.equal(noBallistics(person({ birthDate: null }), NOW), false, 'sin fecha de nacimiento, no');
});

test('los pasos con impulso de la fila son justo los balísticos del catálogo', () => {
  for (const s of LADDER) {
    for (const id of s.ids) assert.equal(isBallistic(id), !!s.impulse, `${s.name}: ${id}`);
  }
});

test('ningún balístico se le ofrece: ni a las reglas, ni a la IA, ni para cambiar un ejercicio', () => {
  const p = person();
  assert.ok(filterExercisesForUser(EXERCISES, { ...p, birthDate: '1990-01-01' }).some((e) => isBallistic(e.id)));
  assert.ok(!filterExercisesForUser(EXERCISES, p).some((e) => isBallistic(e.id)));

  const week = {
    days: defaultWeekConfig().days.map((d) => applyDayChoice(d, ['mon', 'wed', 'fri'].includes(d.day) ? STRENGTH_DAY : [])),
  };
  const request = buildAiRequest(week, p, EXERCISES, [], null, null, NOW.getTime());
  const offered = request.candidates.map((c) => c.id);
  assert.ok(offered.length > 0);
  assert.deepEqual(offered.filter(isBallistic), []);

  for (let seed = 1; seed <= 10; seed++) {
    const plan = generateWeekByRules(week, p, EXERCISES, [], seed);
    const used = plan.days.flatMap((d) => d.blocks.flatMap((b) => b.slots.map((s) => s.exerciseId)));
    assert.ok(used.length > 0);
    assert.deepEqual(used.filter(isBallistic), [], `semilla ${seed}`);
  }
});

const DAY = 864e5;
const START = Date.parse('2026-01-05T10:00:00.000Z');
let n = 0;
const session = (day: number, ids: string[], pain = 0): WorkoutSession => {
  const t = new Date(START + day * DAY).toISOString();
  return {
    id: `s${n++}`,
    day: 'mon',
    location: 'home',
    startedAt: t,
    finishedAt: t,
    completed: true,
    sets: ids.map((exerciseId) => ({
      exerciseId,
      setNo: 1,
      targetReps: 8,
      repsDone: 8,
      durationSec: null,
      weightKg: 8,
      rpe: 7,
      painFlag: pain >= 2,
      painLevel: pain as 0,
      techniqueOk: true,
    })),
  } as WorkoutSession;
};
const BASE = ['hinge_wall_touch', 'kb_deadlift', 'kb_goblet_squat', 'kb_row'];
const at = (day: number) => START + day * DAY;
const opts = (day: number) => ({ now: at(day), noImpulse: true });

test('su fila salta los pasos con impulso y termina en la levantada turca', () => {
  assert.deepEqual([nextLadderStep(4, true), nextLadderStep(8, true), nextLadderStep(9, true), nextLadderStep(11, true)], [8, 9, 11, null]);
  // Tras la base pasa directo al press militar (sin hike pass ni swings).
  const base = [session(0, BASE), session(2, BASE)];
  assert.equal(ladderStep(base, 1, opts(3)), 8);
  assert.equal(ladderStep(base, 1, { now: at(3) }), 5, 'los demás siguen al hike pass');
  // Press militar (2 semanas) → peso muerto a una mano → levantada turca, saltando el swing a una mano.
  const press = [...base, session(3, ['kb_press']), session(5, ['kb_press'])];
  assert.equal(ladderStep(press, 1, opts(20)), 9);
  const suitcase = [...press, session(21, ['kb_suitcase_deadlift']), session(23, ['kb_suitcase_deadlift'])];
  assert.equal(ladderStep(suitcase, 1, opts(40)), 11);
  const tgu = [...suitcase, session(41, ['kb_turkish_get_up']), session(43, ['kb_turkish_get_up'])];
  assert.equal(ladderStep(tgu, 1, opts(90)), 11, 'la levantada turca es su último paso');
  assert.match(ladderNextNote(11, true), /último paso de tu camino/);
  assert.match(ladderNextNote(4, true), /Siguiente: Press militar/);
  // El dolor en el press lo devuelve a la base, no a un swing.
  assert.equal(ladderStep([...press, session(6, ['kb_press'], 2)], 1, opts(7)), 4);
  // Si declaró saber lo básico (paso 7, swing), parte en el press; si la domina (12), en la levantada turca.
  assert.equal(ladderStep([], 7, opts(0)), 8);
  assert.equal(ladderStep([], 12, opts(0)), 11);
});

test('el ciclo usa la fila sin impulso para el principiante mayor de 65', () => {
  const days = defaultWeekConfig().days;
  assert.equal(cycleInfo([], person({ kettlebellExperience: 'basic' }), days, NOW).stage, 8);
  assert.equal(cycleInfo([], person({ kettlebellExperience: 'basic', birthDate: '1990-01-01' }), days, NOW).stage, 7);
});
