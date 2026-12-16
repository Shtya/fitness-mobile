import test from 'node:test';
import assert from 'node:assert/strict';
import { measureBody, profileChanges, rowOf, rowsAfter, rowsWithWaiting, typedNumber, userWithWaiting, weightTrend } from './profileRules.js';

const rows = [rowOf({ id: 'a', date: '2026-01-01', weight: '80.50', waist: '90' }), rowOf({ id: 'b', date: '2026-01-05', weight: '79.00' })];

test('a typed measurement: commas, Arabic digits, and what an empty box means', () => {
  assert.deepEqual(measureBody({ date: 'd', weight: '72,5', waist: '٨٠', chest: '' }), { date: 'd', weight: 72.5, waist: 80 });
  assert.equal(measureBody({ date: 'd', weight: '72', waist: '' }, true).waist, null);
  assert.equal(typedNumber('', 1, 2), '');
  assert.ok(Number.isNaN(typedNumber('abc', 1, 2)));
  assert.ok(Number.isNaN(typedNumber('3', 1, 2)));
});

test('waiting changes show at once', () => {
  const shown = rowsWithWaiting(rows, [
    { op: 'edit', id: 'a', dedupeKey: 'row-a', body: { date: '2026-01-01', weight: 81, waist: null } },
    { op: 'delete', id: 'b', dedupeKey: 'row-b' },
    { dedupeKey: 'local-1', localId: 'local-1', body: { date: '2026-01-03', weight: 80 } },
  ]);
  assert.deepEqual(shown.map(r => [r.id, r.weight, r.waist]), [['a', 81, null], ['local-1', 80, null]]);
});

test('a second one for a day takes the place of the first and keeps its other numbers', () => {
  const shown = rowsWithWaiting(rows, [{ dedupeKey: 'local-1', localId: 'local-1', body: { date: '2026-01-01', weight: 78 } }]);
  assert.equal(shown.length, 2);
  assert.deepEqual([shown[0].weight, shown[0].waist], [78, 90]);
});

test('a refused change leaves the saved numbers in place and says so', () => {
  const shown = rowsWithWaiting(rows, [{ op: 'delete', id: 'b', dedupeKey: 'row-b', refused: true }, { op: 'edit', id: 'a', dedupeKey: 'row-a', refused: true, body: { weight: 1 } }]);
  assert.deepEqual(shown.map(r => [r.weight, r.refused]), [[80.5, true], [79, true]]);
});

test('the saved list follows what the server accepted', () => {
  assert.deepEqual(rowsAfter(rows, { op: 'delete', id: 'a' }, null).map(r => r.id), ['b']);
  assert.deepEqual(rowsAfter(rows, {}, { id: 'c', date: '2026-01-03', weight: '70.00' }).map(r => r.id), ['a', 'c', 'b']);
  assert.equal(rowsAfter(rows, { op: 'edit', id: 'a' }, { id: 'a', date: '2026-01-01', weight: '60' })[0].weight, 60);
});

test('only changed profile fields are sent', () => {
  const user = { name: 'Mona', phone: null, caloriesTarget: '2000.00', defaultRestSeconds: 90, gender: 'female', notes: 'x' };
  assert.deepEqual(profileChanges(user, { name: 'Mona ', phone: '', caloriesTarget: '2000', defaultRestSeconds: '', gender: 'female', notes: 'x' }), {});
  assert.deepEqual(profileChanges(user, { name: 'Nora', caloriesTarget: '', defaultRestSeconds: '٦٠', gender: '', notes: '' }), { name: 'Nora', caloriesTarget: null, defaultRestSeconds: 60, gender: null, notes: '' });
  assert.equal(userWithWaiting(user, [{ op: 'profile', body: { name: 'Nora' } }]).name, 'Nora');
  assert.equal(userWithWaiting(user, [{ op: 'profile', refused: true, body: { name: 'Nora' } }]).name, 'Mona');
});

test('the weight line skips days without a weight', () => {
  const trend = weightTrend([...rows, rowOf({ id: 'c', date: '2026-01-06', waist: 70 }), rowOf({ id: 'd', date: '2026-01-07', weight: 78.2 })]);
  assert.deepEqual([trend.first, trend.last, trend.change, trend.list.map(r => r.change)], [80.5, 78.2, -2.3, [null, -1.5, -0.8]]);
  assert.equal(weightTrend([]), null);
});
