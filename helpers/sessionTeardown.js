import AsyncStorage from '@react-native-async-storage/async-storage';
import SecureStore from './secureStore';
import CacheManager from './cacheManager';
import NotificationService from './NotificationService';
import { stopLiveData } from './liveData';
import { clearUser } from '../screens/workouts/useUser';
import UserStorage from './userStorage';
import Logger from './logger';
import { forgetCurrentUser } from './currentUser';
import { forgetNutrition } from '../screens/nutrition/nutritionStore';

const TENANT_KEY = '@so7bafit_tenant_branding_v1';

const SESSION_PREF_KEYS = [
  '@active_tab',
  '@so7bafit_notif_prefs',
  'user',
];

let _teardownInFlight = false;

/**
 * Single session end path for logout, 401 force-logout, and tenant clear.
 * Order: server logout → live data → this phone's notifications → tokens → caches.
 */
export async function sessionTeardown({
  clearTenant = false,
  serverLogout = true,
  accountDeleted = false,
} = {}) {
  if (_teardownInFlight) return;
  _teardownInFlight = true;

  try {
    if (serverLogout) {
      try {
        // Lazy import avoids circular dependency with apiClient.
        const apiClient = (await import('./apiClient')).default;
        await apiClient.post('/auth/logout', {}, { silentErrors: true });
      } catch (e) {
        Logger.warn('Server logout skipped', e?.message || e);
      }
    }

    stopLiveData();
    await NotificationService.endSession().catch(e => Logger.warn('endSession', e?.message));

    await SecureStore.clearTokens();
    forgetCurrentUser();
    forgetNutrition();
    await CacheManager.invalidateAll();
    await UserStorage.clearOnSignOut({ everything: accountDeleted }).catch(() => {});
    await clearUser();

    const keys = [...SESSION_PREF_KEYS];
    if (clearTenant) keys.push(TENANT_KEY);

    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const scopedTabs = allKeys.filter(k => k.startsWith('@active_tab') || k.startsWith('mw.plan.cache') || k.startsWith('mw.selected.day'));
      await AsyncStorage.multiRemove([...new Set([...keys, ...scopedTabs])]);
    } catch {}

    CacheManager.clearScope?.();
  } finally {
    _teardownInFlight = false;
  }
}

export default sessionTeardown;
