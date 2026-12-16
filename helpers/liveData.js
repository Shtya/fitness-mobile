// helpers/liveData.js
//
// What runs for as long as someone is signed in, whichever screen is open: their data saved on
// the phone, the live connections, the alarms, and where this phone's notifications go.
import { AppState } from 'react-native';
import { calendarStore } from './calendarStore';
import { chatStore, unreadTotal } from './chatStore';
import { addArrived, inboxStore, readElsewhere } from './inboxStore';
import { notificationSocket } from './notificationSocket';
import NotificationService from './NotificationService';
import { moveOldQueues } from './oldQueues';
import { getReminderSettings, prefsStore } from './prefsStore';
import { remindersStore } from './remindersStore';
import { calorieStore } from './calcStore';
import { favoriteStore } from './recipeData';
import { walletStore } from './walletStore';
import { reportOutbox } from './reportOutbox';
import { profileStore } from './profileStore';
import { startAlarms, stopAlarms } from './alarms';
import Logger from './logger';

// The last five hold changes made offline: opened at sign-in so they are sent when the network is back,
// even if their screen is never opened again.
const STORES = [prefsStore, chatStore, inboxStore, remindersStore, calendarStore, reportOutbox, profileStore, calorieStore, favoriteStore, walletStore];
let userId = null;
let stops = [];

/** The number on the app's icon: unread messages and unread notifications, like the server counts it. */
function updateBadge() {
  const chat = chatStore.getState();
  const inbox = inboxStore.getState();
  // Until both are known, the number the last push put there is better than half of it.
  if (chat.known && inbox.known) NotificationService.updateBadge(unreadTotal(chat) + inbox.unread);
}

function onNotification(payload) {
  if (!addArrived(payload)) return;
  const { id, type, title, message, data } = payload;
  NotificationService.notice({ kind: 'inbox', title, body: message, data: { ...data, notificationId: id, notificationType: type } });
}

export async function startLiveData(id) {
  if (!id || userId === id) return;
  stopLiveData();
  userId = id;
  await Promise.all(STORES.map(store => store.start(id)));
  if (userId !== id) return;
  await moveOldQueues(id).catch(e => Logger.warn('moveOldQueues', e?.message));
  if (userId !== id) return;

  let place = '';
  let badge = '';
  stops = [
    notificationSocket.on('connect', () => inboxStore.refresh({ force: true })),
    notificationSocket.on('notification', onNotification),
    notificationSocket.on('notifications_read', readElsewhere),
    notificationSocket.on('reminders_changed', () => remindersStore.refresh({ force: true })),
    notificationSocket.on('calendar_changed', () => calendarStore.refresh({ force: true })),
    notificationSocket.start(),
    ...[chatStore, inboxStore, prefsStore].map(store =>
      store.subscribe(() => {
        const next = `${unreadTotal(chatStore.getState())}|${inboxStore.getState().unread}|${chatStore.getState().known && inboxStore.getState().known}|${prefsStore.getState().chat.badge}`;
        if (next !== badge) updateBadge();
        badge = next;
      }),
    ),
    prefsStore.subscribe(() => {
      // Prayer times follow the city.
      const { city, country } = getReminderSettings();
      const next = `${city}|${country}`;
      if (place && place !== next) remindersStore.refresh({ force: true });
      place = next;
    }),
  ];
  const app = AppState.addEventListener('change', state => state === 'active' && updateBadge());
  stops.push(() => app.remove());

  startAlarms(id);
  NotificationService.startSession(id).catch(e => Logger.warn('startSession', e?.message));
  // The open screen loads its own first; the rest follow without competing with it.
  await prefsStore.refresh();
  await Promise.all([chatStore.refresh(), inboxStore.refresh()]);
  await Promise.all([remindersStore.refresh(), calendarStore.refresh()]);
}

/** At sign-out: nothing of this user stays in memory. What was not sent yet is kept on the phone. */
export function stopLiveData() {
  userId = null;
  stopAlarms();
  stops.forEach(stop => stop());
  stops = [];
  STORES.forEach(store => store.forget());
}
