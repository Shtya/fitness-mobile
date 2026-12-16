/**
 * Which alarms the phone sets by itself, so reminders and events ring without network.
 *
 * A phone keeps a limited number of them (64 on iOS), so this takes the nearest ones; the rest is
 * set the next time the app is used, and until then the server pushes what is not here.
 */
import { addDays, inQuietHours, itemIsOn, phoneClock, ringTimes, timeKey } from './occurrences.js';

const AHEAD_DAYS = 62;
const MINUTE = 60000;

/** The next rings of one reminder. A snooze is a time the schedule does not have: it comes first, and nothing before it. */
export function reminderRings(reminder, { now, until, limit, clock = phoneClock, prayerTime }) {
  if (!reminder?.active || reminder.isCompleted) return [];
  const anchor = reminder.createdAt ? clock.parts(new Date(reminder.createdAt).getTime()).dateKey : undefined;
  const options = { until, clock, anchor, prayerTime };
  const next = reminder.snoozedUntil ? new Date(reminder.snoozedUntil).getTime() : NaN;
  if (!(next > now)) return ringTimes(reminder.schedule, { ...options, from: now, limit });
  return [next, ...ringTimes(reminder.schedule, { ...options, from: next + 1000, limit: limit - 1 })].filter(at => at <= until);
}

/** The next times of one calendar item that are not ticked as done. */
export function itemRings(item, { now, until, limit, clock = phoneClock, isDone = () => false }) {
  const time = timeKey(item?.startTime);
  if (!time) return [];
  const out = [];
  const today = clock.parts(now).dateKey;
  for (let i = 0; i <= AHEAD_DAYS && out.length < limit; i++) {
    const key = addDays(today, i);
    if (!itemIsOn(item, key) || isDone(item.id, key)) continue;
    const at = clock.toMs(key, time);
    if (at > until) break;
    if (at >= now) out.push(at);
  }
  return out;
}

/**
 * → [{ key, kind, id, at, title, body, silent }], the nearest first.
 * `key` is also the tag of the server's push for the same time, so the two can never both be shown.
 */
export function planAlarms({ reminders = [], items = [], isDone, quiet, calendarSound = true, prayerTime, texts, now, budget = 56, clock = phoneClock }) {
  const until = now + AHEAD_DAYS * 86400000;
  const ringing = [
    ...reminders.map(r => ({ kind: 'reminder', source: r, rings: limit => reminderRings(r, { now, until, limit, clock, prayerTime }) })),
    ...items.map(i => ({ kind: 'calendar', source: i, rings: limit => itemRings(i, { now, until, limit, clock, isDone }) })),
  ].filter(x => x.rings(1).length);
  if (!ringing.length) return [];
  // One that rings every few minutes must not push the others out.
  const each = Math.max(2, Math.ceil(budget / ringing.length));
  const all = [];
  for (const { kind, source, rings } of ringing) {
    for (const at of rings(each)) {
      const minute = Math.floor(at / MINUTE);
      const isQuiet = !!quiet?.enabled && source.priority !== 'high' && inQuietHours(quiet, clock.parts(at).timeKey);
      all.push({
        key: `${kind}_${source.id}_${minute}`,
        kind,
        id: source.id,
        at: minute * MINUTE,
        title: source.title || texts[kind],
        body: (kind === 'reminder' ? source.notes : source.note) || texts.body(kind, source, at),
        silent: isQuiet || (kind === 'calendar' && !calendarSound),
        still: isQuiet,
      });
    }
  }
  return all.sort((a, b) => a.at - b.at).slice(0, budget);
}

/** What the server needs to know: the minutes at which this phone rings, by item. */
export function localTimes(alarms) {
  const out = { reminder: {}, calendar: {} };
  for (const a of alarms) (out[a.kind][a.id] ||= []).push(Math.floor(a.at / MINUTE));
  return out;
}
