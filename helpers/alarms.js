// helpers/alarms.js
//
// Keeps the alarms in the phone equal to the user's reminders and calendar, so they ring on time
// without network, and tells the server which minutes ring here, so it does not push them too.
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import apiClient from './apiClient';
import Logger from './logger';
import NotificationService from './NotificationService';
import { localTimes, planAlarms } from './alarmPlan';
import { calendarStore, currentCalendar } from './calendarStore';
import { currentReminders, prayerLookup, remindersStore } from './remindersStore';
import { getPrefs, getReminderSettings, prefsStore } from './prefsStore';
import { exactAlarmsAllowed } from './exactAlarms';
import { getLocale, onLocaleChange, translateIn } from './i18n';
import { formatClock } from './format';
import { dayOf, phoneClock } from './occurrences';

// iOS keeps 64 for an app; a few stay free for the rest timer.
const BUDGET = Platform.OS === 'ios' ? 56 : 120;
const OURS = /^(reminder|calendar)[_:]/;

let userId = null;
let timer = null;
let running = null;
let again = false;
let reported = null;
let stops = [];

function plan() {
  const { notificationsEnabled } = getPrefs();
  if (!notificationsEnabled) return [];
  const settings = getReminderSettings();
  const { items, completions, soundEnabled } = currentCalendar();
  const locale = getLocale();
  const t = (key, vars) => translateIn(locale, key, vars);
  const time = at => formatClock(phoneClock.parts(at).timeKey, locale === 'ar');
  return planAlarms({
    now: Date.now(),
    budget: BUDGET,
    reminders: currentReminders(),
    items,
    isDone: (id, day) => !!completions[`${id}_${day}`],
    quiet: { enabled: settings.quietHoursEnabled, ...settings.quietHours },
    calendarSound: soundEnabled,
    prayerTime: prayerLookup(remindersStore.getState().prayerTimes),
    texts: {
      reminder: t('reminders.untitled'),
      calendar: t('calendar.calendar'),
      body: (kind, source, at) => {
        if (kind === 'reminder') return t('reminders.itIsTime');
        const type = t(`calendar.types.${source.type}`);
        return type.startsWith('calendar.') ? time(at) : `${time(at)} · ${type}`;
      },
    },
  });
}

async function apply(who) {
  await NotificationService.ensureChannels();
  const prefs = getPrefs();
  const allowed = await NotificationService.hasPermission();
  // Without "Alarms & reminders" Android may ring an hour late. The server's push is on time, so it
  // rings instead, unless this phone cannot get pushes at all.
  const token = allowed ? await NotificationService.registerToken() : null;
  const exact = exactAlarmsAllowed();
  const here = allowed && (exact || !token);
  const alarms = here ? plan() : [];
  // Changing that permission turns the alarms already set into late ones, or drops them, so they are set again.
  const signature = a => [exact, a.title, a.body, a.silent, a.still, prefs.sound, prefs.vibration, a.kind === 'reminder' && getReminderSettings().soundDefault].join('|');
  const wanted = new Map(alarms.map(a => [a.key, a]));
  const present = new Set();
  for (const n of await NotificationService.scheduled()) {
    const id = n.identifier;
    const a = wanted.get(id);
    if (a && n.content?.data?.signature === signature(a)) present.add(id);
    // "calendar:…" and bare ids were set by older versions of the app.
    else if (OURS.test(id) || (!a && ['calendar', 'reminder'].includes(n.content?.data?.type))) await NotificationService.cancel(id);
  }
  for (const a of alarms) {
    if (present.has(a.key) || a.at <= Date.now()) continue;
    if (userId !== who) return;
    const data =
      a.kind === 'reminder'
        ? { type: 'reminder', reminderId: a.id }
        : { type: 'calendar_item', itemId: a.id, startDate: phoneClock.parts(a.at).dateKey };
    await NotificationService.schedule({ identifier: a.key, ...a, data: { ...data, kind: a.kind, at: a.at, userId: who, signature: signature(a) } });
  }
  if (token && userId === who) await report(token, who, alarms);
}

async function report(token, who, alarms) {
  const { reminder, calendar } = localTimes(alarms);
  const body = { token, reminders: reminder, calendar };
  const key = `${who}${JSON.stringify(body)}`;
  if (key === reported) return;
  await apiClient.put('/notifications/local-alarms', body, { silentErrors: true });
  reported = key;
}

function run() {
  if (running) {
    again = true;
    return running;
  }
  const who = userId;
  if (!who || !NotificationService.isAvailable || !remindersStore.getState().ready || !calendarStore.getState().ready || !prefsStore.getState().ready) return Promise.resolve();
  running = apply(who)
    .catch(e => Logger.warn('alarms', e?.message))
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        planSoon();
      }
    });
  return running;
}

export function planSoon(delay = 500) {
  clearTimeout(timer);
  timer = setTimeout(run, delay);
}

export function startAlarms(id) {
  if (userId === id) return;
  stopAlarms();
  userId = id;
  reported = null;
  let net = true;
  stops = [
    remindersStore.subscribe(() => planSoon()),
    calendarStore.subscribe(() => planSoon()),
    prefsStore.subscribe(() => planSoon()),
    onLocaleChange(() => planSoon()),
    NetInfo.addEventListener(info => {
      const now = info?.isConnected !== false;
      if (now && !net) planSoon(2500);
      net = now;
    }),
  ];
  const app = AppState.addEventListener('change', state => state === 'active' && planSoon());
  stops.push(() => app.remove());
  planSoon(1500);
}

export function stopAlarms() {
  userId = null;
  clearTimeout(timer);
  stops.forEach(stop => stop());
  stops = [];
}

/** Takes away what is already in the notification shade for something that was done or deleted. */
export const clearShownFor = (kind, id, day) =>
  NotificationService.dismissWhere(d => (d.reminderId || d.itemId) === id && (!day || dayOf(d.startDate) === day) && (d.kind || kind) === kind);
