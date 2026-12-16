// helpers/NotificationService.js
//
// The phone's side of notifications: permission, Android channels, the push token, what is shown
// while the app is open, and what a tap opens. The alarms themselves are planned in alarms.js.
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import ENV from './env';
import Notifications, { isExpoGo } from './expoNotificationsSafe';
import Logger from './logger';
import { getLocale, translateIn } from './i18n';
import { UI } from './theme';
import { getPrefs, getReminderSettings, isMuted } from './prefsStore';

let Device = null;
try {
  Device = require('expo-device');
} catch {}

// Loaded late: apiClient ends the session through this file.
const api = () => require('./apiClient').default;

const TOKEN_KEY = '@so7bafit_expo_push_token';
/** Tokens of signed-out accounts the server could not be told about yet. */
const FORGET_KEY = '@so7bafit_push_tokens_to_forget';
const DAY = 24 * 60 * 60 * 1000;
const REST_ID = 'rest-timer-done';

// Android channels — ids must match backend `src/notification/notification-channels.ts`.
// Their sound and vibration are fixed once they exist, so each combination has its own.
export const CHANNELS = {
  inbox: 'so7bafit_default',
  chat: 'so7bafit_chat',
  calendar: 'so7bafit_calendar',
  reminder: 'so7bafit_reminders',
  rest: 'so7bafit_rest_timer',
};
const VIBRATION = { inbox: [0, 250, 150, 250], chat: [0, 250, 150, 250], calendar: [0, 200, 100, 200], reminder: [0, 300, 150, 300], rest: [0, 250, 250, 250] };
/** The sound of reminders that the user chose; "chime" is the phone's own. Files: the expo-notifications plugin in app.json. */
export const TONES = { soft: 'reminder_soft.wav', drop: 'reminder_drop.wav' };
const toneOf = kind => (kind === 'reminder' && TONES[getReminderSettings().soundDefault] ? getReminderSettings().soundDefault : null);
const channelFor = (kind, { sound, vibration }) => {
  const tone = sound && toneOf(kind);
  return `${CHANNELS[kind]}${tone ? `_${tone}` : ''}${sound ? '' : '_silent'}${vibration ? '' : '_still'}`;
};

const t = (key, vars) => translateIn(getLocale(), key, vars);
const dataOf = notification => notification?.request?.content?.data || {};

const tapListeners = new Set();
const noticeListeners = new Set();
let waitingTap = null;
let lastTapId = null;
let userId = null;
let openConversation = null;
let channelsReady = '';
let subscriptions = [];
let registering = null;

/** The same thing can arrive as a push and over the socket: whichever comes second is dropped. */
const shown = new Set();
function firstTime(key) {
  if (!key) return true;
  if (shown.has(key)) return false;
  shown.add(key);
  if (shown.size > 300) shown.delete(shown.values().next().value);
  return true;
}

const HIDE = { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };

function kindOf(data) {
  if (data.kind) return data.kind;
  if (data.type === 'rest_timer') return 'rest';
  if (data.type === 'reminder') return 'reminder';
  if (data.type === 'calendar' || data.type === 'calendar_item') return 'calendar';
  return data.type === 'chat_message' ? 'chat' : 'inbox';
}

/** What happens to a notification that arrives while the app is open. */
function whileOpen(notification) {
  const data = dataOf(notification);
  const kind = kindOf(data);
  const prefs = getPrefs();
  if (kind === 'rest') return { ...HIDE, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: prefs.sound };
  // Left over from another account, or switched off.
  if ((data.userId && data.userId !== userId) || !prefs.notificationsEnabled) return HIDE;
  if (kind === 'chat' || kind === 'inbox') {
    const { title, body } = notification.request.content;
    NotificationService.notice({ kind, title, body, data });
    return HIDE;
  }
  // Set by the phone and sent by the server: the first one rings.
  const id = data.reminderId || data.itemId;
  if (!firstTime(`${kind}_${id}_${Math.floor(Number(data.at) / 60000)}`)) return HIDE;
  return { ...HIDE, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: prefs.sound && !data.silent };
}

const NotificationService = {
  isAvailable: Notifications !== null,
  canRemotePush: !isExpoGo && Notifications !== null && !!Device?.isDevice,

  /** Once for the life of the app; safe to call again. */
  async init() {
    if (!Notifications) return;
    if (!subscriptions.length) {
      Notifications.setNotificationHandler({
        handleNotification: async notification => {
          try {
            return whileOpen(notification);
          } catch {
            return { ...HIDE, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true };
          }
        },
      });
      subscriptions = [
        Notifications.addNotificationResponseReceivedListener(res => NotificationService._tapped(res)),
        NetInfo.addEventListener(info => {
          if (info?.isConnected) NotificationService._forgetOldTokens();
        }),
      ];
      // The tap that started the app arrives before any listener.
      Notifications.getLastNotificationResponseAsync?.()
        .then(res => res && NotificationService._tapped(res))
        .catch(() => {});
    }
    await NotificationService.ensureChannels();
  },

  /** Someone is signed in: this phone gets their notifications from now on. */
  async startSession(id) {
    userId = id;
    if (!Notifications) return;
    await NotificationService.init();
    if (waitingTap) NotificationService._deliver(waitingTap);
    await NotificationService.requestPermissions();
    await NotificationService.registerToken();
    if (subscriptions.length < 4) {
      subscriptions.push(
        Notifications.addPushTokenListener(() => NotificationService.registerToken({ force: true })),
        AppState.addEventListener('change', state => state === 'active' && NotificationService.registerToken()),
      );
    }
  },

  /** Signed out: nothing of this account may appear on this phone any more. */
  async endSession() {
    userId = null;
    openConversation = null;
    waitingTap = null;
    shown.clear();
    if (!Notifications) return;
    const token = (await NotificationService._savedToken())?.token;
    if (token) {
      const waiting = JSON.parse((await AsyncStorage.getItem(FORGET_KEY)) || '[]');
      await AsyncStorage.setItem(FORGET_KEY, JSON.stringify([...new Set([...waiting, token])]));
      await AsyncStorage.removeItem(TOKEN_KEY);
    }
    await Promise.allSettled([
      Notifications.cancelAllScheduledNotificationsAsync(),
      Notifications.dismissAllNotificationsAsync(),
      Notifications.setBadgeCountAsync(0),
      Promise.race([NotificationService._forgetOldTokens(), new Promise(done => setTimeout(done, 4000))]),
    ]);
  },

  /** Tells the server to stop pushing here; without network it is tried again when it is back. */
  async _forgetOldTokens() {
    try {
      const tokens = JSON.parse((await AsyncStorage.getItem(FORGET_KEY)) || '[]');
      for (const token of tokens) {
        await api().post('/notifications/device/forget', { token }, { silentErrors: true });
        const left = JSON.parse((await AsyncStorage.getItem(FORGET_KEY)) || '[]').filter(x => x !== token);
        await AsyncStorage.setItem(FORGET_KEY, JSON.stringify(left));
      }
    } catch {}
  },

  // ── Channels ───────────────────────────────────────────────────────────────
  /**
   * Channels are the only thing that decides heads-up / lockscreen behaviour on Android 8+.
   * Only the ones the user's choices can lead to exist: as chosen, silent, and fully quiet.
   */
  async ensureChannels() {
    if (!Notifications || Platform.OS !== 'android') return;
    const { sound, vibration } = getPrefs();
    const wanted = `${getLocale()}${sound}${vibration}${toneOf('reminder')}${UI.primary}`;
    if (channelsReady === wanted) return;
    channelsReady = wanted;
    const variants = [
      { sound, vibration },
      { sound: false, vibration },
      { sound: false, vibration: false },
    ];
    const keep = new Set();
    try {
      for (const kind of Object.keys(CHANNELS)) {
        for (const v of variants) {
          const id = channelFor(kind, v);
          if (keep.has(id)) continue;
          keep.add(id);
          const name = t(`notifSettings.channels.${kind}`);
          await Notifications.setNotificationChannelAsync(id, {
            name: v.sound ? name : t(v.vibration ? 'notifSettings.channels.silent' : 'notifSettings.channels.still', { name }),
            importance: kind === 'reminder' || kind === 'rest' ? Notifications.AndroidImportance.MAX : Notifications.AndroidImportance.HIGH,
            sound: v.sound ? TONES[toneOf(kind)] || 'default' : null,
            enableVibrate: v.vibration,
            vibrationPattern: v.vibration ? VIBRATION[kind] : null,
            enableLights: true,
            lightColor: UI.primary,
            showBadge: kind !== 'rest',
            // PUBLIC is what makes the text readable on the lock screen.
            lockscreenVisibility: Notifications.AndroidNotificationVisibility?.PUBLIC,
          });
        }
      }
      const all = (await Notifications.getNotificationChannelsAsync()) || [];
      for (const c of all) if ((c.id.startsWith('so7bafit_') || c.id === 'rest-timer') && !keep.has(c.id)) await Notifications.deleteNotificationChannelAsync(c.id);
    } catch (e) {
      channelsReady = '';
      Logger.error('ensureChannels error:', e);
    }
  },

  // ── Taps ───────────────────────────────────────────────────────────────────
  _tapped(res) {
    const key = `${res?.notification?.request?.identifier}:${res?.notification?.date}`;
    if (key === lastTapId) return;
    lastTapId = key;
    Notifications.clearLastNotificationResponseAsync?.().catch?.(() => {});
    NotificationService._deliver(dataOf(res?.notification));
  },
  _deliver(data) {
    if (!userId || !tapListeners.size) {
      waitingTap = data;
      return;
    }
    waitingTap = null;
    // A notification of the account that was here before opens the app, and nothing of it.
    if (data.userId && data.userId !== userId) return;
    tapListeners.forEach(fn => fn(data));
  },
  /** `fn(data)` gets the taps, including the one that started the app. */
  onTap(fn) {
    tapListeners.add(fn);
    if (waitingTap && userId) NotificationService._deliver(waitingTap);
    return () => tapListeners.delete(fn);
  },

  // ── The notice inside the app ──────────────────────────────────────────────
  setOpenConversation(id) {
    openConversation = id || null;
    if (id) NotificationService.dismissWhere(data => data.conversationId === id);
  },
  /** Something arrived while the app is open: { kind, title, body, data }. Shown once, and only if the user wants it. */
  notice(item) {
    const { kind, data } = item;
    if (AppState.currentState !== 'active' || !userId) return;
    const prefs = getPrefs();
    if (!prefs.notificationsEnabled || prefs.backgroundOnly) return;
    if (kind === 'chat' && (data.conversationId === openConversation || isMuted(data.conversationId))) return;
    if (!firstTime(kind === 'chat' ? `chat_${data.messageId}` : kind === 'inbox' ? `inbox_${data.notificationId}` : `${kind}_${data.reminderId || data.itemId}_${Math.floor(Number(data.at) / 60000)}`)) return;
    noticeListeners.forEach(fn => fn(item));
  },
  onNotice(fn) {
    noticeListeners.add(fn);
    return () => noticeListeners.delete(fn);
  },

  // ── Token ──────────────────────────────────────────────────────────────────
  async _savedToken() {
    const raw = await AsyncStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    try {
      const saved = JSON.parse(raw);
      return saved?.token ? saved : null;
    } catch {
      return { token: raw };
    }
  },

  /** Asks the server only when something changed, or once a day in case it lost the token. → the token */
  registerToken({ force = false } = {}) {
    if (!NotificationService.canRemotePush || !userId) return Promise.resolve(null);
    registering ??= (async () => {
      try {
        if (!(await NotificationService.hasPermission())) return null;
        const token = (await Notifications.getExpoPushTokenAsync(ENV.EXPO_PROJECT_ID ? { projectId: ENV.EXPO_PROJECT_ID } : undefined))?.data;
        const mine = userId;
        if (!token || !mine) return null;
        const saved = await NotificationService._savedToken();
        const locale = getLocale();
        const same = saved?.token === token && saved.userId === mine && saved.locale === locale;
        if (same && !force && Date.now() - saved.at < DAY) return token;
        await api().post('/notifications/register-token', { token, platform: Platform.OS, locale, channelVariants: true }, { silentErrors: true });
        if (userId !== mine) return null;
        await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify({ token, userId: mine, locale, at: Date.now() }));
        const forget = JSON.parse((await AsyncStorage.getItem(FORGET_KEY)) || '[]');
        if (forget.includes(token)) await AsyncStorage.setItem(FORGET_KEY, JSON.stringify(forget.filter(x => x !== token)));
        return token;
      } catch (e) {
        Logger.warn('registerToken', e?.message);
        return null;
      } finally {
        registering = null;
      }
    })();
    return registering;
  },

  // ── Permissions ────────────────────────────────────────────────────────────
  async hasPermission() {
    if (!Notifications) return false;
    try {
      const p = await Notifications.getPermissionsAsync();
      return p.granted || p.ios?.status === Notifications.IosAuthorizationStatus?.PROVISIONAL;
    } catch {
      return false;
    }
  },
  /** → granted. The system asks only once or twice; after that only the phone's settings can change it. */
  async requestPermissions() {
    if (!Notifications) return false;
    try {
      const now = await Notifications.getPermissionsAsync();
      if (now.granted) return true;
      if (!now.canAskAgain) return false;
      return (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } })).granted;
    } catch {
      return false;
    }
  },

  // ── Alarms set by the phone ────────────────────────────────────────────────
  async schedule({ identifier, kind, at, title, body, data, silent = false, still = false }) {
    const prefs = getPrefs();
    const sound = prefs.sound && !silent;
    const channelId = channelFor(kind, { sound, vibration: prefs.vibration && !still });
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title,
        body: body || title,
        sound: sound ? TONES[toneOf(kind)] || 'default' : false,
        priority: 'max',
        autoDismiss: true,
        color: UI.primary,
        data: { ...data, silent: !sound },
        interruptionLevel: still ? 'passive' : 'timeSensitive',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId },
    });
  },
  async scheduled() {
    return Notifications ? Notifications.getAllScheduledNotificationsAsync() : [];
  },
  async cancel(identifier) {
    if (!Notifications) return;
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
  },

  /** Rest between sets: the system rings it, also when the app is in the background. */
  async scheduleRestTimerNotification({ id = REST_ID, title, body, endsAt }) {
    const at = new Date(endsAt).getTime();
    if (!Notifications || !(at > Date.now())) return null;
    try {
      if (!getPrefs().notificationsEnabled || !(await NotificationService.requestPermissions())) return null;
      await NotificationService.ensureChannels();
      await NotificationService.schedule({ identifier: id, kind: 'rest', at, title, body, data: { type: 'rest_timer', id } });
      return id;
    } catch (e) {
      Logger.error('scheduleRestTimerNotification error:', e);
      return null;
    }
  },
  cancelRestTimerNotification: (id = REST_ID) => NotificationService.cancel(id),

  // ── Badge and what is already in the notification shade ────────────────────
  async updateBadge(n) {
    if (!Notifications) return;
    await Notifications.setBadgeCountAsync(getPrefs().badge ? Math.max(0, Number(n) || 0) : 0).catch(() => {});
  },
  /** Takes away the notifications whose data matches: their conversation was read, or their reminder deleted. */
  async dismissWhere(match) {
    if (!Notifications) return;
    try {
      for (const n of await Notifications.getPresentedNotificationsAsync()) {
        if (match(dataOf(n))) await Notifications.dismissNotificationAsync(n.request.identifier);
      }
    } catch {}
  },
};

export default NotificationService;
