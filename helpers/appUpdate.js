/**
 * Whether to ask for an update, from the server's answer to GET /public/app-version.
 * Pure, so it is tested without a phone (appUpdate.test.mjs).
 */

export const isVersion = v => typeof v === 'string' && /^\d+(\.\d+)*$/.test(v.trim());

/** -1, 0 or 1 for two "1.2.3" versions. */
export function compareVersions(a, b) {
  const pa = String(a || '').split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/**
 * → null (nothing to show) or { latest, required, url, notes }.
 *   current   this app's version
 *   platform  'ios' | 'android'
 *   skipped   the version the user chose "Later" for
 * Below `minimum` the update is required and "Later" does not count; below `latest` it is offered.
 */
export function decideUpdate({ current, data, platform, skipped }) {
  if (!isVersion(current)) return null;
  const latest = isVersion(data?.latest) ? data.latest.trim() : null;
  const minimum = isVersion(data?.minimum) ? data.minimum.trim() : null;
  const url = (platform === 'ios' ? data?.iosUrl : data?.androidUrl) || null;
  if (!url) return null;

  const required = !!minimum && compareVersions(current, minimum) < 0;
  // A required update still points at the newest version, when there is a newer one.
  const target = required ? (latest && compareVersions(latest, minimum) > 0 ? latest : minimum) : latest;
  if (!target || compareVersions(current, target) >= 0) return null;
  if (!required && skipped === target) return null;
  return { latest: target, required, url, notes: data?.notes || '' };
}
