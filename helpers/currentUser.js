import apiClient from './apiClient';

const REUSE_MS = 10 * 1000;
let request = null;
let loadedAt = 0;

/**
 * The signed-in user from the server. Screens that ask while the app is opening share one answer
 * instead of each sending the same request; pass `fresh` after something changed.
 */
export function fetchCurrentUser({ fresh = false, ...config } = {}) {
  if (!fresh && request && (!loadedAt || Date.now() - loadedAt < REUSE_MS)) return request;
  loadedAt = 0;
  const mine = apiClient
    .get('/auth/me', config)
    .then(res => {
      if (request === mine) loadedAt = Date.now();
      return res.data;
    })
    .catch(error => {
      if (request === mine) request = null;
      throw error;
    });
  request = mine;
  return mine;
}

export function forgetCurrentUser() {
  request = null;
  loadedAt = 0;
}
