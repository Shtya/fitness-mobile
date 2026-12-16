// helpers/oldQueues.js — changes an older version of the app could not send yet move to the new queues, once.
import AsyncStorage from '@react-native-async-storage/async-storage';
import UserStorage from './userStorage';
import { deleteItem, saveItem, setDone } from './calendarStore';
import { deleteReminder, saveReminder } from './remindersStore';
import { getPrefs, setMuted } from './prefsStore';
import { apiToUiReminder } from './reminderMapper';

const CALENDAR = '@so7bafit_calendar_pending_v1';
const REMINDERS = '@reminders_pending_ops';
const MUTED = '@so7bafit_notif_muted_convos';

async function take(userId, key, move) {
  const raw = await UserStorage.getItemOf(userId, key).catch(() => null);
  if (!raw) return;
  let list = [];
  try {
    list = JSON.parse(raw);
  } catch {}
  for (const change of Array.isArray(list) ? list : []) move(change);
  await UserStorage.removeItemOf(userId, key);
}

/** After the stores are open. */
export async function moveOldQueues(userId) {
  const made = new Map();
  await take(userId, CALENDAR, ({ type, payload = {} }) => {
    const id = made.get(payload.itemId) ?? payload.itemId;
    if (type === 'toggle' && id) setDone(id, payload.date, !payload.wasCompleted);
    if (type === 'delete' && id) deleteItem(id);
    if (type === 'save' && payload.form) {
      const saved = saveItem(payload.isNew ? null : id, payload.form);
      if (payload.tempId) made.set(payload.tempId, saved);
    }
  });
  await take(userId, REMINDERS, ({ type, id, data }) => {
    if (type === 'delete' && !String(id).startsWith('temp_')) deleteReminder(id);
    if (!data || !['create', 'update'].includes(type)) return;
    const { title, notes, type: kind, active, priority, sound, schedule } = apiToUiReminder(data);
    saveReminder(type === 'create' || String(id).startsWith('temp_') ? null : id, { title, notes, type: kind, active, priority, sound, schedule });
  });
  const muted = await AsyncStorage.getItem(MUTED);
  if (muted) {
    try {
      const have = getPrefs().mutedConversationIds;
      for (const id of JSON.parse(muted)) if (!have.includes(id)) setMuted(id, true);
    } catch {}
    await AsyncStorage.removeItem(MUTED);
  }
}
