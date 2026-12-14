import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { EXERCISES } from '@/data/exercises.seed';
import { clockNow, planningAt } from '@/domain/clock';
import { cycleInfo } from '@/domain/cycle';
import { generateWeekByRules, weekLocks } from '@/domain/generator';
import {
  type DayConfig,
  type DayOfWeek,
  type LocalProfile,
  StoredWeekPlan,
  type UpcomingWeekPlan,
  type WorkoutSession,
} from '@/domain/schema';
import { activeSport, newSport, withSport } from '@/domain/sports';
import { weekFocus } from '@/domain/strength';
import { keepUpcoming, promoteUpcoming, upcomingFor, withUpcoming } from '@/domain/upcoming';
import {
  aheadMonday,
  applyDayChoice,
  canArmUpcoming,
  dayDate,
  dayHashes,
  defaultWeekConfig,
  isFromPastWeek,
  mondayKey,
  nextMonday,
  planDate,
  staleDays,
  STRENGTH_DAY,
} from '@/domain/week';
import { buildAiRequest } from '@/features/planner/aiRequest';

// La semana siguiente se arma desde el domingo a las 21:00 y pasa a ser la vigente apenas está lista.
// Todo su cálculo debe salir igual que si se armara el lunes.

const SUNDAY_EVENING = new Date('2026-12-06T21:30:00'); // domingo
const MONDAY = new Date('2026-12-07T00:00:00');
const profile = {
  displayName: 'P',
  level: 'intermediate',
  equipment: ['kettlebell', 'mat'],
  parkEquipment: [],
  kettlebellWeightsKg: [12, 16],
  kettlebellPairsKg: [],
  dumbbellWeightsKg: [],
  dumbbellPairsKg: [],
  conditions: [],
  excludedExerciseIds: [],
  kettlebellExperience: 'basic',
  updatedAt: 'x',
  disclaimerAcceptedAt: 'x',
} as unknown as LocalProfile;

const strength: DayOfWeek[] = ['mon', 'tue', 'thu', 'fri'];
// Pádel solo la semana que viene, el martes: esa semana el martes va sin piernas.
const padelNextWeek = withSport(newSport('padel', MONDAY), { intensity: 'hard' }, MONDAY);
const week = {
  days: defaultWeekConfig().days.map((d) => {
    const cfg = applyDayChoice(d, strength.includes(d.day) ? STRENGTH_DAY : []);
    return d.day === 'tue' ? { ...cfg, sport: padelNextWeek } : cfg;
  }),
} as { days: DayConfig[] };

const session = (date: string, day: DayOfWeek): WorkoutSession => ({
  id: `s-${date}`,
  day,
  location: 'home',
  startedAt: `${date}T10:00:00.000Z`,
  finishedAt: `${date}T11:00:00.000Z`,
  completed: true,
  sets: [
    {
      exerciseId: 'kb_deadlift',
      setNo: 1,
      targetReps: 10,
      repsDone: 10,
      durationSec: null,
      weightKg: 12,
      rpe: 7,
      painFlag: false,
      painLevel: 0,
    },
  ],
});
// Semanas cumplidas desde el 9-11-2026; la que termina este domingo también se cumplió.
const history = ['2026-11-09', '2026-11-11', '2026-11-16', '2026-11-18', '2026-11-23', '2026-11-25', '2026-11-30', '2026-12-02'].map(
  (d, i) => session(d, i % 2 ? 'thu' : 'mon'),
);

const stored = (generatedAt: string, extra: Partial<StoredWeekPlan> = {}): StoredWeekPlan => ({
  days: [{ day: 'mon', location: 'home', blocks: [] }],
  summary: 'actual',
  generatedAt,
  generator: 'llm',
  configHash: 'h',
  plannedByWeek: { '2026-11-30': 4 },
  ...extra,
});
const upcoming: UpcomingWeekPlan = {
  days: [{ day: 'tue', location: 'home', blocks: [] }],
  summary: 'siguiente',
  generatedAt: SUNDAY_EVENING.toISOString(),
  generator: 'llm',
  configHash: 'h2',
  forWeek: '2026-12-07',
};

test('la semana siguiente se ofrece el domingo desde las 21:00 (hora del teléfono)', () => {
  assert.equal(canArmUpcoming(new Date('2026-12-06T20:59:00')), false);
  assert.equal(canArmUpcoming(new Date('2026-12-06T21:00:00')), true);
  assert.equal(canArmUpcoming(new Date('2026-12-06T23:59:00')), true);
  assert.equal(canArmUpcoming(new Date('2026-12-07T00:01:00')), false);
  assert.equal(canArmUpcoming(new Date('2026-12-05T22:00:00')), false);
  assert.equal(mondayKey(nextMonday(SUNDAY_EVENING)), '2026-12-07');
});

test('armada el domingo, sale igual que si se armara el lunes', () => {
  const run = () => ({
    cycle: cycleInfo(history, profile, week.days),
    focus: weekFocus(week.days),
    hashes: dayHashes(week, 'x'),
    rules: generateWeekByRules(week, profile, EXERCISES, history, 42),
    request: buildAiRequest(week, profile, EXERCISES, history, null),
  });
  const onSunday = planningAt(MONDAY, run);
  mock.timers.enable({ apis: ['Date'], now: MONDAY });
  try {
    assert.deepEqual(onSunday, run());
  } finally {
    mock.timers.reset();
  }
  // Y no es lo mismo que calcularla con la fecha del domingo: el pádel puntual es de la semana que viene.
  assert.equal(onSunday.focus.tue?.focus, 'upper');
  assert.equal(activeSport(week.days[1], SUNDAY_EVENING), null);
  assert.notDeepEqual(onSunday.hashes, planningAt(SUNDAY_EVENING, () => dayHashes(week, 'x')));
});

test('la semana nueva rota: la del domingo cuenta como de la semana pasada', () => {
  const current = stored('2026-11-30T09:00:00', { cycleBlock: cycleInfo(history, profile, week.days, MONDAY).blockStart });
  const block = current.cycleBlock!;
  assert.equal(planningAt(SUNDAY_EVENING, () => weekLocks(current, block, EXERCISES, week.days)).rotate, false);
  assert.equal(planningAt(MONDAY, () => weekLocks(current, block, EXERCISES, week.days)).rotate, true);
  // planningAt solo dura lo que dura la función.
  assert.ok(Math.abs(clockNow() - Date.now()) < 1000);
});

test('la semana siguiente pasa a ser la vigente apenas está lista, y se muestra con las fechas de su semana', () => {
  const current = stored('2026-11-30T09:00:00');
  const both = withUpcoming(current, upcoming); // como la guardaba la 1.33.0
  assert.equal(upcomingFor(both, MONDAY), upcoming);
  // Ya el domingo la nueva pasa a ser la vigente, con el registro de días planificados.
  const sunday = promoteUpcoming(both, SUNDAY_EVENING)!;
  assert.equal(sunday.summary, 'siguiente');
  assert.equal(sunday.upcoming, undefined);
  assert.deepEqual(sunday.plannedByWeek, { '2026-11-30': 4 });
  assert.equal(upcomingFor(sunday, MONDAY), sunday);
  assert.equal(upcomingFor(current, MONDAY), null);
  // No es de una semana pasada: no pide armar otra.
  assert.equal(isFromPastWeek(sunday, SUNDAY_EVENING), false);
  assert.equal(isFromPastWeek(sunday, new Date('2026-12-09T10:00:00')), false);
  assert.equal(isFromPastWeek(sunday, new Date('2026-12-14T10:00:00')), true);
  // El domingo se muestra con los días de la semana que viene; el lunes, con los de hoy.
  assert.equal(aheadMonday(sunday, SUNDAY_EVENING)?.getTime(), MONDAY.getTime());
  assert.equal(dayDate('sun', planDate(sunday, SUNDAY_EVENING)).getDate(), 13);
  assert.equal(aheadMonday(sunday, new Date('2026-12-07T08:00:00')), null);
  assert.equal(planDate(current, SUNDAY_EVENING), SUNDAY_EVENING);
  assert.equal(aheadMonday(null, SUNDAY_EVENING), null);
  // Sin semana que espera, nada cambia.
  assert.equal(promoteUpcoming(current, SUNDAY_EVENING), current);
});

test('sin semana guardada, la nueva espera junto a una vacía de otra semana', () => {
  const shell = withUpcoming(null, upcoming);
  assert.equal(shell.days.length, 0);
  assert.equal(isFromPastWeek(shell, SUNDAY_EVENING), true);
  assert.equal(promoteUpcoming(shell, MONDAY)!.summary, 'siguiente');
});

test('al cambiar la semana vigente se conserva la que espera, salvo que ya le tocara', () => {
  const both = withUpcoming(stored('2026-11-30T09:00:00'), upcoming);
  assert.deepEqual(keepUpcoming(both, SUNDAY_EVENING), { upcoming });
  assert.deepEqual(keepUpcoming(both, MONDAY), {});
  assert.deepEqual(keepUpcoming(null, SUNDAY_EVENING), {});
});

test('la semana que espera se guarda y se lee con la semana; sin ella, todo sigue igual', () => {
  const both = withUpcoming(stored('2026-11-30T09:00:00'), upcoming);
  assert.deepEqual(StoredWeekPlan.parse(JSON.parse(JSON.stringify(both))), both);
  const old = stored('2026-11-30T09:00:00');
  assert.deepEqual(StoredWeekPlan.parse(old), old);
});

test('la semana armada el domingo no aparece con días cambiados (incidente del 13-12-2026)', () => {
  // Sus huellas se calculan como si fuera el lunes: con el pádel de esa semana, el martes cambia.
  const hashes = planningAt(MONDAY, () => dayHashes(week, 'x'));
  const ahead = stored(SUNDAY_EVENING.toISOString(), {
    forWeek: '2026-12-07',
    dayHashes: hashes,
    days: week.days.filter((d) => d.active).map((d) => ({ day: d.day, location: 'home', blocks: [] })),
  });
  mock.timers.enable({ apis: ['Date'], now: SUNDAY_EVENING });
  try {
    assert.ok(aheadMonday(ahead));
    assert.deepEqual([...staleDays(ahead, week, 'x')], []);
    // Un cambio de verdad en un día sí se nota.
    const changed = { days: week.days.map((d) => (d.day === 'mon' ? { ...d, availableMinutes: d.availableMinutes + 10 } : d)) };
    assert.deepEqual([...staleDays(ahead, changed, 'x')], ['mon']);
  } finally {
    mock.timers.reset();
  }
});

test('a la IA no llega un deporte de otra semana (incidente del 13-12-2026)', () => {
  type Day = { day: string; sport?: unknown; sportGuide?: string };
  const daysAt = (at: Date) =>
    planningAt(at, () => buildAiRequest(week, profile, EXERCISES, history, null).week as unknown as Day[]);
  // La semana del pádel: va como guía, nunca el deporte guardado tal cual.
  const padelWeek = daysAt(MONDAY);
  assert.ok(padelWeek.some((d) => d.sportGuide));
  assert.ok(padelWeek.every((d) => !('sport' in d)));
  // La semana siguiente: el pádel puntual ya no está, ni como guía.
  const after = daysAt(new Date('2026-12-14T00:00:00'));
  assert.ok(after.every((d) => !('sport' in d) && !d.sportGuide));
});
