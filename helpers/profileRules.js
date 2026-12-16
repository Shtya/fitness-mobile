// helpers/profileRules.js
//
// The plain rules of the profile screen: what is sent for a form, and how the saved data looks
// with the changes that still wait on the phone.
import { parseNumber } from './format.js';

/** Centimetres a body scan can give. `row` is the column it is saved in. */
export const SCAN_FIELDS = [
  { key: 'height', row: 'height', min: 100, max: 230 },
  { key: 'shoulderWidth', row: 'shoulderWidth' },
  { key: 'chest', row: 'chest' },
  { key: 'waist', row: 'waist' },
  { key: 'hips', row: 'hips' },
  { key: 'upperArm', row: 'arms' },
  { key: 'thigh', row: 'thighs' },
  { key: 'inseam', row: 'inseam' },
];
const ROW_FIELDS = ['weight', ...SCAN_FIELDS.map(f => f.row)];
export const PROFILE_LIMITS = { defaultRestSeconds: [10, 600], caloriesTarget: [500, 10000], proteinPerDay: [0, 1000], carbsPerDay: [0, 2000], fatsPerDay: [0, 1000], FiberTarget: [0, 200] };

const isEmpty = v => v == null || String(v).trim() === '';
const amount = v => (isEmpty(v) ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** A measurement as the screen uses it: the server gives numbers as text ("72.50"). */
export const rowOf = m => ({ id: m.id, date: String(m.date || '').slice(0, 10), ...Object.fromEntries(ROW_FIELDS.map(f => [f, amount(m[f])])) });

/**
 * The body for a measurement typed by a person ("72,5" and Arabic digits count).
 * Adding to a day that has one leaves its other numbers alone; editing empties what was emptied.
 */
export function measureBody(form, editing = false) {
  const body = { date: form.date };
  for (const key of ['weight', 'waist', 'chest']) {
    const n = parseNumber(form[key], null);
    if (n != null) body[key] = n;
    else if (editing) body[key] = null;
  }
  return body;
}

/** What a typed number is: '' when empty, NaN when it is no number or out of range. */
export function typedNumber(value, min, max) {
  if (isEmpty(value)) return '';
  const n = parseNumber(value, NaN);
  return n >= min && n <= max ? n : NaN;
}

/** Only what the person changed, so nothing a coach set meanwhile is put back. */
export function profileChanges(user, form) {
  const changes = {};
  for (const [key, raw] of Object.entries(form)) {
    const limits = PROFILE_LIMITS[key];
    const before = limits ? amount(user?.[key]) : String(user?.[key] ?? '').trim();
    const next = limits ? parseNumber(raw, null) : String(raw ?? '').trim();
    // There is always a rest time, so an emptied one stays as it was.
    if (next === before || (key === 'defaultRestSeconds' && next == null)) continue;
    changes[key] = next === '' && key !== 'phone' && key !== 'notes' ? null : next;
  }
  return changes;
}

const isAdd = e => !e.op || e.op === 'add';
const given = body => Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));

/** The list, oldest first, as it will be once everything waiting was sent. One a day, like the server. */
export function rowsWithWaiting(rows, waiting) {
  const list = new Map(rows.map(r => [r.id, r]));
  const put = (entry, id, body) => {
    const sameDay = entry.refused ? null : [...list.values()].find(r => r.date === body.date && !r.refused);
    if (sameDay) list.delete(sameDay.id);
    list.set(id, { ...rowOf({ ...sameDay, ...given(body), id }), pending: true, refused: !!entry.refused, entryKey: entry.dedupeKey });
  };
  for (const entry of waiting) {
    if (entry.op === 'edit' || entry.op === 'delete') {
      const row = list.get(entry.id);
      if (!row) continue;
      if (entry.op === 'delete' && !entry.refused) list.delete(entry.id);
      else list.set(entry.id, { ...row, ...(entry.refused ? null : given(entry.body)), pending: true, refused: !!entry.refused, entryKey: entry.dedupeKey });
    } else if (isAdd(entry)) put(entry, entry.localId, entry.body);
    else if (entry.op === 'scan') put(entry, entry.dedupeKey, scanRow(entry.body));
  }
  return [...list.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const scanRow = body => ({ date: body.date, weight: body.weight, ...Object.fromEntries(SCAN_FIELDS.map(f => [f.row, body[f.key]])) });

/** The saved list after the server accepted one change. `answer` is its row. */
export function rowsAfter(rows, entry, answer) {
  if (entry.op === 'delete') return rows.filter(r => r.id !== entry.id);
  if (!answer?.id) return rows;
  const row = rowOf(answer);
  return [...rows.filter(r => r.id !== row.id), row].sort((a, b) => a.date.localeCompare(b.date));
}

export function userWithWaiting(user, waiting) {
  const entry = waiting.find(e => e.op === 'profile' && !e.refused);
  return user && entry ? { ...user, ...entry.body } : user;
}

/** First weight, newest weight and the difference, or null without any. */
export function weightTrend(rows) {
  const list = rows.filter(r => r.weight != null && !r.refused);
  if (!list.length) return null;
  const [first, last] = [list[0].weight, list[list.length - 1].weight];
  return { list: list.map((r, i) => ({ ...r, change: i ? Math.round((r.weight - list[i - 1].weight) * 10) / 10 : null })), first, last, change: Math.round((last - first) * 10) / 10 };
}
