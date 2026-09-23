import { io } from 'socket.io-client';
import SecureStore from './secureStore';
import ENV from './env';

let socket = null;
let connectPromise = null;
let refCount = 0;

function getSocketBaseUrl() {
  if (ENV.API_ROOT) return ENV.API_ROOT;
  return String(ENV.BASE_URL || '').replace(/\/api\/v1\/?$/, '');
}

async function createChatSocket() {
  try {
    const { accessToken } = await SecureStore.getTokens();
    if (!accessToken) return null;

    if (socket) {
      socket.auth = { token: accessToken };
      if (!socket.connected) socket.connect();
      return socket;
    }

    socket = io(getSocketBaseUrl(), {
      // Prefer websocket, fall back to polling when WS is blocked (common on some Android networks).
      transports: ['websocket', 'polling'],
      upgrade: true,
      autoConnect: true,
      withCredentials: true,
      auth: { token: accessToken },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 15000,
    });

    let lastErrorLog = 0;
    socket.on('connect_error', err => {
      const now = Date.now();
      if (now - lastErrorLog < 8000) return;
      lastErrorLog = now;
      console.warn('Chat socket connect_error:', err?.message || err, '→', getSocketBaseUrl());
    });

    return socket;
  } catch (error) {
    console.error('acquireChatSocket error:', error);
    return null;
  } finally {
    connectPromise = null;
  }
}

/**
 * Shared chat socket singleton.
 * Backend ChatGateway tracks one logical user room; multiple client sockets
 * for the same user must share one connection so conversation_updated / unread
 * stay in sync (matches web: one socket per session).
 */
export async function acquireChatSocket() {
  if (socket?.connected) {
    refCount += 1;
    return socket;
  }

  if (!connectPromise) {
    connectPromise = createChatSocket();
  }

  const s = await connectPromise;
  if (!s) return null;

  refCount += 1;
  return s;
}

export function releaseChatSocket() {
  refCount = Math.max(0, refCount - 1);
  if (refCount > 0) return;

  // Consumers must off() their own handlers before release.
  // Never removeAllListeners here — that wipes other subscribers during remount races.
  try {
    socket?.disconnect();
  } catch {}
  socket = null;
}

export function forceDisconnectChatSocket() {
  refCount = 0;
  try {
    socket?.removeAllListeners();
    socket?.disconnect();
  } catch {}
  socket = null;
  connectPromise = null;
}

export function getChatSocket() {
  return socket;
}

export function emitChatEvent(event, ...args) {
  if (!socket?.connected) return false;
  socket.emit(event, ...args);
  return true;
}

export async function refreshChatSocketAuth() {
  try {
    const { accessToken } = await SecureStore.getTokens();
    if (!accessToken || !socket) return;
    socket.auth = { token: accessToken };
    if (!socket.connected) socket.connect();
  } catch {}
}
