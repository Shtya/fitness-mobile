import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Alert, I18nManager } from 'react-native';
import { reloadAppAsync } from 'expo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Logger from './logger';

const dictionaries = {
  ar: require('../locales/ar.json'),
  en: require('../locales/en.json'),
};

// Screens mirror themselves from the language chosen in the app (`isRTL` below). On a phone whose
// own language is Arabic the system would mirror them a second time, so it is told not to.
// Release builds already get this from plugins/withManualRtl.js; this covers Expo Go and iOS.
I18nManager.allowRTL(false);
I18nManager.forceRTL(false);
if (I18nManager.isRTL) reloadAppAsync('layout direction');

const STORAGE_KEY = '@so7bafit_locale';
const DEFAULT_LOCALE = 'ar';

function resolve(obj, path) {
  return path.split('.').reduce((acc, key) => (acc != null && acc[key] !== undefined ? acc[key] : null), obj);
}

/** Plural form for a count, as in CLDR: Arabic has zero/one/two/few/many/other, English one/other. */
function pluralForm(locale, n) {
  const abs = Math.abs(Number(n));
  if (locale !== 'ar') return abs === 1 ? 'one' : 'other';
  const mod = abs % 100;
  if (abs === 0) return 'zero';
  if (abs === 1) return 'one';
  if (abs === 2) return 'two';
  if (mod >= 3 && mod <= 10) return 'few';
  if (mod >= 11) return 'many';
  return 'other';
}

// Set by the theme provider: texts the organization wrote, and {{app}} / {{supportEmail}}.
let brandStrings = { overrides: {}, vars: {} };
export function setBrandStrings(next) {
  brandStrings = next;
}

// An alert with no buttons gets the system "OK", in the phone's language. Give it ours instead.
let activeLocale = DEFAULT_LOCALE;
const systemAlert = Alert.alert;
Alert.alert = (title, message, buttons, options) =>
  systemAlert(title, message, buttons?.length ? buttons : [{ text: resolve(dictionaries[activeLocale], 'common.ok') || 'OK' }], options);

const localeListeners = new Set();
/** For texts written outside the screens, such as alarms set in the background. */
export const getLocale = () => activeLocale;
export function onLocaleChange(fn) {
  localeListeners.add(fn);
  return () => localeListeners.delete(fn);
}

export function translateIn(locale, key, vars) {
  const dict = dictionaries[locale] || dictionaries[DEFAULT_LOCALE];
  let str = brandStrings.overrides[locale]?.[key] ?? resolve(dict, key);

  if (str === null && locale !== 'en') {
    str = resolve(dictionaries.en, key);
  }

  if (str === null || str === undefined) return key;

  // { one, other, … } with vars.count picks the plural form; other objects are never returned to JSX.
  if (str && typeof str === 'object' && typeof vars?.count === 'number') str = str[pluralForm(locale, vars.count)] ?? str.other;
  if (typeof str !== 'string') return key;

  if (str.includes('{{')) {
    const all = { ...brandStrings.vars, ...(vars && typeof vars === 'object' ? vars : null) };
    Object.keys(all).forEach(k => {
      str = str.replace(new RegExp('{{' + k + '}}', 'g'), () => String(all[k] ?? ''));
    });
  }

  return str;
}

const I18nContext = createContext(null);

function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(DEFAULT_LOCALE);
  const [isChangingLanguage, setIsChangingLanguage] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then(saved => {
        if (cancelled) return;
        const lang = saved === 'ar' || saved === 'en' ? saved : DEFAULT_LOCALE;
        setLocaleState(lang);
      })
      .catch(() => {
        if (!cancelled) setLocaleState(DEFAULT_LOCALE);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const t = useCallback((key, vars) => translateIn(locale, key, vars), [locale]);

  const setLocale = useCallback(
    async lang => {
      if (lang !== 'ar' && lang !== 'en') return;
      if (lang === locale) return;
      setIsChangingLanguage(true);
      try {
        await AsyncStorage.setItem(STORAGE_KEY, lang);
        setLocaleState(lang);
      } catch (e) {
        Logger.warn('setLocale error:', e);
        setLocaleState(lang);
      } finally {
        setIsChangingLanguage(false);
      }
    },
    [locale],
  );

  activeLocale = locale;
  useEffect(() => {
    localeListeners.forEach(fn => fn(locale));
  }, [locale]);
  const isRTL = locale === 'ar';

  const value = { t, locale, setLocale, isRTL, isChangingLanguage };

  return React.createElement(I18nContext.Provider, { value: value }, children);
}

function useTranslation() {
  const ctx = useContext(I18nContext);
  if (ctx === null) {
    throw new Error(
      '[So7baFit] useTranslation() must be called inside <I18nProvider>.\n' +
        'Make sure App.js wraps everything with <I18nProvider>.',
    );
  }
  return ctx;
}

/** What a screen reader says for a button that shows only an icon. */
function spoken(name, isRTL) {
  return dictionaries[isRTL ? 'ar' : 'en'].a11y[name];
}

export { I18nProvider, useTranslation, spoken };
