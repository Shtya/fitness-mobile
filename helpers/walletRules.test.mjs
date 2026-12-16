import test from 'node:test';
import assert from 'node:assert/strict';
import { alreadyCreated, movedRow, rowsOf, withWaiting, knownIds } from './walletRules.js';

const today = '2026-12-16';
const tracker = () => ({
  pockets: { cash: 100, wallet: 50, bank: 850 },
  summary: { balance: 1000, receivedThisMonth: 0, pendingThisMonth: 300, pendingNextMonth: 0, pendingTotal: 300, month: '2026-12', nextMonth: '2027-01' },
  fx: { usdToEgp: 50 },
  items: [{ id: 'p1', kind: 'pending', name: 'Salary', amount: 300, egpAmount: 300, currency: 'EGP', fxRate: null, date: '2026-12-20', recurring: true, pocket: 'bank' }],
  gold: { available: true, quote: { perGram: { 24: 6000, 21: 5000, 18: 4000 } }, holdings: [], totalGrams: 0, totalValue: 0 },
  lent: { available: true, loans: [], total: 0 },
  expenses: { available: true, items: [{ id: 'e1', name: 'Rent', amount: 0.1, date: '2026-12-01', affectsBalance: true, balanceApplied: true, recurring: true, pocket: 'cash' }] },
});
const op = x => ({ dedupeKey: x.id, ...x });

test('nothing waiting: the server numbers as they are', () => {
  const t = tracker();
  assert.equal(withWaiting(t, [], today), t);
});

test('a spend leaves its pocket and the balance, to the piaster', () => {
  const v = withWaiting(tracker(), [op({ op: 'create', type: 'expense', id: 'n1', body: { name: 'Tea', amount: 0.2, pocket: 'cash', date: today } })], today);
  assert.equal(v.summary.balance, 999.8);
  assert.equal(v.pockets.cash, 99.8);
  assert.equal(v.expenses.items[0]._new, true);
});

test('a spend in the future, or outside the balance, takes nothing yet', () => {
  for (const extra of [{ date: '2026-12-30' }, { date: today, affectsBalance: false }])
    assert.equal(withWaiting(tracker(), [op({ op: 'create', type: 'expense', id: 'n1', body: { name: 'x', amount: 10, ...extra } })], today).summary.balance, 1000);
});

test('marking money received moves it to its pocket; twice puts it back', () => {
  const toggle = op({ op: 'toggle', type: 'money', kind: 'pending', id: 'p1' });
  const once = withWaiting(tracker(), [toggle], today);
  assert.equal(once.summary.balance, 1300);
  assert.equal(once.pockets.bank, 1150);
  assert.equal(once.summary.pendingTotal, 0);
  assert.equal(once.summary.receivedThisMonth, 300);
  assert.equal(withWaiting(tracker(), [toggle, toggle], today).summary.balance, 1000);
});

test('moving a spend to another pocket keeps the total', () => {
  const v = withWaiting(tracker(), [op({ op: 'edit', type: 'expense', id: 'e1', body: { pocket: 'bank' } })], today);
  assert.equal(v.summary.balance, 1000);
  assert.equal(v.pockets.cash, 100.1);
  assert.equal(v.pockets.bank, 849.9);
});

test('dollars count in pounds, gold by the gram, and deleting a loan gives the money back', () => {
  const lent = op({ op: 'create', type: 'lent', id: 'l1', body: { person: 'A', amount: 200, date: today } });
  assert.equal(withWaiting(tracker(), [lent], today).summary.balance, 800);
  assert.equal(withWaiting(tracker(), [lent, op({ op: 'delete', type: 'lent', id: 'l1' })], today).summary.balance, 1000);
  assert.equal(withWaiting(tracker(), [op({ op: 'create', type: 'money', id: 'm', body: { name: 'x', amount: 10, currency: 'USD', received: true } })], today).summary.balance, 1500);
  assert.equal(withWaiting(tracker(), [op({ op: 'create', type: 'gold', id: 'g', body: { grams: 2, karat: 21 } })], today).gold.totalValue, 10000);
});

test('next month: monthly money in, monthly spends out', () => {
  const v = withWaiting(tracker(), [op({ op: 'balance', id: 'b', body: { mode: 'set', amount: 0, pocket: 'cash' } })], today);
  assert.equal(v.summary.balance, 900);
  assert.deepEqual(v.forecast, { nextMonthIn: 300, nextMonthOut: 0.1, projectedBalance: 1199.9, nextMonth: '2027-01' });
});

test('a refused change does not touch the balance, and a refused new row stays in sight', () => {
  const v = withWaiting(tracker(), [op({ op: 'create', refused: true, type: 'expense', id: 'n', body: { name: 'x', amount: 10, date: today } })], today);
  assert.equal(v.summary.balance, 1000);
  assert.equal(rowsOf(v).find(r => r.id === 'n').source._refused, true);
});

test('a create whose answer was lost is found, and an older twin is not taken for it', () => {
  const t = tracker();
  const entry = { type: 'expense', body: { name: 'Rent', amount: 0.1, date: '2026-12-01' }, known: knownIds(t) };
  assert.equal(alreadyCreated(entry, t), false);
  t.expenses.items.push({ ...t.expenses.items[0], id: 'e2' });
  assert.equal(alreadyCreated(entry, t), true);
});

test('received money gets a new id, and it is followed', () => {
  const after = tracker();
  after.items = [{ ...after.items[0], id: 'r9', kind: 'received' }];
  assert.equal(movedRow({ id: 'p1', kind: 'pending' }, tracker(), after).id, 'r9');
});
