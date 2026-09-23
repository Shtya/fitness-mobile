import AsyncStorage from '@react-native-async-storage/async-storage';
import SecureStore from './secureStore';
import CacheManager from './cacheManager';
import NotificationService from './NotificationService';
import { forceDisconnectChatSocket } from './chatSocket';
import { forceDisconnectNotificationSocket } from './notificationSocket';
import { clearUser } from '../screens/workouts/useUser';
import Logger from './logger';

const TENANT_KEY = '@so7bafit_tenant_branding_v1';

const SESSION_PREF_KEYS = [
  '@active_tab',
  '@so7bafit_expo_push_token',
  '@so7bafit_notif_prefs',
  '@so7bafit_notif_muted_convos',
  'user',
];

let _teardownInFlight = false;

/**
 * Single session end path for logout, 401 force-logout, and tenant clear.
 * Order: server logout → unregister push (needs token) → sockets → tokens → caches.
 */
export async function sessionTeardown({
  clearTenant = false,
  unregisterPush = true,
  serverLogout = true,
} = {}) {
  if (_teardownInFlight) return;
  _teardownInFlight = true;

  try {
    if (serverLogout) {
      try {
        // Lazy import avoids circular dependency with apiClient.
        const apiClient = (await import('./apiClient')).default;
        await apiClient.post('/auth/logout', null, { silentErrors: true });
      } catch (e) {
        Logger.warn('Server logout skipped', e?.message || e);
      }
    }

    if (unregisterPush) {
      try {
        await NotificationService.unregisterPushTokenWithBackend();
      } catch {}
    }

    forceDisconnectChatSocket();
    forceDisconnectNotificationSocket();
    try {
      await NotificationService.cancelRestTimerNotification();
    } catch {}
    NotificationService.destroyAll();

    try {
      await NotificationService.clearBadge();
    } catch {}

    await SecureStore.clearTokens();
    await CacheManager.invalidateAll();
    await clearUser();

    const keys = [...SESSION_PREF_KEYS];
    if (clearTenant) keys.push(TENANT_KEY);

    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const scopedTabs = allKeys.filter(k => k.startsWith('@active_tab'));
      await AsyncStorage.multiRemove([...new Set([...keys, ...scopedTabs])]);
    } catch {}

    CacheManager.clearScope?.();
  } finally {
    _teardownInFlight = false;
  }
}

export default sessionTeardown;
