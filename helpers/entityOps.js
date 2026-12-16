/**
 * Changes to a list that the server has not confirmed yet (reminders, calendar items).
 * Each entry of the queue is { type, op: 'save' | 'delete', id, isNew, data }, one for each item.
 */

/** A change on top of one that is still waiting: the two become one. */
export function mergeOp(before, next) {
  if (!before) return next;
  if (before.op === 'delete' || next.op === 'delete') return { ...next, isNew: !!before.isNew };
  return { ...next, isNew: !!(before.isNew || next.isNew), data: { ...before.data, ...next.data } };
}

/** The list as the user left it: the server's copy with the waiting changes on top. */
export function applyOps(list, entries) {
  const ops = entries.filter(x => x.op);
  if (!ops.length) return list;
  const byId = new Map(ops.map(x => [x.id, x]));
  const mark = (row, entry) => ({ ...row, sync: entry.refused ? 'failed' : 'waiting' });
  const out = [];
  for (const row of list) {
    const entry = byId.get(row.id);
    byId.delete(row.id);
    if (!entry) out.push(row);
    else if (entry.op !== 'delete') out.push(mark({ ...row, ...entry.data }, entry));
  }
  const added = [...byId.values()].filter(x => x.op === 'save' && x.isNew).map(x => mark({ ...x.data, id: x.id }, x));
  return [...added.reverse(), ...out];
}

const hex = () => Math.floor(Math.random() * 16).toString(16);
/** The app names what it creates, so sending it twice cannot make two of it. */
export const newId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (c === 'x' ? hex() : '89ab'[Math.floor(Math.random() * 4)]));
