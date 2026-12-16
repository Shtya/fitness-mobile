import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftQueue } from './draftQueue.js';
import { buildLog, dateOfDay, eatenAtFor, planDays, putLog, ticksOf, weekOf, itemKey, isTaken, logDate, suppKey, todayIn, amountOf, alternativesOf } from './nutritionData.js';

const tick = () => new Promise(r => setTimeout(r, 0));
const refused = status => Object.assign(new Error('refused'), { response: { status } });

/** A phone with a disk, and a server that keeps one log for each meal of a day. */
function phone() {
  const disk = {};
  const server = { logs: new Map(), hits: [], mode: 'ok' };
  let time = 1000;
  const make = (extra = {}) =>
    createDraftQueue({
      load: async who => JSON.parse(disk[who] || '[]'),
      save: async (who, items) => {
        disk[who] = JSON.stringify(items);
      },
      send: async entry => {
        if (server.mode === 'offline') throw new Error('Network Error');
        if (server.mode === 'refuse') throw refused(400);
        if (server.mode === 'busy') throw refused(503);
        server.hits.push(entry.payload);
        server.logs.set(entry.dedupeKey, entry.payload);
        // The server saved it, but its answer got lost on the way back.
        if (server.mode === 'lost-answer') throw new Error('timeout');
        return entry.payload;
      },
      now: () => time,
      ...extra,
    });
  return { disk, server, make, wait: ms => (time += ms) };
}

test('a change made offline survives a restart and reaches the server once', async () => {
  const p = phone();
  p.server.mode = 'offline';
  const before = p.make();
  await before.open('mona');
  await before.push({ dedupeKey: 'a', payload: 1 });
  await before.push({ dedupeKey: 'a', payload: 2 });
  await before.push({ dedupeKey: 'b', payload: 3 });
  await before.flush();
  assert.equal(before.getState().items.length, 2);

  const after = p.make();
  await after.open('mona');
  assert.deepEqual(after.getState().items.map(x => x.payload), [2, 3]);
  p.server.mode = 'ok';
  await Promise.all([after.flush(), after.flush(), after.flush()]);
  await after.flush();
  assert.deepEqual(p.server.hits, [2, 3]);
  assert.equal(after.getState().items.length, 0);
  assert.equal(p.disk.mona, '[]');
});

test('a lost answer is sent again and still leaves one log', async () => {
  const p = phone();
  const q = p.make();
  await q.open('mona');
  p.server.mode = 'lost-answer';
  await q.push({ dedupeKey: 'a', payload: 'x' });
  await q.flush();
  assert.equal(q.getState().items.length, 1);
  p.server.mode = 'ok';
  p.wait(60_000);
  await q.flush();
  assert.equal(p.server.logs.size, 1);
  assert.equal(q.getState().items.length, 0);
});

test('a change made while the older one is on its way is sent too, and last', async () => {
  const p = phone();
  let release;
  const sent = [];
  const q = p.make({
    send: async entry => {
      sent.push(entry.payload);
      if (entry.payload === 'old') await new Promise(r => (release = r));
      return entry.payload;
    },
  });
  await q.open('mona');
  await q.push({ dedupeKey: 'a', payload: 'old' });
  const run = q.flush();
  while (!release) await tick();
  await q.push({ dedupeKey: 'a', payload: 'new' });
  release();
  await run;
  assert.deepEqual(sent, ['old', 'new']);
  assert.equal(q.getState().items.length, 0);
});

test('one refused change does not hold back the others and is never dropped silently', async () => {
  const p = phone();
  const q = p.make({
    send: async entry => {
      if (entry.payload === 'bad') throw refused(400);
      p.server.hits.push(entry.payload);
    },
  });
  await q.open('mona');
  await q.push({ dedupeKey: 'a', payload: 'bad' });
  await q.push({ dedupeKey: 'b', payload: 'good' });
  await q.flush();
  assert.deepEqual(p.server.hits, ['good']);
  assert.equal(q.getState().items[0].refused, true);
  assert.equal(q.nextDue(), null);
});

test('a busy server is asked again later, not at once', async () => {
  const p = phone();
  const q = p.make();
  await q.open('mona');
  p.server.mode = 'busy';
  await q.push({ dedupeKey: 'a', payload: 1 });
  await q.flush();
  p.server.mode = 'ok';
  await q.flush();
  assert.equal(p.server.hits.length, 0);
  await q.flush({ force: true });
  assert.equal(p.server.hits.length, 1);
});

test("one user's changes are never sent with another user's account", async () => {
  const p = phone();
  let signedIn = 'mona';
  const q = p.make({ isOwner: async who => who === signedIn });
  await q.open('mona');
  await q.push({ dedupeKey: 'a', payload: 'mona' });
  signedIn = 'karim';
  await q.flush();
  assert.equal(p.server.hits.length, 0);
  await q.open('karim');
  assert.equal(q.getState().items.length, 0);
  await q.flush();
  signedIn = 'mona';
  await q.open('mona');
  await q.flush();
  assert.deepEqual(p.server.hits, ['mona']);
});

const plan = {
  id: 'p',
  days: [
    { day: 'wednesday', meals: [{ title: 'Lunch', items: [{ name: 'Rice', quantity: '180.00', unit: 'g' }, { name: ' Zinc ', quantity: 15, unit: 'mg' }], supplements: [{ name: 'Omega' }] }], supplements: [{ name: 'Multi' }] },
    { day: 'saturday', foods: [{ name: 'Eggs' }] },
  ],
};

test('days come in week order, and an old plan of plain foods still shows', () => {
  const days = planDays(plan);
  assert.deepEqual(days.map(d => d.key), ['saturday', 'wednesday']);
  assert.equal(days[0].meals[0].items[0].name, 'Eggs');
});

test('the week runs from Saturday to Friday', () => {
  assert.deepEqual([weekOf('2026-12-16')[0], weekOf('2026-12-16')[6]], ['2026-12-12', '2026-12-18']);
  assert.equal(weekOf('2026-12-12')[0], '2026-12-12');
  assert.equal(weekOf('2026-12-18')[0], '2026-12-12');
  assert.equal(dateOfDay('Monday', '2026-12-16'), '2026-12-14');
});

test('a log is filed under the day it was ticked for', () => {
  const now = new Date('2026-12-16T09:30:00Z');
  assert.equal(eatenAtFor('2026-12-16', now), now.toISOString());
  assert.equal(eatenAtFor('2026-12-14', now).slice(0, 10), '2026-12-14');
  // Half past midnight in Cairo is still the day before in UTC.
  assert.equal(eatenAtFor('2026-12-17', new Date('2026-12-16T22:30:00Z')).slice(0, 10), '2026-12-17');
});

test('a waiting change wins over the server, even over a later log', () => {
  const server = [{ id: 1, day: 'wednesday', mealIndex: 0, eatenAt: '2026-12-16T20:00:00Z', items: [{ name: 'rice', taken: false }, { name: 'Zinc', taken: true }] }];
  const waiting = [{ day: 'wednesday', mealIndex: 0, eatenAt: '2026-12-16T12:00:00Z', items: [{ name: 'Rice', taken: true }] }];
  const ticks = ticksOf(server, waiting);
  assert.equal(ticks[itemKey('wednesday', 0, { name: 'RICE' })], true);
  assert.equal(ticks[itemKey('wednesday', 0, { name: 'zinc' })], true);
});

test('a log carries the whole meal', () => {
  const day = planDays(plan)[1];
  const base = { planId: 'p', day, date: '2026-12-16', titles: { meal: 'Meal', supplements: 'Supplements' }, now: new Date('2026-12-16T09:00:00Z') };
  const log = buildLog({ ...base, meal: 0, ticks: { [itemKey('wednesday', 0, { name: 'Rice' })]: true } });
  assert.deepEqual(log.items, [{ name: 'Rice', taken: true, qty: 180, unit: 'g' }, { name: ' Zinc ', taken: false, qty: 15, unit: 'mg' }]);
  assert.equal(log.date, '2026-12-16');
  assert.deepEqual(log.supplementsTaken, [{ name: 'Omega', taken: false }]);
  assert.equal(log.adherence, 4);
  const daily = buildLog({ ...base, meal: null, ticks: { [suppKey('wednesday', null, 'Multi')]: true } });
  assert.deepEqual([daily.mealIndex, daily.adherence, daily.supplementsTaken[0].taken], [null, 5, true]);
});

test("today is the person's day: half past midnight in Cairo is already tomorrow", () => {
  const at = new Date('2026-12-15T22:30:00Z');
  assert.equal(todayIn('Africa/Cairo', at), '2026-12-16');
  assert.equal(todayIn(undefined, at), '2026-12-16');
  assert.equal(todayIn('Bad/Zone', at), '2026-12-16');
  assert.equal(todayIn('UTC', at), '2026-12-15');
  assert.equal(logDate({ date: '2026-12-16', eatenAt: '2026-12-15T22:30:00Z' }), '2026-12-16');
});

test('two foods with the same name in a meal are ticked apart, and ml stays ml', () => {
  const a = { id: 'egg-1', name: 'Egg', quantity: 1, unit: 'count' };
  const b = { id: 'egg-2', name: 'Egg', quantity: 250, unit: 'ml' };
  const day = { key: 'monday', meals: [{ title: 'B', items: [a, b] }], supplements: [] };
  const ticks = { [itemKey('monday', 0, a)]: true };
  assert.deepEqual([isTaken(ticks, 'monday', 0, a), isTaken(ticks, 'monday', 0, b)], [true, false]);
  const log = buildLog({ planId: 'p', day, meal: 0, ticks, date: '2026-12-14', titles: { meal: 'M', supplements: 'S' }, now: new Date('2026-12-16T09:00:00Z') });
  assert.deepEqual(log.items.map(i => [i.itemId, i.taken, i.unit]), [['egg-1', true, 'count'], ['egg-2', false, 'ml']]);
  const back = ticksOf([{ day: 'monday', mealIndex: 0, items: [{ name: 'Egg', itemId: 'egg-2', taken: true }, { name: 'Egg', itemId: 'egg-1', taken: false }] }], []);
  assert.deepEqual([isTaken(back, 'monday', 0, a), isTaken(back, 'monday', 0, b)], [false, true]);
  // a log from before ids still counts, by name
  assert.equal(isTaken(ticksOf([{ day: 'monday', mealIndex: 0, items: [{ name: 'egg', taken: true }] }], []), 'monday', 0, a), true);
});

test("the server's answer replaces the meal's log", () => {
  const logs = [{ id: 1, planId: 'p', day: 'monday', mealIndex: 0 }, { id: 2, planId: 'p', day: 'monday', mealIndex: 1 }];
  assert.deepEqual(putLog(logs, { id: 1, planId: 'p', day: 'monday', mealIndex: 0, x: 1 }).map(l => [l.id, l.x]), [[1, 1], [2, undefined]]);
});

test('amounts keep their own unit', () => {
  const units = { g: 'g', mg: 'mg', ml: 'ml', count: 'pcs' };
  assert.deepEqual([amountOf({ quantity: '200.00', unit: 'mg' }, units), amountOf({ quantity: 3, unit: 'count' }, units), amountOf({ quantity: null }, units)], ['200 mg', '3 pcs', '']);
  assert.equal(alternativesOf({ alternatives: [], alternativeName: 'Corn' })[0].name, 'Corn');
});
