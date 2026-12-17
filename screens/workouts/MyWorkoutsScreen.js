/* 
	- here not save my progress see what the problem 
 */

import React, { useCallback, useEffect, useMemo, useRef, useState, memo, startTransition } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Dimensions, RefreshControl, ActivityIndicator, Image, Platform, Pressable, StyleSheet, Animated, AppState } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, { useSharedValue, useAnimatedStyle, withTiming, withSpring, withSequence, FadeInDown, FadeIn, ZoomIn, Easing, withRepeat, interpolate } from 'react-native-reanimated';
import { WebView } from 'react-native-webview';
import YoutubePlayer from 'react-native-youtube-iframe';
import { Video, ResizeMode } from 'expo-av';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import Logger from '../../helpers/logger';
import { Dumbbell, Minus, Plus, Cloud, CloudOff, Check, Repeat, Timer, Clock, CheckCircle2, Play, Pause, RotateCcw, Headphones, StickyNote, Image as ImageIcon, Video as VideoIcon, BellOff, Info, Youtube, AlertCircle, Wifi, WifiOff, ChevronDown, Square, SkipForward, RefreshCw, Zap } from 'lucide-react-native';
import { useTranslation, spoken } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont, UI, readableOn, withAlpha, themed } from '../../helpers/theme';
import apiClient from '../../helpers/apiClient';
import { AudioHubSheet, MINI_PLAYER_H } from './AudioHubSheet';
import { useUser, loadUserFromStorage } from './useUser';
import { DayTabsHeader, DayTabs } from '../../components/atoms/DayTabs';
import ENV from '../../helpers/env';
import SoftSheet from '../../components/atoms/SoftSheet';
import { useBarSpace } from '../../helpers/barSpace';
import RestTimerCard from './RestTimerCard';
import { neuRaisedStyle, NEU_PAGE, badgeHost, Soft, SoftButton, softStyle, WellShade } from '../../helpers/NeuRaised';
import { useBrandScales } from '../../helpers/brandTokens';
import BrandHeaderSurface from '../../components/atoms/BrandHeaderSurface';
import BrandPlaceholder from '../../components/atoms/BrandPlaceholder';
import BrandLogo from '../../components/atoms/BrandLogo';
import { useTenantTheme } from '../../context/TenantThemeContext';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import ScreenHeader, { HeaderBox, HeaderButton } from '../../components/atoms/ScreenHeader';
export { RestTimerCard };

const { width: SW } = Dimensions.get('window');

const LOCAL_KEY_SELECTED_DAY = 'mw.selected.day';
const LOCAL_KEY_QUEUE = 'mw.pendingPRs.v2';
const LOCAL_KEY_PLAN_CACHE = 'mw.plan.cache';
const WEEK_ORDER = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const HERO_H = 210;
// Steppers get narrower on small phones so the number always has room; hitSlop keeps 44px.
const COMPACT = SW < 400;
const STEP_W = COMPACT ? 35 : 40;
const STEP_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };
const STEP_DISC = COMPACT ? 29 : 32;
const CHECK_W = COMPACT ? 38 : 44;
const SET_NO_W = 28;
const ROW_GAP = COMPACT ? 5 : 8;

const planCacheKey = uid => `${LOCAL_KEY_PLAN_CACHE}.${uid || 'anon'}`;
/** The last sets of each exercise as the server last gave them: what an offline workout starts from. */
const lastSetsKey = uid => `mw.lastSets.${uid || 'anon'}`;
async function readLastSets(uid) {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(lastSetsKey(uid))) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
async function writeLastSets(uid, byName) {
  if (!uid || !Object.keys(byName).length) return;
  try {
    const all = await readLastSets(uid);
    Object.entries(byName).forEach(([name, records]) => (all[String(name).toLowerCase()] = records));
    await AsyncStorage.setItem(lastSetsKey(uid), JSON.stringify(all));
  } catch {}
}
const selectedDayKey = uid => `${LOCAL_KEY_SELECTED_DAY}.${uid || 'anon'}`;

// ─── Styles ───────────────────────────────────────────────────────────────────
const S = themed(() => StyleSheet.create({
  exCard: {
    ...softStyle(true, { size: 'lg', radius: RADIUS['2xl'] }),
    padding: SPACING[2],
  },
  hero: {
    height: HERO_H,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
  },
  exThumb: {
    width: 66,
    height: 66,
    padding: 5,
  },
  exThumbMedia: {
    flex: 1,
    borderRadius: RADIUS.lg - 4,
    overflow: 'hidden',
  },
  exThumbRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS.lg,
    borderWidth: 2,
  },
  thumbCount: {
    position: 'absolute',
    top: -6,
    zIndex: 2,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaChip: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    ...softStyle(true, { on: 'photo', size: 'sm', radius: RADIUS.full }),
  },
  metaChipText: { fontSize: 13, lineHeight: 20, color: UI.text, fontVariant: ['tabular-nums'], includeFontPadding: false },
  heroIconBtn: { width: 40, height: 40 },
  noteCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING[3] + 2,
    ...neuRaisedStyle(UI.warningSoft, 0.85, RADIUS.lg),
    borderColor: UI.warningLine,
  },
  headerShell: {
    margin: 6,
    marginBottom: 10,
    ...softStyle(true, { on: 'brand', bg: UI.headerColors[1], size: 'lg', radius: RADIUS['2xl'] }),
  },
  headerInner: {
    borderRadius: RADIUS['2xl'],
    overflow: 'hidden',
    paddingBottom: SPACING[2],
  },
  setsCard: {
    ...softStyle(true, { size: 'lg', radius: RADIUS['2xl'] }),
    paddingHorizontal: 10,
    paddingVertical: SPACING[4],
  },
  setsHead: { alignItems: 'center', gap: ROW_GAP, paddingBottom: SPACING[2] },
  setsHeadText: { flex: 1, textAlign: 'center', fontSize: 12, lineHeight: 19, color: UI.textSub },
  setRow: {
    alignItems: 'center',
    gap: ROW_GAP,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  /** A finished set: a soft band of the brand color behind the row. */
  setRowDone: {
    backgroundColor: withAlpha(UI.primary, UI.isDark ? 0.12 : 0.14),
    marginHorizontal: -6,
    paddingHorizontal: 6,
  },
  /** The set's number, pressed into the card like a small dial. */
  setNo: { width: SET_NO_W, height: SET_NO_W, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  setNoText: { fontSize: 12.5, lineHeight: 18, includeFontPadding: false, textAlign: 'center', fontVariant: ['tabular-nums'] },
  /** One sunken capsule: a small raised disc at each end and the number between them. */
  stepper: {
    flex: 1,
    minWidth: 0,
    height: 44,
    alignItems: 'center',
    ...softStyle(false, { size: 'sm', radius: RADIUS.full }),
  },
  /** The touch area, larger than the disc drawn in it. */
  stepBtn: { width: STEP_W, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  stepDisc: { width: STEP_DISC, height: STEP_DISC, alignItems: 'center', justifyContent: 'center' },
  /** Drawn over the capsule, so nothing moves when the number is focused. */
  stepFocusRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS.full,
    borderWidth: 1.8,
    borderColor: UI.primaryFg,
    boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 8, spreadDistance: 1, color: withAlpha(UI.primary, 0.4) }],
  },
  stepInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    padding: 0,
    margin: 0,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: UI.text,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  doneBtn: { width: CHECK_W, height: 44, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  doneDisc: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  tableActionBtn: { width: 44, height: 44 },
  addSetBtn: { height: 44, paddingHorizontal: SPACING[4], gap: 8 },
  offlinePill: { flexDirection: 'row', alignItems: 'center', gap: 7, marginHorizontal: SPACING[4], marginTop: SPACING[2], paddingHorizontal: SPACING[3], paddingVertical: 8, borderRadius: RADIUS.lg, borderWidth: 1 },

  // ── Video player ──
  videoOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  videoPlayBtn: { width: 54, height: 54, borderRadius: RADIUS.lg, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: withAlpha(UI.onPrimary, 0.4) },
  videoProgressBar: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, backgroundColor: withAlpha(UI.onPrimary, 0.2) },
  videoProgressFill: { height: '100%', backgroundColor: COLORS.primary[400], borderRadius: 2 },
}));

function jsDayToId(d) {
  return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d] || 'monday';
}
function dateOnlyISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const todayISO = () => dateOnlyISO();

function normalizeTempo(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const cleaned = s.replace(/[.,\s-]+/g, '/').replace(/\/+/g, '/');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length !== 3) return s;
  const nums = parts.map(x => Number(x));
  if (nums.some(n => !Number.isFinite(n) || n <= 0 || n > 20)) return s;
  return `${nums[0]}/${nums[1]}/${nums[2]}`;
}

function normalizeReps(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  let x = s
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\bto\b/g, '-')
    .replace(/إلى/g, '-')
    .replace(/\//g, '-')
    .replace(/\s+/g, '');
  x = x
    .replace(/[^\d-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!x) return '';
  if (x.includes('-')) {
    const [a, b] = x.split('-').filter(Boolean);
    const n1 = Number(a),
      n2 = Number(b);
    if (Number.isFinite(n1) && Number.isFinite(n2) && n1 > 0 && n2 > 0) {
      const lo = Math.min(n1, n2),
        hi = Math.max(n1, n2);
      return lo === hi ? String(lo) : `${lo}-${hi}`;
    }
    return '';
  }
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? String(n) : '';
}

function toMMSS(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(s / 60),
    ss = s % 60;
  return `${m}:${ss < 10 ? '0' : ''}${ss}`;
}

function pickTodayId(availableIds) {
  const todayId = jsDayToId(new Date().getDay());
  if (availableIds.includes(todayId)) return todayId;
  return WEEK_ORDER.find(x => availableIds.includes(x)) || availableIds[0] || 'monday';
}

function normalizeDayProgram(dp = {}) {
  const warmup = Array.isArray(dp.warmupExercises) ? dp.warmupExercises : [];
  const main = Array.isArray(dp.exercises) ? dp.exercises : [];
  const cardio = Array.isArray(dp.cardioExercises) ? dp.cardioExercises : [];
  const withGroup = (arr, group) =>
    arr.map((x, idx) => ({
      ...x,
      group,
      instanceId: `${group}:${x.id}:${idx}`,
      id: `${group}:${x.id}:${idx}`,
      originalExerciseId: x.id,
    }));
  return { ...dp, warmupExercises: warmup, exercises: main, cardioExercises: cardio, allExercises: [...withGroup(warmup, 'warmup'), ...withGroup(main, 'workout'), ...withGroup(cardio, 'cardio')] };
}

function pickInitialSection(dp) {
  if (dp?.warmupExercises?.length) return 'warmup';
  if (dp?.exercises?.length) return 'workout';
  if (dp?.cardioExercises?.length) return 'cardio';
  return 'workout';
}

function clampSets(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return 2;
  return Math.max(1, Math.min(20, Math.round(x)));
}

function createSessionFromDay(dp) {
  const list = Array.isArray(dp?.allExercises) ? dp.allExercises : Array.isArray(dp?.exercises) ? dp.exercises : [];
  return {
    ...dp,
    startedAt: null,
    exercises: list.map(e => ({ ...e })),
    sets: list.flatMap(ex => {
      const count = clampSets(ex.targetSets ?? 2);
      return Array.from({ length: count }).map((_, i) => ({
        id: `${ex.id}-set${i + 1}`,
        exId: ex.id,
        exName: ex.name,
        set: i + 1,
        targetReps: ex.targetReps,
        weight: 0,
        reps: 0,
        effort: null,
        done: false,
        pr: false,
        restTime: Number.isFinite(ex.rest ?? ex.restSeconds) ? (ex.rest ?? ex.restSeconds) : 90,
      }));
    }),
  };
}

async function loadQueue() {
  try {
    const r = await AsyncStorage.getItem(LOCAL_KEY_QUEUE);
    const a = JSON.parse(r || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
async function saveQueue(arr) {
  try {
    await AsyncStorage.setItem(LOCAL_KEY_QUEUE, JSON.stringify(arr));
  } catch {}
}
const queueKey = i => `${i.userId}__${i.date}__${i.exerciseName}`.toLowerCase();
/** Queue edits run one after another, so a save and a finished upload cannot overwrite each other. */
let queueTail = Promise.resolve();
function inQueueOrder(task) {
  queueTail = queueTail.then(task, task);
  return queueTail;
}
const upsertQueueItem = item => inQueueOrder(() => writeQueueItem(item));
async function writeQueueItem(item) {
  const q = await loadQueue();
  const key = queueKey(item);
  const idx = q.findIndex(x => queueKey(x) === key);
  if (idx >= 0) q[idx] = { ...q[idx], ...item };
  else q.push({ ...item, createdAt: Date.now() });
  await saveQueue(q);
}
/** Drops an uploaded item, unless the client changed it again while it was being sent. */
async function removeQueueItem(item) {
  const sent = JSON.stringify(item.records);
  await inQueueOrder(async () => saveQueue((await loadQueue()).filter(x => queueKey(x) !== queueKey(item) || JSON.stringify(x.records) !== sent)));
}

/**
 * A network/auth failure and a genuine "no plan assigned" both end up rendering
 * the same empty screen, so the reason is reported back instead of swallowed.
 * `reason` is one of: null (plan found) | 'no-user' | 'no-plan' | 'empty-plan' | 'request-failed'.
 */
async function fetchActivePlanResult(userId, { force = false } = {}) {
  if (!userId) {
    Logger.warn('[MyWorkouts] Skipping /plans/active — no user id resolved yet');
    return { plan: null, reason: 'no-user' };
  }
  try {
    // Never HTTP-cache this endpoint: a cached "none" after the coach assigns a
    // plan leaves the client stuck on an empty workout screen for the TTL window.
    const { data } = await apiClient.get('/plans/active', {
      params: { userId },
      cache: false,
      cacheKey: force ? `plans.active.force.${userId}` : undefined,
    });
    if (data?.status === 'none' || data?.error) {
      Logger.warn('[MyWorkouts] No active plan:', data?.error || data?.status);
      return { plan: null, reason: 'no-plan' };
    }
    if (data?.program?.days?.length) return { plan: data, reason: null };
    Logger.warn('[MyWorkouts] Active plan has no days', data?.id ? `(plan ${data.id})` : '');
    return { plan: null, reason: 'empty-plan' };
  } catch (e) {
    Logger.warn('[MyWorkouts] /plans/active failed:', e?.response?.status ?? '', e?.response?.data ?? e?.message ?? e);
    return { plan: null, reason: 'request-failed' };
  }
}

async function fetchActivePlan(userId, opts) {
  return (await fetchActivePlanResult(userId, opts)).plan;
}

async function fetchLastDayByName(userId, day, planData) {
  try {
    if (!userId) return { recordsByExercise: {} };
    const plan = planData || (await fetchActivePlan(userId));
    const dayProgramRaw = plan?.program?.days?.find(d => String(d.dayOfWeek ?? '').toLowerCase() === day.toLowerCase()) || { exercises: [] };
    const dayProgram = normalizeDayProgram(dayProgramRaw);
    const exerciseNames = (dayProgram.allExercises || []).map(ex => ex.name).filter(Boolean);
    if (!exerciseNames.length) return { recordsByExercise: {} };
    let data;
    try {
      ({ data } = await apiClient.post('/prs/last-workout-sets', { userId, exercises: exerciseNames }));
    } catch {
      // Offline (or the server is down): start from the sets saved on the phone.
      const saved = await readLastSets(userId);
      const recordsByExercise = {};
      exerciseNames.forEach(name => {
        const recs = saved[String(name).toLowerCase()];
        if (Array.isArray(recs) && recs.length) recordsByExercise[name] = recs;
      });
      return { recordsByExercise };
    }
    const recordsByExercise = {};
    (data?.exercises || []).forEach(exercise => {
      if (exercise?.records?.length > 0)
        recordsByExercise[exercise.exerciseName] = exercise.records.map(r => ({
          weight: Number(r.weight) || 0,
          reps: Number(r.reps) || 0,
          done: !!r.done,
          setNumber: Number(r.setNumber) || 1,
          id: r.id,
        }));
    });
    await writeLastSets(userId, recordsByExercise);
    return { recordsByExercise };
  } catch {
    return { recordsByExercise: {} };
  }
}

/** Merge today's pending local queue records over a session (keeps unsynced progress). */
async function applyPendingQueue(session, userId) {
  if (!session?.sets?.length || !userId) return session;
  const q = await loadQueue();
  // The newest waiting change of each exercise, also from an earlier day that was never sent:
  // otherwise an offline workout from yesterday would be shown as zeros today.
  const byName = {};
  const dateOf = {};
  q.filter(i => i.userId === userId && Array.isArray(i.records)).forEach(i => {
    const name = String(i.exerciseName || '').toLowerCase();
    if (dateOf[name] && dateOf[name] > i.date) return;
    dateOf[name] = i.date;
    byName[name] = i.records;
  });
  if (!Object.keys(byName).length) return session;
  const next = { ...session, sets: session.sets.map(s => ({ ...s })) };
  Object.entries(byName).forEach(([exName, recs]) => {
    const bySet = {};
    recs.forEach(r => (bySet[Number(r.setNumber) || 1] = r));
    // Grow sets if queue has more than session
    const maxSet = Math.max(0, ...recs.map(r => Number(r.setNumber) || 1));
    const existingForEx = next.sets.filter(s => String(s.exName || '').toLowerCase() === exName);
    const ex = (next.exercises || []).find(e => String(e.name || '').toLowerCase() === exName);
    if (ex && maxSet > existingForEx.length) {
      for (let i = existingForEx.length + 1; i <= maxSet; i++) {
        next.sets.push({
          id: `${ex.id}-set${i}`,
          exId: ex.id,
          exName: ex.name,
          set: i,
          targetReps: ex.targetReps || '10',
          weight: 0,
          reps: 0,
          effort: null,
          done: false,
          pr: false,
          restTime: Number.isFinite(ex.rest ?? ex.restSeconds) ? (ex.rest ?? ex.restSeconds) : 90,
        });
      }
    }
    next.sets = next.sets.map(s => {
      if (String(s.exName || '').toLowerCase() !== exName) return s;
      const r = bySet[Number(s.set) || 1];
      if (!r) return s;
      return { ...s, weight: Number(r.weight) || 0, reps: Number(r.reps) || 0, done: !!r.done, serverId: r.id ?? s.serverId };
    });
  });
  return next;
}

async function upsertDailyPR(userId, exerciseName, date, records) {
  const { data } = await apiClient.post('/prs', { exerciseName, date, records }, { params: { userId } });
  return data;
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function SkeletonBox({ style }) {
  const opacity = useSharedValue(0.4);
  useEffect(() => {
    opacity.value = withRepeat(withSequence(withTiming(1, { duration: 600 }), withTiming(0.4, { duration: 600 })), -1, false);
  }, []);
  return <Reanimated.View style={[{ backgroundColor: UI.border, borderRadius: RADIUS.lg }, style, useAnimatedStyle(() => ({ opacity: opacity.value }))]} />;
}

function LoadingSkeleton({ isRTL = true }) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const titleAlign = isRTL ? 'flex-end' : 'flex-start';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <View style={S.headerShell}>
        <BrandHeaderSurface style={S.headerInner}>
          <View style={{ flexDirection: rowDir, alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
            <SkeletonBox style={{ width: 48, height: 48, borderRadius: RADIUS.lg, backgroundColor: withAlpha(UI.onHeader, 0.25) }} />
            <View style={{ flex: 1, alignItems: titleAlign, gap: 6 }}>
              <SkeletonBox style={{ height: 18, width: 140, borderRadius: RADIUS.sm, backgroundColor: withAlpha(UI.onHeader, 0.28) }} />
              <SkeletonBox style={{ height: 10, width: 90, borderRadius: RADIUS.xs, backgroundColor: withAlpha(UI.onHeader, 0.18) }} />
            </View>
            <View style={{ flexDirection: rowDir, gap: 8, flexShrink: 0 }}>
              <SkeletonBox style={{ width: 48, height: 48, borderRadius: RADIUS.lg, backgroundColor: withAlpha(UI.onHeader, 0.22) }} />
              <SkeletonBox style={{ width: 48, height: 48, borderRadius: RADIUS.lg, backgroundColor: withAlpha(UI.onHeader, 0.22) }} />
            </View>
          </View>

          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: withAlpha(UI.onHeader, 0.18) }} />

          <View style={{ flexDirection: rowDir, gap: 10, paddingHorizontal: SPACING[4], paddingBottom: SPACING[2] }}>
            {[56, 56, 56, 56, 56].map((w, i) => (
              <SkeletonBox
                key={i}
                style={{
                  height: 58,
                  width: w,
                  borderRadius: RADIUS.lg,
                  backgroundColor: i === 2 ? withAlpha(UI.onHeader, 0.92) : withAlpha(UI.onHeader, 0.18),
                }}
              />
            ))}
          </View>
        </BrandHeaderSurface>
      </View>

      <View style={{ padding: SPACING[4], gap: SPACING[3] }}>
        <View style={S.exCard}>
          <SkeletonBox style={{ height: HERO_H, borderRadius: RADIUS.xl, backgroundColor: COLORS.primary[100] }} />
          <View style={{ flexDirection: rowDir, gap: 12, paddingHorizontal: SPACING[2], paddingTop: SPACING[4], paddingBottom: SPACING[2], overflow: 'hidden' }}>
            {[1, 2, 3, 4, 5].map(i => (
              <SkeletonBox key={i} style={{ width: 66, height: 66, borderRadius: RADIUS.lg, flexShrink: 0, backgroundColor: i === 1 ? COLORS.primary[200] : COLORS.primary[100] }} />
            ))}
          </View>
        </View>

        <View style={{ height: 64, padding: 8, alignItems: 'center', flexDirection: rowDir, gap: 8, ...softStyle(true, { size: 'lg', radius: RADIUS.full }) }}>
          <SkeletonBox style={{ width: 48, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
          <SkeletonBox style={{ flex: 1, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
          <SkeletonBox style={{ width: 48, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
          <SkeletonBox style={{ width: 88, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[200] }} />
        </View>

        <View style={S.setsCard}>
          <View style={[S.setsHead, { flexDirection: rowDir }]}>
            <SkeletonBox style={{ width: SET_NO_W, height: 10, borderRadius: RADIUS.xs, backgroundColor: COLORS.primary[100] }} />
            <SkeletonBox style={{ flex: 1, height: 10, borderRadius: RADIUS.xs, backgroundColor: COLORS.primary[100] }} />
            <SkeletonBox style={{ flex: 1, height: 10, borderRadius: RADIUS.xs, backgroundColor: COLORS.primary[100] }} />
            <SkeletonBox style={{ width: CHECK_W, height: 10, borderRadius: RADIUS.xs, backgroundColor: COLORS.primary[100] }} />
          </View>
          {[0, 1, 2].map(i => (
            <View key={i} style={[S.setRow, { flexDirection: rowDir }]}>
              <SkeletonBox style={{ width: SET_NO_W, height: SET_NO_W, borderRadius: RADIUS.full, flexShrink: 0, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ flex: 1, height: 44, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ flex: 1, height: 44, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ width: 36, height: 36, marginHorizontal: 4, borderRadius: RADIUS.full, flexShrink: 0, backgroundColor: COLORS.primary[100] }} />
            </View>
          ))}
          <View style={{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING[4] }}>
            <SkeletonBox style={{ width: 120, height: 44, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[200] }} />
            <View style={{ flexDirection: rowDir, gap: 10 }}>
              <SkeletonBox style={{ width: 44, height: 44, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ width: 44, height: 44, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ─── Bottom sheet ─────────────────────────────────────────────────────────────
// ─── YouTube player ───────────────────────────────────────────────────────────
function AppYouTubePlayer({ videoId, style }) {
  return (
    <View style={[{ flex: 1, backgroundColor: '#000' }, style]}>
      <YoutubePlayer
        key={videoId}
        height={Math.round(((SW - SPACING[0]) * 9) / 16)}
        width={SW}
        play={false}
        videoId={videoId}
        initialPlayerParams={{
          controls: true,
          modestbranding: true,
          rel: false,
          playsinline: true,
        }}
        webViewStyle={{ opacity: 0.99, backgroundColor: '#000' }}
        onReady={() => {}}
        onChangeState={() => {}}
        onError={() => {}}
      />
    </View>
  );
}

function extractYouTubeId(url) {
  if (!url) return null;

  const value = String(url).trim();

  const patterns = [/(?:youtube\.com\/watch\?v=)([A-Za-z0-9_-]{11})/, /(?:youtu\.be\/)([A-Za-z0-9_-]{11})/, /(?:youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/, /(?:youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/, /(?:youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/];

  for (const pattern of patterns) {
    const match = value.match(pattern);
    if (match?.[1]) return match[1];
  }

  return null;
}

function NativeVideoPlayer({ uri, style }) {
  const { isRTL } = useTranslation();
  const videoRef = useRef(null);
  const [status, setStatus] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const isPlaying = status?.isPlaying ?? false;

  const togglePlayback = async () => {
    if (!videoRef.current) return;
    try {
      if (isPlaying) await videoRef.current.pauseAsync();
      else await videoRef.current.playAsync();
    } catch (e) {
      setErrorMessage(e.message);
    }
  };

  if (error) {
    return (
      <View style={[style, { backgroundColor: UI.inverse, alignItems: 'center', justifyContent: 'center' }]}>
        <VideoIcon size={36} color={withAlpha(UI.onPrimary, 0.18)} />
        <Text style={{ color: withAlpha(UI.onPrimary, 0.4), fontSize: 12, marginTop: 8 }}>Failed to load video: {errorMessage || 'Unknown error'}</Text>
      </View>
    );
  }

  return (
    <View style={[style, { backgroundColor: '#000' }]}>
      <Video
        ref={videoRef}
        source={{ uri }}
        style={{ width: '100%', height: '100%' }}
        resizeMode={ResizeMode.CONTAIN}
        useNativeControls={true} // Set to true to show native controls for debugging
        isLooping={false}
        onPlaybackStatusUpdate={s => {
          setStatus(s);
          if (s.isLoaded && loading) setLoading(false);
          if (s.error) {
            Logger.error('Video error:', s.error);
            setErrorMessage(String(s.error));
            setError(true);
          }
        }}
        onError={error => {
          setLoading(false);
          setError(true);
          setErrorMessage(JSON.stringify(error));
        }}
      />
      {loading && (
        <View style={S.videoOverlay}>
          <ActivityIndicator size='large' color={withAlpha(UI.onPrimary, 0.7)} />
        </View>
      )}
      {!loading && !error && (
        <TouchableOpacity accessibilityRole='button' accessibilityLabel={spoken('playPause', isRTL)} hitSlop={8} onPress={togglePlayback} activeOpacity={0.85} style={S.videoOverlay}>
          {!isPlaying && (
            <View style={S.videoPlayBtn}>
              <Play size={22} color={UI.onPrimary} fill={UI.onPrimary} />
            </View>
          )}
        </TouchableOpacity>
      )}
      {!loading && status?.durationMillis > 0 && (
        <View style={S.videoProgressBar}>
          <View style={[S.videoProgressFill, { width: `${((status.positionMillis ?? 0) / status.durationMillis) * 100}%` }]} />
        </View>
      )}
    </View>
  );
}

const getMediaUrl = path => {
  if (!path) return '';

  const value = String(path).trim();

  if (value.startsWith('https://') || value.startsWith('http://')) {
    return value;
  }

  const baseUrl = ENV.BASE_IMG_URL.replace(/\/+$/, '');
  const cleanPath = value.startsWith('/') ? value : `/${value}`;

  return `${baseUrl}${cleanPath}`;
};

/** A small raised pill over the picture: rep range, tempo, duration. */
function MetaChip({ icon: Icon, color, text, isRTL }) {
  return (
    <View style={[S.metaChip, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <View style={{ direction: 'ltr' }}>
        <Icon size={13} color={color} strokeWidth={2.6} />
      </View>
      <Text style={[S.metaChipText, { fontFamily: getFont('bold', isRTL) }]}>{text}</Text>
    </View>
  );
}

function MediaCard({ exercise, activeMedia, onChangeMedia, isRTL }) {
  const { primary, palette } = useBrandScales();
  const fadeOpacity = useSharedValue(1);
  const [imgError, setImgError] = useState(false);
  const [imgBgError, setImgBgError] = useState(false);

  const imageUrl = getMediaUrl(exercise?.img);
  const video1Url = getMediaUrl(exercise?.video);
  const video2Url = getMediaUrl(exercise?.video2);

  useEffect(() => {
    setImgError(false);
    setImgBgError(false);
  }, [exercise?.id, imageUrl, video1Url, video2Url]);

  const handleChange = useCallback(
    key => {
      fadeOpacity.value = withSequence(withTiming(0, { duration: 80 }), withTiming(1, { duration: 180 }));
      setImgError(false);
      setImgBgError(false);
      onChangeMedia(key);
    },
    [onChangeMedia],
  );

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fadeOpacity.value }));

  const selectedVideoUrl = activeMedia === 'video2' ? video2Url || null : activeMedia === 'video' ? video1Url || null : null;

  const isVideo = !!selectedVideoUrl;
  const isYouTube = !!selectedVideoUrl && (selectedVideoUrl.includes('youtube.com') || selectedVideoUrl.includes('youtu.be') || selectedVideoUrl.includes('youtube-nocookie.com'));

  const ytId = isYouTube ? extractYouTubeId(selectedVideoUrl) : null;

  const exReps = normalizeReps(exercise?.targetReps);
  const exTempo = normalizeTempo(exercise?.tempo);
  const durationSec = Number(exercise?.durationSeconds ?? 0);
  const isCardio = exercise?.group === 'cardio';

  const mediaOptions = [
    { key: 'image', icon: ImageIcon, available: !!imageUrl },
    ...(video1Url
      ? [{ key: 'video', icon: video1Url.includes('youtube') || video1Url.includes('youtu.be') ? Youtube : VideoIcon, available: true }]
      : []),
    ...(video2Url ? [{ key: 'video2', icon: VideoIcon, available: true }] : []),
  ];
  const hasMultiple = mediaOptions.length > 1;
  const rowDir = isRTL ? 'row-reverse' : 'row';

  return (
    <View style={[S.hero, { backgroundColor: palette?.background || COLORS.lightBg }]}>
      <LinearGradient colors={[palette?.card || COLORS.lightSurface, palette?.background || COLORS.lightBg]} start={{ x: 0.3, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[primary[800] + '55', 'transparent']} start={{ x: 0.2, y: 0 }} end={{ x: 0.7, y: 0.7 }} style={StyleSheet.absoluteFill} />

      <Reanimated.View style={[{ ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' }, fadeStyle]}>
        {isVideo ? (
          isYouTube && ytId ? (
            <AppYouTubePlayer key={ytId} videoId={ytId} style={{ width: '100%', height: '100%' }} />
          ) : selectedVideoUrl ? (
            <NativeVideoPlayer key={selectedVideoUrl} uri={selectedVideoUrl} style={{ width: '100%', height: '100%' }} />
          ) : null
        ) : (
          <>
            {imageUrl && !imgBgError && (
              <Image
                source={{ uri: imageUrl, headers: { 'Cache-Control': 'max-age=86400', Accept: 'image/*' } }}
                style={{ position: 'absolute', top: -20, left: -20, width: SW + 40, height: HERO_H + 40 }}
                resizeMode='cover'
                blurRadius={Platform.OS === 'ios' ? 22 : 8}
                onError={() => setImgBgError(true)}
              />
            )}
            <View style={{ ...StyleSheet.absoluteFillObject, backgroundColor: imageUrl && !imgBgError ? 'rgba(4,8,15,0.45)' : 'transparent' }} />
            {imageUrl && !imgError ? (
              <Image
                source={{ uri: imageUrl, headers: { 'Cache-Control': 'max-age=86400', Accept: 'image/*' } }}
                style={{ width: '100%', height: '100%' }}
                resizeMode='contain'
                onError={() => setImgError(true)}
              />
            ) : (
              <BrandPlaceholder>
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Dumbbell size={52} color={withAlpha(UI.onPrimary, 0.12)} />
                </View>
              </BrandPlaceholder>
            )}
          </>
        )}
      </Reanimated.View>

      <View style={{ flex: 1, justifyContent: 'space-between', padding: SPACING[3] + 2, zIndex: 2 }} pointerEvents='box-none'>
        <View style={{ flexDirection: rowDir, justifyContent: 'space-between', alignItems: 'flex-start' }} pointerEvents='box-none'>
          <View style={{ flexDirection: rowDir, gap: 7, flexWrap: 'wrap', flex: 1, paddingEnd: 8 }}>
            {exReps ? <MetaChip icon={Repeat} color={UI.primaryFg} text={exReps} isRTL={isRTL} /> : null}
            {exTempo ? <MetaChip icon={Timer} color={UI.secondaryInk} text={exTempo} isRTL={isRTL} /> : null}
            {isCardio && durationSec > 0 ? (
              <MetaChip icon={Clock} color={UI.successInk} text={durationSec >= 60 ? Math.round(durationSec / 60) + 'm' : Math.round(durationSec) + 's'} isRTL={isRTL} />
            ) : null}
          </View>

          {hasMultiple && (
            <View style={{ flexDirection: rowDir, gap: 10, flexShrink: 0 }}>
              {mediaOptions.map(m => {
                const isActive = activeMedia === m.key;
                return (
                  <SoftButton
                    key={m.key}
                    accessibilityLabel={spoken('showMedia', isRTL)}
                    accessibilityState={{ selected: isActive, disabled: !m.available }}
                    hitSlop={5}
                    on='photo'
                    size='sm'
                    radius={RADIUS.full}
                    selected={isActive}
                    onPress={() => m.available && handleChange(m.key)}
                    disabled={!m.available}
                    style={S.heroIconBtn}>
                    <m.icon size={18} color={isActive ? UI.primaryFg : UI.textSub} strokeWidth={2.2} />
                  </SoftButton>
                );
              })}
            </View>
          )}
        </View>

        {exercise?.name && !isVideo ? (
          <Text
            style={{
              fontSize: 19,
              fontFamily: getFont('extraBold', isRTL),
              color: '#ffffff',
              letterSpacing: isRTL ? 0 : -0.2,
              textShadowColor: 'rgba(0,0,0,0.5)',
              textShadowOffset: { width: 0, height: 2 },
              textShadowRadius: 10,
              textAlign: isRTL ? 'right' : 'left',
            }}
            numberOfLines={2}>
            {exercise.name}
          </Text>
        ) : (
          <View />
        )}
      </View>
      <WellShade on='photo' size='md' radius={RADIUS.xl} />
    </View>
  );
}

const ExerciseItem = memo(function ExerciseItem({ exercise, isActive, isCompleted, done, total, onPick, isRTL }) {
  const [imgError, setImgError] = useState(false);

  const imageUrl = getMediaUrl(exercise?.img);
  const videoUrl = getMediaUrl(exercise?.video);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  const handlePress = () => {
    // The button's own press-in is the feedback; a second bouncing squeeze made it feel slow.
    Haptics.selectionAsync().catch(() => {});
    onPick({
      ...exercise,
      img: imageUrl,
      video: videoUrl,
      video2: getMediaUrl(exercise?.video2),
    });
  };

  const badgeBg = isCompleted ? COLORS.success : COLORS.primary[500];
  const badgeInk = readableOn(badgeBg);
  const mediaTint = isActive ? withAlpha(UI.headerShadow, 0.08) : isCompleted ? withAlpha(UI.success, 0.12) : withAlpha(UI.shadowColor, 0.1);

  return (
    <View>
      <SoftButton
        onPress={handlePress}
        accessibilityLabel={[exercise?.name, total > 0 ? `${done}/${total}` : null].filter(Boolean).join(', ')}
        accessibilityState={{ selected: isActive, checked: isCompleted }}
        selected={isActive}
        radius={RADIUS.lg}
        style={[S.exThumb, { alignItems: 'stretch' }, badgeHost(RADIUS.lg)]}>
          <View style={S.exThumbMedia}>
            {imageUrl && !imgError && (
              <Image
                source={{ uri: imageUrl, headers: { 'Cache-Control': 'max-age=86400', Accept: 'image/*' } }}
                style={{ position: 'absolute', top: -4, left: -4, width: 64, height: 64, opacity: isActive ? 0.9 : 0.6 }}
                resizeMode='cover'
                blurRadius={Platform.OS === 'ios' ? 5 : 2}
                onError={() => setImgError(true)}
              />
            )}
            <View style={{ ...StyleSheet.absoluteFillObject, backgroundColor: imageUrl && !imgError ? mediaTint : COLORS.primary[50] }} />
            {imageUrl && !imgError ? (
              <Image
                source={{ uri: imageUrl, headers: { 'Cache-Control': 'max-age=86400', Accept: 'image/*' } }}
                style={{ ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: isActive ? 1 : 0.9 }}
                resizeMode='contain'
                onError={() => setImgError(true)}
              />
            ) : (
              <BrandPlaceholder>
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <Dumbbell size={22} color={isActive ? COLORS.primary[500] : COLORS.primary[300]} strokeWidth={2} />
                </View>
              </BrandPlaceholder>
            )}
            {isCompleted && (
              <Reanimated.View entering={ZoomIn.duration(180)} style={{ ...StyleSheet.absoluteFillObject, backgroundColor: withAlpha(UI.success, 0.4), alignItems: 'center', justifyContent: 'center' }}>
                <Soft on='brand' bg={COLORS.success} size='sm' radius={RADIUS.full} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                  <Check size={15} color={readableOn(COLORS.success)} strokeWidth={3} />
                </Soft>
              </Reanimated.View>
            )}
            {isActive ? <WellShade on='photo' size='sm' radius={RADIUS.lg - 4} /> : null}
          </View>
          {isActive || isCompleted ? <View pointerEvents='none' style={[S.exThumbRing, { borderColor: isActive ? UI.primaryFg : UI.success }]} /> : null}

          {total > 0 && (
            <View
              pointerEvents='none'
              style={[S.thumbCount, softStyle(true, { on: 'brand', bg: badgeBg, size: 'sm', radius: RADIUS.full }), { [isRTL ? 'left' : 'right']: -6 }]}>
              <Text
                style={{
                  fontSize: 11,
                  lineHeight: 17,
                  fontFamily: getFont('bold', isRTL),
                  color: badgeInk,
                  textAlign: 'center',
                  includeFontPadding: false,
                }}>
                {isCompleted ? total : done > 0 ? `${done}/${total}` : total}
              </Text>
            </View>
          )}
      </SoftButton>
    </View>
  );
});

// ─── Note card ────────────────────────────────────────────────────────────────
function NoteCard({ note, isRTL }) {
  const [expanded, setExpanded] = useState(false);
  if (!note || !String(note).trim()) return null;
  const text = String(note).trim();
  const isLong = text.length > 100;
  return (
    <Reanimated.View entering={FadeInDown.duration(220)}>
      <TouchableOpacity onPress={isLong ? () => setExpanded(e => !e) : undefined} activeOpacity={isLong ? 0.8 : 1} style={S.noteCard}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: SPACING[2] }}>
          <View style={{ width: 24, height: 24, borderRadius: RADIUS.lg, backgroundColor: UI.warningSoft, alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
            <Info size={12} color={UI.warningInk} strokeWidth={2} />
          </View>
          <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL), color: UI.warningInk, flex: 1, lineHeight: 18, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={expanded ? undefined : 2}>
            {text}
          </Text>
          {isLong && <ChevronDown size={14} color={UI.warningInk} style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }], marginTop: 3 }} />}
        </View>
      </TouchableOpacity>
    </Reanimated.View>
  );
}

// ─── Number input ─────────────────────────────────────────────────────────────
/** Long values (102.5) get a smaller number instead of being cut. */
const numberSize = text => (text.length >= 6 ? 12 : text.length >= 5 ? 14 : text.length >= 4 ? 15 : 18);

/** A raised disc inside a larger touch area; it goes in while touched. */
function StepButton({ icon: Icon, color, ...rest }) {
  return (
    <Pressable accessibilityRole='button' hitSlop={STEP_SLOP} style={S.stepBtn} {...rest}>
      {({ pressed }) => (
        <Soft up={!pressed} size='sm' radius={RADIUS.full} style={S.stepDisc}>
          <Icon size={15} color={color} strokeWidth={3} />
        </Soft>
      )}
    </Pressable>
  );
}

/** `label` tells a screen reader which set and field it is. */
function NumberInput({ value, onChange, onBump, isRTL, onBlur, label, placeholder = '0', keyboardType = 'decimal-pad' }) {
  const [focused, setFocused] = useState(false);
  const bump = dir => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onBump(dir);
  };
  return (
    <View style={[S.stepper, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {focused ? <View pointerEvents='none' style={S.stepFocusRing} /> : null}
      <StepButton icon={Minus} color={UI.textSub} accessibilityLabel={`${spoken('decrease', isRTL)}, ${label}`} onPress={() => bump(-1)} />
      <TextInput
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          onBlur?.();
        }}
        // Numbers are always set in the Latin face: the Arabic one sits too high in the capsule.
        style={[S.stepInput, { fontSize: numberSize(String(value ?? '')), fontFamily: getFont('extraBold', false) }]}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor={UI.textMuted}
        cursorColor={UI.primaryFg}
        selectionColor={withAlpha(UI.primary, 0.4)}
        returnKeyType='done'
        selectTextOnFocus
      />
      <StepButton icon={Plus} color={UI.primaryFg} accessibilityLabel={`${spoken('increase', isRTL)}, ${label}`} onPress={() => bump(1)} />
    </View>
  );
}

// ─── Set row ──────────────────────────────────────────────────────────────────
const SetRow = memo(function SetRow({ s, i, inputBuffer, onChangeBuffer, onBlurBuffer, onBump, onToggleDone, isRTL, labels }) {
  const getVal = (field, num) => {
    const key = `${s.id}:${field}`;
    if (Object.prototype.hasOwnProperty.call(inputBuffer, key)) return inputBuffer[key];
    return Number(num) === 0 ? '' : String(num ?? '');
  };
  const doneScale = useSharedValue(1);
  const doneStyle = useAnimatedStyle(() => ({ transform: [{ scale: doneScale.value }] }));
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const handleDone = () => {
    doneScale.value = withSequence(withTiming(0.72, { duration: 60 }), withSpring(1, { damping: 10, stiffness: 380 }));
    Haptics.selectionAsync();
    onToggleDone(s.id);
  };
  const setName = `${labels.set} ${s.set}`;
  return (
    <View style={[S.setRow, { flexDirection: rowDir }, s.done && S.setRowDone]}>
      {/* The fields already say which set they belong to. */}
      <Soft up={false} size='sm' radius={RADIUS.full} style={S.setNo} importantForAccessibility='no-hide-descendants' accessibilityElementsHidden>
        <Text style={[S.setNoText, { fontFamily: getFont('extraBold', false), color: s.done ? UI.primaryInk : UI.textSub }]}>{s.set}</Text>
      </Soft>
      <NumberInput
        label={`${labels.weight}, ${setName}`}
        onBlur={() => onBlurBuffer(s.id, 'weight')}
        value={getVal('weight', s.weight)}
        onChange={v => onChangeBuffer(s.id, 'weight', v)}
        onBump={d => onBump(s.id, 'weight', d)}
        isRTL={isRTL}
        placeholder='0'
        keyboardType='decimal-pad'
      />
      <NumberInput
        label={`${labels.reps}, ${setName}`}
        onBlur={() => onBlurBuffer(s.id, 'reps')}
        value={getVal('reps', s.reps)}
        onChange={v => onChangeBuffer(s.id, 'reps', v)}
        onBump={d => onBump(s.id, 'reps', d)}
        isRTL={isRTL}
        placeholder='0'
        keyboardType='number-pad'
      />

      <Reanimated.View style={doneStyle}>
        <Pressable accessibilityRole='checkbox' accessibilityState={{ checked: !!s.done }} accessibilityLabel={`${spoken('markDone', isRTL)}, ${setName}`} hitSlop={STEP_SLOP} onPress={handleDone} style={S.doneBtn}>
          {({ pressed }) => (
            <Soft up={!s.done && !pressed} on={s.done ? 'brand' : 'surface'} size='sm' radius={RADIUS.full} style={S.doneDisc}>
              {s.done ? (
                <Reanimated.View entering={ZoomIn.duration(120)}>
                  <Check size={18} color={UI.onPrimary} strokeWidth={3.4} />
                </Reanimated.View>
              ) : (
                <Check size={16} color={withAlpha(UI.textMuted, 0.5)} strokeWidth={2.8} />
              )}
            </Soft>
          )}
        </Pressable>
      </Reanimated.View>
    </View>
  );
});

// ─── Sets table ───────────────────────────────────────────────────────────────
function SetsTable({ currentSets, t, isRTL, inputBuffer, onChangeBuffer, onBlurBuffer, bump, toggleDone, addSet, removeSet, trySyncQueue, syncing, unsaved, lastSyncStatus }) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const weightUnit = t('table.kg', 'kg');
  const [setLabel, weightLabel, repsLabel] = [t('table.set'), t('table.weight'), t('table.reps')];
  const labels = useMemo(() => ({ set: setLabel, weight: weightLabel, reps: repsLabel }), [setLabel, weightLabel, repsLabel]);

  return (
    <Reanimated.View entering={FadeInDown.duration(260)} style={S.setsCard}>
      <View style={[S.setsHead, { flexDirection: rowDir }]}>
        <Text numberOfLines={1} style={[S.setsHeadText, { flex: 0, width: SET_NO_W, fontFamily: getFont('bold', isRTL) }]}>{labels.set}</Text>
        <Text style={[S.setsHeadText, { fontFamily: getFont('bold', isRTL) }]}>{labels.weight} <Text style={{ color: UI.textMuted, fontFamily: getFont('medium', isRTL) }}>({weightUnit})</Text></Text>
        <Text style={[S.setsHeadText, { fontFamily: getFont('bold', isRTL) }]}>{labels.reps}</Text>
        <Text numberOfLines={1} style={[S.setsHeadText, { flex: 0, width: CHECK_W, fontFamily: getFont('bold', isRTL) }]}>{t('table.done')}</Text>
      </View>

      <View style={{ gap: 4 }}>
        {currentSets.map((s, i) => (
          <SetRow
            key={s.id}
            s={s}
            i={i}
            inputBuffer={inputBuffer}
            onChangeBuffer={onChangeBuffer}
            onBlurBuffer={onBlurBuffer}
            onBump={bump}
            onToggleDone={toggleDone}
            isRTL={isRTL}
            labels={labels}
          />
        ))}
      </View>

      <View style={[{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING[4], paddingHorizontal: 2, gap: 8 }]}>
        <SoftButton
          on='brand'
          size='sm'
          radius={RADIUS.full}
          onPress={() => {
            addSet();
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          }}
          style={[S.addSetBtn, { flexDirection: rowDir }]}>
          <Plus size={17} color={UI.onPrimary} strokeWidth={2.8} />
          <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.onPrimary }}>{t('table.addSet', 'Add set')}</Text>
        </SoftButton>

        <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 10 }}>
          {lastSyncStatus === 'ok' && (
            <Reanimated.View entering={ZoomIn.duration(200)} style={{ flexDirection: rowDir, alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: COLORS.lightSuccessBg, borderWidth: 1, borderColor: COLORS.lightSuccessBrd }}>
              <Cloud size={11} color={COLORS.lightSuccess} />
              <Text style={{ fontSize: 10.5, fontFamily: getFont('semiBold', isRTL), color: COLORS.lightSuccess }}>{t('sync.synced')}</Text>
            </Reanimated.View>
          )}
          {lastSyncStatus === 'error' && (
            <Reanimated.View entering={ZoomIn.duration(200)} style={{ flexDirection: rowDir, alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: COLORS.lightDangerBg, borderWidth: 1, borderColor: COLORS.lightDangerBrd }}>
              <CloudOff size={11} color={COLORS.lightDanger} />
              <Text style={{ fontSize: 10.5, fontFamily: getFont('semiBold', isRTL), color: COLORS.lightDanger }}>{t('sync.someFailed')}</Text>
            </Reanimated.View>
          )}
          <SoftButton
            accessibilityLabel={spoken('removeSet', isRTL)}
            size='sm'
            radius={RADIUS.full}
            onPress={() => {
              removeSet();
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            disabled={currentSets.length <= 1}
            style={S.tableActionBtn}>
            <Minus size={18} color={UI.textSub} strokeWidth={2.5} />
          </SoftButton>
          <SoftButton accessibilityLabel={spoken('sync', isRTL)} size='sm' radius={RADIUS.full} onPress={() => trySyncQueue(true)} disabled={syncing} style={S.tableActionBtn}>
            {syncing ? <ActivityIndicator size='small' color={UI.primaryFg} /> : unsaved ? <CloudOff size={18} color={UI.warningInk} /> : <Cloud size={18} color={UI.textSub} />}
          </SoftButton>
        </View>
      </View>
    </Reanimated.View>
  );
}

// ─── Notes sheet ──────────────────────────────────────────────────────────────
function NotesSheet({ visible, onClose, plan, t, isRTL }) {
  const notes = (Array.isArray(plan?.notes) ? plan.notes : []).map(n => String(n ?? '').trim()).filter(Boolean);
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={StickyNote} title={t('notes.modalTitle')} subtitle={plan?.name} height={0.72}>
      <NotesList notes={notes} t={t} isRTL={isRTL} />
    </SoftSheet>
  );
}

function NotesList({ notes, t, isRTL }) {
  const insets = useSafeAreaInsets();
  if (!notes.length) return <StateView icon={StickyNote} title={t('notes.empty')} />;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[2], paddingBottom: insets.bottom + SPACING[6], gap: SPACING[3] }}>
      {notes.map((note, idx) => (
        <Reanimated.View key={idx} entering={FadeInDown.delay(Math.min(idx * 40, 240)).duration(240)}>
          <Soft size='md' radius={RADIUS.xl} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: SPACING[3], padding: SPACING[4] }}>
            <Soft up={false} size='sm' radius={RADIUS.full} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 13, lineHeight: 19, includeFontPadding: false, fontFamily: getFont('extraBold', false), color: UI.primaryInk }}>{idx + 1}</Text>
            </Soft>
            <Text style={{ flex: 1, paddingTop: 4, fontSize: 14, lineHeight: 24, fontFamily: getFont('medium', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{note}</Text>
          </Soft>
        </Reanimated.View>
      ))}
    </ScrollView>
  );
}

function StaticHeader({ fiveDayTabs, selectedDay, changeDay, isRTL, t, fontBlack, setAudioOpen, setNotesOpen, sectionTabs, activeSection, setActiveSection, workout, currentExId, setCurrentExId, setActiveMedia }) {
  const { branding } = useTenantTheme();
  const { t: tRoot } = useTranslation();

  return (
    <ScreenHeader
      leading={
        <HeaderBox>
          <BrandLogo on={UI.headerColors[0]} size={38} borderRadius={RADIUS.md} />
        </HeaderBox>
      }
      title={t('title')}
      subtitle={`${isRTL ? '\u200F' : ''}${branding.shortName} · ${t('subtitle', '')}`}
      actions={
        <>
          <HeaderButton icon={Headphones} label={tRoot('a11y.audio')} onPress={() => setAudioOpen(true)} />
          <HeaderButton icon={StickyNote} label={tRoot('a11y.planNotes')} onPress={() => setNotesOpen(true)} />
        </>
      }>
        <View style={{ paddingBottom: sectionTabs.length > 1 ? SPACING[1] : 0 }}>
          <DayTabs tabs={fiveDayTabs} active={selectedDay} onChange={changeDay} isRTL={isRTL} variant='dayCards' align='auto' tone='onPrimary' />
        </View>

        {sectionTabs.length > 1 && (
          <View style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
            <DayTabs
              tabs={sectionTabs}
              active={activeSection}
              onChange={sect => {
                Haptics.selectionAsync();
                setActiveSection(sect);
                const first = (workout?.exercises || []).find(e => (e.group || 'workout') === sect);
                if (first) {
                  setCurrentExId(first.id);
                  setActiveMedia('image');
                }
              }}
              isRTL={isRTL}
              tone='onPrimary'
            />
          </View>
        )}
    </ScreenHeader>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function WorkoutScreen() {
  const barSpace = useBarSpace();
  const { t: tRaw, isRTL } = useTranslation();
  const t = useCallback(
    (key, fallback) => {
      try {
        const full = `MyWorkouts.${key}`;
        const v = tRaw(full);
        if (v == null || v === '' || v === full || v === key) return fallback != null ? fallback : key;
        return v;
      } catch {
        return fallback != null ? fallback : key;
      }
    },
    [tRaw],
  );

  const user = useUser();
  const USER_ID = user?.id ?? null;
  const [isAudioHubMinimized, setIsAudioHubMinimized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState(null);
  const [planLoadReason, setPlanLoadReason] = useState(null);
  const [selectedDay, setSelectedDay] = useState('monday');
  const [activeSection, setActiveSection] = useState('workout');
  const [workout, setWorkout] = useState(null);
  const [currentExId, setCurrentExId] = useState(undefined);
  const [activeMedia, setActiveMedia] = useState('image');
  const [notesOpen, setNotesOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncStatus, setLastSyncStatus] = useState('');
  const [inputBuffer, setInputBuffer] = useState({});
  const [completedEx, setCompletedEx] = useState(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [online, setOnline] = useState(true);
  const lastSavedRef = useRef(new Map());
  const exListRef = useRef(null);

  const fontBlack = getFont('black', isRTL);

  useEffect(() => {
    const u = NetInfo.addEventListener(s => setOnline(!!s.isConnected));
    return u;
  }, []);

  const isExerciseCompleted = useCallback(
    exId => {
      if (!workout?.sets) return false;
      const exSets = workout.sets.filter(s => s.exId === exId);
      return exSets.length > 0 && exSets.every(s => s.done);
    },
    [workout],
  );

  useEffect(() => {
    if (workout?.exercises) {
      const s = new Set();
      workout.exercises.forEach(ex => {
        if (isExerciseCompleted(ex.id)) s.add(ex.id);
      });
      setCompletedEx(prev => (prev.size === s.size && [...s].every(id => prev.has(id)) ? prev : s));
    }
  }, [workout, isExerciseCompleted]);

  const applyInitialRecords = useCallback((session, recordsByExercise) => {
    if (!session?.sets?.length) return session;
    const next = { ...session, sets: session.sets.map(s => ({ ...s })) };
    Object.entries(recordsByExercise || {}).forEach(([exName, recs]) => {
      const bySet = {};
      recs.forEach(r => (bySet[Number(r.setNumber) || 1] = r));
      next.sets = next.sets.map(s => {
        if (s.exName !== exName) return s;
        const r = bySet[Number(s.set) || 1];
        if (!r) return s;
        return { ...s, weight: Number(r.weight) || 0, reps: Number(r.reps) || 0, done: !!r.done, serverId: r.id ?? s.serverId };
      });
    });
    return next;
  }, []);

  async function persistSnapshot(nextWorkout, exId, userId) {
    if (!nextWorkout || !exId || !userId) return;
    const ex = nextWorkout.exercises?.find(e => e.id === exId);
    if (!ex) return;
    const records = (nextWorkout.sets || []).filter(s => s.exId === exId).map(s => ({ id: s.serverId, weight: Number(s.weight) || 0, reps: Number(s.reps) || 0, done: !!s.done, setNumber: Number(s.set) || 1 }));
    await upsertQueueItem({ userId, date: todayISO(), exerciseName: ex.name, records });
  }

  const dayTabs = useMemo(() => {
    const byKey = Object.fromEntries((plan?.program?.days || []).map(d => [String(d.dayOfWeek ?? '').toLowerCase(), d]));
    const validDays = WEEK_ORDER.filter(d => {
      const dp = byKey[d];
      if (!dp) return false;
      const norm = normalizeDayProgram(dp);
      return (norm.allExercises || []).length > 0;
    });
    const keys = validDays.length > 0 ? validDays : WEEK_ORDER;
    const dayIdToJs = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
    const today = new Date();
    const todayJs = today.getDay();
    return keys.map(d => {
      const targetJs = dayIdToJs[d] ?? 0;
      const diff = targetJs - todayJs;
      const dateObj = new Date(today);
      dateObj.setDate(today.getDate() + diff);
      return {
        key: d,
        label: t(`days.${d}`, d.slice(0, 3).toUpperCase()),
        date: dateObj.getDate(),
      };
    });
  }, [plan, t]);

  const fiveDayTabs = useMemo(() => {
    if (!dayTabs.length) return dayTabs;
    const idx = dayTabs.findIndex(tb => tb.key === selectedDay);
    const clampedIdx = idx < 0 ? 0 : idx;
    const start = Math.max(0, Math.min(clampedIdx - 2, dayTabs.length - 5));
    return dayTabs.slice(start, start + 5);
  }, [dayTabs, selectedDay]);

  const loadGenRef = useRef(0);

  const loadDay = useCallback(
    async (dayId, planData) => {
      const gen = ++loadGenRef.current;
      const byKey = Object.fromEntries((planData?.program?.days || []).map(d => [String(d.dayOfWeek ?? '').toLowerCase(), d]));
      const dayProgramRaw = byKey[dayId] || { id: dayId };
      const dayProgramNorm = normalizeDayProgram(dayProgramRaw);
      const initSection = pickInitialSection(dayProgramNorm);
      setActiveSection(initSection);
      let session = createSessionFromDay(dayProgramNorm);
      const first = (session.exercises || []).find(x => x.group === initSection) || session.exercises?.[0];
      setCurrentExId(first?.id);
      setActiveMedia('image');
      setInputBuffer({});
      setLastSyncStatus('');
      setWorkout(session);
      lastSavedRef.current.clear();
      session?.sets?.forEach(s => lastSavedRef.current.set(s.id, { weight: s.weight, reps: s.reps, done: s.done }));
      try {
        const { recordsByExercise } = await fetchLastDayByName(USER_ID, dayId, planData);
        if (gen !== loadGenRef.current) return;
        session = applyInitialRecords(session, recordsByExercise);
        session = await applyPendingQueue(session, USER_ID);
        if (gen !== loadGenRef.current) return;
        setWorkout(session);
        const q = await loadQueue();
        const today = todayISO();
        setUnsaved(q.some(i => i.userId === USER_ID && i.date === today));
        lastSavedRef.current.clear();
        session.sets.forEach(s => lastSavedRef.current.set(s.id, { weight: s.weight, reps: s.reps, done: s.done }));
      } catch {}
    },
    [USER_ID, applyInitialRecords],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);

        // USER_ID is often null on first paint — resolve from storage first
        const storedUser = await loadUserFromStorage().catch(() => null);
        const uid = USER_ID || storedUser?.id || null;

        const net = await NetInfo.fetch().catch(() => ({ isConnected: true }));
        const isOnline = !!net?.isConnected;
        setOnline(isOnline);

        let p = null;
        let reason = isOnline ? null : 'offline';
        if (isOnline && uid) {
          const result = await fetchActivePlanResult(uid);
          p = result.plan;
          reason = result.reason;
          if (p) {
            await AsyncStorage.setItem(planCacheKey(uid), JSON.stringify(p)).catch(() => {});
          } else if (reason === 'no-plan' || reason === 'empty-plan') {
            // Drop stale disk plans so a previous assignment cannot mask "none".
            await AsyncStorage.removeItem(planCacheKey(uid)).catch(() => {});
            await AsyncStorage.removeItem(LOCAL_KEY_PLAN_CACHE).catch(() => {});
          }
        } else if (isOnline && !uid) {
          reason = 'no-user';
        }
        if (!p && reason !== 'no-plan' && reason !== 'empty-plan') {
          // Prefer per-user cache; also try legacy key for one-time migration.
          // Skip when the server explicitly said there is no plan.
          const cached =
            (await AsyncStorage.getItem(planCacheKey(uid)).catch(() => null)) ||
            (await AsyncStorage.getItem(LOCAL_KEY_PLAN_CACHE).catch(() => null));
          if (cached) {
            try {
              p = JSON.parse(cached);
              if (p && uid) await AsyncStorage.setItem(planCacheKey(uid), cached).catch(() => {});
            } catch {}
          }
        }

        if (!mounted) return;
        setPlan(p);
        setPlanLoadReason(p ? null : reason);

        const byKey = Object.fromEntries((p?.program?.days || []).map(d => [String(d.dayOfWeek ?? '').toLowerCase(), d]));
        const trainingKeys = WEEK_ORDER.filter(d => {
          const dp = byKey[d];
          if (!dp) return false;
          return (normalizeDayProgram(dp).allExercises || []).length > 0;
        });
        const allKeys = (Array.isArray(p?.program?.days) ? p.program.days : []).map(d => String(d.dayOfWeek ?? '').toLowerCase());
        const dayPool = trainingKeys.length ? trainingKeys : allKeys.length ? allKeys : WEEK_ORDER;

        const savedDay =
          (await AsyncStorage.getItem(selectedDayKey(uid)).catch(() => null)) ||
          (await AsyncStorage.getItem(LOCAL_KEY_SELECTED_DAY).catch(() => null));

        // Never open on a rest day when training days exist
        const initialDayId =
          (savedDay && dayPool.includes(savedDay) ? savedDay : null) || pickTodayId(dayPool);

        setSelectedDay(initialDayId);
        await AsyncStorage.setItem(selectedDayKey(uid), initialDayId).catch(() => {});
        await loadDay(initialDayId, p);
      } catch (e) {
        Logger.error('workouts', e);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [USER_ID]);

  const changeDay = useCallback(
    async dayId => {
      setSelectedDay(dayId);
      setInputBuffer({});
      setUnsaved(false);
      setActiveMedia('image');
      await AsyncStorage.setItem(selectedDayKey(USER_ID), dayId).catch(() => {});
      await loadDay(dayId, plan);
    },
    [plan, loadDay, USER_ID],
  );

  const ensureSetsCount = useCallback((w, exId, desired, fallbackReps) => {
    if (!w || exId == null) return w;
    const exIdStr = String(exId);
    const existing = (w.sets || []).filter(s => String(s.exId) === exIdStr);
    // Never shrink below sets the user already added
    const d = Math.max(existing.length, Math.max(1, Math.min(20, Number(desired) || 1)));
    const ex = (w.exercises || []).find(e => String(e.id) === exIdStr);
    const keepBySetNumber = new Map();
    existing
      .sort((a, b) => Number(a.set) - Number(b.set))
      .forEach(s => {
        const sn = Number(s.set) || 1;
        if (!keepBySetNumber.has(sn)) keepBySetNumber.set(sn, s);
      });
    const kept = [...keepBySetNumber.values()].slice(0, d);
    if (kept.length === existing.length && kept.length >= d) return w;
    let nextSets = (w.sets || []).filter(s => String(s.exId) !== exIdStr);
    nextSets.push(...kept);
    const base = kept[kept.length - 1] || { targetReps: fallbackReps || ex?.targetReps || '10', restTime: 90 };
    for (let i = kept.length + 1; i <= d; i++) {
      nextSets.push({ id: `${exIdStr}-set${i}`, exId: exIdStr, exName: ex?.name || 'Exercise', set: i, targetReps: fallbackReps || ex?.targetReps || base.targetReps, weight: 0, reps: 0, effort: null, done: false, pr: false, restTime: Number.isFinite(ex?.rest ?? ex?.restSeconds) ? (ex?.rest ?? ex?.restSeconds) : base.restTime });
    }
    return { ...w, sets: nextSets };
  }, []);

  const addSet = useCallback(() => {
    setWorkout(w => {
      if (!w) return w;
      const exSets = w.sets.filter(s => s.exId === currentExId);
      const nextIndex = exSets.length + 1;
      const base = exSets[exSets.length - 1] || { targetReps: '10', restTime: 90 };
      const ex = w.exercises.find(e => e.id === currentExId);
      const newSet = { id: `${currentExId}-set${nextIndex}`, exId: currentExId, exName: ex?.name || 'Exercise', set: nextIndex, targetReps: ex?.targetReps ?? base.targetReps, weight: 0, reps: 0, effort: null, done: false, pr: false, restTime: Number.isFinite(ex?.rest ?? ex?.restSeconds) ? (ex?.rest ?? ex?.restSeconds) : base.restTime };
      const next = { ...w, sets: [...w.sets, newSet] };
      lastSavedRef.current.set(newSet.id, { weight: 0, reps: 0, done: false });
      persistSnapshot(next, currentExId, USER_ID);
      setUnsaved(true);
      return next;
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [currentExId, USER_ID]);

  const removeSet = useCallback(() => {
    setWorkout(w => {
      if (!w) return w;
      const exSets = w.sets.filter(s => s.exId === currentExId);
      if (exSets.length <= 1) return w;
      const lastId = exSets[exSets.length - 1].id;
      const next = { ...w, sets: w.sets.filter(s => s.id !== lastId) };
      lastSavedRef.current.delete(lastId);
      persistSnapshot(next, currentExId, USER_ID);
      setUnsaved(true);
      return next;
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [currentExId, USER_ID]);

  const toggleDone = useCallback(
    setId => {
      setWorkout(w => {
        if (!w) return w;
        const next = { ...w, sets: w.sets.map(s => (s.id === setId ? { ...s, done: !s.done } : s)) };
        persistSnapshot(next, currentExId, USER_ID);
        setUnsaved(true);
        return next;
      });
    },
    [currentExId, USER_ID],
  );

  const bump = useCallback(
    (setId, field, delta) => {
      setInputBuffer(prev => {
        const n = { ...prev };
        delete n[`${setId}:${field}`];
        return n;
      });
      setWorkout(w => {
        if (!w) return w;
        let next = { ...w, sets: w.sets.map(s => (s.id === setId ? { ...s, [field]: Math.max(0, Number(s[field] || 0) + delta) } : s)) };
        const u = next.sets.find(s => s.id === setId);
        if (u && Number(u.weight) > 0 && Number(u.reps) > 0) next = { ...next, sets: next.sets.map(s => (s.id === setId ? { ...s, done: true } : s)) };
        persistSnapshot(next, currentExId, USER_ID);
        setUnsaved(true);
        return next;
      });
    },
    [currentExId, USER_ID],
  );

  const handleChangeBuffer = useCallback((setId, field, raw) => {
    const key = `${setId}:${field}`;
    let v = raw.replace(/[^\d.]/g, '');
    const parts = v.split('.');
    if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('');
    setInputBuffer(prev => ({ ...prev, [key]: v }));
  }, []);

  const handleBlurBuffer = useCallback(
    (setId, field) => {
      const key = `${setId}:${field}`;
      setInputBuffer(prev => {
        const raw = prev[key];
        const n = { ...prev };
        delete n[key];
        const num = raw === '' || raw == null ? 0 : Number(raw);
        const val = Number.isFinite(num) ? num : 0;
        setWorkout(w => {
          if (!w) return w;
          let next = { ...w, sets: w.sets.map(s => (s.id === setId ? { ...s, [field]: val } : s)) };
          const u = next.sets.find(s => s.id === setId);
          if (u && Number(u.weight) > 0 && Number(u.reps) > 0) next = { ...next, sets: next.sets.map(s => (s.id === setId ? { ...s, done: true } : s)) };
          persistSnapshot(next, currentExId, USER_ID);
          setUnsaved(true);
          return next;
        });
        return n;
      });
    },
    [currentExId, USER_ID],
  );

  const toggleExerciseCompletion = useCallback(
    exId => {
      const wasCompleted = isExerciseCompleted(exId);
      setWorkout(prev => {
        if (!prev) return prev;
        const next = { ...prev, sets: prev.sets.map(s => (s.exId === exId ? { ...s, done: !wasCompleted } : s)) };
        persistSnapshot(next, exId, USER_ID);
        setUnsaved(true);
        setCompletedEx(p => {
          const n = new Set(p);
          if (!wasCompleted) n.add(exId);
          else n.delete(exId);
          return n;
        });
        return next;
      });
    },
    [isExerciseCompleted, USER_ID],
  );

  const syncingRef = useRef(false);
  const trySyncQueue = useCallback(
    async (showStatus = true) => {
      if (syncingRef.current) return;
      const qStart = (await loadQueue()).filter(i => i.userId === USER_ID);
      if (!qStart.length) {
        if (showStatus) {
          setLastSyncStatus('ok');
          setTimeout(() => setLastSyncStatus(''), 1500);
        }
        setUnsaved(false);
        return;
      }
      syncingRef.current = true;
      setSyncing(true);
      let anyError = false;
      for (const item of qStart) {
        try {
          await upsertDailyPR(item.userId, item.exerciseName, item.date, item.records);
          await removeQueueItem(item);
        } catch {
          anyError = true;
        }
      }
      syncingRef.current = false;
      setSyncing(false);
      if (showStatus) {
        setLastSyncStatus(anyError ? 'error' : 'ok');
        setTimeout(() => setLastSyncStatus(''), 1500);
      }
      const still = await loadQueue();
      // Changed while it was being sent: send the newer version too.
      if (!anyError && still.some(i => i.userId === USER_ID)) setTimeout(() => syncNowRef.current(false), 2500);
      const exName = workout?.exercises?.find(e => e.id === currentExId)?.name;
      setUnsaved(!!exName && still.some(i => i.userId === USER_ID && i.exerciseName === exName && i.date === todayISO()));
    },
    [USER_ID, workout, currentExId],
  );

  const exercisesBySection = useMemo(() => (workout?.exercises || []).filter(ex => (ex.group || 'workout') === activeSection), [workout?.exercises, activeSection]);

  // In RTL the horizontal list uses row-reverse (first item on the right).
  // Scroll offset 0 shows the LEFT edge, so we must scrollToEnd to reveal the start.
  useEffect(() => {
    if (!exercisesBySection.length) return;
    const id = requestAnimationFrame(() => {
      const node = exListRef.current;
      if (!node) return;
      if (isRTL) node.scrollToEnd({ animated: false });
      else node.scrollTo({ x: 0, animated: false });
    });
    return () => cancelAnimationFrame(id);
  }, [isRTL, activeSection, selectedDay, exercisesBySection.length]);
  const pickExercise = useCallback(exercise => {
    startTransition(() => {
      setCurrentExId(exercise.id);
      setActiveMedia('image');
    });
  }, []);

  const currentExercise = useMemo(() => {
    const all = workout?.exercises || [];
    return all.find(e => e.id === currentExId) || exercisesBySection[0];
  }, [workout?.exercises, currentExId, exercisesBySection]);
  const isCardio = (currentExercise?.group || activeSection) === 'cardio';
  const currentSets = useMemo(() => (workout?.sets || []).filter(s => s.exId === currentExercise?.id), [workout?.sets, currentExercise?.id]);
  const exReps = useMemo(() => normalizeReps(currentExercise?.targetReps), [currentExercise?.targetReps]);
  const exTempo = useMemo(() => normalizeTempo(currentExercise?.tempo), [currentExercise?.tempo]);

  useEffect(() => {
    if (!currentExercise?.id) return;
    setWorkout(w => ensureSetsCount(w, currentExercise.id, currentExercise?.targetSets ?? 2, exReps || currentExercise?.targetReps));
  }, [currentExercise?.id]);

  const sectionTabs = useMemo(() => {
    const all = workout?.exercises || [];
    const list = [];
    if (all.some(e => (e.group || 'workout') === 'warmup')) list.push({ key: 'warmup', label: t('sections.warmup') });
    if (all.some(e => (e.group || 'workout') === 'workout')) list.push({ key: 'workout', label: t('sections.workout') });
    if (all.some(e => (e.group || 'workout') === 'cardio')) list.push({ key: 'cardio', label: t('sections.cardio') });
    return list.length ? list : [{ key: 'workout', label: t('sections.workout') }];
  }, [workout?.exercises, t]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const { plan: p, reason } = USER_ID ? await fetchActivePlanResult(USER_ID, { force: true }) : { plan, reason: 'no-user' };
      setPlanLoadReason(p ? null : reason);
      if (p) {
        setPlan(p);
        await AsyncStorage.setItem(planCacheKey(USER_ID), JSON.stringify(p)).catch(() => {});
        await loadDay(selectedDay, p);
      } else {
        await loadDay(selectedDay, plan);
      }
      await trySyncQueue(false);
    } finally {
      setRefreshing(false);
    }
  }, [selectedDay, plan, loadDay, USER_ID, trySyncQueue]);

  // Auto-sync pending queue when back online / after first load
  useEffect(() => {
    if (!loading && online && USER_ID) {
      trySyncQueue(false);
    }
  }, [online, loading, USER_ID]);

  // Send what was logged shortly after the last change, so the coach sees it without a manual sync.
  const syncNowRef = useRef(trySyncQueue);
  useEffect(() => {
    syncNowRef.current = trySyncQueue;
  }, [trySyncQueue]);
  useEffect(() => {
    if (!unsaved || !online) return;
    const id = setTimeout(() => syncNowRef.current(false), 2500);
    return () => clearTimeout(id);
  }, [workout?.sets, unsaved, online]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', () => syncNowRef.current(false));
    return () => {
      sub.remove();
      syncNowRef.current(false);
    };
  }, []);

  const planLoadFailed = !plan && (planLoadReason === 'request-failed' || planLoadReason === 'offline');

  if (loading) return <LoadingSkeleton isRTL={isRTL} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <ScrollView
        contentContainerStyle={{
          paddingBottom: barSpace + (isAudioHubMinimized ? MINI_PLAYER_H + 12 : 0),
        }}
        showsVerticalScrollIndicator={false}
        decelerationRate='normal'
        scrollEventThrottle={16}
        keyboardShouldPersistTaps='handled'
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary[500]} />}>
        {/* Part of the content, so it leaves with the scroll and is back at the top. */}
        <StaticHeader fiveDayTabs={fiveDayTabs} selectedDay={selectedDay} changeDay={changeDay} isRTL={isRTL} t={t} fontBlack={fontBlack} setAudioOpen={setAudioOpen} setNotesOpen={setNotesOpen} sectionTabs={sectionTabs} activeSection={activeSection} setActiveSection={setActiveSection} workout={workout} currentExId={currentExId} setCurrentExId={setCurrentExId} setActiveMedia={setActiveMedia} />

        {!online && (
          <View accessibilityLiveRegion='polite' style={[S.offlinePill, { flexDirection: isRTL ? 'row-reverse' : 'row', backgroundColor: UI.warningSoft, borderColor: UI.warning }]}>
            <CloudOff size={15} color={UI.warningInk} />
            <Text style={{ flex: 1, fontSize: 12, lineHeight: 19, fontFamily: getFont('semiBold', isRTL), color: UI.warningInk, textAlign: isRTL ? 'right' : 'left' }}>{unsaved ? t('sync.offlineSaved') : t('sync.offline')}</Text>
          </View>
        )}

        <View style={{ padding: SPACING[4], paddingTop: SPACING[2], gap: SPACING[4] }}>
          {!workout?.exercises?.length ? (
            planLoadFailed ? (
              <LoadErrorView onRetry={onRefresh} />
            ) : (
              <StateView
                icon={Dumbbell}
                title={plan ? t('noExercises') : t('noPlan')}
                hint={plan ? t('pickAnotherDay') : t('noPlanHint')}
              />
            )
          ) : (
            <>
              <Reanimated.View entering={FadeInDown.duration(300)} style={S.exCard}>
                <MediaCard exercise={currentExercise} activeMedia={activeMedia} onChangeMedia={setActiveMedia} isRTL={isRTL} />
                <ScrollView
                  ref={exListRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  decelerationRate='fast'
                  onContentSizeChange={() => {
                    if (!isRTL) return;
                    exListRef.current?.scrollToEnd({ animated: false });
                  }}
                  contentContainerStyle={{
                    // Room for the shadows and the count badge: a list clips what leaves its bounds.
                    paddingHorizontal: SPACING[2],
                    paddingTop: SPACING[4],
                    paddingBottom: SPACING[3],
                    gap: 12,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    justifyContent: 'flex-start',
                    alignItems: 'flex-start',
                    flexGrow: 1,
                  }}>
                  {exercisesBySection.map(ex => {
                    const exId = ex?.id;
                    const exSets = (workout?.sets || []).filter(s => s.exId === exId);
                    const done = exSets.filter(s => s.done).length;
                    const total = exSets.length;
                    return (
                      <ExerciseItem
                        key={exId}
                        exercise={ex}
                        isActive={currentExercise?.id === exId}
                        isCompleted={completedEx.has(exId)}
                        done={done}
                        total={total}
                        onPick={pickExercise}
                        isRTL={isRTL}
                      />
                    );
                  })}
                </ScrollView>
              </Reanimated.View>

              {!isCardio && <NoteCard note={currentExercise?.note} isRTL={isRTL} />}

              <Reanimated.View entering={FadeInDown.delay(50).duration(280)}>
                <RestTimerCard key={currentExercise?.id || 'timer'} initialSeconds={Number.isFinite(currentExercise?.restSeconds) ? currentExercise.restSeconds : Number.isFinite(currentExercise?.rest) ? currentExercise.rest : 90} isRTL={isRTL} t={t} />
              </Reanimated.View>

              {!isCardio && (
                <Reanimated.View entering={FadeInDown.delay(90).duration(280)}>
                  <SetsTable currentSets={currentSets} t={t} isRTL={isRTL} inputBuffer={inputBuffer} onChangeBuffer={handleChangeBuffer} onBlurBuffer={handleBlurBuffer} bump={bump} toggleDone={toggleDone} addSet={addSet} removeSet={removeSet} trySyncQueue={trySyncQueue} syncing={syncing} unsaved={unsaved} lastSyncStatus={lastSyncStatus} />
                </Reanimated.View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <NotesSheet visible={notesOpen} onClose={() => setNotesOpen(false)} plan={plan} t={t} isRTL={isRTL} />
      <AudioHubSheet visible={audioOpen} onClose={() => setAudioOpen(false)} isRTL={isRTL} onMinimizedChange={setIsAudioHubMinimized} />
    </SafeAreaView>
  );
}
