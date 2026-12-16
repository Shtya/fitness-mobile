// helpers/inboxStore.js — the inbox: list, unread number and what was read, also without network.
import apiClient from './apiClient';
import { createSyncStore } from './syncStore';

const quiet = { silentErrors: true };
export const PAGE = 20;

const itemsOf = body => body?.items ?? body?.data?.items ?? (Array.isArray(body) ? body : []);
const toItem = n => ({ id: n.id, type: n.type, title: n.title || '', message: n.message || '', data: n.data || null, isRead: !!n.isRead, created_at: n.created_at });
const timeOf = n => new Date(n.created_at).getTime();

/** Marks in the list and lowers the number by what it really marked. */
function read(state, { id, before }) {
  if (id != null) {
    const row = state.list.find(n => n.id === id);
    if (row?.isRead) return {};
    return { list: state.list.map(n => (n.id === id ? { ...n, isRead: true } : n)), unread: Math.max(0, state.unread - 1) };
  }
  const limit = before ? new Date(before).getTime() : Infinity;
  const list = state.list.map(n => (n.isRead || timeOf(n) > limit ? n : { ...n, isRead: true }));
  return { list, unread: list.filter(n => !n.isRead).length };
}

const store = createSyncStore({
  key: '@so7bafit_inbox_v1',
  data: { list: [], unread: 0, hasMore: false },
  saved: copy => ({ ...copy, list: copy.list.slice(0, 60) }),
  async fetch() {
    const [page, count] = await Promise.all([
      apiClient.get('/notifications', { params: { page: 1, limit: PAGE }, ...quiet }),
      apiClient.get('/notifications/unread-count', quiet),
    ]);
    const items = itemsOf(page.data).map(toItem);
    const more = page.data?.hasMore ?? items.length >= PAGE;
    return state => {
      const last = items.length ? timeOf(items[items.length - 1]) : 0;
      const ids = new Set(items.map(n => n.id));
      const older = more ? state.list.filter(n => !ids.has(n.id) && timeOf(n) <= last) : [];
      let next = { list: [...items, ...older], unread: Number(count.data?.count ?? count.data?.data?.count ?? 0), hasMore: older.length ? state.hasMore : more };
      for (const entry of store.queue.getState().items) next = { ...next, ...read(next, entry) };
      return next;
    };
  },
  send: entry => (entry.id != null ? apiClient.patch(`/notifications/${entry.id}/read`, undefined, quiet) : apiClient.patch('/notifications/read-all', { before: entry.before }, quiet)),
});

export const inboxStore = store;

export function markRead(id) {
  const { list } = store.getState();
  if (list.find(n => n.id === id)?.isRead || store.queue.getState().items.some(x => x.id === id)) return;
  store.set(read(store.getState(), { id }));
  store.push({ type: 'read', id, dedupeKey: `read:${id}` });
}

export function markAllRead() {
  // What arrives after this moment stays unread, also when it is sent later.
  const before = new Date().toISOString();
  store.set(read(store.getState(), { before }));
  for (const x of store.queue.getState().items) store.queue.drop(x.dedupeKey);
  store.push({ type: 'readAll', before, dedupeKey: 'readAll' });
}

/** Read on another device or on the web. */
export const readElsewhere = payload => store.set(read(store.getState(), payload || {}));

/** → false when it was already here. */
export function addArrived(raw) {
  if (raw?.id == null) return false;
  const { list, unread } = store.getState();
  if (list.some(n => n.id === raw.id)) return false;
  store.set({ list: [toItem(raw), ...list].slice(0, 400), unread: unread + (raw.isRead ? 0 : 1) });
  return true;
}

let loadingMore = null;
export function loadMore() {
  const { list, hasMore, userId } = store.getState();
  if (!hasMore || loadingMore || !list.length) return loadingMore || Promise.resolve();
  const page = Math.floor(list.length / PAGE) + 1;
  loadingMore = apiClient
    .get('/notifications', { params: { page, limit: PAGE }, ...quiet })
    .then(({ data }) => {
      const state = store.getState();
      if (state.userId !== userId) return;
      const items = itemsOf(data).map(toItem);
      const ids = new Set(state.list.map(n => n.id));
      store.set({ list: [...state.list, ...items.filter(n => !ids.has(n.id))], hasMore: data?.hasMore ?? items.length >= PAGE });
    })
    .catch(() => {})
    .finally(() => {
      loadingMore = null;
    });
  return loadingMore;
}

export const useInbox = userId => store.useStore(userId);
