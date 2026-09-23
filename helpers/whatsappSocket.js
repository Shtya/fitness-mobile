import { io } from 'socket.io-client';
import SecureStore from './secureStore';
import ENV from './env';

let socket = null;
let connectPromise = null;
let refCount = 0;

function getSocketBaseUrl() {
  const root = ENV.API_ROOT || String(ENV.BASE_URL || '').replace(/\/api\/v1\/?$/, '');
  return `${root}/whatsapp`;
}

async function createWhatsAppSocket() {
  try {
    const { accessToken } = await SecureStore.getTokens();
    if (!accessToken) return null;

    if (socket) {
      socket.auth = { token: accessToken };
      if (!socket.connected) socket.connect();
      return socket;
    }

    socket = io(getSocketBaseUrl(), {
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
      console.warn('WhatsApp socket connect_error:', err?.message || err, '→', getSocketBaseUrl());
    });

    return socket;
  } catch (error) {
    console.error('acquireWhatsAppSocket error:', error);
    return null;
  } finally {
    connectPromise = null;
  }
}

/**
 * Shared WhatsApp socket singleton — mirrors chatSocket.js. One logical
 * connection per session; consumers must off() their own handlers before
 * calling releaseWhatsAppSocket (never removeAllListeners here).
 */
export async function acquireWhatsAppSocket() {
  if (socket?.connected) {
    refCount += 1;
    return socket;
  }

  if (!connectPromise) {
    connectPromise = createWhatsAppSocket();
  }

  const s = await connectPromise;
  if (!s) return null;

  refCount += 1;
  return s;
}

export function releaseWhatsAppSocket() {
  refCount = Math.max(0, refCount - 1);
  if (refCount > 0) return;

  try {
    socket?.disconnect();
  } catch {}
  socket = null;
}

export function forceDisconnectWhatsAppSocket() {
  refCount = 0;
  try {
    socket?.removeAllListeners();
    socket?.disconnect();
  } catch {}
  socket = null;
  connectPromise = null;
}

export function getWhatsAppSocket() {
  return socket;
}

export function emitWhatsAppEvent(event, ...args) {
  if (!socket?.connected) return false;
  socket.emit(event, ...args);
  return true;
}

export function watchWhatsAppAccount(accountId) {
  if (!accountId) return false;
  return emitWhatsAppEvent('whatsapp:account:watch', accountId);
}

export function watchWhatsAppConversation(conversationId) {
  if (!conversationId) return false;
  return emitWhatsAppEvent('whatsapp:conversation:watch', conversationId);
}

export function unwatchWhatsAppConversation(conversationId) {
  if (!conversationId) return false;
  return emitWhatsAppEvent('whatsapp:conversation:unwatch', conversationId);
}

export async function refreshWhatsAppSocketAuth() {
  try {
    const { accessToken } = await SecureStore.getTokens();
    if (!accessToken || !socket) return;
    socket.auth = { token: accessToken };
    if (!socket.connected) socket.connect();
  } catch {}
}
