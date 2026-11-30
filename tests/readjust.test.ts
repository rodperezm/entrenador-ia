import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DayPlan, StoredWeekPlan, WorkoutSession } from '@/domain/schema';
import { applyDayChoice, defaultWeekConfig, STRENGTH_DAY } from '@/domain/week';
import { mergeReadjusted, remainingDays } from '@/features/planner/readjust';

// Reajustar con IA a mitad de semana: solo los días que faltan; lo ya pasado (o entrenado hoy) queda igual.

const NOW = new Date('2026-12-02T10:00:00'); // miércoles
const days = defaultWeekConfig().days.map((d) =>
  applyDayChoice(d, ['mon', 'wed', 'fri'].includes(d.day) ? STRENGTH_DAY : []),
);
const session = (iso: string) => ({ finishedAt: iso }) as WorkoutSession;

test('faltan los días activos de hoy en adelante; hoy no, si ya entrenó', () => {
  assert.deepEqual(remainingDays(days, [], NOW), ['wed', 'fri']);
  assert.deepEqual(remainingDays(days, [session('2026-12-02T08:00:00')], NOW), ['fri']);
});

test('lo reajustado reemplaza solo los días que faltan, con su huella al día', () => {
  const day = (d: DayPlan['day'], tag: string) => ({ day: d, location: 'home', blocks: [], tag }) as unknown as DayPlan;
  const plan = {
    days: [day('mon', 'viejo'), day('wed', 'viejo'), day('fri', 'viejo')],
    summary: 'antes',
    generatedAt: 'x',
    generator: 'rules',
    configHash: 'c',
    dayHashes: { mon: 'm0', wed: 'w0', fri: 'f0' },
  } as StoredWeekPlan;
  const ai = { days: [day('wed', 'nuevo'), day('fri', 'nuevo'), day('mon', 'no debe entrar')], summary: 'después' };
  const merged = mergeReadjusted(plan, ai, ['wed', 'fri'], (d) => `${d}1`);
  assert.deepEqual(
    merged.days.map((d) => `${d.day}:${(d as unknown as { tag: string }).tag}`),
    ['mon:viejo', 'wed:nuevo', 'fri:nuevo'],
  );
  assert.deepEqual(merged.dayHashes, { mon: 'm0', wed: 'wed1', fri: 'fri1' });
  assert.equal(merged.generator, 'llm');
});
