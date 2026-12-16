import { reportTarget } from './weeklyReportForm.js';

/**
 * Where a notification leads: the conversation, event or reminder itself, not only its screen.
 * Used by the system notification, the notice inside the app and the rows of the inbox.
 */
export function targetOf(data) {
  if (!data || typeof data !== 'object') return null;
  const type = String(data.type || '').toLowerCase();
  const report = reportTarget({ ...data, type: data.type || data.event });
  if (report) return report;
  if (data.kind === 'chat' || type === 'chat_message' || type === 'chat') return data.conversationId ? { screen: 'Chat', conversationId: data.conversationId } : { screen: 'Chat' };
  if (data.kind === 'calendar' || type === 'calendar' || type === 'calendar_item') return { screen: 'Workspace', workspaceTab: 'calendar', itemId: data.itemId || data.id || null, date: data.startDate || null };
  if (data.kind === 'reminder' || type === 'reminder') return { screen: 'MyReminders', reminderId: data.reminderId || data.id || null, at: data.at || null };
  if (type === 'rest_timer') return { screen: 'MyWorkouts' };
  return null;
}

/** For a tap on a system notification: what has no screen of its own opens the inbox, where its text is. */
export const tapTarget = data => targetOf(data) || { screen: 'notifications', notificationId: data?.notificationId ?? null };
