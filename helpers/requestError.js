/**
 * Turns a failed request into the reason a person should read. Kept free of React Native imports
 * so it can be tested with plain Node; the caller passes in whether the device is online.
 *
 * - 'offline'      the device has no connection
 * - 'unreachable'  online, but the server did not answer (refused, DNS, timeout, TLS)
 * - 'rateLimited'  429
 * - 'server'       5xx
 * - 'client'       any other 4xx; the screen decides what that means for its own request
 */
export function classifyRequestError(err, { isOnline = true } = {}) {
  if (err?._offline) return 'offline';
  const status = err?.response?.status;
  if (!status) return isOnline === false ? 'offline' : 'unreachable';
  if (status === 429) return 'rateLimited';
  if (status >= 500) return 'server';
  return 'client';
}

/** Message key for the reasons every sign-in step words the same way. */
export const REQUEST_ERROR_KEYS = {
  offline: 'auth.discovery.networkError',
  unreachable: 'auth.errors.serviceUnavailable',
  rateLimited: 'auth.errors.tooManyAttempts',
  server: 'auth.errors.serverError',
};

/** What the server says when it refuses a sign-in (backend: auth.service login) → our wording. */
const SIGN_IN_REFUSALS = [
  [/subscription has expired/i, 'auth.errors.subscriptionExpired'],
  [/subscription has not started/i, 'auth.errors.subscriptionNotStarted'],
  [/pending/i, 'auth.errors.accountPending'],
  [/suspended/i, 'auth.errors.accountSuspended'],
  [/organization session/i, 'auth.errors.organizationSession'],
  [/belong to this organization/i, 'auth.errors.wrongOrganization'],
  [/password must be longer/i, 'auth.errors.passwordTooShort'],
  [/incorrect email or password/i, 'auth.errors.invalidCredentials'],
];

/**
 * Why a sign-in failed, as `{ key }` to translate or `{ text }` to show as it is.
 * A refusal we have no wording for shows the server's own sentence: "wrong password" is only
 * said when the server said it.
 */
export function signInProblem(err, { isOnline = true } = {}) {
  const reason = classifyRequestError(err, { isOnline });
  if (REQUEST_ERROR_KEYS[reason]) return { key: REQUEST_ERROR_KEYS[reason] };
  const raw = err?.response?.data?.message;
  const message = String((Array.isArray(raw) ? raw[0] : raw) || '').trim();
  const known = SIGN_IN_REFUSALS.find(([pattern]) => pattern.test(message));
  if (known) return { key: known[1] };
  return message ? { text: message } : { key: 'auth.errors.loginFailed' };
}

/** Development-only detail: which server was asked, and what came back. */
export function describeRequestError(err) {
  const config = err?.config || {};
  const base = String(config.baseURL || '').replace(/\/$/, '');
  const path = String(config.url || '');
  const url = /^https?:/i.test(path) ? path : `${base}${path}`;
  const status = err?.response?.status ?? 'no response';
  const code = err?.code || err?.message || '';
  let body = err?.response?.data;
  if (body && typeof body !== 'string') {
    try {
      body = JSON.stringify(body);
    } catch {
      body = String(body);
    }
  }
  return { method: String(config.method || 'get').toUpperCase(), url, status, code, body: body ? String(body).slice(0, 300) : '' };
}
