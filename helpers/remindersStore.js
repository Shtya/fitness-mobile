// helpers/remindersStore.js — the user's reminders, on the phone first (see syncStore.js).
import { useMemo } from 'react';
import apiClient from './apiClient';
import { createSyncStore } from './syncStore';
import { applyOps, mergeOp, newId } from './entityOps';
import { apiToUiReminder, mapReminderList, uiToApiReminder } from './reminderMapper';
import { phoneClock, ringTimes } from './occurrences';

const quiet = { silentErrors: true };
/** Deleted on another device in the meantime: there is nothing left to change. */
const gone = error => {
  if (error?.response?.status === 404) return null;
  throw error;
};

const store = createSyncStore({
  key: '@so7bafit_reminders_v2',
  data: { list: [], prayerTimes: {} },
  async fetch() {
    const { data } = await apiClient.get('/reminders', quiet);
    const list = mapReminderList(data);
    const patch = { list };
    if (list.some(r => r.schedule.mode === 'prayer')) {
      const prayers = await loadPrayerTimes().catch(() => null);
      if (prayers) patch.prayerTimes = prayers;
    }
    return patch;
  },
  send(entry) {
    const url = `/reminders/${entry.id}`;
    if (entry.op === 'delete') return apiClient.delete(url, quiet).catch(gone);
    if (entry.op === 'save' && entry.isNew) return apiClient.post('/reminders', { ...uiToApiReminder(entry.data), id: entry.id }, quiet);
    if (entry.op === 'save') return apiClient.put(url, uiToApiReminder(entry.data), quiet).catch(gone);
    if (entry.type === 'done') return apiClient.put(`${url}/complete`, { at: entry.at }, quiet).catch(gone);
    return apiClient.put(`${url}/snooze`, { minutes: entry.minutes, until: entry.until }, quiet).catch(gone);
  },
  onSent(entry, answer, { get, set }) {
    const { list } = get();
    if (entry.op === 'delete' || !answer) return set({ list: list.filter(r => r.id !== entry.id) });
    const saved = apiToUiReminder(answer.data);
    set({ list: list.some(r => r.id === entry.id) ? list.map(r => (r.id === entry.id ? saved : r)) : [saved, ...list] });
  },
});

/** { "2026-12-16": { Fajr: "05:10", … } } for this month and the next, for the city in the settings. */
export async function loadPrayerTimes() {
  const { data } = await apiClient.get('/reminders/prayer-times', quiet);
  return data?.days ?? {};
}

export const prayerLookup = days => (day, name) => days?.[day]?.[name] ?? null;

/** A time the server has and the schedule does not: the user snoozed it. */
function withSnooze(r, prayerTimes, now) {
  const next = r.reminderTime ? new Date(r.reminderTime).getTime() : NaN;
  if (!(next > now) || !r.active) return r;
  const anchor = r.createdAt ? phoneClock.parts(new Date(r.createdAt).getTime()).dateKey : undefined;
  const [planned] = ringTimes(r.schedule, { from: next - 60000, until: next + 60000, limit: 1, anchor, prayerTime: prayerLookup(prayerTimes) });
  return planned ? r : { ...r, snoozedUntil: r.reminderTime };
}

let seen = { state: null, items: null, list: [] };
/** The reminders as the user left them, with what is still waiting to be sent. */
export function currentReminders() {
  const state = store.getState();
  const { items } = store.queue.getState();
  if (seen.state === state && seen.items === items) return seen.list;
  const now = Date.now();
  let list = applyOps(
    state.list.map(r => withSnooze(r, state.prayerTimes, now)),
    items,
  );
  for (const entry of items) {
    if (entry.type === 'done') list = list.map(r => (r.id === entry.id ? { ...r, snoozedUntil: null, isCompleted: r.schedule.mode === 'once' || r.isCompleted } : r));
    if (entry.type === 'snooze') list = list.map(r => (r.id === entry.id ? { ...r, active: true, isCompleted: false, snoozedUntil: entry.until } : r));
  }
  seen = { state, items, list };
  return list;
}

const waitingFor = key => store.queue.getState().items.find(x => x.dedupeKey === key);
function pushOp(op) {
  const dedupeKey = `reminder:${op.id}`;
  return store.push({ type: 'reminder', dedupeKey, ...mergeOp(waitingFor(dedupeKey), op) });
}

export function saveReminder(id, data) {
  if (id) {
    // A changed time is the one that counts now, not an older "in 10 minutes".
    if (data.schedule) store.queue.drop(`snooze:${id}`);
    pushOp({ op: 'save', id, data });
    return id;
  }
  const made = newId();
  pushOp({ op: 'save', id: made, isNew: true, data: { active: true, isCompleted: false, createdAt: new Date().toISOString(), ...data } });
  return made;
}

export function deleteReminder(id) {
  for (const x of store.queue.getState().items) if (x.id === id && !x.op) store.queue.drop(x.dedupeKey);
  return pushOp({ op: 'delete', id, data: null });
}

/** Turning one on again also reopens a one-time reminder that was done. */
export const setReminderActive = (id, active) => saveReminder(id, active ? { active, isCompleted: false } : { active });

export function completeReminder(id) {
  store.queue.drop(`snooze:${id}`);
  return store.push({ type: 'done', id, at: new Date().toISOString(), dedupeKey: `done:${id}:${new Date().toDateString()}` });
}

export function snoozeReminder(id, minutes) {
  const until = new Date(Math.ceil((Date.now() + minutes * 60000) / 60000) * 60000).toISOString();
  return store.push({ type: 'snooze', id, minutes, until, dedupeKey: `snooze:${id}` });
}

export const remindersStore = store;

export function useReminders(userId) {
  // What is waiting is read from the queue, which the React Compiler cannot see change.
  'use no memo';
  const state = store.useStore(userId);
  return useMemo(() => ({ ...state, list: state.userId ? currentReminders() : [] }), [state]);
}
