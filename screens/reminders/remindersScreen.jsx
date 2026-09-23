import React, {
  useState, useEffect, useCallback, useRef, useMemo, memo
} from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, Pressable,
  ActivityIndicator, Dimensions, FlatList, Platform,
  KeyboardAvoidingView, Alert , Animated, PanResponder,  Vibration,
  StyleSheet,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, {
  FadeInDown, FadeInUp, SlideInDown, SlideOutDown, ZoomIn,
  useSharedValue, useAnimatedStyle, withSpring, withTiming,
  interpolate, Extrapolate, FadeOut
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io } from 'socket.io-client';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Bell, Plus, Calendar, Clock, Trash2, Edit2, X, Check,
  WifiOff, LayoutList, AlarmClock, ChevronLeft, ChevronRight,
  Zap, Settings2, Save, RefreshCw, Repeat, Info,
  Timer, BellOff, ChevronDown, Activity, TrendingUp,
  Moon, AlertCircle, MoreVertical
} from 'lucide-react-native';

import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useBrandScales } from '../../helpers/brandTokens';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import HeaderTabs from '../../components/atoms/HeaderTabs';
import apiClient from '../../helpers/apiClient';
import ENV from '../../helpers/env';
import SecureStore from '../../helpers/secureStore';
import NotificationService from '../../helpers/NotificationService';
import { apiToUiReminder, mapReminderList, uiToApiReminder, normalizeSchedule as mapNormalizeSchedule } from '../../helpers/reminderMapper';
import Notifications from '../../helpers/expoNotificationsSafe';
import TimePicker from '../../components/atoms/TimePicker';

  
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

const WEEK_DAYS = [
  { key: 'SA', label: 'saturday' },
  { key: 'SU', label: 'sunday' },
  { key: 'MO', label: 'monday' },
  { key: 'TU', label: 'tuesday' },
  { key: 'WE', label: 'wednesday' },
  { key: 'TH', label: 'thursday' },
  { key: 'FR', label: 'friday' },
];

const PRAYERS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const DRAFT_KEY = '@reminders_drafts';
const PENDING_KEY = '@reminders_pending_ops';

// ─── API ──────────────────────────────────────────────────────────────────────

const listReminders = async () => {
  const res = await apiClient.get('/reminders', { cache: true, cacheTTL: 2 * 60 * 1000 });
  return mapReminderList(res.data || []);
};

const getUserSettingsApi = async () => {
  const res = await apiClient.get('/reminders/settings/user', { cache: true });
  return res.data;
};

const createReminderApi = async (dto) => {
  const res = await apiClient.post('/reminders', uiToApiReminder(dto));
  return apiToUiReminder(res.data);
};

const updateReminderApi = async (id, dto) => {
  const res = await apiClient.put(`/reminders/${id}`, uiToApiReminder(dto));
  return apiToUiReminder(res.data);
};

const deleteReminderApi = async (id) => {
  await apiClient.delete(`/reminders/${id}`);
};

const toggleActiveApi = async (id) => {
  const res = await apiClient.put(`/reminders/${id}/toggle`);
  return apiToUiReminder(res.data);
};

const markCompletedApi = async (id) => {
  const res = await apiClient.put(`/reminders/${id}/complete`);
  return apiToUiReminder(res.data);
};

const snoozeApi = async (id, minutes) => {
  const res = await apiClient.put(`/reminders/${id}/snooze`, { minutes });
  return apiToUiReminder(res.data);
};

const updateUserSettingsApi = async (patch) => {
  const res = await apiClient.put('/reminders/settings/user', patch);
  return res.data;
};

// ─── Offline / Drafts ─────────────────────────────────────────────────────────

const loadPendingOps = async () => {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
};

const savePendingOps = async (ops) => {
  try { await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(ops)); } catch {}
};

const addPendingOp = async (op) => {
  const ops = await loadPendingOps();
  const idx = ops.findIndex(o => o.id === op.id && o.type === op.type);
  if (idx >= 0) ops[idx] = op; else ops.push(op);
  await savePendingOps(ops);
};

const removePendingOp = async (opId, type) => {
  const ops = await loadPendingOps();
  await savePendingOps(ops.filter(o => !(o.id === opId && o.type === type)));
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const toISODate = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const humanDuration = (ms) => {
  if (ms <= 0) return '0m';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};

const humanDateTime = (d) => {
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(d);
  } catch { return ''; }
};

const formatTime12 = (hhmm) => {
  if (!hhmm) return '—';
  const [h0, m] = hhmm.split(':').map(Number);
  const h12 = ((h0 + 11) % 12) + 1;
  const ampm = h0 < 12 ? 'AM' : 'PM';
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
};

const normalizeSchedule = (s = {}) => mapNormalizeSchedule(s);

const defaultReminder = (overrides = {}) => ({
  title: '',
  type: 'custom',
  notes: '',
  active: true,
  schedule: normalizeSchedule({}),
  sound: { id: 'chime', volume: 0.8 },
  priority: 'normal',
  ...overrides,
});

const defaultSettings = () => ({
  timezone: 'Africa/Cairo',
  city: 'Cairo',
  country: 'Egypt',
  defaultSnooze: 10,
  quietHours: { start: '10:00 PM', end: '07:00 AM' },
  priorityDefault: 'normal',
  soundDefault: 'chime',
});

const combineDateAndTime = (dateStr, timeStr) => {
  const [hStr, mStr] = (timeStr || '09:00').split(':');
  const h = Number(hStr || 9);
  const m = Number(mStr || 0);
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day, h, m, 0, 0);
};

const computeNextOccurrence = (rem, settings = {}) => {
  const s = rem.schedule || {};
  const now = new Date();
  const times = (s.times || []).length ? [...s.times].sort() : ['09:00'];
  const startDateStr = s.startDate || null;
  const endDateStr = s.endDate || null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const isAfterEnd = (d) => {
    if (!endDateStr) return false;
    return d.getTime() > new Date(endDateStr + 'T23:59:59').getTime();
  };

  const clampToStart = (d) => {
    if (!startDateStr) return d;
    const start = new Date(startDateStr + 'T00:00:00');
    return d.getTime() < start.getTime() ? start : d;
  };

  const formatLocal = (d) => toISODate(d);

  if (s.mode === 'once') {
    if (!startDateStr) return null;
    const d = combineDateAndTime(startDateStr, times[0]);
    return d.getTime() < now.getTime() ? null : d;
  }

  if (s.mode === 'daily') {
    let base = clampToStart(today);
    for (let i = 0; i < 366; i++) {
      const day = new Date(base);
      day.setDate(base.getDate() + i);
      if (isAfterEnd(day)) return null;
      for (const t of times) {
        const dt = combineDateAndTime(formatLocal(day), t);
        if (dt.getTime() >= now.getTime()) return dt;
      }
    }
    return null;
  }

  if (s.mode === 'weekly') {
    const map = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    const daysOfWeek = s.daysOfWeek?.length ? s.daysOfWeek : map;
    let base = clampToStart(today);
    for (let i = 0; i < 7 * 52; i++) {
      const day = new Date(base);
      day.setDate(base.getDate() + i);
      if (isAfterEnd(day)) return null;
      if (!daysOfWeek.includes(map[day.getDay()])) continue;
      for (const t of times) {
        const dt = combineDateAndTime(formatLocal(day), t);
        if (dt.getTime() >= now.getTime()) return dt;
      }
    }
    return null;
  }

  if (s.mode === 'monthly') {
    const baseDay = startDateStr ? new Date(startDateStr + 'T00:00:00').getDate() : today.getDate();
    let year = today.getFullYear();
    let month = today.getMonth();
    for (let i = 0; i < 24; i++) {
      const d = new Date(year, month, baseDay);
      if (isAfterEnd(d)) return null;
      const dt = combineDateAndTime(formatLocal(d), times[0]);
      if (dt.getTime() >= now.getTime()) return dt;
      month++;
      if (month > 11) { month = 0; year++; }
    }
    return null;
  }

  if (s.mode === 'interval' && s.interval) {
    if (!startDateStr) return null;
    const base = combineDateAndTime(startDateStr, times[0]);
    if (base.getTime() > now.getTime()) return base;
    const every = s.interval.every || 1;
    let stepMs = every * 60 * 60_000;
    if (s.interval.unit === 'minute') stepMs = every * 60_000;
    if (s.interval.unit === 'day') stepMs = every * 24 * 60 * 60_000;
    let candidate = base;
    for (let i = 0; i < 10000; i++) {
      if (candidate.getTime() >= now.getTime()) {
        if (isAfterEnd(candidate)) return null;
        return candidate;
      }
      candidate = new Date(candidate.getTime() + stepMs);
    }
    return null;
  }

  if (s.mode === 'prayer' && rem.reminderTime) {
    const rt = new Date(rem.reminderTime);
    return rt.getTime() >= now.getTime() ? rt : null;
  }

  return null;
};

const formatSchedule2 = (t, rem) => {
  const s = rem.schedule || {};
  const times = Array.isArray(s.times) ? [...s.times].filter(Boolean).sort() : [];
  const mapped = times.map(formatTime12);
  const fullTime = mapped[0] || '';
  let time = '';
  let period = '';
  if (fullTime) {
    const parts = fullTime.split(' ');
    time = parts[0] || '';
    period = parts[1] || '';
  }

  let text = '';
  if (s.mode === 'prayer' && s.prayer) {
    const dir = s.prayer.direction === 'before' ? t('reminders.before') : t('reminders.after');
    text = `${s.prayer.name} • ${dir} ${s.prayer.offsetMin} ${t('reminders.minutesShort')}`;
  } else if (s.mode === 'interval' && s.interval) {
    const every = Number(s.interval.every) || 1;
    text = `${t('reminders.mode.intervalEvery')} ${every} ${s.interval.unit || 'h'}`;
  } else {
    const labels = {
      once:    t('reminders.mode.once'),
      daily:   t('reminders.mode.daily'),
      weekly:  t('reminders.mode.weekly'),
      monthly: t('reminders.mode.monthly'),
    };
    text = labels[s.mode] || labels.daily;
  }

  return [text, time, period];
};

const buildTimelineEntries = (reminders = [], settings = {}, targetDate = new Date()) => {
  const todayIso = toISODate(targetDate);
  const dayKey = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][targetDate.getDay()];
  const now = new Date();
  const entries = [];

  for (const reminder of reminders) {
    if (!reminder?.active) continue;
    const s = reminder.schedule || {};
    const times = Array.isArray(s.times) && s.times.length ? s.times : ['08:00'];

    if (s.mode === 'interval' || s.mode === 'prayer') {
      const next = computeNextOccurrence(reminder, settings);
      if (next && sameDay(next, targetDate)) {
        entries.push(makeEntry(reminder, next, now));
      }
      continue;
    }

    if (s.mode === 'once') {
      if (s.startDate && sameDay(new Date(`${s.startDate}T00:00:00`), targetDate)) {
        entries.push(makeEntry(reminder, new Date(`${todayIso}T${times[0] || '08:00'}:00`), now));
      }
      continue;
    }

    if (s.mode === 'weekly') {
      const allowed = s.daysOfWeek?.length ? s.daysOfWeek : WEEK_DAYS.map(d => d.key);
      if (!allowed.includes(dayKey)) continue;
    }

    if (s.mode === 'monthly' && s.startDate) {
      const sd = new Date(`${s.startDate}T00:00:00`);
      if (sd.getDate() !== targetDate.getDate()) continue;
    }

    times.filter(Boolean).forEach(ts =>
      entries.push(makeEntry(reminder, new Date(`${todayIso}T${ts}:00`), now))
    );
  }

  return entries.sort((a, b) => a.time - b.time);
};

const makeEntry = (reminder, time, now) => {
  const diff = time.getTime() - now.getTime();
  let status = 'upcoming';
  if (Math.abs(diff) <= 60_000) status = 'now';
  else if (diff < 0) status = 'past';
  return {
    id: `${reminder.id}-${time.getTime()}`,
    reminderId: reminder.id,
    title: reminder.title,
    notes: reminder.notes || reminder.description,
    time,
    status,
  };
};

const scheduleLocalReminder = async (reminder) => {
  if (!reminder?.id || !reminder.active) {
    await NotificationService.cancelReminderNotification(String(reminder?.id || ''));
    return;
  }
  const next = computeNextOccurrence(reminder, {});
  if (!next || next <= new Date()) return;
  await NotificationService.scheduleReminderNotification({
    id: String(reminder.id),
    title: reminder.title || 'Reminder',
    body: reminder.notes || reminder.description || '',
    date: next,
  });
};

const rescheduleAllLocal = async (list = []) => {
  for (const rem of list) {
    try {
      await scheduleLocalReminder(rem);
    } catch {}
  }
};

// Push registration uses shared NotificationService (so7bafit_reminders channel)
const usePushNotifications = (onNotificationReceived) => {
  useEffect(() => {
    let unsub = null;
    let received = null;
    (async () => {
      try {
        await NotificationService.init();
        await NotificationService.registerPushTokenWithBackend();
      } catch {}
    })();

    if (Notifications?.addNotificationReceivedListener) {
      received = Notifications.addNotificationReceivedListener(notification => {
        const data = notification?.request?.content?.data || {};
        if (data?.type === 'reminder' || data?.reminderId) {
          onNotificationReceived?.(data);
        }
      });
    }

    unsub = NotificationService.onReminderNotificationTap?.(data => {
      onNotificationReceived?.(data);
    });

    return () => {
      received?.remove?.();
      if (typeof unsub === 'function') unsub();
    };
  }, [onNotificationReceived]);
};

// ─── Bottom Sheet ─────────────────────────────────────────────────────────────

const BottomSheet = memo(({ visible, onClose, title, children, snapHeight = SCREEN_H * 0.85 }) => {
  const { isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(snapHeight);
  const backdropOpacity = useSharedValue(0);

  useHideFloatingBar(visible);

  useEffect(() => {
    if (visible) {
      backdropOpacity.value = withTiming(1, { duration: 250 });
      translateY.value = withSpring(0, { damping: 26, stiffness: 280, mass: 0.9 });
    } else {
      backdropOpacity.value = withTiming(0, { duration: 200 });
      translateY.value = withSpring(snapHeight, { damping: 26, stiffness: 280 });
    }
  }, [visible]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  if (!visible) return null;

  return (
    <View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: 0, zIndex: 999 }}>
      <Reanimated.View
        style={[backdropStyle, {
          position: 'absolute', top: 0, start: 0, end: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.6)',
        }]}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </Reanimated.View>

      <Reanimated.View
        style={[sheetStyle, {
          position: 'absolute', bottom: 0, start: 0, end: 0,
          backgroundColor: NEU_BG,
          borderTopStartRadius: 32,
          borderTopEndRadius: 32,
          height: snapHeight,
          maxHeight: snapHeight,
          paddingBottom: insets.bottom + SPACING[2],
          overflow: 'hidden',
          // Refined shadow
          shadowColor: '#0f172a',
          shadowOpacity: 0.18,
          shadowRadius: 32,
          shadowOffset: { width: 0, height: -8 },
          elevation: 24,
        }]}
      >
        {/* Drag handle */}
        <View style={{ alignItems: 'center', paddingTop: 14, paddingBottom: SPACING[2] }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#e2e8f0' }} />
        </View>

        {/* Header */}
        <View style={{
          flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between',
          paddingHorizontal: SPACING[5], paddingBottom: SPACING[4],
          borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
        }}>
          <Text style={{ fontSize: 17, fontFamily: getFont('bold', isRTL), color: '#0f172a', letterSpacing: -0.3 }}>
            {title}
          </Text>
          <TouchableOpacity onPress={onClose} style={{
            width: 34, height: 34, borderRadius: 17, backgroundColor: '#f1f5f9',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <X size={16} color="#64748b" strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          contentContainerStyle={{ flexGrow: 1 }}
        >
          {children}
        </ScrollView>
      </Reanimated.View>
    </View>
  );
});

// ─── Pending Banner ───────────────────────────────────────────────────────────

const PendingBanner = memo(({ count, onRetry, isRTL }) => {
  const { t } = useTranslation();
  if (!count) return null;
  return (
    <Reanimated.View entering={FadeInDown.duration(300)} style={{
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: SPACING[2],
      backgroundColor: '#fffbeb',
      borderRadius: 14,
      paddingHorizontal: SPACING[4],
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: '#fde68a',
      marginHorizontal: SPACING[4],
      marginBottom: SPACING[3],
    }}>
      <View style={{
        width: 28, height: 28, borderRadius: 8,
        backgroundColor: '#fef3c7',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <WifiOff size={13} color="#d97706" />
      </View>
      <Text style={{
        flex: 1, fontSize: 12,
        fontFamily: getFont('medium', isRTL),
        color: '#92400e',
      }}>
        {t('reminders.pendingSync', { count })}
      </Text>
      <TouchableOpacity onPress={onRetry} style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center', gap: 4,
        backgroundColor: '#d97706',
        borderRadius: 8,
        paddingHorizontal: SPACING[3], paddingVertical: 6,
      }}>
        <RefreshCw size={11} color="#fff" />
        <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: '#fff' }}>
          {t('reminders.retry')}
        </Text>
      </TouchableOpacity>
    </Reanimated.View>
  );
});

// ─── Week Day Tabs — REDESIGNED ───────────────────────────────────────────────

const WeekDayTabs = memo(({ tabs, activeDay, setActiveDay, isRTL, tone = 'default' }) => {
  const { t } = useTranslation();
  const { primary } = useBrandScales();
  const today = new Date();
  const todayKey = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][today.getDay()];
  const onPrimary = tone === 'onPrimary';

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: onPrimary ? 0 : SPACING[4],
        paddingTop: onPrimary ? 0 : SPACING[4],
        paddingBottom: onPrimary ? 0 : SPACING[2],
        gap: 8,
        flexDirection: isRTL ? 'row-reverse' : 'row',
        flexGrow: 1,
      }}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === activeDay;
        const isToday = tab.key === todayKey;
        const dayLabel = t(`reminders.weekday.${tab.label}`).slice(0, 2).toUpperCase();

        return (
          <TouchableOpacity
            key={tab.key}
            onPress={() => { Haptics.selectionAsync(); setActiveDay(tab.key); }}
            activeOpacity={0.75}
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              width: 48,
              paddingVertical: 9,
              borderRadius: RADIUS.lg,
              ...(isActive
                ? onPrimary
                  ? {
                      backgroundColor: '#fff',
                      borderWidth: 1.2,
                      borderColor: 'rgba(255,255,255,0.7)',
                      shadowColor: primary[900],
                      shadowOpacity: 0.35,
                      shadowRadius: 6,
                      shadowOffset: { width: 2, height: 3 },
                      elevation: 6,
                    }
                  : {
                      backgroundColor: primary[600],
                      shadowColor: primary[800],
                      shadowOpacity: 0.35,
                      shadowRadius: 8,
                      shadowOffset: { width: 3, height: 4 },
                      elevation: 8,
                      borderWidth: 1.2,
                      borderColor: 'rgba(255,255,255,0.35)',
                    }
                : onPrimary
                  ? {
                      backgroundColor: 'rgba(255,255,255,0.14)',
                      borderWidth: 1.2,
                      borderColor: isToday ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.28)',
                    }
                  : {
                      ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg),
                      ...(isToday ? { borderColor: primary[300] } : null),
                    }),
            }}
          >
            <Text style={{
              fontSize: 10,
              fontFamily: getFont('black', isRTL),
              color: isActive
                ? (onPrimary ? primary[700] : 'rgba(255,255,255,0.75)')
                : (onPrimary ? 'rgba(255,255,255,0.75)' : '#94a3b8'),
              letterSpacing: 0.5,
              marginBottom: 4,
            }}>
              {dayLabel}
            </Text>

            {tab.count > 0 ? (
              <View style={{
                minWidth: 20, height: 20, borderRadius: RADIUS.md,
                alignItems: 'center', justifyContent: 'center',
                backgroundColor: isActive
                  ? (onPrimary ? `${primary[500]}18` : 'rgba(255,255,255,0.22)')
                  : (onPrimary ? 'rgba(255,255,255,0.22)' : primary[600]),
                paddingHorizontal: 4,
              }}>
                <Text style={{
                  fontSize: 10,
                  fontFamily: getFont('black', isRTL),
                  color: isActive && onPrimary ? primary[700] : '#fff',
                  lineHeight: 12,
                }}>
                  {tab.count > 9 ? '9+' : tab.count}
                </Text>
              </View>
            ) : (
              <View style={{
                width: 5, height: 5, borderRadius: 2.5,
                backgroundColor: isToday && !isActive
                  ? (onPrimary ? 'rgba(255,255,255,0.7)' : primary[400])
                  : isActive
                  ? (onPrimary ? primary[400] : 'rgba(255,255,255,0.4)')
                  : (onPrimary ? 'rgba(255,255,255,0.3)' : '#e2e8f0'),
              }} />
            )}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
});

// ─── Reminder Card — REDESIGNED ───────────────────────────────────────────────

const ReminderCard = memo(({ reminder, onEdit, onDelete, onToggle, now, settings, isRTL }) => {
  const { t } = useTranslation();
  const next = useMemo(() => computeNextOccurrence(reminder, settings || {}), [reminder?.id]);
  const due = next && next.getTime() <= now.getTime();
  const muted = !reminder.active;
  const remainingMs = next ? Math.max(0, next.getTime() - now.getTime()) : null;
  const almostDue = remainingMs !== null && remainingMs <= 5 * 60_000 && remainingMs > 0;
  const [scheduleText, time, period] = formatSchedule2(t, reminder);
  const pending = reminder._pending;

  const accentColor = muted
    ? '#94a3b8'
    : due
    ? COLORS.primary[600]
    : almostDue
    ? '#f97316'
    : COLORS.primary[500];

  return (
    <Reanimated.View
      entering={FadeInDown.duration(320).springify()}
      style={{
        marginHorizontal: SPACING[4],
        marginBottom: 12,
        overflow: 'hidden',
        ...neuRaisedStyle(NEU_BG, muted ? 0.55 : due ? 1.15 : 0.95, 22),
        ...(due ? { shadowColor: COLORS.primary[600] } : null),
        opacity: muted ? 0.75 : 1,
      }}
    >
      {/* Left accent bar */}
      <View style={{
        position: 'absolute',
        start: 0, top: 0, bottom: 0,
        width: 4,
        backgroundColor: due
          ? COLORS.primary[500]
          : almostDue
          ? '#f97316'
          : muted
          ? '#e2e8f0'
          : COLORS.primary[200],
        borderTopStartRadius: 22,
        borderBottomStartRadius: 22,
      }} />

      <View style={{ paddingStart: 20, paddingEnd: SPACING[3], paddingVertical: SPACING[4] }}>
        {/* Top row */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3], marginBottom: 12 }}>
          {/* Time block */}
          <View style={{
            backgroundColor: muted
              ? '#f1f5f9'
              : due
              ? COLORS.primary[50]
              : almostDue
              ? '#fff7ed'
              : COLORS.primary[50],
            borderRadius: 16,
            paddingHorizontal: 12,
            paddingVertical: 10,
            alignItems: 'center',
            minWidth: 76,
            borderWidth: 1,
            borderColor: muted
              ? '#e2e8f0'
              : due
              ? COLORS.primary[100]
              : almostDue
              ? '#fed7aa'
              : COLORS.primary[100],
          }}>
            <Text style={{
              fontSize: 28,
              fontFamily: getFont('black', isRTL),
              color: muted ? '#94a3b8' : accentColor,
              lineHeight: 32,
              letterSpacing: -1,
            }}>
              {time || '—'}
            </Text>
            {period ? (
              <Text style={{
                fontSize: 10,
                fontFamily: getFont('bold', isRTL),
                color: muted ? '#cbd5e1' : accentColor,
                opacity: 0.7,
                letterSpacing: 0.5,
                marginTop: 1,
              }}>
                {period}
              </Text>
            ) : null}
          </View>

          {/* Title + meta */}
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{
              fontSize: 15,
              fontFamily: getFont('bold', isRTL),
              color: muted ? '#94a3b8' : '#0f172a',
              letterSpacing: -0.2,
              textAlign: isRTL ? 'right' : 'left',
            }} numberOfLines={1}>
              {reminder.title}
            </Text>

            {scheduleText ? (
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
                <Repeat size={10} color={muted ? '#cbd5e1' : '#94a3b8'} strokeWidth={2} />
                <Text style={{
                  fontSize: 11,
                  fontFamily: getFont('medium', isRTL),
                  color: muted ? '#cbd5e1' : '#94a3b8',
                }} numberOfLines={1}>
                  {scheduleText}
                </Text>
              </View>
            ) : null}

            {(reminder.notes || reminder.description) ? (
              <Text style={{
                fontSize: 11,
                fontFamily: getFont('regular', isRTL),
                color: '#cbd5e1',
                textAlign: isRTL ? 'right' : 'left',
              }} numberOfLines={1}>
                {reminder.notes || reminder.description}
              </Text>
            ) : null}
          </View>

          {/* Toggle switch */}
          <TouchableOpacity
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onToggle(); }}
            style={{
              width: 46, height: 26, borderRadius: 13,
              backgroundColor: reminder.active ? COLORS.primary[600] : '#e2e8f0',
              justifyContent: 'center',
              paddingHorizontal: 3,
              alignItems: reminder.active ? 'flex-end' : 'flex-start',
            }}
          >
            <View style={{
              width: 20, height: 20, borderRadius: 10,
              backgroundColor: '#fff',
              shadowColor: '#000',
              shadowOpacity: 0.15,
              shadowRadius: 3,
              shadowOffset: { width: 0, height: 1 },
              elevation: 2,
            }} />
          </TouchableOpacity>
        </View>

        {/* Bottom row: badges + actions */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, flex: 1 }}>
            {/* Next time badge */}
            {next && !due && (
              <View style={{
                flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4,
                backgroundColor: '#f8fafc',
                borderRadius: 8,
                paddingHorizontal: 8, paddingVertical: 4,
                borderWidth: 1, borderColor: '#f1f5f9',
              }}>
                <Clock size={9} color="#94a3b8" strokeWidth={2} />
                <Text style={{
                  fontSize: 10,
                  fontFamily: getFont('medium', isRTL),
                  color: '#94a3b8',
                }}>
                  {humanDateTime(next)}
                </Text>
              </View>
            )}

            {/* Due NOW badge */}
            {due && (
              <View style={{
                flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4,
                backgroundColor: COLORS.primary[600],
                borderRadius: 8,
                paddingHorizontal: 8, paddingVertical: 4,
              }}>
                <Bell size={9} color="#fff" strokeWidth={2.5} />
                <Text style={{
                  fontSize: 10,
                  fontFamily: getFont('bold', isRTL),
                  color: '#fff',
                  letterSpacing: 0.3,
                }}>
                  {t('reminders.now')}
                </Text>
              </View>
            )}

            {/* Almost due badge */}
            {!due && almostDue && (
              <View style={{
                flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4,
                backgroundColor: '#fff7ed',
                borderRadius: 8,
                paddingHorizontal: 8, paddingVertical: 4,
                borderWidth: 1, borderColor: '#fed7aa',
              }}>
                <Timer size={9} color="#f97316" strokeWidth={2} />
                <Text style={{
                  fontSize: 10,
                  fontFamily: getFont('bold', isRTL),
                  color: '#f97316',
                }}>
                  {humanDuration(remainingMs)}
                </Text>
              </View>
            )}

            {/* Offline pending badge */}
            {pending && (
              <View style={{
                flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4,
                backgroundColor: '#fffbeb',
                borderRadius: 8,
                paddingHorizontal: 8, paddingVertical: 4,
                borderWidth: 1, borderColor: '#fef3c7',
              }}>
                <WifiOff size={9} color="#d97706" strokeWidth={2} />
                <Text style={{
                  fontSize: 10,
                  fontFamily: getFont('medium', isRTL),
                  color: '#d97706',
                }}>
                  {t('reminders.pending')}
                </Text>
              </View>
            )}
          </View>

          {/* Action buttons */}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, marginStart: SPACING[2] }}>
            <TouchableOpacity
              onPress={onEdit}
              style={{
                width: 34, height: 34, borderRadius: 11,
                borderWidth: 1.5, borderColor: '#e2e8f0',
                backgroundColor: '#f8fafc',
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <Edit2 size={13} color="#475569" strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onDelete}
              style={{
                width: 34, height: 34, borderRadius: 11,
                backgroundColor: '#fef2f2',
                borderWidth: 1.5, borderColor: '#fecaca',
                alignItems: 'center', justifyContent: 'center',
              }}
            >
              <Trash2 size={13} color="#ef4444" strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Reanimated.View>
  );
});

// ─── Timeline View — REDESIGNED ───────────────────────────────────────────────

const TimelineView = memo(({ entries, isRTL }) => {
  const { t } = useTranslation();

  if (!entries.length) {
    return (
      <View style={{
        alignItems: 'center', justifyContent: 'center',
        paddingVertical: SPACING[12],
        marginHorizontal: SPACING[4],
        ...neuRaisedStyle(NEU_BG, 0.7, 24),
      }}>
        <View style={{
          width: 64, height: 64, borderRadius: 32,
          backgroundColor: '#f1f5f9',
          alignItems: 'center', justifyContent: 'center',
          marginBottom: SPACING[3],
        }}>
          <AlarmClock size={28} color="#cbd5e1" strokeWidth={1.5} />
        </View>
        <Text style={{
          fontFamily: getFont('bold', isRTL), fontSize: 15,
          color: '#64748b',
        }}>
          {t('reminders.timeline.empty')}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ paddingHorizontal: SPACING[4] }}>
      {entries.map((entry, idx) => {
        const statusColor = entry.status === 'past' ? '#94a3b8'
          : entry.status === 'now' ? COLORS.primary[600] : COLORS.primary[500];

        const [time, period] = (() => {
          try {
            const fmt = new Intl.DateTimeFormat('en-US', {
              hour: 'numeric', minute: '2-digit', hour12: true,
            }).format(entry.time);
            const parts = fmt.split(' ');
            return [parts[0] || '', parts[1] || ''];
          } catch { return ['', '']; }
        })();

        const statusLabel = entry.status === 'past'
          ? (t('reminders.timeline.status.past') || t('reminders.timeline.past') || 'Past')
          : entry.status === 'now'
            ? (t('reminders.timeline.status.now') || t('reminders.timeline.now') || 'Now')
            : (t('reminders.timeline.status.upcoming') || t('reminders.timeline.upcoming') || 'Upcoming');

        return (
          <Reanimated.View
            key={entry.id}
            entering={FadeInDown.delay(idx * 50).duration(300).springify()}
            style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12, marginBottom: SPACING[3] }}
          >
            {/* Timeline line + dot */}
            <View style={{ alignItems: 'center', width: 16 }}>
              <View style={{
                width: 12, height: 12, borderRadius: 6,
                backgroundColor: statusColor,
                marginTop: 16,
                shadowColor: statusColor,
                shadowOpacity: entry.status === 'now' ? 0.5 : 0.2,
                shadowRadius: entry.status === 'now' ? 8 : 3,
                shadowOffset: { width: 0, height: 0 },
                elevation: 3,
              }} />
              {idx < entries.length - 1 && (
                <View style={{
                  width: 1.5, flex: 1, marginTop: 6,
                  backgroundColor: '#f1f5f9',
                }} />
              )}
            </View>

            {/* Card */}
            <View style={{
              flex: 1,
              padding: SPACING[4],
              ...neuRaisedStyle(entry.status === 'now' ? COLORS.primary[50] : NEU_BG, entry.status === 'now' ? 1 : 0.75, 18),
              ...(entry.status === 'now' ? { shadowColor: COLORS.primary[600] } : null),
              opacity: entry.status === 'past' ? 0.7 : 1,
            }}>
              <View style={{
                flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center',
                gap: SPACING[2], marginBottom: 6,
              }}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 3 }}>
                  <Text style={{
                    fontSize: 26, fontFamily: getFont('black', isRTL),
                    color: '#0f172a', lineHeight: 30, letterSpacing: -1,
                  }}>
                    {time}
                  </Text>
                  <Text style={{
                    fontSize: 11, fontFamily: getFont('bold', isRTL),
                    color: '#64748b', marginBottom: 3,
                  }}>
                    {period}
                  </Text>
                </View>

                <View style={{
                  backgroundColor: entry.status === 'now' ? COLORS.primary[600] : '#f1f5f9',
                  borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3,
                }}>
                  <Text style={{
                    fontSize: 10, fontFamily: getFont('bold', isRTL),
                    color: entry.status === 'now' ? '#fff' : statusColor,
                    letterSpacing: 0.2,
                  }}>
                    {statusLabel}
                  </Text>
                </View>
              </View>

              {entry.title && (
                <Text style={{
                  fontSize: 14, fontFamily: getFont('semiBold', isRTL),
                  color: '#1e293b',
                  textAlign: isRTL ? 'right' : 'left',
                }}>
                  {entry.title}
                </Text>
              )}
              {entry.notes && (
                <Text style={{
                  fontSize: 12, fontFamily: getFont('regular', isRTL),
                  color: '#94a3b8', marginTop: 3,
                  textAlign: isRTL ? 'right' : 'left',
                }} numberOfLines={2}>
                  {entry.notes}
                </Text>
              )}
            </View>
          </Reanimated.View>
        );
      })}
    </View>
  );
});
 
// ─── Reminder Form — REDESIGNED ───────────────────────────────────────────────

const ReminderForm = memo(({ initial, onSave, onCancel, settings, isRTL }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => ({
    id: initial?.id || null,
    title: initial?.title || '',
    notes: initial?.notes || initial?.description || '',
    active: initial?.active ?? true,
    priority: initial?.priority || 'normal',
    schedule: normalizeSchedule(initial?.schedule || {}),
  }));

  const setSchedule = (patch) =>
    setForm(f => ({ ...f, schedule: { ...f.schedule, ...patch } }));

  const MODE_OPTIONS = [
    { key: 'once',     label: t('reminders.mode.once'),     icon: '1×' },
    { key: 'daily',    label: t('reminders.mode.daily'),    icon: '∞' },
    { key: 'weekly',   label: t('reminders.mode.weekly'),   icon: '7' },
    { key: 'monthly',  label: t('reminders.mode.monthly'),  icon: '30' },
    { key: 'interval', label: t('reminders.mode.interval'), icon: '⏱' },
    { key: 'prayer',   label: t('reminders.mode.prayer'),   icon: '☽' },
  ];

  const WEEK_MAP = [
    { key: 'MO', label: t('reminders.weekday.monday') },
    { key: 'TU', label: t('reminders.weekday.tuesday') },
    { key: 'WE', label: t('reminders.weekday.wednesday') },
    { key: 'TH', label: t('reminders.weekday.thursday') },
    { key: 'FR', label: t('reminders.weekday.friday') },
    { key: 'SA', label: t('reminders.weekday.saturday') },
    { key: 'SU', label: t('reminders.weekday.sunday') },
  ];

  const addTime = () => {
    setSchedule({ times: [...(form.schedule.times || []), '12:00'] });
  };

  const removeTime = (idx) => {
    setSchedule({ times: form.schedule.times.filter((_, i) => i !== idx) });
  };

  const updateTime = (idx, val) => {
    const next = [...form.schedule.times];
    next[idx] = val;
    setSchedule({ times: next.sort((a, b) => a.localeCompare(b)) });
  };

  const toggleDay = (key) => {
    const cur = new Set(form.schedule.daysOfWeek || []);
    cur.has(key) ? cur.delete(key) : cur.add(key);
    setSchedule({ daysOfWeek: [...cur] });
  };

  const handleSave = () => {
    if (!form.title.trim()) return;
    onSave({ ...form, schedule: normalizeSchedule(form.schedule) });
  };

  const labelStyle = { fontSize: 11, fontFamily: getFont('bold', isRTL), color: '#94a3b8', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8, textAlign: isRTL ? 'right' : 'left' };

  const inputStyle = {
    height: 50, paddingHorizontal: SPACING[4],
    fontSize: 15, fontFamily: getFont('medium', isRTL),
    color: '#1e293b',
    textAlign: isRTL ? 'right' : 'left',
    ...neuRaisedStyle(NEU_BG, 0.6, 16),
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1 }}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: SPACING[5], gap: SPACING[5] }}
      >
        {/* Title */}
        <View>
          <Text style={labelStyle}>{t('reminders.form.title')}</Text>
          <TextInput
            style={[inputStyle, {
              fontSize: 16,
              fontFamily: getFont('bold', isRTL),
              ...(form.title ? { borderColor: COLORS.primary[200] } : null),
            }]}
            placeholder={t('reminders.form.titlePh')}
            placeholderTextColor="#cbd5e1"
            value={form.title}
            onChangeText={v => setForm(f => ({ ...f, title: v }))}
          />
        </View>

        {/* Notes */}
        <View>
          <Text style={labelStyle}>{t('reminders.form.notes')}</Text>
          <TextInput
            style={[inputStyle, { height: 88, paddingTop: 14, textAlignVertical: 'top', lineHeight: 20 }]}
            placeholder={t('reminders.form.notesPh')}
            placeholderTextColor="#cbd5e1"
            multiline
            value={form.notes}
            onChangeText={v => setForm(f => ({ ...f, notes: v }))}
          />
        </View>

        {/* Mode selector */}
        <View>
          <Text style={labelStyle}>{t('reminders.form.mode')}</Text>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
            {MODE_OPTIONS.map(o => {
              const active = form.schedule.mode === o.key;
              return (
                <TouchableOpacity
                  key={o.key}
                  onPress={() => { Haptics.selectionAsync(); setSchedule({ mode: o.key }); }}
                  style={{
                    paddingHorizontal: 14, paddingVertical: 10,
                    flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5,
                    ...(active
                      ? {
                          borderRadius: 14, backgroundColor: COLORS.primary[600],
                          borderWidth: 1.5, borderColor: COLORS.primary[600],
                          shadowColor: COLORS.primary[600],
                          shadowOpacity: 0.2, shadowRadius: 8,
                          shadowOffset: { width: 0, height: 3 },
                          elevation: 3,
                        }
                      : neuRaisedStyle(NEU_BG, 0.6, 14)),
                  }}
                >
                  <Text style={{
                    fontSize: 13, fontFamily: getFont('bold', isRTL),
                    color: active ? '#fff' : '#475569',
                  }}>
                    {o.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Times */}
        {form.schedule.mode !== 'prayer' && form.schedule.mode !== 'interval' && (
          <View>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={[labelStyle, { marginBottom: 0 }]}>{t('reminders.form.times')}</Text>
              <TouchableOpacity
                onPress={addTime}
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5,
                  backgroundColor: COLORS.primary[600],
                  borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6,
                }}
              >
                <Plus size={11} color="#fff" />
                <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: '#fff' }}>
                  {t('reminders.form.addTime')}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={{ gap: 10 }}>
              {(form.schedule.times || []).map((tv, idx) => (
                <View key={idx} style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2],
                  padding: 10,
                  ...neuRaisedStyle(NEU_BG, 0.55, 16),
                }}>
                  <TimePicker value={tv} onChange={v => updateTime(idx, v)} isRTL={isRTL} />
                  {form.schedule.times.length > 1 && (
                    <TouchableOpacity
                      onPress={() => removeTime(idx)}
                      style={{
                        width: 34, height: 34, borderRadius: 10,
                        backgroundColor: '#fef2f2',
                        borderWidth: 1, borderColor: '#fecaca',
                        alignItems: 'center', justifyContent: 'center',
                        marginStart: 'auto',
                      }}
                    >
                      <X size={13} color="#ef4444" />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Weekday selector */}
        {form.schedule.mode === 'weekly' && (
          <View>
            <Text style={labelStyle}>{t('reminders.form.weekdays')}</Text>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
              {WEEK_MAP.map(d => {
                const sel = (form.schedule.daysOfWeek || []).includes(d.key);
                return (
                  <TouchableOpacity
                    key={d.key}
                    onPress={() => { Haptics.selectionAsync(); toggleDay(d.key); }}
                    style={{
                      width: 44, height: 44,
                      alignItems: 'center', justifyContent: 'center',
                      ...(sel
                        ? {
                            borderRadius: 14, backgroundColor: COLORS.primary[600],
                            borderWidth: 1.5, borderColor: COLORS.primary[600],
                            shadowColor: COLORS.primary[600],
                            shadowOpacity: 0.2, shadowRadius: 6,
                            shadowOffset: { width: 0, height: 2 },
                            elevation: 2,
                          }
                        : neuRaisedStyle(NEU_BG, 0.6, 14)),
                    }}
                  >
                    <Text style={{
                      fontSize: 11, fontFamily: getFont('black', isRTL),
                      color: sel ? '#fff' : '#64748b',
                    }}>
                      {d.label.slice(0, 2).toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Interval */}
        {form.schedule.mode === 'interval' && (
          <View>
            <Text style={labelStyle}>{t('reminders.form.intervalEvery')}</Text>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[2], alignItems: 'center' }}>
              <TextInput
                style={[inputStyle, { width: 80, textAlign: 'center', fontSize: 18, fontFamily: getFont('black', isRTL) }]}
                value={String(form.schedule.interval?.every || 1)}
                onChangeText={v => setSchedule({
                  interval: { ...(form.schedule.interval || {}), every: Number(v) || 1, unit: form.schedule.interval?.unit || 'hour' }
                })}
                keyboardType="number-pad"
              />
              {['minute', 'hour', 'day'].map(u => {
                const active = (form.schedule.interval?.unit || 'hour') === u;
                return (
                  <TouchableOpacity
                    key={u}
                    onPress={() => setSchedule({
                      interval: { ...(form.schedule.interval || {}), unit: u }
                    })}
                    style={{
                      flex: 1, height: 50, alignItems: 'center', justifyContent: 'center',
                      ...(active
                        ? {
                            borderRadius: 14, backgroundColor: COLORS.primary[600],
                            borderWidth: 1.5, borderColor: COLORS.primary[600],
                          }
                        : neuRaisedStyle(NEU_BG, 0.6, 14)),
                    }}
                  >
                    <Text style={{
                      fontSize: 13, fontFamily: getFont('bold', isRTL),
                      color: active ? '#fff' : '#475569',
                    }}>
                      {t(`reminders.interval.unit.${u}`)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Prayer */}
        {form.schedule.mode === 'prayer' && (
          <View style={{ gap: SPACING[4] }}>
            <View>
              <Text style={labelStyle}>{t('reminders.form.prayer')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {PRAYERS.map(p => {
                  const active = form.schedule.prayer?.name === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setSchedule({
                        prayer: { ...(form.schedule.prayer || {}), name: p, direction: form.schedule.prayer?.direction || 'before', offsetMin: form.schedule.prayer?.offsetMin ?? 10 }
                      })}
                      style={{
                        paddingHorizontal: 16, paddingVertical: 10,
                        ...(active
                          ? {
                              borderRadius: 14, backgroundColor: COLORS.primary[600],
                              borderWidth: 1.5, borderColor: COLORS.primary[600],
                            }
                          : neuRaisedStyle(NEU_BG, 0.6, 14)),
                      }}
                    >
                      <Text style={{
                        fontSize: 13, fontFamily: getFont('bold', isRTL),
                        color: active ? '#fff' : '#475569',
                      }}>
                        {t(`reminders.prayer.${p.toLowerCase()}`)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
              {['before', 'after'].map(dir => {
                const active = (form.schedule.prayer?.direction || 'before') === dir;
                return (
                  <TouchableOpacity
                    key={dir}
                    onPress={() => setSchedule({ prayer: { ...(form.schedule.prayer || {}), direction: dir } })}
                    style={{
                      flex: 1, height: 50, alignItems: 'center', justifyContent: 'center',
                      ...neuRaisedStyle(active ? COLORS.primary[50] : NEU_BG, 0.6, 14),
                      ...(active ? { borderColor: COLORS.primary[300] } : null),
                    }}
                  >
                    <Text style={{
                      fontSize: 14, fontFamily: getFont('bold', isRTL),
                      color: active ? COLORS.primary[700] : '#64748b',
                    }}>
                      {t(`reminders.${dir}`)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View>
              <Text style={labelStyle}>{t('reminders.form.minutes')}</Text>
              <TextInput
                style={[inputStyle, { width: 110, textAlign: 'center', fontSize: 18, fontFamily: getFont('black', isRTL) }]}
                value={String(form.schedule.prayer?.offsetMin ?? 10)}
                onChangeText={v => setSchedule({ prayer: { ...(form.schedule.prayer || {}), offsetMin: Number(v) || 0 } })}
                keyboardType="number-pad"
              />
            </View>
          </View>
        )}

        {/* Action buttons */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10, paddingTop: 4 }}>
          <TouchableOpacity
            onPress={onCancel}
            style={{
              flex: 1, height: 54,
              alignItems: 'center', justifyContent: 'center',
              ...neuRaisedStyle(NEU_BG, 0.7, 18),
            }}
          >
            <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#64748b' }}>
              {t('reminders.actions.cancel')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSave}
            style={{
              flex: 2, height: 54, borderRadius: 18,
              backgroundColor: form.title.trim() ? COLORS.primary[600] : '#cbd5e1',
              alignItems: 'center', justifyContent: 'center',
              flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8,
              shadowColor: COLORS.primary[600],
              shadowOpacity: form.title.trim() ? 0.3 : 0,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: form.title.trim() ? 5 : 0,
            }}
          >
            <Save size={16} color="#fff" />
            <Text style={{ fontSize: 15, fontFamily: getFont('bold', isRTL), color: '#fff' }}>
              {t('reminders.actions.save')}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
});

// ─── Due Dialog ───────────────────────────────────────────────────────────────

const DueDialog = memo(({ visible, reminder, onClose, onAck, onSnooze, snoozeMinutes = 10, isRTL }) => {
  const { t } = useTranslation();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={reminder?.title || t('reminders.dueTitle')}
      snapHeight={SCREEN_H * 0.42}
    >
      <View style={{ padding: SPACING[5], gap: SPACING[4] }}>
        <View style={{
          padding: SPACING[5],
          alignItems: 'center', gap: SPACING[3],
          ...neuRaisedStyle(COLORS.primary[50], 0.8, 24),
        }}>
          <View style={{
            width: 64, height: 64, borderRadius: 32,
            backgroundColor: COLORS.primary[600],
            alignItems: 'center', justifyContent: 'center',
            shadowColor: COLORS.primary[600],
            shadowOpacity: 0.35, shadowRadius: 16,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          }}>
            <Bell size={26} color="#fff" strokeWidth={2} />
          </View>
          <Text style={{
            fontSize: 17, fontFamily: getFont('bold', isRTL),
            color: COLORS.primary[700], textAlign: 'center', letterSpacing: -0.3,
          }}>
            {reminder?.title}
          </Text>
          {(reminder?.notes || reminder?.description) && (
            <Text style={{
              fontSize: 13, fontFamily: getFont('regular', isRTL),
              color: '#64748b', textAlign: 'center', lineHeight: 18,
            }}>
              {reminder?.notes || reminder?.description}
            </Text>
          )}
        </View>

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
          <TouchableOpacity
            onPress={() => onSnooze?.(reminder, snoozeMinutes)}
            style={{
              flex: 1, height: 54,
              alignItems: 'center', justifyContent: 'center',
              ...neuRaisedStyle(NEU_BG, 0.7, 18),
            }}
          >
            <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#64748b' }}>
              {t('reminders.actions.snooze')} ({snoozeMinutes}{t('reminders.minutesShort')})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onAck}
            style={{
              flex: 2, height: 54, borderRadius: 18,
              backgroundColor: COLORS.primary[600],
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center', justifyContent: 'center', gap: 8,
              shadowColor: COLORS.primary[600],
              shadowOpacity: 0.3, shadowRadius: 14,
              shadowOffset: { width: 0, height: 6 },
              elevation: 5,
            }}
          >
            <Check size={18} color="#fff" strokeWidth={2.5} />
            <Text style={{ fontSize: 15, fontFamily: getFont('bold', isRTL), color: '#fff' }}>
              {t('reminders.actions.done')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </BottomSheet>
  );
});

// ─── Quick Create — REDESIGNED ────────────────────────────────────────────────

const QuickCreate = memo(({ visible, onClose, onPick, isRTL }) => {
  const { t } = useTranslation();
  const [custom, setCustom] = useState('');
  const OPTIONS = [1, 5, 10, 15, 30, 60];

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('reminders.quick.title')}
      snapHeight={SCREEN_H * 0.52}
    >
      <View style={{ padding: SPACING[5], gap: SPACING[4] }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 10 }}>
          {OPTIONS.map(mins => (
            <TouchableOpacity
              key={mins}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPick(mins); onClose(); }}
              style={{
                paddingHorizontal: 18, paddingVertical: 14,
                flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6,
                ...neuRaisedStyle(NEU_BG, 0.7, 16),
              }}
            >
              <Zap size={12} color={COLORS.primary[500]} strokeWidth={2.5} />
              <Text style={{
                fontSize: 14, fontFamily: getFont('bold', isRTL),
                color: '#1e293b',
              }}>
                {mins}{t('reminders.minutesShort')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={{
          flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10, alignItems: 'center',
          borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: SPACING[4],
        }}>
          <TextInput
            style={{
              flex: 1, height: 50, paddingHorizontal: SPACING[4],
              fontSize: 15, fontFamily: getFont('medium', isRTL),
              color: '#1e293b',
              textAlign: isRTL ? 'right' : 'left',
              ...neuRaisedStyle(NEU_BG, 0.6, 16),
            }}
            placeholder={t('reminders.quick.custom')}
            placeholderTextColor="#cbd5e1"
            keyboardType="number-pad"
            value={custom}
            onChangeText={setCustom}
          />
          <TouchableOpacity
            onPress={() => {
              const n = Number(custom);
              if (!isNaN(n) && n > 0) { onPick(n); onClose(); }
            }}
            style={{
              height: 50, paddingHorizontal: SPACING[4],
              borderRadius: 16, backgroundColor: COLORS.primary[600],
              alignItems: 'center', justifyContent: 'center',
              shadowColor: COLORS.primary[600],
              shadowOpacity: 0.25, shadowRadius: 10,
              shadowOffset: { width: 0, height: 4 },
              elevation: 4,
            }}
          >
            <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#fff' }}>
              {t('reminders.actions.add')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </BottomSheet>
  );
});

// ─── Stats Strip ─────────────────────────────────────────────────────────────
// NEW: A compact stats strip below the header showing today's counts

const StatsStrip = memo(({ reminders, settings, isRTL }) => {
  const { t } = useTranslation();
  const today = new Date();
  const todayEntries = buildTimelineEntries(reminders, settings, today);
  const active = reminders.filter(r => r.active).length;
  const dueNow = todayEntries.filter(e => e.status === 'now').length;
  const upcoming = todayEntries.filter(e => e.status === 'upcoming').length;

  return (
    <View style={{
      flexDirection: isRTL ? 'row-reverse' : 'row',
      marginHorizontal: SPACING[4],
      marginBottom: SPACING[1],
      gap: 10,
    }}>
      {[
        { label: t('reminders.stats.active') || 'Active', value: active, color: COLORS.primary[600] },
        { label: t('reminders.stats.today') || 'Today', value: todayEntries.length, color: '#0f172a' },
        { label: t('reminders.stats.upcoming') || 'Upcoming', value: upcoming, color: '#64748b' },
      ].map((stat, i) => (
        <View key={i} style={{
          flex: 1,
          paddingVertical: 12, paddingHorizontal: 10,
          alignItems: 'center',
          ...neuRaisedStyle(NEU_BG, 0.8, 16),
        }}>
          <Text style={{
            fontSize: 22, fontFamily: getFont('black', isRTL),
            color: stat.color, lineHeight: 26, letterSpacing: -0.5,
          }}>
            {stat.value}
          </Text>
          <Text style={{
            fontSize: 10, fontFamily: getFont('medium', isRTL),
            color: '#94a3b8', marginTop: 2, letterSpacing: 0.2,
          }}>
            {stat.label}
          </Text>
        </View>
      ))}
    </View>
  );
});

// ─── Main Screen — REDESIGNED ─────────────────────────────────────────────────

export default function RemindersScreen({ onOpenSettings }) {
  const { t, isRTL } = useTranslation();
  const { primary, gradient } = useBrandScales();
  const insets = useSafeAreaInsets();
  const now = useRef(new Date()).current;
  const remindersRef = useRef([]);

  const [reminders, setReminders] = useState([]);
  const [settings, setSettings] = useState(defaultSettings());
  const [loading, setLoading] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [viewMode, setViewMode] = useState('list'); // list | timeline

  const today = new Date();
  const todayKey = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][today.getDay()];
  const [activeDay, setActiveDay] = useState(todayKey);
 
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [dueModal, setDueModal] = useState({ open: false, reminder: null });

  useEffect(() => {
    remindersRef.current = reminders;
  }, [reminders]);

  const dateForWeekday = useCallback((key) => {
    const n = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(n);
      d.setDate(n.getDate() + i);
      const k = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][d.getDay()];
      if (k === key) return d;
    }
    return n;
  }, []);

  const selectedDate = useMemo(() => dateForWeekday(activeDay), [activeDay, dateForWeekday]);

  const timelineEntries = useMemo(
    () => buildTimelineEntries(reminders, settings, selectedDate),
    [reminders, settings, selectedDate]
  );

  const tabs = useMemo(() => {
    return WEEK_DAYS.map(d => {
      const date = dateForWeekday(d.key);
      const entries = buildTimelineEntries(reminders, settings, date);
      return { key: d.key, label: d.label, count: entries.length };
    });
  }, [reminders, settings, dateForWeekday]);

  const syncPendingOps = useCallback(async () => {
    const ops = await loadPendingOps();
    if (!ops.length) return;

    const successful = [];
    for (const op of ops) {
      try {
        if (op.type === 'create') await createReminderApi(op.data);
        else if (op.type === 'update') await updateReminderApi(op.id, op.data);
        else if (op.type === 'delete') await deleteReminderApi(op.id);
        else if (op.type === 'toggle') await toggleActiveApi(op.id);
        successful.push(op);
      } catch {}
    }

    if (successful.length) {
      const remaining = ops.filter(o => !successful.some(s => s.id === o.id && s.type === o.type));
      await savePendingOps(remaining);
      setPendingCount(remaining.length);
      const rs = await listReminders();
      if (rs) {
        setReminders(rs);
        await rescheduleAllLocal(rs);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [rs, st] = await Promise.all([listReminders(), getUserSettingsApi()]);
        if (!mounted) return;
        setReminders(rs || []);
        if (st) setSettings({ ...defaultSettings(), ...st });
        const ops = await loadPendingOps();
        setPendingCount(ops.length);
        await rescheduleAllLocal(rs || []);
      } catch {}
      finally { if (mounted) setLoading(false); }
    })();
    return () => { mounted = false; };
  }, []);

  // Socket.IO /reminders — match web useReminderWebSocket
  useEffect(() => {
    let socket = null;
    let mounted = true;

    (async () => {
      try {
        const { accessToken } = await SecureStore.getTokens();
        if (!accessToken || !mounted) return;
        const base = ENV.API_ROOT || String(ENV.BASE_URL || '').replace(/\/api\/v1\/?$/, '');
        socket = io(`${base}/reminders`, {
          transports: ['websocket'],
          auth: { token: accessToken },
          reconnection: true,
          reconnectionAttempts: Infinity,
        });

        socket.on('reminder_due', payload => {
          try { Vibration.vibrate([0, 250, 150, 250]); } catch {}
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          const mapped = apiToUiReminder({
            id: payload?.id || payload?.reminderId,
            title: payload?.title,
            description: payload?.notes,
            soundSettings: payload?.sound,
            schedule: payload?.schedule,
            type: payload?.type,
            priority: payload?.priority,
            isActive: true,
          });
          const existing = remindersRef.current.find(r => r.id === mapped?.id);
          setDueModal({ open: true, reminder: existing || mapped });
        });
      } catch (e) {
        console.warn('reminder socket error', e);
      }
    })();

    return () => {
      mounted = false;
      try { socket?.disconnect(); } catch {}
    };
  }, []);

  const handleDuePayload = useCallback((data) => {
    const id = data?.reminderId || data?.id;
    if (!id) return;
    const found = remindersRef.current.find(r => r.id === id);
    setDueModal({
      open: true,
      reminder: found || apiToUiReminder({ id, title: data?.title, description: data?.body || data?.notes, isActive: true }),
    });
  }, []);

  usePushNotifications(handleDuePayload);

  const onSave = useCallback(async (draft) => {
    setFormOpen(false);
    const payload = {
      ...draft,
      title: (draft.title || '').trim() || t('reminders.untitled'),
      type: 'custom',
      schedule: normalizeSchedule(draft.schedule),
    };

    if (draft.id) {
      const before = reminders;
      setReminders(prev => prev.map(r => r.id === draft.id ? { ...r, ...payload, updatedAt: new Date().toISOString() } : r));
      try {
        const saved = await updateReminderApi(draft.id, payload);
        setReminders(prev => prev.map(r => r.id === saved.id ? saved : r));
        await scheduleLocalReminder(saved);
        await removePendingOp(draft.id, 'update');
      } catch {
        setReminders(before);
        await addPendingOp({ id: draft.id, type: 'update', data: payload });
        setPendingCount(c => c + 1);
      }
    } else {
      const tempId = `temp_${Date.now()}`;
      const optimistic = { ...payload, id: tempId, active: true, _pending: true };
      setReminders(prev => [optimistic, ...prev]);
      try {
        const created = await createReminderApi(payload);
        setReminders(prev => prev.map(r => r.id === tempId ? created : r));
        await scheduleLocalReminder(created);
      } catch {
        setReminders(prev => prev.map(r => r.id === tempId ? { ...r, _pending: true } : r));
        await addPendingOp({ id: tempId, type: 'create', data: payload });
        setPendingCount(c => c + 1);
      }
    }
  }, [reminders, t]);

  const onDelete = useCallback(async (id) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    const before = reminders;
    setReminders(prev => prev.filter(r => r.id !== id));
    try {
      await deleteReminderApi(id);
      await NotificationService.cancelReminderNotification(String(id));
    } catch {
      setReminders(before);
      await addPendingOp({ id, type: 'delete', data: null });
      setPendingCount(c => c + 1);
    }
  }, [reminders]);

  const onToggle = useCallback(async (id) => {
    Haptics.selectionAsync();
    const before = reminders;
    setReminders(prev => prev.map(r => r.id === id ? { ...r, active: !r.active } : r));
    try {
      const saved = await toggleActiveApi(id);
      setReminders(prev => prev.map(r => r.id === id ? { ...r, ...saved } : r));
      await scheduleLocalReminder(saved);
    } catch {
      setReminders(before);
      await addPendingOp({ id, type: 'toggle', data: null });
      setPendingCount(c => c + 1);
    }
  }, [reminders]);

  const onAck = useCallback(async (rem) => {
    try {
      const saved = await markCompletedApi(rem.id);
      setReminders(prev => prev.map(r => r.id === rem.id ? { ...r, ...saved } : r));
      await scheduleLocalReminder(saved);
    } catch {}
  }, []);

  const onSnooze = useCallback(async (rem, minutes) => {
    if (!rem?.id) return;
    try {
      const mins = Number(minutes) || settings?.defaultSnooze || 10;
      const saved = await snoozeApi(rem.id, mins);
      setReminders(prev => prev.map(r => r.id === rem.id ? { ...r, ...saved } : r));
      await scheduleLocalReminder(saved);
      setDueModal({ open: false, reminder: null });
    } catch {
      setDueModal({ open: false, reminder: null });
    }
  }, [settings]);

  const quickCreate = useCallback(async (mins) => {
    const n = Number(mins);
    if (isNaN(n) || n <= 0) return;
    const future = new Date(Date.now() + n * 60_000);
    const hh = String(future.getHours()).padStart(2, '0');
    const mm = String(future.getMinutes()).padStart(2, '0');
    const payload = defaultReminder({
      title: t('reminders.quick.defaultTitle'),
      schedule: normalizeSchedule({
        mode: 'once',
        times: [`${hh}:${mm}`],
        startDate: toISODate(future),
        timezone: settings?.timezone || 'Africa/Cairo',
      }),
    });
    const tempId = `temp_${Date.now()}`;
    setReminders(prev => [{ ...payload, id: tempId, active: true, _pending: true }, ...prev]);
    try {
      const created = await createReminderApi(payload);
      setReminders(prev => prev.map(r => r.id === tempId ? created : r));
      await scheduleLocalReminder(created);
    } catch {
      await addPendingOp({ id: tempId, type: 'create', data: payload });
      setPendingCount(c => c + 1);
    }
  }, [settings, t]);

  const sortedReminders = useMemo(() => {
    const getFirstTimeMinutes = (reminder) => {
      const times = reminder?.schedule?.times;
      if (!Array.isArray(times) || times.length === 0) return 24 * 60;
      const sorted = [...times].sort();
      const [hStr, mStr] = (sorted[0] || '00:00').split(':');
      return (Number(hStr) || 0) * 60 + (Number(mStr) || 0);
    };

    const dayIds = new Set(timelineEntries.map(e => e.reminderId));
    // Filter list by selected weekday occurrences (tabs are functional)
    const base = reminders.filter(r => dayIds.has(r.id));
    return [...base].sort((a, b) => getFirstTimeMinutes(a) - getFirstTimeMinutes(b));
  }, [reminders, timelineEntries]);

  // ── Loading skeleton ──
  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
        {/* Header skeleton */}
        <View style={{
          backgroundColor: COLORS.primary[600],
          paddingHorizontal: SPACING[4], paddingVertical: SPACING[5],
          margin: 5, marginBottom: SPACING[3],
          borderRadius: RADIUS['2xl'],
          opacity: 0.85,
        }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.25)' }} />
            <View>
              <View style={{ height: 20, width: 140, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.3)', marginBottom: 8 }} />
              <View style={{ height: 12, width: 90, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.2)' }} />
            </View>
          </View>
        </View>
        {/* Stats strip skeleton */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', marginHorizontal: SPACING[4], gap: 10, marginBottom: SPACING[4] }}>
          {[1, 2, 3].map(i => (
            <View key={i} style={{ flex: 1, height: 64, ...neuRaisedStyle(NEU_BG, 0.6, 16) }} />
          ))}
        </View>
        {/* Day tabs skeleton */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', paddingHorizontal: SPACING[4], gap: 8, marginBottom: SPACING[4] }}>
          {[1, 2, 3, 4, 5, 6].map(i => (
            <View key={i} style={{ width: 52, height: 58, ...neuRaisedStyle(NEU_BG, 0.6, 18) }} />
          ))}
        </View>
        {/* Cards skeleton */}
        {[1, 2, 3].map(i => (
          <View key={i} style={{
            marginHorizontal: SPACING[4], marginBottom: 12,
            padding: SPACING[4],
            ...neuRaisedStyle(NEU_BG, 0.7, 22),
            opacity: 1 - i * 0.18,
          }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
              <View style={{ width: 76, height: 60, borderRadius: 16, backgroundColor: '#e8ecf3' }} />
              <View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
                <View style={{ height: 14, width: '70%', borderRadius: 7, backgroundColor: '#e8ecf3' }} />
                <View style={{ height: 10, width: '45%', borderRadius: 5, backgroundColor: '#eef1f7' }} />
              </View>
              <View style={{ width: 46, height: 26, borderRadius: 13, backgroundColor: '#e8ecf3' }} />
            </View>
          </View>
        ))}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        decelerationRate="normal"
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Header (matches Inbox / exercise 3D language) ── */}
        <Reanimated.View entering={FadeInDown.duration(350).springify()} style={HS.headerShell}>
          <LinearGradient
            colors={[gradient.from, primary[700], gradient.via || primary[700]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={HS.headerInner}>
            <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -40, start: -80, backgroundColor: 'rgba(255,255,255,0.06)' }} />
            <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -40, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
            <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

            {/* Top row: title + actions */}
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
              <Reanimated.View entering={ZoomIn.delay(40).duration(320)} style={HS.headerIcon}>
                <Bell size={20} color="#fff" strokeWidth={2} />
              </Reanimated.View>

              <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
                <Text style={{ fontSize: 20, fontFamily: getFont('black', isRTL), color: '#fff', letterSpacing: -0.3, lineHeight: 24, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                  {t('reminders.title')}
                </Text>
                <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: 'rgba(255,255,255,0.55)', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                  {t('reminders.subtitle')}
                </Text>
              </Reanimated.View>

              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, flexShrink: 0 }}>
                {!!onOpenSettings && (
                  <TouchableOpacity
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpenSettings(); }}
                    activeOpacity={0.85}
                    style={HS.headerBtn}>
                    <Settings2 size={18} color="#fff" strokeWidth={2} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setQuickOpen(true); }}
                  activeOpacity={0.85}
                  style={HS.headerBtn}>
                  <Zap size={18} color="#fff" strokeWidth={2} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setEditing(null); setFormOpen(true); }}
                  activeOpacity={0.85}
                  style={[HS.headerBtn, { width: undefined, paddingHorizontal: 12, flexDirection: isRTL ? 'row-reverse' : 'row', gap: 5, backgroundColor: '#fff' }]}>
                  <Plus size={14} color={primary[700]} strokeWidth={2.5} />
                  <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: primary[700] }}>
                    {t('reminders.actions.createNew')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: 'rgba(255,255,255,0.18)' }} />

            {/* Days inside header */}
            <View style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
              <WeekDayTabs tabs={tabs} activeDay={activeDay} setActiveDay={setActiveDay} isRTL={isRTL} tone="onPrimary" />
            </View>

            {/* List / Timeline under days (unified HeaderTabs) */}
            <HeaderTabs
              tabs={[
                { key: 'list', label: t('reminders.view.list'), Icon: LayoutList },
                { key: 'timeline', label: t('reminders.view.timeline'), Icon: AlarmClock },
              ]}
              active={viewMode}
              onChange={setViewMode}
              isRTL={isRTL}
              showCount={false}
            />
          </LinearGradient>
        </Reanimated.View>

        {/* Pending banner */}
        <PendingBanner count={pendingCount} onRetry={syncPendingOps} isRTL={isRTL} />

        {/* Content */}
        <Reanimated.View entering={FadeInDown.duration(300)} style={{ marginTop: SPACING[2] }}>
          {viewMode === 'timeline' ? (
            <TimelineView entries={timelineEntries} isRTL={isRTL} />
          ) : sortedReminders.length === 0 ? (
            <View style={{
              alignItems: 'center', justifyContent: 'center',
              paddingVertical: SPACING[12],
              marginHorizontal: SPACING[4],
            }}>
              <View style={{
                width: 80, height: 80, borderRadius: RADIUS.xl,
                ...neuRaisedStyle(NEU_BG, 0.9, RADIUS.xl),
                alignItems: 'center', justifyContent: 'center',
                marginBottom: SPACING[4],
              }}>
                <BellOff size={32} color="#cbd5e1" strokeWidth={1.5} />
              </View>
              <Text style={{
                fontFamily: getFont('bold', isRTL), fontSize: 16,
                color: '#64748b', letterSpacing: -0.2,
              }}>
                {t('reminders.empty.title')}
              </Text>
              <Text style={{
                fontFamily: getFont('medium', isRTL), fontSize: 13,
                color: '#94a3b8', marginTop: 6, textAlign: 'center',
              }}>
                {t('reminders.empty.hint')}
              </Text>
              <TouchableOpacity
                onPress={() => { setEditing(null); setFormOpen(true); }}
                style={{
                  marginTop: SPACING[5],
                  flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 7,
                  backgroundColor: primary[600],
                  paddingHorizontal: SPACING[5], paddingVertical: 13,
                  borderRadius: RADIUS.lg,
                  shadowColor: primary[600],
                  shadowOpacity: 0.3, shadowRadius: 14,
                  shadowOffset: { width: 0, height: 6 },
                  elevation: 5,
                }}
              >
                <Plus size={15} color="#fff" strokeWidth={2.5} />
                <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#fff' }}>
                  {t('reminders.actions.createNew')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            sortedReminders.map(r => (
              <ReminderCard
                key={r.id}
                reminder={r}
                now={now}
                settings={settings}
                isRTL={isRTL}
                onEdit={() => { setEditing(r); setFormOpen(true); }}
                onDelete={() => onDelete(r.id)}
                onToggle={() => onToggle(r.id)}
              />
            ))
          )}
        </Reanimated.View>
      </ScrollView>

      {/* Bottom Sheets */}
      <BottomSheet
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('reminders.form.editTitle') : t('reminders.form.newTitle')}
        snapHeight={SCREEN_H * 0.80}
      >
        <ReminderForm
          key={editing?.id || 'new'}
          initial={editing || defaultReminder()}
          onSave={onSave}
          onCancel={() => setFormOpen(false)}
          settings={settings}
          isRTL={isRTL}
        />
      </BottomSheet>

      <QuickCreate
        visible={quickOpen}
        onClose={() => setQuickOpen(false)}
        onPick={quickCreate}
        isRTL={isRTL}
      />

      <DueDialog
        visible={dueModal.open}
        reminder={dueModal.reminder}
        onClose={() => setDueModal({ open: false, reminder: null })}
        onSnooze={onSnooze}
        snoozeMinutes={settings?.defaultSnooze || 10}
        onAck={() => {
          if (dueModal.reminder) onAck(dueModal.reminder);
          setDueModal({ open: false, reminder: null });
        }}
        isRTL={isRTL}
      />
    </SafeAreaView>
  );
}

const HS = StyleSheet.create({
  headerShell: {
    margin: 5,
    borderRadius: RADIUS['2xl'],
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 5, height: 7 },
    elevation: 12,
  },
  headerInner: {
    borderRadius: RADIUS['2xl'],
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.32)',
    paddingBottom: SPACING[1],
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.3,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1.3,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
  },
});