/* 
	nutiriton page 
	check form the alter appear
	check he push from the dashboard 
	
*/

import React, { useState, useRef, useCallback, useEffect, useMemo, createContext, useContext } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
  Animated,
  Platform,
  Dimensions,
  AppState,
  StyleSheet,
  LayoutAnimation,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  FadeIn,
  FadeInDown,
  ZoomIn,
  withSequence,
  interpolate,
  Extrapolate,
  runOnJS,
} from 'react-native-reanimated';
import {
  Flame,
  Target,
  Utensils,
  Pill,
  Clock,
  CheckCircle2,
  Circle,
  X,
  BookOpen,
  History,
  Leaf,
  RefreshCw,
  CalendarDays,
  Star,
  Check,
  CloudOff,
  CloudUpload,
  ChevronDown,
  ChevronUp,
  Salad,
  Zap,
  TrendingUp,
  ListChecks,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

import apiClient from '../../helpers/apiClient';
import CacheManager from '../../helpers/cacheManager';
import Logger from '../../helpers/logger';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import {
  useTenantTheme,
  withAlpha,
  buildNavPalette,
  DEFAULT_BRANDING,
} from '../../context/TenantThemeContext';
import {
  neuRaisedStyle,
  neuInsetStyle,
} from '../../helpers/NeuRaised';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import StatsCard from '../../components/atoms/StatsCard';
import { DayTabs } from '../../components/atoms/DayTabs';

// New Architecture: setLayoutAnimationEnabledExperimental is a no-op — skip it.

const { height: SH, width: SW } = Dimensions.get('window');

const WEEK_ORDER = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const DRAFT_QUEUE_KEY = '@so7bafit_nutrition_draft_queue';
const PROGRESS_KEY = '@so7bafit_nutrition_progress_v1';
const PLAN_CACHE_KEY = 'nutrition_plan';
const LOGS_CACHE_PREFIX = 'nutrition_logs_';

/** Static fallback so StyleSheet can resolve before hooks; live UI uses BrandCtx. */
const FALLBACK_BRAND = buildNavPalette(DEFAULT_BRANDING.branding.colors);

const NutritionBrandCtx = createContext(FALLBACK_BRAND);
function useNBrand() {
  return useContext(NutritionBrandCtx) || FALLBACK_BRAND;
}

const normName = s =>
  String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const kItem = (dk, mi, name) => `${dk}:${mi}:name::${normName(name)}`;

const kSupp = (dk, scope, mealIdx, name) => {
  const base = `${dk}:${scope}:name::${normName(name)}`;
  return scope === 'meal' ? `${base}@${mealIdx}` : base;
};

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function formatTime12(hhmm) {
  if (!hhmm) return '—';
  const [hStr, mStr = '00'] = String(hhmm).split(':');
  let h = Number(hStr);
  const m = Number(mStr);
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
}

function weekdayKey(d) {
  return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d.getDay()];
}

function normalizeWeekOrder(days = []) {
  const safeDays = ensureArray(days);
  const byKey = {};
  for (const d of safeDays) {
    const key = String(d?.day || '').toLowerCase();
    if (key) byKey[key] = d;
  }
  return WEEK_ORDER.map(k => byKey[k]).filter(Boolean);
}

function sumCaloriesDay(meals = []) {
  let total = 0;
  ensureArray(meals).forEach(m => {
    ensureArray(m?.items).forEach(it => {
      total += Number(it?.calories || 0);
    });
  });
  return total;
}

function formatLocalDateYYYYMMDD(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateForDayKey(dayKey, now = new Date()) {
  const idx = WEEK_ORDER.indexOf(String(dayKey || '').toLowerCase());
  if (idx === -1) return formatLocalDateYYYYMMDD(now);
  const jsDay = now.getDay();
  const backToSat = (jsDay + 1) % 7;
  const weekStart = new Date(now);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - backToSat);
  const target = new Date(weekStart);
  target.setDate(weekStart.getDate() + idx);
  return formatLocalDateYYYYMMDD(target);
}

function deriveTakenMaps(plan, history) {
  const mealMap = {};
  const itemMap = {};
  const suppMap = {};

  const sorted = [...ensureArray(history)].sort(
    (a, b) =>
      +new Date(a?.eatenAt || a?.createdAt || 0) -
      +new Date(b?.eatenAt || b?.createdAt || 0),
  );

  for (const log of sorted) {
    const dk = String(log?.day || '').toLowerCase();
    const mi = typeof log?.mealIndex === 'number' ? log.mealIndex : null;

    if (Array.isArray(log?.items) && mi != null) {
      for (const it of log.items) {
        if (!it?.name) continue;
        itemMap[kItem(dk, mi, it.name)] = !!it.taken;
      }
    }

    if (Array.isArray(log?.supplementsTaken) && log.supplementsTaken.length) {
      const scope = mi != null ? 'meal' : 'day';
      log.supplementsTaken.forEach(s => {
        if (!s?.name) return;
        suppMap[kSupp(dk, scope, mi, s.name)] = !!s.taken;
      });
    }
  }

  const planDays = normalizeWeekOrder(plan?.days || []);
  if (planDays.length) {
    planDays.forEach(d => {
      const dk = String(d?.day || '').toLowerCase();
      ensureArray(d?.meals).forEach((meal, mi) => {
        const items = ensureArray(meal?.items);
        if (!items.length) return;
        mealMap[`${dk}:${mi}`] = items.every(it => itemMap[kItem(dk, mi, it?.name)]);
      });
    });
  }

  return { mealMap, itemMap, suppMap };
}

function buildTimeline(meals, daySupps) {
  const toMin = v => {
    if (!v) return 24 * 60 + 1;
    const [h, m = '0'] = String(v).split(':');
    return Number(h) * 60 + Number(m);
  };

  const safeMeals = ensureArray(meals);
  const safeSupps = ensureArray(daySupps);

  return [
    ...safeMeals.map((m, mi) => ({
      type: 'meal',
      time: m?.time || '',
      sortKey: toMin(m?.time),
      key: `meal-${mi}`,
      mi,
      meal: m,
    })),
    ...safeSupps.map((s, si) => ({
      type: 'supp',
      time: s?.time || '',
      sortKey: toMin(s?.time),
      key: `supp-${si}`,
      si,
      supp: s,
    })),
  ].sort((a, b) => a.sortKey - b.sortKey);
}

function formatQtyLabel(it) {
  if (it?.quantity == null || Number.isNaN(Number(it?.quantity))) return null;
  const qty = Number(it.quantity);
  const unit = it?.unit === 'count' ? 'count' : 'g';
  return unit === 'g' ? `${qty}g` : `${qty}`;
}

const NutritionAPI = {
  async getMealPlan() {
    const { data } = await apiClient.get('/nutrition/my/meal-plan');
    return data || null;
  },
  async getMealLogs(date) {
    const { data } = await apiClient.get('/nutrition/my/meal-logs', { params: { date } });
    return Array.isArray(data) ? data : [];
  },
  async postFoodLog(payload) {
    const { data } = await apiClient.post('/nutrition/food-logs', payload);
    return data;
  },
  async saveMealOverride(p) {
    const { data } = await apiClient.post('/nutrition/my/meal-overrides', p);
    return data;
  },
};

let draftQueueWriteChain = Promise.resolve();

function mutateDraftQueue(mutator) {
  const task = draftQueueWriteChain.then(async () => {
    const raw = await AsyncStorage.getItem(DRAFT_QUEUE_KEY);
    let parsed = [];
    try {
      parsed = raw ? JSON.parse(raw) : [];
    } catch {
      parsed = [];
    }
    const current = Array.isArray(parsed) ? parsed : [];
    const next = await mutator(current);
    await AsyncStorage.setItem(DRAFT_QUEUE_KEY, JSON.stringify(next));
    return next;
  });

  draftQueueWriteChain = task.catch(() => {});
  return task;
}

const DraftQueue = {
  async load() {
    try {
      const raw = await AsyncStorage.getItem(DRAFT_QUEUE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  /** Upsert by dedupeKey so offline toggles don't stack duplicate posts. */
  async push(item) {
    await mutateDraftQueue(q => {
      const next = item?.dedupeKey ? q.filter(x => x?.dedupeKey !== item.dedupeKey) : [...q];
      next.push({ ...item, _id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}` });
      return next;
    });
  },
  async removeByDedupeKey(dedupeKey) {
    if (!dedupeKey) return;
    await mutateDraftQueue(q => q.filter(x => x?.dedupeKey !== dedupeKey));
  },
  async flush() {
    const next = await mutateDraftQueue(async q => {
      const failed = [];
      for (const item of q) {
        try {
          if (item?.type === 'foodLog') {
            await NutritionAPI.postFoodLog(item.payload);
          } else if (item?.type === 'override') {
            await NutritionAPI.saveMealOverride(item.payload);
          }
        } catch {
          failed.push(item);
        }
      }
      return failed;
    });
    return next.length;
  },
};

/** Persist checkbox progress locally so offline checks survive restarts. */
const LocalProgress = {
  async load() {
    try {
      const raw = await AsyncStorage.getItem(PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  },
  async saveAll(bundle) {
    try {
      await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(bundle || {}));
    } catch {}
  },
  async saveDay(dayKey, maps) {
    if (!dayKey) return;
    const all = await LocalProgress.load();
    all[dayKey] = {
      takenMap: maps.takenMap || {},
      itemTakenMap: maps.itemTakenMap || {},
      suppTakenMap: maps.suppTakenMap || {},
      updatedAt: Date.now(),
    };
    await LocalProgress.saveAll(all);
  },
  async clearDay(dayKey) {
    if (!dayKey) return;
    const all = await LocalProgress.load();
    delete all[dayKey];
    await LocalProgress.saveAll(all);
  },
};

function SkeletonPulse({ width, height, radius = 12, color }) {
  const b = useNBrand();
  const opacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.85, duration: 850, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 850, useNativeDriver: true }),
      ]),
    ).start();
  }, [opacity]);

  return (
    <Animated.View
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: color || b.primary100,
        opacity,
      }}
    />
  );
}

/** Skeleton mirrors workouts header + meal cards. */
function SkeletonLoader() {
  const b = useNBrand();
  return (
    <View style={{ flex: 1, backgroundColor: '#e8edf5' }}>
      <View style={ss.headerShell}>
        <LinearGradient
          colors={[COLORS.gradient.from, COLORS.primary[700], '#1a3fbf']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={ss.headerInner}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              padding: SPACING[4],
              paddingBottom: SPACING[2],
              gap: SPACING[3],
            }}>
            <SkeletonPulse width={44} height={44} radius={RADIUS.lg} color={withAlpha(b.onPrimary, 0.25)} />
            <View style={{ flex: 1, gap: 6 }}>
              <SkeletonPulse width={140} height={18} radius={6} color={withAlpha(b.onPrimary, 0.28)} />
              <SkeletonPulse width={90} height={10} radius={4} color={withAlpha(b.onPrimary, 0.18)} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <SkeletonPulse width={44} height={44} radius={RADIUS.lg} color={withAlpha(b.onPrimary, 0.22)} />
              <SkeletonPulse width={44} height={44} radius={RADIUS.lg} color={withAlpha(b.onPrimary, 0.22)} />
            </View>
          </View>
          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: 'rgba(255,255,255,0.18)' }} />
          <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: SPACING[4], marginBottom: SPACING[3] }}>
            {[0, 1, 2].map(i => (
              <View
                key={i}
                style={{
                  flex: 1,
                  height: 46,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingHorizontal: 10,
                  borderRadius: RADIUS.xl,
                  backgroundColor: withAlpha(b.onPrimary, 0.14),
                  borderWidth: 1,
                  borderColor: withAlpha(b.onPrimary, 0.22),
                }}>
                <SkeletonPulse width={28} height={28} radius={RADIUS.lg} color={withAlpha(b.onPrimary, 0.2)} />
                <View style={{ flex: 1, gap: 4 }}>
                  <SkeletonPulse width={36} height={12} radius={5} color={withAlpha(b.onPrimary, 0.25)} />
                  <SkeletonPulse width={44} height={8} radius={4} color={withAlpha(b.onPrimary, 0.16)} />
                </View>
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: SPACING[4], paddingBottom: SPACING[2] }}>
            {[0, 1, 2, 3, 4].map(i => (
              <SkeletonPulse key={i} width={56} height={58} radius={RADIUS.lg} color={withAlpha(b.onPrimary, 0.18)} />
            ))}
          </View>
        </LinearGradient>
      </View>

      <View style={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[4], gap: 14 }}>
        {[0, 1, 2].map(card => (
          <View key={card} style={[ss.card, { padding: SPACING[4], gap: 12 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <SkeletonPulse width={44} height={44} radius={13} />
              <View style={{ flex: 1, gap: 6 }}>
                <SkeletonPulse width="55%" height={16} radius={8} />
                <SkeletonPulse width="40%" height={12} radius={6} />
              </View>
              <SkeletonPulse width={72} height={32} radius={16} />
            </View>
            <View style={ss.progressEdge}>
              <SkeletonPulse width="40%" height={5} radius={0} />
            </View>
            {[0, 1, 2].map(row => (
              <View key={row} style={[ss.itemRow, { marginBottom: 0 }]}>
                <SkeletonPulse width={20} height={20} radius={10} />
                <SkeletonPulse width="58%" height={14} radius={7} />
                <View style={{ flex: 1 }} />
                <SkeletonPulse width={44} height={22} radius={11} />
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function PendingBanner({ count, syncing, onSync, isRTL, fontBold, t }) {
  const b = useNBrand();
  if (count <= 0) return null;
  const rowDir = isRTL ? 'row-reverse' : 'row';

  return (
    <Reanimated.View entering={FadeInDown.duration(300)}>
      <TouchableOpacity
        onPress={onSync}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={t('MyNutrition.syncNow')}
        style={[ss.pendingBanner, { flexDirection: rowDir }]}>
        {syncing ? (
          <ActivityIndicator size="small" color={b.warning} />
        ) : (
          <CloudOff size={15} color={b.warning} strokeWidth={2} />
        )}
        <Text
          style={{
            flex: 1,
            fontSize: 12,
            fontFamily: fontBold,
            color: mixToward(b.warning, '#000000', 0.35),
            textAlign: isRTL ? 'right' : 'left',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          }}>
          {syncing
            ? t('MyNutrition.syncingProgress')
            : t('MyNutrition.pendingChangesCount', { count })}
        </Text>
        <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 4 }}>
          <CloudUpload size={13} color={b.primary} strokeWidth={2} />
          <Text style={{ fontSize: 11, fontFamily: fontBold, color: b.primaryDark }}>
            {t('MyNutrition.syncNow')}
          </Text>
        </View>
      </TouchableOpacity>
    </Reanimated.View>
  );
}

function mixToward(hex, target, amount) {
  try {
    const parse = h => {
      const r = String(h || '').replace('#', '');
      const f = r.length === 3 ? r.split('').map(c => c + c).join('') : r;
      const n = parseInt(f, 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    };
    const a = parse(hex);
    const t = parse(target);
    const ch = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${ch(a.r + (t.r - a.r) * amount)}${ch(a.g + (t.g - a.g) * amount)}${ch(a.b + (t.b - a.b) * amount)}`;
  } catch {
    return hex;
  }
}

function BottomSheet({ visible, onClose, children, maxHeightPct = 0.88 }) {
  const translateY = useSharedValue(SH);
  const overlayOp = useSharedValue(0);
  const [mounted, setMounted] = useState(visible);

  useHideFloatingBar(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      overlayOp.value = withTiming(1, { duration: 220 });
      translateY.value = withSpring(0, { damping: 26, stiffness: 260, mass: 0.9 });
    } else if (mounted) {
      overlayOp.value = withTiming(0, { duration: 200 });
      translateY.value = withTiming(SH, { duration: 220 }, finished => {
        if (finished) runOnJS(setMounted)(false);
      });
    }
  }, [visible]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOp.value,
  }));

  if (!mounted) return null;

  return (
    <View style={ss.sheetContainer}>
      <Reanimated.View style={[ss.sheetOverlay, overlayStyle]}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
      </Reanimated.View>

      <Reanimated.View
        style={[
          sheetStyle,
          ss.sheetPanel,
          { height: SH * maxHeightPct, maxHeight: SH * maxHeightPct },
        ]}>
        <View style={ss.sheetAccentBar}>
          <LinearGradient
            colors={[FALLBACK_BRAND.primary, FALLBACK_BRAND.accent, FALLBACK_BRAND.secondary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ flex: 1 }}
          />
        </View>

        <View style={{ alignItems: 'center', paddingTop: 10 }}>
          <View style={ss.sheetHandle} />
        </View>

        <View style={{ flex: 1 }}>{children}</View>
      </Reanimated.View>
    </View>
  );
}

function AnimatedProgressBar({ progress, done }) {
  const width = useSharedValue(0);

  useEffect(() => {
    width.value = withTiming(Math.max(0, Math.min(progress || 0, 1)), { duration: 600 });
  }, [progress]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${width.value * 100}%`,
  }));

  // Sits flush on the TOP EDGE of the card (above the content border), not inset.
  return (
    <View style={ss.progressEdge}>
      <Reanimated.View
        style={[
          ss.progressEdgeFill,
          barStyle,
          done ? { backgroundColor: FALLBACK_BRAND.success } : null,
        ]}
      />
    </View>
  );
}

function MealIconBubble({ done }) {
  const scale = useSharedValue(1);
  const prevDone = useRef(done);

  useEffect(() => {
    if (done !== prevDone.current) {
      scale.value = withSequence(
        withSpring(0.72, { damping: 12 }),
        withSpring(1.14, { damping: 12 }),
        withSpring(1, { damping: 16 }),
      );
      Haptics.notificationAsync(
        done
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      );
    }
    prevDone.current = done;
  }, [done]);

  const wrapStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Reanimated.View
      style={[
        ss.iconBubble,
        done ? { backgroundColor: '#ecfdf5', borderColor: 'rgba(52,211,153,0.35)' } : null,
        wrapStyle,
      ]}>
      {done ? (
        <CheckCircle2 size={22} color={FALLBACK_BRAND.success} strokeWidth={2.2} />
      ) : (
        <Utensils size={19} color={FALLBACK_BRAND.primaryDark} strokeWidth={2} />
      )}
    </Reanimated.View>
  );
}

function FoodItemRow({ it, checked, onToggle, qtyLabel, t, fontFamily, fontBold, isRTL }) {
  const checkScale = useSharedValue(checked ? 1 : 0);
  const rowBg = useSharedValue(checked ? 1 : 0);
  const nameOpacity = useSharedValue(checked ? 0.55 : 1);

  useEffect(() => {
    checkScale.value = withSpring(checked ? 1 : 0, { damping: 14, stiffness: 200 });
    rowBg.value = withTiming(checked ? 1 : 0, { duration: 180 });
    nameOpacity.value = withTiming(checked ? 0.55 : 1, { duration: 200 });
  }, [checked]);

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
    opacity: checkScale.value,
  }));

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onToggle();
  };

  const nameStyle = useAnimatedStyle(() => ({
    opacity: nameOpacity.value,
  }));

  const rowDir = isRTL ? 'row-reverse' : 'row';

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.85}
      style={[
        ss.itemRow,
        { flexDirection: rowDir },
        checked
          ? {
              backgroundColor: '#ecfdf5',
              borderColor: 'rgba(52,211,153,0.35)',
            }
          : null,
      ]}>
      <View style={ss.checkWrap}>
        {checked ? (
          <Reanimated.View style={[ss.checkDot, checkStyle]}>
            <Check size={11} color={FALLBACK_BRAND.onPrimary} strokeWidth={3} />
          </Reanimated.View>
        ) : (
          <View style={ss.uncheckedCircle}>
            <Circle size={14} color={COLORS.lightMuted} strokeWidth={1.5} />
          </View>
        )}
      </View>

      <Reanimated.View style={[{ flex: 1, minWidth: 0 }, nameStyle]}>
        <Text
          style={[
            ss.itemName,
            {
              fontFamily: fontBold,
              textAlign: isRTL ? 'right' : 'left',
              writingDirection: isRTL ? 'rtl' : 'ltr',
            },
            checked ? { color: COLORS.lightMuted, textDecorationLine: 'line-through' } : null,
          ]}
          numberOfLines={1}>
          {it?.name || '—'}
        </Text>
      </Reanimated.View>

      <View style={[ss.itemMetaRow, { flexDirection: rowDir }]}>
        {qtyLabel ? (
          <View style={ss.metaPill}>
            <Text
              style={[
                ss.metaPillText,
                { fontFamily: fontBold },
                checked ? { color: FALLBACK_BRAND.success } : null,
              ]}>
              {qtyLabel}
            </Text>
          </View>
        ) : null}

        {it?.calories != null ? (
          <View style={[ss.calPill, { flexDirection: rowDir }]}>
            <Flame size={9} color="#fff" strokeWidth={2.5} />
            <Text style={[ss.calPillText, { fontFamily }]}>
              {Number(it?.calories || 0)}
            </Text>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

function SuppRow({ s, taken, onToggle, fontFamily, fontBold, t }) {
  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onToggle();
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.85}
      style={[
        ss.suppRow,
        taken
          ? {
              backgroundColor: '#ecfdf5',
              borderColor: 'rgba(52,211,153,0.35)',
            }
          : null,
      ]}>
      <View style={ss.suppIconWrap}>
        <Pill size={14} color={FALLBACK_BRAND.success} strokeWidth={2} />
      </View>

      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[
            ss.suppName,
            { fontFamily: fontBold },
            taken ? { color: FALLBACK_BRAND.success } : null,
          ]}
          numberOfLines={1}>
          {s?.name || '—'}
        </Text>
        {s?.time || s?.timing ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 }}>
            <Clock size={9} color={FALLBACK_BRAND.success} strokeWidth={2} />
            <Text style={[ss.suppTimeTxt, { fontFamily }]}>
              {[s?.time && formatTime12(s.time), s?.timing].filter(Boolean).join(' · ')}
            </Text>
          </View>
        ) : null}
      </View>

      {taken ? (
        <Reanimated.View entering={ZoomIn.duration(160).springify()} style={ss.takenPill}>
          <Check size={9} color={FALLBACK_BRAND.onPrimary} strokeWidth={3} />
          <Text style={[ss.takenTxt, { fontFamily: fontBold }]}>{t('MyNutrition.taken')}</Text>
        </Reanimated.View>
      ) : (
        <View style={ss.markTakenBtn}>
          <Circle size={10} color={COLORS.lightMuted} strokeWidth={1.5} />
        </View>
      )}
    </TouchableOpacity>
  );
}

function MarkAllButton({ onPress, allDone, fontBold, t }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[ss.markAllBtn, allDone ? ss.markAllBtnDone : null]}>
      {allDone ? (
        <CheckCircle2 size={13} color="#fff" strokeWidth={2.5} />
      ) : (
        <ListChecks size={13} color="#fff" strokeWidth={2} />
      )}
      <Text style={[ss.markAllTxt, { fontFamily: fontBold }]}>
        {allDone ? t('MyNutrition.allMarked') : t('MyNutrition.markAll')}
      </Text>
    </TouchableOpacity>
  );
}

function MealCard({
  meal,
  mi,
  dayKey,
  takenMap,
  itemTakenMap,
  suppTakenMap,
  setMealTaken,
  setItemTaken,
  setSupplementTaken,
  time12,
  t,
  fontFamily,
  fontBold,
  fontBlack,
  isRTL,
  index,
  kItem: kItemFn,
  kSupp: kSuppFn,
  formatQtyLabel: fmtQty,
}) {
  const safeMeal = meal || {};
  const safeItems = ensureArray(safeMeal.items);
  const safeSupps = ensureArray(safeMeal.supplements);

  const mealKey = `${dayKey}:${mi}`;
  const allDone =
    safeItems.length > 0 && safeItems.every(it => !!itemTakenMap?.[kItemFn(dayKey, mi, it?.name)]);

  const mealCals = safeItems.reduce((a, it) => a + Number(it?.calories || 0), 0);
  const [suppExpanded, setSuppExpanded] = useState(true);
  const hasSupps = safeSupps.length > 0;

  const takenItems = safeItems.filter(it => !!itemTakenMap?.[kItemFn(dayKey, mi, it?.name)]).length;
  const totalItems = safeItems.length;
  const progress = totalItems > 0 ? takenItems / totalItems : 0;

  const cardScale = useSharedValue(1);
  const cardStyle = useAnimatedStyle(() => ({ transform: [{ scale: cardScale.value }] }));

  const handleMarkAll = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    cardScale.value = withSequence(
      withSpring(0.985, { damping: 18 }),
      withSpring(1, { damping: 14 }),
    );
    setMealTaken(dayKey, mi, safeMeal, !allDone);
  };

  return (
    <Reanimated.View
      entering={FadeInDown.delay(index * 55).duration(320).springify()}
      style={{ marginHorizontal: SPACING[4] }}>
      <Reanimated.View style={[ss.card, allDone ? ss.cardDone : null, cardStyle]}>
        {progress > 0 ? <AnimatedProgressBar progress={progress} done={allDone} /> : null}

        <View
          style={{
            paddingHorizontal: SPACING[4],
            paddingTop: progress > 0 ? SPACING[3] : SPACING[4],
            paddingBottom: SPACING[3],
          }}>
          <View
            style={[
              ss.cardHeader,
              { flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}>
            <View
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: SPACING[2],
                flex: 1,
              }}>
              <MealIconBubble done={allDone} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={[
                    ss.mealTitle,
                    {
                      fontFamily: fontBlack,
                      textAlign: isRTL ? 'right' : 'left',
                      writingDirection: isRTL ? 'rtl' : 'ltr',
                    },
                  ]}
                  numberOfLines={1}>
                  {safeMeal?.title || `${t('MyNutrition.meal')} ${mi + 1}`}
                </Text>
                <View
                  style={{
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    justifyContent: isRTL ? 'flex-end' : 'flex-start',
                    gap: 8,
                    marginTop: 3,
                    alignSelf: isRTL ? 'flex-end' : 'flex-start',
                    flexWrap: 'wrap',
                  }}>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
                    <Clock size={11} color={COLORS.lightMuted} strokeWidth={2} />
                    <Text style={[ss.metaPlainText, { fontFamily: fontBold, color: COLORS.lightMuted }]}>
                      {time12}
                    </Text>
                  </View>
                  <Text style={[ss.metaDot, { fontFamily: fontBold }]}>·</Text>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
                    <Flame size={11} color={COLORS.primary[600]} strokeWidth={2.5} />
                    <Text style={[ss.metaPlainText, { fontFamily: fontBold, color: COLORS.primary[700] }]}>
                      {mealCals} {t('MyNutrition.kcal')}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            <MarkAllButton
              onPress={handleMarkAll}
              allDone={allDone}
              fontBold={fontBold}
              t={t}
            />
          </View>
 

          {totalItems > 0 ? (
            <View style={{ gap: 4, marginBottom: SPACING[2] }}>
              {safeItems.map((it, i) => (
                <FoodItemRow
                  key={it?.id || `${it?.name || 'item'}-${i}`}
                  it={it}
                  checked={!!itemTakenMap?.[kItemFn(dayKey, mi, it?.name)]}
                  onToggle={() =>
                    setItemTaken(dayKey, mi, it, !itemTakenMap?.[kItemFn(dayKey, mi, it?.name)])
                  }
                  qtyLabel={fmtQty(it)}
                  t={t}
                  fontFamily={fontFamily}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
              ))}
            </View>
          ) : null}

          {hasSupps ? (
            <View style={ss.suppSection}>
              <TouchableOpacity
                style={ss.suppHeader}
                onPress={() => setSuppExpanded(p => !p)}
                activeOpacity={0.8}>
                <View
                  style={{
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    gap: SPACING[2],
                  }}>
                  <Pill size={12} color={FALLBACK_BRAND.success} strokeWidth={2} />
                  <Text style={[ss.suppTitle, { fontFamily: fontBold }]}>
                    {t('MyNutrition.supplements')} · {safeSupps.length}
                  </Text>
                </View>
                {suppExpanded ? (
                  <ChevronUp size={12} color={FALLBACK_BRAND.muted} strokeWidth={2} />
                ) : (
                  <ChevronDown size={12} color={FALLBACK_BRAND.muted} strokeWidth={2} />
                )}
              </TouchableOpacity>

              {suppExpanded ? (
                <Reanimated.View entering={FadeInDown.duration(160)}>
                  {safeSupps.map((s, si) => {
                    const key = kSuppFn(dayKey, 'meal', mi, s?.name);
                    const taken = !!suppTakenMap?.[key];
                    return (
                      <SuppRow
                        key={s?.id || `${si}-${s?.name || 'supp'}`}
                        s={s}
                        taken={taken}
                        onToggle={() =>
                          setSupplementTaken(dayKey, 'meal', `${mi}-${s?.id || si}`, s, !taken, mi)
                        }
                        fontFamily={fontFamily}
                        fontBold={fontBold}
                        t={t}
                      />
                    );
                  })}
                </Reanimated.View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Reanimated.View>
    </Reanimated.View>
  );
}

function DaySuppCard({ supp, taken, onToggle, time12, t, fontFamily, fontBold, index }) {
  return (
    <Reanimated.View
      entering={FadeInDown.delay(index * 55).duration(300).springify()}
      style={{ marginHorizontal: SPACING[4] }}>
      <View
        style={[
          ss.card,
          taken ? ss.cardDone : null,
        ]}>
        <View style={{ padding: SPACING[4] }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING[3], flex: 1 }}>
            <View style={ss.suppIconLg}>
              <Pill size={18} color={FALLBACK_BRAND.success} strokeWidth={2} />
            </View>

            <View style={{ flex: 1 }}>
              <Text
                style={{ fontSize: 14, fontFamily: fontBold, color: COLORS.lightText }}
                numberOfLines={1}>
                {supp?.name || '—'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                <Clock size={10} color={FALLBACK_BRAND.success} strokeWidth={2} />
                <Text style={{ fontSize: 10, fontFamily, color: FALLBACK_BRAND.success }}>
                  {time12}
                  {supp?.timing ? ` · ${supp.timing}` : ''}
                </Text>
              </View>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onToggle();
            }}
            activeOpacity={0.8}
            style={[ss.daySuppBtn, !taken ? ss.daySuppBtnIdle : null]}>
            {taken ? (
              <Check size={13} color={FALLBACK_BRAND.onPrimary} strokeWidth={3} />
            ) : (
              <Circle size={13} color={FALLBACK_BRAND.success} strokeWidth={2} />
            )}
            <Text
              style={[
                ss.daySuppBtnTxt,
                { fontFamily: fontBold },
                taken ? { color: FALLBACK_BRAND.onPrimary } : { color: FALLBACK_BRAND.success },
              ]}>
              {taken ? t('MyNutrition.taken') : t('MyNutrition.markTaken')}
            </Text>
          </TouchableOpacity>
        </View>
        </View>
      </View>
    </Reanimated.View>
  );
}

function NotFoundPanel({ onRefresh, t, fontFamily, fontBold }) {
  return (
    <Reanimated.View
      entering={FadeIn.duration(400)}
      style={{ alignItems: 'center', paddingVertical: SPACING[12], paddingHorizontal: SPACING[5] }}>
      <View style={ss.emptyIcon}>
        <CalendarDays size={36} color={FALLBACK_BRAND.primaryLight} strokeWidth={1.5} />
      </View>

      <Text
        style={{
          fontSize: 17,
          fontFamily: fontBold,
          color: FALLBACK_BRAND.text,
          marginBottom: SPACING[2],
          textAlign: 'center',
        }}>
        {t('MyNutrition.notFoundTitle')}
      </Text>
      <Text
        style={{
          fontSize: 13,
          fontFamily,
          color: FALLBACK_BRAND.muted,
          textAlign: 'center',
          lineHeight: 20,
          marginBottom: SPACING[5],
        }}>
        {t('MyNutrition.notFoundDesc')}
      </Text>

      <TouchableOpacity
        onPress={onRefresh}
        style={ss.refreshBtn}>
        <RefreshCw size={14} color={FALLBACK_BRAND.onPrimary} strokeWidth={2.5} />
        <Text style={{ fontSize: 13, fontFamily: fontBold, color: FALLBACK_BRAND.onPrimary }}>
          {t('MyNutrition.refresh')}
        </Text>
      </TouchableOpacity>
    </Reanimated.View>
  );
}

function NotesSheet({ visible, notes, onClose, t, fontFamily, fontBold }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeightPct={0.65}>
      <View style={{ padding: SPACING[5] }}>
        <View style={ss.sheetHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING[2] }}>
            <View style={ss.sheetHeaderIcon}>
              <BookOpen size={16} color={FALLBACK_BRAND.primaryDark} strokeWidth={2} />
            </View>
            <Text style={[ss.sheetTitle, { fontFamily: fontBold }]}>
              {t('MyNutrition.notesTitle')}
            </Text>
          </View>

          <TouchableOpacity onPress={onClose} style={ss.closeBtn}>
            <X size={14} color={FALLBACK_BRAND.muted} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        <View style={ss.noteCard}>
          <Text style={{ fontSize: 13, lineHeight: 22, color: FALLBACK_BRAND.text, fontFamily }}>
            {notes || ''}
          </Text>
        </View>
      </View>
    </BottomSheet>
  );
}

function HistorySheet({ visible, history, onClose, t, fontFamily, fontBold }) {
  const rows = useMemo(
    () =>
      [...ensureArray(history)].sort(
        (a, b) =>
          new Date(b?.eatenAt || b?.createdAt || 0) -
          new Date(a?.eatenAt || a?.createdAt || 0),
      ),
    [history],
  );

  const fmtDate = d =>
    new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const fmtTime = d => {
    const dd = new Date(d);
    let h = dd.getHours();
    const m = String(dd.getMinutes()).padStart(2, '0');
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${ap}`;
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} maxHeightPct={0.82}>
      <View style={{ flex: 1, padding: SPACING[5] }}>
        <View style={ss.sheetHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING[2] }}>
            <View style={ss.sheetHeaderIcon}>
              <History size={16} color={FALLBACK_BRAND.primaryDark} strokeWidth={2} />
            </View>
            <Text style={[ss.sheetTitle, { fontFamily: fontBold }]}>
              {t('MyNutrition.historyTitle')}
            </Text>
          </View>

          <TouchableOpacity onPress={onClose} style={ss.closeBtn}>
            <X size={14} color={FALLBACK_BRAND.muted} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        {rows.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: SPACING[8] }}>
            <CalendarDays size={32} color={FALLBACK_BRAND.border} strokeWidth={1.5} />
            <Text style={{ fontSize: 13, fontFamily, color: FALLBACK_BRAND.muted, marginTop: SPACING[2] }}>
              {t('MyNutrition.noHistory')}
            </Text>
          </View>
        ) : (
          <FlatList
            style={{ flex: 1 }}
            data={rows}
            keyExtractor={(item, index) =>
              String(item?.id || item?.eatenAt || item?.createdAt || index)
            }
            showsVerticalScrollIndicator={false}
            ItemSeparatorComponent={() => (
              <View style={{ height: 1, backgroundColor: FALLBACK_BRAND.background }} />
            )}
            renderItem={({ item: log }) => {
              const when = log?.eatenAt || log?.createdAt || new Date().toISOString();
              const items = ensureArray(log?.items);
              const taken = items.filter(i => i?.taken).length;
              const adherence = Math.round(Number(log?.adherence || 0));

              return (
                <View style={ss.historyRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING[3] }}>
                    <View style={ss.historyIcon}>
                      <Utensils size={15} color={FALLBACK_BRAND.primary} strokeWidth={2} />
                    </View>
                    <View>
                      <Text style={{ fontSize: 12, fontFamily: fontBold, color: FALLBACK_BRAND.text }}>
                        {log?.mealTitle ||
                          `${t('MyNutrition.meal')} ${Number(log?.mealIndex ?? 0) + 1}`}
                      </Text>
                      <Text
                        style={{ fontSize: 11, fontFamily, color: FALLBACK_BRAND.muted, marginTop: 2 }}>
                        {fmtDate(when)} · {fmtTime(when)}
                      </Text>
                    </View>
                  </View>

                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <View style={{ flexDirection: 'row', gap: 2 }}>
                      {[1, 2, 3, 4, 5].map(s => (
                        <Star
                          key={s}
                          size={11}
                          color={s <= adherence ? FALLBACK_BRAND.warning : FALLBACK_BRAND.border}
                          fill={s <= adherence ? FALLBACK_BRAND.warning : 'transparent'}
                          strokeWidth={1.5}
                        />
                      ))}
                    </View>
                    <Text style={{ fontSize: 10, fontFamily, color: FALLBACK_BRAND.muted }}>
                      {taken}/{items.length}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}
      </View>
    </BottomSheet>
  );
}

const ss = StyleSheet.create({
  // Exact match with MyWorkouts header chrome
  headerShell: {
    margin: 5,
    borderRadius: RADIUS['2xl'],
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 5, height: 7 },
    elevation: 12,
    zIndex: 20,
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
  bodyWrap: {
    flex: 1,
    backgroundColor: '#e8edf5',
  },
  card: {
    borderRadius: RADIUS['2xl'],
    overflow: 'hidden',
    ...neuRaisedStyle('#f2f6fc', 1.15, RADIUS['2xl']),
  },
  cardDone: {
    borderColor: 'rgba(52,211,153,0.4)',
  },
  metaPlainText: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
  metaDot: {
    fontSize: 11,
    color: COLORS.lightMuted,
  },
  // Progress flush on the TOP EDGE of the card (sits on the border line)
  progressEdge: {
    height: 5,
    width: '100%',
    backgroundColor: 'rgba(37,99,235,0.12)',
    overflow: 'hidden',
  },
  progressEdgeFill: {
    height: '100%',
    backgroundColor: COLORS.primary[500],
  },
  cardHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING[3],
  },
  iconBubble: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...neuRaisedStyle('#f2f6fc', 0.9, RADIUS.md),
  },
  mealTitle: {
    fontSize: 15,
    color: COLORS.lightText,
    lineHeight: 20,
  },
  calPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.full,
    paddingHorizontal: 7,
    paddingVertical: 3,
    shadowColor: COLORS.primary[700],
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 1, height: 2 },
    elevation: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  calPillText: {
    fontSize: 10,
    color: '#fff',
  },
  metaPill: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
    ...neuRaisedStyle('#f2f6fc', 0.55, RADIUS.full),
  },
  metaPillText: {
    fontSize: 10,
    color: COLORS.primary[700],
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING[2],
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
    ...neuInsetStyle('#e8eef8', RADIUS.lg),
  },
  timeText: {
    fontSize: 10,
    color: COLORS.lightMuted,
  },
  progressLabel: {
    fontSize: 10,
    color: COLORS.lightMuted,
  },
  progressPct: {
    fontSize: 10,
  },
  checkWrap: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: FALLBACK_BRAND.success,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: FALLBACK_BRAND.success,
    shadowOpacity: 0.45,
    shadowRadius: 5,
    shadowOffset: { width: 2, height: 2 },
    elevation: 4,
  },
  uncheckedCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    ...neuRaisedStyle('#f2f6fc', 0.55, 11),
  },
  itemName: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.lightText,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  suppSection: {
    marginTop: SPACING[3],
    paddingTop: SPACING[3],
    borderTopWidth: 1,
    borderTopColor: 'rgba(37,99,235,0.1)',
  },
  suppHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING[2],
  },
  suppTitle: {
    fontSize: 11,
    color: COLORS.lightMuted,
    letterSpacing: 0.3,
  },
  suppRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING[2],
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
    ...neuInsetStyle('#e8eef8', RADIUS.lg),
  },
  suppIconWrap: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...neuRaisedStyle('#f2f6fc', 0.75, RADIUS.md),
  },
  suppName: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.lightText,
  },
  suppTimeTxt: {
    fontSize: 10,
    color: FALLBACK_BRAND.success,
  },
  takenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: FALLBACK_BRAND.success,
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexShrink: 0,
    shadowColor: FALLBACK_BRAND.success,
    shadowOpacity: 0.4,
    shadowRadius: 5,
    shadowOffset: { width: 2, height: 3 },
    elevation: 4,
  },
  takenTxt: {
    fontSize: 10,
    color: FALLBACK_BRAND.onPrimary,
    letterSpacing: 0.3,
  },
  markTakenBtn: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...neuRaisedStyle('#f2f6fc', 0.7, RADIUS.full),
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    flexShrink: 0,
    backgroundColor: FALLBACK_BRAND.primary,
    shadowColor: FALLBACK_BRAND.primaryDark,
    shadowOpacity: 0.45,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  markAllBtnDone: {
    backgroundColor: FALLBACK_BRAND.success,
    shadowColor: FALLBACK_BRAND.success,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  markAllTxt: {
    fontSize: 11,
    letterSpacing: 0.2,
    color: '#fff',
  },
  suppIconLg: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...neuRaisedStyle('#f2f6fc', 0.85, RADIUS.lg),
  },
  daySuppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
    borderRadius: RADIUS.lg,
    flexShrink: 0,
    backgroundColor: FALLBACK_BRAND.success,
    shadowColor: FALLBACK_BRAND.success,
    shadowOpacity: 0.4,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  daySuppBtnIdle: {
    ...neuRaisedStyle('#f2f6fc', 0.85, RADIUS.lg),
    shadowColor: FALLBACK_BRAND.success,
  },
  daySuppBtnTxt: {
    fontSize: 11,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING[4],
    ...neuRaisedStyle('#f2f6fc', 0.95, RADIUS.lg),
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING[5],
    paddingVertical: SPACING[3],
    borderRadius: RADIUS.lg,
    backgroundColor: FALLBACK_BRAND.primary,
    shadowColor: FALLBACK_BRAND.primaryDark,
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 3, height: 4 },
    elevation: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  pendingBanner: {
    marginHorizontal: SPACING[4],
    marginBottom: SPACING[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING[2],
    paddingHorizontal: SPACING[3],
    paddingVertical: 12,
    ...neuRaisedStyle('#fffbeb', 0.9, RADIUS.xl),
    borderColor: '#fde68a',
  },
  sheetContainer: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    zIndex: 3000,
  },
  sheetOverlay: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    backgroundColor: 'rgba(15,23,42,0.55)',
  },
  sheetPanel: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    backgroundColor: '#e6edf8',
    borderTopStartRadius: RADIUS['3xl'],
    borderTopEndRadius: RADIUS['3xl'],
    overflow: 'hidden',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.18,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: -8 },
    elevation: 20,
  },
  sheetAccentBar: {
    height: 3,
    overflow: 'hidden',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#dde3ed',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING[4],
  },
  sheetHeaderIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...neuRaisedStyle('#f2f6fc', 0.75, RADIUS.lg),
  },
  sheetTitle: {
    fontSize: 15,
    color: COLORS.lightText,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...neuRaisedStyle('#f2f6fc', 0.7, RADIUS.md),
  },
  noteCard: {
    padding: SPACING[4],
    ...neuRaisedStyle('#eef4ff', 0.85, RADIUS.lg),
    borderColor: COLORS.primary[200],
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING[3],
    paddingHorizontal: SPACING[3],
    marginBottom: 8,
    ...neuInsetStyle('#e8eef8', RADIUS.lg),
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...neuRaisedStyle('#f2f6fc', 0.75, RADIUS.md),
  },
});

export default function MyNutritionScreen() {
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useTranslation();
  const { palette } = useTenantTheme();

  const fontBlack = getFont('black', isRTL);
  const fontBold = getFont('bold', isRTL);
  const fontMedium = getFont('medium', isRTL);

  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState(null);
  const [activeDayKey, setActiveDayKey] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [takenMap, setTakenMap] = useState({});
  const [itemTakenMap, setItemTakenMap] = useState({});
  const [suppTakenMap, setSuppTakenMap] = useState({});
  const [user, setUser] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const planRef = useRef(null);
  const activeDayRef = useRef(null);
  const fetchedRef = useRef(false);
  const logsLoadedForRef = useRef(null);
  const fetchLogsRef = useRef(null);
  const takenMapRef = useRef({});
  const itemTakenMapRef = useRef({});
  const suppTakenMapRef = useRef({});
  const mutationIdRef = useRef(0);
  const mutationVersionsRef = useRef(new Map());
  const inFlightMutationsRef = useRef(0);
  const inFlightDaysRef = useRef(new Map());
  const actionRequestChainsRef = useRef(new Map());
  const progressWriteChainRef = useRef(Promise.resolve());

  useEffect(() => {
    takenMapRef.current = takenMap;
  }, [takenMap]);

  useEffect(() => {
    itemTakenMapRef.current = itemTakenMap;
  }, [itemTakenMap]);

  useEffect(() => {
    suppTakenMapRef.current = suppTakenMap;
  }, [suppTakenMap]);

  const refreshPendingCount = useCallback(async () => {
    const q = await DraftQueue.load();
    setPendingCount(q.length);
  }, []);

  const syncNow = useCallback(async () => {
    if (inFlightMutationsRef.current > 0) return;
    const net = await NetInfo.fetch();
    if (!net?.isConnected) return;
    setSyncing(true);
    try {
      const remaining = await DraftQueue.flush();
      await refreshPendingCount();
      if (remaining === 0 && activeDayKey && inFlightMutationsRef.current === 0) {
        await LocalProgress.clearDay(activeDayKey);
        await CacheManager.invalidate(`${LOGS_CACHE_PREFIX}${activeDayKey}`);
        logsLoadedForRef.current = null;
        if (planRef.current && fetchLogsRef.current) {
          const dateISO = dateForDayKey(activeDayKey, new Date());
          await fetchLogsRef.current(dateISO, activeDayKey, planRef.current);
        }
      }
    } finally {
      setSyncing(false);
    }
  }, [refreshPendingCount, activeDayKey]);

  useEffect(() => {
    CacheManager.get('current_user').then(({ data }) => {
      if (data) setUser(data);
    });
    refreshPendingCount();
  }, [refreshPendingCount]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => {
      if (state?.isConnected) syncNow();
    });

    const appSub = AppState.addEventListener('change', s => {
      if (s === 'active') syncNow();
    });

    return () => {
      unsub();
      appSub.remove();
    };
  }, [syncNow]);

  const initDay = useCallback(planData => {
    const safeDays = ensureArray(planData?.days);
    if (!safeDays.length) return;

    const todayKey = weekdayKey(new Date());
    const hasToday = safeDays.some(d => String(d?.day || '').toLowerCase() === todayKey);
    const initial = hasToday
      ? todayKey
      : String(safeDays[0]?.day || '').toLowerCase();

    setActiveDayKey(initial);
    activeDayRef.current = initial;
  }, []);

  const fetchPlan = useCallback(async ({ force = false } = {}) => {
    const cached = await CacheManager.get(PLAN_CACHE_KEY);

    if (cached?.data && !force) {
      planRef.current = cached.data;
      setPlan(cached.data);
      initDay(cached.data);
    }

    try {
      const fresh = await NutritionAPI.getMealPlan();
      if (fresh) {
        await CacheManager.set(PLAN_CACHE_KEY, fresh, 10 * 60 * 1000);
        planRef.current = fresh;
        setPlan(fresh);
        initDay(fresh);
      }
    } catch (e) {
      Logger.error('fetchPlan', e);
    }
  }, [initDay]);

  const fetchLogs = useCallback(async (dateISO, dayKey, planData) => {
    if (!dateISO || !dayKey || !planData) return;
    const cacheKey = `${LOGS_CACHE_PREFIX}${dayKey}:${dateISO}`;

    const applyMaps = (maps) => {
      setTakenMap(maps.mealMap || {});
      setItemTakenMap(maps.itemTakenMap || maps.itemMap || {});
      setSuppTakenMap(maps.suppTakenMap || maps.suppMap || {});
    };

    // 1) Local offline progress first (fresh checkbox state)
    const localAll = await LocalProgress.load();
    const localDay = localAll[dayKey];

    // 2) Cached logs for instant paint
    const cachedLogs = await CacheManager.get(cacheKey);
    if (cachedLogs?.data) {
      setHistory(cachedLogs.data);
      const hydrated = deriveTakenMaps(planData, cachedLogs.data);
      applyMaps({
        mealMap: { ...hydrated.mealMap, ...(localDay?.takenMap || {}) },
        itemTakenMap: { ...hydrated.itemMap, ...(localDay?.itemTakenMap || {}) },
        suppTakenMap: { ...hydrated.suppMap, ...(localDay?.suppTakenMap || {}) },
      });
    } else if (localDay) {
      applyMaps({
        mealMap: localDay.takenMap || {},
        itemTakenMap: localDay.itemTakenMap || {},
        suppTakenMap: localDay.suppTakenMap || {},
      });
    }

    try {
      const logs = await NutritionAPI.getMealLogs(dateISO);
      await CacheManager.set(cacheKey, logs, 5 * 60 * 1000);
      setHistory(logs);
      const hydrated = deriveTakenMaps(planData, logs);
      // Local pending (not yet synced) wins over server
      const pending = await DraftQueue.load();
      const hasPendingForDay = pending.some(p => p?.payload?.day === dayKey);
      const hasOptimisticForDay = (inFlightDaysRef.current.get(dayKey) || 0) > 0;
      const shouldKeepLocal = hasPendingForDay || hasOptimisticForDay;
      applyMaps({
        mealMap: {
          ...hydrated.mealMap,
          ...(shouldKeepLocal ? localDay?.takenMap || {} : {}),
        },
        itemTakenMap: {
          ...hydrated.itemMap,
          ...(shouldKeepLocal ? localDay?.itemTakenMap || {} : {}),
        },
        suppTakenMap: {
          ...hydrated.suppMap,
          ...(shouldKeepLocal ? localDay?.suppTakenMap || {} : {}),
        },
      });
    } catch (e) {
      Logger.error('fetchLogs', e);
    }
  }, []);

  fetchLogsRef.current = fetchLogs;

  useEffect(() => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;

    (async () => {
      setLoading(true);
      try {
        await fetchPlan();
      } finally {
        setLoading(false);
      }
    })();
  }, [fetchPlan]);

  useEffect(() => {
    if (!activeDayKey || !planRef.current) return;
    if (logsLoadedForRef.current === activeDayKey) return;

    logsLoadedForRef.current = activeDayKey;
    const dateISO = dateForDayKey(activeDayKey, new Date());
    fetchLogs(dateISO, activeDayKey, planRef.current);
  }, [activeDayKey, fetchLogs]);

  const refresh = useCallback(() => {
    if (!activeDayKey || !planRef.current) return;
    logsLoadedForRef.current = null;
    CacheManager.invalidate(PLAN_CACHE_KEY);
    fetchPlan({ force: true });
    const dateISO = dateForDayKey(activeDayKey, new Date());
    CacheManager.invalidate(`${LOGS_CACHE_PREFIX}${activeDayKey}:${dateISO}`);
    fetchLogs(dateISO, activeDayKey, planRef.current);
  }, [activeDayKey, fetchLogs, fetchPlan]);

  const days = useMemo(() => normalizeWeekOrder(plan?.days || []), [plan]);

  const activeDay = useMemo(() => {
    return (
      days.find(d => String(d?.day || '').toLowerCase() === String(activeDayKey || '')) || null
    );
  }, [days, activeDayKey]);

  const visibleTabs = useMemo(() => {
    const allKeys = days
      .map(d => String(d?.day || '').toLowerCase())
      .filter(Boolean);

    const dayIdToJs = {
      sunday: 0,
      monday: 1,
      tuesday: 2,
      wednesday: 3,
      thursday: 4,
      friday: 5,
      saturday: 6,
    };
    const today = new Date();
    const todayJs = today.getDay();

    const toTab = k => {
      const targetJs = dayIdToJs[k] ?? 0;
      const dateObj = new Date(today);
      dateObj.setDate(today.getDate() + (targetJs - todayJs));
      return {
        key: k,
        label: t(`MyNutrition.days.${k}`),
        date: dateObj.getDate(),
      };
    };

    if (!activeDayKey || !allKeys.length) {
      return allKeys.map(toTab);
    }

    const activeIdx = allKeys.indexOf(String(activeDayKey).toLowerCase());
    if (activeIdx === -1) {
      return allKeys.map(toTab);
    }

    const start = Math.max(0, Math.min(activeIdx - 2, allKeys.length - 5));
    const end = Math.min(allKeys.length, start + 5);

    return allKeys.slice(start, end).map(toTab);
  }, [days, activeDayKey, t]);

  const stats = useMemo(
    () => ({
      meals: ensureArray(activeDay?.meals).length,
      kcal: sumCaloriesDay(activeDay?.meals || []),
    }),
    [activeDay],
  );

  const timeline = useMemo(() => {
    if (!activeDay) return [];
    const meals = ensureArray(activeDay?.meals);
    const daySupps = ensureArray(activeDay?.supplements);
    return buildTimeline(meals, daySupps);
  }, [activeDay]);

  const takenMeals = Object.values(takenMap || {}).filter(Boolean).length;
  const calTarget = user?.caloriesTarget ?? 0;
  const calPct = calTarget > 0 ? Math.round((stats.kcal / calTarget) * 100) : null;
  const hasNotes = typeof plan?.notes === 'string' ? plan.notes.trim().length > 0 : !!plan?.notes;

  const persistCurrentProgress = useCallback(async dayKey => {
    const write = progressWriteChainRef.current.then(() => LocalProgress.saveDay(dayKey, {
      takenMap: { ...takenMapRef.current },
      itemTakenMap: { ...itemTakenMapRef.current },
      suppTakenMap: { ...suppTakenMapRef.current },
    }));
    progressWriteChainRef.current = write.catch(() => {});
    await write;
  }, []);

  const applyMapUpdates = useCallback((ref, setter, updates) => {
    const next = { ...ref.current, ...updates };
    ref.current = next;
    setter(next);
  }, []);

  const restoreCurrentMutation = useCallback((ref, setter, previous, versionKeys, mutationId) => {
    const next = { ...ref.current };
    let changed = false;

    Object.entries(previous).forEach(([key, snapshot]) => {
      if (mutationVersionsRef.current.get(versionKeys(key)) !== mutationId) return;
      if (snapshot.exists) next[key] = snapshot.value;
      else delete next[key];
      changed = true;
    });

    if (changed) {
      ref.current = next;
      setter(next);
    }
  }, []);

  const submitOptimisticLog = useCallback(({
    dayKey,
    dedupeKey,
    requestKey = dedupeKey,
    payload,
    rollback,
  }) => {
    inFlightMutationsRef.current += 1;
    inFlightDaysRef.current.set(dayKey, (inFlightDaysRef.current.get(dayKey) || 0) + 1);
    const previousRequest = actionRequestChainsRef.current.get(requestKey) || Promise.resolve();
    const request = previousRequest.catch(() => {}).then(async () => {
      await persistCurrentProgress(dayKey);

      try {
        const net = await NetInfo.fetch();
        if (!net?.isConnected || net?.isInternetReachable === false) {
          throw Object.assign(new Error('offline'), { _offline: true });
        }

        await NutritionAPI.postFoodLog(payload);
        await DraftQueue.removeByDedupeKey(dedupeKey);
        await refreshPendingCount();
      } catch (error) {
        const isOfflineFailure = error?._offline || !error?.response;

        if (isOfflineFailure) {
          await DraftQueue.push({
            type: 'foodLog',
            dedupeKey,
            payload,
          });
          await refreshPendingCount();
        } else {
          rollback();
          await DraftQueue.removeByDedupeKey(dedupeKey);
          await refreshPendingCount();
          Logger.error('nutrition optimistic action rejected', error);
        }
      } finally {
        inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
        const remainingForDay = Math.max(0, (inFlightDaysRef.current.get(dayKey) || 1) - 1);
        if (remainingForDay > 0) inFlightDaysRef.current.set(dayKey, remainingForDay);
        else inFlightDaysRef.current.delete(dayKey);
        await persistCurrentProgress(dayKey);
      }
    });

    actionRequestChainsRef.current.set(requestKey, request);
    const clearRequest = () => {
      if (actionRequestChainsRef.current.get(requestKey) === request) {
        actionRequestChainsRef.current.delete(requestKey);
      }
    };
    void request.then(clearRequest, clearRequest);
  }, [persistCurrentProgress, refreshPendingCount]);

  const setMealTaken = useCallback(
    (dayKey, mi, meal, value) => {
      const safeMeal = meal || {};
      const safeItems = ensureArray(safeMeal.items);
      const mk = `${dayKey}:${mi}`;
      const itemKeys = safeItems.map(i => kItem(dayKey, mi, i?.name));
      const mutationId = ++mutationIdRef.current;
      const previousMeal = {
        [mk]: {
          exists: Object.prototype.hasOwnProperty.call(takenMapRef.current, mk),
          value: takenMapRef.current[mk],
        },
      };
      const previousItems = Object.fromEntries(itemKeys.map(key => [
        key,
        {
          exists: Object.prototype.hasOwnProperty.call(itemTakenMapRef.current, key),
          value: itemTakenMapRef.current[key],
        },
      ]));

      mutationVersionsRef.current.set(`meal:${mk}`, mutationId);
      itemKeys.forEach(key => mutationVersionsRef.current.set(`item:${key}`, mutationId));
      applyMapUpdates(takenMapRef, setTakenMap, { [mk]: value });
      applyMapUpdates(
        itemTakenMapRef,
        setItemTakenMap,
        Object.fromEntries(itemKeys.map(key => [key, value])),
      );

      const payload = {
        planId: plan?.id,
        day: dayKey,
        mealIndex: mi,
        eatenAt: new Date().toISOString(),
        adherence: value ? 5 : 3,
        mealTitle: safeMeal?.title || `${t('MyNutrition.meal')} ${mi + 1}`,
        items: safeItems.map(i => ({
          name: i?.name,
          taken: !!value,
          qty: i?.quantity == null ? null : Number(i.quantity),
          unit: i?.unit === 'count' ? 'count' : 'g',
        })),
        notifyCoach: false,
        extraFoods: [],
        supplementsTaken: [],
      };

      void submitOptimisticLog({
        dayKey,
        dedupeKey: `meal:${dayKey}:${mi}`,
        requestKey: `meal:${dayKey}:${mi}`,
        payload,
        rollback: () => {
          restoreCurrentMutation(takenMapRef, setTakenMap, previousMeal, key => `meal:${key}`, mutationId);
          restoreCurrentMutation(itemTakenMapRef, setItemTakenMap, previousItems, key => `item:${key}`, mutationId);
        },
      });
    },
    [applyMapUpdates, plan, restoreCurrentMutation, submitOptimisticLog, t],
  );

  const setItemTaken = useCallback(
    (dayKey, mi, item, value) => {
      const key = kItem(dayKey, mi, item?.name);
      const mk = `${dayKey}:${mi}`;
      const day = days.find(d => String(d?.day || '').toLowerCase() === dayKey);
      const meal = ensureArray(day?.meals)[mi];
      const mealItems = ensureArray(meal?.items);
      const mutationId = ++mutationIdRef.current;
      const previousItem = {
        [key]: {
          exists: Object.prototype.hasOwnProperty.call(itemTakenMapRef.current, key),
          value: itemTakenMapRef.current[key],
        },
      };
      const previousMeal = {
        [mk]: {
          exists: Object.prototype.hasOwnProperty.call(takenMapRef.current, mk),
          value: takenMapRef.current[mk],
        },
      };
      const nextItems = { ...itemTakenMapRef.current, [key]: value };
      const nextMealTaken = mealItems.length
        ? mealItems.every(i => !!nextItems[kItem(dayKey, mi, i?.name)])
        : false;

      mutationVersionsRef.current.set(`item:${key}`, mutationId);
      mutationVersionsRef.current.set(`meal:${mk}`, mutationId);
      applyMapUpdates(itemTakenMapRef, setItemTakenMap, { [key]: value });
      applyMapUpdates(takenMapRef, setTakenMap, { [mk]: nextMealTaken });

      const payload = {
        planId: plan?.id,
        day: dayKey,
        mealIndex: mi,
        eatenAt: new Date().toISOString(),
        adherence: value ? 4 : 3,
        mealTitle: meal?.title || `${t('MyNutrition.meal')} ${mi + 1}`,
        items: [{
          name: item?.name,
          taken: !!value,
          qty: item?.quantity == null ? null : Number(item.quantity),
          unit: item?.unit === 'count' ? 'count' : 'g',
        }],
        notifyCoach: false,
        extraFoods: [],
        supplementsTaken: [],
      };

      void submitOptimisticLog({
        dayKey,
        dedupeKey: `item:${dayKey}:${mi}:${normName(item?.name)}`,
        requestKey: `meal:${dayKey}:${mi}`,
        payload,
        rollback: () => {
          restoreCurrentMutation(itemTakenMapRef, setItemTakenMap, previousItem, currentKey => `item:${currentKey}`, mutationId);
          restoreCurrentMutation(takenMapRef, setTakenMap, previousMeal, currentKey => `meal:${currentKey}`, mutationId);
        },
      });
    },
    [applyMapUpdates, days, plan, restoreCurrentMutation, submitOptimisticLog, t],
  );

  const setSupplementTaken = useCallback(
    (dayKey, scope, idOrIdx, supp, value, mi = null) => {
      const localKey = kSupp(dayKey, scope, mi, supp?.name);
      const mutationId = ++mutationIdRef.current;
      const previous = {
        [localKey]: {
          exists: Object.prototype.hasOwnProperty.call(suppTakenMapRef.current, localKey),
          value: suppTakenMapRef.current[localKey],
        },
      };

      mutationVersionsRef.current.set(`supp:${localKey}`, mutationId);
      applyMapUpdates(suppTakenMapRef, setSuppTakenMap, { [localKey]: value });

      const payload = {
        planId: plan?.id,
        day: dayKey,
        mealIndex: mi,
        eatenAt: new Date().toISOString(),
        adherence: 5,
        mealTitle:
          mi != null
            ? `${t('MyNutrition.meal')} ${Number(mi) + 1}`
            : t('MyNutrition.supplements'),
        items: [],
        notifyCoach: false,
        extraFoods: [],
        supplementsTaken: [{ name: supp?.name, taken: !!value }],
      };

      void submitOptimisticLog({
        dayKey,
        dedupeKey: `supp:${localKey}`,
        payload,
        rollback: () => {
          restoreCurrentMutation(suppTakenMapRef, setSuppTakenMap, previous, key => `supp:${key}`, mutationId);
        },
      });
    },
    [applyMapUpdates, plan, restoreCurrentMutation, submitOptimisticLog, t],
  );

  const statsItems = useMemo(
    () => [
      {
        key: 'target',
        icon: Target,
        label: t('MyNutrition.dailyTarget'),
        value: `${calTarget || 0}`,
        subtext: t('MyNutrition.kcal'),
        accent: 'rgba(255,255,255,0.9)',
      },
      {
        key: 'kcal',
        icon: Flame,
        label: t('MyNutrition.todayCalories'),
        value: `${stats.kcal || 0}`,
        subtext: calPct != null ? `${calPct}%` : null,
        accent: 'rgba(255,220,150,0.95)',
      },
      {
        key: 'meals',
        icon: Utensils,
        label: t('MyNutrition.mealsToday'),
        value: `${stats.meals || 0}`,
        subtext: `${takenMeals} ${t('MyNutrition.done')}`,
        accent: 'rgba(180,230,255,0.95)',
      },
    ],
    [calTarget, stats, calPct, takenMeals, t],
  );

  const handleDayChange = useCallback(
    key => {
      if (key === activeDayKey) return;
      logsLoadedForRef.current = null;
      setActiveDayKey(key);
      activeDayRef.current = key;
    },
    [activeDayKey],
  );

  return (
    <NutritionBrandCtx.Provider value={palette}>
    <SafeAreaView style={{ flex: 1, backgroundColor: '#e8edf5' }} edges={[]}>
      {loading ? (
        <SkeletonLoader />
      ) : !plan || !activeDay ? (
        <NotFoundPanel
          onRefresh={refresh}
          t={t}
          fontFamily={fontMedium}
          fontBold={fontBold}
        />
      ) : (
        <>
          {/* Static header — same chrome as MyWorkouts StaticHeader */}
          <View style={ss.headerShell}>
            <LinearGradient
              colors={[COLORS.gradient.from, COLORS.primary[700], '#1a3fbf']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={ss.headerInner}>
              <View
                style={{
                  position: 'absolute',
                  width: 280,
                  height: 280,
                  borderRadius: 140,
                  top: -40,
                  start: -80,
                  backgroundColor: 'rgba(255,255,255,0.06)',
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  width: 200,
                  height: 200,
                  borderRadius: 100,
                  bottom: -40,
                  end: -60,
                  backgroundColor: 'rgba(255,255,255,0.04)',
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  start: 0,
                  end: 0,
                  height: 1,
                  backgroundColor: 'rgba(255,255,255,0.28)',
                }}
              />

              <View
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  padding: SPACING[4],
                  paddingBottom: SPACING[2],
                  gap: SPACING[3],
                }}>
                <Reanimated.View entering={ZoomIn.delay(40).duration(320)} style={ss.headerIcon}>
                  <Salad size={20} color="#fff" strokeWidth={2} />
                </Reanimated.View>

                <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: fontBlack,
                      fontSize: 20,
                      color: '#fff',
                      lineHeight: 24,
                      letterSpacing: -0.3,
                      textAlign: isRTL ? 'right' : 'left',
                    }}
                    numberOfLines={1}>
                    {t('MyNutrition.screenTitle')}
                  </Text>
                  <Text
                    style={{
                      fontFamily: fontMedium,
                      fontSize: 10,
                      color: 'rgba(255,255,255,0.55)',
                      marginTop: 2,
                      textAlign: isRTL ? 'right' : 'left',
                    }}>
                    {takenMeals > 0
                      ? `${takenMeals}/${stats.meals} ${t('MyNutrition.mealsCompleted')}`
                      : t('MyNutrition.kcal')}
                  </Text>
                </Reanimated.View>

                <View
                  style={{
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    gap: 8,
                    flexShrink: 0,
                  }}>
                  {hasNotes ? (
                    <TouchableOpacity onPress={() => setNotesOpen(true)} style={ss.headerBtn}>
                      <BookOpen size={18} color="#fff" strokeWidth={2} />
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity onPress={() => setHistoryOpen(true)} style={ss.headerBtn}>
                    <History size={18} color="#fff" strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              </View>

              <View
                style={{
                  height: 1,
                  marginHorizontal: SPACING[4],
                  marginBottom: SPACING[3],
                  backgroundColor: 'rgba(255,255,255,0.18)',
                }}
              />

              <View
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  gap: 6,
                  paddingHorizontal: SPACING[4],
                  marginBottom: SPACING[3],
                }}>
                {statsItems.map((s, i) => (
                  <View key={s.key} style={{ flex: 1 }}>
                    <StatsCard
                      icon={s.icon}
                      label={s.label}
                      value={s.value}
                      tone="onPrimary"
                      compact
                      enterDelay={i * 60}
                    />
                  </View>
                ))}
              </View>

              <DayTabs
                tabs={visibleTabs}
                active={String(activeDayKey || '').toLowerCase()}
                onChange={handleDayChange}
                isRTL={isRTL}
                variant="dayCards"
                align="auto"
                tone="onPrimary"
              />
            </LinearGradient>
          </View>

          <ScrollView
            style={ss.bodyWrap}
            showsVerticalScrollIndicator={false}
            decelerationRate={Platform.OS === 'ios' ? 'normal' : 0.985}
            scrollEventThrottle={16}
            contentContainerStyle={{ paddingBottom: 20, paddingTop: SPACING[1] }}
            keyboardShouldPersistTaps="handled"
            overScrollMode="never"
            bounces={Platform.OS === 'ios'}>
            <PendingBanner
              count={pendingCount}
              syncing={syncing}
              onSync={syncNow}
              isRTL={isRTL}
              fontBold={fontBold}
              t={t}
            />

            <View style={{ gap: SPACING[3], paddingBottom: SPACING[4] }}>
              {timeline.map((block, idx) => {
                const time12 = block?.time ? formatTime12(block.time) : '—';

                if (block?.type === 'meal') {
                  const { mi, meal } = block;
                  return (
                    <MealCard
                      key={block.key}
                      meal={meal}
                      mi={mi}
                      dayKey={activeDayKey}
                      takenMap={takenMap}
                      itemTakenMap={itemTakenMap}
                      suppTakenMap={suppTakenMap}
                      setMealTaken={setMealTaken}
                      setItemTaken={setItemTaken}
                      setSupplementTaken={setSupplementTaken}
                      time12={time12}
                      t={t}
                      fontFamily={fontMedium}
                      fontBold={fontBold}
                      fontBlack={fontBlack}
                      isRTL={isRTL}
                      index={idx}
                      kItem={kItem}
                      kSupp={kSupp}
                      formatQtyLabel={formatQtyLabel}
                    />
                  );
                }

                const supp = block?.supp || {};
                const takenKey = kSupp(activeDayKey, 'day', null, supp?.name);
                const taken = !!suppTakenMap[takenKey];

                return (
                  <DaySuppCard
                    key={block.key}
                    supp={supp}
                    taken={taken}
                    onToggle={() =>
                      setSupplementTaken(
                        activeDayKey,
                        'day',
                        supp?.id || block.key,
                        supp,
                        !taken,
                        null,
                      )
                    }
                    time12={time12}
                    t={t}
                    fontFamily={fontMedium}
                    fontBold={fontBold}
                    index={idx}
                  />
                );
              })}
            </View>

            {timeline.length === 0 ? (
              <Reanimated.View
                entering={FadeIn.duration(400)}
                style={{ alignItems: 'center', paddingVertical: SPACING[12] }}>
                <View style={ss.emptyIcon}>
                  <Utensils size={34} color={FALLBACK_BRAND.primary300} strokeWidth={1.5} />
                </View>
                <Text
                  style={{
                    fontSize: 17,
                    fontFamily: fontBold,
                    color: COLORS.lightText,
                    textAlign: 'center',
                    marginBottom: 8,
                  }}>
                  {t('MyNutrition.noMeals')}
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    color: COLORS.lightMuted,
                    fontFamily: fontMedium,
                    textAlign: 'center',
                    lineHeight: 20,
                  }}>
                  {t('MyNutrition.pickAnotherDay')}
                </Text>
              </Reanimated.View>
            ) : null}
          </ScrollView>

          <NotesSheet
            visible={notesOpen}
            notes={plan?.notes}
            onClose={() => setNotesOpen(false)}
            t={t}
            fontFamily={fontMedium}
            fontBold={fontBold}
          />
          <HistorySheet
            visible={historyOpen}
            history={history}
            onClose={() => setHistoryOpen(false)}
            t={t}
            fontFamily={fontMedium}
            fontBold={fontBold}
          />
        </>
      )}
    </SafeAreaView>
    </NutritionBrandCtx.Provider>
  );
}