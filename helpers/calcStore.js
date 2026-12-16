// helpers/calcStore.js
//
// The calorie calculations a client saved (the website's "Save calculation"). A save is shown at
// once and kept on the phone until the server has it, so it also works without a connection.
import apiClient from './apiClient';
import { createSyncStore } from './syncStore';

const quiet = { silentErrors: true };
const LOCAL = 'local_';

const store = createSyncStore({
  key: '@so7bafit_calorie_calcs_v1',
  data: { list: [] },
  async fetch() {
    const { data } = await apiClient.get('/calorie-calculations', quiet);
    const server = Array.isArray(data) ? data : [];
    // Saves not on the server yet stay on top.
    const waiting = store.queue.getState().items.map(entry => entry.local);
    return { list: [...waiting, ...server] };
  },
  send: async entry => (await apiClient.post('/calorie-calculations', entry.body, quiet)).data,
  onSent: (entry, saved) => {
    if (!saved?.id) return;
    store.set({ list: store.getState().list.map(x => (x.id === entry.local.id ? saved : x)) });
  },
});

export const calorieStore = store;
export const isWaiting = calc => String(calc?.id || '').startsWith(LOCAL);

/** `body` is savedCalculationBody(); returns the entry shown until the server answers. */
export function saveCalculation(body) {
  const local = { ...body, id: `${LOCAL}${Date.now()}`, createdAt: new Date().toISOString() };
  store.set({ list: [local, ...store.getState().list] });
  store.push({ dedupeKey: local.id, body, local });
  return local;
}

export const useCalculations = userId => store.useStore(userId);

/** The server refused it for good (a value out of its limits): it will not be sent again. */
export const isRefusedSave = calc => store.queue.getState().items.some(x => x.dedupeKey === calc?.id && x.refused);

/** Takes back a save the server has not got: off the list and out of the queue. */
export function discardSave(calc) {
  store.set({ list: store.getState().list.filter(x => x.id !== calc.id) });
  return store.queue.drop(calc.id);
}
