// helpers/reportOutbox.js
//
// Weekly reports written without a connection. The report is kept on the phone and sent once
// the network is back, even if the report screen is closed. Sending it again is safe: the server
// keeps one report per week and updates it.
// Photos are not kept here: they are uploaded while online (the screen asks for a connection).
import apiClient from './apiClient';
import CacheManager from './cacheManager';
import { createSyncStore } from './syncStore';
import { filledOnly } from './weeklyReportForm';

const quiet = { silentErrors: true };
export const REPORT_HISTORY_KEY = 'weekly_report_history_v1';

export const reportOutbox = createSyncStore({
  key: '@so7bafit_weekly_report_outbox_v1',
  data: {},
  // Nothing to load: the history is the report screen's.
  fetch: async () => ({}),
  async send(entry) {
    const { data } = await apiClient.post('/weekly-reports', entry.payload, quiet);
    // Also kept in the profile's measurement history, as on the web; never blocks the report.
    if (entry.measured) await apiClient.post('/profile/measurements', filledOnly(entry.measured), quiet).catch(() => {});
    await CacheManager.invalidate(`${REPORT_HISTORY_KEY}_p1_l10`).catch(() => {});
    return data;
  },
});

/** Keeps the report to send when the network is back. One per week: a newer one replaces it. */
export function sendReportLater(payload, measured) {
  return reportOutbox.push({ dedupeKey: payload.weekOf, payload, measured, at: Date.now() });
}

/** The same week was just sent directly: an older copy waiting here must not overwrite it. */
export const dropWaitingReport = weekOf => reportOutbox.queue.drop(weekOf);

export const useReportOutbox = userId => reportOutbox.useStore(userId);
