/**
 * Maps backend Reminder entity ↔ mobile UI shape.
 * Backend uses: isActive, description, soundSettings
 * Mobile UI uses: active, notes, sound
 */

export function normalizeSchedule(s = {}) {
  return {
    mode: s.mode || 'daily',
    times: Array.isArray(s.times) ? s.times : ['09:00'],
    daysOfWeek: s.daysOfWeek || [],
    interval: s.interval || null,
    prayer: s.prayer || null,
    startDate: s.startDate ?? null,
    endDate: s.endDate || null,
    timezone: s.timezone || 'Africa/Cairo',
    exdates: s.exdates || [],
    rrule: s.rrule || '',
  };
}

export function apiToUiReminder(apiRem) {
  if (!apiRem) return null;
  const soundId = apiRem?.sound?.id || apiRem?.soundSettings?.id || 'chime';
  const volume = Number.isFinite(apiRem?.sound?.volume)
    ? apiRem.sound.volume
    : Number.isFinite(apiRem?.soundSettings?.volume)
      ? apiRem.soundSettings.volume
      : 0.8;

  return {
    id: apiRem.id,
    title: apiRem.title || '',
    notes: apiRem.notes || apiRem.description || '',
    type: apiRem.type || 'custom',
    active: apiRem.isActive ?? apiRem.active ?? true,
    isCompleted: !!apiRem.isCompleted,
    priority: apiRem.priority || 'normal',
    sound: { id: soundId, volume },
    schedule: normalizeSchedule(apiRem.schedule),
    reminderTime: apiRem.reminderTime || null,
    metrics: apiRem.metrics || { streak: 0, doneCount: 0, skipCount: 0, lastAckAt: null },
    createdAt: apiRem.created_at || apiRem.createdAt,
    updatedAt: apiRem.updated_at || apiRem.updatedAt,
  };
}

/** Payload accepted by backend create/update (notes + active + sound) */
export function uiToApiReminder(ui) {
  const s = normalizeSchedule(ui?.schedule);
  return {
    title: (ui?.title || '').trim(),
    notes: ui?.notes || '',
    type: ui?.type || 'custom',
    active: ui?.active ?? true,
    completed: !!ui?.isCompleted,
    priority: ui?.priority || 'normal',
    sound: {
      id: ui?.sound?.id || 'chime',
      volume: typeof ui?.sound?.volume === 'number' ? ui.sound.volume : 0.8,
    },
    schedule: s,
  };
}

export function mapReminderList(list) {
  return (Array.isArray(list) ? list : []).map(apiToUiReminder).filter(Boolean);
}
