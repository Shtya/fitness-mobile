// helpers/prefsStore.js
//
// Every choice of the notification settings: shown and applied on the phone at once, and kept
// waiting until the server, which sends the pushes, has it too.
import { useMemo } from 'react';
import apiClient from './apiClient';
import { createSyncStore } from './syncStore';
import { phoneZone } from './reminderMapper';

export const DEFAULT_PREFS = {
  notificationsEnabled: true,
  showPreview: true,
  sound: true,
  vibration: true,
  badge: true,
  backgroundOnly: false,
  groupByConversation: true,
  mutedConversationIds: [],
};

export const DEFAULT_REMINDER_SETTINGS = {
  timezone: 'Africa/Cairo',
  city: 'Cairo',
  country: 'Egypt',
  defaultSnooze: 10,
  quietHoursEnabled: false,
  quietHours: { start: '10:00 PM', end: '07:00 AM' },
  soundDefault: 'chime',
};

const only = (source, shape) => Object.fromEntries(Object.keys(shape).map(k => [k, source?.[k] ?? shape[k]]));
const URL = { chat: '/chat/me/settings', reminders: '/reminders/settings/user' };
const quiet = { silentErrors: true };

const store = createSyncStore({
  key: '@so7bafit_prefs_v1',
  data: { chat: DEFAULT_PREFS, reminders: DEFAULT_REMINDER_SETTINGS },
  async fetch() {
    const [chat, reminders] = await Promise.all([apiClient.get(URL.chat, quiet), apiClient.get(URL.reminders, quiet)]);
    const server = { chat: only(chat.data, DEFAULT_PREFS), reminders: only(reminders.data, DEFAULT_REMINDER_SETTINGS) };
    // Alarms ring by the phone's clock: the server has to use the same one.
    const zone = phoneZone();
    if (server.reminders.timezone !== zone) change('reminders', { timezone: zone });
    for (const entry of store.queue.getState().items) server[entry.type] = { ...server[entry.type], ...entry.patch };
    return server;
  },
  send: entry => apiClient.put(URL[entry.type], entry.patch, quiet),
});

function change(type, patch) {
  const waiting = store.queue.getState().items.find(x => x.dedupeKey === type);
  store.set({ [type]: { ...store.getState()[type], ...patch } });
  return store.push({ type, dedupeKey: type, patch: { ...waiting?.patch, ...patch } });
}

export const prefsStore = store;
export const getPrefs = () => store.getState().chat;
export const getReminderSettings = () => store.getState().reminders;
export const changePrefs = patch => change('chat', patch);
export const changeReminderSettings = patch => change('reminders', patch);

export const isMuted = id => getPrefs().mutedConversationIds.includes(id);
export function setMuted(id, muted) {
  const others = getPrefs().mutedConversationIds.filter(x => x !== id);
  return changePrefs({ mutedConversationIds: muted ? [...others, id] : others });
}

export function usePrefs(userId) {
  const state = store.useStore(userId);
  return useMemo(() => ({ ...state, failed: state.waiting.some(x => x.refused) }), [state]);
}
