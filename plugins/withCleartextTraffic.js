const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * Sets android:usesCleartextTraffic on the application. Expo's app config has no such field,
 * so `android.usesCleartextTraffic` there was silently ignored.
 */
module.exports = (config, { enabled = false } = {}) =>
  withAndroidManifest(config, mod => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults).$['android:usesCleartextTraffic'] = String(!!enabled);
    return mod;
  });
