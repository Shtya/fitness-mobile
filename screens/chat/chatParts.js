import { daysAgo, formatDate, formatTime } from '../../helpers/format';

export const otherOf = (conversation, meId) => (conversation?.isGroup ? null : conversation?.people.find(p => p.id !== meId) || null);

export function titleOf(conversation, meId, t) {
  if (!conversation) return t('chat.direct');
  if (conversation.isGroup) return conversation.name || t('chat.group');
  const other = otherOf(conversation, meId);
  return other?.name || other?.email || t('chat.direct');
}

/** Today the time, then yesterday, then the date. */
export function listTime(value, t, isRTL) {
  if (!value) return '';
  const days = daysAgo(value);
  if (days <= 0) return formatTime(value, isRTL);
  return days === 1 ? t('common.yesterday') : formatDate(value, isRTL, { day: 'numeric', month: 'short' });
}

/** Together on screen: the same sender within five minutes. */
const together = (a, b) => !!a && !!b && a.sender?.id === b.sender?.id && Math.abs(new Date(a.created_at) - new Date(b.created_at)) < 5 * 60000;

/**
 * The rows of a conversation, from the newest (the list is upside down, so it opens at the end).
 * `first` and `last` say where a message is among those that belong together.
 */
export function threadRows(messages) {
  const rows = [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    const before = messages[i - 1];
    const after = messages[i + 1];
    const day = new Date(message.created_at).toDateString();
    const newDay = !before || new Date(before.created_at).toDateString() !== day;
    const dayEnds = !!after && new Date(after.created_at).toDateString() !== day;
    rows.push({ key: message.clientId || message.id, message, first: newDay || !together(before, message), last: dayEnds || !together(message, after) });
    if (newDay) rows.push({ key: `day:${day}`, day: message.created_at });
  }
  return rows;
}
