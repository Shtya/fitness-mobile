/**
 * Maps backend Reminder entity ↔ mobile UI shape.
 * Backend uses: isActive, description, soundSettings
 * Mobile UI uses: active, notes, sound
 */

export const phoneZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
  } catch {
    return 'Africa/Cairo';
  }
};

export function normalizeSchedule(s = {}) {
  return {
    mode: s.mode || 'daily',
    times: Array.isArray(s.times) ? s.times : ['09:00'],
    daysOfWeek: s.daysOfWeek || [],
    interval: s.interval || null,
    prayer: s.prayer || null,
    startDate: s.startDate ?? null,
    endDate: s.endDate || null,
    timezone: s.timezone || phoneZone(),
    exdates: s.exdates || [],
    rrule: s.rrule || '',
  };
}

export function apiToUiReminder(apiRem) {
  if (!apiRem) return null;
  const sound = apiRem.sound || apiRem.soundSettings;

  return {
    id: apiRem.id,
    title: apiRem.title || '',
    notes: apiRem.notes || apiRem.description || '',
    type: apiRem.type || 'custom',
    active: apiRem.isActive ?? apiRem.active ?? true,
    isCompleted: !!apiRem.isCompleted,
    priority: apiRem.priority || 'normal',
    sound: { id: sound?.id || 'chime', volume: Number.isFinite(sound?.volume) ? sound.volume : 0.8 },
    schedule: normalizeSchedule(apiRem.schedule),
    reminderTime: apiRem.reminderTime || null,
    metrics: apiRem.metrics || { streak: 0, doneCount: 0, skipCount: 0, lastAckAt: null },
    createdAt: apiRem.created_at || apiRem.createdAt,
    updatedAt: apiRem.updated_at || apiRem.updatedAt,
  };
}

/** Payload accepted by backend create/update: only the fields that are given. */
export function uiToApiReminder(ui) {
  const out = {};
  if (ui.title !== undefined) out.title = String(ui.title).trim();
  if (ui.notes !== undefined) out.notes = ui.notes || '';
  if (ui.type !== undefined) out.type = ui.type || 'custom';
  if (ui.active !== undefined) out.active = ui.active;
  if (ui.isCompleted !== undefined) out.completed = !!ui.isCompleted;
  if (ui.priority !== undefined) out.priority = ui.priority || 'normal';
  if (ui.sound !== undefined) out.sound = { id: ui.sound?.id || 'chime', volume: typeof ui.sound?.volume === 'number' ? ui.sound.volume : 0.8 };
  if (ui.schedule !== undefined) out.schedule = normalizeSchedule(ui.schedule);
  return out;
}

export function mapReminderList(list) {
  return (Array.isArray(list) ? list : []).map(apiToUiReminder).filter(Boolean);
}
