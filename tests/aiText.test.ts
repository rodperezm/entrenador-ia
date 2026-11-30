import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES, EXERCISES_BY_ID } from '@/data/exercises.seed';
import { guardAiPlan } from '@/domain/aiGuard';
import { cleanSummary, lastTimeNote, withoutClaims } from '@/domain/aiText';
import { planningAt } from '@/domain/clock';
import { cycleInfo } from '@/domain/cycle';
import { generateWeekByRules } from '@/domain/generator';
import type { GeneratedWeekPlan, LocalProfile, WorkoutSession } from '@/domain/schema';
import { applyDayChoice, defaultWeekConfig, STRENGTH_DAY } from '@/domain/week';

// De los textos de la IA quedan la técnica y el propósito. Lo que dice del pasado lo pone la app con
// los datos reales: el banco de pruebas mostró que la IA lo inventaba (317 fallas de explicación).

test('se quitan las frases sobre el pasado, los cambios o cómo llega la persona', () => {
  assert.equal(
    withoutClaims('Mantenemos 10 reps: completaste con esfuerzo 6. Baja en 3 s, sube rápido.'),
    'Baja en 3 s, sube rápido.',
  );
  assert.equal(withoutClaims('Subimos a 12 reps con 16 kg: hiciste 10 con esfuerzo 6,5.'), null);
  assert.equal(withoutClaims('Día moderado: UNA SERIE MENOS con 12 kg.'), null);
  assert.equal(withoutClaims('Llegas con energía: aprovecha.'), null);
  assert.equal(withoutClaims('La semana pasada te costó. Espalda neutra.'), 'Espalda neutra.');
  // Dos que el banco encontró después (corrida «arreglos-1-29»).
  assert.equal(withoutClaims('Tirón con 16 kg, menos repeticiones que antes; baja en 3 s, sube rápido.'), null);
  assert.equal(withoutClaims('Mismo peso de 12 kg y 12 reps, pero baja en 3 s.'), null);
  assert.equal(withoutClaims('Igual que antes: espalda neutra.'), null);
  // Técnica y propósito se quedan.
  for (const t of [
    'Activa el glúteo medio, que estabiliza la rodilla.',
    'Baja en 3 s y sube rápido, sentándote en la silla sin pausa para cuidar la rodilla.',
    'Remate de core para estabilizar el tronco.',
  ]) {
    assert.equal(withoutClaims(t), t);
  }
  assert.equal(withoutClaims(null), null);
});

const NOW = new Date('2026-11-30T09:00:00');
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
const session = (id: string): WorkoutSession => {
  const t = new Date(NOW.getTime() - 3 * 864e5).toISOString();
  return {
    id: 's1',
    day: 'thu',
    location: 'home',
    startedAt: t,
    finishedAt: t,
    completed: true,
    sets: [6.5, 7].map((rpe, i) => ({
      exerciseId: id,
      setNo: i + 1,
      targetReps: 10,
      repsDone: 10,
      durationSec: null,
      weightKg: 12,
      rpe,
      painFlag: false,
      painLevel: 0,
      techniqueOk: true,
    })),
  } as WorkoutSession;
};

test('el resumen no nombra ejercicios que no están ni otra semana del ciclo', () => {
  planningAt(NOW, () => {
    const plan = generateWeekByRules(week, profile, EXERCISES, [], 1);
    const cycle = cycleInfo([], profile, week.days);
    const inPlan = new Set(plan.days.flatMap((d) => d.blocks.flatMap((b) => b.slots.map((s) => s.exerciseId))));
    const absent = EXERCISES.find((e) => !inPlan.has(e.id) && e.name.es.length > 12)!;
    const summary = `Trabajamos todo el cuerpo con control. Incluimos ${absent.name.es} para variar. Semana ${cycle.week + 1} del ciclo, de máxima intensidad.`;
    assert.equal(cleanSummary(summary, plan.days, EXERCISES, cycle), 'Trabajamos todo el cuerpo con control.');
    assert.equal(cleanSummary('Subimos todo. Bajamos el resto.', plan.days, EXERCISES, cycle), '');
  });
});

test('lo de la última vez se dice con los datos registrados', () => {
  const e = EXERCISES_BY_ID.get('kb_goblet_squat')!;
  assert.equal(lastTimeNote(e, [session(e.id)]), 'La última vez: 2 × 10 · 12 kg, esfuerzo 7.');
  assert.equal(lastTimeNote(e, []), null);
});

test('en la semana de la IA, la nota inventada se cambia por la real', () => {
  planningAt(NOW, () => {
    const base = generateWeekByRules(week, profile, EXERCISES, [], 1);
    const target = base.days.flatMap((d) =>
      d.blocks.filter((b) => b.type === 'main_strength').flatMap((b) => b.slots),
    )[0].exerciseId;
    const history = [session(target)];
    const ai: GeneratedWeekPlan = {
      ...base,
      summary: 'Semana pensada para ti. Subimos las repeticiones porque completaste todo.',
      days: base.days.map((d) => ({
        ...d,
        blocks: d.blocks.map((b) => ({
          ...b,
          slots: b.slots.map((s) =>
            s.exerciseId === target ? { ...s, rationale: 'Subimos a 14 reps: completaste 12 con esfuerzo 5.' } : s,
          ),
        })),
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
    const notes = guarded.days.flatMap((d) =>
      d.blocks.flatMap((b) => b.slots.filter((s) => s.exerciseId === target).map((s) => s.rationale)),
    );
    assert.ok(notes.length > 0);
    for (const n of notes) assert.ok(!/completaste 12/.test(n ?? ''), `quedó: ${n}`);
    assert.ok(notes.some((n) => n?.startsWith('La última vez: 2 × 10')));
    assert.equal(guarded.summary, 'Semana pensada para ti.');
  });
});
