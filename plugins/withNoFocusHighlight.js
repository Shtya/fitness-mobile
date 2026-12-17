const { AndroidConfig, withAndroidStyles } = require('@expo/config-plugins');

/**
 * Android draws a grey box over the view that has keyboard focus (a keyboard, a D-pad, an
 * emulator typed into). On this app's rounded, soft controls it reads as a broken background.
 * Screen readers keep their own focus outline.
 */
module.exports = config =>
  withAndroidStyles(config, c => {
    c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:defaultFocusHighlightEnabled',
      value: 'false',
      targetApi: '26',
    });
    return c;
  });
