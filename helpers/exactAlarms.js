import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// modules/exact-alarms. Missing in Expo Go and on iOS, where nothing has to be allowed.
const native = Platform.OS === 'android' ? requireOptionalNativeModule('ExactAlarms') : null;

/** Since Android 13 the user has to allow "Alarms & reminders", or the system may ring up to an hour late. */
export function exactAlarmsAllowed() {
  try {
    return native ? native.isAllowed() : true;
  } catch {
    return true;
  }
}

export function openExactAlarmSettings() {
  try {
    native?.openSettings();
  } catch {}
}
