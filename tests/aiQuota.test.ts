import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quotaLeft, quotaNote } from '@/domain/aiQuota';

test('sin límite o sin respuesta del servidor no se dice nada', () => {
  assert.equal(quotaNote(null), null);
  assert.equal(quotaNote({ used: 9, limit: null, unlimited: true }), null);
  assert.equal(quotaLeft({ used: 9, limit: null, unlimited: true }), null);
});

test('dice cuántas semanas con IA quedan, en singular y plural', () => {
  assert.equal(quotaNote({ used: 0, limit: 1, unlimited: false }), 'Te queda 1 semana con IA esta semana.');
  assert.equal(quotaNote({ used: 1, limit: 3, unlimited: false }), 'Te quedan 2 semanas con IA esta semana.');
});

test('con el cupo usado avisa cuándo se renueva, y nunca queda en negativo', () => {
  assert.equal(quotaLeft({ used: 3, limit: 1, unlimited: false }), 0);
  assert.match(quotaNote({ used: 1, limit: 1, unlimited: false })!, /Ya usaste.*domingo desde las 21:00/);
});

test('un plan sin semanas con IA no dice «ya usaste»', () => {
  assert.match(quotaNote({ used: 0, limit: 0, unlimited: false })!, /no incluye semanas con IA/);
});
