import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CacheManager from '../../helpers/cacheManager';
import Logger from '../../helpers/logger';

const USER_STORAGE_KEY = 'user';
const USER_CACHE_KEY = 'current_user';
const USER_CACHE_TTL = 15 * 60 * 1000;

let _cache = null;
let _listeners = [];

function notify(val) {
  _cache = val;
  _listeners.forEach(fn => fn(val));
}

/**
 * Persist the signed-in user for every consumer:
 * - AsyncStorage `user` (legacy MyWorkouts / sessionTeardown)
 * - CacheManager `current_user` (Auth / AppNavigator / Chat / Nutrition)
 */
export async function saveUser(userData) {
  try {
    if (userData) {
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));
      await CacheManager.set(USER_CACHE_KEY, userData, USER_CACHE_TTL);
    } else {
      await AsyncStorage.removeItem(USER_STORAGE_KEY);
    }
    notify(userData || null);
  } catch (e) {
    Logger.error('[useUser] saveUser failed', e);
  }
}

export async function clearUser() {
  try {
    await AsyncStorage.removeItem(USER_STORAGE_KEY);
    notify(null);
  } catch (e) {
    Logger.error('[useUser] clearUser failed', e);
  }
}

/**
 * Resolve user from either storage path (login may have written only one of them).
 */
export async function loadUserFromStorage() {
  try {
    const raw = await AsyncStorage.getItem(USER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) return parsed;
    }
  } catch {}

  try {
    const cached = await CacheManager.get(USER_CACHE_KEY);
    if (cached?.data?.id) {
      // Keep both stores in sync for the next cold start / MyWorkouts mount.
      await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(cached.data)).catch(() => {});
      return cached.data;
    }
  } catch {}

  return null;
}

export function useUser() {
  const [user, setUser] = useState(_cache);

  useEffect(() => {
    _listeners.push(setUser);

    if (_cache === null) {
      loadUserFromStorage().then(u => {
        _cache = u;
        setUser(u);
      });
    } else {
      setUser(_cache);
    }

    return () => {
      _listeners = _listeners.filter(fn => fn !== setUser);
    };
  }, []);

  return user;
}

export function useUserId() {
  const user = useUser();
  return user?.id ?? null;
}

export default useUser;
