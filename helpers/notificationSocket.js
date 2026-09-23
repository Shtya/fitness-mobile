import { io } from 'socket.io-client';
import SecureStore from './secureStore';
import ENV from './env';

let notificationSocket = null;
let connectPromise = null;
let refCount = 0;

function getSocketBaseUrl() {
  if (ENV.API_ROOT) return ENV.API_ROOT;
  return String(ENV.BASE_URL || '').replace(/\/api\/v1\/?$/, '');
}

async function createNotificationSocket() {
  try {
    const { accessToken } = await SecureStore.getTokens();
    if (!accessToken) return null;

    if (notificationSocket) {
      notificationSocket.auth = { token: accessToken };
      if (!notificationSocket.connected) notificationSocket.connect();
      return notificationSocket;
    }

    notificationSocket = io(`${getSocketBaseUrl()}/notifications`, {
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
    notificationSocket.on('connect_error', err => {
      const now = Date.now();
      if (now - lastErrorLog < 8000) return;
      lastErrorLog = now;
      console.warn('Notification socket connect_error:', err?.message || err, '→', getSocketBaseUrl());
    });

    return notificationSocket;
  } catch (error) {
    console.error('connectNotificationSocket error', error);
    return null;
  } finally {
    connectPromise = null;
  }
}

/**
 * Socket.IO client for backend NotificationGateway (`/notifications`).
 * Auth token is required by the gateway (same as chat).
 */
export async function connectNotificationSocket() {
  if (notificationSocket?.connected) {
    refCount += 1;
    return notificationSocket;
  }

  if (!connectPromise) {
    connectPromise = createNotificationSocket();
  }

  const s = await connectPromise;
  if (!s) return null;

  refCount += 1;
  return s;
}

export function disconnectNotificationSocket() {
  refCount = Math.max(0, refCount - 1);
  if (refCount > 0) return;

  try {
    notificationSocket?.disconnect();
  } catch (error) {
    console.log('disconnectNotificationSocket error', error);
  }
  notificationSocket = null;
}

export function forceDisconnectNotificationSocket() {
  refCount = 0;
  try {
    notificationSocket?.removeAllListeners();
    notificationSocket?.disconnect();
  } catch {}
  notificationSocket = null;
  connectPromise = null;
}

export function getNotificationSocket() {
  return notificationSocket;
}
