import { Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ENV from './env';
import Notifications, { isExpoGo as _isExpoGo } from './expoNotificationsSafe';

// ── Lazy apiClient — avoids circular-dependency crash ────────────────────────
let _apiClient = null;
function getApiClient() {
  if (!_apiClient) {
    _apiClient = require('./apiClient').default;
  }
  return _apiClient;
}

let Device = null;
try {
  Device = require('expo-device');
} catch {}

const PREFS_KEY = '@so7bafit_notif_prefs';
const MUTED_KEY = '@so7bafit_notif_muted_convos';
const PUSH_TOKEN_KEY = '@so7bafit_expo_push_token';
// Android channels — ids must match backend `src/notification/notification-channels.ts`.
// A push referencing an unknown channel falls back to the OS default channel,
// which has DEFAULT importance and therefore never shows a heads-up popup.
const CH_DEFAULT = 'so7bafit_default';
const CH_CHAT = 'so7bafit_chat';
const CH_CAL = 'so7bafit_calendar';
const CH_REM = 'so7bafit_reminders';
const CH_REST = 'so7bafit_rest_timer';

export const DEFAULT_PREFS = {
  enabled: true,
  showPreview: true,
  sound: true,
  vibration: true,
  badge: true,
  backgroundOnly: false,
  groupByConversation: true,
};

let _tapSub = null;
let _handlerSet = false;
const _chatTapHandlers = new Set();
const _calTapHandlers = new Set();
const _remTapHandlers = new Set();
const _reportTapHandlers = new Set();

function isChatPushData(data = {}) {
  return data.type === 'chat_message' || data.type === 'chat' || !!data.conversationId;
}

const NotificationService = {
  get isAvailable() {
    return Notifications !== null;
  },
  get canRemotePush() {
    return !_isExpoGo && Notifications !== null;
  },

  async init() {
    if (!NotificationService.isAvailable) return;
    if (!_handlerSet) {
      Notifications.setNotificationHandler({
        handleNotification: async notification => {
          try {
            const p = await NotificationService.getPrefs();
            if (!p.enabled) {
              return {
                shouldShowBanner: false,
                shouldShowList: false,
                shouldPlaySound: false,
                shouldSetBadge: false,
              };
            }

            const data = notification?.request?.content?.data || {};
            const appActive = AppState.currentState === 'active';

            // Foreground: in-app socket/UI handles chat — suppress duplicate banners
            if (appActive && (p.backgroundOnly || isChatPushData(data))) {
              return {
                shouldShowBanner: false,
                shouldShowList: false,
                shouldPlaySound: false,
                shouldSetBadge: p.badge,
              };
            }

            return {
              shouldShowBanner: true,
              shouldShowList: true,
              shouldPlaySound: p.sound,
              shouldSetBadge: p.badge,
            };
          } catch {
            return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true };
          }
        },
      });
      _handlerSet = true;
    }
    if (Platform.OS === 'android') {
      await NotificationService.ensureAndroidChannels();
    }
    await NotificationService.registerPushTokenWithBackend({ force: true });
    NotificationService.startTokenLifecycleWatchers();
    await NotificationService.syncPrefsFromBackend();
    if (_tapSub) _tapSub.remove();
    _tapSub = Notifications.addNotificationResponseReceivedListener(res => {
      NotificationService._dispatchTapResponse(res);
    });
  },

  /**
   * Channels are the only thing that decides heads-up / lockscreen behaviour on
   * Android 8+. `lockscreenVisibility: PUBLIC` is what makes the message body
   * readable on the lock screen instead of "Contenu masqué".
   * Importance is immutable after creation, so changing it needs a reinstall.
   */
  async ensureAndroidChannels() {
    if (!NotificationService.isAvailable || Platform.OS !== 'android') return;
    const visibility = Notifications.AndroidNotificationVisibility?.PUBLIC;
    const base = { sound: 'default', enableVibrate: true, enableLights: true, showBadge: true, lockscreenVisibility: visibility };
    try {
      await Notifications.setNotificationChannelAsync(CH_DEFAULT, { ...base, name: 'General', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250], lightColor: '#2563eb' });
      await Notifications.setNotificationChannelAsync(CH_CHAT, { ...base, name: 'Chat Messages', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 250, 150, 250], lightColor: '#2563eb' });
      await Notifications.setNotificationChannelAsync(CH_CAL, { ...base, name: 'Calendar Events', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 200, 100, 200], lightColor: '#10b981' });
      await Notifications.setNotificationChannelAsync(CH_REM, { ...base, name: 'Reminders', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 300, 150, 300], lightColor: '#f59e0b' });
      await Notifications.setNotificationChannelAsync(CH_REST, { ...base, name: 'Rest Timer', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 250, 250, 250], lightColor: '#2563eb' });
      // Legacy channel id used by older RestTimerCard builds
      await Notifications.setNotificationChannelAsync('rest-timer', { ...base, name: 'Rest Timer', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 250, 250, 250], lightColor: '#2563eb' });
    } catch (e) {
      console.error('ensureAndroidChannels error:', e);
    }
  },

  _dispatchTapResponse(res) {
    const data = res?.notification?.request?.content?.data || {};
    if (data.conversationId) {
      _chatTapHandlers.forEach(cb => {
        try {
          cb(data.conversationId, data);
        } catch {}
      });
    }
    // 'calendar' comes from locally scheduled items, 'calendar_item' from the server.
    if (data.type === 'calendar' || data.type === 'calendar_item') {
      _calTapHandlers.forEach(cb => {
        try {
          cb(data);
        } catch {}
      });
    }
    if (data.type === 'reminder') {
      _remTapHandlers.forEach(cb => {
        try {
          cb(data);
        } catch {}
      });
    }
    if (String(data.type || '').startsWith('weekly_report')) {
      _reportTapHandlers.forEach(cb => {
        try {
          cb(data);
        } catch {}
      });
    }
    return data;
  },

  /**
   * Cold-start: the response that launched the app arrives before listeners attach.
   * Call once after tap handlers are registered (e.g. AppNavigator mount).
   */
  async consumeLastNotificationResponse() {
    if (!NotificationService.isAvailable) return null;
    try {
      const res = await Notifications.getLastNotificationResponseAsync?.();
      if (!res) return null;
      const data = NotificationService._dispatchTapResponse(res);
      try {
        await Notifications.clearLastNotificationResponseAsync?.();
      } catch {}
      return data;
    } catch {
      return null;
    }
  },

  onNotificationTap(cb) {
    if (typeof cb !== 'function') return () => {};
    _chatTapHandlers.add(cb);
    return () => _chatTapHandlers.delete(cb);
  },
  onCalendarNotificationTap(cb) {
    if (typeof cb !== 'function') return () => {};
    _calTapHandlers.add(cb);
    return () => _calTapHandlers.delete(cb);
  },
  onWeeklyReportNotificationTap(cb) {
    if (typeof cb !== 'function') return () => {};
    _reportTapHandlers.add(cb);
    return () => _reportTapHandlers.delete(cb);
  },
  onReminderNotificationTap(cb) {
    if (typeof cb !== 'function') return () => {};
    _remTapHandlers.add(cb);
    return () => _remTapHandlers.delete(cb);
  },

  // ── Token ──────────────────────────────────────────────────────────────────
  async getExpoPushToken() {
    if (!NotificationService.canRemotePush || !Device?.isDevice) return null;
    try {
      const opts = ENV.EXPO_PROJECT_ID ? { projectId: ENV.EXPO_PROJECT_ID } : undefined;
      return (await Notifications.getExpoPushTokenAsync(opts))?.data || null;
    } catch (e) {
      console.error('getExpoPushToken error:', e);
      return null;
    }
  },

  /**
   * Register (or re-register) the Expo push token with the backend.
   * Always POSTs unless `force` is false AND the same token is already stored
   * locally — use force on resume so a lost DB token is restored.
   */
  async registerPushTokenWithBackend({ force = true } = {}) {
    if (!NotificationService.canRemotePush || !Device?.isDevice) return null;
    try {
      if (!(await NotificationService.requestPermissions())) return null;
      const tok = await NotificationService.getExpoPushToken();
      if (!tok) return null;
      const saved = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
      if (!force && saved === tok) return tok;
      await getApiClient().post('/notifications/register-token', { token: tok });
      await AsyncStorage.setItem(PUSH_TOKEN_KEY, tok);
      return tok;
    } catch (e) {
      console.error('registerPushToken error:', e);
      return null;
    }
  },

  async unregisterPushTokenWithBackend() {
    try {
      const tok = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
      if (!tok) return;
      await getApiClient().delete('/notifications/register-token', {
        data: { token: tok },
      });
      await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    } catch {}
  },

  _pushTokenSub: null,
  _appStateSub: null,

  /** Keep token fresh when OS rotates it or the app returns to foreground. */
  startTokenLifecycleWatchers() {
    if (!NotificationService.canRemotePush) return;

    try {
      if (NotificationService._pushTokenSub?.remove) NotificationService._pushTokenSub.remove();
      if (typeof Notifications?.addPushTokenListener === 'function') {
        NotificationService._pushTokenSub = Notifications.addPushTokenListener(() => {
          NotificationService.registerPushTokenWithBackend({ force: true }).catch(() => {});
        });
      }
    } catch {}

    try {
      if (NotificationService._appStateSub?.remove) NotificationService._appStateSub.remove();
      NotificationService._appStateSub = AppState.addEventListener('change', state => {
        if (state === 'active') {
          NotificationService.registerPushTokenWithBackend({ force: true }).catch(() => {});
        }
      });
    } catch {}
  },

  // ── Prefs sync ─────────────────────────────────────────────────────────────
  async syncPrefsFromBackend() {
    try {
      const { data } = await getApiClient().get('/chat/me/settings');
      const next = { ...DEFAULT_PREFS, enabled: data?.notificationsEnabled ?? DEFAULT_PREFS.enabled, showPreview: data?.showPreview ?? DEFAULT_PREFS.showPreview, sound: data?.sound ?? DEFAULT_PREFS.sound, vibration: data?.vibration ?? DEFAULT_PREFS.vibration, badge: data?.badge ?? DEFAULT_PREFS.badge, backgroundOnly: data?.backgroundOnly ?? DEFAULT_PREFS.backgroundOnly, groupByConversation: data?.groupByConversation ?? DEFAULT_PREFS.groupByConversation };
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    } catch {
      return NotificationService.getPrefs();
    }
  },

  async savePrefsAndSync(prefs) {
    try {
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
      await getApiClient().put('/chat/me/settings', { notificationsEnabled: prefs.enabled, showPreview: prefs.showPreview, sound: prefs.sound, vibration: prefs.vibration, badge: prefs.badge, backgroundOnly: prefs.backgroundOnly, groupByConversation: prefs.groupByConversation });
      return prefs;
    } catch {
      return prefs;
    }
  },

  // ── Permissions ────────────────────────────────────────────────────────────
  async requestPermissions() {
    if (!NotificationService.isAvailable || !Device?.isDevice) return false;
    try {
      const { status: ex } = await Notifications.getPermissionsAsync();
      if (ex === 'granted') return true;
      const { status } = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
      return status === 'granted';
    } catch {
      return false;
    }
  },

  async hasPermission() {
    if (!NotificationService.isAvailable) return false;
    try {
      return (await Notifications.getPermissionsAsync()).status === 'granted';
    } catch {
      return false;
    }
  },

  // ── Local prefs ────────────────────────────────────────────────────────────
  async getPrefs() {
    try {
      const r = await AsyncStorage.getItem(PREFS_KEY);
      return r ? { ...DEFAULT_PREFS, ...JSON.parse(r) } : { ...DEFAULT_PREFS };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  },
  async savePrefs(prefs) {
    try {
      await NotificationService.savePrefsAndSync(prefs);
    } catch {}
  },

  // ── Muted convos ───────────────────────────────────────────────────────────
  async getMutedConvos() {
    try {
      const r = await AsyncStorage.getItem(MUTED_KEY);
      return r ? JSON.parse(r) : [];
    } catch {
      return [];
    }
  },
  async muteConversation(id) {
    const m = await NotificationService.getMutedConvos();
    if (!m.includes(id)) await AsyncStorage.setItem(MUTED_KEY, JSON.stringify([...m, id]));
  },
  async unmuteConversation(id) {
    const m = await NotificationService.getMutedConvos();
    await AsyncStorage.setItem(MUTED_KEY, JSON.stringify(m.filter(x => x !== id)));
  },
  async isConvoMuted(id) {
    return (await NotificationService.getMutedConvos()).includes(id);
  },

  // ── Chat message ───────────────────────────────────────────────────────────
  async handleIncomingMessage(message, myUserId) {
    if (!NotificationService.isAvailable || !message) return;
    if ((message?.sender?.id ?? message?.senderId) === myUserId) return;

    // Foreground: chat UI + badge update via socket — no local duplicate
    if (AppState.currentState === 'active') return;

    try {
      const p = await NotificationService.getPrefs();
      if (!p.enabled) return;
      const convoId = message?.conversation?.id;
      if (convoId && (await NotificationService.isConvoMuted(convoId))) return;

      // Background (JS still alive): local heads-up. Force-stopped apps only get
      // Expo→FCM/APNs (needs google-services.json + Expo FCM credentials).
      // Android `tag` collapses local+remote for the same conversation.
      const hasRemoteToken = !!(await AsyncStorage.getItem(PUSH_TOKEN_KEY));
      if (!hasRemoteToken) {
        NotificationService.registerPushTokenWithBackend({ force: true }).catch(() => {});
      }

      const name = message?.sender?.name || message?.sender?.email || 'Someone';
      let body = 'New message';
      if (p.showPreview) {
        if (message?.messageType === 'text') body = message?.content || '';
        else if (message?.messageType === 'image') body = 'Photo';
        else if (message?.messageType === 'video') body = 'Video';
        else if (message?.messageType === 'file') body = 'File';
        else if (message?.messageType === 'voice') body = 'Voice message';
      }
      const messageId = message?.id || message?.tempId || String(Date.now());
      const content = {
        title: name,
        body,
        sound: p.sound ? 'default' : undefined,
        data: {
          conversationId: convoId,
          senderId: message?.sender?.id,
          messageId,
          type: 'chat_message',
        },
      };
      if (Platform.OS === 'android') {
        content.channelId = CH_CHAT;
        content.vibrate = p.vibration ? [0, 250, 150, 250] : [];
        content.priority = 'high';
        content.autoDismiss = true;
        content.tag = `chat_${convoId || 'general'}`;
      }
      await Notifications.scheduleNotificationAsync({
        identifier: `chat-local-${convoId || messageId}`,
        content,
        trigger: null,
      });
    } catch (e) {
      console.error('handleIncomingMessage error:', e);
    }
  },

  // ── Calendar event local notification ─────────────────────────────────────
  // Schedules a local push at item.startTime. Works background + killed.
  // params: { id: string, title: string, date: Date, body?: string }
  async scheduleCalendarNotification({ id, title, date, body = '' }) {
    if (!NotificationService.isAvailable || !date || date <= new Date()) return;

    try {
      const granted = await NotificationService.requestPermissions();
      if (!granted) return;

      const p = await NotificationService.getPrefs();
      if (!p.enabled) return;

      if (Platform.OS === 'android') {
        await NotificationService.ensureAndroidChannels();
      }

      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {}

      const content = {
        title,
        body: body || title,
        sound: p.sound ? 'default' : undefined,
        data: { id, type: 'calendar', itemId: id },
      };

      if (Platform.OS === 'android') {
        content.channelId = CH_CAL;
        content.vibrate = p.vibration ? [0, 200, 100, 200] : [];
        content.priority = 'high';
        content.tag = `calendar_${id}`;
      }

      const dateType = Notifications.SchedulableTriggerInputTypes?.DATE;
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content,
        trigger: dateType ? { type: dateType, date } : { date },
      });
    } catch (e) {
      console.error('scheduleCalendarNotification error:', e);
    }
  },

  async cancelCalendarNotification(id) {
    if (!NotificationService.isAvailable || !id) return;
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {}
  },

  async scheduleReminderNotification({ id, title, body = '', date }) {
    if (!NotificationService.isAvailable || !date || date <= new Date()) return;

    try {
      const p = await NotificationService.getPrefs();
      if (!p.enabled) return;

      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {}

      const content = {
        title,
        body: body || title,
        sound: p.sound ? 'default' : undefined,
        data: { id, type: 'reminder' },
      };

      if (Platform.OS === 'android') {
        content.channelId = CH_REM;
        content.vibrate = p.vibration ? [0, 300, 150, 300] : [];
        content.priority = 'max';
        content.sticky = false;
        content.autoDismiss = true;
      }

      const dateType = Notifications.SchedulableTriggerInputTypes?.DATE;
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content,
        trigger: dateType ? { type: dateType, date } : { date },
      });
    } catch (e) {
      console.error('scheduleReminderNotification error:', e);
    }
  },

  async cancelReminderNotification(id) {
    if (!NotificationService.isAvailable || !id) return;
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {}
  },

  /**
   * Rest-between-sets timer. Uses an absolute DATE trigger so the OS still fires
   * when the app is backgrounded, in another app, or the JS interval is frozen.
   */
  async scheduleRestTimerNotification({ id = 'rest-timer-done', title, body, endsAt }) {
    if (!NotificationService.isAvailable || !endsAt) return null;
    const when = endsAt instanceof Date ? endsAt : new Date(endsAt);
    if (!(when instanceof Date) || Number.isNaN(when.getTime()) || when <= new Date()) return null;

    try {
      const granted = await NotificationService.requestPermissions();
      if (!granted) return null;

      const p = await NotificationService.getPrefs();
      if (!p.enabled) return null;

      if (Platform.OS === 'android') {
        await NotificationService.ensureAndroidChannels();
      }

      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {}

      const content = {
        title: title || 'Rest time is over!',
        body: body || 'Time to train again.',
        sound: p.sound ? 'default' : undefined,
        data: { type: 'rest_timer', id },
      };

      if (Platform.OS === 'android') {
        content.channelId = CH_REST;
        content.vibrate = p.vibration ? [0, 250, 250, 250] : [];
        content.priority = 'max';
        content.tag = 'rest_timer';
      }

      const dateType = Notifications.SchedulableTriggerInputTypes?.DATE;
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content,
        trigger: dateType ? { type: dateType, date: when, channelId: CH_REST } : { date: when },
      });
      return id;
    } catch (e) {
      console.error('scheduleRestTimerNotification error:', e);
      return null;
    }
  },

  async cancelRestTimerNotification(id = 'rest-timer-done') {
    if (!NotificationService.isAvailable || !id) return;
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {}
  },

  // ── Badge ──────────────────────────────────────────────────────────────────
  async updateBadge(n) {
    if (!NotificationService.isAvailable) return;
    try {
      const p = await NotificationService.getPrefs();
      await Notifications.setBadgeCountAsync(p.badge ? Math.max(0, n || 0) : 0);
    } catch {}
  },
  async clearBadge() {
    if (!NotificationService.isAvailable) return;
    try {
      await Notifications.setBadgeCountAsync(0);
    } catch {}
  },

  // ── Dismiss ────────────────────────────────────────────────────────────────
  async dismissConversation(convoId) {
    if (!NotificationService.isAvailable) return;
    try {
      const list = await Notifications.getPresentedNotificationsAsync();
      for (const n of list) {
        if (n.request.content.data?.conversationId === convoId) await Notifications.dismissNotificationAsync(n.request.identifier);
      }
    } catch {}
  },
  async dismissAll() {
    if (!NotificationService.isAvailable) return;
    try {
      await Notifications.dismissAllNotificationsAsync();
      await NotificationService.clearBadge();
    } catch {}
  },

  destroy() {
    // Keep global tap listener alive for AppNavigator; only clear transient handlers if needed.
    // Full teardown is logout via destroyAll().
  },

  destroyAll() {
    if (_tapSub) {
      _tapSub.remove();
      _tapSub = null;
    }
    if (NotificationService._pushTokenSub?.remove) {
      NotificationService._pushTokenSub.remove();
      NotificationService._pushTokenSub = null;
    }
    if (NotificationService._appStateSub?.remove) {
      NotificationService._appStateSub.remove();
      NotificationService._appStateSub = null;
    }
    _chatTapHandlers.clear();
    _calTapHandlers.clear();
    _remTapHandlers.clear();
    _reportTapHandlers.clear();
  },
};

export default NotificationService;
