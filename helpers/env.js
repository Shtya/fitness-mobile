import { Platform } from 'react-native';
import Constants from 'expo-constants';

const DEV_API_PORT = 8083;
const PROD_API_ROOT = 'https://api.so7bafit.com';

/**
 * Resolve the machine that serves the Nest API during local development.
 * Priority:
 * 1) EXPO_PUBLIC_API_HOST (manual override)
 * 2) Expo Metro host (works for physical devices on same LAN)
 * 3) Android emulator loopback alias
 * 4) localhost (iOS simulator / web)
 */
function resolveDevHost() {
  const override = String(process.env.EXPO_PUBLIC_API_HOST || '').trim();
  if (override) return override.replace(/^https?:\/\//, '').split(':')[0];

  const candidates = [
    Constants.expoConfig?.hostUri,
    Constants.manifest2?.extra?.expoClient?.hostUri,
    Constants.manifest?.debuggerHost,
    Constants.linkingUri,
  ].filter(Boolean);

  for (const raw of candidates) {
    const cleaned = String(raw)
      .replace(/^[a-z]+:\/\//i, '') // exp:// or http://
      .split('/')[0]
      .split('?')[0];
    const host = cleaned.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.includes('exp.direct')) {
      return host;
    }
  }

  if (Platform.OS === 'android') return '10.0.2.2';
  return 'localhost';
}

const DEV_HOST = resolveDevHost();
const DEV_API_ROOT = `http://${DEV_HOST}:${DEV_API_PORT}`;

/** Point a development build at another backend: EXPO_PUBLIC_API_ROOT=http://10.0.2.2:8083 npx expo start */
// localApiRoot is only ever set for builds made on this machine, never on EAS (see app.config.js).
// Expo Go hands a null from app.config.js back as `{}`, which is truthy: accept only real http(s) URLs.
const asUrl = value => (typeof value === 'string' && /^https?:\/\/[^/\s]+/i.test(value.trim()) ? value.trim().replace(/\/+$/, '') : null);
const API_ROOT = (__DEV__ && asUrl(process.env.EXPO_PUBLIC_API_ROOT)) || asUrl(Constants.expoConfig?.extra?.localApiRoot) || PROD_API_ROOT;

const ENV = {
  IS_DEV: __DEV__,
  EXPO_PROJECT_ID: '6cda3b8a-aae9-4927-afec-8cd6e7ead825',
  DEV_HOST,
  BASE_URL: `${API_ROOT}/api/v1`,
  API_ROOT,
  BASE_IMG_URL: API_ROOT,
  // BASE_URL: __DEV__ ? `${DEV_API_ROOT}/api/v1` : `${PROD_API_ROOT}/api/v1`,
  // API_ROOT: __DEV__ ? DEV_API_ROOT : PROD_API_ROOT,
  // BASE_IMG_URL: __DEV__ ? DEV_API_ROOT : PROD_API_ROOT,
  SENTRY_DSN: '',
};

if (__DEV__) {
  // Helps verify physical-device / emulator targeting quickly in Metro logs.
  console.info('[So7baFit ENV] API_ROOT =', ENV.API_ROOT);
}

export default ENV;
