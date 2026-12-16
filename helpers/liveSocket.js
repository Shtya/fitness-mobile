// helpers/liveSocket.js
//
// One live connection to the server for as long as someone is signed in. It comes back by itself:
// after the network, after the app was asleep, and after the server closed it because the
// session's token ended (socket.io does not retry that one).
import { AppState } from 'react-native';
import { io } from 'socket.io-client';
import SecureStore from './secureStore';
import ENV from './env';
import Logger from './logger';

const baseUrl = () => ENV.API_ROOT || String(ENV.BASE_URL || '').replace(/\/api\/v1\/?$/, '');

/** Any signed request: when the token has ended, apiClient renews it on the way. */
async function renewToken() {
  await require('./apiClient').default.get('/auth/me', { silentErrors: true });
}

export function createLiveSocket(name, path = '') {
  let socket = null;
  let timer = null;
  let tries = 0;
  const handlers = new Map();

  async function reconnect() {
    const mine = socket;
    try {
      await renewToken();
    } catch {}
    if (mine && mine === socket) mine.disconnect().connect();
  }

  /** Ends the old connection and opens one with a fresh token, less and less often. */
  function renew() {
    if (!socket || timer) return;
    timer = setTimeout(() => {
      timer = null;
      reconnect();
    }, Math.min(60000, 1000 * 2 ** tries++));
  }

  let lastLog = 0;
  function make() {
    const s = io(`${baseUrl()}${path}`, {
      // Websocket first; polling where a network blocks it (common on some Android networks).
      transports: ['websocket', 'polling'],
      upgrade: true,
      withCredentials: true,
      // Asked again for every connection, so it never reconnects with an old token.
      auth: answer => SecureStore.getTokens().then(({ accessToken }) => answer({ token: accessToken }), () => answer({})),
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 15000,
    });
    s.on('disconnect', reason => reason === 'io server disconnect' && renew());
    s.on('connect_error', err => {
      if (Date.now() - lastLog < 8000) return;
      lastLog = Date.now();
      Logger.warn(`${name} socket`, err?.message, '→', baseUrl());
    });
    // The server closes a refused connection right after accepting it, so being connected is
    // only a good sign once it has lasted.
    s.on('connect', () => setTimeout(() => s.connected && (tries = 0), 5000));
    for (const [event, fns] of handlers) for (const fn of fns) s.on(event, fn);
    return s;
  }

  return {
    start() {
      if (!socket) socket = make();
      // Phones stop the timers of a sleeping app: it would wait for the next try.
      const app = AppState.addEventListener('change', state => {
        if (state === 'active' && socket && !socket.connected) socket.connect();
      });
      return () => {
        app.remove();
        this.stop();
      };
    },
    stop() {
      clearTimeout(timer);
      timer = null;
      tries = 0;
      socket?.removeAllListeners();
      socket?.disconnect();
      socket = null;
    },
    /** Kept over reconnects and for connections made later. Returns how to stop listening. */
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(fn);
      socket?.on(event, fn);
      return () => {
        handlers.get(event).delete(fn);
        socket?.off(event, fn);
      };
    },
    isConnected: () => !!socket?.connected,
    renew,
    emit(event, ...args) {
      if (!socket?.connected) return false;
      socket.emit(event, ...args);
      return true;
    },
    /** Waits for the server's answer; rejects without `response` when none came. */
    ask(event, payload, wait = 15000) {
      if (!socket?.connected) return Promise.reject(new Error('Not connected'));
      return socket.timeout(wait).emitWithAck(event, payload);
    },
  };
}
