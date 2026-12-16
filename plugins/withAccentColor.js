const { AndroidConfig, withAndroidStyles } = require('@expo/config-plugins');

/**
 * The colour of Android's own parts (the date and time pickers, the text cursor).
 * Without it they are the system's green.
 */
module.exports = (config, { color }) =>
  withAndroidStyles(config, c => {
    c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, { add: true, parent: AndroidConfig.Styles.getAppThemeGroup(), name: 'colorAccent', value: color });
    return c;
  });
