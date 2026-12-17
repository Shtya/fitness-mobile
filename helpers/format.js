/**
 * Dates, times and units written the same way on every screen.
 * Arabic uses Arabic month names with Latin digits, as the rest of the app does.
 */
const tag = isRTL => (isRTL ? 'ar-EG-u-nu-latn' : 'en-US');

const valid = value => {
  if (value == null || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function formatDate(value, isRTL, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  const d = fromDayKey(value);
  if (!d) return '';
  // iOS writes Arabic digits whatever the tag asks for.
  return d.toLocaleDateString(tag(isRTL), options).replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660);
}

/** `hours`/`minutes` as a 12-hour clock. */
function clock(hours, minutes, isRTL) {
  const period = hours >= 12 ? (isRTL ? 'م' : 'PM') : isRTL ? 'ص' : 'AM';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${period}`;
}

export function formatTime(value, isRTL) {
  const d = valid(value);
  return d ? clock(d.getHours(), d.getMinutes(), isRTL) : '';
}

/** Takes the "HH:mm" text the API stores. */
export function formatClock(hhmm, isRTL) {
  const [h, m = 0] = String(hhmm || '').split(':').map(Number);
  return hhmm && Number.isFinite(h) && Number.isFinite(m) ? clock(h, m, isRTL) : '—';
}

export function formatDateTime(value, isRTL) {
  return valid(value) ? `${formatDate(value, isRTL)} · ${formatTime(value, isRTL)}` : '';
}

export function formatDuration(ms, isRTL) {
  const total = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  const minutes = isRTL ? `${m} د` : `${m}m`;
  return h > 0 ? `${isRTL ? `${h} س` : `${h}h`} ${minutes}` : minutes;
}

/** Arabic counted noun: [one, two, few (3–10), many (11+)]. */
function arCount(n, [one, two, few, many]) {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n <= 10 ? few : many}`;
}

/** "5 min ago" / "منذ 5 دقائق"; a week or more shows the date. */
export function formatAgo(value, isRTL) {
  const d = valid(value);
  if (!d) return '';
  const mins = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);
  if (days >= 7) return formatDate(d, isRTL);
  if (isRTL) {
    if (mins < 1) return 'الآن';
    if (mins < 60) return `منذ ${arCount(mins, ['دقيقة', 'دقيقتين', 'دقائق', 'دقيقة'])}`;
    if (hrs < 24) return `منذ ${arCount(hrs, ['ساعة', 'ساعتين', 'ساعات', 'ساعة'])}`;
    return `منذ ${arCount(days, ['يوم', 'يومين', 'أيام', 'يوم'])}`;
  }
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins} min ago`;
  if (hrs < 24) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

/** Alignment for text that comes from people or the server: it follows the text's own language, not the app's. */
export function contentAlign(text, isRTL) {
  const s = String(text || '');
  if (/[\u0600-\u06ff]/.test(s)) return 'right';
  if (/[A-Za-z]/.test(s)) return 'left';
  return isRTL ? 'right' : 'left';
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-US');
}

const pad = n => String(n).padStart(2, '0');

/** A date as the local calendar day "YYYY-MM-DD". toISOString() would give the UTC day, a day early east of UTC. */
export function dayKey(date) {
  const d = valid(date);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : '';
}

/** "YYYY-MM-DD" as local midnight of that day; new Date("YYYY-MM-DD") would be UTC midnight. */
export function fromDayKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : valid(key);
}

const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Calendar days between that moment and now: 0 is today, -1 tomorrow. */
export const daysAgo = value => Math.round((dayStart(new Date()) - dayStart(new Date(value))) / 86400000);

/** "Today", "Yesterday", "Tomorrow", then the weekday and date. */
export function dayLabel(value, t, isRTL) {
  const days = daysAgo(value);
  if (days === 0) return t('common.today');
  if (days === 1) return t('common.yesterday');
  if (days === -1) return t('common.tomorrow');
  const sameYear = new Date(value).getFullYear() === new Date().getFullYear();
  return formatDate(value, isRTL, { weekday: Math.abs(days) < 7 ? 'long' : undefined, day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric' });
}

/** Money typed by a person: like parseNumber, but "1,500" is a thousand and a half, not 1.5. NaN when it is no number. */
export function parseMoney(value) {
  const text = String(value ?? '').trim();
  const grouped = /^[\d٠-٩۰-۹]{1,3}([,٬،][\d٠-٩۰-۹]{3})+([.٫][\d٠-٩۰-۹]+)?$/.test(text);
  return parseNumber(grouped ? text.replace(/[,٬،]/g, '') : text, NaN);
}

/**
 * A number typed by a person: Arabic-Indic (٠١٢) and Persian (۰۱۲) digits, the Arabic decimal
 * separator (٫) and a comma all count. Anything else gives `fallback`.
 */
export function parseNumber(value, fallback = 0) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (value == null) return fallback;
  const plain = String(value)
    .trim()
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, '.');
  if (!plain) return fallback;
  const n = Number(plain);
  return Number.isFinite(n) ? n : fallback;
}
