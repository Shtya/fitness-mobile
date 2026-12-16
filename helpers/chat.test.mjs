import test from 'node:test';
import assert from 'node:assert/strict';
import { addMessages, seenBy, withNewest, withOlder } from './chatThread.js';
import { createDraftQueue } from './draftQueue.js';
import { applyOps, mergeOp } from './entityOps.js';

const msg = (n, extra = {}) => ({ id: `m${n}`, content: `${n}`, sender: { id: 'coach' }, created_at: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(), ...extra });
const page = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => msg(from + i));
const ids = thread => thread.messages.map(m => m.id).join(' ');

test('a message that arrives twice (live and from the server) is there once, in order', () => {
  const list = addMessages([], page(1, 3));
  assert.equal(addMessages(list, [msg(2)]), list);
  assert.deepEqual(addMessages(list, [msg(5), msg(4)]).map(m => m.id), ['m1', 'm2', 'm3', 'm4', 'm5']);
});

test('what was missed while away is added; with more than one page missed there is no hole', () => {
  const thread = { messages: addMessages([], page(1, 5)), hasMore: true };
  assert.equal(ids(withNewest(thread, page(4, 8), 5)), 'm1 m2 m3 m4 m5 m6 m7 m8');
  const far = withNewest(thread, page(20, 24), 5);
  assert.equal(ids(far), 'm20 m21 m22 m23 m24');
  assert.equal(far.hasMore, true);
});

test('nothing new keeps the same thread, and a deleted message goes away', () => {
  const thread = { messages: addMessages([], page(1, 5)), hasMore: true };
  assert.equal(withNewest(thread, page(3, 5), 3), thread);
  assert.equal(ids(withNewest(thread, [msg(3), msg(5)], 3)), 'm3 m5'.replace('m3', 'm1 m2 m3'));
});

test('older pages stop when there are no more; seen marks only my messages', () => {
  const thread = { messages: addMessages([], page(4, 6)), hasMore: true };
  const older = withOlder(thread, page(1, 3), 3);
  assert.equal(ids(older), 'm1 m2 m3 m4 m5 m6');
  assert.equal(withOlder(older, page(1, 3), 3).hasMore, false);
  const mine = { messages: [msg(1), msg(2, { sender: { id: 'me' } })] };
  assert.deepEqual(seenBy(mine, 'coach', 'now').messages.map(m => m.readBy ?? null), [null, 'now']);
});

test('messages of one conversation go in order, and one that cannot go does not hold another conversation', async () => {
  const sent = [];
  let down = true;
  const queue = createDraftQueue({
    load: async () => [],
    save: async () => {},
    send: async x => {
      if (down && x.lane === 'a') throw Object.assign(new Error('busy'), { response: { status: 503 } });
      sent.push(x.dedupeKey);
    },
  });
  await queue.open('u');
  for (const [key, lane] of [['a1', 'a'], ['a2', 'a'], ['b1', 'b']]) await queue.push({ dedupeKey: key, lane });
  await queue.flush();
  assert.deepEqual(sent, ['b1']);
  down = false;
  await queue.flush({ force: true });
  assert.deepEqual(sent, ['b1', 'a1', 'a2']);
  assert.equal(queue.getState().items.length, 0);
});

test('something made and changed offline is one new thing; made and deleted is a delete', () => {
  const made = { op: 'save', id: 'x', isNew: true, data: { title: 'A', active: true } };
  const changed = mergeOp(made, { op: 'save', id: 'x', data: { title: 'B' } });
  assert.deepEqual(changed, { op: 'save', id: 'x', isNew: true, data: { title: 'B', active: true } });
  assert.deepEqual(applyOps([{ id: 'y' }], [changed]).map(r => r.title ?? r.id), ['B', 'y']);
  assert.deepEqual(applyOps([{ id: 'y' }], [mergeOp(changed, { op: 'delete', id: 'x', data: null })]), [{ id: 'y' }]);
});
