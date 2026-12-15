import React, { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from 'react';
import {
  View,
  TouchableOpacity,
  Animated,
  Dimensions,
  Pressable,
  Text,
  StyleSheet,
  Image,
  Platform,
  Easing,
  StatusBar,
  AppState,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useGlobal } from '../components/atoms/GlobalProvider.jsx';
import CacheManager from '../helpers/cacheManager';
import { reportTarget } from '../helpers/weeklyReportForm';
import NotificationService from '../helpers/NotificationService';
import { acquireChatSocket, releaseChatSocket } from '../helpers/chatSocket';
import { sessionTeardown } from '../helpers/sessionTeardown';
import { saveUser } from './workouts/useUser';
import { NotificationProviderState, useNotificationsState } from '../context/NotificationContext';
import { SPACING, getFont } from '../helpers/theme';
import { NeuRaised, NEU_BG, NEU_DARK, NEU_PAGE } from '../helpers/NeuRaised';
import { useTenantTheme, withAlpha } from '../context/TenantThemeContext';
import { useTranslation } from '../helpers/i18n';
import { Menu, X, BarChart2, ChefHat, Bell, UserCircle, LogOut, Dumbbell, MessageCircle, CalendarDays, UtensilsCrossed, Mail, Globe, ClipboardList, Settings, Calculator } from 'lucide-react-native';
 
import MyWorkoutsScreen from './workouts/MyWorkoutsScreen';
import MyNutritionScreen from './nutrition/MyNutritionScreen';
import ChatScreen from './chat/ChatScreen';
import CalculatorScreen from './calculator/CalorieCalculatorScreen';
import RecipesScreen from './recipes/RecipesScreen';
import StatsScreen from './dashboard/StatsScreen';
import NotificationSettingsScreen from './notification/NotificationSettingsScreen.jsx';
import ProfileScreen from './profile/ProfileScreen';
import WeeklyReportScreen from './report/WeeklyReportScreen.jsx';

import apiClient from '../helpers/apiClient';
import { router } from 'expo-router';
import WorkspaceScreen from './workspace/WorkspaceScreen';
import RemindersScreen from './reminders/remindersScreen.jsx';
import NotificationScreen from './notification/NotificationScreen.jsx';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width: SW } = Dimensions.get('window');

// ── Layout constants ──────────────────────────────────────────────────────────
const BAR_H = 60;
const BAR_W = Math.min(SW - 20, 350);
const FAB_SZ = 58;
const TAB_ICO_SZ = 44;
const TAB_GLYPH = 20;
const ITEM_SZ = 48;
const ITEM_GLYPH = 20;
const RADIAL_R = 136;
const LIFT = 156;
const CLOSE_TOT_MS = 480;
const HEADER_W = Math.min(SW * 0.9, 380);

const BAR_HIDE_MS = 160;
const BAR_SHOW_DELAY = 200;
const BAR_SHOW_MS = 280;

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_IN = Easing.bezier(0.55, 0, 1, 0.45);

const USER_CACHE_KEY = 'current_user';
const USER_CACHE_TTL = 15 * 60 * 1000;

// ── Brand palette context (from tenant branding — never hardcode in UI) ───────
const BrandCtx = createContext(null);

function useBrand() {
  const ctx = useContext(BrandCtx);
  const { palette } = useTenantTheme();
  return ctx || palette;
}

function getTabGradients(b) {
  return {
    MyWorkouts: [b.primary, b.primaryDark],
    Chat: [b.secondary, b.primary],
    Workspace: [b.primary, b.secondary],
    MyNutrition: [b.primaryDark, b.primary],
  };
}

function getRadialItems(t, b) {
  const items = [
    { key: 'notifications', Icon: Mail, label: t('nav.notifications'), tint: b.info || b.primary },
    { key: 'ChatSettings', Icon: Settings, label: t('nav.notifSettings') || t('nav.chatSettings'), tint: b.muted || b.primary300 },
    { key: 'calculator', Icon: Calculator, label: t('nav.calculator'), tint: b.secondary },
    { key: 'MyProfile', Icon: UserCircle, label: t('nav.profile'), tint: b.secondary },
    { key: 'MyStats', Icon: BarChart2, label: t('nav.myStats'), tint: b.primary },
    { key: 'WeeklyReport', Icon: ClipboardList, label: t('nav.weeklyReport'), tint: b.primaryDark },
    { key: 'MyRecipes', Icon: ChefHat, label: t('nav.recipes'), tint: b.warning },
    { key: 'MyReminders', Icon: Bell, label: t('nav.reminders'), tint: b.warning },
  ];
  const step = 360 / items.length;
  return items.map((item, i) => ({ ...item, angleDeg: -90 + i * step }));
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

// ── Sidebar context ───────────────────────────────────────────────────────────
const SidebarCtx = createContext({ openSidebar: () => {}, closeSidebar: () => {} });
export function useSidebar() {
  return useContext(SidebarCtx);
}

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

// ── UnreadBubble ──────────────────────────────────────────────────────────────
function UnreadBubble({ count }) {
  const b = useBrand();
  const n = Math.max(0, Number(count) || 0);
  const scale = useRef(new Animated.Value(n > 0 ? 1 : 0)).current;
  const prev = useRef(n);

  useEffect(() => {
    if (n > 0 && prev.current <= 0) {
      scale.setValue(0.2);
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 14 }).start();
    } else if (n <= 0) {
      Animated.spring(scale, { toValue: 0, useNativeDriver: true, speed: 28, bounciness: 0 }).start();
    } else if (n !== prev.current) {
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.35, useNativeDriver: true, speed: 32, bounciness: 0 }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 10 }),
      ]).start();
    }
    prev.current = n;
  }, [n, scale]);

  if (n <= 0) return null;

  return (
    <Animated.View
      pointerEvents='none'
      style={[
        S.badge,
        {
          transform: [{ scale }],
          backgroundColor: b.danger || '#ef4444',
          borderColor: b.surface || '#fff',
          shadowColor: b.danger || '#ef4444',
        },
      ]}>
      <Text style={[S.badgeText, { color: b.onPrimary || '#fff' }]}>{n > 99 ? '99+' : String(n)}</Text>
    </Animated.View>
  );
}

// ── BarTab ────────────────────────────────────────────────────────────────────
function BarTab({ tabKey, Icon, isActive, onPress, unread = 0, label }) {
  const b = useBrand();
  const sc = useRef(new Animated.Value(1)).current;
  const lift = useRef(new Animated.Value(isActive ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(lift, { toValue: isActive ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 6 }).start();
  }, [isActive, lift]);

  const ty = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  const a11yLabel = unread > 0 ? `${label || tabKey}, ${unread}` : label || tabKey;

  return (
    <TouchableOpacity
      onPress={onPress}
      onPressIn={() => Animated.spring(sc, { toValue: 0.86, useNativeDriver: true, speed: 100 }).start()}
      onPressOut={() => Animated.spring(sc, { toValue: 1, useNativeDriver: true, speed: 60 }).start()}
      activeOpacity={1}
      style={S.barTab}
      accessibilityRole="tab"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ selected: isActive }}
    >
      <Animated.View style={[S.barTabInner, { transform: [{ scale: sc }, { translateY: ty }] }]}>
        <View style={{ position: 'relative', overflow: 'visible' }}>
          <View
            style={[
              S.tabBubble,
              {
                backgroundColor: isActive ? b.primary : NEU_BG,
                shadowColor: isActive ? b.primary : NEU_DARK,
                shadowOpacity: isActive ? 0.5 : 0.42,
                shadowRadius: isActive ? 10 : 7,
                shadowOffset: { width: 4, height: isActive ? 6 : 4 },
                elevation: isActive ? 10 : 7,
                borderWidth: 1.3,
                borderTopColor: isActive ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.95)',
                borderStartColor: isActive ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.85)',
                borderBottomColor: isActive ? 'rgba(15,48,120,0.35)' : 'rgba(100,116,139,0.22)',
                borderEndColor: isActive ? 'rgba(15,48,120,0.25)' : 'rgba(100,116,139,0.18)',
              },
            ]}>
            <Icon size={TAB_GLYPH} strokeWidth={isActive ? 2.3 : 1.9} color={isActive ? b.onPrimary : b.muted || b.primary300} />
          </View>
          <View style={{ position: 'absolute', top: -5, right: -5, zIndex: 99, elevation: 12 }}>
            <UnreadBubble count={unread} />
          </View>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
}

// ── MenuUserHeader (neumorphic profile card) ──────────────────────────────────
function MenuUserHeader({ isOpen, user, isRTL, t, onLogout, onLangSwitch, locale, bottomOffset }) {
  const b = useBrand();
  const cardY = useRef(new Animated.Value(36)).current;
  const cardO = useRef(new Animated.Value(0)).current;
  const cardSc = useRef(new Animated.Value(0.88)).current;
  const avaSc = useRef(new Animated.Value(0.4)).current;
  const avaRot = useRef(new Animated.Value(0)).current;
  const rowO = useRef(new Animated.Value(0)).current;
  const rowY = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    if (isOpen) {
      Animated.parallel([
        Animated.timing(cardO, { toValue: 1, duration: 280, easing: EASE_OUT, useNativeDriver: true, delay: 60 }),
        Animated.spring(cardY, { toValue: 0, useNativeDriver: true, speed: 12, bounciness: 7, delay: 60 }),
        Animated.spring(cardSc, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 6, delay: 60 }),
        Animated.spring(avaSc, { toValue: 1, useNativeDriver: true, speed: 11, bounciness: 12, delay: 160 }),
        Animated.timing(avaRot, { toValue: 1, duration: 420, easing: EASE_OUT, useNativeDriver: true, delay: 140 }),
        Animated.timing(rowO, { toValue: 1, duration: 260, easing: EASE_OUT, useNativeDriver: true, delay: 240 }),
        Animated.spring(rowY, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 5, delay: 240 }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(rowO, { toValue: 0, duration: 100, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(rowY, { toValue: 10, duration: 120, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(cardO, { toValue: 0, duration: 180, easing: EASE_IN, useNativeDriver: true, delay: 30 }),
        Animated.timing(cardY, { toValue: 24, duration: 200, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(cardSc, { toValue: 0.9, duration: 200, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(avaSc, { toValue: 0.45, duration: 140, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(avaRot, { toValue: 0, duration: 140, useNativeDriver: true }),
      ]).start();
    }
  }, [isOpen]);

  const name = user?.name || t('nav.profile');
  const email = user?.email || '';
  const initials = name
    ? name
        .split(' ')
        .map(n => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U';
  const langLabel = locale === 'ar' ? 'EN' : 'عربي';
  const avaSpin = avaRot.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '0deg'] });

  const rowDir = isRTL ? 'row-reverse' : 'row';
  const cardBg = NEU_BG;

  return (
    <Animated.View
      pointerEvents={isOpen ? 'auto' : 'none'}
      style={[
        S.menuHeader,
        {
          zIndex: 1005,
          bottom: bottomOffset,
          opacity: cardO,
          transform: [{ translateY: cardY }, { scale: cardSc }],
          backgroundColor: cardBg,
          shadowColor: NEU_DARK,
          shadowOpacity: 0.45,
          shadowRadius: 20,
          shadowOffset: { width: 8, height: 10 },
          elevation: 16,
          borderRadius: b.radius?.card || 26,
          borderWidth: 1.5,
          borderTopColor: 'rgba(255,255,255,0.95)',
          borderStartColor: 'rgba(255,255,255,0.85)',
          borderBottomColor: 'rgba(100,116,139,0.22)',
          borderEndColor: 'rgba(100,116,139,0.18)',
        },
      ]}
    >
      <View style={[S.menuHeaderTop, { flexDirection: rowDir, gap: 14 }]}>
        <Animated.View
          style={[
            S.avatarContainer,
            {
              transform: [{ scale: avaSc }, { rotate: avaSpin }],
              backgroundColor: b.primary,
              shadowColor: b.primary,
              shadowOpacity: 0.45,
              shadowRadius: 12,
              shadowOffset: { width: 4, height: 5 },
              elevation: 10,
            },
          ]}>
          <View style={{ width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {user?.avatar ? (
              <Image source={{ uri: user.avatar }} style={S.avatarImg} />
            ) : (
              <Text style={[S.avatarInitials, { fontFamily: getFont('extraBold', isRTL), color: b.onPrimary }]}>{initials}</Text>
            )}
          </View>
          <View style={[S.onlineDot, { backgroundColor: b.success, borderColor: cardBg }]} />
        </Animated.View>

        <View style={[S.menuHeaderInfo, { alignItems: isRTL ? 'flex-end' : 'flex-start' }]}>
          <Text
            style={[
              S.menuHeaderName,
              {
                fontFamily: getFont('extraBold', isRTL),
                textAlign: isRTL ? 'right' : 'left',
                writingDirection: isRTL ? 'rtl' : 'ltr',
                color: b.text,
              },
            ]}
            numberOfLines={1}>
            {name}
          </Text>
          {email ? (
            <View style={[S.emailRow, { marginTop: 2, flexDirection: rowDir, gap: 5 }]}>
              <Mail size={12} color={b.muted || b.primary300} strokeWidth={2} />
              <Text
                style={[
                  S.menuHeaderEmail,
                  {
                    fontFamily: getFont('regular', isRTL),
                    color: b.textSecondary || b.muted,
                    textAlign: isRTL ? 'right' : 'left',
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  },
                ]}
                numberOfLines={1}>
                {email}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <Animated.View style={[{ opacity: rowO, transform: [{ translateY: rowY }], flexDirection: rowDir, gap: 10, paddingHorizontal: 22, paddingBottom: 18, paddingTop: 4 }]}>
        <TouchableOpacity onPress={onLogout} activeOpacity={0.8} style={{ flex: 1.35 }} accessibilityRole="button" accessibilityLabel={t('nav.logout') || 'Logout'}>
          <NeuRaised bg={cardBg} dark={NEU_DARK} intensity={0.85} style={[S.neuActionPill, { flexDirection: rowDir }]}>
            <LogOut size={14} color={b.danger} strokeWidth={2} />
            <Text style={{ fontSize: 12.5, fontFamily: getFont('bold', isRTL), color: b.danger }} numberOfLines={1}>
              {t('nav.logout')}
            </Text>
          </NeuRaised>
        </TouchableOpacity>
        <TouchableOpacity onPress={onLangSwitch} activeOpacity={0.8} style={{ flex: 0.75 }} accessibilityRole="button" accessibilityLabel={locale === 'ar' ? 'English' : 'العربية'}>
          <NeuRaised bg={cardBg} dark={NEU_DARK} intensity={0.85} style={[S.neuActionPill, { flexDirection: rowDir }]}>
            <Globe size={14} color={b.primary} strokeWidth={2} />
            <Text style={{ fontSize: 12.5, fontFamily: getFont('bold', isRTL), color: b.text }}>{langLabel}</Text>
          </NeuRaised>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
}

// ── RadialItem ────────────────────────────────────────────────────────────────
function RadialItem({ item, isOpen, onPress, index, totalItems, badge = 0 }) {
  const b = useBrand();
  const tint = item.tint || b.primary;
  const prog = useRef(new Animated.Value(0)).current;
  const pressAn = useRef(new Animated.Value(1)).current;
  const labelSc = useRef(new Animated.Value(0.7)).current;

  useEffect(() => {
    if (isOpen) {
      const d = 90 + index * 42;
      Animated.parallel([
        Animated.sequence([
          Animated.delay(d),
          Animated.spring(prog, { toValue: 1, useNativeDriver: true, speed: 11, bounciness: 10 }),
        ]),
        Animated.sequence([
          Animated.delay(d + 70),
          Animated.spring(labelSc, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 6 }),
        ]),
      ]).start();
    } else {
      const d = (totalItems - 1 - index) * 22;
      Animated.parallel([
        Animated.sequence([
          Animated.delay(d),
          Animated.timing(prog, { toValue: 0, duration: 180, easing: EASE_IN, useNativeDriver: true }),
        ]),
        Animated.timing(labelSc, { toValue: 0.7, duration: 100, easing: EASE_IN, useNativeDriver: true, delay: d }),
      ]).start();
    }
  }, [isOpen, index, totalItems]);

  const rad = toRad(item.angleDeg);
  const tx = RADIAL_R * Math.cos(rad);
  const ty = RADIAL_R * Math.sin(rad);

  const translateX = prog.interpolate({ inputRange: [0, 1], outputRange: [0, tx] });
  const translateY = prog.interpolate({ inputRange: [0, 1], outputRange: [0, ty] });
  const scale = prog.interpolate({ inputRange: [0, 0.4, 0.75, 1], outputRange: [0.15, 1.18, 0.96, 1] });
  const opacity = prog.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] });
  const rotate = prog.interpolate({ inputRange: [0, 1], outputRange: ['-70deg', '0deg'] });
  const labelOp = prog.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, 1] });
  const labelY = prog.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <Animated.View pointerEvents={isOpen ? 'auto' : 'none'} style={[S.radialWrap, { opacity, transform: [{ translateX }, { translateY }, { scale }, { rotate }] }]}>
      <Animated.View style={{ transform: [{ scale: pressAn }] }}>
        <TouchableOpacity
          onPress={onPress}
          onPressIn={() => Animated.spring(pressAn, { toValue: 0.88, useNativeDriver: true, speed: 100 }).start()}
          onPressOut={() => Animated.spring(pressAn, { toValue: 1, useNativeDriver: true, speed: 55 }).start()}
          activeOpacity={1}
          accessibilityRole="button"
          accessibilityLabel={badge > 0 ? `${item.label}, ${badge}` : item.label}
          style={[
            S.radialOuter,
            {
              backgroundColor: NEU_BG,
              shadowColor: NEU_DARK,
              shadowOpacity: 0.45,
              shadowRadius: 9,
              shadowOffset: { width: 5, height: 5 },
              elevation: 9,
              borderWidth: 1.3,
              borderTopColor: 'rgba(255,255,255,0.95)',
              borderStartColor: 'rgba(255,255,255,0.85)',
              borderBottomColor: 'rgba(100,116,139,0.22)',
              borderEndColor: 'rgba(100,116,139,0.18)',
            },
          ]}>
          <item.Icon size={ITEM_GLYPH} strokeWidth={2.1} color={tint} />
          {badge > 0 ? (
            <View style={[S.radialBadge, { backgroundColor: b.danger, borderColor: NEU_BG }]}>
              <Text style={[S.radialBadgeText, { color: b.onPrimary }]}>{badge > 99 ? '99+' : String(badge)}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </Animated.View>

      <Animated.View pointerEvents='none' style={[S.labelRow, { opacity: labelOp, transform: [{ translateY: labelY }, { scale: labelSc }] }]}>
        <View
          style={[
            S.labelPill,
            {
              backgroundColor: NEU_BG,
              shadowColor: NEU_DARK,
              shadowOpacity: 0.4,
              shadowRadius: 6,
              shadowOffset: { width: 3, height: 3 },
              elevation: 6,
              borderWidth: 1.2,
              borderTopColor: 'rgba(255,255,255,0.95)',
              borderStartColor: 'rgba(255,255,255,0.85)',
              borderBottomColor: 'rgba(100,116,139,0.2)',
              borderEndColor: 'rgba(100,116,139,0.15)',
            },
          ]}>
          <Text style={[S.labelText, { color: b.text, writingDirection: 'auto' }]} numberOfLines={1}>
            {item.label != null ? String(item.label) : ''}
          </Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

// ── RingDecoration ────────────────────────────────────────────────────────────
function RingDecoration({ isOpen }) {
  const b = useBrand();
  const r1 = useRef(new Animated.Value(0)).current;
  const r2 = useRef(new Animated.Value(0)).current;
  const r3 = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isOpen) {
      Animated.stagger(55, [
        Animated.spring(r1, { toValue: 1, useNativeDriver: true, speed: 7, bounciness: 3 }),
        Animated.spring(r2, { toValue: 1, useNativeDriver: true, speed: 6, bounciness: 2 }),
        Animated.spring(r3, { toValue: 1, useNativeDriver: true, speed: 5, bounciness: 1 }),
      ]).start();
      Animated.timing(spin, { toValue: 1, duration: 900, easing: EASE_OUT, useNativeDriver: true }).start();
    } else {
      Animated.parallel([
        Animated.timing(r1, { toValue: 0, duration: 180, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(r2, { toValue: 0, duration: 160, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(r3, { toValue: 0, duration: 140, easing: EASE_IN, useNativeDriver: true }),
        Animated.timing(spin, { toValue: 0, duration: 160, useNativeDriver: true }),
      ]).start();
    }
  }, [isOpen]);

  const D1 = RADIAL_R * 2 + ITEM_SZ + 8;
  const D2 = D1 + 28;
  const D3 = D2 + 24;
  const rot = spin.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] });

  const mk = (val, D, bw, color, dash) => {
    const sc = val.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] });
    const op = val.interpolate({ inputRange: [0, 1], outputRange: [0, dash ? 0.42 : 0.16] });
    return (
      <Animated.View
        pointerEvents='none'
        style={{
          position: 'absolute',
          width: D,
          height: D,
          borderRadius: D / 2,
          borderWidth: bw,
          borderColor: color,
          borderStyle: dash ? 'dashed' : 'solid',
          opacity: op,
          transform: [{ scale: sc }, { rotate: rot }],
        }}
      />
    );
  };

  return (
    <>
      {mk(r1, D1, 1.5, b.primary200 || b.primary300, true)}
    </>
  );
}

// ── FloatingBar ───────────────────────────────────────────────────────────────
function FloatingBar({ activeTab, onTabPress, onLogout, chatUnread, user }) {
  const b = useBrand();
  const { unreadCount: inboxUnread } = useNotificationsState();
  const insets = useSafeAreaInsets();
  const { t, isRTL, locale, setLocale } = useTranslation();

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const closeRef = useRef(null);
  const pendingNavRef = useRef(null);

  const BAR_TABS = useMemo(
    () => [
      { key: 'MyWorkouts', Icon: Dumbbell, label: t('nav.workouts') },
      { key: 'Chat', Icon: MessageCircle, label: t('nav.chat') },
      { key: 'Workspace', Icon: CalendarDays, label: t('nav.workspace') },
      { key: 'MyNutrition', Icon: UtensilsCrossed, label: t('nav.nutrition') },
    ],
    [locale],
  );

  const RADIAL_ITEMS = useMemo(() => getRadialItems(t, b), [locale, t, b]);

  // Animated values
  const fabLift = useRef(new Animated.Value(0)).current;
  const fabScale = useRef(new Animated.Value(1)).current;
  const fabRot = useRef(new Animated.Value(0)).current;
  const iconSwap = useRef(new Animated.Value(0)).current;
  const bgOp = useRef(new Animated.Value(0)).current;
  const fabGlow = useRef(new Animated.Value(0)).current;
  const fabBorder = useRef(new Animated.Value(0)).current;

  const pillOp = useRef(new Animated.Value(1)).current;
  const pillSc = useRef(new Animated.Value(1)).current;
  const pillTY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    return () => {
      if (closeRef.current) clearTimeout(closeRef.current);
    };
  }, []);

  const hidePill = () => {
    Animated.parallel([
      Animated.timing(pillOp, { toValue: 0, duration: BAR_HIDE_MS, easing: EASE_IN, useNativeDriver: true }),
      Animated.timing(pillSc, { toValue: 0.88, duration: BAR_HIDE_MS + 30, easing: EASE_IN, useNativeDriver: true }),
      Animated.timing(pillTY, { toValue: 14, duration: BAR_HIDE_MS + 30, easing: EASE_IN, useNativeDriver: true }),
    ]).start();
  };

  const showPill = () => {
    Animated.parallel([
      Animated.timing(pillOp, { toValue: 1, duration: BAR_SHOW_MS, easing: EASE_OUT, useNativeDriver: true, delay: BAR_SHOW_DELAY }),
      Animated.spring(pillSc, { toValue: 1, useNativeDriver: true, speed: 13, bounciness: 6, delay: BAR_SHOW_DELAY }),
      Animated.spring(pillTY, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 5, delay: BAR_SHOW_DELAY }),
    ]).start();
  };

  const runOpen = () => {
    if (closeRef.current) {
      clearTimeout(closeRef.current);
      closeRef.current = null;
    }
    setOpen(true);
    setActive(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    hidePill();

    Animated.parallel([
      Animated.spring(fabLift, { toValue: 1, useNativeDriver: true, speed: 9, bounciness: 8 }),
      Animated.timing(iconSwap, { toValue: 1, duration: 320, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(bgOp, { toValue: 1, duration: 340, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(fabGlow, { toValue: 1, duration: 380, useNativeDriver: false }),
      Animated.timing(fabBorder, { toValue: 1, duration: 300, easing: EASE_OUT, useNativeDriver: false }),
      Animated.timing(fabRot, { toValue: 1, duration: 340, easing: EASE_OUT, useNativeDriver: true }),
      Animated.sequence([
        Animated.spring(fabScale, { toValue: 1.18, useNativeDriver: true, speed: 20, bounciness: 5 }),
        Animated.spring(fabScale, { toValue: 1.0, useNativeDriver: true, speed: 12, bounciness: 7 }),
      ]),
    ]).start();
  };

  const runClose = useCallback((withHaptic = true, onDone) => {
    if (withHaptic) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOpen(false);

    Animated.parallel([
      Animated.timing(iconSwap, { toValue: 0, duration: 220, easing: EASE_IN, useNativeDriver: true }),
      Animated.timing(fabRot, { toValue: 0, duration: 220, easing: EASE_IN, useNativeDriver: true }),
      Animated.timing(fabGlow, { toValue: 0, duration: 200, useNativeDriver: false }),
      Animated.timing(fabBorder, { toValue: 0, duration: 200, easing: EASE_IN, useNativeDriver: false }),
    ]).start();

    setTimeout(() => {
      Animated.parallel([
        Animated.spring(fabLift, { toValue: 0, useNativeDriver: true, speed: 13, bounciness: 3 }),
        Animated.timing(bgOp, { toValue: 0, duration: 240, easing: EASE_IN, useNativeDriver: true }),
        Animated.spring(fabScale, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 2 }),
      ]).start(() => {
        onDone?.();
      });
    }, 110);

    showPill();

    closeRef.current = setTimeout(() => {
      setActive(false);
      closeRef.current = null;
    }, CLOSE_TOT_MS);
  }, []);

  const handleItemPress = useCallback(
    key => {
      Haptics.selectionAsync().catch(() => {});
      pendingNavRef.current = key;
      runClose(false, () => {
        const target = pendingNavRef.current;
        pendingNavRef.current = null;
        if (target) onTabPress(target);
      });
    },
    [runClose, onTabPress],
  );

  const handleLogout = useCallback(async () => {
    await onLogout?.();
  }, [onLogout]);

  const handleLangSwitch = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    runClose(false);
    // small delay so close animation plays before reload
    setTimeout(() => {
      setLocale(locale === 'ar' ? 'en' : 'ar');
    }, 350);
  }, [locale, setLocale, runClose]);

  // Derived animated values
  const fabTY_val = fabLift.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] });
  const menuOp = iconSwap.interpolate({ inputRange: [0, 0.42, 1], outputRange: [1, 0, 0] });
  const closeOp = iconSwap.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, 1] });
  const menuSc = iconSwap.interpolate({ inputRange: [0, 1], outputRange: [1, 0.05] });
  const closeSc = iconSwap.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] });
  const menuRot = iconSwap.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '135deg'] });
  const closeRot = iconSwap.interpolate({ inputRange: [0, 1], outputRange: ['-135deg', '0deg'] });
  const glowR = fabGlow.interpolate({ inputRange: [0, 1], outputRange: [10, 36] });
  const glowOp = fabGlow.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.72] });

  const bottom = Math.max(insets.bottom, 16);
  const allTabs = isRTL ? BAR_TABS : [...BAR_TABS].reverse();
  // Sit clearly ABOVE the radial arc: FAB lifts by LIFT, then top icon sits at RADIAL_R + label.
  const CARD_BOTTOM = bottom + BAR_H / 2 + LIFT + RADIAL_R + ITEM_SZ + 40;

  return (
    <View>
      <MenuUserHeader
        isOpen={open}
        user={user}
        isRTL={isRTL}
        t={t}
        onLogout={handleLogout}
        onLangSwitch={handleLangSwitch}
        locale={locale}
        bottomOffset={CARD_BOTTOM}
      />

      <Animated.View
        pointerEvents={open ? 'auto' : 'none'}
        onTouchEnd={() => runClose()}
        style={{
          position: 'absolute',
          top: -1000,
          left: -1000,
          right: -1000,
          bottom: -1000,
          opacity: bgOp,
          overflow: 'hidden',
        }}
      >
        <BlurView
          intensity={Platform.OS === 'ios' ? 48 : 70}
          tint='light'
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        />
        <LinearGradient
          colors={['rgba(232,237,245,0.72)', 'rgba(195,205,223,0.55)', 'rgba(238,242,249,0.7)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        />
      </Animated.View>

      <View style={[S.barAnchor, { bottom, opacity: 1 }]}>
        {/* Pill bar */}
        <Animated.View pointerEvents={open ? 'none' : 'box-none'} style={[S.pillWrapper, { opacity: pillOp, transform: [{ scale: pillSc }, { translateY: pillTY }] }]}>
          <View
            style={[
              S.pill,
              {
                backgroundColor: NEU_BG,
                shadowColor: NEU_DARK,
                shadowOpacity: 0.42,
                shadowRadius: 16,
                shadowOffset: { width: 7, height: 9 },
                elevation: 14,
                borderWidth: 1.5,
                borderTopColor: 'rgba(255,255,255,0.95)',
                borderStartColor: 'rgba(255,255,255,0.85)',
                borderBottomColor: 'rgba(100,116,139,0.22)',
                borderEndColor: 'rgba(100,116,139,0.18)',
              },
            ]}>
            <View style={S.pillSide}>
              {allTabs.slice(0, 2).map(tab => (
                <BarTab
                  key={tab.key}
                  tabKey={tab.key}
                  Icon={tab.Icon}
                  label={tab.label}
                  isActive={activeTab === tab.key && !open}
                  unread={tab.key === 'Chat' ? Number(chatUnread) || 0 : 0}
                  onPress={() => {
                    if (!active) onTabPress(tab.key);
                  }}
                />
              ))}
            </View>

            <View style={S.fabSlot} />

            <View style={S.pillSide}>
              {allTabs.slice(2, 4).map(tab => (
                <BarTab
                  key={tab.key}
                  tabKey={tab.key}
                  Icon={tab.Icon}
                  label={tab.label}
                  isActive={activeTab === tab.key && !open}
                  unread={tab.key === 'Chat' ? Number(chatUnread) || 0 : 0}
                  onPress={() => {
                    if (!active) onTabPress(tab.key);
                  }}
                />
              ))}
            </View>
          </View>
        </Animated.View>

        {/* FAB + radial items */}
        <View style={S.fabAnchor}>
          <Animated.View style={[S.fabWrap, { transform: [{ translateY: fabTY_val }, { scale: fabScale }] }]}>
            <RingDecoration isOpen={open} />

            {RADIAL_ITEMS.map((item, i) => (
              <RadialItem
                key={item.key}
                item={item}
                isOpen={open}
                index={i}
                totalItems={RADIAL_ITEMS.length}
                badge={item.key === 'notifications' ? inboxUnread : 0}
                onPress={() => handleItemPress(item.key)}
              />
            ))}

            {/* Glow ring */}
            <Animated.View style={[S.fabGlowRing, { opacity: glowOp, shadowRadius: glowR, shadowColor: b.primary }]} />

            {/* FAB button */}
            <Animated.View
              style={[
                S.fab,
                {
                  backgroundColor: b.primary,
                  borderWidth: 0,
                  shadowColor: b.primary,
                  shadowOpacity: 0.5,
                  shadowRadius: 14,
                  shadowOffset: { width: 5, height: 7 },
                  elevation: 14,
                },
              ]}>
              <Pressable
                onPress={open ? () => runClose() : runOpen}
                style={S.fabPressable}
                accessibilityRole="button"
                accessibilityLabel={open ? t('nav.closeMenu') || 'Close menu' : t('nav.openMenu') || 'Open menu'}
                accessibilityState={{ expanded: open }}
              >
                <Animated.View style={[S.icoLayer, { opacity: menuOp, transform: [{ scale: menuSc }, { rotate: menuRot }] }]}>
                  <Menu size={20} strokeWidth={2.4} color={b.onPrimary} />
                </Animated.View>
                <Animated.View style={[S.icoLayer, { opacity: closeOp, transform: [{ scale: closeSc }, { rotate: closeRot }] }]}>
                  <X size={20} strokeWidth={2.6} color={b.onPrimary} />
                </Animated.View>
              </Pressable>
            </Animated.View>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

// ── useGlobalChatUnread ───────────────────────────────────────────────────────
function useGlobalChatUnread({ activeTab, setChatUnread }) {
  const socketRef = useRef(null);
  const timerRef = useRef(null);
  const pollRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const res = await apiClient.get('/chat/unread');
      const overview = res?.data?.data ?? res?.data ?? res;
      const total = Number(overview?.totalUnread ?? 0);
      if (Number.isFinite(total)) setChatUnread(Math.max(0, total));
    } catch {}
  }, [setChatUnread]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const s = await acquireChatSocket();
        if (!mounted) {
          if (s) releaseChatSocket();
          return;
        }
        if (!s) {
          await refresh();
          return;
        }
        await refresh();

        const debounced = () => {
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => refresh(), 150);
        };

        const onConnect = () => refresh();
        s.on('connect', onConnect);
        s.on('new_message', debounced);
        s.on('conversation_updated', debounced);
        s.on('messages_read', debounced);
        socketRef.current = s;
        socketRef.current._navCleanup = () => {
          s.off('connect', onConnect);
          s.off('new_message', debounced);
          s.off('conversation_updated', debounced);
          s.off('messages_read', debounced);
        };
      } catch {}
    })();

    // Keep badge fresh even if a socket event is missed.
    pollRef.current = setInterval(() => refresh(), 20000);

    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });

    return () => {
      mounted = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (pollRef.current) clearInterval(pollRef.current);
      try {
        appSub?.remove?.();
      } catch {}
      try {
        socketRef.current?._navCleanup?.();
      } catch {}
      socketRef.current = null;
      releaseChatSocket();
    };
  }, [refresh]);

  useEffect(() => {
    // Refresh when leaving Chat so the nav badge matches server unread.
    if (activeTab !== 'Chat') refresh();
    else refresh();
  }, [activeTab, refresh]);

  return { refreshUnread: refresh };
}

// ── MainLayout ────────────────────────────────────────────────────────────────
function MainLayout() {
  const { palette, refreshBranding } = useTenantTheme();
  const [activeTab, setActiveTab] = useState('MyWorkouts');
  const [settingsInitialTab, setSettingsInitialTab] = useState('chat');
  const [settingsBackTo, setSettingsBackTo] = useState('Chat');
  const { isFloatingBarVisible, setIsFloatingBarVisible } = useGlobal();

  const [chatUnread, setChatUnread] = useState(0);
  const [currentUser, setCurrentUser] = useState(null);
  const { refreshUnread } = useGlobalChatUnread({ activeTab, setChatUnread });
  const insets = useSafeAreaInsets();
  const topPad = insets.top || (Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0);
  const bottomPad = isFloatingBarVisible ? Math.max(insets.bottom, 16) + BAR_H + 10 : 0;
  // Match screen body fill (NEU_PAGE) so status bar + bottom nav chrome don't show a different color.
  const bodyBg = NEU_PAGE;

  const [workspaceInitialTab, setWorkspaceInitialTab] = useState('calendar');
  const visitedTabsRef = useRef(new Set(['MyWorkouts']));
  const navHistoryRef = useRef([]);
  const prevTabRef = useRef('MyWorkouts');
  const navigatingBackRef = useRef(false);

  const goBackTab = useCallback(() => {
    while (navHistoryRef.current.length > 0) {
      const prev = navHistoryRef.current.pop();
      if (prev && prev !== activeTab) {
        navigatingBackRef.current = true;
        setActiveTab(prev);
        return true;
      }
    }
    if (activeTab !== 'MyWorkouts') {
      navigatingBackRef.current = true;
      setActiveTab('MyWorkouts');
      return true;
    }
    return false;
  }, [activeTab]);

  // Record tab changes so the Android hardware back button can restore the previous screen.
  useEffect(() => {
    if (prevTabRef.current === activeTab) return;
    if (!navigatingBackRef.current) {
      navHistoryRef.current.push(prevTabRef.current);
      if (navHistoryRef.current.length > 24) navHistoryRef.current.shift();
    }
    navigatingBackRef.current = false;
    prevTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const onHardwareBack = () => goBackTab();
    const sub = BackHandler.addEventListener('hardwareBackPress', onHardwareBack);
    return () => sub.remove();
  }, [goBackTab]);

  const openNotificationSettings = useCallback((tab = 'chat', backTo = 'Chat') => {
    setSettingsInitialTab(tab);
    setSettingsBackTo(backTo);
    setActiveTab('ChatSettings');
  }, []);

  const [reportRequest, setReportRequest] = useState(null);
  const handleNotificationNavigate = useCallback(target => {
    if (!target?.screen || target.screen === 'Wallet') return;
    if (target.workspaceTab) setWorkspaceInitialTab(target.workspaceTab);
    if (target.report) setReportRequest(target.report);
    setActiveTab(target.screen);
  }, []);

  useEffect(() => {
    visitedTabsRef.current.add(activeTab);
  }, [activeTab]);

  // Ensure active tab is marked visited during render (avoids race with useEffect)
  if (!visitedTabsRef.current.has(activeTab)) {
    visitedTabsRef.current.add(activeTab);
  }

  // Stale-while-revalidate for current user + refresh branding after login
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const tenantRaw = await AsyncStorage.getItem('@so7bafit_tenant_branding_v1');
        let tenantId = null;
        try {
          tenantId = tenantRaw ? JSON.parse(tenantRaw)?.tenant?.id : null;
        } catch {}

        const cached = await CacheManager.get(USER_CACHE_KEY);
        if (!cancelled && cached?.data) {
          setCurrentUser(cached.data);
          CacheManager.setScope(tenantId, cached.data?.id);
          await saveUser(cached.data);
        }

        const { data } = await apiClient.get('/auth/me');
        if (cancelled) return;
        if (data) {
          setCurrentUser(data);
          CacheManager.setScope(tenantId, data?.id);
          await saveUser(data);
          await CacheManager.set(USER_CACHE_KEY, data, USER_CACHE_TTL);
        }
        await refreshBranding();
      } catch {
        // keep cached user if network fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshBranding]);

  useEffect(() => {
    (async () => {
      try {
        await NotificationService.init();
        await NotificationService.registerPushTokenWithBackend();
      } catch (e) {
        console.log('Push init/register error:', e);
      }
    })();
  }, []);

  useEffect(() => {
    const unsubChat = NotificationService.onNotificationTap(() => {
      setActiveTab('Chat');
    });
    const unsubCal = NotificationService.onCalendarNotificationTap(() => {
      setWorkspaceInitialTab('calendar');
      setActiveTab('Workspace');
    });
    const unsubRem = NotificationService.onReminderNotificationTap(() => {
      setActiveTab('MyReminders');
    });

    const unsubReport = NotificationService.onWeeklyReportNotificationTap(data => handleNotificationNavigate(reportTarget(data)));

    // Cold-start tap arrives before listeners — consume after handlers register.
    NotificationService.consumeLastNotificationResponse().catch(() => {});

    return () => {
      if (typeof unsubChat === 'function') unsubChat();
      if (typeof unsubCal === 'function') unsubCal();
      if (typeof unsubRem === 'function') unsubRem();
      if (typeof unsubReport === 'function') unsubReport();
    };
  }, [handleNotificationNavigate]);

  const { unreadCount: inboxUnreadCount } = useNotificationsState();

  const totalBadge = (Number(chatUnread) || 0) + (Number(inboxUnreadCount) || 0);
  const totalBadgeRef = useRef(totalBadge);
  totalBadgeRef.current = totalBadge;

  useEffect(() => {
    NotificationService.updateBadge(totalBadge);
  }, [totalBadge]);

  // While backgrounded the badge is whatever the last push payload set. Re-apply
  // the locally computed total on resume so a read message clears the icon.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      NotificationService.updateBadge(totalBadgeRef.current);
    });
    return () => sub.remove();
  }, []);

  const SCREEN_KEYS = useMemo(
    () => [
      'MyWorkouts',
      'MyNutrition',
      'Workspace',
      'Chat',
      'calculator',
      'MyReminders',
      'MyStats',
      'WeeklyReport',
      'MyRecipes',
      'notifications',
      'MyProfile',
      'ChatSettings',
    ],
    [],
  );

  // Persist active tab (scoped by user when available)
  useEffect(() => {
    const tabKey = currentUser?.id ? `@active_tab:${currentUser.id}` : '@active_tab';
    AsyncStorage.getItem(tabKey).then(saved => {
      if (saved && SCREEN_KEYS.includes(saved)) {
        visitedTabsRef.current.add(saved);
        setActiveTab(saved);
      }
    }).catch(() => {});
  }, [SCREEN_KEYS, currentUser?.id]);

  useEffect(() => {
    const tabKey = currentUser?.id ? `@active_tab:${currentUser.id}` : '@active_tab';
    AsyncStorage.setItem(tabKey, activeTab).catch(() => {});
  }, [activeTab, currentUser?.id]);

  const handleTabPress = useCallback(
    key => {
      if (key === 'ChatSettings') {
        openNotificationSettings('chat', activeTab === 'MyReminders' ? 'MyReminders' : activeTab === 'Chat' ? 'Chat' : 'Chat');
        return;
      }
      setActiveTab(key);
      if (key === 'Chat') setTimeout(() => refreshUnread(), 150);
    },
    [refreshUnread, openNotificationSettings, activeTab],
  );

  const handleLogout = useCallback(async () => {
    await sessionTeardown({ unregisterPush: true });
    router.replace('/AuthScreen');
  }, []);

  const renderScreen = key => {
    switch (key) {
      case 'MyWorkouts':
        return <MyWorkoutsScreen />;
      case 'MyNutrition':
        return <MyNutritionScreen />;
      case 'Workspace':
        return <WorkspaceScreen initialTab={workspaceInitialTab} />;
      case 'Chat':
        return (
          <ChatScreen
            onUnreadChange={setChatUnread}
            onOpenFullScreen={() => setIsFloatingBarVisible(false)}
            onCloseFullScreen={() => setIsFloatingBarVisible(true)}
            onOpenSettings={() => openNotificationSettings('chat', 'Chat')}
          />
        );
      case 'calculator':
        return <CalculatorScreen />;
      case 'MyReminders':
        return <RemindersScreen onOpenSettings={() => openNotificationSettings('reminders', 'MyReminders')} />;
      case 'MyStats':
        return <StatsScreen />;
      case 'WeeklyReport':
        return <WeeklyReportScreen request={reportRequest} />;
      case 'MyRecipes':
        return <RecipesScreen />;
      case 'notifications':
        return (
          <NotificationScreen
            onOpenSettings={() => openNotificationSettings('chat', 'notifications')}
            onNavigate={handleNotificationNavigate}
          />
        );
      case 'MyProfile':
        return <ProfileScreen />;
      case 'ChatSettings':
        return (
          <NotificationSettingsScreen
            key={`settings-${settingsInitialTab}-${settingsBackTo}`}
            initialTab={settingsInitialTab}
            onBack={() => {
              if (!goBackTab()) setActiveTab(settingsBackTo);
            }}
          />
        );
      default:
        return null;
    }
  };

  return (
    <BrandCtx.Provider value={palette}>
      <View style={[S.root, { backgroundColor: bodyBg }]}>
        {/* Global top inset + dark status icons — same fill as screen body. */}
        <StatusBar barStyle='dark-content' backgroundColor={bodyBg} translucent={false} />
        <View style={[S.screen, { paddingTop: topPad, paddingBottom: bottomPad, backgroundColor: bodyBg }]}>
          {SCREEN_KEYS.map(key => {
            // Keep only home mounted when inactive — unmount Chat/Workouts/etc. to stop
            // sockets, media, intervals, and Reanimated loops on hidden tabs.
            const KEEP_WHEN_INACTIVE = key === 'MyWorkouts';
            const isActive = key === activeTab;
            const shouldMount = isActive || (KEEP_WHEN_INACTIVE && visitedTabsRef.current.has(key));
            if (!shouldMount) return null;
            return (
              <View key={key} style={{ display: isActive ? 'flex' : 'none', flex: 1, backgroundColor: bodyBg }}>
                {renderScreen(key)}
              </View>
            );
          })}
        </View>
        {isFloatingBarVisible && (
          <FloatingBar
            activeTab={activeTab}
            onTabPress={handleTabPress}
            onLogout={handleLogout}
            chatUnread={chatUnread}
            user={currentUser}
          />
        )}
      </View>
    </BrandCtx.Provider>
  );
}

// ── AppNavigator ──────────────────────────────────────────────────────────────
export default function AppNavigator() {
  return (
    <NotificationProviderState>
      <SidebarCtx.Provider value={{ openSidebar: () => {}, closeSidebar: () => {} }}>
        <MainLayout />
      </SidebarCtx.Provider>
    </NotificationProviderState>
  );
}

// ── Styles (layout only — brand colors applied inline via useBrand) ───────────
const S = StyleSheet.create({
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1 },
  screen: { flex: 1 },
  backdropOuter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10100, overflow: 'hidden' },
  backdropTint: { ...StyleSheet.absoluteFillObject },
  barAnchor: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 1000 },
  pillWrapper: { width: BAR_W, alignItems: 'center' },
  pill: {
    width: BAR_W, height: BAR_H, borderRadius: 999, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, overflow: 'visible',
  },
  pillSide: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  fabSlot: { width: FAB_SZ + 24, height: BAR_H },
  fabAnchor: {
    position: 'absolute', top: (BAR_H - FAB_SZ) / 2, alignSelf: 'center', width: FAB_SZ, height: FAB_SZ,
    alignItems: 'center', justifyContent: 'center', overflow: 'visible', zIndex: 1002,
  },
  fabWrap: { width: FAB_SZ, height: FAB_SZ, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  fabGlowRing: {
    position: 'absolute', width: FAB_SZ + 24, height: FAB_SZ + 24, borderRadius: (FAB_SZ + 24) / 2,
    shadowOffset: { width: 0, height: 0 }, elevation: 0, backgroundColor: 'transparent',
  },
  fab: {
    width: FAB_SZ, height: FAB_SZ, borderRadius: FAB_SZ / 2, alignItems: 'center', justifyContent: 'center',
    overflow: 'visible', zIndex: 1002,
  },
  fabRim: { position: 'absolute', inset: 0, borderRadius: FAB_SZ / 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  fabPressable: { width: FAB_SZ, height: FAB_SZ, alignItems: 'center', justifyContent: 'center' },
  icoLayer: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  barTab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: BAR_H, paddingVertical: 4 },
  barTabInner: { alignItems: 'center', justifyContent: 'center', gap: 3, overflow: 'visible' },
  tabBubble: {
    width: 42, height: 42, borderRadius: 21, alignItems: 'center',
    justifyContent: 'center', overflow: 'visible',
  },
  tabBubbleInactive: { borderRadius: 21 },
  badge: {
    minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4, borderWidth: 2, shadowOpacity: 0.5, shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 }, elevation: 8, zIndex: 20,
  },
  badgeText: { fontSize: 9, fontWeight: '900', lineHeight: 14, includeFontPadding: false },
  radialWrap: {
    position: 'absolute', width: ITEM_SZ, height: ITEM_SZ + 34, alignItems: 'center',
    justifyContent: 'flex-start', zIndex: 1001,
  },
  radialOuter: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center',
    justifyContent: 'center', overflow: 'visible',
  },
  radialBadge: {
    position: 'absolute', top: -2, end: -2, minWidth: 18, height: 18, borderRadius: 9,
    paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, zIndex: 2,
  },
  radialBadgeText: { fontSize: 9, fontWeight: '800', lineHeight: 12 },
  radialTopShine: {
    position: 'absolute', top: 3, left: 8, right: 8, height: '38%', borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  radialInnerRim: {
    position: 'absolute', inset: 0, borderRadius: ITEM_SZ / 2, borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  labelRow: { marginTop: 6, alignItems: 'center', width: ITEM_SZ + 56 },
  labelPill: {
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
  },
  labelText: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.1, textAlign: 'center' },
  menuHeader: {
    position: 'absolute', left: (SW - HEADER_W) / 2, width: HEADER_W, borderRadius: 26, overflow: 'visible',
    shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 6, height: 8 }, elevation: 14, zIndex: 1010,
  },
  menuHeaderGlassOverlay: { position: 'absolute', inset: 0, borderRadius: 26 },
  menuHeaderTopHighlight: {
    position: 'absolute', top: 0, left: 28, right: 28, height: 1.5,
    backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 99,
  },
  menuHeaderBorder: { position: 'absolute', inset: 0, borderRadius: 26, borderWidth: 1 },
  menuHeaderTop: { paddingHorizontal: 22, paddingTop: 22, paddingBottom: 18, alignItems: 'center' },
  avatarContainer: {
    width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    overflow: 'visible', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 3, height: 4 }, elevation: 8,
  },
  avatarGradientRing: { position: 'absolute', inset: 0, borderRadius: 29 },
  avatarInner: {
    width: 52, height: 52, borderRadius: 26, overflow: 'hidden', alignItems: 'center',
    justifyContent: 'center', borderWidth: 0,
  },
  avatarImg: { width: 52, height: 52, borderRadius: 26 },
  avatarInitials: { fontSize: 16 },
  onlineDot: { position: 'absolute', bottom: 1, start: 1, width: 11, height: 11, borderRadius: 6, borderWidth: 2.5 },
  menuHeaderInfo: { flex: 1, gap: 2 },
  menuHeaderName: { fontSize: 15, letterSpacing: -0.1 },
  emailRow: { alignItems: 'center', gap: 5 },
  menuHeaderEmail: { fontSize: 12, flex: 1 },
  membershipPill: {
    alignItems: 'center', gap: 5, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3,
    alignSelf: 'flex-start', borderWidth: 1, marginTop: 2,
  },
  membershipText: { fontSize: 9.5, textTransform: 'uppercase', letterSpacing: 0.6 },
  menuHeaderDivider: { height: 1, marginHorizontal: 18, marginBottom: 12 },
  menuHeaderActions: { paddingHorizontal: 14, paddingBottom: 16 },
  chipRow: { gap: 10, paddingHorizontal: 22, marginBottom: 14 },
  neuChip: {
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 8,
  },
  neuChipIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: NEU_DARK,
    shadowOpacity: 0.35,
    shadowRadius: 5,
    shadowOffset: { width: 3, height: 3 },
    elevation: 5,
    borderWidth: 1.1,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderStartColor: 'rgba(255,255,255,0.85)',
    borderBottomColor: 'rgba(100,116,139,0.2)',
    borderEndColor: 'rgba(100,116,139,0.15)',
  },
  neuChipLabel: { fontSize: 10.5, textAlign: 'center', lineHeight: 14 },
  neuActionPill: {
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionRow: { gap: 8, alignItems: 'stretch' },
  headerActionBtn: {
    height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 6,
    overflow: 'hidden', paddingHorizontal: 8, minWidth: 0,
  },
  headerActionBtnStretch: { flex: 1 },
  headerActionBorder: { position: 'absolute', inset: 0, borderRadius: 12, borderWidth: 1 },
  headerActionText: { fontSize: 11.5, letterSpacing: 0.05, flexShrink: 1 },
  headerActionBadge: {
    position: 'absolute', top: -6, end: -8, minWidth: 14, height: 14, borderRadius: 7,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  headerActionBadgeText: { fontSize: 8, fontWeight: '700' },
});
