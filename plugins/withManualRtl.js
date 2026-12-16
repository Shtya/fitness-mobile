const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * The app mirrors its own screens from the language chosen inside it, so Android must not
 * mirror them a second time on phones whose system language is Arabic.
 */
module.exports = config =>
  withAndroidManifest(config, mod => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults).$['android:supportsRtl'] = 'false';
    return mod;
  });
