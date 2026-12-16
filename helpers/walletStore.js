// helpers/walletStore.js
//
// The wallet (the website's wallet tab: /money/tracker), kept on the phone for one user. A change
// shows at once, waits here, and is sent in order (walletQueue.js).
import { useMemo } from 'react';
import apiClient from './apiClient';
import { createSyncStore } from './syncStore';
import { useToday } from './useToday';
import { createWalletQueue } from './walletQueue';
import { withWaiting } from './walletRules';

const quiet = { silentErrors: true };
const data = request => request.then(r => r.data);
const http = {
  get: url => data(apiClient.get(url, quiet)),
  post: (url, body) => data(apiClient.post(url, body, quiet)),
  patch: (url, body) => data(apiClient.patch(url, body, quiet)),
  delete: (url, params) => data(apiClient.delete(url, { ...quiet, params })),
};

const changes = createWalletQueue({ http, queue: () => store.queue, push: entry => store.push(entry), getTracker: () => store.getState().tracker });

const store = createSyncStore({
  key: '@so7bafit_wallet_v1',
  data: { tracker: null },
  large: ['tracker'],
  fetch: async () => ({ tracker: await http.get('/money/tracker') }),
  send: changes.send,
  onSent(entry, tracker, api) {
    if (!tracker?.summary) return;
    changes.settle(entry, tracker);
    api.set({ tracker, known: true, updatedAt: Date.now() });
  },
});

export const walletStore = store;
export const idOf = changes.idOf;
export const addEntry = changes.add;
export const editEntry = changes.edit;
export const toggleReceived = changes.toggle;
export const removeEntry = changes.remove;
export const forgetRefused = changes.forget;
export const setBalance = changes.setBalance;

/**
 * Adds to a pocket or takes out of it. Sent twice it would count twice, so it never waits: it needs
 * the server's answer now, and throws without one.
 */
export async function moveBalance(mode, pocket, amount) {
  const owner = store.getState().userId;
  const tracker = await http.patch('/money/tracker/balance', { mode, pocket, amount });
  if (store.getState().userId === owner) store.set({ tracker, updatedAt: Date.now() });
}

export function useWallet(userId) {
  const state = store.useStore(userId);
  const today = useToday();
  const { tracker, waiting } = state;
  const view = useMemo(() => withWaiting(tracker, waiting, today), [tracker, waiting, today]);
  return { ...state, view, today };
}
