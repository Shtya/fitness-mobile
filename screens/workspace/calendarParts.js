import { Bell, ClipboardList, CreditCard, Tag, Target, Users } from 'lucide-react-native';
import { isHex } from '../../helpers/brandTheme';
import { COLORS, UI, themed } from '../../helpers/theme';

export const TYPES = themed(() => ({
  habit: { hex: UI.successInk, Icon: Target },
  task: { hex: COLORS.primary[500], Icon: ClipboardList },
  meeting: { hex: UI.catPurple, Icon: Users },
  reminder: { hex: UI.warning, Icon: Bell },
  billing: { hex: UI.danger, Icon: CreditCard },
}));
const BUILT_IN = ['habit', 'task', 'meeting', 'reminder', 'billing'];

/** The five built-in types, then the ones the organization made. The server's list can miss some. */
export function eventTypes(list, t) {
  const known = Array.isArray(list) ? list.filter(x => x && x.id !== 'all') : [];
  const custom = known.filter(x => !BUILT_IN.includes(x.id));
  return [
    ...BUILT_IN.map(id => ({ id, label: t(`calendar.types.${id}`), hex: TYPES[id].hex, Icon: TYPES[id].Icon })),
    // The server's built-in types carry CSS class names as colors, which are not colors here.
    ...custom.map(x => ({ id: x.id, label: String(x.name || '').trim() || t('calendar.types.custom'), hex: [x.hex, x.color].find(isHex) || COLORS.primary[500], Icon: Tag, custom: true })),
  ];
}

export const typeOf = (types, id) => types.find(x => x.id === id) || types.find(x => x.id === 'task');

export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export const SHORT_DAYS = ['daySun', 'dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat'];
/** The grid starts on Saturday. */
export const WEEK_START = 6;
export const weekOrder = Array.from({ length: 7 }, (_, i) => (i + WEEK_START) % 7);

const two = n => String(n).padStart(2, '0');
export const monthOf = key => key.slice(0, 7);
export const shiftMonth = (month, by) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}`;
};

/** The month as weeks of day keys ("2026-12-16"), with null outside it. */
export function monthWeeks(month) {
  const [y, m] = month.split('-').map(Number);
  const blanks = (new Date(y, m - 1, 1).getDay() - WEEK_START + 7) % 7;
  const days = [...Array(blanks).fill(null), ...Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${two(i + 1)}`)];
  while (days.length % 7) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
}

/** With a time first, in order; then the rest by name. */
export const byTime = (a, b) => (a.startTime || '99').localeCompare(b.startTime || '99') || a.title.localeCompare(b.title);

/** "كل 3 أيام", "السبت، الإثنين", "يوميًا"; null when it happens once. */
export function repeatText(item, t, isRTL) {
  const { recurrence, recurrenceInterval, recurrenceDays } = item;
  if (!recurrence || recurrence === 'none') return null;
  if (recurrence === 'every_x_days' || (recurrence === 'daily' && recurrenceInterval > 1)) return t('calendar.everyDays', { count: recurrenceInterval });
  if (recurrence === 'custom' && recurrenceDays?.length) {
    const days = weekOrder.filter(d => recurrenceDays.includes(d));
    return days.length === 7 ? t('calendar.recurrenceOptions.daily') : days.map(d => t(`calendar.weekdays.${WEEKDAYS[d]}`)).join(isRTL ? '، ' : ', ');
  }
  return t(`calendar.recurrenceOptions.${recurrence}`);
}
