import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftQueue } from './draftQueue.js';
import { createWalletQueue } from './walletQueue.js';
import { withWaiting } from './walletRules.js';

const today = '2026-12-16';
const noAnswer = () => new Error('Network Error');
const answer = status => Object.assign(new Error(String(status)), { response: { status } });

/** A server that keeps money items and a balance, like wallet-tracker.service.ts. */
function setup() {
  const db = { balance: 1000, items: [{ id: 'p1', kind: 'pending', name: 'Salary', amount: 300, egpAmount: 300, currency: 'EGP', date: '2026-12-20', pocket: 'cash' }], expenses: [] };
  let id = 0;
  let before = null;
  let after = null;
  const calls = [];
  const tracker = () => structuredClone({ pockets: { cash: db.balance, wallet: 0, bank: 0 }, summary: { balance: db.balance }, items: db.items, gold: { holdings: [] }, lent: { loans: [] }, expenses: { items: db.expenses } });
  const call = async (method, url, body) => {
    if (before) throw before(method, url) || noAnswer();
    if (method !== 'get') calls.push(`${method} ${url}`);
    const [, kind, row, act] = url.match(/items\/(\w+)\/([\w-]+)(\/toggle)?/) || [];
    const found = db.items.find(x => x.id === row && x.kind === kind);
    if (row && !found) throw answer(404);
    if (method === 'post' && url.endsWith('/items')) {
      db.items.push({ currency: 'EGP', pocket: 'cash', ...body, egpAmount: body.amount, id: `s${(id += 1)}`, kind: body.received ? 'received' : 'pending' });
      if (body.received) db.balance += body.amount;
    } else if (method === 'post' && url.endsWith('/expenses')) {
      db.expenses.push({ ...body, id: `s${(id += 1)}`, balanceApplied: true });
      db.balance -= body.amount;
    } else if (act) {
      db.balance += found.kind === 'pending' ? found.amount : -found.amount;
      Object.assign(found, { kind: found.kind === 'pending' ? 'received' : 'pending', id: `s${(id += 1)}` });
    } else if (method === 'patch' && row) Object.assign(found, body, body.amount ? { egpAmount: body.amount } : null);
    else if (method === 'patch') db.balance = body.amount;
    else if (method === 'delete') {
      db.items = db.items.filter(x => x !== found);
      if (found.kind === 'received') db.balance -= found.amount;
    }
    if (after) await after(method, url);
    return tracker();
  };
  const http = { get: u => call('get', u), post: (u, b) => call('post', u, b), patch: (u, b) => call('patch', u, b), delete: u => call('delete', u) };
  let seen = tracker();
  const queue = createDraftQueue({
    load: async () => [],
    save: async () => {},
    send: e => wallet.send(e, { note: p => queue.note(e._id, p) }),
    onSent: (e, t) => {
      wallet.settle(e, t);
      seen = t;
    },
  });
  const wallet = createWalletQueue({ http, queue: () => queue, push: queue.push, getTracker: () => seen });
  const view = () => withWaiting(seen, queue.getState().items, today);
  return {
    db, queue, wallet, calls, view,
    row: x => ({ type: 'money', id: x.id, source: x }),
    money: name => view().items.find(x => x.name === name),
    offline: () => { before = () => noAnswer(); },
    online: () => { before = null; after = null; },
    /** The server does it, and the answer is lost. */
    loseAnswers: () => { after = (m) => { if (m !== 'get') { before = () => noAnswer(); throw noAnswer(); } }; },
    onServer: fn => { after = fn; },
    flush: () => queue.flush({ force: true }),
  };
}

test('a create whose answer was lost is recorded once', async () => {
  const s = setup();
  await s.queue.open('me');
  await s.wallet.add('expense', { name: 'Tea', amount: 5, date: today });
  s.loseAnswers();
  await s.flush();
  assert.equal(s.queue.getState().items.length, 1);
  s.online();
  await s.flush();
  assert.equal(s.db.expenses.length, 1);
  assert.equal(s.db.balance, 995);
  assert.equal(s.queue.getState().items.length, 0);
});

test('add, edit, receive and delete offline: the server hears only what is left', async () => {
  const s = setup();
  await s.queue.open('me');
  s.offline();
  await s.wallet.add('money', { name: 'Job', amount: 50, date: today, received: false });
  await s.wallet.edit(s.row(s.money('Job')), { amount: 70 });
  await s.wallet.toggle(s.row(s.money('Job')));
  assert.equal(s.view().summary.balance, 1070);
  s.online();
  await s.flush();
  assert.deepEqual(s.calls, ['post /money/tracker/items']);
  assert.equal(s.db.balance, 1070);

  s.offline();
  await s.wallet.add('money', { name: 'Gift', amount: 9, date: today });
  await s.wallet.remove(s.row(s.money('Gift')));
  s.online();
  await s.flush();
  assert.equal(s.calls.length, 1);
});

test('received, then edited, then deleted offline: each reaches the row under its id of the moment', async () => {
  const s = setup();
  await s.queue.open('me');
  s.offline();
  await s.wallet.toggle(s.row(s.money('Salary')));
  await s.wallet.edit(s.row(s.money('Salary')), { name: 'Pay' });
  s.online();
  await s.flush();
  assert.deepEqual(s.calls, ['post /money/tracker/items/pending/p1/toggle', 'patch /money/tracker/items/received/s1']);
  assert.equal(s.db.items[0].name, 'Pay');
  s.offline();
  await s.wallet.toggle(s.row(s.money('Pay')));
  await s.wallet.remove(s.row(s.money('Pay')));
  s.online();
  await s.flush();
  assert.equal(s.calls.at(-1), 'delete /money/tracker/items/received/s1');
  assert.equal(s.db.balance, 1000);
});

test('turned back before it was sent: nothing is sent', async () => {
  const s = setup();
  await s.queue.open('me');
  await s.wallet.toggle(s.row(s.money('Salary')));
  await s.wallet.toggle(s.row(s.money('Salary')));
  await s.flush();
  assert.deepEqual(s.calls, []);
});

test('a lost answer to "received" does not turn it back', async () => {
  const s = setup();
  await s.queue.open('me');
  await s.wallet.toggle(s.row(s.money('Salary')));
  s.loseAnswers();
  await s.flush();
  s.online();
  await s.flush();
  assert.equal(s.db.items[0].kind, 'received');
  assert.equal(s.db.balance, 1300);
});

test('turned back, or deleted, while it is on its way', async () => {
  const s = setup();
  await s.queue.open('me');
  await s.wallet.toggle(s.row(s.money('Salary')));
  let once = false;
  s.onServer(async method => {
    if (method === 'get' || once) return;
    once = true;
    await s.wallet.toggle(s.row(s.money('Salary')));
  });
  await s.flush();
  assert.equal(s.db.items[0].kind, 'pending');
  assert.equal(s.db.balance, 1000);

  once = false;
  await s.wallet.add('money', { name: 'Gift', amount: 9, date: today, received: true });
  s.onServer(async method => {
    if (method === 'get' || once) return;
    once = true;
    await s.wallet.remove(s.row(s.money('Gift')));
  });
  await s.flush();
  assert.equal(s.db.items.some(x => x.name === 'Gift'), false);
  assert.equal(s.db.balance, 1000);
});

test('a balance typed after a spend is the balance after that spend', async () => {
  const s = setup();
  await s.queue.open('me');
  s.offline();
  await s.wallet.setBalance('cash', 500);
  await s.wallet.add('expense', { name: 'Tea', amount: 20, date: today });
  assert.equal(s.view().summary.balance, 480);
  await s.wallet.setBalance('cash', 100);
  assert.equal(s.view().summary.balance, 100);
  s.online();
  await s.flush();
  assert.equal(s.db.balance, 100);
});
