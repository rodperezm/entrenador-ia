import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES, EXERCISES_BY_ID } from '@/data/exercises.seed';
import { planningAt } from '@/domain/clock';
import { cycleInfo } from '@/domain/cycle';
import { explainWeek } from '@/domain/explain';
import { generateWeekByRules } from '@/domain/generator';
import type { BodyZone, GeneratedWeekPlan, LocalProfile, WorkoutSession } from '@/domain/schema';
import { applyDayChoice, defaultWeekConfig, STRENGTH_DAY } from '@/domain/week';
import { arrivalPainZones, loadsZone } from '@/domain/zones';
import { buildAiRequest } from '@/features/planner/aiRequest';

// Si la semana pasada llegó con dolor moderado o fuerte en una zona, la Fuerza de la semana nueva va
// sin ejercicios que carguen esa zona, en las reglas y en lo que se le ofrece a la IA. El banco de
// pruebas mostró que la IA dejaba sentadilla con peso tras llegar con dolor de rodilla.

const NOW = new Date('2026-11-30T09:00:00'); // lunes
const DAY = 864e5;
let n = 0;
const arrived = (daysAgo: number, zone: BodyZone | null, level = 2): WorkoutSession => {
  const t = new Date(NOW.getTime() - daysAgo * DAY).toISOString();
  return {
    id: `a${n++}`,
    day: 'mon',
    location: 'home',
    startedAt: t,
    finishedAt: t,
    completed: true,
    checkIn: zone ? { arrival: 'pain', painZone: zone, painLevel: level } : { arrival: 'normal' },
    sets: [
      {
        exerciseId: 'kb_deadlift',
        setNo: 1,
        targetReps: 8,
        repsDone: 8,
        durationSec: null,
        weightKg: 12,
        rpe: 7,
        painFlag: false,
        painLevel: 0,
        techniqueOk: true,
      },
    ],
  } as WorkoutSession;
};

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
const loadsKnee = (id: string) => loadsZone(EXERCISES_BY_ID.get(id)!, 'knee');

test('cuenta el dolor moderado o fuerte al llegar desde el lunes anterior', () => {
  const t = NOW.getTime();
  assert.deepEqual(arrivalPainZones([arrived(3, 'knee')], t), ['knee']);
  assert.deepEqual(arrivalPainZones([arrived(3, 'knee', 3), arrived(5, 'shoulder')], t), ['knee', 'shoulder']);
  assert.deepEqual(arrivalPainZones([arrived(3, 'knee', 1)], t), [], 'una molestia leve no cambia la semana');
  assert.deepEqual(arrivalPainZones([arrived(3, null)], t), []);
  assert.deepEqual(arrivalPainZones([arrived(9, 'knee')], t), [], 'de hace dos semanas ya no cuenta');
});

test('con dolor de rodilla al llegar, la Fuerza de la semana va sin lo que carga la rodilla', () => {
  planningAt(NOW, () => {
    const calm = mainOf(generateWeekByRules(week, profile, EXERCISES, [arrived(3, null)], 1));
    assert.ok(
      calm.some((s) => loadsKnee(s.exerciseId)),
      'sin dolor sí hay sentadillas o zancadas',
    );

    const history = [arrived(3, 'knee')];
    for (let seed = 1; seed <= 5; seed++) {
      const main = mainOf(generateWeekByRules(week, profile, EXERCISES, history, seed));
      assert.ok(main.length >= 4, `semilla ${seed}: la Fuerza no queda vacía`);
      assert.deepEqual(
        main.filter((s) => loadsKnee(s.exerciseId)).map((s) => s.exerciseId),
        [],
        `semilla ${seed}`,
      );
    }

    // A la IA tampoco se le ofrecen para Fuerza.
    const request = buildAiRequest(week, profile, EXERCISES, history, null, null, NOW.getTime());
    const forMain = request.candidates.filter((c) => c.blocks.includes('main_strength')).map((c) => c.id);
    assert.ok(forMain.length > 0);
    assert.deepEqual(forMain.filter(loadsKnee), []);
  });
});

test('la explicación de la semana lo dice, y la semana siguiente todo vuelve', () => {
  planningAt(NOW, () => {
    const history = [arrived(3, 'knee')];
    const plan = generateWeekByRules(week, profile, EXERCISES, history, 1);
    const why = explainWeek({
      days: plan.days,
      cycle: cycleInfo(history, profile, week.days),
      history,
      exercises: EXERCISES,
      weekDays: week.days,
      now: NOW.getTime(),
    }).why;
    assert.ok(why.some((w) => w.startsWith('La semana pasada llegaste con dolor en rodilla')));

    // Sin dolor, no se menciona.
    const calm = [arrived(3, null)];
    const calmWhy = explainWeek({
      days: generateWeekByRules(week, profile, EXERCISES, calm, 1).days,
      cycle: cycleInfo(calm, profile, week.days),
      history: calm,
      exercises: EXERCISES,
      weekDays: week.days,
      now: NOW.getTime(),
    }).why;
    assert.ok(!calmWhy.some((w) => w.includes('llegaste con dolor')));
  });
  // Una semana después, sin volver a marcar dolor, la rodilla vuelve a entrenarse.
  planningAt(new Date(NOW.getTime() + 7 * DAY), () => {
    const main = mainOf(generateWeekByRules(week, profile, EXERCISES, [arrived(3 + 7, 'knee')], 1));
    assert.ok(main.some((s) => loadsKnee(s.exerciseId)));
  });
});
