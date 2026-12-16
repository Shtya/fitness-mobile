import axios from 'axios';
import NetInfo from '@react-native-community/netinfo';
import ENV from './env';
import SecureStore from './secureStore';
import CacheManager from './cacheManager';
import Logger from './logger';
import { describeRequestError } from './requestError';

import { createRef } from 'react';
import { router } from 'expo-router';

export const navigationRef = createRef();

function resetToAuth() {
  try {
    router.replace('/TenantDiscoveryScreen');
  } catch {}
}

let _isRefreshing = false;
let _pendingQueue = [];

function processQueue(error, newToken = null) {
  _pendingQueue.forEach(p => (error ? p.reject(error) : p.resolve(newToken)));
  _pendingQueue = [];
}

const SKIP_REFRESH_URLS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/discover-tenant',
];
const PUBLIC_URL_PREFIXES = ['/public/'];
const DEFAULT_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

let _logoutInFlight = false;
let _tenantCacheIdentity = '';

function isAuthEndpoint(url = '') {
  const normalized = String(url || '').toLowerCase();
  return SKIP_REFRESH_URLS.some(path => normalized.includes(path));
}

function isPublicEndpoint(url = '') {
  const normalized = String(url || '').toLowerCase();
  return PUBLIC_URL_PREFIXES.some(path => normalized.includes(path));
}

async function forceLogout(reason) {
  if (_logoutInFlight) return;
  _logoutInFlight = true;
  try {
    Logger.warn(reason || 'Session ended — redirecting to auth');
    _isRefreshing = false;
    _pendingQueue = [];
    // Lazy require avoids circular import with NotificationService → apiClient.
    const { sessionTeardown } = require('./sessionTeardown');
    await sessionTeardown({ serverLogout: false });
    resetToAuth();
  } finally {
    _logoutInFlight = false;
  }
}

function shouldUseCache(config = {}) {
  const method = String(config.method || 'get').toLowerCase();
  return !!config.cache && method === 'get' && !isAuthEndpoint(config.url);
}

function safeStringify(value) {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return String(value ?? '');
  }
}

function buildCacheKey(config = {}) {
  if (config.cacheKey) {
    return String(config.cacheKey);
  }

  const method = String(config.method || 'get').toUpperCase();
  const url = String(config.url || '');
  const params = safeStringify(config.params);
  const data = safeStringify(config.data);
  const tenant = _tenantCacheIdentity || 'no-tenant';
  const scope = CacheManager.getScope?.() || 'no-scope';

  return `${tenant}:${scope}:${method}:${url}:params=${params}:data=${data}`;
}

function makeCachedAxiosResponse(config, cachedData, stale = false) {
  const cachedPayload = cachedData?.data ?? {};

  return {
    data: cachedPayload?.data ?? null,
    status: cachedPayload?.status ?? 200,
    statusText: cachedPayload?.statusText ?? 'OK',
    headers: {
      ...(cachedPayload?.headers || {}),
      'x-cache': stale ? 'STALE' : 'HIT',
    },
    config,
    request: null,
    cached: true,
    stale,
    cachedAt: cachedData?.cachedAt ?? null,
  };
}

const apiClient = axios.create({
  baseURL: ENV.BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * مهم:
 * شلنا offline reject من هنا
 * لأن ده كان بيمنع fallback للكاش
 */
apiClient.interceptors.request.use(
  async config => {
    const { accessToken } = await SecureStore.getTokens();

    if (!config.headers) {
      config.headers = {};
    }

    // Never attach Bearer to public endpoints — avoids 401 → refresh noise on branding.
    if (accessToken && !isPublicEndpoint(config.url)) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    try {
      const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
      const raw = await AsyncStorage.getItem('@so7bafit_tenant_branding_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.tenant?.id) config.headers['X-Tenant-Id'] = parsed.tenant.id;
        if (parsed?.tenant?.slug) config.headers['X-Tenant-Slug'] = parsed.tenant.slug;
        _tenantCacheIdentity = String(parsed?.tenant?.id || parsed?.tenant?.slug || '');
      } else {
        _tenantCacheIdentity = '';
      }
    } catch {}

    Logger.info(`→ ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  },
  error => Promise.reject(error),
);

apiClient.interceptors.response.use(
  response => {
    Logger.info(`← ${response.status} ${response.config.url}`);
    return response;
  },
  async error => {
    if (error._offline) {
      return Promise.reject(error);
    }

    const original = error.config;
    const url = (original?.url || '').toLowerCase();
    const authEndpoint = SKIP_REFRESH_URLS.some(p => url.includes(p));

    // Public routes should not trigger session refresh / logout.
    if (error.response?.status === 401 && isPublicEndpoint(url)) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !original?._retry && !authEndpoint) {
      if (_isRefreshing) {
        return new Promise((resolve, reject) => {
          _pendingQueue.push({ resolve, reject });
        }).then(newToken => {
          if (!original.headers) {
            original.headers = {};
          }

          original.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(original);
        });
      }

      original._retry = true;
      _isRefreshing = true;

      try {
        const { refreshToken } = await SecureStore.getTokens();

        if (!refreshToken) {
          processQueue(new Error('No refresh token available'), null);
          await forceLogout('No refresh token — ending session');
          return Promise.reject(error);
        }

        const { data } = await apiClient.post('/auth/refresh', { refreshToken });

        const newAccess = data?.accessToken;
        const newRefresh = data?.refreshToken || refreshToken;

        if (!newAccess) {
          throw new Error('Refresh response missing accessToken');
        }

        const saved = await SecureStore.saveTokens(newAccess, newRefresh);

        if (!saved) {
          throw new Error('Failed to persist refreshed tokens');
        }

        processQueue(null, newAccess);

        if (!original.headers) {
          original.headers = {};
        }

        original.headers.Authorization = `Bearer ${newAccess}`;
        return apiClient(original);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // The network dropped in between: the session is still good, the next request renews it.
        if (refreshError?.isAxiosError && !refreshError.response) return Promise.reject(refreshError);
        await forceLogout('Token refresh failed — ending session');
        return Promise.reject(refreshError);
      } finally {
        _isRefreshing = false;
      }
    }

    // Callers that handle a failure themselves opt out of the console noise.
    // Being offline, or a 4xx the screen already explains, is not a fault in the app.
    const log = !original?.silentErrors && error.response?.status >= 500 ? Logger.error : Logger.warn;

    // Development builds name the full address: which server was asked is often the whole answer.
    const detail = ENV.IS_DEV ? describeRequestError(error) : null;
    if (!error.response) {
      const reason = error.message || error.code || 'Network Error';
      log(
        `API network ${original?.method?.toUpperCase() || 'REQ'} ${original?.url || ''}`.trim(),
        reason,
        ...(detail ? [detail.url] : []),
      );
    } else {
      // Never log full response bodies in production (may include PII).
      log(`API ${error.response.status} ${original?.url || ''}`, ...(detail ? [detail.url, detail.body] : []));
    }
    return Promise.reject(error);
  },
);

const originalRequest = apiClient.request.bind(apiClient);

apiClient.request = async function requestWithCache(config = {}) {
  const useCache = shouldUseCache(config);

  if (!useCache) {
    return originalRequest(config);
  }

  const cacheKey = buildCacheKey(config);
  const cacheTTL = Number(config.cacheTTL || DEFAULT_CACHE_TTL);

  const net = await NetInfo.fetch();
  const isOnline = !!net.isConnected;

  const cachedEntry = await CacheManager.get(cacheKey);

  // 1) fresh cache
  if (!cachedEntry.miss && !cachedEntry.stale) {
    Logger.info(`⚡ Cache HIT ${config.url}`);
    return makeCachedAxiosResponse(config, cachedEntry, false);
  }

  // 2) offline fallback
  if (!isOnline && !cachedEntry.miss) {
    Logger.info(`📦 Offline cache fallback ${config.url}`);
    return makeCachedAxiosResponse(config, cachedEntry, true);
  }

  // 3) no internet + no cache
  if (!isOnline && cachedEntry.miss) {
    const offlineError = new Error('No internet connection and no cached data');
    offlineError._offline = true;
    throw offlineError;
  }

  try {
    const response = await originalRequest(config);

    await CacheManager.set(
      cacheKey,
      {
        data: response.data,
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      },
      cacheTTL,
    );

    return response;
  } catch (error) {
    // 4) network/server error fallback to stale cache
    if (!cachedEntry.miss) {
      Logger.info(`🛟 Stale cache fallback after error ${config.url}`);
      return makeCachedAxiosResponse(config, cachedEntry, true);
    }

    throw error;
  }
};

// override methods so everything passes through requestWithCache
apiClient.get = function get(url, config = {}) {
  return apiClient.request({
    ...config,
    method: 'get',
    url,
  });
};

apiClient.delete = function del(url, config = {}) {
  return apiClient.request({
    ...config,
    method: 'delete',
    url,
  });
};

apiClient.post = function post(url, data, config = {}) {
  return apiClient.request({
    ...config,
    method: 'post',
    url,
    data,
  });
};

apiClient.put = function put(url, data, config = {}) {
  return apiClient.request({
    ...config,
    method: 'put',
    url,
    data,
  });
};

apiClient.patch = function patch(url, data, config = {}) {
  return apiClient.request({
    ...config,
    method: 'patch',
    url,
    data,
  });
};

export default apiClient;