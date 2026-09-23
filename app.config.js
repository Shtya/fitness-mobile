/**
 * Dynamic Expo config — keeps cleartext HTTP for local/dev Android builds only.
 * Production EAS profiles force HTTPS-only traffic.
 */
const appJson = require('./app.json');

const isProdBuild = process.env.EAS_BUILD_PROFILE === 'production';

module.exports = () => {
  const expo = { ...(appJson.expo || {}) };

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
    // Local Nest API uses http:// — allow only outside production store builds.
    usesCleartextTraffic: !isProdBuild,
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
          color: '#A3E635',
          defaultChannel: 'so7bafit_default',
        },
      ];
    }
    return plugin;
  });

  return { expo };
};
