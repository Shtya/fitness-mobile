import AsyncStorage from '@react-native-async-storage/async-storage';
import Logger from './logger';

const PREFIX = '@so7bafit_cache_';
const DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes

let _scope = '';

const CacheManager = {
  /**
   * Scope cache keys by tenant/user so logout / tenant switch cannot leak data.
   * Call with ids after auth; call clearScope() on teardown.
   */
  setScope(tenantId, userId) {
    const parts = [tenantId, userId].filter(v => v != null && String(v).length > 0);
    _scope = parts.join(':');
  },

  clearScope() {
    _scope = '';
  },

  getScope() {
    return _scope;
  },

  buildKey(key) {
    if (_scope) return `${PREFIX}${_scope}:${key}`;
    return PREFIX + key;
  },

  async set(key, data, ttlMs = DEFAULT_TTL) {
    try {
      const now = Date.now();

      const entry = {
        data,
        cachedAt: now,
        expiresAt: now + ttlMs,
      };

      await AsyncStorage.setItem(this.buildKey(key), JSON.stringify(entry));
      return true;
    } catch (e) {
      Logger.warn('CacheManager.set failed', e);
      return false;
    }
  },

  async get(key) {
    try {
      const raw = await AsyncStorage.getItem(this.buildKey(key));

      if (!raw) {
        return {
          data: null,
          stale: false,
          miss: true,
          cachedAt: null,
          expiresAt: null,
        };
      }

      const entry = JSON.parse(raw);

      if (!entry || typeof entry !== 'object') {
        return {
          data: null,
          stale: true,
          miss: true,
          cachedAt: null,
          expiresAt: null,
        };
      }

      const stale = Date.now() > (entry.expiresAt || 0);

      return {
        data: entry.data ?? null,
        stale,
        miss: false,
        cachedAt: entry.cachedAt ?? null,
        expiresAt: entry.expiresAt ?? null,
      };
    } catch (e) {
      Logger.warn('CacheManager.get failed', e);
      return {
        data: null,
        stale: true,
        miss: true,
        cachedAt: null,
        expiresAt: null,
      };
    }
  },

  async invalidate(key) {
    try {
      await AsyncStorage.removeItem(this.buildKey(key));
      return true;
    } catch (e) {
      Logger.warn('CacheManager.invalidate failed', e);
      return false;
    }
  },

  async remove(key) {
    try {
      await AsyncStorage.removeItem(this.buildKey(key));
      return true;
    } catch (e) {
      Logger.warn('CacheManager.remove failed', e);
      return false;
    }
  },

  async invalidateAll() {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter(k => k.startsWith(PREFIX));

      if (cacheKeys.length > 0) {
        await AsyncStorage.multiRemove(cacheKeys);
      }

      return true;
    } catch (e) {
      Logger.warn('CacheManager.invalidateAll failed', e);
      return false;
    }
  },
};

export default CacheManager;
