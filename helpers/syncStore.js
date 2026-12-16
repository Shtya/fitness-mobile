// helpers/syncStore.js
//
// A screen's data that lives outside the screen, kept for one signed-in user:
//   opening    shows what is saved on the phone at once, then refreshes it from the server
//   changing   goes into the queue first (screen and disk), and is sent in the background
//   network    when it is back: sends what is waiting, then loads the newest data
// Reminders, the calendar, the inbox, the chat and the notification settings all use it.
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import Logger from './logger';
import UserStorage from './userStorage';
import { createDraftQueue } from './draftQueue';

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const signedIn = async userId => (await UserStorage.currentUserId()) === userId;

/**
 *   key          name of the saved copy; the queue is saved next to it
 *   data         what is saved, at its empty value: { list: [] }
 *   fetch(get)   → the newest data, as a patch of `data` (`get()` reads the state)
 *   send(entry, api)   sends one waiting change; `api.note(patch)` keeps its progress
 *   onSent(entry, answer, api)
 *   start(api)   extra listeners while someone is signed in; returns how to stop them
 *   large        fields too big to compare: they are only set when they changed
 */
export function createSyncStore({ key, data, fetch, send, onSent, start, upgrade, saved = x => x, sendAfter = 300, freshMs = 60000, large = [] }) {
  const QUEUE = `${key}_queue`;
  const FIELDS = Object.keys(data);
  const EMPTY = { ...data, userId: null, ready: false, known: false, refreshing: false, failed: false, updatedAt: 0 };
  let state = EMPTY;
  let online = true;
  let connected = true;
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => fn());

  let saveTimer = null;
  function save() {
    const { userId } = state;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!userId || state.userId !== userId) return;
      const copy = saved(Object.fromEntries(FIELDS.map(f => [f, state[f]])));
      UserStorage.setItemOf(userId, key, JSON.stringify({ ...copy, at: state.updatedAt })).catch(e => Logger.warn(`${key} save`, e?.message));
    }, 250);
  }

  /** Data that did not change keeps its identity, so nothing on screen is drawn again for it. */
  function set(patch) {
    const changed = Object.entries(patch).filter(([f, v]) => state[f] !== v && !(FIELDS.includes(f) && !large.includes(f) && same(state[f], v)));
    if (!changed.length) return;
    state = { ...state, ...Object.fromEntries(changed) };
    emit();
    if (changed.some(([f]) => FIELDS.includes(f) || f === 'updatedAt')) save();
  }

  const api = { get: () => state, set, refresh, queue: null, isOnline: () => online, sendNow: () => sendLater(0) };

  const queue = createDraftQueue({
    load: async who => JSON.parse((await UserStorage.getItemOf(who, QUEUE)) || '[]'),
    save: (who, items) => UserStorage.setItemOf(who, QUEUE, JSON.stringify(items)),
    send: entry => send(entry, { ...api, note: patch => queue.note(entry._id, patch) }),
    isOwner: signedIn,
    onSent: (entry, answer) => onSent?.(entry, answer, api),
    upgrade,
  });
  api.queue = queue;

  let sendTimer = null;
  function sendLater(delay = sendAfter) {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(sendWaiting, delay);
  }
  async function sendWaiting(options) {
    clearTimeout(sendTimer);
    if (connected) await queue.flush(options);
    const due = queue.nextDue();
    if (due != null && connected) sendLater(Math.max(sendAfter, due - Date.now()));
  }

  let opening = null;
  async function open(userId) {
    loading = null;
    loadedAt = 0;
    state = { ...EMPTY, userId };
    emit();
    const [copy] = await Promise.all([
      UserStorage.getItemOf(userId, key)
        .then(raw => (raw ? JSON.parse(raw) : null))
        .catch(() => null),
      queue.open(userId),
    ]);
    if (state.userId !== userId) return;
    const known = copy ? Object.fromEntries(FIELDS.filter(f => copy[f] !== undefined).map(f => [f, copy[f]])) : {};
    // Something that arrived while the copy was being read is newer than it.
    const arrived = Object.fromEntries(FIELDS.filter(f => state[f] !== data[f]).map(f => [f, state[f]]));
    state = { ...state, ...known, ...arrived, ready: true, known: !!copy || state.known, updatedAt: state.updatedAt || copy?.at || 0 };
    emit();
  }

  let loading = null;
  let again = false;
  /** Since the app started: opening it again always asks the server. */
  let loadedAt = 0;

  async function load(userId, options) {
    const mine = () => state.userId === userId;
    await opening;
    if (!(await signedIn(userId)) || !mine()) return;
    set({ refreshing: true });
    try {
      await sendWaiting(options);
      const patch = mine() ? await fetch(() => state) : null;
      if (!mine()) return;
      loadedAt = Date.now();
      set({ ...(typeof patch === 'function' ? patch(state) : patch), refreshing: false, failed: false, known: true, updatedAt: loadedAt });
    } catch (e) {
      Logger.warn(`${key} refresh`, e?.message);
      if (mine()) set({ refreshing: false, failed: true });
    }
  }

  /** Sends what is waiting, then loads the newest data. Without `force` it loads at most once a minute. */
  function refresh({ force = false, retry = false } = {}) {
    const { userId } = state;
    if (!userId || !connected) return Promise.resolve();
    if (loading) {
      // Asked because something changed: the answer on its way may be from before it.
      again ||= force;
      return loading;
    }
    if (!force && Date.now() - loadedAt < freshMs) return sendWaiting();
    const run = load(userId, { force: retry }).finally(() => {
      if (loading !== run) return;
      loading = null;
      if (again) {
        again = false;
        refresh({ force: true });
      }
    });
    loading = run;
    return run;
  }

  function watch() {
    const net = NetInfo.addEventListener(info => {
      const was = online;
      connected = info?.isConnected !== false;
      online = connected && info?.isInternetReachable !== false;
      if (online !== was) emit();
      // The first requests after a reconnect often fail while the phone is still settling.
      if (online && !was) setTimeout(() => refresh({ force: true, retry: true }), 600);
      else if (connected && queue.nextDue() != null) sendLater();
    });
    const app = AppState.addEventListener('change', s => (s === 'active' ? refresh() : sendWaiting()));
    const stop = start?.(api);
    return () => {
      net();
      app.remove();
      stop?.();
    };
  }

  let unwatch = null;
  const view = { state: null, items: null, online: null, value: null };

  return {
    api,
    queue,
    set,
    refresh,
    getState: () => state,
    isOnline: () => online,
    /** Opens the saved data of `userId`. Asking again for the same user changes nothing. */
    start(userId) {
      if (!userId) return Promise.resolve();
      if (state.userId !== userId) {
        opening = open(userId).finally(() => {
          opening = null;
        });
      }
      unwatch ||= watch();
      return opening || Promise.resolve();
    },
    /** At sign-out: nothing of this user stays in memory. What was not sent is still on the device. */
    forget() {
      unwatch?.();
      unwatch = null;
      clearTimeout(sendTimer);
      clearTimeout(saveTimer);
      loading = null;
      again = false;
      queue.close();
      state = EMPTY;
      emit();
    },
    push(entry) {
      const done = queue.push(entry);
      sendLater();
      return done;
    },
    /** The way to the server is open again: what is waiting does not wait for its next try. */
    sendNow: () => sendWaiting({ force: 'waiting' }),
    /** Sends now what is waiting for its turn or was refused before. */
    retry: () => refresh({ force: true, retry: true }),
    subscribe(fn) {
      listeners.add(fn);
      const off = queue.subscribe(fn);
      return () => {
        listeners.delete(fn);
        off();
      };
    },
    /** { …state, waiting, online }, the same object until something changes. */
    snapshot() {
      const { items } = queue.getState();
      if (view.state !== state || view.items !== items || view.online !== online) Object.assign(view, { state, items, online, value: { ...state, waiting: items, online } });
      return view.value;
    },
    useStore(userId) {
      useEffect(() => {
        if (userId) this.start(userId).then(() => refresh());
      }, [userId]);
      const value = useSyncExternalStore(this.subscribe, this.snapshot);
      // Never another user's data, not even for the moment it takes to open this one's.
      return value.userId === userId ? value : { ...EMPTY, waiting: [], online };
    },
  };
}
