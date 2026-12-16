import React, {
  useEffect, useMemo, useState, useCallback, useRef,
} from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  Pressable, Switch, Dimensions, RefreshControl,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
  Animated as RNAnimated, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withDelay,
  withSpring, withRepeat, withSequence, FadeInDown, FadeIn, ZoomIn,
  interpolate, Extrapolation,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Haptics from 'expo-haptics';
import {
  TrendingUp, TrendingDown, Wallet, Bell, Plus, X,
  Users, Heart, BarChart3, Layers, Receipt,
  Building2, Landmark, Lock, Check, RefreshCw, Star,
  ArrowUpRight, Edit2, Trash2, WifiOff, AlertCircle,
  CreditCard, Sparkles, ShieldCheck, Target, Calendar,
  ChevronDown, Percent, Calculator,
} from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import HeaderTabs from '../../components/atoms/HeaderTabs';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import apiClient from '../../helpers/apiClient';
import CacheManager from '../../helpers/cacheManager';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const PENDING_KEY = '@so7bafit_money_pending_v1';
const today = new Date().toISOString().split('T')[0];

/* ─── Helpers ─── */
const fmt = v => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(v || 0));

const fmtDate = (d, isRTL) => {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString(isRTL ? 'ar-EG' : 'en-US', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
  } catch { return String(d); }
};

// Returns true if a date string (YYYY-MM-DD) is today or in the past
const isDateOnOrBefore = (dateStr, referenceDate) => {
  if (!dateStr) return false;
  return dateStr <= referenceDate;
};

/* ─── API ─── */
const CACHE_TTL = 2 * 60 * 1000;
const CACHE_KEYS = {
  dashboard:     'money:dashboard',
  income:        'money:income',
  expenses:      'money:expenses',
  commitments:   'money:commitments',
  zakat:         'money:zakat',
  expected:      'money:expected',
  notifications: 'money:notifications',
};
const cached = cacheKey => ({ cache: true, cacheTTL: CACHE_TTL, cacheKey });

export const invalidateMoneyCache = () =>
  Promise.all(Object.values(CACHE_KEYS).map(k => CacheManager.invalidate(k)));

const moneyApi = {
  getDashboard:           mode    => apiClient.get('/money/dashboard', { params: { mode }, ...cached(`${CACHE_KEYS.dashboard}:${mode}`) }),
  getIncome:              ()      => apiClient.get('/money/income', cached(CACHE_KEYS.income)),
  createIncome:           p       => apiClient.post('/money/income', p),
  updateIncome:           (id, p) => apiClient.patch(`/money/income/${id}`, p),
  deleteIncome:           id      => apiClient.delete(`/money/income/${id}`),
  getExpenses:            ()      => apiClient.get('/money/expenses', cached(CACHE_KEYS.expenses)),
  createExpense:          p       => apiClient.post('/money/expenses', p),
  updateExpense:          (id, p) => apiClient.patch(`/money/expenses/${id}`, p),
  deleteExpense:          id      => apiClient.delete(`/money/expenses/${id}`),
  getCommitments:         ()      => apiClient.get('/money/commitments', cached(CACHE_KEYS.commitments)),
  createCommitment:       p       => apiClient.post('/money/commitments', p),
  updateCommitment:       (id, p) => apiClient.patch(`/money/commitments/${id}`, p),
  deleteCommitment:       id      => apiClient.delete(`/money/commitments/${id}`),
  toggleCommitmentStatus: id      => apiClient.patch(`/money/commitments/${id}/toggle-status`),
  getZakat:               ()      => apiClient.get('/money/zakat', cached(CACHE_KEYS.zakat)),
  createZakat:            p       => apiClient.post('/money/zakat', p),
  deleteZakat:            id      => apiClient.delete(`/money/zakat/${id}`),
  getExpected:            ()      => apiClient.get('/money/expected', cached(CACHE_KEYS.expected)),
  createExpected:         p       => apiClient.post('/money/expected', p),
  updateExpected:         (id, p) => apiClient.patch(`/money/expected/${id}`, p),
  deleteExpected:         id      => apiClient.delete(`/money/expected/${id}`),
  getNotifications:       ()      => apiClient.get('/money/notifications', cached(CACHE_KEYS.notifications)),
  markNotificationRead:   id      => apiClient.patch(`/money/notifications/${id}/read`),
};

async function loadPending() {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
async function savePending(list) {
  try { await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(list)); } catch {}
}

/* ════════════════════════════════════════════════════════════════════════════
   SkeletonBox
════════════════════════════════════════════════════════════════════════════ */
function SkeletonBox({ style }) {
  const opacity = useSharedValue(0.4);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(withTiming(1, { duration: 600 }), withTiming(0.4, { duration: 600 })),
      -1, false,
    );
  }, []);
  const aStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View style={[{ backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: RADIUS.md }, style, aStyle]} />
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   PendingBanner
════════════════════════════════════════════════════════════════════════════ */
function PendingBanner({ count, isRTL, t }) {
  if (!count) return null;
  return (
    <Animated.View entering={FadeInDown.duration(280).springify()}>
      <View style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center', gap: SPACING[2], marginBottom: SPACING[3],
        paddingHorizontal: SPACING[3], paddingVertical: SPACING[2],
        ...neuRaisedStyle('#fffbeb', 0.6, RADIUS.xl),
      }}>
        <WifiOff size={13} color="#f59e0b" strokeWidth={2.5} />
        <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: '#b45309', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
          {t('money.pendingChanges', { count })}
        </Text>
      </View>
    </Animated.View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   BottomSheet  — FIXED
   • Starts from bottom (translateY starts at SCREEN_H, springs to 0)
   • Overlay tap closes it
   • maxHeight = SCREEN_H * 0.80
════════════════════════════════════════════════════════════════════════════ */
function BottomSheet({ visible, onClose, title, children, isRTL }) {
  const translateY = useRef(new RNAnimated.Value(SCREEN_H)).current;
  const bgOpacity  = useRef(new RNAnimated.Value(0)).current;
  const [mounted, setMounted] = useState(false);

  useHideFloatingBar(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      RNAnimated.parallel([
        RNAnimated.spring(translateY, {
          toValue: 0, useNativeDriver: true,
          speed: 16, bounciness: 2,
        }),
        RNAnimated.timing(bgOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    } else {
      RNAnimated.parallel([
        RNAnimated.timing(translateY, { toValue: SCREEN_H, duration: 260, useNativeDriver: true }),
        RNAnimated.timing(bgOpacity,  { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
  }, [visible]);

  if (!mounted) return null;

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}>
      {/* Overlay — tap to close */}
      <RNAnimated.View
        style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15,23,42,0.58)',
          opacity: bgOpacity,
        }}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </RNAnimated.View>

      {/* Sheet */}
      <RNAnimated.View style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        backgroundColor: NEU_BG,
        borderTopLeftRadius:  RADIUS['3xl'],
        borderTopRightRadius: RADIUS['3xl'],
        height: SCREEN_H * 0.80,
        maxHeight: SCREEN_H * 0.80,
        transform: [{ translateY }],
        overflow: 'hidden',
        borderWidth: 1.5,
        borderTopColor: 'rgba(255,255,255,0.95)',
        borderStartColor: 'rgba(255,255,255,0.88)',
        borderBottomColor: 'rgba(100,116,139,0.22)',
        borderEndColor: 'rgba(100,116,139,0.18)',
        shadowColor: '#64748b',
        shadowOpacity: 0.42,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: -6 },
        elevation: 20,
      }}>
        {/* Drag handle */}
        <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
          <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: '#e2e8f0' }} />
        </View>

        {/* Header */}
        <View style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center', justifyContent: 'space-between',
          paddingHorizontal: SPACING[5], paddingBottom: SPACING[4],
          borderBottomWidth: 1, borderBottomColor: 'rgba(100,116,139,0.14)',
        }}>
          <Text style={{ fontSize: 16, fontFamily: getFont('black', isRTL), color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
          <TouchableOpacity
            onPress={onClose}
            style={{
              width: 32, height: 32,
              ...neuRaisedStyle(NEU_BG, 0.6, RADIUS.md),
              alignItems: 'center', justifyContent: 'center',
            }}>
            <X size={14} color="#64748b" strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          bounces={Platform.OS === 'ios'}
        >
          {children}
        </ScrollView>
      </RNAnimated.View>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   PremiumCard  — now shows Current Balance separately
════════════════════════════════════════════════════════════════════════════ */
function PremiumCard({ balance, currentBalance, income, expenses, commitments, remaining, currency, spendRate, t, isRTL }) {
  const spendColor = spendRate < 60 ? COLORS.success : spendRate < 80 ? COLORS.warning : COLORS.destructive;
  const progressWidth = useSharedValue(0);
  const shimmerX = useSharedValue(-SCREEN_W * 0.6);
  const orb1X = useSharedValue(0);
  const orb2X = useSharedValue(0);

  useEffect(() => {
    progressWidth.value = withDelay(500, withTiming(Math.min(spendRate, 100) / 100, { duration: 1100 }));
    shimmerX.value = withDelay(800, withRepeat(
      withSequence(
        withTiming(SCREEN_W * 1.2, { duration: 2600 }),
        withTiming(-SCREEN_W * 0.6, { duration: 0 }),
        withTiming(-SCREEN_W * 0.6, { duration: 4000 }),
      ), -1, false,
    ));
    orb1X.value = withRepeat(withSequence(withTiming(12, { duration: 3800 }), withTiming(-12, { duration: 3800 })), -1, true);
    orb2X.value = withRepeat(withSequence(withTiming(-18, { duration: 4600 }), withTiming(18, { duration: 4600 })), -1, true);
  }, [spendRate]);

  const progressStyle = useAnimatedStyle(() => ({ width: `${progressWidth.value * 100}%` }));
  const shimmerStyle  = useAnimatedStyle(() => ({ transform: [{ translateX: shimmerX.value }] }));
  const orb1Style     = useAnimatedStyle(() => ({ transform: [{ translateX: orb1X.value }] }));
  const orb2Style     = useAnimatedStyle(() => ({ transform: [{ translateX: orb2X.value }] }));

  const statsItems = [
    { key: 'income',    icon: TrendingUp,  label: t('money.creditCard.income'),      value: fmt(income),      accent: `${COLORS.success}CC` },
    { key: 'expenses',  icon: TrendingDown, label: t('money.creditCard.expenses'),    value: fmt(expenses),    accent: `${COLORS.destructive}CC` },
    { key: 'commits',   icon: Lock,        label: t('money.creditCard.commitments'), value: fmt(commitments), accent: `${COLORS.warning}CC` },
    { key: 'remaining', icon: Wallet,      label: t('money.creditCard.remaining'),   value: fmt(remaining),   accent: `${COLORS.primary[300]}CC` },
  ];

  return (
    <View style={{
      borderRadius: RADIUS['2xl'], overflow: 'hidden',
      borderWidth: 1.3,
      borderTopColor: 'rgba(255,255,255,0.3)',
      borderStartColor: 'rgba(255,255,255,0.22)',
      borderBottomColor: 'rgba(4,12,60,0.55)',
      borderEndColor: 'rgba(4,12,60,0.45)',
      shadowColor: '#020617', shadowOpacity: 0.5, shadowRadius: 20,
      shadowOffset: { width: 4, height: 8 }, elevation: 14,
    }}>
      <LinearGradient
        colors={[COLORS.primary[900], COLORS.primary[800], COLORS.primary[700], COLORS.secondary[700]]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ padding: SPACING[5] }}
      >
        {/* Decorative orbs */}
        <Animated.View pointerEvents="none" style={[orb1Style, { position: 'absolute', top: -40, end: -20, width: 160, height: 160, borderRadius: RADIUS.full, backgroundColor: `${COLORS.primary[400]}22` }]} />
        <Animated.View pointerEvents="none" style={[orb2Style, { position: 'absolute', bottom: -30, start: -30, width: 120, height: 120, borderRadius: RADIUS.full, backgroundColor: `${COLORS.secondary[400]}18` }]} />
        <Animated.View pointerEvents="none" style={[shimmerStyle, { position: 'absolute', top: 0, bottom: 0, width: SCREEN_W * 0.22 }]}>
          <LinearGradient colors={['transparent', 'rgba(255,255,255,0.055)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </Animated.View>

        {/* Top row: label + icon */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: SPACING[4] }}>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2], marginBottom: SPACING[2] }}>
              <Sparkles size={11} color={`${COLORS.primary[200]}AA`} />
              <Text style={{ fontSize: 9, fontFamily: getFont('black', isRTL), color: `${COLORS.primary[200]}99`, textTransform: 'uppercase', letterSpacing: 1.5 }}>
                {t('money.card.label')}
              </Text>
            </View>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 6 }}>
              <Text style={{ fontSize: 38, fontFamily: getFont('black', isRTL), color: '#fff', lineHeight: 42, letterSpacing: -1.5 }}>
                {fmt(balance)}
              </Text>
              <Text style={{ fontSize: 12, fontFamily: getFont('semiBold', isRTL), color: `${COLORS.primary[200]}88`, marginBottom: 5 }}>
                {currency}
              </Text>
            </View>
          </View>
          <View style={{ width: 46, height: 46, borderRadius: RADIUS.lg, backgroundColor: `${COLORS.primary[600]}66`, borderWidth: 1, borderColor: `${COLORS.primary[400]}44`, alignItems: 'center', justifyContent: 'center' }}>
            <CreditCard size={20} color={`${COLORS.primary[200]}CC`} strokeWidth={1.8} />
          </View>
        </View>

        {/* ── Current Balance highlight row ─────────────────────────── */}
        <View style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center', justifyContent: 'space-between',
          backgroundColor: 'rgba(255,255,255,0.07)',
          borderRadius: RADIUS.lg, borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.12)',
          paddingHorizontal: SPACING[4], paddingVertical: SPACING[3],
          marginBottom: SPACING[4],
        }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2] }}>
            <Calendar size={13} color={`${COLORS.primary[300]}CC`} strokeWidth={2} />
            <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: `${COLORS.primary[200]}88`, letterSpacing: 0.4 }}>
              {t('money.card.currentBalance')}
            </Text>
          </View>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 4 }}>
            <Text style={{ fontSize: 20, fontFamily: getFont('black', isRTL), color: currentBalance >= 0 ? COLORS.success : COLORS.destructive, lineHeight: 24 }}>
              {fmt(currentBalance)}
            </Text>
            <Text style={{ fontSize: 9, fontFamily: getFont('medium', isRTL), color: `${COLORS.primary[200]}55`, marginBottom: 2 }}>
              {currency}
            </Text>
          </View>
        </View>

         

        {/* Stats grid */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', backgroundColor: `${COLORS.primary[900]}55`, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: `${COLORS.primary[700]}55`, overflow: 'hidden' }}>
          {statsItems.map((item, i) => (
            <View key={item.key} style={{ flex: 1, padding: SPACING[3], borderEndWidth: i < statsItems.length - 1 ? 1 : 0, borderEndColor: `${COLORS.primary[700]}44`, alignItems: 'center' }}>
              <item.icon size={12} color={item.accent} strokeWidth={2.2} />
              <Text style={{ fontSize: 8, fontFamily: getFont('semiBold', isRTL), color: `${COLORS.primary[200]}66`, marginTop: 4, marginBottom: 3, textTransform: 'uppercase', letterSpacing: 0.5 }} numberOfLines={1}>{item.label}</Text>
              <Text style={{ fontSize: 12, fontFamily: getFont('black', isRTL), color: item.accent, lineHeight: 14 }} numberOfLines={1}>{item.value}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   Shared sub-components
════════════════════════════════════════════════════════════════════════════ */
function TotalBanner({ total, currency, label, Icon, gradColors, delay, isRTL }) {
  return (
    <Animated.View entering={FadeInDown.delay(delay || 0).duration(350)}>
      <LinearGradient colors={gradColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: RADIUS.xl, padding: SPACING[4], overflow: 'hidden' }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
          <View style={{ width: 44, height: 44, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', borderWidth: 1.3, borderColor: 'rgba(255,255,255,0.4)', shadowColor: COLORS.primary[900], shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 2, height: 3 }, elevation: 5 }}>
            <Icon size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 9, fontFamily: getFont('black', isRTL), color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 3 }}>{label}</Text>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 5 }}>
              <Text style={{ fontSize: 26, fontFamily: getFont('black', isRTL), color: '#fff', lineHeight: 30 }}>{fmt(total)}</Text>
              <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: 'rgba(255,255,255,0.5)', marginBottom: 2 }}>{currency}</Text>
            </View>
          </View>
          <ArrowUpRight size={20} color="rgba(255,255,255,0.3)" />
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

function EmptyState({ Icon, title, subtitle, isRTL }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: SPACING[8], paddingHorizontal: SPACING[6] }}>
      <View style={{ width: 56, height: 56, ...neuRaisedStyle(COLORS.primary[50], 0.7, RADIUS.lg), alignItems: 'center', justifyContent: 'center', marginBottom: SPACING[3] }}>
        <Icon size={24} color={COLORS.primary[300]} />
      </View>
      <Text style={{ fontSize: 14, fontFamily: getFont('semiBold', isRTL || false), color: '#64748b', marginBottom: 4 }}>{title}</Text>
      {subtitle && <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL || false), color: '#94a3b8', textAlign: 'center' }}>{subtitle}</Text>}
    </View>
  );
}

function Card({ children, style }) {
  return (
    <View style={[{ overflow: 'hidden', ...neuRaisedStyle(NEU_BG, 0.9, RADIUS.xl) }, style]}>
      {children}
    </View>
  );
}

function CardHeader({ title, Icon, action, isRTL }) {
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING[4], borderBottomWidth: 1, borderBottomColor: 'rgba(100,116,139,0.13)' }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2] }}>
        {Icon && (
          <LinearGradient colors={[COLORS.primary[600], COLORS.secondary[500]]} style={{ width: 26, height: 26, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={13} color="#fff" />
          </LinearGradient>
        )}
        <Text style={{ fontSize: 15, fontFamily: getFont('semiBold', isRTL), color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
      </View>
      {action}
    </View>
  );
}

function ProgressBar({ value, color = 'primary', height = 5 }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(300, withTiming(Math.min(value, 100) / 100, { duration: 800 }));
  }, [value]);
  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const barColor = color === 'green' ? COLORS.success : color === 'amber' ? COLORS.warning : color === 'red' ? COLORS.destructive : COLORS.primary[500];
  return (
    <View style={{ height, backgroundColor: 'rgba(100,116,139,0.16)', borderRadius: height / 2, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: height / 2, backgroundColor: barColor }, barStyle]} />
    </View>
  );
}

function ListRow({ icon: Icon, iconBg, iconColor, primary, secondary, right, onEdit, onDelete, isRTL, isPending }) {
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', padding: SPACING[4], borderBottomWidth: 1, borderBottomColor: 'rgba(100,116,139,0.10)', position: 'relative' }}>
      {isPending && (
        <View style={{ position: 'absolute', top: 6, end: 6 }}>
          <AlertCircle size={10} color={COLORS.warning} strokeWidth={2.5} />
        </View>
      )}
      <View style={{ width: 36, height: 36, ...neuRaisedStyle(iconBg || COLORS.primary[50], 0.55, RADIUS.md), alignItems: 'center', justifyContent: 'center', marginEnd: SPACING[3], flexShrink: 0 }}>
        <Icon size={15} color={iconColor || COLORS.primary[500]} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, fontFamily: getFont('semiBold', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }}>{primary}</Text>
        {secondary ? <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>{secondary}</Text> : null}
      </View>
      {right ? <View style={{ marginStart: SPACING[3] }}>{right}</View> : null}
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, marginStart: SPACING[2] }}>
        {onEdit && (
          <TouchableOpacity onPress={onEdit} style={{ width: 32, height: 32, ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.md), alignItems: 'center', justifyContent: 'center' }}>
            <Edit2 size={13} color="#64748b" />
          </TouchableOpacity>
        )}
        {onDelete && (
          <TouchableOpacity onPress={onDelete} style={{ width: 32, height: 32, ...neuRaisedStyle('#fff1f2', 0.55, RADIUS.md), alignItems: 'center', justifyContent: 'center' }}>
            <Trash2 size={13} color="#f43f5e" />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

function Badge({ children, color = 'default', isRTL }) {
  const styles = {
    default: { bg: 'rgba(255,255,255,0.1)', text: 'rgba(255,255,255,0.7)', border: 'rgba(255,255,255,0.15)' },
    primary: { bg: COLORS.primary[50],  text: COLORS.primary[600], border: COLORS.primary[200] },
    green:   { bg: '#ecfdf5', text: '#065f46', border: '#a7f3d0' },
    red:     { bg: '#fff1f2', text: '#9f1239', border: '#fecdd3' },
    amber:   { bg: '#fffbeb', text: '#92400e', border: '#fde68a' },
    muted:   { bg: '#f8fafc', text: '#64748b', border: '#e2e8f0' },
  };
  const s = styles[color] || styles.default;
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: s.bg, borderWidth: 1, borderColor: s.border }}>
      <Text style={{ fontSize: 10, fontFamily: getFont('semiBold', isRTL), color: s.text }}>{children}</Text>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   Tab content components
════════════════════════════════════════════════════════════════════════════ */
function IncomeTab({ data, t, isRTL, onEdit, onDelete, pendingIds }) {
  const total = data.reduce((s, i) => s + Number(i.amount || 0), 0);
  if (!data.length) return <Card><EmptyState isRTL={isRTL} Icon={TrendingUp} title={t('money.states.noIncome')} subtitle={t('money.states.addFirst')} /></Card>;
  return (
    <View style={{ gap: SPACING[3] }}>
      <TotalBanner isRTL={isRTL} total={total} currency={t('money.common.currency')} label={t('money.income.total')} Icon={TrendingUp} gradColors={[COLORS.secondary[700], COLORS.secondary[500], COLORS.success + 'DD']} delay={0} />
      <Card>
        {data.map(item => (
          <ListRow
            key={item.id}
            icon={Building2} iconBg="#ecfdf5" iconColor="#10b981"
            primary={item.source}
            secondary={`${fmtDate(item.date, isRTL)}${item.date > today ? ` · ⏳` : ''}`}
            isPending={pendingIds.has(item.id)}
            right={
              <View style={{ justifyContent: isRTL ? 'flex-start' : 'flex-end', flexDirection : "row" , flexWrap : "nowrap" , gap: 4 }}>
                <Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: '#10b981' }}>+{fmt(item.amount)}</Text>
                {item.date > today && (
                  <Badge color="amber" isRTL={isRTL}>{t('money.future')}</Badge>
                )}
                {item.recurring && <Badge color="primary" isRTL={isRTL}>{item.recurrenceType || 'monthly'}</Badge>}
              </View>
            }
            onEdit={() => onEdit(item, 'income')}
            onDelete={() => onDelete(item.id, 'income')}
            isRTL={isRTL}
          />
        ))}
      </Card>
    </View>
  );
}

function ExpensesTab({ data, t, isRTL, onEdit, onDelete, pendingIds }) {
  const total = data.reduce((s, i) => s + Number(i.amount || 0), 0);
  if (!data.length) return <Card><EmptyState isRTL={isRTL} Icon={Receipt} title={t('money.states.noExpenses')} subtitle={t('money.states.addFirst')} /></Card>;
  return (
    <View style={{ gap: SPACING[3] }}>
      <TotalBanner isRTL={isRTL} total={total} currency={t('money.common.currency')} label={t('money.expenses.total')} Icon={TrendingDown} gradColors={['#9f1239', '#e11d48', '#f43f5e']} delay={0} />
      <Card>
        {data.map(item => (
          <ListRow
            key={item.id}
            icon={Receipt} iconBg="#fff1f2" iconColor="#f43f5e"
            primary={item.description}
            secondary={fmtDate(item.date, isRTL)}
            isPending={pendingIds.has(item.id)}
            right={
              <View style={{ alignItems: isRTL ? 'flex-start' : 'flex-end', gap: 4 }}>
                <Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: '#f43f5e' }}>-{fmt(item.amount)}</Text>
                {item.recurring && <Badge color="red" isRTL={isRTL}>{item.recurrenceType || 'monthly'}</Badge>}
              </View>
            }
            onEdit={() => onEdit(item, 'expense')}
            onDelete={() => onDelete(item.id, 'expense')}
            isRTL={isRTL}
          />
        ))}
      </Card>
    </View>
  );
}

/* CommitmentsTab — single type (no filter chips) */
function CommitmentsTab({ data, t, isRTL, onToggle, togglingId, onEdit, onDelete, pendingIds }) {
  const paid  = data.filter(i => i.status === 'paid').reduce((s, i) => s + Number(i.amount || 0), 0);
  const total = data.reduce((s, i) => s + Number(i.amount || 0), 0);
  const pct   = total > 0 ? Math.round((paid / total) * 100) : 0;

  if (!data.length) return <Card><EmptyState isRTL={isRTL} Icon={Lock} title={t('money.states.noCommitments')} subtitle={t('money.states.addFirst')} /></Card>;

  return (
    <View style={{ gap: SPACING[3] }}>
      <LinearGradient colors={[COLORS.primary[800], COLORS.primary[700], COLORS.secondary[600]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: RADIUS.xl, padding: SPACING[4] }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING[3] }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
            <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' }}>
              <Lock size={18} color="#fff" />
            </View>
            <View>
              <Text style={{ fontSize: 9, fontFamily: getFont('black', isRTL), color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: 0.8 }}>
                {t('money.commitments.title')}
              </Text>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 5, marginTop: 2 }}>
                <Text style={{ fontSize: 22, fontFamily: getFont('black', isRTL), color: '#fff', lineHeight: 26 }}>{fmt(total)}</Text>
                <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: 'rgba(255,255,255,0.4)', marginBottom: 2 }}>{t('money.common.currency')}</Text>
              </View>
            </View>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: 8, fontFamily: getFont('black', isRTL), color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 3 }}>{t('money.commitments.paid')}</Text>
            <Text style={{ fontSize: 22, fontFamily: getFont('black', isRTL), color: COLORS.success, lineHeight: 26 }}>{pct}%</Text>
          </View>
        </View>
        <ProgressBar value={pct} color={pct < 50 ? 'amber' : 'green'} height={6} />
      </LinearGradient>

      <Card>
        {data.map(item => {
          const isPaid = item.status === 'paid';
          return (
            <ListRow
              key={item.id}
              icon={Lock}
              iconBg={isPaid ? '#ecfdf5' : COLORS.primary[50]}
              iconColor={isPaid ? '#10b981' : COLORS.primary[500]}
              primary={item.name}
              secondary={fmtDate(item.dueDate, isRTL)}
              isPending={pendingIds.has(item.id)}
              right={
                <View style={{ alignItems: isRTL ? 'flex-start' : 'flex-end', gap: 6 }}>
                  <Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: COLORS.primary[600] }}>{fmt(item.amount)}</Text>
                  <TouchableOpacity
                    onPress={() => onToggle(item.id)}
                    disabled={togglingId === item.id}
                    style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.md, backgroundColor: isPaid ? '#ecfdf5' : '#fffbeb' }}
                  >
                    <Text style={{ fontSize: 10, fontFamily: getFont('bold', isRTL), color: isPaid ? '#10b981' : '#d97706' }}>
                      {togglingId === item.id ? '...' : isPaid ? `✓ ${t('money.commitments.markedPaid')}` : t('money.commitments.markAsPaid')}
                    </Text>
                  </TouchableOpacity>
                </View>
              }
              onEdit={() => onEdit(item, 'commitment')}
              onDelete={() => onDelete(item.id, 'commitment')}
              isRTL={isRTL}
            />
          );
        })}
      </Card>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   ZakatTab — redesigned header consistent with other tabs, improved UI
════════════════════════════════════════════════════════════════════════════ */
const ZAKAT_BASE_OPTIONS = ['net', 'total', 'custom'];

function ZakatTab({ incTotal, expTotal, log, t, isRTL, onDelete, pendingIds }) {
  const [baseMode, setBaseMode] = useState('net');
  const [custom,   setCustom]   = useState('');
  const [pct,      setPct]      = useState(10);
  const [pctInput, setPctInput] = useState('10');
  const [dropOpen, setDropOpen] = useState(false);

  const base = baseMode === 'net'    ? Math.max(incTotal - expTotal, 0)
             : baseMode === 'total'  ? incTotal
             : Number(custom || 0);

  const due  = Math.round((base * pct) / 100);
  const paid = log.reduce((s, i) => s + Number(i.amount || 0), 0);
  const rem  = Math.max(due - paid, 0);
  const prog = due > 0 ? Math.min(100, Math.round((paid / due) * 100)) : 0;

  // Nisab threshold ≈ 85g gold × 55.5 USD/g (illustrative)
  const nisab = base >= 85 * 55.5;

  const baseLabels = {
    net:    t('money.zakat.baseNet'),
    total:  t('money.zakat.baseTotal'),
    custom: t('money.zakat.baseCustom'),
  };

  const handlePctChange = (v) => {
    setPctInput(v);
    const n = parseFloat(v);
    if (!isNaN(n) && n >= 0 && n <= 100) setPct(n);
  };

  return (
    <View style={{ gap: SPACING[3] }}>
      {/* ── Header card — consistent with other tab headers ── */}
      <TotalBanner
        isRTL={isRTL}
        total={due}
        currency={t('money.common.currency')}
        label={t('money.zakat.totalDue')}
        Icon={Landmark}
        gradColors={['#064e3b', '#065f46', '#059669']}
        delay={0}
      />

      {/* ── Zakat summary card ── */}
      <Card>
        <CardHeader title={t('money.zakat.title')} Icon={Landmark} isRTL={isRTL}
          action={
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: nisab ? '#ecfdf5' : '#f8fafc', borderWidth: 1, borderColor: nisab ? '#a7f3d0' : '#e2e8f0' }}>
              <Text style={{ fontSize: 9, fontFamily: getFont('bold', isRTL), color: nisab ? '#059669' : '#94a3b8' }}>
                {nisab ? t('money.zakat.reachedNisab') : t('money.zakat.notReachedNisab')}
              </Text>
            </View>
          }
        />
        <View style={{ padding: SPACING[4], gap: SPACING[3] }}>
          {/* Progress ring row */}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[4] }}>
            <View style={{ width: 72, height: 72, borderRadius: RADIUS.full, borderWidth: 5, borderColor: '#34d399', backgroundColor: NEU_BG, alignItems: 'center', justifyContent: 'center', flexShrink: 0, shadowColor: '#059669', shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 3, height: 4 }, elevation: 6 }}>
              <Text style={{ fontSize: 16, fontFamily: getFont('black', isRTL), color: '#059669', lineHeight: 20 }}>{prog}%</Text>
              <Text style={{ fontSize: 7, fontFamily: getFont('bold', isRTL), color: '#6ee7b7', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                {t('money.zakat.paid')}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              {[
                { l: t('money.zakat.due'),      v: due,  color: COLORS.primary[700], bg: COLORS.primary[50],  border: COLORS.primary[100] },
                { l: t('money.zakat.paid'),      v: paid, color: '#059669',           bg: '#ecfdf5',           border: '#a7f3d0'            },
                { l: t('money.zakat.remaining'), v: rem,  color: rem > 0 ? '#d97706' : '#059669', bg: rem > 0 ? '#fffbeb' : '#ecfdf5', border: rem > 0 ? '#fde68a' : '#a7f3d0' },
              ].map((s, i) => (
                <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING[3], paddingVertical: 7, borderRadius: RADIUS.md, backgroundColor: s.bg, borderWidth: 1, borderColor: s.border }}>
                  <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: '#64748b' }}>{s.l}</Text>
                  <Text style={{ fontSize: 13, fontFamily: getFont('black', isRTL), color: s.color }}>
                    {fmt(s.v)} <Text style={{ fontSize: 8, color: '#94a3b8' }}>{t('money.common.currency')}</Text>
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <ProgressBar value={prog} color="green" height={6} />
        </View>
      </Card>

      {/* ── Calculator settings ── */}
      <Card>
        <CardHeader title={t('money.zakat.calculationBase')} Icon={Calculator} isRTL={isRTL} />
        <View style={{ padding: SPACING[4], gap: SPACING[4] }}>

          {/* Calculate based on — dropdown */}
          <View>
            <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: '#64748b', marginBottom: 8, textAlign: isRTL ? 'right' : 'left' }}>
              {t('money.zakat.calculateBasedOn')}
            </Text>
            <TouchableOpacity
              onPress={() => setDropOpen(o => !o)}
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between',
                paddingHorizontal: SPACING[3], paddingVertical: 14,
                ...neuRaisedStyle(dropOpen ? COLORS.primary[50] : NEU_BG, 0.6, RADIUS.md),
                ...(dropOpen ? { borderColor: COLORS.primary[400] } : null),
              }}
            >
              <Text style={{ fontSize: 14, fontFamily: getFont('medium', isRTL), color: '#1e293b' }}>
                {baseLabels[baseMode]}
              </Text>
              <ChevronDown size={16} color={dropOpen ? COLORS.primary[500] : '#94a3b8'} strokeWidth={2} style={{ transform: [{ rotate: dropOpen ? '180deg' : '0deg' }] }} />
            </TouchableOpacity>

            {dropOpen && (
              <Animated.View entering={FadeInDown.duration(180)} style={{ marginTop: 4, overflow: 'hidden', ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.md) }}>
                {ZAKAT_BASE_OPTIONS.map((opt, i) => {
                  const isActive = baseMode === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      onPress={() => { setBaseMode(opt); setDropOpen(false); }}
                      style={{
                        flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between',
                        paddingHorizontal: SPACING[3], paddingVertical: 14,
                        borderBottomWidth: i < ZAKAT_BASE_OPTIONS.length - 1 ? 1 : 0, borderBottomColor: 'rgba(100,116,139,0.12)',
                        backgroundColor: isActive ? COLORS.primary[50] : 'transparent',
                      }}
                    >
                      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
                        <View style={{ width: 8, height: 8, borderRadius: RADIUS.full, backgroundColor: isActive ? COLORS.primary[500] : '#cbd5e1' }} />
                        <View>
                          <Text style={{ fontSize: 13, fontFamily: getFont(isActive ? 'semiBold' : 'medium', isRTL), color: isActive ? COLORS.primary[700] : '#334155' }}>
                            {baseLabels[opt]}
                          </Text>
                          <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: '#94a3b8', marginTop: 2 }}>
                            {opt === 'custom' ? (custom ? fmt(Number(custom)) : '–') : fmt(opt === 'net' ? Math.max(incTotal - expTotal, 0) : incTotal)} {t('money.common.currency')}
                          </Text>
                        </View>
                      </View>
                      {isActive && <Check size={14} color={COLORS.primary[500]} strokeWidth={2.5} />}
                    </TouchableOpacity>
                  );
                })}
              </Animated.View>
            )}

            {baseMode === 'custom' && (
              <Animated.View entering={FadeInDown.duration(180)} style={{ marginTop: 8 }}>
                <TextInput
                  style={{ height: 48, paddingHorizontal: SPACING[3], fontSize: 14, fontFamily: getFont('medium', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left', ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.md) }}
                  value={custom}
                  onChangeText={setCustom}
                  placeholder={t('money.zakat.customBasePlaceholder')}
                  placeholderTextColor="#94a3b8"
                  keyboardType="decimal-pad"
                />
              </Animated.View>
            )}
          </View>

          {/* Zakat percentage input */}
          <View>
            <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: '#64748b', marginBottom: 8, textAlign: isRTL ? 'right' : 'left' }}>
              {t('money.zakat.percentage')}
            </Text>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
              <View style={{ flex: 1, position: 'relative' }}>
                <TextInput
                  style={{ height: 48, paddingHorizontal: SPACING[3], paddingEnd: 36, fontSize: 14, fontFamily: getFont('medium', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left', ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.md) }}
                  value={pctInput}
                  onChangeText={handlePctChange}
                  keyboardType="decimal-pad"
                  placeholder="10"
                  placeholderTextColor="#94a3b8"
                />
                <View style={{ position: 'absolute', end: 12, top: 0, bottom: 0, justifyContent: 'center' }}>
                  <Percent size={14} color="#94a3b8" strokeWidth={2} />
                </View>
              </View>
              {/* Quick-select buttons */}
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 }}>
                {[2.5, 5, 10].map(v => (
                  <TouchableOpacity
                    key={v}
                    onPress={() => { setPct(v); setPctInput(String(v)); }}
                    style={{
                      paddingHorizontal: 10, paddingVertical: 10,
                      ...(pct === v
                        ? {
                            borderRadius: RADIUS.md, backgroundColor: COLORS.primary[600],
                            borderWidth: 1, borderColor: COLORS.primary[600],
                            shadowColor: COLORS.primary[700], shadowOpacity: 0.35,
                            shadowRadius: 7, shadowOffset: { width: 2, height: 4 }, elevation: 6,
                          }
                        : neuRaisedStyle(NEU_BG, 0.55, RADIUS.md)),
                    }}
                  >
                    <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: pct === v ? '#fff' : '#475569' }}>{v}%</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Live result */}
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACING[3], padding: SPACING[3], ...neuRaisedStyle('#ecfdf5', 0.6, RADIUS.md) }}>
              <Text style={{ fontSize: 12, fontFamily: getFont('semiBold', isRTL), color: '#065f46' }}>
                {pct}% × {fmt(base)} =
              </Text>
              <Text style={{ fontSize: 16, fontFamily: getFont('black', isRTL), color: '#059669' }}>
                {fmt(due)} {t('money.common.currency')}
              </Text>
            </View>
          </View>
        </View>
      </Card>

      {/* ── Payment log ── */}
      <Card>
        <CardHeader
          title={t('money.zakat.logTitle')} Icon={Heart} isRTL={isRTL}
          action={
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0' }}>
              <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: '#059669' }}>{log.length}</Text>
            </View>
          }
        />
        {log.length > 0
          ? log.map(item => (
            <ListRow
              key={item.id}
              icon={Heart} iconBg="#ecfdf5" iconColor="#10b981"
              primary={item.description}
              secondary={fmtDate(item.date, isRTL)}
              isPending={pendingIds.has(item.id)}
              right={<Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: '#10b981' }}>+{fmt(item.amount)}</Text>}
              onDelete={() => onDelete(item.id)}
              isRTL={isRTL}
            />
          ))
          : <EmptyState isRTL={isRTL} Icon={Heart} title={t('money.states.noZakat')} />
        }
      </Card>
    </View>
  );
}

function ExpectedTab({ data, t, isRTL, onEdit, onDelete, pendingIds }) {
  const total = data.reduce((s, i) => s + Number(i.amount || 0), 0);
  return (
    <View style={{ gap: SPACING[3] }}>
      <TotalBanner isRTL={isRTL} total={total} currency={t('money.common.currency')} label={t('money.expected.totalLabel')} Icon={Star} gradColors={['#92400e', '#d97706', '#fbbf24']} delay={0} />
      {data.length > 0 ? (
        <Card>
          {data.map(item => (
            <ListRow
              key={item.id}
              icon={Star} iconBg="#fffbeb" iconColor="#f59e0b"
              primary={item.description}
              secondary={`${fmtDate(item.expectedDate, isRTL)}${item.notes ? ` · ${item.notes}` : ''}`}
              isPending={pendingIds.has(item.id)}
              right={<Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: '#f59e0b' }}>+{fmt(item.amount)}</Text>}
              onEdit={() => onEdit(item)}
              onDelete={() => onDelete(item.id)}
              isRTL={isRTL}
            />
          ))}
        </Card>
      ) : (
        <Card><EmptyState isRTL={isRTL} Icon={Star} title={t('money.expected.emptyTitle')} subtitle={t('money.expected.emptySubtitle')} /></Card>
      )}
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   AddFormSheet  — commitment type removed (single type, no switcher)
════════════════════════════════════════════════════════════════════════════ */
function AddFormSheet({ visible, onClose, onSave, saving, initialData, t, isRTL }) {
  const { width: winW } = useWindowDimensions();
  const isEdit = !!initialData;
  const [form, setForm] = useState({
    type: 'income', source: '', desc: '', amount: '',
    date: today, zakatDesc: '', recurring: false,
    recurrenceType: 'monthly',
  });
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

  useEffect(() => {
    if (visible) {
      setForm({
        type:           initialData?._formType     || 'income',
        source:         initialData?.source         || '',
        desc:           initialData?.description    || initialData?.name || '',
        amount:         String(initialData?.amount  || ''),
        date:           initialData?.date           || initialData?.dueDate || today,
        zakatDesc:      initialData?.description    || '',
        recurring:      initialData?.recurring      || false,
        recurrenceType: initialData?.recurrenceType || 'monthly',
      });
    }
  }, [visible, initialData]);

  const handleSave = () => {
    if (!form.amount || (!form.source?.trim() && !form.desc?.trim() && !form.zakatDesc?.trim())) return;
    onSave(form);
  };

  const types = [
    { v: 'income',     l: t('money.form.types.income'),     Icon: TrendingUp,   activeColor: '#10b981', activeBg: '#ecfdf5', activeBorder: '#a7f3d0' },
    { v: 'expense',    l: t('money.form.types.expense'),    Icon: TrendingDown,  activeColor: '#f43f5e', activeBg: '#fff1f2', activeBorder: '#fecdd3' },
    { v: 'commitment', l: t('money.form.types.commitment'), Icon: Lock,         activeColor: COLORS.primary[600], activeBg: COLORS.primary[50], activeBorder: COLORS.primary[200] },
    { v: 'zakat',      l: t('money.form.types.zakat'),      Icon: Heart,        activeColor: '#f59e0b', activeBg: '#fffbeb', activeBorder: '#fde68a' },
  ];

  const inputStyle = {
    height: 48, paddingHorizontal: SPACING[3],
    fontSize: 14, fontFamily: getFont('medium', isRTL),
    color: '#1e293b',
    textAlign: isRTL ? 'right' : 'left',
    ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.md),
  };
  const labelStyle = { fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: '#64748b', marginBottom: 6, textAlign: isRTL ? 'right' : 'left' };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={isEdit ? t('money.form.editTitle') : t('money.form.addTitle')} isRTL={isRTL}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={{ padding: SPACING[5], gap: SPACING[4] }}>
          {/* Type selector — only shown when adding new */}
          {!isEdit && (
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 10 }}>
              {types.map(({ v, l, Icon, activeColor, activeBg, activeBorder }) => {
                const on = form.type === v;
                return (
                  <TouchableOpacity
                    key={v} onPress={() => set('type', v)}
                    style={{
                      width: (winW - SPACING[5] * 2 - 10) / 2,
                      flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2],
                      padding: SPACING[3],
                      ...neuRaisedStyle(on ? activeBg : NEU_BG, on ? 0.85 : 0.55, RADIUS.md),
                      ...(on ? { borderWidth: 2, borderColor: activeBorder } : null),
                    }}>
                    <View style={{ width: 32, height: 32, borderRadius: RADIUS.md, backgroundColor: on ? activeColor : '#dbe2ec', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon size={14} color={on ? '#fff' : '#94a3b8'} />
                    </View>
                    <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: on ? activeColor : '#475569', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>{l}</Text>
                    {on && <Check size={12} color={activeColor} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Source / description fields */}
          {form.type === 'income' && (
            <View>
              <Text style={labelStyle}>{t('money.form.placeholders.source')}</Text>
              <TextInput style={inputStyle} value={form.source} onChangeText={v => set('source', v)} placeholder={t('money.form.placeholders.source')} placeholderTextColor="#94a3b8" />
            </View>
          )}
          {(form.type === 'expense' || form.type === 'commitment') && (
            <View>
              <Text style={labelStyle}>{t('money.form.placeholders.description')}</Text>
              <TextInput style={inputStyle} value={form.desc} onChangeText={v => set('desc', v)} placeholder={t('money.form.placeholders.description')} placeholderTextColor="#94a3b8" />
            </View>
          )}
          {form.type === 'zakat' && (
            <View>
              <Text style={labelStyle}>{t('money.form.placeholders.zakatDescription')}</Text>
              <TextInput style={inputStyle} value={form.zakatDesc} onChangeText={v => set('zakatDesc', v)} placeholder={t('money.form.placeholders.zakatDescription')} placeholderTextColor="#94a3b8" />
            </View>
          )}

          {/* Amount + Date */}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={labelStyle}>{t('money.form.placeholders.amount')}</Text>
              <TextInput style={inputStyle} value={form.amount} onChangeText={v => set('amount', v)} placeholder="0" placeholderTextColor="#94a3b8" keyboardType="decimal-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={labelStyle}>{t('money.table.date')}</Text>
              <TextInput style={inputStyle} value={form.date} onChangeText={v => set('date', v)} placeholder="YYYY-MM-DD" placeholderTextColor="#94a3b8" />
            </View>
          </View>

          {/* Future date warning for income */}
          {form.type === 'income' && form.date > today && (
            <Animated.View entering={FadeInDown.duration(200)} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, padding: SPACING[3], ...neuRaisedStyle('#fffbeb', 0.6, RADIUS.md) }}>
              <AlertCircle size={13} color="#f59e0b" strokeWidth={2.5} />
              <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: '#92400e', flex: 1 }}>
                {t('money.form.futureDateWarning')}
              </Text>
            </Animated.View>
          )}

          {/* Recurring toggle — not for zakat */}
          {form.type !== 'zakat' && (
            <View style={{ padding: SPACING[3], flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', ...neuRaisedStyle(NEU_BG, 0.6, RADIUS.md) }}>
              <Text style={{ fontSize: 14, fontFamily: getFont('medium', isRTL), color: '#334155' }}>
                {t('money.form.recurringQuestion')}
              </Text>
              <Switch
                value={form.recurring}
                onValueChange={v => set('recurring', v)}
                trackColor={{ false: '#e2e8f0', true: COLORS.primary[400] }}
                thumbColor={form.recurring ? COLORS.primary[600] : '#94a3b8'}
              />
            </View>
          )}

          {/* Action buttons */}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10, paddingTop: SPACING[2], paddingBottom: SPACING[4] }}>
            <TouchableOpacity onPress={onClose} style={{ flex: 1, height: 52, ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.md), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 15, fontFamily: getFont('bold', isRTL), color: '#64748b' }}>{t('money.common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSave} disabled={saving} activeOpacity={0.85} style={{ flex: 1.5, borderRadius: RADIUS.md, overflow: 'hidden', shadowColor: COLORS.primary[700], shadowOpacity: 0.4, shadowRadius: 9, shadowOffset: { width: 3, height: 5 }, elevation: 8 }}>
              <LinearGradient colors={[COLORS.primary[600], COLORS.secondary[500]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 52, alignItems: 'center', justifyContent: 'center', flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
                {saving ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Check size={18} color="#fff" />
                    <Text style={{ fontSize: 15, fontFamily: getFont('bold', isRTL), color: '#fff' }}>{t('money.common.save')}</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

function NotificationsSheet({ visible, onClose, notifs, onMarkRead, t, isRTL }) {
  const typeStyle = {
    warn:  { bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
    ok:    { bg: '#ecfdf5', border: '#a7f3d0', text: '#065f46' },
    alert: { bg: '#fff1f2', border: '#fecdd3', text: '#9f1239' },
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('money.notifications.title')} isRTL={isRTL}>
      <View style={{ padding: SPACING[4], gap: SPACING[2] }}>
        {notifs.length === 0
          ? <EmptyState isRTL={isRTL} Icon={Bell} title={t('money.notifications.empty')} />
          : notifs.map(item => {
            const s = typeStyle[item.type] || typeStyle.warn;
            return (
              <TouchableOpacity
                key={item.id} onPress={() => onMarkRead(item.id)}
                style={{ padding: SPACING[4], ...neuRaisedStyle(s.bg, 0.65, RADIUS.md), opacity: item.isRead ? 0.55 : 1 }}
              >
                <Text style={{ fontSize: 13, fontFamily: getFont('semiBold', isRTL), color: s.text, marginBottom: 3, textAlign: isRTL ? 'right' : 'left' }}>{item.text}</Text>
                <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: s.text, opacity: 0.6, textAlign: isRTL ? 'right' : 'left' }}>{item.timeLabel || t('money.notifications.new')}</Text>
              </TouchableOpacity>
            );
          })
        }
        <View style={{ height: SPACING[4] }} />
      </View>
    </BottomSheet>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MAIN SCREEN
════════════════════════════════════════════════════════════════════════════ */
export default function MoneyScreen() {
  const { t, isRTL } = useTranslation();

  const [tab,        setTab]        = useState('income');
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving,     setSaving]     = useState(false);
  const [toggling,   setToggling]   = useState(null);
  const [addOpen,    setAddOpen]    = useState(false);
  const [editData,   setEditData]   = useState(null);
  const [notifOpen,  setNotifOpen]  = useState(false);

  const [dash,     setDash]     = useState(null);
  const [income,   setIncome]   = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [commits,  setCommits]  = useState([]);
  const [zakat,    setZakat]    = useState([]);
  const [expected, setExpected] = useState([]);
  const [notifs,   setNotifs]   = useState([]);

  const [pendingChanges, setPendingChanges] = useState([]);
  const [isOnline,       setIsOnline]       = useState(true);

  /* ── Connectivity ── */
  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => setIsOnline(!!state.isConnected));
    return () => unsub();
  }, []);

  useEffect(() => { loadPending().then(p => setPendingChanges(p)); }, []);

  useEffect(() => {
    if (!isOnline) return;
    (async () => {
      const pending = await loadPending();
      if (!pending.length) return;
      const synced = [];
      for (const c of pending) {
        try {
          if (c.type === 'delete') {
            if (c.entity === 'income')     await moneyApi.deleteIncome(c.id);
            if (c.entity === 'expense')    await moneyApi.deleteExpense(c.id);
            if (c.entity === 'commitment') await moneyApi.deleteCommitment(c.id);
            if (c.entity === 'zakat')      await moneyApi.deleteZakat(c.id);
            if (c.entity === 'expected')   await moneyApi.deleteExpected(c.id);
          }
          if (c.type === 'toggle') await moneyApi.toggleCommitmentStatus(c.id);
          synced.push(c.pendingId);
        } catch {}
      }
      const remaining = pending.filter(p => !synced.includes(p.pendingId));
      setPendingChanges(remaining);
      await savePending(remaining);
    })();
  }, [isOnline]);

  const addPending = useCallback(async (change) => {
    const c = { ...change, pendingId: `p_${Date.now()}` };
    setPendingChanges(prev => {
      const next = [...prev, c];
      savePending(next);
      return next;
    });
  }, []);

  const pendingIds = useMemo(() => new Set(pendingChanges.map(c => c.id).filter(Boolean)), [pendingChanges]);

  /* ── Load all data ── */
  const loadAll = useCallback(async (force = false) => {
    try {
      if (force) await invalidateMoneyCache();
      const [d, i, e, c, z, n, ex] = await Promise.all([
        moneyApi.getDashboard('today'),
        moneyApi.getIncome(),
        moneyApi.getExpenses(),
        moneyApi.getCommitments(),
        moneyApi.getZakat(),
        moneyApi.getNotifications(),
        moneyApi.getExpected().catch(() => ({ data: [] })),
      ]);
      setDash(d.data       || null);
      setIncome(i.data     || []);
      setExpenses(e.data   || []);
      setCommits(c.data    || []);
      setZakat(z.data      || []);
      setNotifs(n.data     || []);
      setExpected(ex.data  || []);
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const onRefresh = useCallback(() => { setRefreshing(true); loadAll(true); }, [loadAll]);

  /* ════════════════════════════════════════════════════════════════════════
     CURRENT BALANCE CALCULATION
     Rule: only include income entries whose date <= today.
     Future-dated income is excluded from current balance.
     Formula: currentIncome - expenses - paidCommitments - zakatPaid
  ════════════════════════════════════════════════════════════════════════ */
  const currentBalance = useMemo(() => {
    // Only income on or before today
    const currentIncome = income
      .filter(i => isDateOnOrBefore(i.date, today) && i.isActive !== false)
      .reduce((s, i) => s + Number(i.amount || 0), 0);

    // All expenses (expenses are dated, include only up to today for strictness)
    const currentExpenses = expenses
      .filter(e => isDateOnOrBefore(e.date, today) && e.isActive !== false)
      .reduce((s, e) => s + Number(e.amount || 0), 0);

    // Only PAID commitments due on or before today
    const currentCommitments = commits
      .filter(c => c.status === 'paid' && isDateOnOrBefore(c.dueDate, today))
      .reduce((s, c) => s + Number(c.amount || 0), 0);

    // Zakat paid on or before today
    const currentZakat = zakat
      .filter(z => isDateOnOrBefore(z.date, today))
      .reduce((s, z) => s + Number(z.amount || 0), 0);

    return currentIncome - currentExpenses - currentCommitments - currentZakat;
  }, [income, expenses, commits, zakat]);

  /* ── Dashboard stats (from backend, mode=today) ── */
  const stats    = dash?.stats || {};
  const balance  = Number(stats.balance           || 0);
  const incT     = Number(stats.totalIncome        || 0);
  const expT     = Number(stats.totalExpenses      || 0);
  const totalCom = Number(stats.totalCommitments   || 0);
  const totalRem = incT + Number(stats.totalExpected || 0) - expT - totalCom;

  // Spend rate = (expenses + commitments) / income * 100
  // Only meaningful if income > 0
  const spendRate = incT > 0 ? Math.min(Math.round(((expT + totalCom) / incT) * 100), 999) : 0;
  const unread    = notifs.filter(i => !i.isRead).length;

  const tabs = useMemo(() => [
    { id: 'income',   l: t('money.tabs.income'),      I: TrendingUp,  n: income.length   },
    { id: 'expenses', l: t('money.tabs.expenses'),    I: TrendingDown,n: expenses.length  },
    { id: 'commits',  l: t('money.tabs.commitments'), I: Lock,        n: commits.length   },
    { id: 'zakat',    l: t('money.tabs.zakat'),       I: Landmark,    n: zakat.length     },
    { id: 'expected', l: t('money.tabs.expected'),    I: Star,        n: expected.length  },
  ], [t, income.length, expenses.length, commits.length, zakat.length, expected.length]);

  /* ── Save handler ── */
  const handleSave = async (form) => {
    setSaving(true);
    try {
      if (form.type === 'income') {
        const p = { source: form.source, amount: +form.amount, date: form.date, recurring: form.recurring, recurrenceType: form.recurrenceType };
        if (editData) {
          const prev = [...income];
          setIncome(inc => inc.map(i => i.id === editData.id ? { ...i, ...p } : i));
          try { await moneyApi.updateIncome(editData.id, p); } catch { setIncome(prev); }
        } else {
          const tmp = { id: `tmp_${Date.now()}`, ...p };
          setIncome(inc => [tmp, ...inc]);
          try {
            const { data } = await moneyApi.createIncome(p);
            setIncome(inc => inc.map(i => i.id === tmp.id ? (data?.data ?? data) : i));
          } catch { setIncome(inc => inc.filter(i => i.id !== tmp.id)); }
        }
        setTab('income');
      } else if (form.type === 'expense') {
        const p = { description: form.desc, amount: +form.amount, date: form.date, recurring: form.recurring, recurrenceType: form.recurrenceType };
        if (editData) {
          const prev = [...expenses];
          setExpenses(ex => ex.map(i => i.id === editData.id ? { ...i, ...p } : i));
          try { await moneyApi.updateExpense(editData.id, p); } catch { setExpenses(prev); }
        } else {
          const tmp = { id: `tmp_${Date.now()}`, ...p };
          setExpenses(ex => [tmp, ...ex]);
          try {
            const { data } = await moneyApi.createExpense(p);
            setExpenses(ex => ex.map(i => i.id === tmp.id ? (data?.data ?? data) : i));
          } catch { setExpenses(ex => ex.filter(i => i.id !== tmp.id)); }
        }
        setTab('expenses');
      } else if (form.type === 'commitment') {
        // Single type — always 'التزام' (no user-facing type switcher)
        const p = { name: form.desc, amount: +form.amount, dueDate: form.date, type: 'التزام', status: editData?.status || 'pending', recurring: form.recurring, recurrenceType: form.recurrenceType };
        if (editData) {
          const prev = [...commits];
          setCommits(c => c.map(i => i.id === editData.id ? { ...i, ...p } : i));
          try { await moneyApi.updateCommitment(editData.id, p); } catch { setCommits(prev); }
        } else {
          const tmp = { id: `tmp_${Date.now()}`, ...p };
          setCommits(c => [tmp, ...c]);
          try {
            const { data } = await moneyApi.createCommitment(p);
            setCommits(c => c.map(i => i.id === tmp.id ? (data?.data ?? data) : i));
          } catch { setCommits(c => c.filter(i => i.id !== tmp.id)); }
        }
        setTab('commits');
      } else if (form.type === 'zakat') {
        const p = { description: form.zakatDesc, amount: +form.amount, date: form.date };
        const tmp = { id: `tmp_${Date.now()}`, ...p };
        setZakat(z => [tmp, ...z]);
        try {
          const { data } = await moneyApi.createZakat(p);
          setZakat(z => z.map(i => i.id === tmp.id ? (data?.data ?? data) : i));
        } catch { setZakat(z => z.filter(i => i.id !== tmp.id)); }
        setTab('zakat');
      } else if (form.type === 'expected') {
        const p = { description: form.desc, amount: +form.amount, expectedDate: form.date, notes: '' };
        if (editData) {
          const prev = [...expected];
          setExpected(ex => ex.map(i => i.id === editData.id ? { ...i, ...p } : i));
          try { await moneyApi.updateExpected(editData.id, p); } catch { setExpected(prev); }
        } else {
          const tmp = { id: `tmp_${Date.now()}`, ...p };
          setExpected(ex => [tmp, ...ex]);
          try {
            const { data } = await moneyApi.createExpected(p);
            setExpected(ex => ex.map(i => i.id === tmp.id ? (data?.data ?? data) : i));
          } catch { setExpected(ex => ex.filter(i => i.id !== tmp.id)); }
        }
        setTab('expected');
      }
      setAddOpen(false);
      setEditData(null);
      loadAll(true);
    } catch {}
    finally { setSaving(false); }
  };

  /* ── Delete ── */
  const handleDelete = useCallback((id, type) => {
    Alert.alert('', t('money.common.deleteConfirm'), [
      { text: t('money.common.cancel'), style: 'cancel' },
      {
        text: t('money.common.delete'), style: 'destructive',
        onPress: async () => {
          if (type === 'income') {
            const prev = [...income]; setIncome(inc => inc.filter(i => i.id !== id));
            try { await moneyApi.deleteIncome(id); } catch { setIncome(prev); addPending({ type: 'delete', entity: 'income', id }); }
          } else if (type === 'expense') {
            const prev = [...expenses]; setExpenses(ex => ex.filter(i => i.id !== id));
            try { await moneyApi.deleteExpense(id); } catch { setExpenses(prev); addPending({ type: 'delete', entity: 'expense', id }); }
          } else if (type === 'commitment') {
            const prev = [...commits]; setCommits(c => c.filter(i => i.id !== id));
            try { await moneyApi.deleteCommitment(id); } catch { setCommits(prev); addPending({ type: 'delete', entity: 'commitment', id }); }
          } else if (type === 'zakat') {
            const prev = [...zakat]; setZakat(z => z.filter(i => i.id !== id));
            try { await moneyApi.deleteZakat(id); } catch { setZakat(prev); addPending({ type: 'delete', entity: 'zakat', id }); }
          } else if (type === 'expected') {
            const prev = [...expected]; setExpected(ex => ex.filter(i => i.id !== id));
            try { await moneyApi.deleteExpected(id); } catch { setExpected(prev); addPending({ type: 'delete', entity: 'expected', id }); }
          }
          loadAll(true);
        },
      },
    ]);
  }, [income, expenses, commits, zakat, expected, addPending, loadAll, t]);

  const handleEdit = useCallback((item, type) => {
    setEditData({ ...item, _formType: type });
    setAddOpen(true);
  }, []);

  const handleToggleCommitment = useCallback(async (id) => {
    setToggling(id);
    const prev    = [...commits];
    const updated = commits.map(c => c.id === id ? { ...c, status: c.status === 'paid' ? 'pending' : 'paid' } : c);
    setCommits(updated);
    try {
      await moneyApi.toggleCommitmentStatus(id);
      loadAll(true);
    } catch {
      setCommits(prev);
      addPending({ type: 'toggle', entity: 'commitment', id });
    } finally { setToggling(null); }
  }, [commits, addPending, loadAll]);

  const anyOpen = addOpen || notifOpen;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        decelerationRate="normal"
        scrollEventThrottle={16}
        bounces={Platform.OS === 'ios'}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary[500]} />}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        {/* ══════════════════════════════════════════════════════════════════
            HEADER GRADIENT
        ══════════════════════════════════════════════════════════════════ */}
        <LinearGradient
          colors={[COLORS.primary[900], COLORS.primary[800], COLORS.primary[700], COLORS.secondary[700]]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{
            paddingTop: SPACING[4], paddingBottom: SPACING[1],
            margin: 5, borderRadius: RADIUS['2xl'], overflow: 'hidden',
            borderWidth: 1.5,
            borderTopColor: 'rgba(255,255,255,0.34)',
            borderStartColor: 'rgba(255,255,255,0.24)',
            borderBottomColor: 'rgba(8,20,80,0.5)',
            borderEndColor: 'rgba(8,20,80,0.4)',
            shadowColor: COLORS.primary[900],
            shadowOpacity: 0.45, shadowRadius: 14,
            shadowOffset: { width: 5, height: 7 }, elevation: 12,
          }}
        >
          {/* Title row */}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: SPACING[4], marginBottom: SPACING[4] }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
              <Wallet size={18} color={`${COLORS.primary[200]}AA`} strokeWidth={2} />
              <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL), color: `${COLORS.primary[200]}77`, letterSpacing: 1.2, textTransform: 'uppercase' }}>
                {t('money.header.subtitle')}
              </Text>
            </View>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => setNotifOpen(true)}
                style={{
                  width: 38, height: 38, borderRadius: RADIUS.md,
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  borderWidth: 1.3,
                  borderTopColor: 'rgba(255,255,255,0.45)',
                  borderStartColor: 'rgba(255,255,255,0.35)',
                  borderBottomColor: 'rgba(8,20,80,0.4)',
                  borderEndColor: 'rgba(8,20,80,0.3)',
                  shadowColor: COLORS.primary[900], shadowOpacity: 0.35,
                  shadowRadius: 6, shadowOffset: { width: 2, height: 3 }, elevation: 5,
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Bell size={15} color="#fff" />
                {unread > 0 && (
                  <View style={{ position: 'absolute', top: -4, end: -4, width: 16, height: 16, borderRadius: RADIUS.full, backgroundColor: COLORS.destructive, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: COLORS.primary[800] }}>
                    <Text style={{ fontSize: 8, fontFamily: getFont('black', isRTL), color: '#fff' }}>{unread}</Text>
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setEditData(null); setAddOpen(true); }}
                style={{
                  width: 38, height: 38, borderRadius: RADIUS.md,
                  backgroundColor: '#fff',
                  borderWidth: 1.3,
                  borderTopColor: 'rgba(255,255,255,0.95)',
                  borderStartColor: 'rgba(255,255,255,0.85)',
                  borderBottomColor: 'rgba(8,20,80,0.22)',
                  borderEndColor: 'rgba(8,20,80,0.18)',
                  shadowColor: COLORS.primary[900], shadowOpacity: 0.4,
                  shadowRadius: 8, shadowOffset: { width: 3, height: 4 }, elevation: 8,
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Plus size={16} color={COLORS.primary[700]} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Premium card */}
          <View style={{ paddingHorizontal: SPACING[4], marginBottom: SPACING[4] }}>
            {loading
              ? <SkeletonBox style={{ height: 240, borderRadius: RADIUS['2xl'] }} />
              : <PremiumCard
                  balance={balance}
                  currentBalance={currentBalance}
                  income={incT}
                  expenses={expT}
                  commitments={totalCom}
                  remaining={totalRem}
                  currency={t('money.common.currency')}
                  spendRate={spendRate}
                  t={t}
                  isRTL={isRTL}
                />
            }
          </View>

          {/* Tab bar — unified HeaderTabs */}
          <HeaderTabs
            tabs={tabs.map(({ id, l, I, n }) => ({ key: id, label: l, Icon: I, count: n }))}
            active={tab}
            onChange={setTab}
            isRTL={isRTL}
          />
        </LinearGradient>

        {/* ══════════════════════════════════════════════════════════════════
            TAB CONTENT
        ══════════════════════════════════════════════════════════════════ */}
        <View style={{ padding: SPACING[4] }}>
          <PendingBanner count={pendingChanges.length} isRTL={isRTL} t={t} />

          {loading ? (
            <View style={{ gap: SPACING[3] }}>
              <View style={{ height: 76, ...neuRaisedStyle('#dde4ee', 0.7, RADIUS.xl) }} />
              <View style={{ ...neuRaisedStyle(NEU_BG, 0.8, RADIUS.xl), overflow: 'hidden' }}>
                {[0, 1, 2].map(i => (
                  <View
                    key={i}
                    style={{
                      flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center',
                      padding: SPACING[4], gap: SPACING[3],
                      borderBottomWidth: i < 2 ? 1 : 0, borderBottomColor: 'rgba(100,116,139,0.10)',
                    }}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: RADIUS.md, backgroundColor: '#dde4ee' }} />
                    <View style={{ flex: 1, gap: 7, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
                      <View style={{ height: 12, width: '55%', borderRadius: RADIUS.full, backgroundColor: '#dde4ee' }} />
                      <View style={{ height: 9, width: '35%', borderRadius: RADIUS.full, backgroundColor: '#e6ebf3' }} />
                    </View>
                    <View style={{ width: 58, height: 16, borderRadius: RADIUS.full, backgroundColor: '#dde4ee' }} />
                  </View>
                ))}
              </View>
            </View>
          ) : tab === 'income' ? (
            <IncomeTab data={income} t={t} isRTL={isRTL} onEdit={handleEdit} onDelete={handleDelete} pendingIds={pendingIds} />
          ) : tab === 'expenses' ? (
            <ExpensesTab data={expenses} t={t} isRTL={isRTL} onEdit={handleEdit} onDelete={handleDelete} pendingIds={pendingIds} />
          ) : tab === 'commits' ? (
            <CommitmentsTab data={commits} t={t} isRTL={isRTL} onToggle={handleToggleCommitment} togglingId={toggling} onEdit={handleEdit} onDelete={handleDelete} pendingIds={pendingIds} />
          ) : tab === 'zakat' ? (
            <ZakatTab
              incTotal={incT} expTotal={expT} log={zakat}
              t={t} isRTL={isRTL} pendingIds={pendingIds}
              onDelete={async id => {
                const prev = [...zakat];
                setZakat(z => z.filter(i => i.id !== id));
                try { await moneyApi.deleteZakat(id); loadAll(true); }
                catch { setZakat(prev); addPending({ type: 'delete', entity: 'zakat', id }); }
              }}
            />
          ) : (
            <ExpectedTab
              data={expected} t={t} isRTL={isRTL} pendingIds={pendingIds}
              onEdit={item => { setEditData({ ...item, _formType: 'expected' }); setAddOpen(true); }}
              onDelete={async id => {
                const prev = [...expected];
                setExpected(ex => ex.filter(i => i.id !== id));
                try { await moneyApi.deleteExpected(id); loadAll(true); }
                catch { setExpected(prev); addPending({ type: 'delete', entity: 'expected', id }); }
              }}
            />
          )}
        </View>
      </ScrollView>

      {/* ── Sheets ── */}
      <AddFormSheet
        visible={addOpen}
        onClose={() => { setAddOpen(false); setEditData(null); }}
        onSave={handleSave}
        saving={saving}
        initialData={editData}
        t={t}
        isRTL={isRTL}
      />

      <NotificationsSheet
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifs={notifs}
        onMarkRead={async id => {
          setNotifs(prev => prev.map(i => i.id === id ? { ...i, isRead: true } : i));
          try { await moneyApi.markNotificationRead(id); } catch {}
        }}
        t={t}
        isRTL={isRTL}
      />
    </SafeAreaView>
  );
}