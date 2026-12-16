// helpers/walletRules.js
//
// The wallet's arithmetic: what the server will answer once the changes waiting on the phone
// reach it (backend: money/wallet-tracker.rules.ts). Money is summed in piasters, so 0.1 + 0.2
// never leaks into a balance. No React Native here: it is tested with plain Node.
export const POCKETS = ['cash', 'wallet', 'bank'];
export const KARATS = [24, 21, 18];

const cents = v => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) : 0);
export const round2 = v => cents(v) / 100;
const sum = (list, of) => list.reduce((total, x) => total + cents(of(x)), 0) / 100;
const day = v => String(v || '').slice(0, 10);
const pocketOf = row => (POCKETS.includes(row?.pocket) ? row.pocket : 'cash');

function nextMonthOf(today) {
  const [y, m] = today.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** The list of a type inside the tracker, and the tracker with that list replaced. */
const listOf = (tracker, type) => (type === 'money' ? tracker.items : type === 'gold' ? tracker.gold?.holdings : type === 'lent' ? tracker.lent?.loans : tracker.expenses?.items) || [];
function withList(tracker, type, list) {
  if (type === 'money') return { ...tracker, items: list };
  if (type === 'gold') return { ...tracker, gold: { ...tracker.gold, holdings: list } };
  if (type === 'lent') return { ...tracker, lent: { ...tracker.lent, loans: list } };
  return { ...tracker, expenses: { ...tracker.expenses, items: list } };
}

/** What a row adds to a pocket now. */
function effect(type, row, today) {
  if (!row) return null;
  if (type === 'money' && row.kind === 'received') return { pocket: pocketOf(row), amount: cents(row.egpAmount ?? row.amount) };
  if (type === 'lent' && row.affectsBalance === true) return { pocket: 'cash', amount: -cents(row.amount) };
  if (type === 'expense' && (row.balanceApplied ?? (row.affectsBalance !== false && day(row.date) <= today))) return { pocket: pocketOf(row), amount: -cents(row.amount) };
  return null;
}

/** A row as the server would store it. `row` is the one before the change, if there was one. */
function shape(type, row, body, tracker, today) {
  const next = { ...row, ...body };
  if (type === 'money') {
    const { received, ...rest } = next;
    const kind = received === undefined ? row?.kind || 'pending' : received ? 'received' : 'pending';
    const usd = String(rest.currency || 'EGP').toUpperCase() === 'USD';
    // A received amount keeps the rate of the day it arrived.
    const rate = usd ? (kind === 'received' && row?.fxRate) || tracker.fx?.usdToEgp || row?.fxRate || null : null;
    return { notes: null, recurring: false, ...rest, kind, currency: usd ? 'USD' : 'EGP', fxRate: rate, egpAmount: usd && rate ? round2(rest.amount * rate) : rest.amount, date: day(rest.date) || today, pocket: pocketOf(rest) };
  }
  if (type === 'gold') {
    const perGram = tracker.gold?.quote?.perGram?.[next.karat];
    return { ...next, name: next.name || `${next.karat}K`, value: perGram ? round2(next.grams * perGram) : null };
  }
  const base = { notes: null, ...next, date: day(next.date) || today, affectsBalance: next.affectsBalance !== false };
  if (type === 'lent') return base;
  return { recurring: false, ...base, pocket: pocketOf(base), balanceApplied: base.affectsBalance && base.date <= today };
}

function move(tracker, pocket, delta) {
  if (!delta) return tracker;
  const pockets = { ...tracker.pockets, [pocket]: (cents(tracker.pockets?.[pocket]) + delta) / 100 };
  return { ...tracker, pockets, summary: { ...tracker.summary, balance: (cents(tracker.summary?.balance) + delta) / 100 } };
}

/** The totals that follow from the rows and the balance. */
function retotal(tracker, today) {
  const month = today.slice(0, 7);
  const nextMonth = nextMonthOf(today);
  const items = listOf(tracker, 'money');
  const spends = listOf(tracker, 'expense');
  const egp = x => x.egpAmount ?? x.amount;
  const pending = items.filter(x => x.kind === 'pending');
  const balance = round2(tracker.summary?.balance);
  const nextMonthIn = sum(items.filter(x => x.recurring), egp);
  const out = spends.filter(x => x.affectsBalance !== false && (x.recurring ? day(x.date).slice(0, 7) <= nextMonth : day(x.date).slice(0, 7) === nextMonth));
  const nextMonthOut = sum(out, x => x.amount);
  const holdings = listOf(tracker, 'gold');
  return {
    ...tracker,
    summary: {
      balance,
      receivedThisMonth: sum(items.filter(x => x.kind === 'received' && day(x.date).slice(0, 7) === month), egp),
      pendingThisMonth: sum(pending.filter(x => day(x.date).slice(0, 7) <= month), egp),
      pendingNextMonth: sum(pending.filter(x => day(x.date).slice(0, 7) === nextMonth), egp),
      pendingTotal: sum(pending, egp),
      month,
      nextMonth,
    },
    forecast: { nextMonthIn, nextMonthOut, projectedBalance: round2(balance + nextMonthIn - nextMonthOut), nextMonth },
    gold: { ...tracker.gold, holdings, totalGrams: Math.round(holdings.reduce((t, x) => t + Number(x.grams || 0), 0) * 1000) / 1000, totalValue: tracker.gold?.quote ? sum(holdings, x => x.value) : null },
    expenses: { ...tracker.expenses, items: spends, total: sum(spends, x => x.amount), spentThisMonth: sum(spends.filter(x => x.balanceApplied && day(x.date).slice(0, 7) === month), x => x.amount), month },
    lent: { ...tracker.lent, loans: listOf(tracker, 'lent'), total: sum(listOf(tracker, 'lent'), x => x.amount) },
  };
}

/** One waiting change applied to the tracker. */
function applyOp(tracker, op, today) {
  if (op.op === 'balance') return move(tracker, op.body.pocket, cents(op.body.amount) - cents(tracker.pockets?.[op.body.pocket]));
  const list = listOf(tracker, op.type);
  const before = op.op === 'create' ? null : list.find(x => x.id === op.id);
  if (op.op !== 'create' && !before) return tracker;
  let after = null;
  if (op.op === 'create') after = { ...shape(op.type, null, op.body, tracker, today), id: op.id };
  if (op.op === 'edit') after = shape(op.type, before, op.body, tracker, today);
  if (op.op === 'toggle') after = shape('money', before, { received: before.kind === 'pending', date: before.kind === 'pending' ? today : before.date }, tracker, today);
  if (after) after = { ...after, _waiting: true, _refused: !!op.refused, _new: op.op === 'create' || !!before?._new };
  const next = op.op === 'create' ? [after, ...list] : after ? list.map(x => (x.id === op.id ? after : x)) : list.filter(x => x.id !== op.id);
  let out = withList(tracker, op.type, next);
  const was = effect(op.type, before, today);
  const is = effect(op.type, after, today);
  if (was) out = move(out, was.pocket, -was.amount);
  if (is) out = move(out, is.pocket, is.amount);
  return out;
}

/** The tracker as it will be once everything waiting was sent. Refused changes do not count. */
export function withWaiting(tracker, waiting, today) {
  if (!tracker) return null;
  // A create whose answer was lost may be in the server's list already: never shown twice.
  const ops = waiting.filter(x => !x.refused && !(x.op === 'create' && x.sent && alreadyCreated(x, tracker)));
  const base = ops.length ? retotal(ops.reduce((t, op) => applyOp(t, op, today), tracker), today) : tracker;
  // A refused new row stays in sight, and a refused change is marked on its row, so it can be thrown away.
  return waiting.filter(x => x.refused && x.type).reduce((t, op) => {
    const list = listOf(t, op.type);
    if (op.op === 'create') return withList(t, op.type, [{ ...shape(op.type, null, op.body, t, today), id: op.id, _waiting: true, _refused: true, _new: true }, ...list]);
    return withList(t, op.type, list.map(x => (x.id === op.id ? { ...x, _waiting: true, _refused: true } : x)));
  }, base);
}

const ids = tracker => ['money', 'gold', 'lent', 'expense'].flatMap(type => listOf(tracker || {}, type).map(x => x.id));
export const knownIds = ids;

/** Did a create whose answer never came arrive after all? A row that was not there before and says the same. */
export function alreadyCreated(op, tracker) {
  const known = new Set(op.known || []);
  return listOf(tracker, op.type).some(x => {
    if (known.has(x.id)) return false;
    if (op.type === 'gold') return Number(x.grams) === Number(op.body.grams) && Number(x.karat) === Number(op.body.karat);
    const name = op.type === 'lent' ? 'person' : 'name';
    return x[name] === String(op.body[name]).trim() && cents(x.amount) === cents(op.body.amount) && (!op.body.date || x.date === op.body.date);
  });
}

/** The row the server made out of a create. */
export function createdRow(op, after) {
  const known = new Set(op.known || []);
  const kind = op.body.received ? 'received' : 'pending';
  return listOf(after || {}, op.type).find(x => !known.has(x.id) && (op.type !== 'money' || x.kind === kind) && alreadyCreated(op, withList(after, op.type, [x]))) || null;
}

/** Marking money received (or not) gives it a new id: the row that took the place of `op`. */
export function movedRow(op, before, after) {
  const old = listOf(before || {}, 'money').find(x => x.id === op.id);
  if (!old) return null;
  const known = new Set(ids(before));
  const kind = op.kind === 'pending' ? 'received' : 'pending';
  return listOf(after || {}, 'money').find(x => !known.has(x.id) && x.kind === kind && x.name === old.name && cents(x.amount) === cents(old.amount)) || null;
}

/** Every entry in one list, newest first; gold has no date and comes last. */
export function rowsOf(tracker) {
  if (!tracker) return [];
  const row = (type, x, name, amount) => ({ key: `${type}-${x.id}`, type, id: x.id, name, amount, date: x.date || null, source: x });
  return [
    ...listOf(tracker, 'money').map(x => row('money', x, x.name, x.egpAmount ?? x.amount)),
    ...listOf(tracker, 'expense').map(x => row('expense', x, x.name, x.amount)),
    ...listOf(tracker, 'lent').map(x => row('lent', x, x.person, x.amount)),
    ...listOf(tracker, 'gold').map(x => row('gold', x, x.name, x.value)),
  ].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
