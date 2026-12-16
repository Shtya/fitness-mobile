import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyRequestError, describeRequestError, signInProblem } from './requestError.js';

const failed = status => ({ response: { status } });

test('no answer while online means the server could not be reached', () => {
  assert.equal(classifyRequestError({ message: 'Network Error', request: {} }, { isOnline: true }), 'unreachable');
  assert.equal(classifyRequestError({ code: 'ECONNABORTED' }, { isOnline: true }), 'unreachable');
});

test('no answer while offline means no internet', () => {
  assert.equal(classifyRequestError({ message: 'Network Error' }, { isOnline: false }), 'offline');
  assert.equal(classifyRequestError({ _offline: true }), 'offline');
});

test('an unknown connection state is not reported as offline', () => {
  assert.equal(classifyRequestError({ message: 'Network Error' }, { isOnline: null }), 'unreachable');
});

test('status codes', () => {
  assert.equal(classifyRequestError(failed(429)), 'rateLimited');
  assert.equal(classifyRequestError(failed(500)), 'server');
  assert.equal(classifyRequestError(failed(503)), 'server');
  assert.equal(classifyRequestError(failed(400)), 'client');
  assert.equal(classifyRequestError(failed(404)), 'client');
});

test('the detail names the full address that was asked', () => {
  const d = describeRequestError({
    config: { baseURL: 'http://10.0.2.2:8083/api/v1/', url: '/auth/discover-tenant', method: 'post' },
    code: 'ERR_NETWORK',
  });
  assert.equal(d.url, 'http://10.0.2.2:8083/api/v1/auth/discover-tenant');
  assert.equal(d.method, 'POST');
  assert.equal(d.status, 'no response');
  assert.equal(d.code, 'ERR_NETWORK');
});

test('the detail keeps a short body', () => {
  const d = describeRequestError({ config: { url: '/x' }, response: { status: 500, data: { message: 'x'.repeat(500) } } });
  assert.equal(d.status, 500);
  assert.equal(d.body.length, 300);
});

const refused = (message, status = 401) => ({ response: { status, data: { message } } });

test('each sign-in refusal from the server gets its own message', () => {
  const cases = {
    'Incorrect email or password': 'invalidCredentials',
    'Your account is pending approval.': 'accountPending',
    'Your account is suspended.': 'accountSuspended',
    'Your subscription has expired.': 'subscriptionExpired',
    'Your subscription has not started yet.': 'subscriptionNotStarted',
    'Organization session expired. Please select your organization again.': 'organizationSession',
    'Invalid organization session': 'organizationSession',
    'password must be longer than or equal to 6 characters': 'passwordTooShort',
  };
  for (const [message, key] of Object.entries(cases)) assert.deepEqual(signInProblem(refused(message)), { key: `auth.errors.${key}` });
  assert.deepEqual(signInProblem(refused('User does not belong to this organization', 403)), { key: 'auth.errors.wrongOrganization' });
});

test('an unknown refusal shows what the server said, never "wrong password"', () => {
  assert.deepEqual(signInProblem(refused('Device limit reached')), { text: 'Device limit reached' });
  assert.deepEqual(signInProblem(refused(['email must be an email'], 400)), { text: 'email must be an email' });
  assert.deepEqual(signInProblem(failed(401)), { key: 'auth.errors.loginFailed' });
});

test('a sign-in that never got an answer, or a server error, is not blamed on the account', () => {
  assert.deepEqual(signInProblem({ message: 'Network Error' }, { isOnline: false }), { key: 'auth.discovery.networkError' });
  assert.deepEqual(signInProblem(failed(429)), { key: 'auth.errors.tooManyAttempts' });
  assert.deepEqual(signInProblem(refused('Internal server error', 500)), { key: 'auth.errors.serverError' });
});
