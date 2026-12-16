// screens/nutrition/nutritionStore.js
//
// The nutrition plan, its logs and the changes waiting to be sent, kept for one signed-in user.
//   opening    shows what is saved on the phone at once, then refreshes it from the server
//   ticking    goes into the DraftQueue first (screen and disk), and is sent in the background
//   network    when it is back: sends what is waiting, then loads the newest data
// It lives outside the screen, so sending goes on when another tab is open.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import apiClient from '../../helpers/apiClient';
import Logger from '../../helpers/logger';
import UserStorage from '../../helpers/userStorage';
import { createDraftQueue } from '../../helpers/draftQueue';
import { buildLog, dateOfDay, logDate, putLog, ticksOf, todayIn, weekOf } from '../../helpers/nutritionData';

const QUEUE_KEY = '@so7bafit_nutrition_draft_queue';
const PLAN_KEY = '@so7bafit_nutrition_plan_v2';
const WEEK_KEY = '@so7bafit_nutrition_week_v2';
const HISTORY_KEY = '@so7bafit_nutrition_history_v2';
/** Ticks used to be kept apart from the queue, by weekday only, so last week's could come back. */
const OLD_PROGRESS_KEY = '@so7bafit_nutrition_progress_v1';

const HISTORY_DAYS = 30;
const FRESH_MS = 60 * 1000;
/** Taps on several foods in a row become one request for the meal. */
const SEND_AFTER = 900;
const OPTS = { silentErrors: true };

/** Today in the person's timezone (the plan says it), so the day changes at their midnight on every app. */
const today = () => todayIn(state?.plan?.timezone);
const EMPTY = { userId: null, ready: false, plan: null, known: false, logs: {}, refreshing: false, failed: false, updatedAt: 0, today: todayIn(), online: true };

let state = EMPTY;
const listeners = new Set();
const set = patch => {
  state = { ...state, ...patch };
  // the plan carries the person's timezone, which can move today
  if ('plan' in patch && state.today !== today()) state = { ...state, today: today() };
  listeners.forEach(fn => fn());
};
const subscribe = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// ── The queue ────────────────────────────────────────────────────────────────
/** Answers that came back lately: a list that was asked for before them must not undo them. */
const confirmed = new Map();

/** Entries saved by older versions had no date in their key, and could be a kind the server never had. */
function upgrade(entry) {
  if (!entry?.payload || (entry.type && entry.type !== 'foodLog')) return null;
  const date = entry.date || logDate(entry.payload);
  return { ...entry, type: 'foodLog', date, dedupeKey: keyOf(date, entry.payload) };
}

const keyOf = (date, log) => `${date}:${log.planId}:${log.day}:${log.mealIndex ?? 'day'}`;

async function signedIn(userId) {
  return (await UserStorage.currentUserId()) === userId;
}

const queue = createDraftQueue({
  load: async who => JSON.parse((await UserStorage.getItemOf(who, QUEUE_KEY)) || '[]'),
  save: (who, items) => UserStorage.setItemOf(who, QUEUE_KEY, JSON.stringify(items)),
  send: async entry => (await apiClient.post('/nutrition/food-logs', entry.payload, OPTS)).data,
  isOwner: signedIn,
  upgrade,
  onSent: (entry, log) => {
    if (!log?.id) return;
    confirmed.set(entry.dedupeKey, { log, date: entry.date, at: Date.now() });
    setLogs({ [entry.date]: putLog(state.logs[entry.date], log) });
  },
});

let sendTimer = null;
function sendLater(delay = SEND_AFTER) {
  clearTimeout(sendTimer);
  sendTimer = setTimeout(sendWaiting, delay);
}

async function sendWaiting(options) {
  clearTimeout(sendTimer);
  if (connected) await queue.flush(options);
  const due = queue.nextDue();
  if (due != null && connected) sendLater(Math.max(SEND_AFTER, due - Date.now()));
}

// ── Saved copies ─────────────────────────────────────────────────────────────
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

const saveTimers = {};
/** Several changes in a moment are written once. */
function save(key, pick) {
  const { userId } = state;
  clearTimeout(saveTimers[key]);
  saveTimers[key] = setTimeout(() => {
    if (state.userId === userId) UserStorage.setItemOf(userId, key, JSON.stringify(pick())).catch(e => Logger.warn('nutrition save', e?.message));
  }, 150);
}

function setLogs(byDate) {
  const changed = Object.entries(byDate).filter(([date, logs]) => !same(state.logs[date] || [], logs));
  if (!changed.length) return;
  set({ logs: { ...state.logs, ...Object.fromEntries(changed) } });
  const week = new Set(weekOf(today()));
  const part = inWeek => () => Object.fromEntries(Object.entries(state.logs).filter(([date, logs]) => logs.length && week.has(date) === inWeek));
  if (changed.some(([date]) => week.has(date))) save(WEEK_KEY, part(true));
  if (changed.some(([date]) => !week.has(date))) save(HISTORY_KEY, part(false));
}

function setPlan(plan) {
  if (!same(state.plan, plan)) set({ plan, known: true });
  else if (!state.known) set({ known: true });
  savePlan();
}

const savePlan = () => save(PLAN_KEY, () => ({ plan: state.plan, at: state.updatedAt }));

async function open(userId) {
  confirmed.clear();
  loading = null;
  loadedAt = 0;
  set({ ...EMPTY, userId, today: today(), online: state.online });
  const read = key =>
    UserStorage.getItemOf(userId, key)
      .then(raw => (raw ? JSON.parse(raw) : null))
      .catch(() => null);
  const [plan, week, history] = await Promise.all([read(PLAN_KEY), read(WEEK_KEY), read(HISTORY_KEY), queue.open(userId)]);
  if (state.userId !== userId) return;
  set({ ready: true, plan: plan?.plan ?? null, known: !!plan, updatedAt: plan?.at || 0, logs: { ...history, ...week } });
  UserStorage.removeItemOf(userId, OLD_PROGRESS_KEY).catch(() => {});
}

// ── The server ───────────────────────────────────────────────────────────────
const get = (url, params) => apiClient.get(url, { ...OPTS, params }).then(r => r.data);

/** Puts back what the server confirmed after this list was asked for. */
function withConfirmed(date, logs, askedAt) {
  for (const c of confirmed.values()) if (c.date === date && c.at >= askedAt) logs = putLog(logs, c.log);
  return logs;
}

async function loadPlan() {
  try {
    return (await get('/nutrition/my/meal-plan')) || null;
  } catch (e) {
    // "No active plan" is an answer: an old copy must not stay on screen.
    if (e?.response?.status === 404) return null;
    throw e;
  }
}

async function load(userId, options) {
  const mine = () => state.userId === userId;
  if (!(await signedIn(userId)) || !mine()) return;
  set({ refreshing: true });
  await sendWaiting(options);
  if (!mine()) return;

  const askedAt = Date.now();
  const now = today();
  const ahead = weekOf(now).filter(date => date >= now);
  const put = (date, logs) => [date, withConfirmed(date, Array.isArray(logs) ? logs : [], askedAt)];

  const results = await Promise.allSettled([
    loadPlan().then(plan => mine() && setPlan(plan)),
    // One request for the past month. It stops at this moment, so today and the days after it are asked for one by one.
    get('/nutrition/my/meal-logs', { days: HISTORY_DAYS }).then(logs => {
      if (!mine() || !Array.isArray(logs)) return;
      const from = new Date(askedAt - (HISTORY_DAYS - 1) * 86400000).toISOString().slice(0, 10);
      const byDate = {};
      for (const date of Object.keys(state.logs)) if (date < now) byDate[date] = [];
      for (const date of weekOf(now)) if (date < now) byDate[date] = [];
      for (const log of logs) if (logDate(log) < now && logDate(log) >= from) (byDate[logDate(log)] ||= []).push(log);
      setLogs(Object.fromEntries(Object.entries(byDate).map(([date, l]) => put(date, l))));
    }),
    Promise.all(ahead.map(date => get('/nutrition/my/meal-logs', { date }).then(logs => put(date, logs)))).then(all => mine() && setLogs(Object.fromEntries(all))),
  ]);
  if (!mine()) return;
  for (const [key, c] of confirmed) if (c.at < askedAt) confirmed.delete(key);
  const bad = results.find(r => r.status === 'rejected');
  if (bad) Logger.warn('nutrition refresh', bad.reason?.message);
  set({ refreshing: false, failed: !!bad, updatedAt: bad ? state.updatedAt : Date.now() });
  if (bad) return;
  loadedAt = Date.now();
  savePlan();
}

let loading = null;
/** Since the app started: opening it again always asks the server. */
let loadedAt = 0;
/** Sends what is waiting, then loads the newest data. Without `force` it does so at most once a minute. */
export function refreshNutrition({ force = false } = {}) {
  const { userId } = state;
  if (!userId || !connected) return Promise.resolve();
  if (loading) return loading;
  if (!force && Date.now() - loadedAt < FRESH_MS) return sendWaiting();
  const mine = load(userId, { force })
    .catch(e => {
      Logger.warn('nutrition refresh', e?.message);
      if (state.userId === userId) set({ refreshing: false, failed: true });
    })
    .finally(() => {
      if (loading === mine) loading = null;
    });
  loading = mine;
  return mine;
}

// ── Triggers ─────────────────────────────────────────────────────────────────
let connected = true;
let opening = null;
let stopTriggers = null;

function onNet(net) {
  const was = state.online;
  connected = net?.isConnected !== false;
  const online = connected && net?.isInternetReachable !== false;
  if (online !== was) set({ online });
  // The first requests after a reconnect often fail while the phone is still settling.
  if (online && !was) setTimeout(() => refreshNutrition({ force: true }), 600);
  else if (connected && queue.nextDue() != null) sendLater();
}

/** A new day: other dates for the week's tabs, and other logs. */
function checkDay() {
  if (state.today === today()) return;
  set({ today: today() });
  refreshNutrition({ force: true });
}

function watch() {
  const net = NetInfo.addEventListener(onNet);
  const app = AppState.addEventListener('change', s => {
    if (s === 'active') {
      checkDay();
      refreshNutrition();
    } else sendWaiting();
  });
  const clock = setInterval(checkDay, 30 * 1000);
  return () => {
    net();
    app.remove();
    clearInterval(clock);
  };
}

/** Opens the saved data of `userId`. Asking again for the same user changes nothing. */
export function startNutrition(userId) {
  if (!userId) return Promise.resolve();
  stopTriggers ||= watch();
  if (state.userId === userId) return opening || Promise.resolve();
  opening = open(userId).finally(() => {
    opening = null;
  });
  return opening;
}

/** Call at sign-out: nothing of this user stays in memory. What was not sent is still on the device. */
export function forgetNutrition() {
  stopTriggers?.();
  stopTriggers = null;
  clearTimeout(sendTimer);
  Object.values(saveTimers).forEach(clearTimeout);
  confirmed.clear();
  loading = null;
  queue.close();
  set({ ...EMPTY, today: today() });
}

// ── The screen ───────────────────────────────────────────────────────────────
const waitingFor = (items, date) => items.filter(x => x.date === date).map(x => x.payload);

/**
 * Ticks or clears things of one meal (`meal` null: the day's supplements).
 * `changes` are ticks by key, see itemKey and suppKey.
 */
export function markTaken({ day, meal, changes, titles }) {
  const date = dateOfDay(day.key, today());
  const ticks = { ...ticksOf(state.logs[date], waitingFor(queue.getState().items, date)), ...changes };
  const payload = buildLog({ planId: state.plan?.id, day, meal, ticks, date, titles });
  queue.push({ type: 'foodLog', date, dedupeKey: keyOf(date, payload), payload });
  sendLater();
}

/** Sends now what is waiting for its turn or was refused before. */
export const syncNow = () => refreshNutrition({ force: true });

export function useNutrition(userId) {
  useEffect(() => {
    startNutrition(userId).then(() => refreshNutrition());
  }, [userId]);
  const data = useSyncExternalStore(subscribe, () => state);
  const drafts = useSyncExternalStore(queue.subscribe, queue.getState);
  // Never another user's data, not even for the moment it takes to open this one's.
  return data.userId === userId ? { ...data, drafts } : { ...EMPTY, drafts: { items: [], syncing: false } };
}

const NOTHING = [];
/** What is ticked on `date`. Changes only when that date does. */
export function useTicks(logs, items, date) {
  const signature = items.filter(x => x.date === date).map(x => x._id).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const waiting = useMemo(() => waitingFor(items, date), [signature, date]);
  const ofDate = logs[date] || NOTHING;
  return useMemo(() => ticksOf(ofDate, waiting), [ofDate, waiting]);
}
