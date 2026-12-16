// helpers/chatStore.js
//
// Conversations and messages, on the phone first (see syncStore.js). The store listens to the
// chat connection for as long as someone is signed in, so the unread number, the list and the
// saved messages are right whichever screen is open.
import { useMemo } from 'react';
import { AppState } from 'react-native';
import apiClient from './apiClient';
import { chatSocket } from './chatSocket';
import { addMessages, seenBy, toMessage, withNewest, withOlder } from './chatThread';
import { uploadFile } from './chatUpload';
import { newId } from './entityOps';
import NotificationService from './NotificationService';
import { createSyncStore } from './syncStore';

const quiet = { silentErrors: true };
const PAGE = 30;
const KEEP_THREADS = 15;
const KEEP_MESSAGES = 50;
const TYPING_MS = 3500;
/** After this many tries with network, the message says that it failed (it is still tried). */
const GIVE_UP = 4;

const timeOf = c => new Date(c.lastMessage?.created_at || c.lastMessageAt || 0).getTime();
const newestFirst = list => [...list].sort((a, b) => timeOf(b) - timeOf(a));
const person = u => (u ? { id: u.id, name: u.name ?? null, email: u.email ?? null, role: u.role ?? null } : null);
const toConversation = c => ({
  id: c.id,
  name: c.name ?? null,
  isGroup: !!c.isGroup,
  people: (c.chatParticipants ?? []).map(p => person(p.user)).filter(Boolean),
  lastMessage: c.lastMessage ? toMessage(c.lastMessage) : null,
  lastMessageAt: c.lastMessageAt ?? null,
});

/** The conversation on screen, while the app is too. */
let openId = null;
const isOpen = id => id === openId && AppState.currentState === 'active';

const store = createSyncStore({
  key: '@so7bafit_chat_v1',
  data: { conversations: [], unread: {}, threads: {}, drafts: {} },
  large: ['threads'],
  sendAfter: 0,
  saved: copy => {
    const keep = [...new Set([openId, ...copy.conversations.map(c => c.id)])].filter(id => copy.threads[id]).slice(0, KEEP_THREADS);
    const cut = ({ messages, hasMore }) => ({ messages: messages.slice(-KEEP_MESSAGES), hasMore: hasMore || messages.length > KEEP_MESSAGES });
    return { ...copy, threads: Object.fromEntries(keep.map(id => [id, cut(copy.threads[id])])) };
  },
  async fetch() {
    const [list, overview] = await Promise.all([apiClient.get('/chat/conversations', { params: { page: 1, limit: 50 }, ...quiet }), apiClient.get('/chat/unread', quiet)]);
    const conversations = newestFirst((list.data ?? []).map(toConversation));
    const unread = Object.fromEntries((overview.data?.conversations ?? []).filter(c => c.unreadCount > 0).map(c => [c.id, c.unreadCount]));
    setTimeout(() => fillThreads(), 400);
    if (openId) loadThread(openId);
    return state => ({ conversations, unread: withoutRead(unread), threads: state.threads });
  },
  send: entry => (entry.type === 'read' ? sendRead(entry) : sendMessage(entry)),
  onSent(entry, answer) {
    if (entry.type === 'message') arrived({ ...answer, clientId: entry.id }, { quietly: true });
  },
  start: listen,
});
export const chatStore = store;

// ── Sending ──────────────────────────────────────────────────────────────────
const failed = () => Object.assign(new Error('failed'), { response: { status: 500 } });

/** 403 means "maybe later" to the queue (an expired session); this one is final. */
const FORBIDDEN = Object.assign(new Error('forbidden'), { response: { status: 422 } });

async function ask(event, payload) {
  const answer = await chatSocket.ask(event, payload);
  if (answer?.ok) return answer;
  if (answer?.code === 'forbidden') throw FORBIDDEN;
  // Most often the token ended while the connection stayed open.
  chatSocket.renew();
  throw failed();
}

const sendRead = ({ conversationId, upTo }) => ask('mark_as_read', { conversationId, upTo });

const progress = new Map();
const progressListeners = new Set();
export const uploadProgress = {
  get: id => progress.get(id) ?? null,
  subscribe(fn) {
    progressListeners.add(fn);
    return () => progressListeners.delete(fn);
  },
};
function setProgress(id, value) {
  if (value == null) progress.delete(id);
  else progress.set(id, value);
  progressListeners.forEach(fn => fn());
}

/** A server from before the answers existed only echoes the message: that counts as one too. */
function echoOf(id) {
  let stop;
  const echo = new Promise(done => {
    stop = chatSocket.on('new_message', m => m?.tempId === id && done(m));
  });
  return { echo, stop };
}

async function sendMessage(entry) {
  const uploaded = [...(entry.uploaded ?? [])];
  try {
    for (let i = uploaded.length; i < (entry.files?.length ?? 0); i += 1) {
      uploaded.push(await uploadFile(entry.files[i], part => setProgress(entry.id, (i + part) / entry.files.length)));
      // Kept, so a message that is tried again does not upload its files again.
      store.queue.note(entry._id, { uploaded: [...uploaded] });
    }
  } finally {
    setProgress(entry.id, null);
  }
  const { echo, stop } = echoOf(entry.id);
  try {
    return await Promise.race([
      echo,
      ask('send_message', { conversationId: entry.conversationId, content: entry.content, messageType: entry.messageType, attachments: uploaded, tempId: entry.id }).then(a => a.message),
    ]);
  } finally {
    stop();
  }
}

export function sendChatMessage(conversationId, { text, files = [], voice = false }) {
  const content = text?.trim() || null;
  if (!content && !files.length) return;
  const kind = files[0]?.kind;
  const messageType = voice ? 'voice' : !files.length ? 'text' : kind === 'image' || kind === 'video' ? kind : 'file';
  const id = newId();
  chatSocket.emit('typing_stop', conversationId);
  store.push({ type: 'message', id, dedupeKey: `message:${id}`, lane: conversationId, conversationId, content, messageType, files });
}

export const retryMessage = () => store.retry();
export const discardMessage = id => store.queue.drop(`message:${id}`);

/** Messages on their way, as the conversation shows them. */
export function waitingMessages(conversationId, items, me, online, sent = []) {
  const there = new Set(sent.map(m => m.clientId).filter(Boolean));
  return items
    .filter(x => x.type === 'message' && x.conversationId === conversationId && !there.has(x.id))
    .map(x => ({
      id: x.id,
      clientId: x.id,
      sender: me,
      content: x.content,
      messageType: x.messageType,
      attachments: x.files ?? [],
      created_at: new Date(x.createdAt).toISOString(),
      sync: x.refused || (online && x.attempts >= GIVE_UP) ? 'failed' : 'waiting',
    }));
}

// ── What arrives ─────────────────────────────────────────────────────────────
function listen({ get, set, refresh }) {
  const typingTimers = new Map();
  const typing = (id, on) => {
    clearTimeout(typingTimers.get(id));
    if (on) typingTimers.set(id, setTimeout(() => typing(id, false), TYPING_MS));
    if (!!get().typing?.[id] !== on) set({ typing: { ...get().typing, [id]: on } });
  };
  const present = (userId, on) => {
    const here = get().present ?? {};
    if (userId && !!here[userId] !== !!on) set({ present: { ...here, [userId]: !!on } });
  };
  set({ live: chatSocket.isConnected() });

  const stops = [
    chatSocket.on('connect', () => {
      set({ live: true, present: {} });
      // Whatever was said while the connection was away, and what could not be sent.
      store.sendNow();
      refresh({ force: true });
    }),
    chatSocket.on('disconnect', () => set({ live: false, present: {} })),
    chatSocket.on('new_message', m => {
      typing(m?.conversation?.id, false);
      arrived(m);
    }),
    chatSocket.on('messages_read', ({ conversationId, userId, readAt } = {}) => {
      const { threads } = get();
      const thread = threads[conversationId];
      if (!thread || userId === get().userId) return;
      const next = seenBy(thread, userId, readAt || new Date().toISOString());
      if (next !== thread) set({ threads: { ...threads, [conversationId]: next } });
    }),
    chatSocket.on('conversation_updated', raw => {
      if (!raw?.id) return;
      const { conversations } = get();
      // A new one, or one with a blocked person: the server's list decides.
      if (!conversations.some(c => c.id === raw.id)) return refresh({ force: true });
      set({ conversations: newestFirst(conversations.map(c => (c.id === raw.id ? toConversation(raw) : c))) });
      if (!isOpen(raw.id)) setUnread(raw.id, raw.unreadCount || 0);
    }),
    chatSocket.on('user_typing', ({ conversationId, userId, typing: on } = {}) => userId !== get().userId && typing(conversationId, !!on)),
    chatSocket.on('user_online', ({ userId, online } = {}) => present(userId, online)),
    chatSocket.start(),
  ];
  const app = AppState.addEventListener('change', state => state === 'active' && openId && readNow(openId));
  stops.push(() => app.remove());
  return () => {
    stops.forEach(stop => stop());
    typingTimers.forEach(clearTimeout);
    openId = null;
  };
}

function setUnread(id, n) {
  const { unread } = store.getState();
  if ((unread[id] || 0) === n) return;
  const { [id]: _, ...rest } = unread;
  store.set({ unread: n ? { ...rest, [id]: n } : rest });
}

/** Conversations whose reading is still to be told to the server count as read. */
function withoutRead(unread) {
  const read = new Set(store.queue.getState().items.filter(x => x.type === 'read').map(x => x.conversationId));
  return Object.fromEntries(Object.entries(unread).filter(([id]) => !read.has(id) && !isOpen(id)));
}

/** A message from the connection, or my own that the server accepted. */
function arrived(raw, { quietly = false } = {}) {
  const id = raw?.conversation?.id;
  const { userId, threads, conversations, unread } = store.getState();
  if (!id || !userId || !raw.id) return;
  const message = toMessage(raw);
  const mine = message.sender?.id === userId;
  const thread = threads[id];
  const known = thread?.messages.some(m => m.id === message.id);
  const patch = {};
  if (thread && !known) patch.threads = { ...threads, [id]: { ...thread, messages: addMessages(thread.messages, [message]) } };
  const row = conversations.find(c => c.id === id);
  if (row && row.lastMessage?.id !== message.id && timeOf({ lastMessage: message }) >= timeOf(row)) {
    patch.conversations = newestFirst(conversations.map(c => (c.id === id ? { ...c, lastMessage: message, lastMessageAt: message.created_at } : c)));
    if (!mine && !isOpen(id)) patch.unread = { ...unread, [id]: (unread[id] || 0) + 1 };
  }
  store.set(patch);
  if (!row) store.refresh({ force: true });
  if (mine || quietly) return;
  if (isOpen(id)) readNow(id);
  else if (row) NotificationService.notice({ kind: 'chat', title: message.sender?.name || message.sender?.email, message, data: { type: 'chat_message', kind: 'chat', conversationId: id, messageId: message.id } });
}

// ── Reading ──────────────────────────────────────────────────────────────────
/** Everything on screen is read: here at once, at the server as soon as there is a way to it. */
function readNow(id) {
  const { threads, conversations, unread, userId } = store.getState();
  const last = conversations.find(c => c.id === id)?.lastMessage;
  const messages = threads[id]?.messages ?? (last ? [last] : []);
  const unseen = [...messages].reverse().find(m => m.sender?.id !== userId);
  NotificationService.dismissWhere(data => data.conversationId === id);
  if (!unseen || (!unread[id] && unseen.readBy)) return;
  setUnread(id, 0);
  store.push({ type: 'read', conversationId: id, upTo: unseen.created_at, dedupeKey: `read:${id}` });
}

/** The conversation on screen, or null. */
export function openConversation(id) {
  openId = id || null;
  NotificationService.setOpenConversation(openId);
  if (!openId) return;
  readNow(openId);
  loadThread(openId);
}

// ── Loading messages ─────────────────────────────────────────────────────────
const setThread = (id, change) => {
  const { threads } = store.getState();
  const next = change(threads[id]);
  if (next && next !== threads[id]) store.set({ threads: { ...threads, [id]: next } });
};
const status = (id, value) => store.set({ loadingThread: { ...store.getState().loadingThread, [id]: value } });
const pageOf = (id, page) => apiClient.get(`/chat/conversations/${id}/messages`, { params: { page, limit: PAGE }, ...quiet }).then(r => r.data ?? []);

export async function loadThread(id) {
  const { userId, loadingThread } = store.getState();
  if (!userId || !store.isOnline() || loadingThread?.[id] === 'loading') return;
  status(id, 'loading');
  try {
    const page = await pageOf(id, 1);
    if (store.getState().userId !== userId) return;
    setThread(id, thread => withNewest(thread, page, PAGE));
    status(id, null);
    if (isOpen(id)) readNow(id);
  } catch {
    if (store.getState().userId === userId) status(id, 'failed');
  }
}

const loadingOlder = new Set();
/** → whether there may be more */
export async function loadOlder(id) {
  const { threads, userId } = store.getState();
  const thread = threads[id];
  if (!thread?.hasMore || loadingOlder.has(id) || !store.isOnline()) return;
  loadingOlder.add(id);
  try {
    const page = await pageOf(id, Math.floor(thread.messages.length / PAGE) + 1);
    if (store.getState().userId === userId) setThread(id, now => withOlder(now, page, PAGE));
  } catch {
  } finally {
    loadingOlder.delete(id);
  }
}

/** Saves the newest messages of the latest conversations, so each opens at once, also offline. */
async function fillThreads() {
  const { conversations, threads, userId } = store.getState();
  const behind = conversations.slice(0, KEEP_THREADS).filter(c => c.lastMessage && !threads[c.id]?.messages.some(m => m.id === c.lastMessage.id));
  if (!behind.length) return;
  try {
    const { data } = await apiClient.get('/chat/recent', { params: { ids: behind.map(c => c.id).join(','), limit: PAGE }, ...quiet });
    const now = store.getState();
    if (now.userId !== userId) return;
    const next = { ...now.threads };
    for (const [id, page] of Object.entries(data ?? {})) next[id] = withNewest(next[id], page, PAGE);
    store.set({ threads: next });
  } catch {
    // An older server does not have it: conversations are saved when they are opened.
  }
}

// ── The rest ─────────────────────────────────────────────────────────────────
let typingAt = 0;
let typingStop = null;
export function iAmTyping(conversationId) {
  if (Date.now() - typingAt > 2000) {
    typingAt = Date.now();
    chatSocket.emit('typing_start', conversationId);
  }
  clearTimeout(typingStop);
  typingStop = setTimeout(() => {
    typingAt = 0;
    chatSocket.emit('typing_stop', conversationId);
  }, 2000);
}

export function setDraft(conversationId, text) {
  const { [conversationId]: _, ...rest } = store.getState().drafts;
  store.set({ drafts: text.trim() ? { ...rest, [conversationId]: text } : rest });
}

/** → the conversation's id */
export async function openDirect(userId) {
  const { data } = await apiClient.post(`/chat/conversations/direct/${userId}`, {}, quiet);
  const { conversations } = store.getState();
  if (!conversations.some(c => c.id === data.id)) store.set({ conversations: newestFirst([toConversation(data), ...conversations]) });
  return data.id;
}
export const searchPeople = q => apiClient.get('/chat/users/search', { params: { q }, ...quiet }).then(r => (Array.isArray(r.data) ? r.data : []));

export async function blockPerson(userId, conversationId) {
  await apiClient.post(`/chat/block/${userId}`, {}, quiet);
  const { conversations, threads } = store.getState();
  const { [conversationId]: _, ...rest } = threads;
  store.set({ conversations: conversations.filter(c => c.id !== conversationId), threads: rest });
  setUnread(conversationId, 0);
}
export const reportContent = body => apiClient.post('/chat/report', body, quiet);

export const unreadTotal = state => Object.values(state.unread).reduce((sum, n) => sum + n, 0);

export function useChat(userId) {
  const state = store.useStore(userId);
  return useMemo(() => ({ ...state, unreadTotal: unreadTotal(state) }), [state]);
}
