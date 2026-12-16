import test from 'node:test';
import assert from 'node:assert/strict';
import { itemIsOn, phoneClock, ringTimes } from './occurrences.js';
import { localTimes, planAlarms, reminderRings } from './alarmPlan.js';
import { applyOps, mergeOp, newId } from './entityOps.js';
import { tapTarget, targetOf } from './notificationTarget.js';

const at = (day, time) => phoneClock.toMs(day, time);
const now = at('2026-12-16', '10:00');
const texts = { reminder: 'Reminder', calendar: 'Event', body: () => 'now' };
const daily = (id, time, x = {}) => ({ id, title: id, active: true, createdAt: '2026-12-01T10:00:00Z', schedule: { mode: 'daily', times: [time] }, ...x });

test('a daily reminder rings every day, not only the next one', () => {
  const plan = planAlarms({ reminders: [daily('a', '09:00')], texts, now });
  assert.equal(plan.length, 56);
  assert.equal(plan[0].at, at('2026-12-17', '09:00'));
  assert.equal(plan[1].at - plan[0].at, 86400000);
  assert.equal(plan[0].key, `reminder_a_${plan[0].at / 60000}`);
});

test('the nearest alarms fit the phone, and a frequent one leaves room for the others', () => {
  const often = { ...daily('often', '08:00'), schedule: { mode: 'interval', times: ['08:00'], startDate: '2026-12-01', interval: { every: 5, unit: 'minute' } } };
  const plan = planAlarms({ reminders: [often, daily('b', '09:00'), daily('c', '20:00')], texts, now });
  assert.ok(plan.length <= 56);
  assert.ok(plan.filter(x => x.id === 'b').length > 10 && plan.filter(x => x.id === 'c').length > 10);
});

test('off, done and snoozed reminders', () => {
  const o = { now, until: now + 9e9, limit: 3 };
  assert.deepEqual(reminderRings(daily('a', '09:00', { active: false }), o), []);
  assert.deepEqual(reminderRings(daily('a', '09:00', { isCompleted: true }), o), []);
  const snoozed = reminderRings(daily('a', '09:00', { snoozedUntil: new Date(now + 600000).toISOString() }), o);
  assert.deepEqual(snoozed.slice(0, 2), [now + 600000, at('2026-12-17', '09:00')]);
  // A snooze that has passed means nothing any more.
  assert.equal(reminderRings(daily('a', '09:00', { snoozedUntil: new Date(now - 1).toISOString() }), o)[0], at('2026-12-17', '09:00'));
});

test('calendar: days that are done do not ring, weekdays count from Sunday', () => {
  const item = { id: 'i', title: 'x', startDate: '2026-12-01', startTime: '18:30', recurrence: 'daily', recurrenceInterval: 1 };
  const plan = planAlarms({ items: [item], isDone: (id, day) => day === '2026-12-16', texts, now });
  assert.equal(plan[0].at, at('2026-12-17', '18:30'));
  assert.equal(itemIsOn({ startDate: '2026-12-01', recurrence: 'custom', recurrenceDays: [0] }, '2026-12-20'), true);
  assert.equal(planAlarms({ items: [{ ...item, startTime: null }], texts, now }).length, 0);
});

test('quiet hours are silent, but not for high priority', () => {
  const quiet = { enabled: true, start: '10:00 PM', end: '07:00 AM' };
  const [a, b] = planAlarms({ reminders: [daily('a', '23:00'), daily('b', '23:00', { priority: 'high' })], quiet, texts, now });
  assert.equal(a.silent, true);
  assert.equal(b.silent, false);
});

test('the server hears which minutes ring here', () => {
  const plan = planAlarms({ reminders: [daily('a', '09:00')], texts, now, budget: 2 });
  assert.deepEqual(localTimes(plan), { reminder: { a: plan.map(x => x.at / 60000) }, calendar: {} });
});

test('the 31st rings on the last day of a short month', () => {
  const list = ringTimes({ mode: 'monthly', times: ['21:00'], startDate: '2026-01-31' }, { from: at('2026-01-31', '08:00'), limit: 2 });
  assert.deepEqual(list, [at('2026-01-31', '21:00'), at('2026-02-28', '21:00')]);
});

test('changes that wait are on top of the saved list', () => {
  const list = [{ id: '1', title: 'a' }, { id: '2', title: 'b' }];
  const id = newId();
  const made = mergeOp(null, { op: 'save', id, isNew: true, data: { title: 'new', time: 1 } });
  const edited = mergeOp(made, { op: 'save', id, data: { title: 'newer' } });
  assert.deepEqual(edited, { op: 'save', id, isNew: true, data: { title: 'newer', time: 1 } });
  const shown = applyOps(list, [edited, { op: 'save', id: '1', data: { title: 'A' }, refused: true }, { op: 'delete', id: '2' }]);
  assert.deepEqual(shown, [{ id, title: 'newer', time: 1, sync: 'waiting' }, { id: '1', title: 'A', sync: 'failed' }]);
  // Deleted elsewhere while an edit was waiting: it does not come back.
  assert.deepEqual(applyOps([], [{ op: 'save', id: '1', data: {} }]), []);
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('a tap leads to the thing itself', () => {
  assert.deepEqual(targetOf({ kind: 'chat', type: 'chat_message', conversationId: 'c' }), { screen: 'Chat', conversationId: 'c' });
  assert.deepEqual(targetOf({ type: 'calendar_item', itemId: 'i', startDate: '2026-12-16' }), { screen: 'Workspace', workspaceTab: 'calendar', itemId: 'i', date: '2026-12-16' });
  assert.equal(targetOf({ type: 'reminder', reminderId: 'r' }).reminderId, 'r');
  // A WhatsApp conversation is not one of the app's own.
  assert.deepEqual(tapTarget({ kind: 'inbox', conversationId: 'w', notificationId: 5 }), { screen: 'notifications', notificationId: 5 });
  assert.equal(targetOf({ kind: 'inbox', event: 'weekly_report_feedback', reportId: 9 }).screen, 'WeeklyReport');
});
