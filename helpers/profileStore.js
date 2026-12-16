// helpers/profileStore.js
//
// The signed-in person's profile: their details, body measurements and progress photos. Saved on
// the phone, so it opens without a network, and asked from the server every time it opens.
// Changes wait in a queue and are sent in the background. Each can be sent twice: the server keeps
// one measurement a day, and the others replace what is there. Only photos need the network now.
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from './apiClient';
import { createSyncStore } from './syncStore';
import { fetchCurrentUser } from './currentUser';
import { measureBody, rowOf, rowsAfter } from './profileRules';
import { loadUserFromStorage, saveUser } from '../screens/workouts/useUser';

const quiet = { silentErrors: true };
const OLD_KEY = '@profile_pending_sync';
const ROWS = '/profile/measurements';
const PHOTOS = '/profile/photos';

const data = promise => promise.then(res => res.data);
/** The name of a plan or a coach. `before` stays when there was no answer; an answer "no" empties it. */
const nameOf = (id, url, before) =>
  id
    ? data(apiClient.get(url, quiet)).then(
        x => x?.name || x?.email || null,
        e => (e?.response ? null : before),
      )
    : Promise.resolve(null);

async function fetchAll(get) {
  const me = await fetchCurrentUser({ fresh: true, ...quiet });
  const old = get().names || {};
  const [workout, meal, coach, rows, photos] = await Promise.all([
    nameOf(me.activeExercisePlanId, `/plans/${me.activeExercisePlanId}`, old.workout),
    nameOf(me.activeMealPlanId, `/nutrition/meal-plans/${me.activeMealPlanId}`, old.meal),
    nameOf(me.coachId, `/auth/profile/${me.coachId}`, old.coach),
    data(apiClient.get(ROWS, { params: { days: 120 }, ...quiet })),
    data(apiClient.get(`${PHOTOS}/timeline`, { params: { limit: 100, sortBy: 'takenAt', sortOrder: 'DESC' }, ...quiet })),
  ]);
  return { me, names: { workout, meal, coach }, rows: (Array.isArray(rows) ? rows : []).map(rowOf), photos: photos?.records || [] };
}

async function remove(url) {
  // 404: an earlier try already deleted it.
  await apiClient.delete(url, quiet).catch(e => {
    if (e?.response?.status !== 404) throw e;
  });
  return null;
}

const store = createSyncStore({
  key: '@so7bafit_profile_v1',
  data: { me: null, names: null, rows: [], photos: [] },
  freshMs: 0,
  fetch: fetchAll,
  send({ op = 'add', id, body }) {
    if (op === 'profile') return data(apiClient.put(`/auth/profile/${id}`, body, quiet));
    if (op === 'scan') return data(apiClient.put(`/users/${id}/body-measurements`, { ...body, replaceExisting: true }, quiet));
    if (op === 'edit') return data(apiClient.put(`${ROWS}/${id}`, body, quiet));
    if (op === 'delete') return remove(`${ROWS}/${id}`);
    if (op === 'photo') return remove(`${PHOTOS}/${id}`);
    return data(apiClient.post(ROWS, body, quiet));
  },
  onSent(entry, answer, api) {
    const { me, rows, photos, known } = api.get();
    if (!known) return;
    if (entry.op === 'photo') api.set({ photos: photos.filter(p => p.id !== entry.id) });
    else if (entry.op !== 'profile') api.set({ rows: rowsAfter(rows, entry, answer) });
    else if (answer?.id === me?.id) {
      api.set({ me: { ...me, ...answer } });
      // The goals and the rest time are used on other screens too.
      loadUserFromStorage().then(user => (user?.id === answer.id ? saveUser({ ...user, ...answer }) : null)).catch(() => {});
    }
  },
});

export const profileStore = store;
const items = () => store.queue.getState().items;
const isLocal = id => String(id).startsWith('local-');

export function addMeasurement(form) {
  const localId = `local-${Date.now()}`;
  return store.push({ dedupeKey: localId, localId, body: measureBody(form) });
}

export function editMeasurement(id, form) {
  if (isLocal(id)) return store.push({ dedupeKey: id, localId: id, body: measureBody(form) });
  return store.push({ dedupeKey: `row-${id}`, op: 'edit', id, body: measureBody(form, true) });
}

/** A scan replaces what that day has. */
export const saveScan = (userId, body) => store.push({ dedupeKey: `scan-${body.date}`, op: 'scan', id: userId, body });

export function deleteMeasurement(id) {
  // Not on the server yet: it is only taken out of the queue.
  if (isLocal(id) || items().some(e => e.dedupeKey === id)) return store.queue.drop(id);
  return store.push({ dedupeKey: `row-${id}`, op: 'delete', id });
}

export function saveProfile(userId, changes) {
  const before = items().find(e => e.op === 'profile');
  return store.push({ dedupeKey: 'profile', op: 'profile', id: userId, body: { ...before?.body, ...changes } });
}

export const deletePhotos = id => store.push({ dedupeKey: `photo-${id}`, op: 'photo', id });

/** Gives up a change the server refused: the screen goes back to what the server has. */
export const forgetChange = dedupeKey => store.queue.drop(dedupeKey);

const file = (side, uri) => ({ uri, name: `${side}-${Date.now()}.jpg`, type: 'image/jpeg' });
const multipart = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000, ...quiet };

export async function uploadPhotos({ uris, takenAt, weight, note }) {
  const form = new FormData();
  form.append('data', JSON.stringify({ takenAt, weight, note }));
  for (const [side, uri] of Object.entries(uris)) if (uri) form.append(side, file(side, uri));
  await apiClient.post(PHOTOS, form, multipart);
  await store.refresh({ force: true });
}

/** Estimates from a front and a side photo. The server deletes both photos once it has read them. */
export async function analyzeBody(userId, { height, front, side }) {
  const form = new FormData();
  form.append('height', String(height));
  form.append('front', file('front', front));
  form.append('side', file('side', side));
  return (await data(apiClient.post(`/users/${userId}/body-measurements/analyze`, form, multipart)))?.estimates || {};
}

/** Drafts the older app version kept under the cache scope: moved into the queue once. */
export async function moveOldDrafts(scope, userId) {
  if (!scope || !userId) return;
  const key = `${OLD_KEY}:${scope}`;
  try {
    const old = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
    if (!Array.isArray(old) || !old.length) return;
    // The queue must be this user's and open, or what is added to it is never written down.
    await store.start(userId);
    if (store.getState().userId !== userId) return;
    for (const [i, d] of old.entries()) {
      const localId = d._localId || `local-old-${i}`;
      await store.push({ dedupeKey: localId, localId, body: measureBody(d) });
    }
    await AsyncStorage.removeItem(key);
  } catch {}
}

export const useProfile = userId => store.useStore(userId);
