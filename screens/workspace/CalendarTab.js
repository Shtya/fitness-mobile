// CalendarTab.js — Production-ready, RTL-safe, fully localized
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, Animated, Dimensions, Platform, KeyboardAvoidingView, Pressable, Switch, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Reanimated, { useSharedValue, useAnimatedStyle, withSpring, withSequence, withTiming, FadeIn, FadeInDown } from 'react-native-reanimated';
import { ChevronLeft, ChevronRight, Plus, X, Check, Clock, CalendarDays, Target, WifiOff, Users, Bell, CreditCard, ClipboardList, RepeatIcon, Edit3, Trash2, Circle, CheckCircle2, AlignLeft, Calendar, AlertCircle, Sparkles, Settings, Volume2, VolumeX, Timer } from 'lucide-react-native';

import apiClient from '../../helpers/apiClient';
import NotificationService from '../../helpers/NotificationService';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, neuInsetStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import HeaderTabs from '../../components/atoms/HeaderTabs';

const { height: SH } = Dimensions.get('window');

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Returns "YYYY-MM-DD" using LOCAL device date (fixes the +1 day UTC bug) */
function localDateStr(d) {
  if (!d) return '';
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today as "YYYY-MM-DD" from device local clock */
function todayStr() {
  return localDateStr(new Date());
}

/** "HH:MM" from device local clock */
function nowTimeStr() {
  const n = new Date();
  return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
}

/** Normalize free-text time to HH:MM so local schedule matches backend Cairo cron. */
function normalizeTimeStr(raw) {
  if (!raw) return '';
  const m = String(raw).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(raw).trim();
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return String(raw).trim();
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Compare two date strings or Date objects by local date only */
function isSameLocalDate(a, b) {
  return localDateStr(a) === localDateStr(b);
}

// ─── Constants ───────────────────────────────────────────────────────────────

const TYPE_CONFIG = {
  all: { hex: COLORS.primary[400], Icon: ClipboardList },
  habit: { hex: '#10b981', Icon: Target },
  task: { hex: COLORS.primary[500], Icon: CheckCircle2 },
  meeting: { hex: '#a855f7', Icon: Users },
  reminder: { hex: '#f59e0b', Icon: Bell },
  billing: { hex: '#f43f5e', Icon: CreditCard },
};

const DEFAULT_TYPES = [
  { id: 'all', nameKey: 'calendar.types.all', hex: COLORS.primary[400] },
  { id: 'habit', nameKey: 'calendar.types.habit', hex: '#10b981' },
  { id: 'task', nameKey: 'calendar.types.task', hex: COLORS.primary[500] },
  { id: 'meeting', nameKey: 'calendar.types.meeting', hex: '#a855f7' },
  { id: 'reminder', nameKey: 'calendar.types.reminder', hex: '#f59e0b' },
  { id: 'billing', nameKey: 'calendar.types.billing', hex: '#f43f5e' },
];

/** Always keep the synthetic "all" tab first — server eventTypes often omit it. */
function normalizeEventTypes(list) {
  const incoming = Array.isArray(list) && list.length ? list : DEFAULT_TYPES;
  const withoutAll = incoming.filter(tp => tp && tp.id !== 'all');
  return [
    { id: 'all', nameKey: 'calendar.types.all', hex: COLORS.primary[400] },
    ...withoutAll.map(tp => {
      const def = DEFAULT_TYPES.find(d => d.id === tp.id);
      return {
        ...tp,
        nameKey: tp.nameKey || def?.nameKey || undefined,
        hex: tp.hex || tp.color || def?.hex || COLORS.primary[500],
      };
    }),
  ];
}

/** Prefer translated key, then server `name` — never expose raw UUID ids in UI. */
function typeDisplayName(type, t) {
  if (!type) return '';
  const id = String(type.id || '');
  const key = type.nameKey || (id && !/^[0-9a-f-]{36}$/i.test(id) ? `calendar.types.${id}` : null);
  if (key) {
    const translated = t(key);
    if (translated && translated !== key) return translated;
  }
  if (type.name && String(type.name).trim()) return String(type.name).trim();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return t('calendar.types.custom') || 'Custom';
  }
  return id;
}

const CAL_STORAGE_KEY = '@so7bafit_calendar_v1';
const CAL_PENDING_KEY = '@so7bafit_calendar_pending_v1';
const RECURRENCE_OPTIONS = ['none', 'daily', 'weekly', 'monthly', 'every_x_days', 'custom'];

const EVERY_X_DAY_INTERVALS = [2, 3, 4, 5, 6, 7];

/** Week starts Saturday (matches calendar grid). `id` = JS Date.getDay(). */
const WEEKDAY_DEFS = [
  { id: 6, key: 'saturday' },
  { id: 0, key: 'sunday' },
  { id: 1, key: 'monday' },
  { id: 2, key: 'tuesday' },
  { id: 3, key: 'wednesday' },
  { id: 4, key: 'thursday' },
  { id: 5, key: 'friday' },
];

function buildWeekdayOptions(t) {
  return WEEKDAY_DEFS.map(d => ({
    id: d.id,
    label: t(`calendar.weekdays.${d.key}`) || d.key,
  }));
}

function rtlVisualList(list, isRTL) {
  return isRTL ? [...(list || [])].reverse() : list || [];
}
const MONTH_KEYS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// ─── Storage helpers ─────────────────────────────────────────────────────────

async function loadCalendarState() {
  try {
    const raw = await AsyncStorage.getItem(CAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const completions = parsed.completions?.completions ?? parsed.completions ?? {};
      return { ...parsed, completions, eventTypes: normalizeEventTypes(parsed.eventTypes) };
    }
  } catch {}
  return { items: [], completions: {}, eventTypes: DEFAULT_TYPES };
}

async function saveCalendarState(state) {
  try {
    await AsyncStorage.setItem(CAL_STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

async function loadPendingChanges() {
  try {
    const raw = await AsyncStorage.getItem(CAL_PENDING_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function savePendingChanges(changes) {
  try {
    await AsyncStorage.setItem(CAL_PENDING_KEY, JSON.stringify(changes));
  } catch {}
}

// ─── Data helpers ─────────────────────────────────────────────────────────────

function normalizeItems(raw = []) {
  return raw.map(item => ({
    ...item,
    type: item.type || item.typeKey || 'task',
    startDate: localDateStr(item.startDate) || item.startDate,
  }));
}

function getMonthWeeks(year, month, startOfWeek = 6) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const offset = (first.getDay() - startOfWeek + 7) % 7;
  const days = [];
  for (let i = 0; i < offset; i++) days.push(null);
  for (let i = 1; i <= last.getDate(); i++) days.push(new Date(year, month, i));
  const tail = (7 - (days.length % 7)) % 7;
  for (let i = 0; i < tail; i++) days.push(null);
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

function getItemsForDate(items, date) {
  if (!date) return [];
  const ds = localDateStr(date);
  return items.filter(item => {
    const itemStart = localDateStr(item.startDate);
    if (!item.recurrence || item.recurrence === 'none') return itemStart === ds;
    const sd = new Date(itemStart + 'T00:00:00');
    const target = new Date(ds + 'T00:00:00');
    if (target < sd) return false;
    const diff = Math.round((target - sd) / 86400000);
    switch (item.recurrence) {
      case 'daily':
        return diff % (item.recurrenceInterval || 1) === 0;
      case 'weekly':
        return diff % (7 * (item.recurrenceInterval || 1)) === 0;
      case 'monthly':
        return target.getDate() === sd.getDate();
      case 'custom':
        return Array.isArray(item.recurrenceDays) && item.recurrenceDays.includes(target.getDay()) && diff >= 0;
      case 'every_x_days':
        return diff % (item.recurrenceInterval || 1) === 0;
      default:
        return false;
    }
  });
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonPulse({ width, height, radius = 12 }) {
  const opacity = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(opacity, { toValue: 0.7, duration: 800, useNativeDriver: true }), Animated.timing(opacity, { toValue: 0.3, duration: 800, useNativeDriver: true })])).start();
  }, []);
  return (
    <Animated.View
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: `${COLORS.primary[200]}`,
        opacity,
      }}
    />
  );
}

function CalendarSkeleton({ isRTL }) {
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      {/* Neu header card */}
      <View style={{ margin: 5, borderRadius: RADIUS['2xl'], ...neuRaisedStyle(COLORS.primary[700], 1.1, RADIUS['2xl']), overflow: 'hidden' }}>
        <View style={{ backgroundColor: COLORS.primary[800], padding: SPACING[5], paddingBottom: SPACING[4] }}>
          <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING[4] }}>
            <View style={{ flexDirection: row, alignItems: 'center', gap: SPACING[3] }}>
              <SkeletonPulse width={36} height={36} radius={RADIUS.lg} />
              <View style={{ gap: 8 }}>
                <SkeletonPulse width={72} height={10} radius={5} />
                <SkeletonPulse width={120} height={24} radius={8} />
              </View>
              <SkeletonPulse width={36} height={36} radius={RADIUS.lg} />
            </View>
            <View style={{ flexDirection: row, gap: 8 }}>
              <SkeletonPulse width={36} height={36} radius={RADIUS.lg} />
              <SkeletonPulse width={72} height={36} radius={RADIUS.lg} />
            </View>
          </View>
          <View style={{ flexDirection: row, gap: 8 }}>
            {[0, 1, 2, 3, 4].map(i => (
              <SkeletonPulse key={i} width={68} height={30} radius={RADIUS.full} />
            ))}
          </View>
        </View>
      </View>

      {/* Mini calendar grid */}
      <View style={{ marginHorizontal: SPACING[3], marginTop: SPACING[2], padding: SPACING[4], ...neuRaisedStyle(NEU_BG, 1, RADIUS['2xl']) }}>
        <View style={{ flexDirection: row, marginBottom: SPACING[2] }}>
          {[0, 1, 2, 3, 4, 5, 6].map(i => (
            <View key={i} style={{ flex: 1, alignItems: 'center' }}>
              <SkeletonPulse width={18} height={10} radius={5} />
            </View>
          ))}
        </View>
        {[0, 1, 2, 3, 4].map(wi => (
          <View key={wi} style={{ flexDirection: row, marginBottom: 6 }}>
            {[0, 1, 2, 3, 4, 5, 6].map(di => (
              <View key={di} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                <SkeletonPulse width={34} height={34} radius={17} />
              </View>
            ))}
          </View>
        ))}
      </View>

      {/* Day hint / empty state placeholder */}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING[6], gap: 12 }}>
        <SkeletonPulse width={64} height={64} radius={32} />
        <SkeletonPulse width={160} height={14} radius={6} />
        <SkeletonPulse width={120} height={10} radius={5} />
      </View>
    </View>
  );
}

// ─── Pending Banner ───────────────────────────────────────────────────────────

function PendingBanner({ count, isRTL, t }) {
  if (!count) return null;
  return (
    <Reanimated.View entering={FadeInDown.duration(280).springify()}>
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: SPACING[2],
          marginHorizontal: SPACING[4],
          marginTop: SPACING[3],
          paddingHorizontal: SPACING[3],
          paddingVertical: SPACING[2],
          backgroundColor: 'rgba(245,158,11,0.08)',
          borderRadius: RADIUS.xl,
          borderWidth: 1,
          borderColor: 'rgba(245,158,11,0.2)',
        }}>
        <WifiOff size={13} color='#f59e0b' strokeWidth={2.5} />
        <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#b45309', flex: 1, textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }}>{t('calendar.pendingChanges', { count })}</Text>
      </View>
    </Reanimated.View>
  );
}

// ─── Bottom Sheet ─────────────────────────────────────────────────────────────

function BottomSheet({ visible, onClose, children, title, insets, isRTL, scrollable = true }) {
  const translateY = useRef(new Animated.Value(SH)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(false);
  const sheetMaxH = SH * 0.88;

  useHideFloatingBar(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([Animated.spring(translateY, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 1 }), Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true })]).start();
    } else {
      Animated.parallel([Animated.timing(translateY, { toValue: SH, duration: 260, useNativeDriver: true }), Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true })]).start(() => setMounted(false));
    }
  }, [visible]);

  if (!mounted) return null;

  const fontBlack = getFont('black', isRTL);

  return (
    <View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: 0, zIndex: 9990000 }}>
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          start: 0,
          end: 0,
          bottom: 0,
          backgroundColor: 'rgba(15,23,42,0.72)',
          opacity,
        }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          bottom: 0,
          start: 0,
          end: 0,
          backgroundColor: NEU_PAGE,
          borderTopStartRadius: RADIUS['3xl'],
          borderTopEndRadius: RADIUS['3xl'],
          maxHeight: sheetMaxH,
          height: sheetMaxH,
          transform: [{ translateY }],
          paddingBottom: insets?.bottom || 0,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.85)',
          shadowColor: '#64748b',
          shadowOpacity: 0.35,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: -6 },
          elevation: 20,
        }}>
        {/* Drag handle */}
        <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#cbd5e1' }} />
        </View>
        {title && (
          <View
            style={{
              marginHorizontal: SPACING[4],
              marginTop: SPACING[1],
              marginBottom: SPACING[3],
              paddingHorizontal: SPACING[4],
              paddingVertical: SPACING[3],
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              ...neuRaisedStyle(NEU_BG, 1, RADIUS.xl),
            }}>
            <Text style={{ flex: 1, fontSize: 16, fontFamily: fontBlack, color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.85}
              style={{
                width: 34,
                height: 34,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                ...neuRaisedStyle(NEU_BG, 0.75, RADIUS.md),
              }}>
              <X size={14} color='#64748b' strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        )}
        {scrollable ? (
          <ScrollView
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            decelerationRate={0.92}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps='handled'
            keyboardDismissMode='on-drag'
            nestedScrollEnabled
            bounces
            contentContainerStyle={{ paddingBottom: 32, flexGrow: 1 }}>
            {children}
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>{children}</View>
        )}
      </Animated.View>
    </View>
  );
}

// ─── Day Items Sheet ──────────────────────────────────────────────────────────

function DayItemsSheet({ visible, onClose, date, items, completions, types, onToggle, onEdit, onDelete, onAdd, isRTL, t, insets, pendingChanges }) {
  const fontBold = getFont('bold', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const fontBlack = getFont('black', isRTL);
  if (!date) return null;

  const isToday = localDateStr(date) === todayStr();
  const done = items.filter(item => !!completions[`${item.id}_${localDateStr(date)}`]).length;
  const weekdayStr = date.toLocaleDateString(isRTL ? 'ar-EG' : 'en-US', { weekday: 'long' });
  const pct = items.length > 0 ? (done / items.length) * 100 : 0;

  return (
    <BottomSheet visible={visible} onClose={onClose} insets={insets} isRTL={isRTL}>
      {/* 3D header card */}
      <View
        style={{
          marginHorizontal: SPACING[4],
          marginTop: SPACING[2],
          marginBottom: SPACING[3],
          borderRadius: RADIUS.xl,
          shadowColor: COLORS.primary[900],
          shadowOpacity: 0.42,
          shadowRadius: 14,
          shadowOffset: { width: 4, height: 8 },
          elevation: 12,
        }}>
        <LinearGradient
          colors={[COLORS.primary[800], COLORS.primary[700], COLORS.secondary[600]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: RADIUS.xl,
            padding: SPACING[4],
            overflow: 'hidden',
            borderWidth: 1.4,
            borderColor: 'rgba(255,255,255,0.35)',
          }}>
          <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1.5, backgroundColor: 'rgba(255,255,255,0.4)' }} />
          <View style={{ position: 'absolute', top: -30, end: -30, width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(255,255,255,0.06)' }} />
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              {isToday && (
                <View
                  style={{
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: RADIUS.lg,
                    marginBottom: 6,
                    alignSelf: isRTL ? 'flex-end' : 'flex-start',
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.28)',
                  }}>
                  <Sparkles size={9} color='rgba(255,255,255,0.9)' />
                  <Text style={{ fontSize: 9, fontFamily: fontBold, color: 'rgba(255,255,255,0.9)', letterSpacing: 0.8, textTransform: 'uppercase' }}>{t('calendar.today')}</Text>
                </View>
              )}
              <Text style={{ fontSize: 11, fontFamily: fontMedium, color: 'rgba(255,255,255,0.6)', marginBottom: 2, textAlign: isRTL ? 'right' : 'left' }}>{weekdayStr}</Text>
              <Text style={{ fontSize: 22, fontFamily: fontBlack, color: '#fff', letterSpacing: -0.5, textAlign: isRTL ? 'right' : 'left' }}>
                {date.getDate()} {t(`calendar.${MONTH_KEYS[date.getMonth()]}`)} {date.getFullYear()}
              </Text>
            </View>
            <View
              style={{
                minWidth: 68,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: RADIUS.lg,
                alignItems: 'center',
                backgroundColor: 'rgba(255,255,255,0.14)',
                borderWidth: 1.2,
                borderColor: 'rgba(255,255,255,0.3)',
              }}>
              <Text style={{ fontSize: 24, fontFamily: fontBlack, color: '#fff', lineHeight: 28 }}>
                {done}/{items.length}
              </Text>
              <Text style={{ fontSize: 9, fontFamily: fontBold, color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase', letterSpacing: 0.6 }}>{t('calendar.completed')}</Text>
            </View>
          </View>
          {items.length > 0 && (
            <View style={{ marginTop: SPACING[3] }}>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
                <View style={{ height: '100%', borderRadius: 3, backgroundColor: '#fff', width: `${pct}%` }} />
              </View>
            </View>
          )}
        </LinearGradient>
      </View>

      {/* Add button — 3D */}
      <View style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
        <TouchableOpacity
          onPress={onAdd}
          activeOpacity={0.88}
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: SPACING[2],
            height: 46,
            borderRadius: RADIUS.lg,
            ...neuRaisedStyle(NEU_BG, 0.95, RADIUS.lg),
          }}>
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: `${COLORS.primary[500]}18`,
              borderWidth: 1,
              borderColor: `${COLORS.primary[400]}35`,
            }}>
            <Plus size={14} color={COLORS.primary[600]} strokeWidth={2.5} />
          </View>
          <Text style={{ fontSize: 13, fontFamily: fontBold, color: COLORS.primary[700] }}>{t('calendar.addToThisDay')}</Text>
        </TouchableOpacity>
      </View>

      {/* Items list */}
      {items.length === 0 ? (
        <Reanimated.View entering={FadeIn.duration(350)} style={{ alignItems: 'center', paddingVertical: SPACING[8] }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: SPACING[3],
              ...neuRaisedStyle(NEU_BG, 0.9, 20),
            }}>
            <CalendarDays size={28} color={COLORS.primary[400]} strokeWidth={1.5} />
          </View>
          <Text style={{ fontSize: 14, fontFamily: fontBold, color: '#334155' }}>{t('calendar.noTasksTitle')}</Text>
          <Text style={{ fontSize: 12, fontFamily: fontMedium, color: '#94a3b8', marginTop: 4 }}>{t('calendar.noTasksSubtitle')}</Text>
        </Reanimated.View>
      ) : (
        <View style={{ paddingHorizontal: SPACING[4], gap: SPACING[2], paddingBottom: SPACING[8] }}>
          {items.map((item, idx) => {
            const type = types.find(tp => tp.id === item.type);
            const rawHex = type?.hex || type?.color || TYPE_CONFIG[item.type]?.hex || COLORS.primary[500];
            const hex = typeof rawHex === 'string' && /^#[0-9A-Fa-f]{6}/.test(rawHex) ? rawHex.slice(0, 7) : COLORS.primary[500];
            const TypeIcon = TYPE_CONFIG[item.type]?.Icon || TYPE_CONFIG.task.Icon || ClipboardList;
            const key = `${item.id}_${localDateStr(date)}`;
            const isDone = !!completions[key];
            const pend = pendingChanges.some(c => c.payload?.itemId === item.id);

            return (
              <Reanimated.View
                key={item.id}
                entering={FadeInDown.delay(idx * 45)
                  .duration(260)
                  .springify()}>
                <View
                  style={{
                    ...neuRaisedStyle(isDone ? '#e9edf4' : NEU_BG, 0.9, RADIUS.lg),
                    opacity: isDone ? 0.78 : 1,
                  }}>
                  <View style={{ position: 'absolute', top: 10, bottom: 10, start: 0, width: 3, borderRadius: 2, backgroundColor: hex }} />
                  {pend && (
                    <View style={{ position: 'absolute', top: 6, end: 6, zIndex: 2 }}>
                      <AlertCircle size={10} color='#f59e0b' strokeWidth={2.5} />
                    </View>
                  )}
                  <View
                    style={{
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                      alignItems: 'center',
                      paddingVertical: SPACING[3],
                      paddingHorizontal: SPACING[4],
                      paddingStart: SPACING[5],
                      gap: SPACING[3],
                    }}>
                    <TouchableOpacity
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        onToggle(item.id, date);
                      }}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                        ...neuRaisedStyle(isDone ? '#ecfdf5' : NEU_BG, 0.65, 12),
                      }}>
                      {isDone ? <CheckCircle2 size={18} color='#22c55e' strokeWidth={2.5} /> : <Circle size={18} color='#94a3b8' strokeWidth={1.8} />}
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 14,
                          fontFamily: fontBold,
                          color: isDone ? '#94a3b8' : '#1e293b',
                          textDecorationLine: isDone ? 'line-through' : 'none',
                          textAlign: isRTL ? 'right' : 'left',
                        }}
                        numberOfLines={1}>
                        {item.title}
                      </Text>
                      {item.note ? (
                        <Text style={{ fontSize: 11, fontFamily: fontMedium, color: '#94a3b8', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                          {item.note}
                        </Text>
                      ) : null}
                      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        <View
                          style={{
                            flexDirection: isRTL ? 'row-reverse' : 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: RADIUS.lg,
                            backgroundColor: `${hex}18`,
                            borderWidth: 1.2,
                            borderColor: 'rgba(100,116,139,0.28)',
                          }}>
                          <View
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: 5,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: `${hex}22`,
                            }}>
                            <TypeIcon size={10} color={hex} strokeWidth={2.6} />
                          </View>
                          <Text style={{ fontSize: 10, fontFamily: fontBold, color: hex }}>
                            {typeDisplayName(type || { id: item.type, nameKey: `calendar.types.${item.type}` }, t)}
                          </Text>
                        </View>
                        {item.startTime ? (
                          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, ...neuRaisedStyle(NEU_BG, 0.45, RADIUS.lg) }}>
                            <Clock size={9} color='#64748b' strokeWidth={2} />
                            <Text style={{ fontSize: 10, fontFamily: fontBold, color: '#64748b' }}>{item.startTime}</Text>
                          </View>
                        ) : null}
                        {item.recurrence && item.recurrence !== 'none' ? (
                          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, ...neuRaisedStyle(NEU_BG, 0.45, RADIUS.lg) }}>
                            <RepeatIcon size={9} color='#64748b' strokeWidth={2} />
                            <Text style={{ fontSize: 10, fontFamily: fontMedium, color: '#64748b' }}>{t(`calendar.recurrenceOptions.${item.recurrence}`) || item.recurrence}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 }}>
                      <TouchableOpacity
                        style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.md) }}
                        onPress={() => {
                          onClose();
                          setTimeout(() => onEdit(item), 320);
                        }}>
                        <Edit3 size={13} color={COLORS.primary[500]} strokeWidth={2.2} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{
                          width: 34,
                          height: 34,
                          alignItems: 'center',
                          justifyContent: 'center',
                          ...neuRaisedStyle('#fef2f2', 0.75, RADIUS.md),
                          borderColor: 'rgba(239,68,68,0.22)',
                        }}
                        onPress={() => onDelete(item.id)}>
                        <Trash2 size={13} color='#ef4444' strokeWidth={2.2} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </Reanimated.View>
            );
          })}
        </View>
      )}
    </BottomSheet>
  );
}

// ─── Glass 3D pressable (matches header icon buttons) ─────────────────────────

const HEADER_GLASS = {
  backgroundColor: 'rgba(255,255,255,0.16)',
  borderWidth: 1.3,
  borderTopColor: 'rgba(255,255,255,0.45)',
  borderStartColor: 'rgba(255,255,255,0.35)',
  borderBottomColor: 'rgba(15,48,120,0.35)',
  borderEndColor: 'rgba(15,48,120,0.25)',
  shadowColor: COLORS.primary[900],
  shadowOpacity: 0.35,
  shadowRadius: 6,
  shadowOffset: { width: 2, height: 3 },
  elevation: 5,
};

function GlassPressable({ onPress, style, children, activeScale = 0.9 }) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handlePress = () => {
    scale.value = withSequence(
      withTiming(activeScale, { duration: 70 }),
      withSpring(1, { damping: 12, stiffness: 380 }),
    );
    onPress?.();
  };

  return (
    <Reanimated.View style={animStyle}>
      <TouchableOpacity onPress={handlePress} activeOpacity={0.92} style={style}>
        {children}
      </TouchableOpacity>
    </Reanimated.View>
  );
}

// ─── Calendar Header ──────────────────────────────────────────────────────────

function CalendarHeader({ currentDate, onPrev, onNext, selectedType, onTypeChange, types, onAdd, onSettings, t, isRTL }) {
  const fontBold = getFont('bold', isRTL);
  const fontBlack = getFont('black', isRTL);
  const fontMed = getFont('medium', isRTL);
  const monthName = t(`calendar.${MONTH_KEYS[currentDate.getMonth()]}`);
  const orderedTypes = useMemo(() => normalizeEventTypes(types), [types]);
  const typeTabs = useMemo(
    () =>
      orderedTypes.map(type => {
        const cfg = TYPE_CONFIG[type.id] || TYPE_CONFIG.all;
        return {
          key: type.id,
          label: typeDisplayName(type, t),
          Icon: cfg.Icon || ClipboardList,
        };
      }),
    [orderedTypes, t],
  );

  return (
    <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: COLORS.primary[900], shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
    <LinearGradient
      colors={[COLORS.primary[900], COLORS.primary[800], COLORS.primary[700], COLORS.secondary[700]]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        overflow: 'hidden',
        borderRadius: RADIUS['2xl'],
        borderWidth: 1.5,
        borderTopColor: 'rgba(255,255,255,0.38)',
        borderStartColor: 'rgba(255,255,255,0.28)',
        borderBottomColor: 'rgba(15,34,128,0.45)',
        borderEndColor: 'rgba(15,34,128,0.35)',
      }}>
      <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, top: -100, start: -50, backgroundColor: 'rgba(255,255,255,0.05)' }} />
      <View style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, bottom: -50, end: -30, backgroundColor: 'rgba(255,255,255,0.04)' }} />

      <View style={{ paddingHorizontal: SPACING[5], paddingTop: SPACING[4] }}>
        <View
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: SPACING[4],
          }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
            <GlassPressable onPress={onPrev} style={{ width: 36, height: 36, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
              {isRTL ? <ChevronRight size={16} color='#fff' strokeWidth={2.5} /> : <ChevronLeft size={16} color='#fff' strokeWidth={2.5} />}
            </GlassPressable>

            <View>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5, marginBottom: -12 }}>
                <Calendar size={10} color='rgba(255,255,255,0.55)' />
                <Text style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)', fontFamily: fontMed, letterSpacing: 1, textTransform: 'uppercase' }}>{currentDate.getFullYear()}</Text>
              </View>
              <Text style={{ fontSize: 24, fontFamily: fontBlack, color: '#fff', letterSpacing: -0.5 }}>{monthName}</Text>
            </View>

            <GlassPressable onPress={onNext} style={{ width: 36, height: 36, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
              {isRTL ? <ChevronLeft size={16} color='#fff' strokeWidth={2.5} /> : <ChevronRight size={16} color='#fff' strokeWidth={2.5} />}
            </GlassPressable>
          </View>

          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
            <GlassPressable onPress={onSettings} style={{ width: 36, height: 36, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
              <Settings size={15} color="#fff" strokeWidth={2.2} />
            </GlassPressable>
            <GlassPressable
              onPress={onAdd}
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: SPACING[3],
                height: 36,
                borderRadius: RADIUS.lg,
                backgroundColor: '#fff',
                borderWidth: 1.2,
                borderTopColor: 'rgba(255,255,255,1)',
                borderStartColor: 'rgba(255,255,255,0.95)',
                borderBottomColor: 'rgba(15,48,120,0.16)',
                borderEndColor: 'rgba(15,48,120,0.12)',
                shadowColor: COLORS.primary[900],
                shadowOpacity: 0.28,
                shadowRadius: 6,
                shadowOffset: { width: 2, height: 3 },
                elevation: 6,
              }}>
              <Plus size={14} color={COLORS.primary[600]} strokeWidth={2.5} />
              <Text style={{ fontSize: 12, fontFamily: fontBold, color: COLORS.primary[700] }}>{t('calendar.add')}</Text>
            </GlassPressable>
          </View>
        </View>
      </View>

      {/* Type filter — unified HeaderTabs (Money style) */}
      <HeaderTabs
        tabs={typeTabs}
        active={selectedType}
        onChange={onTypeChange}
        isRTL={isRTL}
        showCount={false}
        layout='fit'
        compact
        contentContainerStyle={{ paddingBottom: SPACING[3] }}
      />
    </LinearGradient>
    </View>
  );
}

// ─── Day cell ─────────────────────────────────────────────────────────────────

function DayDots({ colors, totalCount = 0, light = false }) {
  const visible = (colors || []).slice(0, 3);
  const extra = Math.max(0, (totalCount || colors?.length || 0) - 3);
  if (!visible.length && extra <= 0) return null;

  // Active day (today/selected): white bullets. All other days: black bullets.
  const bulletBg = light ? '#fff' : '#0f172a';
  const plusBg = light ? 'rgba(255,255,255,0.95)' : '#0f172a';
  const plusColor = light ? COLORS.primary[700] : '#fff';

  return (
    <View
      pointerEvents='none'
      style={{
        position: 'absolute',
        bottom: 5,
        start: 5,
        end: 5,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2.5,
        zIndex: 3,
      }}>
      {visible.map((hex, i) => (
        <View
          key={String(i) + '-' + String(hex)}
          style={{
            width: 5,
            height: 5,
            borderRadius: 999,
            backgroundColor: bulletBg,
            borderWidth: light ? 0 : 1,
            borderColor: light ? 'transparent' : 'rgba(255,255,255,0.55)',
          }}
        />
      ))}
      {extra > 0 && (
        <View
          style={{
            minWidth: 10,
            height: 10,
            paddingHorizontal: 2,
            borderRadius: 999,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: plusBg,
            borderWidth: light ? 0 : 1,
            borderColor: light ? 'transparent' : 'rgba(255,255,255,0.55)',
          }}>
          <Text
            style={{
              fontSize: 7,
              fontWeight: '800',
              lineHeight: 8,
              color: plusColor,
              includeFontPadding: false,
            }}>
            +
          </Text>
        </View>
      )}
    </View>
  );
}

function DayCell({ date, isToday, isSel, isWeekend, itemDots, itemCount, onSelect, fontBold }) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const count = itemCount ?? itemDots?.length ?? 0;
  const hasDots = count > 0;
  const active = isToday || isSel;

  const handlePress = () => {
    scale.value = withSequence(
      withTiming(0.86, { duration: 60 }),
      withSpring(1, { damping: 11, stiffness: 360 }),
    );
    Haptics.selectionAsync();
    onSelect(date);
  };

  const numColor = isToday ? '#fff' : isWeekend ? '#94a3b8' : '#334155';

  return (
    <TouchableOpacity
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 }}
      onPress={handlePress}
      activeOpacity={0.85}>
      <Reanimated.View
        style={[
          animStyle,
          {
            width: 42,
            height: 42,
            borderRadius: 999,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            backgroundColor: isToday
              ? 'transparent'
              : isSel
                ? NEU_BG
                : hasDots
                  ? 'rgba(255,255,255,0.88)'
                  : isWeekend
                    ? 'rgba(148,163,184,0.1)'
                    : 'rgba(255,255,255,0.35)',
            borderWidth: isToday ? 0 : isSel ? 1.4 : 1.2,
            borderColor: isSel
              ? 'rgba(100,116,139,0.45)'
              : hasDots
                ? 'rgba(100,116,139,0.22)'
                : 'rgba(148,163,184,0.14)',
            shadowColor: isToday ? COLORS.primary[700] : isSel ? '#64748b' : 'transparent',
            shadowOffset: { width: 2, height: 4 },
            shadowOpacity: isToday ? 0.4 : isSel ? 0.25 : 0,
            shadowRadius: 7,
            elevation: active ? 8 : 0,
          },
        ]}>
        {isToday ? (
          <LinearGradient
            colors={[COLORS.primary[400], COLORS.primary[600], COLORS.primary[800]]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={{
              ...StyleSheet.absoluteFillObject,
              borderRadius: 999,
              borderWidth: 1.4,
              borderColor: 'rgba(255,255,255,0.55)',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}>
            <Text
              style={{
                fontSize: hasDots ? 13 : 15,
                fontFamily: fontBold,
                color: numColor,
                marginBottom: hasDots ? 7 : 0,
                zIndex: 2,
              }}>
              {date.getDate()}
            </Text>
            <DayDots colors={itemDots} totalCount={count} light />
          </LinearGradient>
        ) : (
          <>
            <Text
              style={{
                fontSize: hasDots ? 13 : 14,
                fontFamily: fontBold,
                color: numColor,
                marginBottom: hasDots ? 7 : 0,
                zIndex: 2,
              }}>
              {date.getDate()}
            </Text>
            <DayDots colors={itemDots} totalCount={count} light={false} />
          </>
        )}
      </Reanimated.View>
    </TouchableOpacity>
  );
}

// ─── Mini Calendar ─────────────────────────────────────────────────────────────

function MiniCalendar({ weeks, selectedDate, onSelect, items, completions, selectedType, types, isRTL, t }) {
  const fontBold = getFont('bold', isRTL);
  const fontMed = getFont('medium', isRTL);
  const today = todayStr();

  // Day headers — ordered by startOfWeek=6 (Saturday first) to match weeks grid
  const DAY_KEYS = ['calendar.daySat', 'calendar.daySun', 'calendar.dayMon', 'calendar.dayTue', 'calendar.dayWed', 'calendar.dayThu', 'calendar.dayFri'];

  const monthStats = useMemo(() => {
    let eventDays = 0;
    let totalEvents = 0;
    weeks.forEach(week => {
      week.forEach(date => {
        if (!date) return;
        const dayItems = getItemsForDate(items, date);
        const filtered = selectedType === 'all' ? dayItems : dayItems.filter(i => i.type === selectedType);
        if (filtered.length) {
          eventDays += 1;
          totalEvents += filtered.length;
        }
      });
    });
    return { eventDays, totalEvents };
  }, [weeks, items, selectedType]);

  return (
    <Reanimated.View
      entering={FadeInDown.duration(380)}
      style={{
        marginHorizontal: SPACING[3],
        marginTop: SPACING[3],
        paddingHorizontal: SPACING[3],
        paddingTop: SPACING[4],
        paddingBottom: SPACING[3],
        ...neuRaisedStyle(NEU_BG, 1.15, RADIUS['2xl'] + 2),
      }}>
      {/* Soft top highlight */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          start: 16,
          end: 16,
          height: 1.5,
          borderRadius: 1,
          backgroundColor: 'rgba(255,255,255,0.95)',
        }}
      />

      {/* Month pulse strip */}
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: SPACING[3],
          paddingHorizontal: SPACING[2],
          paddingVertical: SPACING[2],
          ...neuInsetStyle('#e4eaf4', RADIUS.xl),
        }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: `${COLORS.primary[500]}18`,
            }}>
            <CalendarDays size={14} color={COLORS.primary[600]} strokeWidth={2.2} />
          </View>
          <View>
            <Text style={{ fontSize: 12, fontFamily: fontBold, color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }}>
              {monthStats.totalEvents} {t('calendar.events') || 'events'}
            </Text>
            <Text style={{ fontSize: 10, fontFamily: fontMed, color: '#94a3b8', textAlign: isRTL ? 'right' : 'left' }}>
              {monthStats.eventDays} {t('calendar.activeDays') || 'active days'}
            </Text>
          </View>
        </View>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: RADIUS.full,
            backgroundColor: `${COLORS.primary[500]}14`,
            borderWidth: 1,
            borderColor: `${COLORS.primary[400]}33`,
          }}>
          <Text style={{ fontSize: 10, fontFamily: fontBold, color: COLORS.primary[700] }}>
            {t('calendar.monthView') || 'Month'}
          </Text>
        </View>
      </View>

      {/* Day names row */}
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          marginBottom: SPACING[2],
          paddingVertical: 8,
          paddingHorizontal: 2,
          borderRadius: RADIUS.lg,
          backgroundColor: 'rgba(255,255,255,0.55)',
        }}>
        {DAY_KEYS.map((key, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Text
              style={{
                fontSize: 10,
                fontFamily: fontBold,
                color: i === 0 || i === 6 ? COLORS.primary[400] : '#94a3b8',
                letterSpacing: 0.6,
              }}>
              {t(key)}
            </Text>
          </View>
        ))}
      </View>

      {/* Weeks */}
      {weeks.map((week, wi) => (
        <View
          key={wi}
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            marginBottom: 4,
            paddingVertical: 2,
            borderRadius: RADIUS.lg,
            backgroundColor: wi % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.28)',
          }}>
          {week.map((date, di) => {
            if (!date) return <View key={di} style={{ flex: 1 }} />;
            const ds = localDateStr(date);
            const isToday = ds === today;
            const isSel = selectedDate && ds === localDateStr(selectedDate);
            const dayItems = getItemsForDate(items, date);
            const filtered = selectedType === 'all' ? dayItems : dayItems.filter(i => i.type === selectedType);
            // One bullet per item inside the day circle (max 3 + "+" if more)
            const itemDots = filtered.slice(0, 3).map(item => {
              const type = types.find(tp => tp.id === item.type);
              return type?.hex || type?.color || COLORS.primary[500];
            });
            const itemCount = filtered.length;
            const dow = date.getDay();
            const isWeekend = dow === 5 || dow === 6; // Fri/Sat for region-friendly feel

            return (
              <DayCell
                key={di}
                date={date}
                isToday={isToday}
                isSel={isSel && !isToday}
                isWeekend={isWeekend}
                itemDots={itemDots}
                itemCount={itemCount}
                onSelect={onSelect}
                fontBold={fontBold}
              />
            );
          })}
        </View>
      ))}

      {/* Legend */}
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: SPACING[4],
          marginTop: SPACING[2],
          paddingTop: SPACING[3],
          borderTopWidth: 1,
          borderTopColor: 'rgba(148,163,184,0.18)',
        }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: COLORS.primary[600],
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.7)',
            }}
          />
          <Text style={{ fontSize: 10, fontFamily: fontMed, color: '#64748b' }}>{t('calendar.today')}</Text>
        </View>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: `${COLORS.primary[500]}22`,
              borderWidth: 1.5,
              borderColor: COLORS.primary[400],
            }}
          />
          <Text style={{ fontSize: 10, fontFamily: fontMed, color: '#64748b' }}>{t('calendar.selected') || 'Selected'}</Text>
        </View>
      </View>
    </Reanimated.View>
  );
}

// ─── Compact badge row (form chips — RTL-safe, fit width) ─────────────────────

function CompactBadgeRow({ options, value, onChange, isRTL, getLabel, getColor, wrap = false }) {
  const fontBold = getFont('bold', isRTL);
  const scrollRef = useRef(null);
  const [viewportW, setViewportW] = useState(0);
  const visualOptions = wrap ? options || [] : rtlVisualList(options, isRTL);

  const scrollToRtlStart = useCallback(
    (contentW = 0) => {
      if (wrap || !isRTL || !scrollRef.current) return;
      const maxX = Math.max(0, contentW - viewportW);
      scrollRef.current.scrollTo({ x: maxX, animated: false });
    },
    [wrap, isRTL, viewportW],
  );

  useEffect(() => {
    if (wrap || !isRTL) return;
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd?.({ animated: false }));
  }, [visualOptions.length, isRTL, wrap, scrollToRtlStart]);

  const renderChip = opt => {
    const selected = value === opt.id;
    const color = getColor ? getColor(opt) : COLORS.primary[500];
    return (
      <TouchableOpacity
        key={String(opt.id)}
        onPress={() => {
          Haptics.selectionAsync();
          onChange(opt.id);
        }}
        activeOpacity={0.85}
        style={{
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderRadius: RADIUS.full,
          alignSelf: 'flex-start',
          ...(wrap ? { marginBottom: 2 } : null),
          ...(selected
            ? {
                backgroundColor: `${color}20`,
                borderWidth: 1.4,
                borderColor: color,
                shadowColor: color,
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.25,
                shadowRadius: 4,
                elevation: 4,
              }
            : {
                backgroundColor: '#f8fafc',
                borderWidth: 1,
                borderColor: 'rgba(148,163,184,0.35)',
              }),
        }}>
        <Text
          style={{
            fontSize: 11,
            fontFamily: fontBold,
            color: selected ? color : '#64748b',
            textAlign: 'center',
          }}>
          {getLabel(opt)}
        </Text>
      </TouchableOpacity>
    );
  };

  if (wrap) {
    return (
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          flexWrap: 'wrap',
          gap: 8,
          justifyContent: 'flex-start',
          alignItems: 'flex-start',
        }}>
        {visualOptions.map(renderChip)}
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={e => setViewportW(e.nativeEvent.layout.width)}
      onContentSizeChange={w => scrollToRtlStart(w)}
      contentContainerStyle={{
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
        paddingVertical: 4,
        ...(isRTL ? { flexGrow: 1, justifyContent: 'flex-end' } : null),
      }}>
      {visualOptions.map(renderChip)}
    </ScrollView>
  );
}

function FormSubPanel({ children, isRTL }) {
  return (
    <View
      style={{
        marginTop: SPACING[3],
        padding: SPACING[3],
        borderRadius: RADIUS.lg,
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.22)',
      }}>
      {children}
    </View>
  );
}

function RecurrenceField({ value, onChange, form, setForm, isRTL, t }) {
  const fontBold = getFont('bold', isRTL);
  const fontMed = getFont('medium', isRTL);
  const rowFlow = isRTL ? 'row-reverse' : 'row';

  const recOptions = RECURRENCE_OPTIONS.map(r => ({
    id: r,
    label: t(`calendar.recurrenceOptions.${r}`) || r,
  }));

  const dayOptions = buildWeekdayOptions(t);

  const patch = partial => setForm(p => ({ ...p, ...partial }));

  const onRecChange = next => {
    let interval = form.recurrenceInterval || 1;
    if (['daily', 'weekly', 'monthly'].includes(next)) interval = 1;
    if (next === 'every_x_days' && !EVERY_X_DAY_INTERVALS.includes(interval)) interval = 2;
    patch({
      recurrence: next,
      recurrenceInterval: interval,
      recurrenceDays: next === 'custom' ? form.recurrenceDays || [] : [],
    });
  };

  const toggleDay = idx => {
    const days = form.recurrenceDays || [];
    patch({
      recurrenceDays: days.includes(idx) ? days.filter(d => d !== idx) : [...days, idx],
    });
  };

  const subLabelStyle = {
    fontSize: 9,
    fontFamily: fontBold,
    color: COLORS.primary[500],
    textTransform: 'uppercase',
    letterSpacing: 1.1,
    marginBottom: 10,
    textAlign: isRTL ? 'right' : 'left',
  };

  return (
    <View>
      <CompactBadgeRow options={recOptions} value={value} onChange={onRecChange} isRTL={isRTL} getLabel={opt => opt.label} getColor={() => COLORS.primary[500]} />

      {value === 'every_x_days' && (
        <FormSubPanel isRTL={isRTL}>
          <Text style={subLabelStyle}>{t('calendar.repeatEveryDays')}</Text>
          <View style={{ flexDirection: rowFlow, flexWrap: 'wrap', gap: 8, justifyContent: isRTL ? 'flex-end' : 'flex-start' }}>
            {EVERY_X_DAY_INTERVALS.map(n => {
              const on = (form.recurrenceInterval || 2) === n;
              return (
                <TouchableOpacity
                  key={n}
                  onPress={() => patch({ recurrenceInterval: n })}
                  activeOpacity={0.85}
                  style={{
                    minWidth: 44,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: RADIUS.lg,
                    alignItems: 'center',
                    ...(on
                      ? {
                          backgroundColor: `${COLORS.primary[500]}18`,
                          borderWidth: 1.4,
                          borderColor: COLORS.primary[500],
                          shadowColor: COLORS.primary[700],
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 0.18,
                          shadowRadius: 4,
                          elevation: 3,
                        }
                      : {
                          backgroundColor: '#ffffff',
                          borderWidth: 1,
                          borderColor: 'rgba(148,163,184,0.3)',
                        }),
                  }}>
                  <Text style={{ fontSize: 14, fontFamily: fontBold, color: on ? COLORS.primary[700] : '#475569' }}>{n}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </FormSubPanel>
      )}

      {value === 'custom' && (
        <FormSubPanel isRTL={isRTL}>
          <Text style={subLabelStyle}>{t('calendar.selectDays')}</Text>
          <View style={{ flexDirection: rowFlow, flexWrap: 'wrap', gap: 8, justifyContent: isRTL ? 'flex-end' : 'flex-start' }}>
            {dayOptions.map(day => {
              const on = (form.recurrenceDays || []).includes(day.id);
              return (
                <TouchableOpacity
                  key={day.id}
                  onPress={() => toggleDay(day.id)}
                  activeOpacity={0.85}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: RADIUS.lg,
                    minWidth: '46%',
                    flexGrow: 1,
                    alignItems: 'center',
                    ...(on
                      ? {
                          backgroundColor: `${COLORS.primary[500]}18`,
                          borderWidth: 1.4,
                          borderColor: COLORS.primary[500],
                          shadowColor: COLORS.primary[700],
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 0.18,
                          shadowRadius: 4,
                          elevation: 3,
                        }
                      : {
                          backgroundColor: '#ffffff',
                          borderWidth: 1,
                          borderColor: 'rgba(148,163,184,0.3)',
                        }),
                  }}>
                  <Text style={{ fontSize: 12, fontFamily: fontBold, color: on ? COLORS.primary[700] : '#475569', textAlign: 'center' }}>{day.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </FormSubPanel>
      )}
    </View>
  );
}

// ─── Badge Selector (legacy — day sheet etc.) ─────────────────────────────────

function BadgeSelector({ options, value, onChange, isRTL, getLabel, getColor }) {
  const fontBold = getFont('bold', isRTL);
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(opt => {
        const selected = value === opt.id;
        const color = getColor ? getColor(opt) : COLORS.primary[500];
        return (
          <TouchableOpacity
            key={opt.id}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(opt.id);
            }}
            activeOpacity={0.85}
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 12,
              paddingVertical: 9,
              borderRadius: RADIUS.full,
              ...(selected
                ? {
                    backgroundColor: `${color}18`,
                    borderWidth: 1.2,
                    borderColor: color,
                    shadowColor: color,
                    shadowOffset: { width: 2, height: 3 },
                    shadowOpacity: 0.28,
                    shadowRadius: 5,
                    elevation: 5,
                  }
                : neuRaisedStyle(NEU_BG, 0.55, RADIUS.full)),
            }}>
            {opt.Icon && <opt.Icon size={11} color={selected ? color : '#94a3b8'} strokeWidth={2.5} />}
            <Text
              style={{
                fontSize: 12,
                fontFamily: fontBold,
                color: selected ? color : '#64748b',
              }}>
              {getLabel(opt)}
            </Text>
            {selected && <Check size={10} color={color} strokeWidth={3} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── Form Field wrapper ────────────────────────────────────────────────────────

function FormField({ label, icon: Icon, children, isRTL, headerRight }) {
  return (
    <View style={{ marginBottom: SPACING[4] }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          {Icon && <Icon size={11} color={COLORS.primary[500]} strokeWidth={2.5} />}
          <Text style={{ fontSize: 9, fontFamily: getFont('bold', isRTL), color: COLORS.primary[500], textTransform: 'uppercase', letterSpacing: 1.2 }}>{label}</Text>
        </View>
        {headerRight}
      </View>
      {children}
    </View>
  );
}

// ─── Item Form ─────────────────────────────────────────────────────────────────

function ItemForm({ item, onSave, onClose, types, selectedDateStr, t, isRTL }) {
  const fontMed = getFont('medium', isRTL);
  const fontBold = getFont('bold', isRTL);
  const fontBlack = getFont('black', isRTL);

  const buildInitialForm = () => {
    if (item) {
      return {
        ...item,
        note: item.note || '',
        startDate: item.startDate || selectedDateStr || todayStr(),
        startTime: item.startTime || '',
        recurrence: item.recurrence || 'none',
        recurrenceInterval: item.recurrenceInterval || 1,
        recurrenceDays: Array.isArray(item.recurrenceDays) ? item.recurrenceDays : [],
      };
    }
    return {
      title: '',
      note: '',
      type: 'task',
      startDate: selectedDateStr || todayStr(),
      startTime: '',
      recurrence: 'none',
      recurrenceInterval: 1,
      recurrenceDays: [],
    };
  };

  const [form, setForm] = useState(buildInitialForm);
  const [showNotes, setShowNotes] = useState(() => !!(item?.note && String(item.note).trim()));
  const [showTime, setShowTime] = useState(() => !!(item?.startTime && String(item.startTime).trim()));

  const field = (key, value) => setForm(p => ({ ...p, [key]: value }));

  const inputStyle = {
    ...neuInsetStyle('#f4f7fc', RADIUS.lg),
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[3],
    fontSize: 15,
    fontFamily: fontMed,
    color: '#1e293b',
    minHeight: 48,
    textAlign: isRTL ? 'right' : 'left',
  };

  const chipBtnStyle = active => ({
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    ...(active
      ? { backgroundColor: `${COLORS.primary[500]}16`, borderWidth: 1.2, borderColor: COLORS.primary[400] }
      : { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: 'rgba(148,163,184,0.35)' }),
  });

  // Type options (exclude 'all')
  const typeOptions = types
    .filter(tp => tp.id !== 'all')
    .map(tp => ({
      id: tp.id,
      label: typeDisplayName(tp, t),
      color: tp.hex,
    }));

  const canSave = !!form.title && !!form.startDate;

  const footerBar = (
    <View
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        gap: SPACING[3],
        paddingHorizontal: SPACING[4],
        paddingTop: SPACING[3],
        paddingBottom: SPACING[3],
        backgroundColor: NEU_PAGE,
        borderTopWidth: 1,
        borderTopColor: 'rgba(148,163,184,0.22)',
        shadowColor: '#64748b',
        shadowOpacity: 0.18,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: -6 },
        elevation: 16,
      }}>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={onClose}
        style={{
          flex: 1,
          height: 52,
          alignItems: 'center',
          justifyContent: 'center',
          ...neuRaisedStyle(NEU_BG, 0.85, RADIUS.lg),
        }}>
        <Text style={{ fontSize: 14, fontFamily: fontBold, color: '#64748b' }}>{t('calendar.cancel')}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={canSave ? 0.88 : 1}
        onPress={() => canSave && onSave(form)}
        disabled={!canSave}
        style={{
          flex: 2,
          borderRadius: RADIUS.lg,
          overflow: 'hidden',
          opacity: canSave ? 1 : 0.55,
          shadowColor: COLORS.primary[900],
          shadowOpacity: 0.4,
          shadowRadius: 10,
          shadowOffset: { width: 3, height: 6 },
          elevation: 10,
        }}>
        <LinearGradient
          colors={[COLORS.primary[600], COLORS.secondary[500]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{
            height: 52,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: isRTL ? 'row-reverse' : 'row',
            gap: 8,
            borderWidth: 1.2,
            borderColor: 'rgba(255,255,255,0.4)',
            borderRadius: RADIUS.lg,
          }}>
          <Check size={14} color='#fff' strokeWidth={3} />
          <Text style={{ fontSize: 14, fontFamily: fontBold, color: '#fff' }}>{item ? t('calendar.save') : t('calendar.add')}</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }} keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps='handled'
          keyboardDismissMode='on-drag'
          contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[1], paddingBottom: SPACING[2] }}>
          {/* Hero card — matches DayItemsSheet 3D header language */}
      <View
        style={{
          marginBottom: SPACING[4],
          borderRadius: RADIUS.xl,
          shadowColor: COLORS.primary[900],
          shadowOpacity: 0.38,
          shadowRadius: 12,
          shadowOffset: { width: 3, height: 7 },
          elevation: 10,
        }}>
        <LinearGradient
          colors={[COLORS.primary[800], COLORS.primary[700], COLORS.secondary[600]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: RADIUS.xl,
            padding: SPACING[4],
            overflow: 'hidden',
            borderWidth: 1.4,
            borderColor: 'rgba(255,255,255,0.35)',
          }}>
          <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1.5, backgroundColor: 'rgba(255,255,255,0.4)' }} />
          <View style={{ position: 'absolute', top: -28, end: -28, width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(255,255,255,0.07)' }} />
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: RADIUS.lg,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.16)',
                borderWidth: 1.2,
                borderColor: 'rgba(255,255,255,0.32)',
              }}>
              {item ? <Edit3 size={18} color='#fff' strokeWidth={2.4} /> : <Plus size={20} color='#fff' strokeWidth={2.6} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 10, fontFamily: fontBold, color: 'rgba(255,255,255,0.65)', letterSpacing: 0.8, textTransform: 'uppercase', textAlign: isRTL ? 'right' : 'left' }}>
                {item ? t('calendar.editItem') : t('calendar.addNewItem')}
              </Text>
              <Text style={{ fontSize: 17, fontFamily: fontBlack, color: '#fff', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                {form.title?.trim() || (item ? t('calendar.editItem') : t('calendar.enterTitle'))}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.85}
              style={{
                width: 34,
                height: 34,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.16)',
                borderWidth: 1.2,
                borderColor: 'rgba(255,255,255,0.3)',
              }}>
              <X size={14} color='#fff' strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </View>

      {/* Fields card */}
      <View style={{ padding: SPACING[4], marginBottom: SPACING[4], ...neuRaisedStyle(NEU_BG, 0.95, RADIUS.xl) }}>
        <FormField
          label={t('calendar.titleLabel')}
          icon={Edit3}
          isRTL={isRTL}
          headerRight={
            <TouchableOpacity onPress={() => setShowNotes(v => !v)} activeOpacity={0.85} style={chipBtnStyle(showNotes)}>
              <AlignLeft size={11} color={showNotes ? COLORS.primary[600] : '#94a3b8'} strokeWidth={2.2} />
              <Text style={{ fontSize: 10, fontFamily: fontBold, color: showNotes ? COLORS.primary[700] : '#64748b' }}>
                {showNotes ? t('calendar.hideNote') : t('calendar.toggleNote')}
              </Text>
            </TouchableOpacity>
          }>
          <TextInput style={inputStyle} value={form.title} onChangeText={v => field('title', v)} placeholder={t('calendar.enterTitle')} placeholderTextColor='#94a3b8' autoFocus />
        </FormField>

        {showNotes && (
          <FormField label={t('calendar.note')} isRTL={isRTL}>
            <TextInput style={[inputStyle, { height: 76, textAlignVertical: 'top' }]} value={form.note} onChangeText={v => field('note', v)} placeholder={t('calendar.addNote')} placeholderTextColor='#94a3b8' multiline />
          </FormField>
        )}

        <FormField label={t('calendar.type')} isRTL={isRTL}>
          <CompactBadgeRow wrap options={typeOptions} value={form.type} onChange={v => field('type', v)} isRTL={isRTL} getLabel={opt => opt.label} getColor={opt => opt.color} />
        </FormField>

        <View style={{ height: 1, backgroundColor: 'rgba(148,163,184,0.15)', marginBottom: SPACING[4] }} />

        <View style={{ marginBottom: SPACING[4] }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, gap: 8 }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
              <CalendarDays size={11} color={COLORS.primary[500]} strokeWidth={2.5} />
              <Text style={{ fontSize: 9, fontFamily: fontBold, color: COLORS.primary[500], textTransform: 'uppercase', letterSpacing: 1.2 }}>{t('calendar.startDate')}</Text>
            </View>
            <TouchableOpacity onPress={() => setShowTime(v => !v)} activeOpacity={0.85} style={chipBtnStyle(showTime)}>
              <Clock size={11} color={showTime ? COLORS.primary[600] : '#94a3b8'} strokeWidth={2.2} />
              <Text style={{ fontSize: 10, fontFamily: fontBold, color: showTime ? COLORS.primary[700] : '#64748b' }}>{t('calendar.startTime')}</Text>
            </TouchableOpacity>
          </View>
          <TextInput style={[inputStyle, { minHeight: 44 }]} value={form.startDate} onChangeText={v => field('startDate', v)} placeholder='YYYY-MM-DD' placeholderTextColor='#94a3b8' keyboardType='numbers-and-punctuation' />
          {showTime && (
            <TextInput
              style={[inputStyle, { minHeight: 44, marginTop: SPACING[2] }]}
              value={form.startTime}
              onChangeText={v => field('startTime', v)}
              placeholder={t('calendar.timePlaceholder')}
              placeholderTextColor='#94a3b8'
              keyboardType='numbers-and-punctuation'
            />
          )}
        </View>

        <View style={{ height: 1, backgroundColor: 'rgba(148,163,184,0.15)', marginBottom: SPACING[4] }} />

        <FormField label={t('calendar.recurrence')} isRTL={isRTL}>
          <RecurrenceField value={form.recurrence} onChange={v => field('recurrence', v)} form={form} setForm={setForm} isRTL={isRTL} t={t} />
        </FormField>
      </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {footerBar}
    </View>
  );
}

// ─── Main CalendarTab ─────────────────────────────────────────────────────────
function getCalendarNotificationId(itemId, dateStr) {
  return `calendar:${itemId}:${dateStr}`;
}

function buildItemTriggerDate(item, dateStr) {
  if (!item?.startTime || !dateStr) return null;
  const normalized = normalizeTimeStr(item.startTime);
  const parts = String(normalized).split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1] || 0);
  if (Number.isNaN(h)) return null;
  const when = new Date(`${dateStr}T00:00:00`);
  when.setHours(h, Number.isNaN(m) ? 0 : m, 0, 0);
  return when;
}

/** Upcoming occurrence dates for an item (supports recurrence) within the next N days. */
function getUpcomingOccurrenceDates(item, daysAhead = 62) {
  if (!item?.startDate) return [];
  const today = todayStr();
  const start = localDateStr(item.startDate);
  const from = start > today ? start : today;
  const cursor = new Date(`${from}T00:00:00`);
  const end = new Date(`${today}T00:00:00`);
  end.setDate(end.getDate() + daysAhead);
  const out = [];
  while (cursor <= end) {
    if (getItemsForDate([item], cursor).length > 0) out.push(localDateStr(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

async function cancelItemNotifications(item) {
  if (!item?.id) return;
  const dates = getUpcomingOccurrenceDates(item, 90);
  // Also cancel the original startDate key even if past recurrence window start
  const all = new Set([localDateStr(item.startDate), ...dates].filter(Boolean));
  await Promise.all(
    [...all].map(ds => NotificationService.cancelCalendarNotification(getCalendarNotificationId(item.id, ds))),
  );
}

async function scheduleItemNotifications(item, completions = {}) {
  if (!item?.id || !item?.startTime) return;
  const dates = getUpcomingOccurrenceDates(item);
  for (const ds of dates) {
    const notifId = getCalendarNotificationId(item.id, ds);
    if (completions[`${item.id}_${ds}`]) {
      await NotificationService.cancelCalendarNotification(notifId);
      continue;
    }
    const when = buildItemTriggerDate(item, ds);
    if (!when || when <= new Date()) continue;
    await NotificationService.scheduleCalendarNotification({
      id: notifId,
      title: item.title || 'Calendar',
      body: item.note ? String(item.note) : (item.startTime ? String(item.startTime) : ''),
      date: when,
    });
  }
}

async function resyncCalendarNotifications(items, completions = {}) {
  try {
    await NotificationService.init();
    await NotificationService.requestPermissions();
    for (const item of items || []) {
      await scheduleItemNotifications(item, completions);
    }
  } catch {}
}

export default function CalendarTab() {
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useTranslation();

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  const [items, setItems] = useState([]);
  const [completions, setCompletions] = useState({});
  const [types, setTypes] = useState(DEFAULT_TYPES);
  const [selectedType, setSelectedType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [showDaySheet, setShowDaySheet] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [newTypeName, setNewTypeName] = useState('');
  const [commitmentRunning, setCommitmentRunning] = useState(false);
  const [commitmentStartMs, setCommitmentStartMs] = useState(null);
  const [pendingChanges, setPendingChanges] = useState([]);
  const [isOnline, setIsOnline] = useState(true);

  // Network monitoring
  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => setIsOnline(!!state.isConnected));
    return () => unsub();
  }, []);

  // Notification service init + reschedule upcoming item alerts after data loads
  useEffect(() => {
    NotificationService.init().catch(() => {});
  }, []);

  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => {
      resyncCalendarNotifications(items, completions);
    }, 500);
    return () => clearTimeout(timer);
    // Re-sync when the item list changes (load / save / delete). Toggle handles its own cancel/schedule.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, items]);

  const addPending = useCallback(async change => {
    const c = { ...change, id: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` };
    setPendingChanges(prev => {
      const next = [...prev, c];
      savePendingChanges(next);
      return next;
    });
  }, []);

  const mergeCalendarWithPending = useCallback((serverItems, serverCompletions, pending) => {
    let items = normalizeItems(serverItems || []);
    let completions = { ...(serverCompletions || {}) };

    for (const change of pending) {
      if (change.type === 'toggle' && change.payload?.key) {
        completions[change.payload.key] = !change.payload.wasCompleted;
      } else if (change.type === 'save' && change.payload?.isNew && change.payload?.form) {
        const tempId = change.payload.tempId || `tmp_pending_${change.id}`;
        if (!items.some(i => i.id === tempId || (i.title === change.payload.form.title && String(i.id).startsWith('tmp_')))) {
          items = [...items, normalizeItems([{ ...change.payload.form, id: tempId }])[0]];
        }
      } else if (change.type === 'save' && !change.payload?.isNew && change.payload?.itemId) {
        items = items.map(i => (i.id === change.payload.itemId ? { ...i, ...change.payload.form, id: i.id } : i));
      } else if (change.type === 'delete' && change.payload?.itemId) {
        items = items.filter(i => i.id !== change.payload.itemId);
      }
    }

    // Keep local temp rows that are not yet represented on the server
    return { items, completions };
  }, []);

  const refetchCalendarState = useCallback(async (pendingOverride) => {
    const pending = pendingOverride ?? (await loadPendingChanges());
    const { data } = await apiClient.get('/calendar/state');
    const serverItems = normalizeItems(data?.items || []);
    const serverCompletions = data?.completions?.completions ?? data?.completions ?? {};
    const serverTypes = normalizeEventTypes(data?.eventTypes || DEFAULT_TYPES);
    const merged = mergeCalendarWithPending(serverItems, serverCompletions, pending);
    setItems(merged.items);
    setCompletions(merged.completions);
    setTypes(serverTypes);
    if (typeof data?.soundEnabled === 'boolean') setSoundEnabled(data.soundEnabled);
    else if (typeof data?.settings?.soundEnabled === 'boolean') setSoundEnabled(data.settings.soundEnabled);
    await saveCalendarState({ items: merged.items, completions: merged.completions, eventTypes: serverTypes });
    return merged;
  }, [mergeCalendarWithPending]);

  // Sync pending changes when back online, then rehydrate from server
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    loadPendingChanges().then(async pending => {
      if (!pending.length || cancelled) return;
      const synced = [];
      const idMap = {};
      for (const change of pending) {
        try {
          if (change.type === 'toggle') {
            await apiClient.patch('/calendar/completions', {
              key: change.payload.key,
              itemId: change.payload.itemId,
              date: change.payload.date,
              completed: !change.payload.wasCompleted,
            });
            synced.push(change.id);
          } else if (change.type === 'save') {
            if (change.payload.isNew) {
              const { data } = await apiClient.post('/calendar/items', change.payload.form);
              const saved = normalizeItems([data?.item ?? data])[0];
              if (saved?.id && change.payload.tempId) idMap[change.payload.tempId] = saved.id;
            } else {
              await apiClient.put(`/calendar/items/${change.payload.itemId}`, change.payload.form);
            }
            synced.push(change.id);
          } else if (change.type === 'delete') {
            await apiClient.delete(`/calendar/items/${change.payload.itemId}`);
            synced.push(change.id);
          }
        } catch {}
      }
      if (cancelled) return;
      if (Object.keys(idMap).length) {
        setItems(prev => prev.map(i => (idMap[i.id] ? { ...i, id: idMap[i.id] } : i)));
      }
      const remaining = pending.filter(c => !synced.includes(c.id));
      setPendingChanges(remaining);
      await savePendingChanges(remaining);
      try {
        await refetchCalendarState(remaining);
      } catch {}
    });
    return () => {
      cancelled = true;
    };
  }, [isOnline, refetchCalendarState]);

  // Initial load — keep pending/local temp rows when merging server data
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [local, pending] = await Promise.all([loadCalendarState(), loadPendingChanges()]);
      if (!mounted) return;
      setItems(normalizeItems(local.items || []));
      setCompletions(local.completions || {});
      setTypes(normalizeEventTypes(local.eventTypes || DEFAULT_TYPES));
      setPendingChanges(pending);
      setLoading(false);
      try {
        await refetchCalendarState(pending);
        if (!mounted) return;
        try {
          const { data: commitment } = await apiClient.get('/calendar/commitment');
          if (commitment && mounted) {
            setCommitmentRunning(!!commitment.isRunning);
            setCommitmentStartMs(commitment.startTimeMs || null);
          }
        } catch {}
      } catch {}
    })();
    return () => {
      mounted = false;
    };
  }, [refetchCalendarState]);

  const persistState = useCallback(
    async (newItems, newCompletions) => {
      await saveCalendarState({ items: newItems, completions: newCompletions, eventTypes: types });
    },
    [types],
  );

  // Toggle completion — keep optimistic UI when offline, queue without rollback
  const handleToggle = useCallback(
    async (itemId, date) => {
      const key = `${itemId}_${localDateStr(date)}`;
      const wasCompleted = !!completions[key];
      const next = { ...completions, [key]: !wasCompleted };
      setCompletions(next);
      persistState(items, next);
      try {
        await apiClient.patch('/calendar/completions', {
          key,
          itemId,
          date: localDateStr(date),
          completed: !wasCompleted,
        });
      } catch {
        addPending({ type: 'toggle', payload: { key, itemId, date: localDateStr(date), wasCompleted } });
      }

      const item = items.find(i => i.id === itemId);
      if (item?.startTime) {
        const notifId = getCalendarNotificationId(itemId, localDateStr(date));
        if (!wasCompleted) {
          // Marked done → cancel today's alert
          await NotificationService.cancelCalendarNotification(notifId);
        } else {
          // Unchecked → restore alert if still in the future
          const when = buildItemTriggerDate(item, localDateStr(date));
          if (when && when > new Date()) {
            await NotificationService.scheduleCalendarNotification({
              id: notifId,
              title: item.title,
              body: item.note || item.startTime,
              date: when,
            });
          }
        }
      }
    },
    [completions, items, persistState, addPending],
  );

  // Save item
  const handleSave = useCallback(
    async form => {
      if (!form.title || !form.startDate) return;
      const payload = {
        ...form,
        note: form.note || '',
        startTime: form.startTime ? normalizeTimeStr(form.startTime) : null,
        recurrenceDays: form.recurrence === 'custom' ? form.recurrenceDays || [] : [],
        recurrenceInterval: ['daily', 'weekly', 'monthly'].includes(form.recurrence) ? 1 : form.recurrenceInterval || 1,
      };
      if (editingItem) {
        const updated = { ...payload, id: editingItem.id };
        const next = items.map(i => (i.id === editingItem.id ? updated : i));
        setItems(next);
        persistState(next, completions);
        try {
          await cancelItemNotifications(editingItem);
          await scheduleItemNotifications(updated, completions);
          await apiClient.put(`/calendar/items/${editingItem.id}`, updated);
        } catch {
          addPending({ type: 'save', payload: { isNew: false, itemId: editingItem.id, form: payload } });
          await cancelItemNotifications(editingItem);
          await scheduleItemNotifications(updated, completions);
        }
      } else {
        const newItem = { ...payload, id: `tmp_${Date.now()}` };
        const next = [...items, newItem];
        setItems(next);
        persistState(next, completions);
        // Optimistic schedule with temp id so the alert is ready even offline
        await scheduleItemNotifications(newItem, completions);
        try {
          const { data } = await apiClient.post('/calendar/items', payload);
          const saved = normalizeItems([data?.item ?? data])[0];
          setItems(prev => prev.map(i => (i.id === newItem.id ? saved : i)));
          await cancelItemNotifications(newItem);
          await scheduleItemNotifications(saved, completions);
        } catch {
          addPending({ type: 'save', payload: { isNew: true, form: payload, tempId: newItem.id } });
        }
      }
      setShowForm(false);
      setEditingItem(null);
    },
    [editingItem, items, completions, persistState, addPending],
  );

  // Delete item — keep optimistic removal when offline
  const handleDelete = useCallback(
    async itemId => {
      const item = items.find(i => i.id === itemId);
      const next = items.filter(i => i.id !== itemId);
      setItems(next);
      persistState(next, completions);
      if (item) await cancelItemNotifications(item);
      try {
        await apiClient.delete(`/calendar/items/${itemId}`);
      } catch {
        addPending({ type: 'delete', payload: { itemId } });
      }
    },
    [items, completions, persistState, addPending],
  );

  const weeks = useMemo(() => getMonthWeeks(currentDate.getFullYear(), currentDate.getMonth(), 6), [currentDate]);

  const selectedDayItems = useMemo(() => {
    if (!selectedDate) return [];
    const all = getItemsForDate(items, selectedDate);
    return selectedType === 'all' ? all : all.filter(i => i.type === selectedType);
  }, [items, selectedDate, selectedType]);

  const handleDaySelect = useCallback(date => {
    setSelectedDate(date);
    setShowDaySheet(true);
  }, []);

  const handleToggleSound = useCallback(async value => {
    setSoundEnabled(value);
    try {
      await apiClient.put('/calendar/sound', { soundEnabled: value });
    } catch {
      setSoundEnabled(!value);
    }
  }, []);

  const handleAddType = useCallback(async () => {
    const name = newTypeName.trim();
    if (!name) return;
    const temp = {
      id: `custom_${Date.now()}`,
      name,
      color: COLORS.primary[500],
      hex: COLORS.primary[500],
      custom: true,
    };
    setTypes(prev => normalizeEventTypes([...prev, temp]));
    setNewTypeName('');
    try {
      const { data } = await apiClient.post('/calendar/types', { name, color: temp.color, isActive: true });
      const created = data?.data ?? data;
      setTypes(prev => normalizeEventTypes(prev.map(tp => (tp.id === temp.id ? { ...tp, ...created, hex: created.color || tp.hex } : tp))));
    } catch {
      setTypes(prev => normalizeEventTypes(prev.filter(tp => tp.id !== temp.id)));
    }
  }, [newTypeName]);

  const handleDeleteType = useCallback(async typeId => {
    if (DEFAULT_TYPES.some(d => d.id === typeId) || typeId === 'all') return;
    const prev = types;
    setTypes(tlist => normalizeEventTypes(tlist.filter(tp => tp.id !== typeId)));
    if (selectedType === typeId) setSelectedType('all');
    try {
      await apiClient.delete(`/calendar/types/${typeId}`);
    } catch {
      setTypes(normalizeEventTypes(prev));
    }
  }, [types, selectedType]);

  const handleCommitmentToggle = useCallback(async () => {
    try {
      if (commitmentRunning) {
        await apiClient.post('/calendar/commitment/pause', { isRunning: false });
        setCommitmentRunning(false);
      } else {
        const startTimeMs = Date.now();
        await apiClient.post('/calendar/commitment/start', { startTimeMs });
        setCommitmentStartMs(startTimeMs);
        setCommitmentRunning(true);
      }
    } catch {}
  }, [commitmentRunning]);

  const handleCommitmentReset = useCallback(async () => {
    try {
      await apiClient.post('/calendar/commitment/reset');
      setCommitmentRunning(false);
      setCommitmentStartMs(null);
    } catch {}
  }, []);

  if (loading) return <CalendarSkeleton isRTL={isRTL} />;

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <CalendarHeader
        currentDate={currentDate}
        onPrev={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))}
        onNext={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))}
        selectedType={selectedType}
        onTypeChange={setSelectedType}
        types={types}
        onAdd={() => {
          setEditingItem(null);
          setShowForm(true);
        }}
        onSettings={() => setShowSettings(true)}
        t={t}
        isRTL={isRTL}
      />

      <ScrollView showsVerticalScrollIndicator={false} decelerationRate={0.92} scrollEventThrottle={16} overScrollMode='never' bounces={Platform.OS === 'ios'} contentContainerStyle={{ paddingBottom: insets.bottom + SPACING[8] }}>
        <PendingBanner count={pendingChanges.length} isRTL={isRTL} t={t} />

        <MiniCalendar weeks={weeks} selectedDate={selectedDate} onSelect={handleDaySelect} items={items} completions={completions} selectedType={selectedType} types={types} isRTL={isRTL} t={t} />

        <Reanimated.View entering={FadeIn.delay(120).duration(400)} style={{ alignItems: 'center', paddingVertical: SPACING[5], paddingHorizontal: SPACING[5] }}>
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: SPACING[3],
              paddingHorizontal: SPACING[4],
              paddingVertical: SPACING[3] + 2,
              borderRadius: RADIUS.xl,
              ...neuRaisedStyle(NEU_BG, 0.85, RADIUS.xl),
            }}>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: `${COLORS.primary[500]}16`,
                borderWidth: 1,
                borderColor: `${COLORS.primary[400]}33`,
              }}>
              <CalendarDays size={15} color={COLORS.primary[600]} strokeWidth={2.2} />
            </View>
            <Text style={{ flex: 1, fontSize: 12, fontFamily: getFont('medium', isRTL), color: '#64748b', textAlign: isRTL ? 'right' : 'left' }}>
              {t('calendar.tapToSelect')}
            </Text>
          </View>
        </Reanimated.View>
      </ScrollView>

      {/* Day items sheet */}
      <DayItemsSheet
        visible={showDaySheet}
        onClose={() => setShowDaySheet(false)}
        date={selectedDate}
        items={selectedDayItems}
        completions={completions}
        types={types}
        onToggle={handleToggle}
        onEdit={item => {
          setEditingItem(item);
          setShowDaySheet(false);
          setShowForm(true);
        }}
        onDelete={handleDelete}
        onAdd={() => {
          setEditingItem(null);
          setShowDaySheet(false);
          setShowForm(true);
        }}
        isRTL={isRTL}
        t={t}
        insets={insets}
        pendingChanges={pendingChanges}
      />

      {/* Add/Edit form sheet */}
      <BottomSheet
        visible={showForm}
        scrollable={false}
        onClose={() => {
          setShowForm(false);
          setEditingItem(null);
        }}
        insets={insets}
        isRTL={isRTL}>
        <ItemForm
          key={editingItem?.id ?? `new-${selectedDate ? localDateStr(selectedDate) : todayStr()}`}
          item={editingItem}
          onSave={handleSave}
          onClose={() => {
            setShowForm(false);
            setEditingItem(null);
          }}
          types={types.filter(tp => tp.id !== 'all')}
          selectedDateStr={selectedDate ? localDateStr(selectedDate) : todayStr()}
          t={t}
          isRTL={isRTL}
        />
      </BottomSheet>

      <BottomSheet
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        insets={insets}
        isRTL={isRTL}>
        <View style={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[1] }}>
          {/* Hero header — same 3D language as add/day sheets */}
          <View
            style={{
              marginBottom: SPACING[4],
              borderRadius: RADIUS.xl,
              shadowColor: COLORS.primary[900],
              shadowOpacity: 0.38,
              shadowRadius: 12,
              shadowOffset: { width: 3, height: 7 },
              elevation: 10,
            }}>
            <LinearGradient
              colors={[COLORS.primary[800], COLORS.primary[700], COLORS.secondary[600]]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: RADIUS.xl,
                padding: SPACING[4],
                overflow: 'hidden',
                borderWidth: 1.4,
                borderColor: 'rgba(255,255,255,0.35)',
              }}>
              <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1.5, backgroundColor: 'rgba(255,255,255,0.4)' }} />
              <View style={{ position: 'absolute', top: -28, end: -28, width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(255,255,255,0.07)' }} />
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: RADIUS.lg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    borderWidth: 1.2,
                    borderColor: 'rgba(255,255,255,0.32)',
                  }}>
                  <Settings size={18} color='#fff' strokeWidth={2.4} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontFamily: getFont('bold', isRTL), color: 'rgba(255,255,255,0.65)', letterSpacing: 0.8, textTransform: 'uppercase', textAlign: isRTL ? 'right' : 'left' }}>
                    {t('calendar.calendar') || 'Calendar'}
                  </Text>
                  <Text style={{ fontSize: 17, fontFamily: getFont('black', isRTL), color: '#fff', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                    {t('calendar.settings') || 'Calendar settings'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowSettings(false)}
                  activeOpacity={0.85}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: RADIUS.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    borderWidth: 1.2,
                    borderColor: 'rgba(255,255,255,0.3)',
                  }}>
                  <X size={14} color='#fff' strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            </LinearGradient>
          </View>

          {/* Sound card */}
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: SPACING[4],
              marginBottom: SPACING[3],
              ...neuRaisedStyle(NEU_BG, 0.95, RADIUS.xl),
            }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...neuRaisedStyle(NEU_BG, 0.6, RADIUS.md),
                }}>
                {soundEnabled ? <Volume2 size={18} color={COLORS.primary[600]} strokeWidth={2.3} /> : <VolumeX size={18} color='#94a3b8' strokeWidth={2.3} />}
              </View>
              <Text style={{ fontFamily: getFont('bold', isRTL), color: '#1e293b', fontSize: 14, flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
                {t('calendar.sound') || 'Event sounds'}
              </Text>
            </View>
            <Switch value={soundEnabled} onValueChange={handleToggleSound} trackColor={{ true: COLORS.primary[400], false: '#cbd5e1' }} thumbColor='#fff' />
          </View>

          {/* Commitment card */}
          <View style={{ padding: SPACING[4], marginBottom: SPACING[3], ...neuRaisedStyle(NEU_BG, 0.95, RADIUS.xl) }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, marginBottom: SPACING[3] }}>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: RADIUS.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...neuRaisedStyle(NEU_BG, 0.6, RADIUS.md),
                }}>
                <Timer size={16} color={COLORS.primary[600]} strokeWidth={2.3} />
              </View>
              <Text style={{ fontFamily: getFont('bold', isRTL), color: '#1e293b', fontSize: 14, flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
                {t('calendar.commitment') || 'Commitment timer'}
              </Text>
            </View>
            <Text style={{ fontFamily: getFont('medium', isRTL), color: '#64748b', fontSize: 12, marginBottom: SPACING[3], textAlign: isRTL ? 'right' : 'left' }}>
              {commitmentRunning
                ? (t('calendar.commitmentRunning') || 'Running')
                : (t('calendar.commitmentPaused') || 'Paused')}
              {commitmentStartMs ? ` · ${new Date(commitmentStartMs).toLocaleString()}` : ''}
            </Text>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={handleCommitmentToggle}
                activeOpacity={0.88}
                style={{
                  flex: 1,
                  height: 46,
                  borderRadius: RADIUS.lg,
                  overflow: 'hidden',
                  shadowColor: COLORS.primary[900],
                  shadowOpacity: 0.35,
                  shadowRadius: 8,
                  shadowOffset: { width: 2, height: 4 },
                  elevation: 8,
                }}>
                <LinearGradient
                  colors={[COLORS.primary[600], COLORS.secondary[500]]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1.2,
                    borderColor: 'rgba(255,255,255,0.35)',
                    borderRadius: RADIUS.lg,
                  }}>
                  <Text style={{ color: '#fff', fontFamily: getFont('bold', isRTL), fontSize: 13 }}>
                    {commitmentRunning ? (t('calendar.pause') || 'Pause') : (t('calendar.start') || 'Start')}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCommitmentReset}
                activeOpacity={0.88}
                style={{
                  flex: 1,
                  height: 46,
                  alignItems: 'center',
                  justifyContent: 'center',
                  ...neuRaisedStyle(NEU_BG, 0.8, RADIUS.lg),
                }}>
                <Text style={{ color: '#475569', fontFamily: getFont('bold', isRTL), fontSize: 13 }}>{t('calendar.reset') || 'Reset'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Custom types card */}
          <View style={{ padding: SPACING[4], marginBottom: SPACING[8], ...neuRaisedStyle(NEU_BG, 0.95, RADIUS.xl) }}>
            <Text style={{ fontFamily: getFont('bold', isRTL), color: '#1e293b', fontSize: 14, marginBottom: SPACING[3], textAlign: isRTL ? 'right' : 'left' }}>
              {t('calendar.customTypes') || 'Custom types'}
            </Text>
            {types.filter(tp => tp.id !== 'all' && !DEFAULT_TYPES.some(d => d.id === tp.id)).map(tp => (
              <View
                key={tp.id}
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 10,
                  paddingHorizontal: 10,
                  marginBottom: 8,
                  ...neuInsetStyle('#f4f7fc', RADIUS.lg),
                }}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tp.hex || COLORS.primary[500] }} />
                  <Text style={{ fontFamily: getFont('medium', isRTL), color: '#334155', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>{tp.name || tp.id}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleDeleteType(tp.id)}
                  activeOpacity={0.85}
                  style={{
                    width: 32,
                    height: 32,
                    alignItems: 'center',
                    justifyContent: 'center',
                    ...neuRaisedStyle('#fef2f2', 0.65, RADIUS.md),
                    borderColor: 'rgba(239,68,68,0.22)',
                  }}>
                  <Trash2 size={14} color='#ef4444' strokeWidth={2.2} />
                </TouchableOpacity>
              </View>
            ))}
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, marginTop: SPACING[2] }}>
              <TextInput
                value={newTypeName}
                onChangeText={setNewTypeName}
                placeholder={t('calendar.typeName') || 'Type name'}
                placeholderTextColor='#94a3b8'
                style={{
                  flex: 1,
                  ...neuInsetStyle('#f4f7fc', RADIUS.lg),
                  paddingHorizontal: 12,
                  height: 46,
                  textAlign: isRTL ? 'right' : 'left',
                  fontFamily: getFont('medium', isRTL),
                  color: '#1e293b',
                  fontSize: 14,
                }}
              />
              <TouchableOpacity
                onPress={handleAddType}
                activeOpacity={0.88}
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: RADIUS.lg,
                  overflow: 'hidden',
                  shadowColor: COLORS.primary[900],
                  shadowOpacity: 0.35,
                  shadowRadius: 8,
                  shadowOffset: { width: 2, height: 4 },
                  elevation: 8,
                }}>
                <LinearGradient
                  colors={[COLORS.primary[600], COLORS.secondary[500]]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1.2,
                    borderColor: 'rgba(255,255,255,0.35)',
                    borderRadius: RADIUS.lg,
                  }}>
                  <Plus size={18} color='#fff' strokeWidth={2.6} />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </BottomSheet>
    </View>
  );
}
