import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import notificationApi from '../helpers/notificationApi';
import CacheManager from '../helpers/cacheManager';
import {
  connectNotificationSocket,
  disconnectNotificationSocket,
  forceDisconnectNotificationSocket,
} from '../helpers/notificationSocket';

const NotificationContext = createContext(null);

const INBOX_CACHE_KEY = 'notifications_inbox_v1';
const INBOX_CACHE_TTL = 5 * 60 * 1000;

function normalizeList(payload) {
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.data?.items)) return payload.data.items;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload)) return payload;
  return [];
}

function normalizeCount(payload, fallbackList = []) {
  if (typeof payload?.count === 'number') return payload.count;
  if (typeof payload?.data?.count === 'number') return payload.data.count;
  return fallbackList.filter(n => !n.isRead).length;
}

export function NotificationProviderState({ children }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const socketRef = useRef(null);
  const seenIdsRef = useRef(new Set());

  const loadNotifications = useCallback(async (pageNum = 1, append = false) => {
    try {
      if (!append) setLoading(true);
      const { data } = await notificationApi.getNotifications({ page: pageNum, limit: pageSize });
      const items = normalizeList(data);
      items.forEach(n => {
        if (n?.id != null) seenIdsRef.current.add(n.id);
      });

      setNotifications(prev => {
        if (!append) return items;
        const existing = new Set(prev.map(n => n.id));
        return [...prev, ...items.filter(n => !existing.has(n.id))];
      });
      setPage(pageNum);
      setHasMore(items.length >= pageSize);
      if (!append) CacheManager.set(INBOX_CACHE_KEY, items, INBOX_CACHE_TTL);
      return items;
    } catch (error) {
      console.log('loadNotifications error', error);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUnreadCount = useCallback(async () => {
    try {
      const { data } = await notificationApi.getUnreadCount();
      setUnreadCount(normalizeCount(data));
    } catch (error) {
      console.log('loadUnreadCount error', error);
    }
  }, []);

  const refresh = useCallback(async () => {
    seenIdsRef.current = new Set();
    await Promise.all([loadNotifications(1, false), loadUnreadCount()]);
  }, [loadNotifications, loadUnreadCount]);

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    await loadNotifications(page + 1, true);
  }, [loading, hasMore, page, loadNotifications]);

  const prependFromSocket = useCallback(n => {
    if (!n) return;
    if (n.id != null && seenIdsRef.current.has(n.id)) return;
    if (n.id != null) seenIdsRef.current.add(n.id);

    setNotifications(prev => [n, ...prev].slice(0, Math.max(200, pageSize * 5)));
    if (!n.isRead) {
      setUnreadCount(c => c + 1);
    }
  }, []);

  const markOneRead = useCallback(async id => {
    try {
      await notificationApi.markRead(id);
      setNotifications(prev => prev.map(item => (item.id === id ? { ...item, isRead: true } : item)));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.log('markOneRead error', error);
    }
  }, []);

  const markAll = useCallback(async () => {
    try {
      await notificationApi.markAllRead();
      setNotifications(prev => prev.map(item => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (error) {
      console.log('markAll error', error);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      const cached = await CacheManager.get(INBOX_CACHE_KEY);
      if (mounted && Array.isArray(cached?.data) && cached.data.length) {
        setNotifications(prev => (prev.length ? prev : cached.data));
        setUnreadCount(prev => prev || cached.data.filter(n => !n.isRead).length);
      }

      await refresh();
      if (!mounted) return;

      const s = await connectNotificationSocket();
      if (!mounted) {
        if (s) disconnectNotificationSocket();
        return;
      }
      if (!s) return;

      const onNotification = payload => {
        prependFromSocket(payload);
      };
      const onConnect = () => {
        loadUnreadCount();
      };

      s.on('notification', onNotification);
      s.on('connect', onConnect);
      socketRef.current = s;
      socketRef.current._inboxCleanup = () => {
        s.off('notification', onNotification);
        s.off('connect', onConnect);
      };
    })();

    return () => {
      mounted = false;
      try {
        socketRef.current?._inboxCleanup?.();
      } catch {}
      socketRef.current = null;
      disconnectNotificationSocket();
    };
  }, [refresh, prependFromSocket, loadUnreadCount]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      hasMore,
      loadNotifications: refresh,
      loadMore,
      loadUnreadCount,
      markOneRead,
      markAll,
      refresh,
      forceDisconnect: forceDisconnectNotificationSocket,
    }),
    [
      notifications,
      unreadCount,
      loading,
      hasMore,
      refresh,
      loadMore,
      loadUnreadCount,
      markOneRead,
      markAll,
    ],
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotificationsState() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotificationsState must be used within NotificationProviderState');
  return ctx;
}
