/**
 * When a reminder or a calendar item rings, on the phone's own clock.
 *
 * The server runs the same rules (backend/common/occurrences.ts) in the user's zone, so an alarm set
 * here and a push from there are for the same minute. Change both together.
 */
const DAY = 86400000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const KEY = /^\d{4}-\d{2}-\d{2}/;
const two = n => String(n).padStart(2, '0');

export const dayOf = value => {
  const text = value instanceof Date ? value.toISOString() : String(value ?? '');
  return KEY.test(text) ? text.slice(0, 10) : null;
};

const dayNumber = key => {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
};
export const addDays = (key, days) => new Date((dayNumber(key) + days) * DAY).toISOString().slice(0, 10);
export const weekdayOf = key => new Date(dayNumber(key) * DAY).getUTCDay();
export const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);

/** "9:5", "09:05:00" and "9:05 PM" → "09:05"; null when it is not a time. */
export function timeKey(raw) {
  const m = String(raw ?? '')
    .trim()
    .match(/^(\d{1,2}):(\d{1,2})(?::\d{2})?\s*([AaPp][Mm])?/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (m[3]) h = (h % 12) + (/p/i.test(m[3]) ? 12 : 0);
  if (h > 23 || min > 59) return null;
  return `${two(h)}:${two(min)}`;
}

export const phoneClock = {
  toMs(key, time) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, Number(time.slice(0, 2)), Number(time.slice(3, 5))).getTime();
  },
  parts(ms) {
    const d = new Date(ms);
    return { dateKey: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, timeKey: `${two(d.getHours())}:${two(d.getMinutes())}` };
  },
};

const cleanTimes = (times, fallback) => {
  const list = [...new Set((times ?? []).map(timeKey).filter(Boolean))].sort();
  return list.length ? list : [fallback];
};

/** The next rings of a reminder's schedule, as epoch ms. */
export function ringTimes(s, { from, until = Infinity, limit = 1, clock = phoneClock, anchor, prayerTime } = {}) {
  const out = [];
  if (!s || limit < 1) return out;
  const mode = s.mode || 'daily';
  const today = clock.parts(from).dateKey;
  const start = dayOf(s.startDate);
  const base = start ?? dayOf(anchor) ?? today;
  const end = dayOf(s.endDate);
  const skipped = new Set((s.exdates ?? []).map(dayOf));
  const add = ms => {
    if (ms >= from && ms <= until) out.push(ms);
    return out.length >= limit || ms > until;
  };

  if (mode === 'once') {
    if (!start) return out;
    for (const t of cleanTimes(s.times, '09:00')) if (add(clock.toMs(start, t))) break;
    return out;
  }

  const everyDays = mode === 'interval' && s.interval?.unit === 'day' ? Math.max(1, Math.floor(Number(s.interval.every) || 1)) : 0;
  if (mode === 'interval' && !everyDays) {
    if (!s.interval) return out;
    const step = Math.max(1, Number(s.interval.every) || 1) * (s.interval.unit === 'minute' ? 60000 : 3600000);
    const first = clock.toMs(base, cleanTimes(s.times, '08:00')[0]);
    let at = first >= from ? first : first + Math.ceil((from - first) / step) * step;
    for (let i = 0; i < 20000; i++, at += step) {
      const key = clock.parts(at).dateKey;
      if (end && key > end) break;
      if (skipped.has(key)) continue;
      if (add(at)) break;
    }
    return out;
  }

  const first = start && start > today ? start : today;
  const monthDay = Number(base.slice(8, 10));
  const horizon = mode === 'monthly' ? 800 : everyDays ? Math.max(400, everyDays * 2) : 400;
  for (let i = 0; i < horizon; i++) {
    const key = addDays(first, i);
    if (end && key > end) break;
    if (clock.toMs(key, '00:00') > until) break;
    if (skipped.has(key)) continue;
    if (everyDays && (daysBetween(base, key) < 0 || daysBetween(base, key) % everyDays)) continue;
    if (mode === 'weekly' && s.daysOfWeek?.length && !s.daysOfWeek.includes(WEEKDAYS[weekdayOf(key)])) continue;
    if (mode === 'monthly') {
      // The 31st rings on the last day of a shorter month.
      const last = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate();
      if (Number(key.slice(8, 10)) !== Math.min(monthDay, last)) continue;
    }
    if (mode === 'prayer') {
      const t = timeKey(s.prayer && prayerTime?.(key, s.prayer.name));
      if (!t) continue;
      const offset = (Number(s.prayer.offsetMin) || 0) * 60000 * (s.prayer.direction === 'before' ? -1 : 1);
      if (add(clock.toMs(key, t) + offset)) break;
      continue;
    }
    let done = false;
    for (const t of everyDays ? cleanTimes(s.times, '08:00').slice(0, 1) : cleanTimes(s.times, '09:00')) {
      done = add(clock.toMs(key, t));
      if (done) break;
    }
    if (done) break;
  }
  return out;
}

/** Whether a calendar item is on that day (0 = Sunday in recurrenceDays). */
export function itemIsOn(item, key) {
  const start = dayOf(item.startDate);
  if (!start || !dayOf(key) || key < start) return false;
  const every = Math.max(1, Number(item.recurrenceInterval) || 1);
  const diff = daysBetween(start, key);
  switch (item.recurrence || 'none') {
    case 'none':
      return diff === 0;
    case 'daily':
    case 'every_x_days':
      return diff % every === 0;
    case 'weekly':
      return diff % (7 * every) === 0;
    case 'monthly':
      return key.slice(8, 10) === start.slice(8, 10);
    case 'custom':
      return !!item.recurrenceDays?.includes(weekdayOf(key));
    default:
      return false;
  }
}

/** "10:00 PM" – "07:00 AM", across midnight or not. */
export function inQuietHours(quiet, now) {
  const start = timeKey(quiet?.start);
  const end = timeKey(quiet?.end);
  if (!start || !end || start === end) return false;
  return start < end ? now >= start && now < end : now >= start || now < end;
}
