import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES, EXERCISES_BY_ID } from '@/data/exercises.seed';
import { guardAiPlan } from '@/domain/aiGuard';
import { planningAt } from '@/domain/clock';
import { generateWeekByRules } from '@/domain/generator';
import { backFromPause, holdVolume } from '@/domain/progression';
import type { ExerciseSlot, GeneratedWeekPlan, LocalProfile, WorkoutSession } from '@/domain/schema';
import { applyDayChoice, defaultWeekConfig, STRENGTH_DAY } from '@/domain/week';

// Cuando a la persona le fue mal en un ejercicio (no lo completó, esfuerzo 9,5 o más, «Fue mucho»…)
// o vuelve de una pausa, su volumen no sube la semana siguiente. El banco de pruebas mostró que la IA
// le subía de 2×10 a 3×12 a un hombre de 70 años que había marcado esfuerzo 10, y que el ajuste a los
// minutos también podía sumar series.

const NOW = new Date('2026-11-30T09:00:00');
const DAY = 864e5;
const goblet = EXERCISES_BY_ID.get('kb_goblet_squat')!;
const slot = (patch: Partial<ExerciseSlot> = {}): ExerciseSlot =>
  ({
    exerciseId: goblet.id,
    sets: 3,
    reps: 12,
    durationSec: null,
    weightKg: 12,
    restSec: 90,
    rationale: null,
    ...patch,
  }) as ExerciseSlot;

let n = 0;
const session = (
  daysAgo: number,
  id: string,
  {
    sets = 2,
    reps = 10,
    done = reps,
    rpe = 7,
    weight = 8,
    feeling,
  }: Partial<{
    sets: number;
    reps: number;
    done: number;
    rpe: number;
    weight: number;
    feeling: WorkoutSession['feeling'];
  }> = {},
): WorkoutSession => {
  const t = new Date(NOW.getTime() - daysAgo * DAY).toISOString();
  return {
    id: `h${n++}`,
    day: 'mon',
    location: 'home',
    startedAt: t,
    finishedAt: t,
    completed: true,
    feeling,
    sets: Array.from({ length: sets }, (_, i) => ({
      exerciseId: id,
      setNo: i + 1,
      targetReps: reps,
      repsDone: done,
      durationSec: null,
      weightKg: weight,
      rpe,
      painFlag: false,
      painLevel: 0,
      techniqueOk: true,
    })),
  } as WorkoutSession;
};
const hold = (s: ExerciseSlot, history: WorkoutSession[]) => holdVolume(s, goblet, history, NOW.getTime());

test('con esfuerzo 10 o sin completar, no suben las series', () => {
  const hard = hold(slot(), [session(3, goblet.id, { rpe: 10 })]);
  assert.equal(hard.sets, 2);
  assert.equal(hard.rationale, 'Sin subir series: la última vez te costó demasiado.');
  const unfinished = hold(slot(), [session(3, goblet.id, { reps: 10, done: 7 })]);
  assert.equal(unfinished.sets, 2);
  // Si ya va con las mismas series, no se toca nada (ni la explicación).
  assert.deepEqual(hold(slot({ sets: 2 }), [session(3, goblet.id, { rpe: 10 })]), slot({ sets: 2 }));
});

test('si le fue bien, el volumen puede subir', () => {
  assert.deepEqual(hold(slot(), [session(3, goblet.id, { rpe: 7 })]), slot());
});

test('«Fue mucho» dos veces seguidas: una serie menos, nunca bajo 2', () => {
  const once = hold(slot(), [session(3, goblet.id, { sets: 3, feeling: 'too_much' })]);
  assert.equal(once.sets, 3, 'una vez: mismas series que la última vez');
  const twice = [
    session(3, goblet.id, { sets: 3, feeling: 'too_much' }),
    session(6, goblet.id, { sets: 3, feeling: 'too_much' }),
  ];
  assert.equal(hold(slot({ sets: 4 }), twice).sets, 2);
  const twiceAtTwo = [
    session(3, goblet.id, { sets: 2, feeling: 'too_much' }),
    session(6, goblet.id, { sets: 2, feeling: 'too_much' }),
  ];
  assert.equal(hold(slot(), twiceAtTwo).sets, 2);
});

test('tras dos semanas sin entrenar se retoma con lo de la última vez', () => {
  const old = [session(17, goblet.id, { rpe: 7 })];
  assert.equal(backFromPause(old, NOW.getTime()), true);
  assert.equal(backFromPause([session(10, goblet.id)], NOW.getTime()), false);
  const back = hold(slot(), old);
  assert.deepEqual([back.sets, back.reps, back.weightKg], [2, 10, 8]);
  assert.match(back.rationale ?? '', /pausa/);
});

// Lunes y jueves de Fuerza, 45 minutos.
const week = {
  days: defaultWeekConfig().days.map((d) => ({
    ...applyDayChoice(d, ['mon', 'thu'].includes(d.day) ? STRENGTH_DAY : []),
    availableMinutes: 45,
  })),
};
const profile = {
  displayName: 'P',
  birthDate: '1980-01-01',
  level: 'intermediate',
  kettlebellExperience: 'basic',
  equipment: ['kettlebell', 'mat', 'chair'],
  parkEquipment: [],
  kettlebellWeightsKg: [8, 12, 16],
  kettlebellPairsKg: [],
  dumbbellWeightsKg: [],
  dumbbellPairsKg: [],
  conditions: [],
  excludedExerciseIds: [],
  updatedAt: 'x',
  disclaimerAcceptedAt: 'x',
} as unknown as LocalProfile;
const mainOf = (plan: GeneratedWeekPlan) =>
  plan.days.flatMap((d) => d.blocks.filter((b) => b.type === 'main_strength').flatMap((b) => b.slots));

test('ni la IA ni el ajuste a los minutos le suben las series a lo que le costó', () => {
  planningAt(NOW, () => {
    const base = generateWeekByRules(week, profile, EXERCISES, [], 1);
    const target = mainOf(base)[0].exerciseId;
    const history = [session(3, target, { sets: 2, rpe: 10, weight: 12 })];
    // La IA propone 5 series en todo.
    const ai: GeneratedWeekPlan = {
      ...base,
      days: base.days.map((d) => ({
        ...d,
        blocks: d.blocks.map((b) =>
          b.type === 'main_strength' ? { ...b, slots: b.slots.map((s) => ({ ...s, sets: 5 })) } : b,
        ),
      })),
    };
    const guarded = guardAiPlan(ai, {
      days: week.days,
      profile,
      exercises: EXERCISES,
      history,
      lockedByDay: {},
      mainCandidates: [],
    });
    const hit = mainOf(guarded).filter((s) => s.exerciseId === target);
    assert.ok(hit.length > 0);
    for (const s of hit) assert.ok(s.sets <= 2, `IA: ${s.sets} series`);

    const rules = mainOf(generateWeekByRules(week, profile, EXERCISES, history, 1)).filter(
      (s) => s.exerciseId === target,
    );
    for (const s of rules) assert.ok(s.sets <= 2, `reglas: ${s.sets} series`);
  });
});
