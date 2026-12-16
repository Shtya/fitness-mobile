// helpers/walletQueue.js
//
// How the wallet's changes wait and are sent: in order, and never recorded twice.
//   create    not safe to repeat: before it is sent again, it is looked for on the server
//   toggle    gives the row a new id: what still waits for that row follows it
//   delete    404 on a repeat means it already arrived
// `http` and `queue` come from outside, so this is tested with plain Node.
import { alreadyCreated, createdRow, knownIds, movedRow } from './walletRules.js';

const URL = '/money/tracker';
const PATHS = { money: 'items', gold: 'gold', lent: 'lent', expense: 'expenses' };
const isLocal = id => String(id).startsWith('local-');
const isGone = error => error?.response?.status === 404;
const pathOf = e => `${URL}/${PATHS[e.type]}/${e.type === 'money' ? `${e.kind}/` : ''}${e.id}`;
/** On its way, or it was and nobody knows whether it arrived. */
const isOut = x => !!x?.sent && !x.refused;

export function createWalletQueue({ queue, http, push: add, getTracker }) {
  let n = 0;
  const load = () => http.get(URL);
  const waiting = () => queue().getState().items;
  const of = id => waiting().filter(x => x.id === id);
  const push = entry => add({ lane: 'wallet', ...entry });
  const uid = () => `${Date.now()}-${(n += 1)}-${Math.random().toString(36).slice(2, 6)}`;
  /** Until "received" is sent, the server knows the row by the kind it had before. */
  const kindOf = row => of(row.id).find(x => x.op === 'toggle')?.kind || row.source.kind;
  /** Rows that got another id from the server, for a screen that still shows the old one. */
  const moved = new Map();
  function current(row) {
    const to = moved.get(row.id);
    return to ? current({ ...row, id: to.id, source: { ...row.source, _new: false, ...to } }) : row;
  }
  const follow = (entry, row) => {
    if (!row) return;
    moved.set(entry.id, { id: row.id, ...(row.kind ? { kind: row.kind } : null) });
    of(entry.id).filter(x => x._id !== entry._id).forEach(x => queue().note(x._id, { id: row.id, ...(row.kind ? { kind: row.kind } : null) }));
  };

  async function send(entry, api) {
    if (entry.op === 'balance') return http.patch(`${URL}/balance`, entry.body);
    if (entry.op === 'create') {
      const tracker = await load();
      if (entry.sent && alreadyCreated(entry, tracker)) return tracker;
      if (!entry.sent) {
        // `entry` is what onSent gets, so it has to know them too.
        entry.known = knownIds(tracker);
        await api.note({ sent: true, known: entry.known });
      }
      return http.post(`${URL}/${PATHS[entry.type]}`, entry.body);
    }
    if (isLocal(entry.id)) {
      // Its row was refused, or thrown away: there is nothing on the server to change.
      const made = of(entry.id).find(x => x.op === 'create');
      if (made && entry.op === 'delete') await queue().drop(made.dedupeKey);
      if (made && entry.op === 'edit') await queue().note(made._id, { body: { ...made.body, ...entry.body } });
      return load();
    }
    if (entry.op === 'edit') return http.patch(pathOf(entry), entry.body);
    if (entry.op === 'toggle') await api.note({ sent: true });
    try {
      return entry.op === 'toggle' ? await http.post(`${pathOf(entry)}/toggle`) : await http.delete(pathOf(entry), entry.type === 'money' ? { revert: 1 } : undefined);
    } catch (error) {
      if (isGone(error)) return load();
      throw error;
    }
  }

  /** Called with the server's answer, before the entry leaves the queue. */
  function settle(entry, tracker) {
    if (entry.op === 'toggle') follow(entry, movedRow(entry, getTracker(), tracker));
    if (entry.op === 'create') follow(entry, createdRow(entry, tracker));
  }

  return {
    send,
    settle,
    add(type, body) {
      const id = `local-${uid()}`;
      return push({ dedupeKey: id, op: 'create', type, id, body });
    },
    /** The id a row has now. */
    idOf: id => current({ id, source: {} }).id,
    edit(shown, body) {
      const row = current(shown);
      const made = of(row.id).find(x => x.op === 'create');
      if (made && !isOut(made)) return push({ dedupeKey: made.dedupeKey, op: 'create', type: made.type, id: made.id, body: { ...made.body, ...body } });
      const before = of(row.id).find(x => x.op === 'edit');
      return push({ dedupeKey: before?.dedupeKey || `edit-${uid()}`, op: 'edit', type: row.type, kind: before?.kind || kindOf(row), id: row.id, body: { ...before?.body, ...body } });
    },
    toggle(shown) {
      const row = current(shown);
      const made = of(row.id).find(x => x.op === 'create');
      if (made && !isOut(made)) return push({ dedupeKey: made.dedupeKey, op: 'create', type: made.type, id: made.id, body: { ...made.body, received: !made.body.received } });
      // Turned back before it was sent: there is nothing to send.
      const unsent = of(row.id).find(x => x.op === 'toggle' && !isOut(x));
      if (unsent) return queue().drop(unsent.dedupeKey);
      return push({ dedupeKey: `toggle-${uid()}`, op: 'toggle', type: 'money', kind: row.source.kind, id: row.id });
    },
    async remove(shown) {
      const row = current(shown);
      const kind = kindOf(row);
      const made = of(row.id).find(x => x.op === 'create');
      for (const x of of(row.id)) if (!isOut(x)) await queue().drop(x.dedupeKey);
      if (made && !isOut(made)) return undefined;
      return push({ dedupeKey: `delete-${uid()}`, op: 'delete', type: row.type, kind, id: row.id });
    },
    /** After what is already waiting: the number typed is the one after those changes. */
    async setBalance(pocket, amount) {
      const key = `balance-${pocket}`;
      await queue().drop(key);
      return push({ dedupeKey: key, op: 'balance', id: key, body: { mode: 'set', amount, pocket } });
    },
    /** Throws away the refused changes of a row. */
    async forget(row) {
      for (const x of of(row.id)) if (x.refused) await queue().drop(x.dedupeKey);
    },
  };
}
