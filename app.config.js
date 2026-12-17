/**
 * Dynamic Expo config — keeps cleartext HTTP for local/dev Android builds only.
 * Production EAS profiles force HTTPS-only traffic.
 */

const isProdBuild = process.env.EAS_BUILD_PROFILE === 'production';

module.exports = ({ config } = {}) => {
  // Expo passes app.json's "expo" object in as config.
  const expo = { ...(config || require('./app.json').expo || {}) };

  // Display name can be branded; slug MUST match the EAS project linked by projectId.
  expo.name = 'So7baFit';
  expo.slug = 'app';
  expo.scheme = 'so7bafit';

  expo.ios = {
    ...(expo.ios || {}),
    bundleIdentifier: 'com.so7bafit.app',
  };

  expo.android = {
    ...(expo.android || {}),
    package: 'com.so7bafit.app',
    // Shrink the window when the soft keyboard opens so inputs stay visible.
    softwareKeyboardLayoutMode: 'resize',
  };

  // Android renders the small icon from its alpha channel only, so it must be a
  // white-on-transparent 96x96 asset — a full-colour icon becomes a white square.
  // `defaultChannel` catches any push that arrives without an explicit channelId.
  expo.plugins = (expo.plugins || []).map(plugin => {
    if (Array.isArray(plugin) && plugin[0] === 'expo-notifications') {
      return [
        'expo-notifications',
        {
          icon: './assets/images/notification-icon.png',
          color: '#2563eb',
          defaultChannel: 'so7bafit_default',
          sounds: ['./assets/sounds/reminder_soft.wav', './assets/sounds/reminder_drop.wav'],
        },
      ];
    }
    return plugin;
  });

  // A release build made on this machine (never on EAS) may point at a local API, to test the
  // real build against the local backend: EXPO_PUBLIC_API_ROOT=http://10.0.2.2:8081 ./gradlew assembleRelease
  // EAS sets EAS_BUILD, so store builds always use the production API.
  // Left out (not null) when unset: Expo Go turns a null extra into `{}`.
  const localApiRoot = process.env.EAS_BUILD ? '' : String(process.env.EXPO_PUBLIC_API_ROOT || '').trim();
  expo.extra = { ...(expo.extra || {}) };
  delete expo.extra.localApiRoot;
  if (localApiRoot) expo.extra.localApiRoot = localApiRoot;

  // Local Nest API uses http:// — allow it only outside production store builds.
  // Android receives messages from the server only with this file (Firebase console → Android app com.so7bafit.app).
  if (require('fs').existsSync('./google-services.json')) {
    expo.android = { ...expo.android, googleServicesFile: './google-services.json' };
  }

  expo.plugins.push(['./plugins/withAccentColor', { color: '#2563eb' }]);
  expo.plugins.push('./plugins/withNoFocusHighlight');
  expo.plugins.push(['./plugins/withCleartextTraffic', { enabled: !isProdBuild }]);

  return expo;
};
