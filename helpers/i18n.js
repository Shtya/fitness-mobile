import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const dictionaries = {
  ar: require('../locales/ar.json'),
  en: require('../locales/en.json'),
};

const STORAGE_KEY = '@so7bafit_locale';
const DEFAULT_LOCALE = 'ar';

function resolve(obj, path) {
  return path.split('.').reduce((acc, key) => (acc != null && acc[key] !== undefined ? acc[key] : null), obj);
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
        _applyLocale(lang, setLocaleState);
      })
      .catch(() => {
        if (!cancelled) _applyLocale(DEFAULT_LOCALE, setLocaleState);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const t = useCallback(
    function translate(key, vars) {
      const dict = dictionaries[locale] || dictionaries[DEFAULT_LOCALE];
      let str = resolve(dict, key);

      if (str === null && locale !== 'en') {
        str = resolve(dictionaries.en, key);
      }

      if (str === null || str === undefined) return key;

      // Nested keys resolve to objects — never return non-strings to JSX.
      if (typeof str !== 'string') return key;

      if (vars && typeof vars === 'object') {
        Object.keys(vars).forEach(k => {
          str = str.replace(new RegExp('{{' + k + '}}', 'g'), String(vars[k] ?? ''));
        });
      }

      return str;
    },
    [locale],
  );

  // Manual RTL via `isRTL` (locale-based). Avoid Updates.reloadAsync / forceRTL —
  // Expo Go rejects reloadAsync ("Received 1 arguments, but 0 was expected") and
  // leaves Arabic copy with an LTR layout.
  const setLocale = useCallback(
    async lang => {
      if (lang !== 'ar' && lang !== 'en') return;
      if (lang === locale) return;
      setIsChangingLanguage(true);
      try {
        await AsyncStorage.setItem(STORAGE_KEY, lang);
        try {
          I18nManager.allowRTL(true);
        } catch {}
        setLocaleState(lang);
      } catch (e) {
        console.log('setLocale error:', e);
        setLocaleState(lang);
      } finally {
        setIsChangingLanguage(false);
      }
    },
    [locale],
  );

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

function _applyLocale(lang, setLocaleState) {
  try {
    I18nManager.allowRTL(true);
  } catch {}
  setLocaleState(lang);
}

export { I18nProvider, useTranslation };
