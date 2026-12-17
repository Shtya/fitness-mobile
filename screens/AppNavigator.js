import React, { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext } from 'react';
import {
  View,
  TouchableOpacity,
  Animated,
  Dimensions,
  Text,
  StyleSheet,
  Image,
  Platform,
  Easing,
  StatusBar,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useGlobal } from '../components/atoms/GlobalProvider.jsx';
import CacheManager from '../helpers/cacheManager';
import { useKeyboardOpen } from '../helpers/useKeyboard';
import NotificationService from '../helpers/NotificationService';
import { tapTarget } from '../helpers/notificationTarget';
import { startLiveData } from '../helpers/liveData';
import { useChat } from '../helpers/chatStore';
import { useInbox } from '../helpers/inboxStore';
import InAppNotice from '../components/atoms/InAppNotice';
import SoftAlertHost from '../components/atoms/SoftAlert';
import { sessionTeardown } from '../helpers/sessionTeardown';
import { saveUser, useUserId } from './workouts/useUser';
import { RADIUS, UI, getFont, readableOn } from '../helpers/theme';
import BrandLogo from '../components/atoms/BrandLogo';
import { NEU_PAGE, NEU_SOFT, badgeHost, Soft, SoftButton, softGround, softStyle } from '../helpers/NeuRaised';
import { useTenantTheme, withAlpha } from '../context/TenantThemeContext';
import { readableText } from '../helpers/brandTheme';
import { useTranslation } from '../helpers/i18n';
import { Menu, X, BarChart2, ChefHat, Bell, UserCircle, LogOut, Dumbbell, MessageCircle, CalendarDays, UtensilsCrossed, Mail, Globe, ClipboardList, Settings, Calculator, Moon, Sun, Wallet } from 'lucide-react-native';
import { Alert } from '../components/atoms/SoftAlert';
 
import MyWorkoutsScreen from './workouts/MyWorkoutsScreen';
import MyNutritionScreen from './nutrition/MyNutritionScreen';
import { refreshNutrition, startNutrition } from './nutrition/nutritionStore';
import ChatScreen from './chat/ChatScreen';
import CalculatorScreen from './calculator/CalorieCalculatorScreen';
import RecipesScreen from './recipes/RecipesScreen';
import WalletScreen from './money/WalletScreen';
import StatsScreen from './dashboard/StatsScreen';
import NotificationSettingsScreen from './notification/NotificationSettingsScreen.jsx';
import ProfileScreen from './profile/ProfileScreen';
import WeeklyReportScreen from './report/WeeklyReportScreen.jsx';

import { router } from 'expo-router';
import WorkspaceScreen from './workspace/WorkspaceScreen';
import RemindersScreen from './reminders/remindersScreen.jsx';
import NotificationScreen from './notification/NotificationScreen.jsx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchCurrentUser } from '../helpers/currentUser';
import { BAR_H, barBottom } from '../helpers/barSpace';

const { width: SW, height: SH } = Dimensions.get('window');
/** Short phones get a smaller menu wheel, so the account card above it still fits. */
const SHORT = SH < 740;

// ── Layout constants ──────────────────────────────────────────────────────────
const BAR_W = Math.min(SW - 20, 372);
const FAB_SZ = 56;
const FAB_WELL = FAB_SZ + 8;
const TAB_GLYPH = 20;
const ITEM_SZ = 48;
const ITEM_GLYPH = 20;
const RADIAL_R = SHORT ? 112 : 136;
const LIFT = SHORT ? 138 : 176;
const ICON_SHIFT = 18; // an item is an icon over its label; this puts the icon itself on the ring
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

function getRadialItems(t, b, menu) {
  const all = [
    { key: 'notifications', Icon: Mail, label: t('nav.notifications'), tint: b.info || b.primary },
    { key: 'ChatSettings', Icon: Settings, label: t('nav.notifSettings') || t('nav.chatSettings'), tint: b.muted || b.primary300 },
    { key: 'calculator', Icon: Calculator, label: t('nav.calculator'), tint: b.secondary },
    { key: 'MyProfile', Icon: UserCircle, label: t('nav.profile'), tint: b.secondary },
    { key: 'MyStats', Icon: BarChart2, label: t('nav.myStats'), tint: b.primary },
    { key: 'WeeklyReport', Icon: ClipboardList, label: t('nav.weeklyReport'), tint: b.primaryDark },
    { key: 'MyRecipes', Icon: ChefHat, label: t('nav.recipes'), tint: b.warning },
    { key: 'MyReminders', Icon: Bell, label: t('nav.reminders'), tint: b.warning },
    { key: 'MyWallet', Icon: Wallet, label: t('nav.wallet'), tint: b.success || b.primary },
  ];
  const items = menu.filter(entry => entry.visible).map(entry => all.find(item => item.key === entry.key));
  const step = 360 / items.length;
  return items.map((item, i) => ({ ...item, angleDeg: -90 + i * step }));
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
          backgroundColor: b.danger,
          borderColor: b.surface,
          shadowColor: b.danger,
        },
      ]}>
      <Text style={[S.badgeText, { color: b.onPrimary }]}>{n > 99 ? '99+' : String(n)}</Text>
    </Animated.View>
  );
}

// ── BarTab ────────────────────────────────────────────────────────────────────
function BarTab({ tabKey, Icon, isActive, onPress, unread = 0, label }) {
  const sc = useRef(new Animated.Value(1)).current;
  const { isRTL } = useTranslation();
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
      <Animated.View style={[S.barTabInner, { transform: [{ scale: sc }] }]}>
        <View>
          {/* Raised at rest; the open tab is pressed in and filled with the brand color. */}
          <Soft up={!isActive} on={isActive ? 'brand' : 'surface'} bg={isActive ? UI.navActive : softGround(UI.navBackground)} size='sm' radius={RADIUS.full} style={S.tabBubble}>
            <Icon size={TAB_GLYPH} strokeWidth={isActive ? 2.4 : 2} color={isActive ? readableOn(UI.navActive) : UI.navInactive} />
          </Soft>
          <UnreadBubble count={unread} />
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={[S.tabLabel, { fontFamily: getFont(isActive ? 'bold' : 'medium', isRTL), color: isActive ? readableText(UI.navActive, softGround(UI.navBackground), 4.5) : UI.navInactive }]}>
          {label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

// ── MenuUserHeader (neumorphic profile card) ──────────────────────────────────
function MenuUserHeader({ isOpen, user, isRTL, t, onLogout, onLangSwitch, locale, bottomOffset }) {
  const b = useBrand();
  const { appName, isDark, setUserMode } = useTenantTheme();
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
  const cardBg = NEU_SOFT;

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
          ...softStyle(true, { size: 'lg', radius: RADIUS.card }),
        },
      ]}
    >
      {SHORT ? null : <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 8, paddingHorizontal: 22, paddingTop: 16 }}>
        <BrandLogo on={cardBg} size={26} />
        <Text style={{ flex: 1, fontSize: 13, fontFamily: getFont('bold', isRTL), color: b.primaryDark, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
          {appName}
        </Text>
      </View>}
      <View style={[S.menuHeaderTop, { flexDirection: rowDir, gap: 14, paddingTop: 12 }]}>
        <Animated.View
          style={[
            S.avatarContainer,
            {
              transform: [{ scale: avaSc }, { rotate: avaSpin }],
              ...softStyle(false, { size: 'sm', radius: RADIUS.full }),
            },
          ]}>
          <View style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', ...softStyle(true, { on: 'brand', bg: b.primary, size: 'sm', radius: RADIUS.full }) }}>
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
        <SoftButton onPress={onLogout} size='sm' radius={RADIUS.full} style={[S.neuActionPill, { flex: 1.35, flexDirection: rowDir }]} accessibilityLabel={t('nav.logout') || 'Logout'}>
          <LogOut size={16} color={UI.dangerInk} strokeWidth={2.2} />
          <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.dangerInk }} numberOfLines={1}>
            {t('nav.logout')}
          </Text>
        </SoftButton>
        <SoftButton onPress={onLangSwitch} size='sm' radius={RADIUS.full} style={[S.neuActionPill, { flex: 0.85, flexDirection: rowDir }]} accessibilityLabel={locale === 'ar' ? 'English' : 'العربية'}>
          <Globe size={16} color={b.primaryFg} strokeWidth={2.2} />
          <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', locale !== 'ar'), color: b.text }}>{langLabel}</Text>
        </SoftButton>
        <SoftButton
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            setUserMode(isDark ? 'light' : 'dark');
          }}
          size='sm'
          radius={RADIUS.full}
          style={[S.neuActionPill, { width: 48, paddingHorizontal: 0 }]}
          accessibilityRole='switch'
          accessibilityState={{ checked: isDark }}
          accessibilityLabel={t('nav.darkMode')}>
          {isDark ? <Sun size={17} color={b.primaryFg} strokeWidth={2.2} /> : <Moon size={17} color={b.primaryFg} strokeWidth={2.2} />}
        </SoftButton>
      </Animated.View>
    </Animated.View>
  );
}

// ── RadialItem ────────────────────────────────────────────────────────────────
function RadialItem({ item, isOpen, onPress, index, totalItems, badge = 0 }) {
  const b = useBrand();
  const tint = item.tint || b.primary;
  const prog = useRef(new Animated.Value(0)).current;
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
  const ty = RADIAL_R * Math.sin(rad) + ICON_SHIFT;

  const translateX = prog.interpolate({ inputRange: [0, 1], outputRange: [0, tx] });
  const translateY = prog.interpolate({ inputRange: [0, 1], outputRange: [0, ty] });
  const scale = prog.interpolate({ inputRange: [0, 0.4, 0.75, 1], outputRange: [0.15, 1.18, 0.96, 1] });
  const opacity = prog.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] });
  const rotate = prog.interpolate({ inputRange: [0, 1], outputRange: ['-70deg', '0deg'] });
  const labelOp = prog.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, 1] });
  const labelY = prog.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <Animated.View pointerEvents={isOpen ? 'auto' : 'none'} style={[S.radialWrap, { opacity, transform: [{ translateX }, { translateY }, { scale }, { rotate }] }]}>
      <SoftButton onPress={onPress} radius={RADIUS.full} style={[S.radialOuter, badge > 0 && badgeHost(RADIUS.full)]} accessibilityLabel={badge > 0 ? `${item.label}, ${badge}` : item.label}>
        <item.Icon size={ITEM_GLYPH} strokeWidth={2.2} color={readableText(tint, NEU_SOFT, 3)} />
        {badge > 0 ? (
          <View style={[S.radialBadge, { backgroundColor: b.danger, borderColor: NEU_SOFT }]}>
            <Text style={[S.radialBadgeText, { color: readableOn(b.danger) }]}>{badge > 99 ? '99+' : String(badge)}</Text>
          </View>
        ) : null}
      </SoftButton>

      <Animated.View pointerEvents='none' style={[S.labelRow, { opacity: labelOp, transform: [{ translateY: labelY }, { scale: labelSc }] }]}>
        <Text style={[S.labelText, { color: b.text, fontFamily: getFont('bold', /[\u0600-\u06ff]/.test(String(item.label))) }]} numberOfLines={1}>
          {item.label != null ? String(item.label) : ''}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

// ── RingDecoration ────────────────────────────────────────────────────────────
/** The dial behind the menu: a groove the icons sit on, and a raised hub around the button. */
function RingDecoration({ isOpen }) {
  const prog = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isOpen) Animated.spring(prog, { toValue: 1, useNativeDriver: true, speed: 9, bounciness: 4 }).start();
    else Animated.timing(prog, { toValue: 0, duration: 180, easing: EASE_IN, useNativeDriver: true }).start();
  }, [isOpen, prog]);

  const scale = prog.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] });
  const disc = (size, up, reach) => <Soft up={up} bg={NEU_SOFT} size={reach} radius={size / 2} style={{ position: 'absolute', width: size, height: size }} />;
  return (
    // It has a size of its own: on iOS a view of size zero can show the shadow of a view that is gone.
    <Animated.View pointerEvents='none' style={{ position: 'absolute', width: RADIAL_R * 2 + 12, height: RADIAL_R * 2 + 12, alignItems: 'center', justifyContent: 'center', opacity: prog, transform: [{ scale }] }}>
      {disc(RADIAL_R * 2 + 12, false, 'sm')}
      {disc(RADIAL_R * 2 - 12, true, 'sm')}
      {disc(FAB_SZ + 60, true, 'lg')}
      {disc(FAB_SZ + 16, false, 'sm')}
    </Animated.View>
  );
}

// ── FloatingBar ───────────────────────────────────────────────────────────────
function FloatingBar({ activeTab, onTabPress, onLogout, chatUnread, inboxUnread, user }) {
  const b = useBrand();
  const insets = useSafeAreaInsets();
  const { t, isRTL, locale, setLocale } = useTranslation();
  const { navigation } = useTenantTheme().branding;

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const closeRef = useRef(null);
  const pendingNavRef = useRef(null);

  const BAR_TABS = useMemo(
    () => {
      const all = [
      { key: 'MyWorkouts', Icon: Dumbbell, label: t('nav.workouts') },
      { key: 'Chat', Icon: MessageCircle, label: t('nav.chat') },
      { key: 'Workspace', Icon: CalendarDays, label: t('nav.workspace') },
      { key: 'MyNutrition', Icon: UtensilsCrossed, label: t('nav.nutrition') },
      ];
      return navigation.tabs.filter(tab => tab.visible).map(tab => all.find(item => item.key === tab.key));
    },
    [t, navigation],
  );

  const RADIAL_ITEMS = useMemo(() => getRadialItems(t, b, navigation.menu), [t, b, navigation]);

  // Animated values
  const fabLift = useRef(new Animated.Value(0)).current;
  const fabScale = useRef(new Animated.Value(1)).current;
  const fabRot = useRef(new Animated.Value(0)).current;
  const iconSwap = useRef(new Animated.Value(0)).current;
  const bgOp = useRef(new Animated.Value(0)).current;

  const pillOp = useRef(new Animated.Value(1)).current;
  const pillSc = useRef(new Animated.Value(1)).current;
  const pillTY = useRef(new Animated.Value(0)).current;

  // The bar rises into place when it first appears (after the opening animation, after the keyboard).
  const enter = useRef(new Animated.Value(0)).current;
  const enterY = enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: BAR_SHOW_MS, easing: EASE_OUT, useNativeDriver: true }).start();
  }, [enter]);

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
    ]).start();

    setTimeout(() => {
      Animated.parallel([
        Animated.spring(fabLift, { toValue: 0, useNativeDriver: true, speed: 13, bounciness: 3 }),
        Animated.timing(bgOp, { toValue: 0, duration: 240, easing: EASE_IN, useNativeDriver: true }),
        Animated.spring(fabScale, { toValue: 1, useNativeDriver: true, speed: 16, bounciness: 2 }),
      ]).start();
      // The next screen opens under the fading menu instead of waiting for it.
      onDone?.();
    }, 110);

    showPill();

    closeRef.current = setTimeout(() => {
      setActive(false);
      closeRef.current = null;
    }, CLOSE_TOT_MS);
  }, []);

  // Android back closes the menu before it leaves the screen behind it.
  useEffect(() => {
    if (!open) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      runClose(false);
      return true;
    });
    return () => sub.remove();
  }, [open, runClose]);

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

  // One tap on the menu never signs out by itself: it asks first.
  const handleLogout = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Alert.alert(t('nav.logoutConfirmTitle'), t('nav.logoutConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('nav.logout'), style: 'destructive', onPress: () => onLogout?.() },
    ]);
  }, [onLogout, t]);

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

  const bottom = barBottom(insets);
  // The first tab sits where reading starts.
  const allTabs = isRTL ? [...BAR_TABS].reverse() : BAR_TABS;
  const half = Math.ceil(allTabs.length / 2);
  // Sit clearly ABOVE the radial arc: FAB lifts by LIFT, then top icon sits at RADIAL_R + label.
  const CARD_BOTTOM = bottom + BAR_H / 2 + LIFT + RADIAL_R + ITEM_SZ + (SHORT ? 8 : 40);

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
          tint={UI.isDark ? 'dark' : 'light'}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        />
        <LinearGradient
          colors={[withAlpha(NEU_SOFT, 0.82), withAlpha(NEU_SOFT, 0.94), withAlpha(NEU_SOFT, 0.97)]}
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

      {/* The bar floats: content passes under it and only melts into the page at the very bottom,
          which also keeps the system buttons and the home line readable. */}
      <LinearGradient
        pointerEvents='none'
        colors={[withAlpha(NEU_PAGE, 0), withAlpha(NEU_PAGE, 0.94), NEU_PAGE]}
        locations={[0, 1 - (insets.bottom * 0.9) / (bottom + BAR_H * 0.5), 1]}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bottom + BAR_H * 0.5 }}
      />

      <Animated.View pointerEvents='box-none' style={[S.barAnchor, { bottom, opacity: enter, transform: [{ translateY: enterY }] }]}>
        {/* Pill bar */}
        <Animated.View pointerEvents={open ? 'none' : 'box-none'} style={[S.pillWrapper, { opacity: pillOp, transform: [{ scale: pillSc }, { translateY: pillTY }] }]}>
          <View
            style={[
              S.pill,
              {
                ...softStyle(true, { bg: softGround(UI.navBackground), size: 'lg', radius: RADIUS.full }),
              },
            ]}>
            <View style={S.pillSide}>
              {allTabs.slice(0, half).map(tab => (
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

            <View style={S.fabSlot}>
              <Soft up={false} bg={softGround(UI.navBackground)} size='sm' radius={RADIUS.full} style={S.fabWell} />
            </View>

            <View style={S.pillSide}>
              {allTabs.slice(half).map(tab => (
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

            {/* FAB button */}
            <View style={S.fab}>
              <SoftButton
                on='brand'
                bg={UI.navActive}
                size='sm'
                radius={RADIUS.full}
                onPress={open ? () => runClose() : runOpen}
                style={S.fabPressable}
                accessibilityLabel={open ? t('nav.closeMenu') || 'Close menu' : t('nav.openMenu') || 'Open menu'}
                accessibilityState={{ expanded: open }}>
                <Animated.View style={[S.icoLayer, { opacity: menuOp, transform: [{ scale: menuSc }, { rotate: menuRot }] }]}>
                  <Menu size={22} strokeWidth={2.5} color={readableOn(UI.navActive)} />
                </Animated.View>
                <Animated.View style={[S.icoLayer, { opacity: closeOp, transform: [{ scale: closeSc }, { rotate: closeRot }] }]}>
                  <X size={22} strokeWidth={2.7} color={readableOn(UI.navActive)} />
                </Animated.View>
              </SoftButton>
            </View>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/** Survives the re-mount that follows a branding change, so the client stays where they were. */
let lastTab = null;

// ── MainLayout ────────────────────────────────────────────────────────────────
/** The floating bar steps aside while typing, so it never covers the field. */
/** barReady: the opening animation is over, so the bar may appear. */
function MainLayout({ barReady = true }) {
  const { palette, isDark, branding } = useTenantTheme();
  const { tabs, menu } = branding.navigation;
  const homeTab = tabs.find(tab => tab.visible).key;
  const hiddenScreens = useMemo(() => new Set([...tabs, ...menu].filter(entry => !entry.visible && entry.key !== 'ChatSettings').map(entry => entry.key)), [tabs, menu]);
  const [activeTab, openTab] = useState(() => (lastTab && !hiddenScreens.has(lastTab) ? lastTab : homeTab));
  const [remounted] = useState(lastTab !== null);
  /** Anything pointing at a screen the organization hid (an old notification, the saved tab) lands on home. */
  const setActiveTab = useCallback(key => openTab(hiddenScreens.has(key) ? homeTab : key), [hiddenScreens, homeTab]);
  const [settingsInitialTab, setSettingsInitialTab] = useState('chat');
  const [settingsBackTo, setSettingsBackTo] = useState('Chat');
  const { isFloatingBarVisible } = useGlobal();

  const userId = useUserId();
  const { unreadTotal: chatUnread } = useChat(userId);
  const { unread: inboxUnread } = useInbox(userId);
  const [currentUser, setCurrentUser] = useState(null);
  const keyboardOpen = useKeyboardOpen();
  const insets = useSafeAreaInsets();
  const topPad = insets.top || (Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0);
  // Match screen body fill (NEU_PAGE) so status bar + bottom nav chrome don't show a different color.
  const bodyBg = NEU_PAGE;

  const visitedTabsRef = useRef(new Set([activeTab]));
  const navHistoryRef = useRef([]);
  const prevTabRef = useRef(activeTab);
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
    if (activeTab !== homeTab) {
      navigatingBackRef.current = true;
      setActiveTab(homeTab);
      return true;
    }
    return false;
  }, [activeTab, homeTab, setActiveTab]);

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
  }, [setActiveTab]);

  /** What a notification asked for, by screen. A new object each time, so the same one can be opened twice. */
  const [requests, setRequests] = useState({});
  const asked = useRef(false);
  const openTarget = useCallback(target => {
    if (!target?.screen || target.screen === 'Wallet') return;
    asked.current = true;
    setRequests(prev => ({ ...prev, [target.screen]: target.report ?? { ...target } }));
    setActiveTab(target.screen);
  }, [setActiveTab]);
  const openData = useCallback(data => openTarget(tapTarget(data)), [openTarget]);

  useEffect(() => {
    lastTab = activeTab;
    visitedTabsRef.current.add(activeTab);
  }, [activeTab]);

  // Ensure active tab is marked visited during render (avoids race with useEffect)
  if (!visitedTabsRef.current.has(activeTab)) {
    visitedTabsRef.current.add(activeTab);
  }

  // The nutrition plan is saved for offline use, and its waiting changes are sent, whichever tab
  // is open. A little after the start, so it does not compete with the first screen.
  useEffect(() => {
    if (!userId) return undefined;
    startLiveData(userId);
    startNutrition(userId);
    const id = setTimeout(() => refreshNutrition(), 3500);
    return () => clearTimeout(id);
  }, [userId]);

  // Stale-while-revalidate for current user (the theme provider refreshes branding itself)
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

        const data = await fetchCurrentUser();
        if (cancelled) return;
        if (data) {
          setCurrentUser(data);
          CacheManager.setScope(tenantId, data?.id);
          await saveUser(data);
          await CacheManager.set(USER_CACHE_KEY, data, USER_CACHE_TTL);
        }
      } catch {
        // keep cached user if network fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => NotificationService.onTap(openData), [openData]);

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
      'MyWallet',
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
      // A notification that started the app decides where it opens.
      if (saved && !remounted && !asked.current && SCREEN_KEYS.includes(saved)) {
        visitedTabsRef.current.add(saved);
        setActiveTab(saved);
      }
    }).catch(() => {});
  }, [SCREEN_KEYS, currentUser?.id, remounted, setActiveTab]);

  useEffect(() => {
    const tabKey = currentUser?.id ? `@active_tab:${currentUser.id}` : '@active_tab';
    AsyncStorage.setItem(tabKey, activeTab).catch(() => {});
  }, [activeTab, currentUser?.id]);

  const handleTabPress = useCallback(
    key => {
      if (key === 'ChatSettings') {
        openNotificationSettings(activeTab === 'MyReminders' ? 'reminders' : 'chat', activeTab);
        return;
      }
      setActiveTab(key);
    },
    [openNotificationSettings, activeTab, setActiveTab],
  );

  const handleLogout = useCallback(async () => {
    await sessionTeardown();
    lastTab = null;
    router.replace('/TenantDiscoveryScreen');
  }, []);

  const renderScreen = key => {
    switch (key) {
      case 'MyWorkouts':
        return <MyWorkoutsScreen />;
      case 'MyNutrition':
        return <MyNutritionScreen />;
      case 'Workspace':
        return <WorkspaceScreen request={requests.Workspace} />;
      case 'Chat':
        return (
          <ChatScreen
            request={requests.Chat}
            onOpenSettings={() => openNotificationSettings('chat', 'Chat')}
          />
        );
      case 'calculator':
        return <CalculatorScreen />;
      case 'MyReminders':
        return <RemindersScreen request={requests.MyReminders} onOpenSettings={() => openNotificationSettings('reminders', 'MyReminders')} />;
      case 'MyStats':
        return <StatsScreen />;
      case 'WeeklyReport':
        return <WeeklyReportScreen request={requests.WeeklyReport} />;
      case 'MyRecipes':
        return <RecipesScreen />;
      case 'MyWallet':
        return <WalletScreen />;
      case 'notifications':
        return (
          <NotificationScreen
            request={requests.notifications}
            onOpenSettings={() => openNotificationSettings('chat', 'notifications')}
            onNavigate={openTarget}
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
        {/* Global top inset + status icons — same fill as screen body. */}
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={bodyBg} translucent={false} />
        <View style={[S.screen, { paddingTop: topPad, backgroundColor: bodyBg }]}>
          {SCREEN_KEYS.map(key => {
            // Keep only home mounted when inactive — unmount Chat/Workouts/etc. to stop
            // sockets, media, intervals, and Reanimated loops on hidden tabs.
            const KEEP_WHEN_INACTIVE = key === homeTab;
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
        {barReady && isFloatingBarVisible && !keyboardOpen && (
          <FloatingBar
            activeTab={activeTab}
            onTabPress={handleTabPress}
            onLogout={handleLogout}
            chatUnread={chatUnread}
            inboxUnread={inboxUnread}
            user={currentUser}
          />
        )}
        <SoftAlertHost />
        <InAppNotice onPress={openData} />
      </View>
    </BrandCtx.Provider>
  );
}

// ── AppNavigator ──────────────────────────────────────────────────────────────
export default function AppNavigator({ barReady = true }) {
  return (
    <SidebarCtx.Provider value={{ openSidebar: () => {}, closeSidebar: () => {} }}>
      <MainLayout barReady={barReady} />
    </SidebarCtx.Provider>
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
    width: BAR_W, height: BAR_H, borderRadius: RADIUS.full, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, overflow: 'visible',
  },
  pillSide: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  fabSlot: { width: FAB_WELL + 12, height: BAR_H, alignItems: 'center', justifyContent: 'center' },
  fabWell: { width: FAB_WELL, height: FAB_WELL },
  tabLabel: { fontSize: 10.5, lineHeight: 16, textAlign: 'center', includeFontPadding: false },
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
    width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
  },
  tabBubbleInactive: { borderRadius: RADIUS.xl },
  badge: {
    position: 'absolute', top: -5, right: -5,
    minWidth: 18, height: 18, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4, borderWidth: 2, shadowOpacity: 0.5, shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 }, elevation: 8, zIndex: 99,
  },
  badgeText: { fontSize: 10.5, fontWeight: '900', lineHeight: 17, includeFontPadding: false },
  radialWrap: {
    position: 'absolute', width: ITEM_SZ, height: ITEM_SZ + 34, alignItems: 'center',
    justifyContent: 'flex-start', zIndex: 1001,
  },
  radialOuter: { width: ITEM_SZ, height: ITEM_SZ },
  radialBadge: {
    position: 'absolute', top: -2, end: -2, minWidth: 18, height: 18, borderRadius: RADIUS.full,
    paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, zIndex: 2,
  },
  radialBadgeText: { fontSize: 10.5, fontWeight: '800', lineHeight: 17 },
  radialTopShine: {
    position: 'absolute', top: 3, left: 8, right: 8, height: '38%', borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  radialInnerRim: {
    position: 'absolute', inset: 0, borderRadius: ITEM_SZ / 2, borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  labelRow: { marginTop: 6, alignItems: 'center', width: ITEM_SZ + 56 },
  labelPill: {
    borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 4,
  },
  labelText: { fontSize: 11, lineHeight: 18, textAlign: 'center' },
  menuHeader: {
    position: 'absolute', left: (SW - HEADER_W) / 2, width: HEADER_W, borderRadius: RADIUS.full, overflow: 'visible',
    zIndex: 1010,
  },
  menuHeaderGlassOverlay: { position: 'absolute', inset: 0, borderRadius: RADIUS.full },
  menuHeaderTopHighlight: {
    position: 'absolute', top: 0, left: 28, right: 28, height: 1.5,
    backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: RADIUS.full,
  },
  menuHeaderBorder: { position: 'absolute', inset: 0, borderRadius: RADIUS.full, borderWidth: 1 },
  menuHeaderTop: { paddingHorizontal: 22, paddingTop: 22, paddingBottom: 18, alignItems: 'center' },
  avatarContainer: {
    width: 64, height: 64, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  avatarGradientRing: { position: 'absolute', inset: 0, borderRadius: RADIUS.full },
  avatarInner: {
    width: 52, height: 52, borderRadius: RADIUS.full, overflow: 'hidden', alignItems: 'center',
    justifyContent: 'center', borderWidth: 0,
  },
  avatarImg: { width: 52, height: 52, borderRadius: RADIUS.full },
  avatarInitials: { fontSize: 16 },
  onlineDot: { position: 'absolute', bottom: 6, start: 6, width: 11, height: 11, borderRadius: RADIUS.full, borderWidth: 2.5 },
  menuHeaderInfo: { flex: 1, gap: 2 },
  menuHeaderName: { fontSize: 15 },
  emailRow: { alignItems: 'center', gap: 5 },
  menuHeaderEmail: { fontSize: 12, flex: 1 },
  membershipPill: {
    alignItems: 'center', gap: 5, borderRadius: RADIUS.xl, paddingHorizontal: 8, paddingVertical: 3,
    alignSelf: 'flex-start', borderWidth: 1, marginTop: 2,
  },
  membershipText: { fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.6 },
  menuHeaderDivider: { height: 1, marginHorizontal: 18, marginBottom: 12 },
  menuHeaderActions: { paddingHorizontal: 14, paddingBottom: 16 },
  chipRow: { gap: 10, paddingHorizontal: 22, marginBottom: 14 },
  neuChip: {
    borderRadius: RADIUS.lg,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 8,
  },
  neuChipLabel: { fontSize: 11, textAlign: 'center', lineHeight: 17 },
  neuActionPill: {
    height: 46,
    gap: 8,
  },
  actionRow: { gap: 8, alignItems: 'stretch' },
  headerActionBtn: {
    height: 40, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', gap: 6,
    overflow: 'hidden', paddingHorizontal: 8, minWidth: 0,
  },
  headerActionBtnStretch: { flex: 1 },
  headerActionBorder: { position: 'absolute', inset: 0, borderRadius: RADIUS.md, borderWidth: 1 },
  headerActionText: { fontSize: 11.5, letterSpacing: 0.05, flexShrink: 1 },
  headerActionBadge: {
    position: 'absolute', top: -6, end: -8, minWidth: 14, height: 14, borderRadius: RADIUS.full,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  headerActionBadgeText: { fontSize: 10.5, fontWeight: '700' },
});
