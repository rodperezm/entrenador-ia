import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXERCISES } from '../src/data/exercises.seed';
import { MEDICAL_CONDITIONS } from '../src/domain/catalog';
import {
  CARE_ZONES,
  careZoneLines,
  careZonesOf,
  careZonesYours,
  protectedCount,
  protectionNotice,
  setZoneCases,
  toggleZone,
  unknownConditions,
} from '../src/domain/careZones';

test('cada condición del catálogo pertenece a una sola zona, y cada caso existe en el catálogo', () => {
  const cases = CARE_ZONES.flatMap((z) => z.cases.map((c) => c.conditionId));
  assert.equal(new Set(cases).size, cases.length);
  assert.deepEqual([...cases].sort(), MEDICAL_CONDITIONS.map((m) => m.id).sort());
  for (const z of CARE_ZONES.filter((x) => x.cases.length > 1)) {
    assert.ok(z.ask, `${z.id} pregunta cuándo molesta`);
    assert.ok(z.cases.every((c) => c.label), `${z.id}: cada caso tiene su texto`);
  }
});

test('marcar una zona guarda la condición de siempre con sus movimientos sugeridos; desmarcarla la quita al tiro', () => {
  const on = toggleZone([], 'low_back');
  const lumbar = MEDICAL_CONDITIONS.find((m) => m.id === 'low_back_pain')!;
  assert.deepEqual(on, [{ conditionId: 'low_back_pain', activeFlags: lumbar.suggestedFlags, notes: null }]);
  assert.deepEqual(toggleZone(on, 'low_back'), []);
});

test('hombro y rodilla aceptan uno o dos casos, y conservan lo que la persona ya había ajustado', () => {
  const custom = [{ conditionId: 'patellofemoral_pain', activeFlags: ['jumping' as const], notes: 'mío' }];
  const both = setZoneCases(custom, 'knee', ['patellofemoral_pain', 'patellar_tendinopathy']);
  assert.deepEqual(both[0], custom[0]);
  assert.equal(both.length, 2);
  assert.deepEqual(careZoneLines(both), ['Rodilla (al agacharme o subir escaleras y al saltar o correr)']);
  assert.deepEqual(setZoneCases(both, 'knee', []), []);
});

test('el aviso nombra las zonas en el orden del cuerpo y no existe sin zonas', () => {
  assert.equal(protectionNotice([]), null);
  const two = toggleZone(toggleZone([], 'knee'), 'neck');
  assert.deepEqual(
    careZonesOf(two).map((z) => z.id),
    ['neck', 'knee'],
  );
  assert.equal(careZonesYours(two), 'tu cuello ni tu rodilla');
  assert.equal(
    protectionNotice(two),
    'Sin ejercicios que carguen tu cuello ni tu rodilla, para evitar futuras molestias.',
  );
  assert.deepEqual(unknownConditions(two), []);
});

test('la espalda alta deja fuera ejercicios, y siempre quedan ejercicios para entrenar', () => {
  const c = protectedCount(toggleZone([], 'upper_back'), EXERCISES);
  assert.ok(c.out > 0 && c.left > 0);
  assert.equal(c.out + c.left, c.total);
});
