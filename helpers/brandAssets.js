/**
 * Canonical So7baFit brand assets.
 * Source of truth: `assets/logo.png` (3D S + barbell mark).
 * Expo store icons under `assets/images/` are regenerated from that file via
 * `scripts/apply-brand-logo.ps1` — re-run the script after replacing logo.png.
 */

export const BRAND_LOGO = require('../assets/logo.png');

/** Square home-screen / splash mark derived from the brand logo. */
export const BRAND_APP_ICON = require('../assets/images/icon.png');

/**
 * Prefer a remote tenant logo when the gym uploaded one; otherwise the local brand mark.
 * @param {string | null | undefined} remoteUrl
 */
export function resolveBrandLogoSource(remoteUrl) {
  const url = typeof remoteUrl === 'string' ? remoteUrl.trim() : '';
  if (url) return { uri: url };
  return BRAND_LOGO;
}

export default {
  BRAND_LOGO,
  BRAND_APP_ICON,
  resolveBrandLogoSource,
};
