/**
 * Public legal URLs hosted on the So7baFit marketing site.
 * Keep in sync with frontend routes: /[locale]/privacy · /[locale]/policy
 */

export const LEGAL_SITE_ORIGIN = 'https://so7bafit.com';
export const LEGAL_SUPPORT_EMAIL = 'info@so7bafit.com';

/** @param {'ar'|'en'|string} locale */
export function privacyPolicyUrl(locale = 'en') {
  const lang = String(locale).toLowerCase().startsWith('ar') ? 'ar' : 'en';
  return `${LEGAL_SITE_ORIGIN}/${lang}/privacy`;
}

/** @param {'ar'|'en'|string} locale */
export function termsOfServiceUrl(locale = 'en') {
  const lang = String(locale).toLowerCase().startsWith('ar') ? 'ar' : 'en';
  return `${LEGAL_SITE_ORIGIN}/${lang}/policy`;
}

export default {
  LEGAL_SITE_ORIGIN,
  LEGAL_SUPPORT_EMAIL,
  privacyPolicyUrl,
  termsOfServiceUrl,
};
