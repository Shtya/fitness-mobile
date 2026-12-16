// helpers/calendarStore.js — the workspace calendar, on the phone first (see syncStore.js).
import { useMemo } from 'react';
import apiClient from './apiClient';
import { createSyncStore } from './syncStore';
import { applyOps, mergeOp, newId } from './entityOps';
import { dayOf } from './occurrences';

const quiet = { silentErrors: true };
const gone = error => {
  if (error?.response?.status === 404) return null;
  throw error;
};

const mapItem = raw => ({
  id: raw.id,
  title: raw.title || '',
  note: raw.note || '',
  type: raw.type || raw.typeKey || raw.typeId || 'task',
  startDate: dayOf(raw.startDate),
  startTime: raw.startTime || null,
  recurrence: raw.recurrence || 'none',
  recurrenceInterval: raw.recurrenceInterval || 1,
  recurrenceDays: raw.recurrenceDays || [],
  createdAt: raw.created_at || raw.createdAt || null,
});

const store = createSyncStore({
  key: '@so7bafit_calendar_v2',
  data: { items: [], completions: {}, eventTypes: [], soundEnabled: true, commitment: { isRunning: false, startTimeMs: null } },
  async fetch() {
    const [{ data }, commitment] = await Promise.all([apiClient.get('/calendar/state', quiet), apiClient.get('/calendar/commitment', quiet).catch(() => null)]);
    const patch = {
      items: (data?.items ?? []).map(mapItem).filter(x => x.startDate),
      completions: data?.completions?.completions ?? data?.completions ?? {},
      eventTypes: data?.eventTypes ?? [],
      soundEnabled: data?.soundEnabled ?? data?.settings?.soundEnabled ?? true,
    };
    if (commitment?.data) patch.commitment = { isRunning: !!commitment.data.isRunning, startTimeMs: Number(commitment.data.startTimeMs) || null };
    return patch;
  },
  send(entry) {
    const url = `/calendar/items/${entry.id}`;
    if (entry.op === 'delete') return apiClient.delete(url, quiet).catch(gone);
    if (entry.op === 'save' && entry.isNew) return apiClient.post('/calendar/items', { ...entry.data, id: entry.id }, quiet);
    if (entry.op === 'save') return apiClient.put(url, entry.data, quiet).catch(gone);
    if (entry.type === 'tick') {
      const { itemId, date, completed } = entry;
      return apiClient.patch('/calendar/completions', { key: `${itemId}_${date}`, itemId, date, completed }, quiet).catch(gone);
    }
    if (entry.type === 'sound') return apiClient.put('/calendar/sound', { soundEnabled: entry.value }, quiet);
    return apiClient.post(`/calendar/commitment/${entry.action}`, entry.body, quiet);
  },
  onSent(entry, answer, { get, set }) {
    const { items, completions } = get();
    if (entry.op === 'delete' || (entry.op && !answer)) return set({ items: items.filter(x => x.id !== entry.id) });
    if (entry.op) {
      const saved = mapItem({ ...answer.data, type: entry.data.type ?? answer.data.typeKey ?? answer.data.typeId });
      return set({ items: items.some(x => x.id === entry.id) ? items.map(x => (x.id === entry.id ? saved : x)) : [saved, ...items] });
    }
    if (entry.type === 'tick') return set({ completions: ticked(completions, entry) });
    if (entry.type === 'sound') return set({ soundEnabled: entry.value });
    if (entry.type === 'commitment') set({ commitment: entry.result });
  },
});

function ticked(completions, { itemId, date, completed }) {
  const next = { ...completions };
  if (completed) next[`${itemId}_${date}`] = true;
  else delete next[`${itemId}_${date}`];
  return next;
}

let seen = { state: null, items: null, value: null };
/** The calendar as the user left it, with what is still waiting to be sent. */
export function currentCalendar() {
  const state = store.getState();
  const waiting = store.queue.getState().items;
  if (seen.state === state && seen.items === waiting) return seen.value;
  let { completions, soundEnabled, commitment } = state;
  for (const entry of waiting) {
    if (entry.type === 'tick') completions = ticked(completions, entry);
    if (entry.type === 'sound') soundEnabled = entry.value;
    if (entry.type === 'commitment') commitment = entry.result;
  }
  const value = { ...state, items: applyOps(state.items, waiting), completions, soundEnabled, commitment };
  seen = { state, items: waiting, value };
  return value;
}

export function saveItem(id, data) {
  const op = { op: 'save', id: id || newId(), isNew: !id, data };
  const dedupeKey = `item:${op.id}`;
  const before = store.queue.getState().items.find(x => x.dedupeKey === dedupeKey);
  store.push({ type: 'item', dedupeKey, ...mergeOp(before, op) });
  return op.id;
}

export function deleteItem(id) {
  const { items } = store.queue.getState();
  for (const x of items) if (x.type === 'tick' && x.itemId === id) store.queue.drop(x.dedupeKey);
  const dedupeKey = `item:${id}`;
  return store.push({ type: 'item', dedupeKey, ...mergeOp(items.find(x => x.dedupeKey === dedupeKey), { op: 'delete', id, data: null }) });
}

export const setDone = (itemId, date, completed) => store.push({ type: 'tick', itemId, date, completed, dedupeKey: `tick:${itemId}_${date}` });
export const setCalendarSound = value => store.push({ type: 'sound', value, dedupeKey: 'sound' });

/** action: start (now, or at an earlier moment) | pause | reset */
export function changeCommitment(action, at = Date.now()) {
  const { commitment } = currentCalendar();
  const result = { start: { isRunning: true, startTimeMs: at }, pause: { ...commitment, isRunning: false }, reset: { isRunning: false, startTimeMs: null } }[action];
  const body = action === 'start' ? { startTimeMs: at } : action === 'pause' ? { isRunning: false } : {};
  return store.push({ type: 'commitment', action, body, result, dedupeKey: 'commitment' });
}

export const calendarStore = store;

export function useCalendar(userId) {
  // What is waiting is read from the queue, which the React Compiler cannot see change.
  'use no memo';
  const state = store.useStore(userId);
  return useMemo(() => (state.userId ? { ...currentCalendar(), waiting: state.waiting, online: state.online } : state), [state]);
}
