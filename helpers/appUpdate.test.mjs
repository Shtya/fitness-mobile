import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, decideUpdate } from './appUpdate.js';

const urls = { androidUrl: 'https://play.google.com/x', iosUrl: 'https://apps.apple.com/x' };
const ask = (current, data, extra = {}) => decideUpdate({ current, platform: 'android', data: { ...urls, ...data }, ...extra });

test('versions compare by number, not by text', () => {
  assert.equal(compareVersions('1.1.10', '1.1.9'), 1);
  assert.equal(compareVersions('1.2', '1.2.0'), 0);
  assert.equal(compareVersions('1.1.1', '1.2.0'), -1);
});

test('nothing set on the server: no popup', () => {
  assert.equal(ask('1.1.1', { latest: null, minimum: null }), null);
});

test('same or newer than latest: no popup', () => {
  assert.equal(ask('1.1.1', { latest: '1.1.1' }), null);
  assert.equal(ask('1.2.0', { latest: '1.1.1' }), null);
});

test('older than latest: an update that can be skipped', () => {
  assert.deepEqual(ask('1.1.1', { latest: '1.2.0' }), { latest: '1.2.0', required: false, url: urls.androidUrl, notes: '' });
});

test('"Later" hides it until the next version', () => {
  assert.equal(ask('1.1.1', { latest: '1.2.0' }, { skipped: '1.2.0' }), null);
  assert.equal(ask('1.1.1', { latest: '1.3.0' }, { skipped: '1.2.0' })?.latest, '1.3.0');
});

test('older than minimum: required, and "Later" does not count', () => {
  const r = ask('1.1.0', { latest: '1.2.0', minimum: '1.1.1' }, { skipped: '1.2.0' });
  assert.equal(r.required, true);
  assert.equal(r.latest, '1.2.0');
  assert.equal(ask('1.1.0', { minimum: '1.1.1' }).latest, '1.1.1');
});

test('at the minimum but below latest: offered, not required', () => {
  assert.equal(ask('1.1.1', { latest: '1.2.0', minimum: '1.1.1' }).required, false);
});

test('each phone gets its own store, and no store link means no popup', () => {
  assert.equal(decideUpdate({ current: '1.1.1', platform: 'ios', data: { ...urls, latest: '1.2.0' } }).url, urls.iosUrl);
  assert.equal(decideUpdate({ current: '1.1.1', platform: 'ios', data: { androidUrl: urls.androidUrl, latest: '1.2.0' } }), null);
});

test('rubbish from the server is ignored', () => {
  assert.equal(ask('1.1.1', { latest: 'v2', minimum: {} }), null);
  assert.equal(ask(undefined, { latest: '1.2.0' }), null);
});
