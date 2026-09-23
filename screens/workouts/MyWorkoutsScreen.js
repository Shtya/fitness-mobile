/* 
	- here not save my progress see what the problem 
 */

import React, { useCallback, useEffect, useMemo, useRef, useState, memo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Modal, Dimensions, RefreshControl, ActivityIndicator, Image, Platform, Pressable, StyleSheet, Animated } from 'react-native';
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
import { Dumbbell, X, Minus, Plus, Cloud, CloudOff, Check, Repeat, Timer, Clock, CheckCircle2, Play, Pause, RotateCcw, Headphones, StickyNote, Image as ImageIcon, Video as VideoIcon, BellOff, Info, Youtube, AlertCircle, Wifi, WifiOff, ChevronDown, Square, SkipForward, RefreshCw, Zap } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, SHADOWS, getFont } from '../../helpers/theme';
import apiClient from '../../helpers/apiClient';
import { AudioHubSheet } from './AudioHubSheet';
import { useUser, loadUserFromStorage } from './useUser';
import { DayTabsHeader, DayTabs } from '../../components/atoms/DayTabs';
import ENV from '../../helpers/env';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import RestTimerCard from './RestTimerCard';
import { neuInsetStyle, neuRaisedStyle, NEU_BG, NEU_DARK, NEU_PAGE } from '../../helpers/NeuRaised';
import { useBrandScales } from '../../helpers/brandTokens';
export { RestTimerCard };

const { width: SW, height: SH } = Dimensions.get('window');

const LOCAL_KEY_SELECTED_DAY = 'mw.selected.day';
const LOCAL_KEY_QUEUE = 'mw.pendingPRs.v2';
const LOCAL_KEY_PLAN_CACHE = 'mw.plan.cache';
const WEEK_ORDER = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const HERO_H = 210;

const planCacheKey = uid => `${LOCAL_KEY_PLAN_CACHE}.${uid || 'anon'}`;
const selectedDayKey = uid => `${LOCAL_KEY_SELECTED_DAY}.${uid || 'anon'}`;

// ─── Styles ───────────────────────────────────────────────────────────────────
const P = COLORS.primary;
const S = StyleSheet.create({
  sheet: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg, borderWidth: 1.5, borderTopColor: 'rgba(255,255,255,0.95)', borderStartColor: 'rgba(255,255,255,0.88)', borderBottomColor: 'rgba(100,116,139,0.22)', borderEndColor: 'rgba(100,116,139,0.18)', shadowColor: '#64748b', shadowOpacity: 0.42, shadowRadius: 16, shadowOffset: { width: 0, height: -6 }, elevation: 20, paddingTop: SPACING[3] },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#dde3ed', alignSelf: 'center', marginBottom: SPACING[4] },
  sheetHeader: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING[5], paddingBottom: SPACING[4], borderBottomWidth: 1, borderBottomColor: '#f1f5f9', marginBottom: SPACING[2] },
  sheetCloseBtn: { width: 30, height: 30, borderRadius: RADIUS.lg, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  exCard: {
    borderRadius: RADIUS['2xl'],
    ...neuRaisedStyle(NEU_BG, 1.2, RADIUS['2xl']),
  },
  exThumb: {
    width: 58,
    height: 58,
    borderRadius: RADIUS.lg,
    backgroundColor: NEU_BG,
    overflow: 'visible',
    shadowColor: NEU_DARK,
    shadowOpacity: 0.38,
    shadowRadius: 7,
    shadowOffset: { width: 3, height: 4 },
    elevation: 7,
    borderWidth: 1.4,
    borderTopColor: 'rgba(255,255,255,0.96)',
    borderStartColor: 'rgba(255,255,255,0.88)',
    borderBottomColor: 'rgba(100,116,139,0.2)',
    borderEndColor: 'rgba(100,116,139,0.15)',
  },
  exThumbActive: {
    shadowColor: COLORS.primary[700],
    shadowOpacity: 0.42,
    shadowRadius: 10,
    shadowOffset: { width: 3, height: 5 },
    elevation: 10,
    borderTopColor: 'rgba(255,255,255,0.72)',
    borderStartColor: 'rgba(255,255,255,0.55)',
    borderBottomColor: 'rgba(37,99,235,0.38)',
    borderEndColor: 'rgba(37,99,235,0.28)',
  },
  exThumbDone: {
    shadowColor: '#059669',
    shadowOpacity: 0.38,
    shadowRadius: 9,
    shadowOffset: { width: 3, height: 4 },
    elevation: 9,
    borderTopColor: 'rgba(255,255,255,0.7)',
    borderStartColor: 'rgba(255,255,255,0.5)',
    borderBottomColor: 'rgba(5,150,105,0.4)',
    borderEndColor: 'rgba(5,150,105,0.28)',
  },
  exThumbMedia: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: RADIUS.lg - 2,
    overflow: 'hidden',
    margin: 2,
  },
  thumbCount: {
    position: 'absolute',
    top: -6,
    zIndex: 2,
    minWidth: 20,
    height: 20,
    borderRadius: RADIUS.full,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderTopColor: 'rgba(255,255,255,0.55)',
    borderStartColor: 'rgba(255,255,255,0.4)',
    borderBottomColor: 'rgba(15,48,120,0.28)',
    borderEndColor: 'rgba(15,48,120,0.2)',
    shadowColor: COLORS.primary[800],
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 1, height: 2 },
    elevation: 4,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary[500],
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 3, height: 4 },
    elevation: 7,
    borderWidth: 1.3,
    borderTopColor: 'rgba(255,255,255,0.42)',
    borderStartColor: 'rgba(255,255,255,0.32)',
    borderBottomColor: 'rgba(15,48,120,0.4)',
    borderEndColor: 'rgba(15,48,120,0.28)',
  },
  metaChipSecondary: {
    backgroundColor: COLORS.secondary[700],
    shadowColor: '#0b3d4a',
    borderTopColor: 'rgba(255,255,255,0.35)',
    borderStartColor: 'rgba(255,255,255,0.25)',
    borderBottomColor: 'rgba(5,40,50,0.45)',
    borderEndColor: 'rgba(5,40,50,0.32)',
  },
  metaChipSuccess: {
    backgroundColor: COLORS.success,
    shadowColor: '#065f46',
    borderTopColor: 'rgba(255,255,255,0.4)',
    borderStartColor: 'rgba(255,255,255,0.28)',
    borderBottomColor: 'rgba(6,78,59,0.45)',
    borderEndColor: 'rgba(6,78,59,0.3)',
  },
  heroIconBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    direction: 'ltr',
    backgroundColor: COLORS.primary[500],
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 3, height: 4 },
    elevation: 7,
    borderWidth: 1.3,
    borderTopColor: 'rgba(255,255,255,0.45)',
    borderStartColor: 'rgba(255,255,255,0.35)',
    borderBottomColor: 'rgba(15,48,120,0.4)',
    borderEndColor: 'rgba(15,48,120,0.28)',
  },
  heroIconBtnGhost: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
    borderWidth: 1.3,
    borderTopColor: 'rgba(255,255,255,0.4)',
    borderStartColor: 'rgba(255,255,255,0.3)',
    borderBottomColor: 'rgba(15,48,120,0.32)',
    borderEndColor: 'rgba(15,48,120,0.22)',
  },
  heroIconSlot: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    direction: 'ltr',
  },
  noteCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING[3] + 2,
    ...neuRaisedStyle('#fffbeb', 0.85, RADIUS.lg),
    borderBottomColor: '#fde68a',
    borderEndColor: '#fde68a',
  },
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
    borderTopColor: 'rgba(255,255,255,0.38)',
    borderStartColor: 'rgba(255,255,255,0.28)',
    borderBottomColor: 'rgba(15,34,128,0.45)',
    borderEndColor: 'rgba(15,34,128,0.35)',
    paddingBottom: SPACING[2],
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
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
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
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
  },
  doneBtn: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: NEU_BG,
    shadowColor: NEU_DARK,
    shadowOpacity: 0.4,
    shadowRadius: 5,
    shadowOffset: { width: 3, height: 3 },
    elevation: 6,
    borderWidth: 1.2,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderStartColor: 'rgba(255,255,255,0.85)',
    borderBottomColor: 'rgba(100,116,139,0.2)',
    borderEndColor: 'rgba(100,116,139,0.15)',
  },
  setsCard: {
    ...neuRaisedStyle(NEU_BG, 1.2, RADIUS['2xl'] + 2),
    padding: SPACING[5],
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.lg,
    ...neuInsetStyle(NEU_BG, RADIUS.lg),
  },
  setNumBadge: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: NEU_BG,
    shadowColor: NEU_DARK,
    shadowOpacity: 0.4,
    shadowRadius: 5,
    shadowOffset: { width: 3, height: 3 },
    elevation: 6,
    borderWidth: 1.2,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderStartColor: 'rgba(255,255,255,0.85)',
    borderBottomColor: 'rgba(100,116,139,0.2)',
    borderEndColor: 'rgba(100,116,139,0.15)',
  },
  stepperPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: NEU_BG,
    borderRadius: RADIUS.full,
    paddingVertical: 5,
    paddingHorizontal: 6,
    gap: 4,
    shadowColor: NEU_DARK,
    shadowOpacity: 0.28,
    shadowRadius: 6,
    shadowOffset: { width: 3, height: 3 },
    elevation: 4,
    borderWidth: 1.2,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderStartColor: 'rgba(255,255,255,0.88)',
    borderBottomColor: 'rgba(100,116,139,0.2)',
    borderEndColor: 'rgba(100,116,139,0.16)',
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    direction: 'ltr',
    backgroundColor: NEU_BG,
    shadowColor: NEU_DARK,
    shadowOpacity: 0.4,
    shadowRadius: 5,
    shadowOffset: { width: 3, height: 3 },
    elevation: 6,
    flexGrow: 0,
    flexShrink: 0,
    borderWidth: 1.2,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderStartColor: 'rgba(255,255,255,0.85)',
    borderBottomColor: 'rgba(100,116,139,0.2)',
    borderEndColor: 'rgba(100,116,139,0.15)',
  },
  stepBtnWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 0,
    flexShrink: 0,
    direction: 'ltr',
  },
  stepBtnIconSlot: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    direction: 'ltr',
  },
  stepBtnPlus: {
    backgroundColor: COLORS.primary[500],
    shadowColor: COLORS.primary[700],
    shadowOpacity: 0.5,
    borderTopColor: 'rgba(255,255,255,0.35)',
    borderStartColor: 'rgba(255,255,255,0.25)',
    borderBottomColor: 'rgba(15,48,120,0.35)',
    borderEndColor: 'rgba(15,48,120,0.25)',
  },
  tableActionBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: NEU_BG,
    shadowColor: NEU_DARK,
    shadowOpacity: 0.42,
    shadowRadius: 7,
    shadowOffset: { width: 4, height: 4 },
    elevation: 8,
    borderWidth: 1.2,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderStartColor: 'rgba(255,255,255,0.85)',
    borderBottomColor: 'rgba(100,116,139,0.2)',
    borderEndColor: 'rgba(100,116,139,0.15)',
  },
  offlinePill: { flexDirection: 'row', alignItems: 'center', gap: 7, marginHorizontal: SPACING[4], marginTop: SPACING[2], paddingHorizontal: SPACING[3], paddingVertical: 8, borderRadius: RADIUS.lg, borderWidth: 1 },

  // ── Video player ──
  videoOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  videoPlayBtn: { width: 54, height: 54, borderRadius: RADIUS.lg, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)' },
  videoProgressBar: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
  videoProgressFill: { height: '100%', backgroundColor: COLORS.primary[400], borderRadius: 2 },
});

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
async function upsertQueueItem(item) {
  const q = await loadQueue();
  const key = queueKey(item);
  const idx = q.findIndex(x => queueKey(x) === key);
  if (idx >= 0) q[idx] = { ...q[idx], ...item };
  else q.push({ ...item, createdAt: Date.now() });
  await saveQueue(q);
}
async function removeQueueItem(item) {
  await saveQueue((await loadQueue()).filter(x => queueKey(x) !== queueKey(item)));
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
    Logger.error('[MyWorkouts] /plans/active failed:', e?.response?.status ?? '', e?.response?.data ?? e?.message ?? e);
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
    const { data } = await apiClient.post('/prs/last-workout-sets', { userId, exercises: exerciseNames });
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
    return { recordsByExercise };
  } catch {
    return { recordsByExercise: {} };
  }
}

/** Merge today's pending local queue records over a session (keeps unsynced progress). */
async function applyPendingQueue(session, userId) {
  if (!session?.sets?.length || !userId) return session;
  const q = await loadQueue();
  const today = todayISO();
  const byName = {};
  q.filter(i => i.userId === userId && i.date === today && Array.isArray(i.records)).forEach(i => {
    byName[String(i.exerciseName || '').toLowerCase()] = i.records;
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
  return <Reanimated.View style={[{ backgroundColor: '#e2e8f0', borderRadius: RADIUS.lg }, style, useAnimatedStyle(() => ({ opacity: opacity.value }))]} />;
}

function LoadingSkeleton({ isRTL = true }) {
  const { primary, gradient } = useBrandScales();
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const titleAlign = isRTL ? 'flex-end' : 'flex-start';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <View style={S.headerShell}>
        <LinearGradient colors={[gradient.from, primary[700], gradient.via || primary[700]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.headerInner}>
          <View style={{ flexDirection: rowDir, alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
            <SkeletonBox style={{ width: 44, height: 44, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.25)' }} />
            <View style={{ flex: 1, alignItems: titleAlign, gap: 6 }}>
              <SkeletonBox style={{ height: 18, width: 140, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.28)' }} />
              <SkeletonBox style={{ height: 10, width: 90, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)' }} />
            </View>
            <View style={{ flexDirection: rowDir, gap: 8, flexShrink: 0 }}>
              <SkeletonBox style={{ width: 44, height: 44, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.22)' }} />
              <SkeletonBox style={{ width: 44, height: 44, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.22)' }} />
            </View>
          </View>

          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: 'rgba(255,255,255,0.18)' }} />

          <View style={{ flexDirection: rowDir, gap: 8, paddingHorizontal: SPACING[4], paddingBottom: SPACING[2] }}>
            {[56, 56, 56, 56, 56].map((w, i) => (
              <SkeletonBox
                key={i}
                style={{
                  height: 58,
                  width: w,
                  borderRadius: RADIUS.lg,
                  backgroundColor: i === 2 ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.18)',
                }}
              />
            ))}
          </View>
        </LinearGradient>
      </View>

      <View style={{ padding: SPACING[4], gap: SPACING[3] }}>
        <View style={{ borderRadius: RADIUS['2xl'], ...neuRaisedStyle(NEU_BG, 1.2, RADIUS['2xl']) }}>
          <SkeletonBox style={{ height: HERO_H, borderTopLeftRadius: RADIUS['2xl'], borderTopRightRadius: RADIUS['2xl'], borderBottomLeftRadius: 0, borderBottomRightRadius: 0, backgroundColor: COLORS.primary[100] }} />
          <View style={{ flexDirection: rowDir, gap: 8, paddingHorizontal: SPACING[3], paddingVertical: SPACING[3] }}>
            {[1, 2, 3, 4, 5].map(i => (
              <SkeletonBox key={i} style={{ width: 58, height: 58, borderRadius: RADIUS.lg, flexShrink: 0, backgroundColor: i === 1 ? COLORS.primary[200] : COLORS.primary[100] }} />
            ))}
          </View>
        </View>

        <View style={{ height: 64, borderRadius: RADIUS.full, padding: 6, alignItems: 'center', flexDirection: rowDir, gap: 6, ...neuRaisedStyle(NEU_BG, 1.1, RADIUS.full) }}>
          <SkeletonBox style={{ width: 48, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
          <SkeletonBox style={{ flex: 1, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
          <SkeletonBox style={{ width: 48, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
          <SkeletonBox style={{ width: 88, height: 48, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[200] }} />
        </View>

        <View style={{ borderRadius: RADIUS['2xl'] + 2, padding: SPACING[5], ...neuRaisedStyle(NEU_BG, 1.2, RADIUS['2xl'] + 2) }}>
          <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingBottom: SPACING[3] }}>
            <SkeletonBox style={{ width: 28, height: 10, borderRadius: 3, backgroundColor: COLORS.primary[100] }} />
            <SkeletonBox style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor: COLORS.primary[100] }} />
            <SkeletonBox style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor: COLORS.primary[100] }} />
            <SkeletonBox style={{ width: 28, height: 10, borderRadius: 3, backgroundColor: COLORS.primary[100] }} />
          </View>
          {[0, 1, 2].map(i => (
            <View key={i} style={{ flexDirection: rowDir, alignItems: 'center', gap: 10, marginBottom: 14, padding: 10, ...neuInsetStyle(NEU_BG, RADIUS.lg) }}>
              <SkeletonBox style={{ width: 26, height: 26, borderRadius: RADIUS.full, flexShrink: 0, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ flex: 1, height: 38, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ flex: 1, height: 38, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ width: 26, height: 26, borderRadius: 9, flexShrink: 0, backgroundColor: COLORS.primary[100] }} />
            </View>
          ))}
          <View style={{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING[2] }}>
            <SkeletonBox style={{ width: 120, height: 34, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
            <View style={{ flexDirection: rowDir, gap: 8 }}>
              <SkeletonBox style={{ width: 34, height: 34, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[100] }} />
              <SkeletonBox style={{ width: 34, height: 34, borderRadius: RADIUS.full, backgroundColor: COLORS.primary[200] }} />
            </View>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ─── Bottom sheet ─────────────────────────────────────────────────────────────
function BottomSheet({ visible, onClose, children, title, maxH }) {
  const { isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const ty = useSharedValue(SH);
  const ov = useSharedValue(0);
  useHideFloatingBar(visible);
  useEffect(() => {
    if (visible) {
      ov.value = withTiming(1, { duration: 250 });
      ty.value = withSpring(0, { damping: 30, stiffness: 300, mass: 0.85 });
    } else {
      ov.value = withTiming(0, { duration: 200 });
      ty.value = withTiming(SH, { duration: 240, easing: Easing.in(Easing.cubic) });
    }
  }, [visible]);


  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const ovStyle = useAnimatedStyle(() => ({ opacity: ov.value }));
  if (!visible) return null;
  return (
    <Modal transparent visible animationType='none' onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1 }}>
        <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15,23,42,0.52)' }, ovStyle]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Reanimated.View>
        <Reanimated.View style={[S.sheet, sheetStyle, { paddingBottom: insets.bottom, height: maxH || SH * 0.88, maxHeight: maxH || SH * 0.88, overflow: 'hidden' }]}>
          <View style={S.sheetHandle} />
          {title && (
            <View style={[S.sheetHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <Text style={{ fontSize: 17, fontFamily: getFont('bold', isRTL), color: '#0f172a' }}>{title}</Text>
              <TouchableOpacity onPress={onClose} style={S.sheetCloseBtn}>
                <X size={15} color='#64748b' strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
          )}
          <View style={{ flex: 1 }}>{children}</View>
        </Reanimated.View>
      </View>
    </Modal>
  );
}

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
      <View style={[style, { backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center' }]}>
        <VideoIcon size={36} color='rgba(255,255,255,0.18)' />
        <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: 12, marginTop: 8 }}>Failed to load video: {errorMessage || 'Unknown error'}</Text>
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
            console.error('Video error:', s.error);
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
          <ActivityIndicator size='large' color='rgba(255,255,255,0.7)' />
        </View>
      )}
      {!loading && !error && (
        <TouchableOpacity onPress={togglePlayback} activeOpacity={0.85} style={S.videoOverlay}>
          {!isPlaying && (
            <View style={S.videoPlayBtn}>
              <Play size={22} color='#fff' fill='#fff' />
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
  const HERO_H = 210;

  return (
    <View style={{ height: HERO_H, overflow: 'hidden', backgroundColor: palette?.background || COLORS.lightBg, borderTopLeftRadius: RADIUS['2xl'], borderTopRightRadius: RADIUS['2xl'] }}>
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
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Dumbbell size={52} color='rgba(255,255,255,0.12)' />
              </View>
            )}
          </>
        )}
      </Reanimated.View>

      <View style={{ flex: 1, justifyContent: 'space-between', padding: SPACING[3] + 2, zIndex: 2 }} pointerEvents='box-none'>
        <View style={{ flexDirection: rowDir, justifyContent: 'space-between', alignItems: 'flex-start' }} pointerEvents='box-none'>
          <View style={{ flexDirection: rowDir, gap: 7, flexWrap: 'wrap', flex: 1, paddingEnd: 8 }}>
            {exReps ? (
              <View style={S.metaChip}>
                <View style={{ direction: 'ltr' }}>
                  <Repeat size={11} color={COLORS.foreground} strokeWidth={2.5} />
                </View>
                <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: COLORS.foreground }}>{exReps}</Text>
              </View>
            ) : null}
            {exTempo ? (
              <View style={[S.metaChip, S.metaChipSecondary]}>
                <View style={{ direction: 'ltr' }}>
                  <Timer size={11} color={COLORS.foreground} strokeWidth={2.5} />
                </View>
                <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: COLORS.foreground }}>{exTempo}</Text>
              </View>
            ) : null}
            {isCardio && durationSec > 0 ? (
              <View style={[S.metaChip, S.metaChipSuccess]}>
                <View style={{ direction: 'ltr' }}>
                  <Clock size={11} color={COLORS.foreground} strokeWidth={2.5} />
                </View>
                <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: COLORS.foreground }}>
                  {durationSec >= 60 ? Math.round(durationSec / 60) + 'm' : Math.round(durationSec) + 's'}
                </Text>
              </View>
            ) : null}
          </View>

          {hasMultiple && (
            <View style={{ flexDirection: rowDir, gap: 7, flexShrink: 0 }}>
              {mediaOptions.map(m => {
                const isActive = activeMedia === m.key;
                return (
                  <TouchableOpacity
                    key={m.key}
                    onPress={() => m.available && handleChange(m.key)}
                    disabled={!m.available}
                    style={[S.heroIconBtn, !isActive && S.heroIconBtnGhost, { opacity: m.available ? 1 : 0.35 }]}>
                    <View style={S.heroIconSlot} pointerEvents='none'>
                      <m.icon size={14} color={COLORS.foreground} strokeWidth={2} />
                    </View>
                  </TouchableOpacity>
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
              color: COLORS.foreground,
              letterSpacing: -0.2,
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
    </View>
  );
}

const ExerciseItem = memo(function ExerciseItem({ exercise, isActive, isCompleted, done, total, onPick, isRTL }) {
  const scale = useSharedValue(1);
  const scaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const [imgError, setImgError] = useState(false);

  const imageUrl = getMediaUrl(exercise?.img);
  const videoUrl = getMediaUrl(exercise?.video);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  const handlePress = () => {
    scale.value = withSequence(withTiming(0.88, { duration: 60 }), withSpring(1, { damping: 13, stiffness: 350 }));

    onPick({
      ...exercise,
      img: imageUrl,
      video: videoUrl,
      video2: getMediaUrl(exercise?.video2),
    });
  };

  const badgeBg = isCompleted ? COLORS.success : isActive ? COLORS.primary[500] : COLORS.primary[400];
  const mediaTint = isActive ? 'rgba(15,48,120,0.08)' : isCompleted ? 'rgba(5,150,105,0.12)' : 'rgba(100,116,139,0.1)';

  return (
    <Reanimated.View style={[{ paddingTop: 8, paddingBottom: 4 }, scaleStyle]}>
      <TouchableOpacity onPress={handlePress} activeOpacity={1} style={{ width: 58 }}>
        <View
          style={[
            S.exThumb,
            isActive && S.exThumbActive,
            isCompleted && !isActive && S.exThumbDone,
            { opacity: isActive || isCompleted ? 1 : 0.92 },
          ]}>
          <View style={S.exThumbMedia}>
            {imageUrl && !imgError && (
              <Image
                source={{ uri: imageUrl, headers: { 'Cache-Control': 'max-age=86400', Accept: 'image/*' } }}
                style={{ position: 'absolute', top: -4, left: -4, width: 66, height: 66, opacity: isActive ? 0.9 : 0.45 }}
                resizeMode='cover'
                blurRadius={Platform.OS === 'ios' ? 5 : 2}
                onError={() => setImgError(true)}
              />
            )}
            <View style={{ ...StyleSheet.absoluteFillObject, backgroundColor: imageUrl && !imgError ? mediaTint : COLORS.primary[50] }} />
            {imageUrl && !imgError ? (
              <Image
                source={{ uri: imageUrl, headers: { 'Cache-Control': 'max-age=86400', Accept: 'image/*' } }}
                style={{ ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: isActive ? 1 : 0.82 }}
                resizeMode='contain'
                onError={() => setImgError(true)}
              />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Dumbbell size={22} color={isActive ? COLORS.primary[500] : COLORS.primary[300]} strokeWidth={2} />
              </View>
            )}
            {isCompleted && (
              <Reanimated.View entering={ZoomIn.duration(180)} style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(16,185,129,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: RADIUS.full,
                    backgroundColor: COLORS.success,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1.3,
                    borderTopColor: 'rgba(255,255,255,0.55)',
                    borderStartColor: 'rgba(255,255,255,0.4)',
                    borderBottomColor: 'rgba(6,78,59,0.4)',
                    borderEndColor: 'rgba(6,78,59,0.28)',
                    shadowColor: '#065f46',
                    shadowOpacity: 0.35,
                    shadowRadius: 4,
                    shadowOffset: { width: 1, height: 2 },
                    elevation: 4,
                  }}>
                  <Check size={11} color='#fff' strokeWidth={3} />
                </View>
              </Reanimated.View>
            )}
          </View>

          {total > 0 && (
            <View
              pointerEvents='none'
              style={[
                S.thumbCount,
                {
                  [isRTL ? 'left' : 'right']: -6,
                  backgroundColor: badgeBg,
                },
              ]}>
              <Text
                style={{
                  fontSize: 9,
                  lineHeight: 11,
                  fontFamily: getFont('bold', isRTL),
                  color: '#fff',
                  textAlign: 'center',
                  includeFontPadding: false,
                }}>
                {isCompleted ? total : done > 0 ? `${done}/${total}` : total}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    </Reanimated.View>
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
          <View style={{ width: 24, height: 24, borderRadius: RADIUS.lg, backgroundColor: '#fef3c7', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
            <Info size={12} color='#d97706' strokeWidth={2} />
          </View>
          <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL), color: '#92400e', flex: 1, lineHeight: 18, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={expanded ? undefined : 2}>
            {text}
          </Text>
          {isLong && <ChevronDown size={14} color='#d97706' style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }], marginTop: 3 }} />}
        </View>
      </TouchableOpacity>
    </Reanimated.View>
  );
}

// ─── Number input ─────────────────────────────────────────────────────────────
function resolveUnitLabel(rawValue, singular, plural) {
  const n = Number(rawValue);
  if (!Number.isFinite(n) || n === 1) return singular || plural;
  return plural || singular;
}

function NumberInput({ value, onChange, onBump, isRTL, onBlur, placeholder = '0', keyboardType = 'decimal-pad', unit, unitPlural }) {
  const scL = useSharedValue(1);
  const scR = useSharedValue(1);
  const lStyle = useAnimatedStyle(() => ({ transform: [{ scale: scL.value }] }));
  const rStyle = useAnimatedStyle(() => ({ transform: [{ scale: scR.value }] }));
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const displayUnit = unitPlural ? resolveUnitLabel(value, unit, unitPlural) : unit;
  const bump = dir => {
    const sv = dir < 0 ? scL : scR;
    sv.value = withSequence(withTiming(0.78, { duration: 55 }), withSpring(1, { damping: 12, stiffness: 400 }));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onBump(dir);
  };
  return (
    <View style={[S.stepperPill, { flexDirection: rowDir }]}>
      <Reanimated.View style={[S.stepBtnWrap, lStyle]}>
        <TouchableOpacity onPress={() => bump(-1)} activeOpacity={0.85} style={S.stepBtn}>
          <View style={S.stepBtnIconSlot} pointerEvents='none'>
            <Minus size={13} color={COLORS.lightMuted} strokeWidth={2.6} />
          </View>
        </TouchableOpacity>
      </Reanimated.View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 28, paddingHorizontal: 2 }}>
        <TextInput
          onBlur={onBlur}
          style={{
            width: '100%',
            padding: 0,
            margin: 0,
            fontSize: 14.5,
            lineHeight: 18,
            textAlign: 'center',
            textAlignVertical: 'center',
            fontFamily: getFont('extraBold', isRTL),
            color: COLORS.lightText,
            includeFontPadding: false,
            fontVariant: ['tabular-nums'],
          }}
          value={value}
          onChangeText={onChange}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor={COLORS.lightMuted}
          returnKeyType='done'
          selectTextOnFocus
        />
        {!!displayUnit && (
          <Text style={{ fontSize: 9, fontFamily: getFont('bold', isRTL), color: COLORS.lightMuted, marginTop: -1, textAlign: 'center' }}>{displayUnit}</Text>
        )}
      </View>

      <Reanimated.View style={[S.stepBtnWrap, rStyle]}>
        <TouchableOpacity onPress={() => bump(1)} activeOpacity={0.85} style={[S.stepBtn, S.stepBtnPlus]}>
          <View style={S.stepBtnIconSlot} pointerEvents='none'>
            <Plus size={13} color={COLORS.foreground} strokeWidth={2.6} />
          </View>
        </TouchableOpacity>
      </Reanimated.View>
    </View>
  );
}

// ─── Set row ──────────────────────────────────────────────────────────────────
const SetRow = memo(function SetRow({ s, i, inputBuffer, onChangeBuffer, onBlurBuffer, onBump, onToggleDone, isRTL, weightUnit, repUnit, repUnitPlural }) {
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
  return (
    <View
      style={[
        S.setRow,
        { flexDirection: rowDir },
        s.done && {
          backgroundColor: COLORS.primary[100],
          borderTopColor: 'rgba(100,116,139,0.25)',
          borderStartColor: 'rgba(100,116,139,0.2)',
          borderBottomColor: 'rgba(255,255,255,0.9)',
          borderEndColor: 'rgba(255,255,255,0.85)',
        },
      ]}>
      <View style={{ width: 28, alignItems: 'center', flexShrink: 0 }}>
        <View style={[S.setNumBadge, s.done && { backgroundColor: COLORS.primary[500], shadowColor: COLORS.primary[600] }]}>
          <Text style={{ fontSize: 11.5, fontFamily: getFont('extraBold', isRTL), color: s.done ? COLORS.foreground : COLORS.lightMuted, fontVariant: ['tabular-nums'], includeFontPadding: false }}>
            {s.set}
          </Text>
        </View>
      </View>

      <NumberInput
        onBlur={() => onBlurBuffer(s.id, 'weight')}
        value={getVal('weight', s.weight)}
        onChange={v => onChangeBuffer(s.id, 'weight', v)}
        onBump={d => onBump(s.id, 'weight', d)}
        isRTL={isRTL}
        placeholder='0'
        keyboardType='decimal-pad'
        unit={weightUnit}
      />
      <NumberInput
        onBlur={() => onBlurBuffer(s.id, 'reps')}
        value={getVal('reps', s.reps)}
        onChange={v => onChangeBuffer(s.id, 'reps', v)}
        onBump={d => onBump(s.id, 'reps', d)}
        isRTL={isRTL}
        placeholder='0'
        keyboardType='number-pad'
        unit={repUnit}
        unitPlural={repUnitPlural}
      />

      <View style={{ width: 28, alignItems: 'center', flexShrink: 0 }}>
        <Reanimated.View style={doneStyle}>
          <TouchableOpacity
            onPress={handleDone}
            activeOpacity={0.85}
            style={[
              S.doneBtn,
              s.done && {
                backgroundColor: COLORS.primary[500],
                shadowColor: COLORS.primary[700],
                shadowOpacity: 0.5,
                borderWidth: 0,
              },
            ]}>
            {s.done ? (
              <Reanimated.View entering={ZoomIn.duration(120)}>
                <Check size={13} color={COLORS.foreground} strokeWidth={3} />
              </Reanimated.View>
            ) : null}
          </TouchableOpacity>
        </Reanimated.View>
      </View>
    </View>
  );
});

// ─── Sets table ───────────────────────────────────────────────────────────────
function SetsTable({ currentSets, t, isRTL, inputBuffer, onChangeBuffer, onBlurBuffer, bump, toggleDone, addSet, removeSet, trySyncQueue, syncing, unsaved, lastSyncStatus }) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const weightUnit = t('table.kg', isRTL ? 'كجم' : 'kg');
  const repUnit = t('table.repUnit', isRTL ? 'عدة' : 'rep');
  const repUnitPlural = t('table.repUnitPlural', isRTL ? 'عدات' : 'reps');

  return (
    <Reanimated.View entering={FadeInDown.duration(260)} style={S.setsCard}>
      <View style={[{ flexDirection: rowDir, alignItems: 'center', paddingHorizontal: 4, paddingBottom: SPACING[3], gap: 10 }]}>
        <Text style={{ width: 28, textAlign: 'center', fontSize: 11.5, fontFamily: getFont('bold', isRTL), color: COLORS.lightMuted }}>{t('table.set')}</Text>
        <Text style={{ flex: 1, textAlign: 'center', fontSize: 11.5, fontFamily: getFont('bold', isRTL), color: COLORS.lightMuted }}>{t('table.weight')}</Text>
        <Text style={{ flex: 1, textAlign: 'center', fontSize: 11.5, fontFamily: getFont('bold', isRTL), color: COLORS.lightMuted }}>{t('table.reps')}</Text>
        <Text style={{ width: 28, textAlign: 'center', fontSize: 11.5, fontFamily: getFont('bold', isRTL), color: COLORS.lightMuted }}>{t('table.done')}</Text>
      </View>

      <View style={{ gap: 14 }}>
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
            weightUnit={weightUnit}
            repUnit={repUnit}
            repUnitPlural={repUnitPlural}
          />
        ))}
      </View>

      <View style={[{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between', paddingTop: SPACING[4] + 2, marginTop: SPACING[4] }]}>
        <TouchableOpacity
          onPress={() => {
            addSet();
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          }}
          activeOpacity={0.85}
          style={{ flexDirection: rowDir, alignItems: 'center', gap: 10, padding: 4 }}>
          <View style={[S.tableActionBtn, { backgroundColor: COLORS.primary[500], shadowColor: COLORS.primary[600], shadowOpacity: 0.45 }]}>
            <Plus size={16} color={COLORS.foreground} strokeWidth={2.6} />
          </View>
          <Text style={{ fontSize: 12.5, fontFamily: getFont('bold', isRTL), color: COLORS.primary[500] }}>{t('table.addSet', isRTL ? 'إضافة مجموعة' : 'Add set')}</Text>
        </TouchableOpacity>

        <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 8 }}>
          {lastSyncStatus === 'ok' && (
            <Reanimated.View entering={ZoomIn.duration(200)} style={{ flexDirection: rowDir, alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: COLORS.lightSuccessBg, borderWidth: 1, borderColor: COLORS.lightSuccessBrd }}>
              <Cloud size={11} color={COLORS.lightSuccess} />
              <Text style={{ fontSize: 9, fontFamily: getFont('semiBold', isRTL), color: COLORS.lightSuccess }}>{t('sync.synced')}</Text>
            </Reanimated.View>
          )}
          {lastSyncStatus === 'error' && (
            <Reanimated.View entering={ZoomIn.duration(200)} style={{ flexDirection: rowDir, alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: COLORS.lightDangerBg, borderWidth: 1, borderColor: COLORS.lightDangerBrd }}>
              <CloudOff size={11} color={COLORS.lightDanger} />
              <Text style={{ fontSize: 9, fontFamily: getFont('semiBold', isRTL), color: COLORS.lightDanger }}>{t('sync.someFailed')}</Text>
            </Reanimated.View>
          )}
          <TouchableOpacity
            onPress={() => {
              removeSet();
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            disabled={currentSets.length <= 1}
            style={[S.tableActionBtn, { opacity: currentSets.length <= 1 ? 0.35 : 1 }]}>
            <Minus size={14} color={COLORS.lightMuted} strokeWidth={2.4} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => trySyncQueue(true)} disabled={syncing} style={S.tableActionBtn}>
            {syncing ? <ActivityIndicator size='small' color={COLORS.primary[500]} /> : unsaved ? <CloudOff size={15} color={COLORS.lightWarning} /> : <Cloud size={15} color={COLORS.lightMuted} />}
          </TouchableOpacity>
        </View>
      </View>
    </Reanimated.View>
  );
}

// ─── Notes sheet ──────────────────────────────────────────────────────────────
function NotesSheet({ visible, onClose, title, notes, t, isRTL }) {

	
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title || t('notes.modalTitle')} maxH={SH * 0.75}>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[5], paddingBottom: SPACING[6], gap: SPACING[2] }}>
        {Array.isArray(notes) && notes.length ? (
          notes.map((n, idx) => (
            <View key={idx} style={{ flexDirection: 'row', gap: SPACING[3], borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.primary[100], backgroundColor: COLORS.primary[50], padding: SPACING[3] }}>
              <View style={{ width: 20, height: 20, borderRadius: RADIUS.lg, backgroundColor: COLORS.primary[600], alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
                <Text style={{ fontSize: 9, fontFamily: getFont('black', isRTL), color: '#fff' }}>{idx + 1}</Text>
              </View>
              <Text style={{ fontSize: 13, fontFamily: getFont('regular', isRTL), color: '#475569', flex: 1, lineHeight: 20 }}>{String(n)}</Text>
            </View>
          ))
        ) : (
          <View style={{ paddingVertical: SPACING[10], alignItems: 'center' }}>
            <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: '#94a3b8' }}>{t('notes.empty')}</Text>
          </View>
        )}
      </ScrollView>
    </BottomSheet>
  );
}



function StaticHeader({ fiveDayTabs, selectedDay, changeDay, isRTL, t, fontBlack, setAudioOpen, setNotesOpen, sectionTabs, activeSection, setActiveSection, workout, currentExId, setCurrentExId, setActiveMedia }) {
  const { primary, gradient } = useBrandScales();

  return (
    <View style={S.headerShell}>
      <LinearGradient colors={[gradient.from, primary[700], gradient.via || primary[700]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.headerInner}>
        <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -40, start: -80, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -40, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
        <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
          <Reanimated.View entering={ZoomIn.delay(40).duration(320)} style={S.headerIcon}>
            <Dumbbell size={20} color='#fff' strokeWidth={2} />
          </Reanimated.View>

          <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
            <Text style={{ fontFamily: fontBlack, fontSize: 20, color: '#fff', lineHeight: 24, letterSpacing: -0.3, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
              {t('title')}
            </Text>
            <Text style={{ fontFamily: getFont('medium', isRTL), fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>{t('subtitle', '')}</Text>
          </Reanimated.View>

          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, flexShrink: 0 }}>
            <TouchableOpacity
              onPress={() => setAudioOpen(true)}
              style={S.headerBtn}>
              <Headphones size={18} color='#fff' strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setNotesOpen(true)}
              style={S.headerBtn}>
              <StickyNote size={18} color='#fff' strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: 'rgba(255,255,255,0.18)' }} />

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
      </LinearGradient>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function WorkoutScreen() {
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
      setCompletedEx(s);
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
        console.error(e);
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

  const trySyncQueue = useCallback(
    async (showStatus = true) => {
      const qStart = await loadQueue();
      if (!qStart.length) {
        if (showStatus) {
          setLastSyncStatus('ok');
          setTimeout(() => setLastSyncStatus(''), 1500);
        }
        setUnsaved(false);
        return;
      }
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
      setSyncing(false);
      if (showStatus) {
        setLastSyncStatus(anyError ? 'error' : 'ok');
        setTimeout(() => setLastSyncStatus(''), 1500);
      }
      const still = await loadQueue();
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
    if (all.some(e => (e.group || 'workout') === 'warmup')) list.push({ key: 'warmup', label: t('sections.warmup', 'إحماء') });
    if (all.some(e => (e.group || 'workout') === 'workout')) list.push({ key: 'workout', label: t('sections.workout', 'تمرين') });
    if (all.some(e => (e.group || 'workout') === 'cardio')) list.push({ key: 'cardio', label: t('sections.cardio', 'كارديو') });
    return list.length ? list : [{ key: 'workout', label: t('sections.workout', 'تمرين') }];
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

  const planLoadFailed = !plan && (planLoadReason === 'request-failed' || planLoadReason === 'offline');

  if (loading) return <LoadingSkeleton isRTL={isRTL} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      {/* Static gradient header — parallax removed */}
      <StaticHeader fiveDayTabs={fiveDayTabs} selectedDay={selectedDay} changeDay={changeDay} isRTL={isRTL} t={t} fontBlack={fontBlack} setAudioOpen={setAudioOpen} setNotesOpen={setNotesOpen} sectionTabs={sectionTabs} activeSection={activeSection} setActiveSection={setActiveSection} workout={workout} currentExId={currentExId} setCurrentExId={setCurrentExId} setActiveMedia={setActiveMedia} />

      <ScrollView
        contentContainerStyle={{
          paddingBottom: isAudioHubMinimized ? 100 : 48,
          paddingTop: SPACING[1],
        }}
        showsVerticalScrollIndicator={false}
        decelerationRate='normal'
        scrollEventThrottle={16}
        keyboardShouldPersistTaps='handled'
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary[500]} />}>
        {/* <OfflinePill hasDraft={unsaved} /> */}

        <View style={{ padding: SPACING[4], gap: SPACING[3] }}>
          {!workout?.exercises?.length ? (
            <Reanimated.View entering={FadeIn.duration(350)} style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 80 }}>
              <View style={{ width: 68, height: 68, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING[4], ...neuRaisedStyle(NEU_BG, 0.9, RADIUS.lg) }}>
                <Dumbbell size={30} color={COLORS.primary[300]} />
              </View>
              <Text style={{ fontSize: 16, fontFamily: getFont('bold', isRTL), color: COLORS.lightText, marginBottom: 6, textAlign: 'center' }}>
                {planLoadFailed
                  ? t('planLoadFailed', isRTL ? 'تعذّر تحميل خطة التمارين' : 'Could not load your plan')
                  : !plan
                    ? t('noPlan', isRTL ? 'لا توجد خطة نشطة' : 'No active plan')
                    : t('noExercises', 'لا توجد تمارين')}
              </Text>
              <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: COLORS.lightMuted, textAlign: 'center', paddingHorizontal: SPACING[6] }}>
                {planLoadFailed
                  ? t('planLoadFailedHint', isRTL ? 'تعذّر الوصول للخادم. تحقق من الاتصال ثم اسحب للتحديث' : 'Could not reach the server. Check your connection and pull to refresh')
                  : !plan
                    ? t('noPlanHint', isRTL ? 'تأكد من تسجيل الدخول ووجود خطة تمارين نشطة، ثم اسحب للتحديث' : 'Sign in and make sure you have an active plan, then pull to refresh')
                    : t('pickAnotherDay', 'جرّب يوماً آخر')}
              </Text>
              {ENV.IS_DEV && planLoadReason ? (
                <Text style={{ fontSize: 11, fontFamily: getFont('regular', isRTL), color: COLORS.lightMuted, textAlign: 'center', marginTop: SPACING[3] }}>
                  {planLoadReason} · {ENV.API_ROOT}
                </Text>
              ) : null}
            </Reanimated.View>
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
                    paddingHorizontal: SPACING[3],
                    paddingTop: SPACING[3],
                    paddingBottom: SPACING[4],
                    gap: SPACING[2],
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    justifyContent: 'flex-start',
                    alignItems: 'flex-start',
                    flexGrow: 1,
                  }}>
                  {exercisesBySection.map((ex, idx) => {
                    const exId = ex?.id;
                    const exSets = (workout?.sets || []).filter(s => s.exId === exId);
                    const done = exSets.filter(s => s.done).length;
                    const total = exSets.length;
                    return (
                      <ExerciseItem
                        key={exId}
                        exercise={ex}
                        idx={idx}
                        isActive={currentExercise?.id === exId}
                        isCompleted={completedEx.has(exId)}
                        done={done}
                        total={total}
                        onPick={exercise => {
                          setCurrentExId(exercise.id);
                          setActiveMedia('image');
                          setWorkout(w => ensureSetsCount(w, exercise.id, exercise?.targetSets ?? 2, normalizeReps(exercise?.targetReps) || exercise?.targetReps));
                        }}
                        onToggleComplete={toggleExerciseCompletion}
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

      <NotesSheet visible={notesOpen} onClose={() => setNotesOpen(false)} title={plan?.name} notes={plan?.notes || []} t={t} isRTL={isRTL} />
      <AudioHubSheet visible={audioOpen} onClose={() => setAudioOpen(false)} isRTL={isRTL} onMinimizedChange={setIsAudioHubMinimized} />
    </SafeAreaView>
  );
}
