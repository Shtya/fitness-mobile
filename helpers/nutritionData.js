// helpers/nutritionData.js
//
// What the nutrition screen knows about a plan, its week and its logs. No React and no storage
// here, so it can be tested on its own.
import { dayKey as dateKey, fromDayKey } from './format.js';

export const WEEK_ORDER = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const JS_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export const list = value => (Array.isArray(value) ? value : []);
const lower = value => String(value || '').toLowerCase();

/** Logs are matched to the plan by name, as the web and the server do. */
export const nameKey = name =>
  String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const addDays = (date, n) => {
  const d = fromDayKey(date);
  d.setDate(d.getDate() + n);
  return dateKey(d);
};

export const weekdayOf = date => JS_DAYS[fromDayKey(date).getDay()];

/** The seven dates of the Saturday-to-Friday week that holds `today`. */
export function weekOf(today) {
  const back = (fromDayKey(today).getDay() + 1) % 7;
  return WEEK_ORDER.map((_, i) => addDays(today, i - back));
}

export function dateOfDay(day, today) {
  const i = WEEK_ORDER.indexOf(lower(day));
  return i < 0 ? today : weekOf(today)[i];
}

/**
 * Today as the person lives it: "YYYY-MM-DD" in their timezone (the plan carries it), Cairo when unset.
 * The phone's own date when the timezone cannot be read.
 */
export function todayIn(timeZone, now = new Date()) {
  for (const zone of [timeZone, 'Africa/Cairo']) {
    if (!zone) continue;
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map(x => [x.type, x.value]));
      if (p.year && p.month && p.day) return `${p.year}-${p.month}-${p.day}`;
    } catch {
      /* unknown timezone: the next one */
    }
  }
  return dateKey(now);
}

/** Older app versions read the day from the time, so the time also falls inside the day being marked. */
export function eatenAtFor(date, now = new Date()) {
  const iso = now.toISOString();
  return iso.startsWith(date) ? iso : `${date}T12:00:00.000Z`;
}

/** The date a log is filed under: its own day, or (older logs) the date of its time. */
export const logDate = log => String(log?.date || log?.eatenAt || log?.createdAt || '').slice(0, 10);

/** The plan's days in week order. A plan from before meals existed has one list of foods for the day. */
export function planDays(plan) {
  const byDay = new Map(list(plan?.days).map(d => [lower(d?.day), d]));
  return WEEK_ORDER.filter(k => byDay.has(k)).map(k => {
    const d = byDay.get(k);
    const meals = d.meals ? list(d.meals) : list(d.foods).length ? [{ title: '', time: '', items: d.foods }] : [];
    return { key: k, meals, supplements: list(d.supplements) };
  });
}

export const caloriesOf = items => list(items).reduce((sum, i) => sum + (Number(i?.calories) || 0), 0);

/** A food's other choices, also from plans that could only hold one. */
export function alternativesOf(item) {
  const many = list(item?.alternatives);
  const all = many.length
    ? many
    : [{ name: item?.alternativeName, quantity: item?.alternativeQuantity, unit: item?.alternativeUnit, calories: item?.alternativeCalories }];
  return all.filter(a => String(a?.name || '').trim());
}

/** Meals and the day's own supplements by time; those without a time come last. */
export function timelineOf(day) {
  const minutes = v => {
    const [h, m = 0] = String(v || '').split(':').map(Number);
    return v && Number.isFinite(h) ? h * 60 + (Number(m) || 0) : 24 * 60 + 1;
  };
  return [
    ...list(day?.meals).map((meal, index) => ({ type: 'meal', key: `meal-${index}`, index, meal, at: minutes(meal?.time) })),
    ...list(day?.supplements).map((supp, index) => ({ type: 'supp', key: `supp-${index}`, index, supp, at: minutes(supp?.time) })),
  ].sort((a, b) => a.at - b.at);
}

const idKey = (day, meal, id) => `i|${day}|${meal}|#${id}`;
const nameItemKey = (day, meal, name) => `i|${day}|${meal}|${nameKey(name)}`;
/** A food's tick, by its plan id: two foods of a meal can have the same name. */
export const itemKey = (day, meal, item) => (item?.id ? idKey(day, meal, item.id) : nameItemKey(day, meal, item?.name));
/** Whether a food is ticked; logs from before ids (or of a plan changed since) are matched by name. */
export function isTaken(ticks, day, meal, item) {
  const own = item?.id ? ticks[idKey(day, meal, item.id)] : undefined;
  return own != null ? !!own : !!ticks[nameItemKey(day, meal, item?.name)];
}
/** `meal` is null for a supplement of the whole day. */
export const suppKey = (day, meal, name) => `s|${day}|${meal ?? 'day'}|${nameKey(name)}`;

/**
 * What is ticked: the server's logs, and over them the changes that are still waiting here.
 * A waiting change always wins, whatever time is written on it.
 */
export function ticksOf(logs, waiting) {
  const ticks = {};
  const byTime = [...list(logs)].sort((a, b) => new Date(a?.eatenAt || a?.createdAt || 0) - new Date(b?.eatenAt || b?.createdAt || 0));
  for (const log of [...byTime, ...list(waiting)]) {
    const day = lower(log?.day);
    const meal = typeof log?.mealIndex === 'number' ? log.mealIndex : null;
    if (meal != null)
      for (const i of list(log.items)) {
        if (!i?.name) continue;
        if (i.itemId) ticks[idKey(day, meal, i.itemId)] = !!i.taken;
        ticks[nameItemKey(day, meal, i.name)] = !!i.taken;
      }
    for (const s of list(log?.supplementsTaken)) if (s?.name) ticks[suppKey(day, meal, s.name)] = !!s.taken;
  }
  return ticks;
}

/**
 * The log of one meal, or of the day's supplements when `meal` is null. It carries the whole meal
 * and not only what was touched, so the last one sent is always complete.
 */
export function buildLog({ planId, day, meal, ticks, date, titles, now }) {
  const target = meal == null ? null : day.meals[meal];
  const items = list(target?.items).map(i => ({
    name: i.name,
    ...(i.id ? { itemId: String(i.id) } : null),
    taken: isTaken(ticks, day.key, meal, i),
    qty: i.quantity == null || i.quantity === '' ? null : Number(i.quantity),
    unit: ['count', 'mg', 'ml'].includes(i.unit) ? i.unit : 'g',
  }));
  const taken = items.filter(i => i.taken).length;
  return {
    planId,
    day: day.key,
    mealIndex: meal,
    // the day being marked, in the person's own calendar
    date,
    eatenAt: eatenAtFor(date, now),
    adherence: meal == null || (items.length && taken === items.length) ? 5 : taken ? 4 : 3,
    mealTitle: meal == null ? titles.supplements : target?.title || `${titles.meal} ${meal + 1}`,
    items,
    notifyCoach: false,
    extraFoods: [],
    supplementsTaken: list(meal == null ? day.supplements : target?.supplements).map(s => ({
      name: s.name,
      taken: !!ticks[suppKey(day.key, meal, s.name)],
    })),
  };
}

const sameMeal = (a, b) => a?.planId === b?.planId && lower(a?.day) === lower(b?.day) && (a?.mealIndex ?? null) === (b?.mealIndex ?? null);

/** The logs of a date with the server's answer to one change put in its place. */
export function putLog(logs, log) {
  return [log, ...list(logs).filter(x => x.id !== log.id && !sameMeal(x, log))];
}

/** "60 g", "3 pcs", "200 mg": the amount with its own unit. */
export function amountOf(item, units) {
  const n = item?.quantity == null || item.quantity === '' ? NaN : Number(item.quantity);
  if (!Number.isFinite(n)) return '';
  return `${n} ${units[item.unit] || units.g}`;
}
