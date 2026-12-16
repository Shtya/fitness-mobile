import { dayKey, formatClock, fromDayKey } from '../../helpers/format';
import { addDays, phoneClock, ringTimes, timeKey } from '../../helpers/occurrences';
import { reminderRings } from '../../helpers/alarmPlan';

export const MODES = ['once', 'daily', 'weekly', 'monthly', 'interval', 'prayer'];
export const DAYS = ['SA', 'SU', 'MO', 'TU', 'WE', 'TH', 'FR'];
const NAMES = { SA: 'saturday', SU: 'sunday', MO: 'monday', TU: 'tuesday', WE: 'wednesday', TH: 'thursday', FR: 'friday' };
export const dayName = (id, t) => t(`reminders.weekday.${NAMES[id]}`);
export const PRAYERS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const SNOOZES = [5, 10, 15, 30, 60];
const DAY_MS = 86400000;
/** One that rings every few minutes is not listed more often than this in a day. */
const MOST_IN_A_DAY = 48;

const anchorOf = r => (r.createdAt ? phoneClock.parts(new Date(r.createdAt).getTime()).dateKey : undefined);

/** When it rings next, or null: it is off, done, over, or its prayer times are not known yet. */
export const nextRing = (reminder, now, prayerTime) => reminderRings(reminder, { now, until: now + 800 * DAY_MS, limit: 1, prayerTime })[0] ?? null;

/** Every ring on one day, past ones too: [{ reminder, at }], in order. */
export function ringsOn(list, day, prayerTime, limit = MOST_IN_A_DAY) {
  const from = fromDayKey(day).getTime();
  const until = fromDayKey(addDays(day, 1)).getTime() - 1;
  const out = [];
  for (const reminder of list) {
    if (!reminder.active && !reminder.isCompleted) continue;
    const times = ringTimes(reminder.schedule, { from, until, limit, anchor: anchorOf(reminder), prayerTime });
    const snoozed = reminder.snoozedUntil ? new Date(reminder.snoozedUntil).getTime() : NaN;
    if (snoozed >= from && snoozed <= until && !times.includes(snoozed)) times.push(snoozed);
    // It did not exist yet when the earlier ones would have rung.
    const born = reminder.createdAt ? new Date(reminder.createdAt).getTime() : 0;
    for (const at of times) if (at >= born - 60000) out.push({ reminder, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** "كل ساعتين", "السبت، الإثنين", "قبل الفجر بـ 10 دقائق". */
export function scheduleText(schedule, t, isRTL) {
  const { mode, interval, prayer, daysOfWeek } = schedule;
  if (mode === 'interval') return t(`reminders.every.${interval?.unit || 'hour'}`, { count: Number(interval?.every) || 1 });
  if (mode === 'prayer') {
    const name = t(`reminders.prayer.${String(prayer?.name || 'Fajr').toLowerCase()}`);
    const count = Number(prayer?.offsetMin) || 0;
    if (!count) return t('reminders.prayerAt', { name });
    return t(prayer?.direction === 'after' ? 'reminders.prayerAfter' : 'reminders.prayerBefore', { name, time: t('reminders.minuteCount', { count }) });
  }
  if (mode === 'weekly' && daysOfWeek?.length && daysOfWeek.length < 7) {
    return DAYS.filter(d => daysOfWeek.includes(d))
      .map(d => dayName(d, t))
      .join(isRTL ? '، ' : ', ');
  }
  return t(`reminders.mode.${mode === 'weekly' ? 'daily' : mode}`);
}

/** The times it is set to, as written on a clock; nothing for the ones that have none. */
export function timesText(schedule, isRTL) {
  if (schedule.mode === 'prayer' || schedule.mode === 'interval') return '';
  const times = (schedule.times || []).map(timeKey).filter(Boolean).sort();
  const shown = times.slice(0, 3).map(x => formatClock(x, isRTL));
  return shown.join(isRTL ? '، ' : ', ') + (times.length > 3 ? ` +${times.length - 3}` : '');
}

/** A one-time reminder `minutes` from now. */
export function inMinutes(minutes) {
  const { dateKey, timeKey: time } = phoneClock.parts(Math.ceil((Date.now() + minutes * 60000) / 60000) * 60000);
  return { mode: 'once', startDate: dateKey, times: [time] };
}

/** A form's schedule, with only what its kind of repetition uses. */
export function cleanSchedule(s) {
  const { mode } = s;
  const times = [...new Set((s.times || []).map(timeKey).filter(Boolean))].sort();
  const dated = mode === 'once' || mode === 'monthly' || mode === 'interval';
  return {
    ...s,
    mode,
    times: mode === 'interval' ? times.slice(0, 1) : times,
    daysOfWeek: mode === 'weekly' ? s.daysOfWeek || [] : [],
    interval: mode === 'interval' ? { every: Number(s.interval?.every) || 1, unit: s.interval?.unit || 'hour' } : null,
    prayer: mode === 'prayer' ? { name: s.prayer?.name || 'Fajr', direction: s.prayer?.direction || 'before', offsetMin: Number(s.prayer?.offsetMin) || 0 } : null,
    startDate: s.startDate || (dated ? dayKey(new Date()) : null),
    endDate: mode === 'once' ? null : s.endDate || null,
  };
}
