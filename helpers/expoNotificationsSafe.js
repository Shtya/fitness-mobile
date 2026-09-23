/**
 * Safe expo-notifications loader.
 * In Expo Go (SDK 53+), remote push was removed and importing expo-notifications
 * logs a hard ERROR via DevicePushTokenAutoRegistration. Skip the module there.
 * Use a development build for full push + local notification support.
 */

let _isExpoGo = false;
try {
  const Constants = require('expo-constants').default;
  _isExpoGo =
    Constants?.appOwnership === 'expo' ||
    Constants?.executionEnvironment === 'storeClient';
} catch {
  _isExpoGo = false;
}

let Notifications = null;
if (!_isExpoGo) {
  try {
    Notifications = require('expo-notifications');
  } catch {
    Notifications = null;
  }
}

export const isExpoGo = _isExpoGo;
export const isNotificationsAvailable = Notifications !== null;
export default Notifications;
