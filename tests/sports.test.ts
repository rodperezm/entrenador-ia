import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES, EXERCISES_BY_ID } from '@/data/exercises.seed';
import { guardAiPlan } from '@/domain/aiGuard';
import { generateDayByRules, generateWeekByRules } from '@/domain/generator';
import { type DayConfig, type DayOfWeek, type LocalProfile, WeekConfig } from '@/domain/schema';
import { activeSport, newSport, type Sport, sportFlags, sportGuide, sportWeekKey, withSport } from '@/domain/sports';
import { dayIntensity, weekFocus } from '@/domain/strength';
import { applyDayChoice, dayConfigHash, defaultWeekConfig, STRENGTH_DAY } from '@/domain/week';
import { buildAiRequest } from '@/features/planner/aiRequest';
import { withNeighborsRebuilt } from '@/features/planner/neighbors';

// Otro deporte (pádel, fútbol…): la Fuerza se acomoda. Ese día y el anterior van sin piernas, la
// exigencia baja según cuándo va y se evita lo que el deporte carga.

const NOW = new Date('2026-11-30T12:00:00'); // lunes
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

const padel = (patch: Partial<Sport> = {}) => withSport(newSport('padel', NOW), { repeat: true, ...patch }, NOW);
// Fuerza lunes, martes, jueves y viernes (semana dividida); `sports` agrega un deporte por día.
const weekWith = (sports: Partial<Record<DayOfWeek, Sport>>, strength: DayOfWeek[] = ['mon', 'tue', 'thu', 'fri']) =>
  ({
    days: defaultWeekConfig().days.map((d) => {
      const cfg = applyDayChoice(d, strength.includes(d.day) ? STRENGTH_DAY : []);
      const sport = sports[d.day];
      return sport ? { ...cfg, sport } : cfg;
    }),
  }) as { days: DayConfig[] };
const dayOf = (week: { days: DayConfig[] }, day: DayOfWeek) => week.days.find((d) => d.day === day)!;

test('con pádel el lunes, el lunes va de tren superior y la semana sigue pareja', () => {
  const plain = weekFocus(weekWith({}).days, NOW);
  assert.equal(plain.mon?.focus, 'lower');
  const focus = weekFocus(weekWith({ mon: padel() }).days, NOW);
  assert.equal(focus.mon?.focus, 'upper');
  const zones = Object.values(focus).map((z) => z!.focus);
  assert.equal(zones.filter((z) => z === 'lower').length, 2);
  assert.equal(zones.filter((z) => z === 'upper').length, 2);
});

test('el día antes de un deporte de piernas no lleva piernas; uno suave no cambia nada', () => {
  // Pádel el miércoles: el martes (Fuerza) queda sin piernas.
  assert.equal(weekFocus(weekWith({ wed: padel() }).days, NOW).tue?.focus, 'upper');
  assert.deepEqual(weekFocus(weekWith({ wed: padel({ intensity: 'easy' }) }).days, NOW), weekFocus(weekWith({}).days, NOW));
});

test('la exigencia de la Fuerza baja según cuándo va el deporte y cuán fuerte es', () => {
  const at = (sport: Sport) => dayIntensity(weekWith({ mon: sport }).days, 'mon', 'intermediate', NOW);
  assert.equal(dayIntensity(weekWith({}).days, 'mon', 'intermediate', NOW), 'intense');
  assert.equal(at(padel({ timing: 'after' })), 'moderate');
  assert.equal(at(padel({ timing: 'before', intensity: 'hard' })), 'light');
  assert.equal(at(padel({ timing: 'apart' })), 'intense');
  assert.equal(at(padel({ timing: 'apart', intensity: 'hard' })), 'moderate');
});

test('el mismo día se evita lo que el deporte carga; con el deporte antes, tampoco balísticos', () => {
  for (const timing of ['before', 'after'] as const) {
    const week = weekWith({ mon: padel({ timing }) });
    const flags = sportFlags(dayOf(week, 'mon'), NOW);
    // El agarre no se prohíbe: casi todo con kettlebell lo usa.
    assert.ok(flags.includes('overhead') && !flags.includes('grip_loaded'), flags.join());
    assert.equal(flags.includes('ballistic'), timing === 'before');
    for (let seed = 1; seed <= 10; seed++) {
      const plan = generateWeekByRules(week, profile, EXERCISES, [], seed);
      const mon = plan.days.find((d) => d.day === 'mon')!;
      // El día no se queda sin Fuerza.
      const main = mon.blocks.find((b) => b.type === 'main_strength')?.slots ?? [];
      assert.ok(main.length >= 3, `Fuerza con ${main.length} ejercicios (${timing}, semilla ${seed})`);
      // Sin remate de brazos: el antebrazo llega descansado al pádel.
      assert.ok(!main.some((s) => s.role === 'C' && ['biceps', 'triceps', 'forearms'].some((m) => EXERCISES_BY_ID.get(s.exerciseId)!.anatomy.primary.some((p) => p.muscle === m))), 'remate de brazos');
      // La elongación no carga: puede llevar brazos sobre la cabeza.
      for (const s of mon.blocks.filter((b) => b.type !== 'cooldown').flatMap((b) => b.slots)) {
        const e = EXERCISES_BY_ID.get(s.exerciseId)!;
        assert.ok(!e.restrictionFlags.some((f) => flags.includes(f)), `${e.name.es} (${timing}, semilla ${seed})`);
      }
    }
  }
  assert.deepEqual(sportFlags(dayOf(weekWith({ mon: padel({ timing: 'apart' }) }), 'mon'), NOW), []);
});

test('un deporte puntual solo cuenta en su semana', () => {
  const once = withSport(newSport('football', NOW), {}, NOW);
  assert.equal(once.week, sportWeekKey(NOW));
  const cfg = { ...dayOf(weekWith({}), 'sat'), sport: once };
  assert.ok(activeSport(cfg, NOW));
  assert.equal(activeSport(cfg, new Date('2026-12-08T12:00:00')), null);
});

test('la huella del día con deporte no cambia al guardar y volver a leer la semana', () => {
  const week = weekWith({ mon: padel({ timing: 'after' }) });
  const reloaded = WeekConfig.parse(JSON.parse(JSON.stringify(week)));
  assert.equal(dayConfigHash(dayOf(reloaded, 'mon'), 'x', reloaded), dayConfigHash(dayOf(week, 'mon'), 'x', week));
});

test('la IA recibe el deporte en palabras, y si no respeta lo que se evita, esa parte la arman las reglas', () => {
  const week = weekWith({ mon: padel({ timing: 'after' }) });
  const request = buildAiRequest(week, profile, EXERCISES, [], null, null, NOW.getTime());
  const mon = request.week.find((d) => d.day === 'mon') as { sportGuide?: string };
  assert.match(mon.sportGuide ?? '', /pádel/);
  assert.match(sportGuide(week.days, 'mon', NOW) ?? '', /Después juegas/);
  // Lo que «respondería» la IA: un press sobre la cabeza el día del pádel.
  const answer = generateWeekByRules(weekWith({}), profile, EXERCISES, [], 1);
  const overhead = EXERCISES.find((e) => e.restrictionFlags.includes('overhead') && e.blockTypes.includes('warmup'))!;
  const withPress = answer.days.map((d) =>
    d.day === 'mon'
      ? { ...d, blocks: d.blocks.map((b) => (b.type === 'warmup' ? { ...b, slots: [...b.slots, { ...b.slots[0], exerciseId: overhead.id }] } : b)) }
      : d,
  );
  const guarded = guardAiPlan(
    { ...answer, days: withPress },
    { days: week.days, profile, exercises: EXERCISES, history: [], lockedByDay: {}, mainCandidates: EXERCISES.map((e) => e.id) },
  );
  const ids = guarded.days.find((d) => d.day === 'mon')!.blocks.flatMap((b) => b.slots.map((s) => s.exerciseId));
  assert.ok(!ids.includes(overhead.id));
});

test('al agregar un deporte, los días vecinos que quedan desactualizados se rehacen con reglas', () => {
  const week = weekWith({});
  const plan = generateWeekByRules(week, profile, EXERCISES, [], 1);
  const hashes = Object.fromEntries(week.days.map((d) => [d.day, dayConfigHash(d, 'x', week)]));
  const base = { ...plan, generatedAt: NOW.toISOString(), generator: 'rules' as const, configHash: '', dayHashes: hashes };
  // Pádel el viernes: el jueves (tren inferior) debe pasar a tren superior.
  assert.equal(weekFocus(week.days, NOW).thu?.focus, 'lower');
  const nextWeek = { days: week.days.map((d) => (d.day === 'fri' ? { ...d, sport: padel() } : d)) };
  const p = { ...profile, trainingUpdatedAt: 'x' } as LocalProfile;
  const next = withNeighborsRebuilt({ base, day: 'fri', week, nextWeek, profile: p, sessions: [], now: NOW });
  assert.ok(next);
  assert.equal(next!.dayHashes!.thu, dayConfigHash(dayOf(nextWeek, 'thu'), 'x', nextWeek));
  const thu = next!.days.find((d) => d.day === 'thu')!;
  const legs = thu.blocks
    .filter((b) => b.type === 'main_strength')
    .flatMap((b) => b.slots)
    .map((s) => EXERCISES_BY_ID.get(s.exerciseId)!.movementPattern)
    .filter((m) => ['squat', 'lunge', 'hinge'].includes(m));
  assert.deepEqual(legs, []);
});

// Prueba en el teléfono, 29-11-2026: con pádel el lunes, ese día pasó de tren inferior a superior y
// «Rehacer» conservó solo los dos fijos de tren superior (press de suelo y remo): quedaron 2 de Fuerza.
test('si la zona del día cambia o quedan pocos fijos, la Fuerza se completa', () => {
  const week = weekWith({ mon: padel({ timing: 'apart' }) });
  const mon = dayOf(week, 'mon');
  for (const locked of [
    ['kb_floor_press', 'kb_row_2h', 'kb_goblet_squat', 'kb_deadlift'], // tenía piernas: se caen
    ['kb_floor_press', 'kb_row_2h'], // ya venía corto
  ]) {
    for (let seed = 1; seed <= 5; seed++) {
      const day = generateDayByRules(mon, [], profile, EXERCISES, [], seed, locked, week.days);
      const main = day.blocks.find((b) => b.type === 'main_strength')?.slots.map((s) => s.exerciseId) ?? [];
      assert.ok(main.length >= 4, `${locked.join(',')} semilla ${seed}: ${main.join(', ')}`);
      assert.ok(main.includes('kb_floor_press') && main.includes('kb_row_2h'), 'conserva los fijos que sirven');
      assert.ok(!main.includes('kb_goblet_squat') && !main.includes('kb_deadlift'), 'sin piernas el día del pádel');
    }
  }
});
