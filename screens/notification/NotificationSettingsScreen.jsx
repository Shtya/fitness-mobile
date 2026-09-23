import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch, Linking, ActivityIndicator, TextInput, useWindowDimensions, StyleSheet, AppState } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Reanimated, { FadeInDown, FadeIn, ZoomIn, useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import {
  Bell,
  BellOff,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Smartphone,
  Moon,
  Hash,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  Info,
  CheckCircle,
  XCircle,
  Layers,
  ShieldCheck,
  AlarmClock,
  Timer,
} from 'lucide-react-native';

import NotificationService from '../../helpers/NotificationService';
import reminderApi from '../../helpers/reminderApi';
import CacheManager from '../../helpers/cacheManager';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, neuInsetStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useBrandScales } from '../../helpers/brandTokens';
import HeaderTabs from '../../components/atoms/HeaderTabs';

const REM_SETTINGS_CACHE_KEY = 'notif_reminder_settings_v1';
const REM_SETTINGS_TTL = 10 * 60 * 1000;

const S = {
  bg: NEU_PAGE,
  surface: NEU_BG,
  border: 'rgba(100,116,139,0.12)',
  text: '#111b21',
  textSub: '#667781',
  textMuted: '#8696a0',
  success: '#25d366',
  danger: '#ef4444',
  sectionLabel: COLORS.primary[600],
};

const SOUND_OPTIONS = [
  { id: 'chime', labelKey: 'notifSettings.reminder.sounds.chime' },
  { id: 'soft', labelKey: 'notifSettings.reminder.sounds.soft' },
  { id: 'drop', labelKey: 'notifSettings.reminder.sounds.drop' },
];

const SNOOZE_OPTIONS = [5, 10, 15, 30, 60];

function PressableRow({ icon: Icon, iconBg, iconColor, title, subtitle, right, onPress, last, fontFamily, fontBold, isRTL }) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const inner = (
    <Reanimated.View
      style={[
        anim,
        {
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          paddingHorizontal: SPACING[4],
          paddingVertical: 14,
          backgroundColor: NEU_BG,
          borderBottomWidth: last ? 0 : 1,
          borderBottomColor: S.border,
          gap: SPACING[3],
        },
      ]}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          ...neuRaisedStyle(iconBg || NEU_BG, 0.55, 12),
        }}>
        <Icon size={18} color={iconColor || COLORS.primary[500]} strokeWidth={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontFamily: fontBold, color: S.text, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        {subtitle ? (
          <Text style={{ fontSize: 12, fontFamily, color: S.textMuted, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </Reanimated.View>
  );

  if (!onPress) return inner;
  return (
    <TouchableOpacity
      activeOpacity={0.65}
      onPressIn={() => {
        scale.value = withSpring(0.985, { damping: 22 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 22 });
      }}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}>
      {inner}
    </TouchableOpacity>
  );
}

function Toggle({ value, onChange, disabled, onColor }) {
  return (
    <Switch
      value={value}
      onValueChange={v => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onChange(v);
      }}
      disabled={disabled}
      trackColor={{ false: '#d1d7db', true: onColor || S.success }}
      thumbColor='#fff'
      ios_backgroundColor='#d1d7db'
    />
  );
}

function GroupLabel({ title, fontBold, isRTL }) {
  return (
    <Text
      style={{
        fontSize: 12,
        fontFamily: fontBold,
        color: S.sectionLabel,
        paddingHorizontal: SPACING[4],
        paddingTop: SPACING[5],
        paddingBottom: SPACING[2],
        textAlign: isRTL ? 'right' : 'left',
      }}>
      {title}
    </Text>
  );
}

function Card({ children }) {
  return (
    <View
      style={{
        marginHorizontal: SPACING[4],
        overflow: 'hidden',
        ...neuRaisedStyle(NEU_BG, 0.85, RADIUS.lg),
      }}>
      {children}
    </View>
  );
}

function Chip({ label, active, onPress, fontBold }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: RADIUS.lg,
        ...(active
          ? {
              backgroundColor: COLORS.primary[600],
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.35)',
              shadowColor: COLORS.primary[700],
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 6,
            }
          : neuRaisedStyle(NEU_BG, 0.5, RADIUS.lg)),
      }}>
      <Text style={{ fontSize: 12, fontFamily: fontBold, color: active ? '#fff' : '#64748b' }}>{label}</Text>
    </TouchableOpacity>
  );
}

function PermissionBanner({ granted, prefsEnabled, onFix, t, fontFamily, fontBold, isRTL }) {
  if (granted === null) return null;

  // App toggle ON but OS still denied — that's the confusing case the user hit
  const needsOsFix = prefsEnabled && !granted;
  const title = granted
    ? t('notifSettings.permission.granted')
    : needsOsFix
      ? t('notifSettings.permission.needsOs') || t('notifSettings.permission.denied')
      : t('notifSettings.permission.denied');
  const hint = granted
    ? null
    : needsOsFix
      ? t('notifSettings.permission.needsOsHint') || t('notifSettings.permission.deniedHint')
      : t('notifSettings.permission.deniedHint');

  return (
    <Reanimated.View entering={FadeIn.duration(280)} style={{ marginHorizontal: SPACING[4], marginBottom: SPACING[3] }}>
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: SPACING[3],
          padding: SPACING[4],
          borderRadius: RADIUS.lg,
          ...neuRaisedStyle(granted ? '#f0fff4' : '#fff5f5', 0.7, RADIUS.lg),
          borderColor: granted ? '#bbf7d0' : '#fecaca',
        }}>
        {granted ? <CheckCircle size={20} color={S.success} strokeWidth={2} /> : <XCircle size={20} color={S.danger} strokeWidth={2} />}
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontFamily: fontBold, color: granted ? '#15803d' : '#b91c1c', textAlign: isRTL ? 'right' : 'left' }}>
            {title}
          </Text>
          {!!hint && (
            <Text style={{ fontSize: 12, fontFamily, color: S.textSub, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
              {hint}
            </Text>
          )}
        </View>
        {!granted && (
          <TouchableOpacity
            onPress={onFix}
            style={{ paddingHorizontal: SPACING[3], paddingVertical: 7, borderRadius: RADIUS.md, backgroundColor: COLORS.primary[500] }}>
            <Text style={{ fontSize: 12, fontFamily: fontBold, color: '#fff' }}>{t('notifSettings.permission.openSettings')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </Reanimated.View>
  );
}

function Field({ label, value, onChangeText, placeholder, fontMedium, fontBold, isRTL }) {
  return (
    <View style={{ paddingHorizontal: SPACING[4], paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: S.border }}>
      <Text style={{ fontSize: 12, fontFamily: fontBold, color: S.sectionLabel, marginBottom: 6, textAlign: isRTL ? 'right' : 'left' }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={S.textMuted}
        style={{
          fontSize: 15,
          fontFamily: fontMedium,
          color: S.text,
          textAlign: isRTL ? 'right' : 'left',
          paddingVertical: 10,
          paddingHorizontal: 12,
          ...neuInsetStyle(NEU_BG, RADIUS.md),
        }}
      />
    </View>
  );
}

function SettingsSkeleton({ isRTL }) {
  const { primary, gradient } = useBrandScales();
  const dir = isRTL ? 'row-reverse' : 'row';
  const Bone = ({ w, h, r = 10, style }) => (
    <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: '#dbe3f0' }, style]} />
  );
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <View style={HS.headerShell}>
        <LinearGradient
          colors={[gradient.from, primary[700], gradient.via || primary[700]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={HS.headerInner}>
          <View style={{ flexDirection: dir, alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
            <View style={[HS.headerBtn, { backgroundColor: 'rgba(255,255,255,0.12)' }]} />
            <View style={[HS.headerIcon, { backgroundColor: 'rgba(255,255,255,0.14)' }]} />
            <View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
              <View style={{ width: 140, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.22)' }} />
              <View style={{ width: 180, height: 10, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.14)' }} />
            </View>
          </View>
          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: 'rgba(255,255,255,0.18)' }} />
          <View style={{ flexDirection: dir, gap: 8, paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
            <View style={{ width: 100, height: 34, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.2)' }} />
            <View style={{ width: 110, height: 34, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' }} />
          </View>
        </LinearGradient>
      </View>
      <View style={{ paddingHorizontal: SPACING[4], gap: SPACING[3], marginTop: SPACING[3] }}>
        <Bone w='40%' h={12} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
        {[0, 1, 2].map(i => (
          <View key={i} style={{ padding: 14, ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg) }}>
            <View style={{ flexDirection: dir, alignItems: 'center', gap: 12 }}>
              <Bone w={40} h={40} r={12} />
              <View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
                <Bone w='60%' h={14} />
                <Bone w='85%' h={10} />
              </View>
              <Bone w={44} h={24} r={12} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Unified notification settings: Chat + Reminders in one screen.
 * initialTab: 'chat' | 'reminders'
 */
export default function NotificationSettingsScreen({ onBack, initialTab = 'chat' }) {
  const { t, isRTL } = useTranslation();
  const { primary, gradient } = useBrandScales();
  const { width: winW } = useWindowDimensions();
  const fontBold = getFont('bold', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const fontBlack = getFont('black', isRTL);
  const titleSize = winW < 360 ? 16 : 18;

  const [tab, setTab] = useState(initialTab === 'reminders' ? 'reminders' : 'chat');
  const [prefs, setPrefs] = useState(null);
  const [granted, setGranted] = useState(null);
  const [mutedConvos, setMutedConvos] = useState([]);
  const [remSettings, setRemSettings] = useState(null);
  const [savingRem, setSavingRem] = useState(false);

  const normalizeRem = useCallback(data => ({
    timezone: data?.timezone || 'Africa/Cairo',
    city: data?.city || 'Cairo',
    country: data?.country || 'Egypt',
    defaultSnooze: data?.defaultSnooze ?? 10,
    quietHours: data?.quietHours || { start: '10:00 PM', end: '07:00 AM' },
    priorityDefault: data?.priorityDefault || 'normal',
    soundDefault: data?.soundDefault || 'chime',
  }), []);

  useEffect(() => {
    (async () => {
      const [p, perm, muted] = await Promise.all([
        NotificationService.getPrefs(),
        NotificationService.hasPermission(),
        NotificationService.getMutedConvos(),
      ]);
      setPrefs(p);
      setGranted(perm);
      setMutedConvos(muted);

      try {
        const cached = await CacheManager.get(REM_SETTINGS_CACHE_KEY);
        if (cached?.data) setRemSettings(normalizeRem(cached.data));

        const { data } = await reminderApi.getSettings();
        const next = normalizeRem(data);
        setRemSettings(next);
        await CacheManager.set(REM_SETTINGS_CACHE_KEY, next, REM_SETTINGS_TTL);
      } catch {
        const cached = await CacheManager.get(REM_SETTINGS_CACHE_KEY);
        setRemSettings(normalizeRem(cached?.data || {}));
      }
    })();
  }, [normalizeRem]);

  // Re-check OS permission when returning from system settings / app resume
  const refreshPermission = useCallback(async () => {
    const perm = await NotificationService.hasPermission();
    setGranted(perm);
    return perm;
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refreshPermission();
    });
    return () => sub.remove();
  }, [refreshPermission]);

  const updatePref = useCallback(async (key, value) => {
    setPrefs(prev => ({ ...prev, [key]: value }));
    const current = await NotificationService.getPrefs();
    const next = { ...current, [key]: value };
    await NotificationService.savePrefs(next);
    if (key === 'badge' && !value) await NotificationService.clearBadge();

    // Turning ON must also obtain OS permission — otherwise banner stays "stopped"
    if (key === 'enabled' && value === true) {
      const ok = await NotificationService.requestPermissions();
      setGranted(ok);
      if (ok) {
        NotificationService.registerPushTokenWithBackend().catch(() => {});
      }
    }
  }, []);

  const patchRem = useCallback(patch => {
    setRemSettings(prev => ({ ...prev, ...patch }));
  }, []);

  const saveRemSettings = useCallback(async () => {
    if (!remSettings) return;
    setSavingRem(true);
    try {
      const { data } = await reminderApi.updateSettings(remSettings);
      const next = { ...remSettings, ...data };
      setRemSettings(next);
      await CacheManager.set(REM_SETTINGS_CACHE_KEY, next, REM_SETTINGS_TTL);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSavingRem(false);
    }
  }, [remSettings]);

  const handleUnmute = useCallback(async id => {
    setMutedConvos(prev => prev.filter(c => c !== id));
    await NotificationService.unmuteConversation(id);
  }, []);

  const handleFixPermission = useCallback(async () => {
    const ok = await NotificationService.requestPermissions();
    if (ok) {
      setGranted(true);
      NotificationService.registerPushTokenWithBackend().catch(() => {});
      return;
    }
    // Already denied at OS level — open system settings, then refresh on return
    Linking.openSettings();
  }, []);

  if (!prefs || !remSettings) {
    return <SettingsSkeleton isRTL={isRTL} />;
  }

  const masterOff = !prefs.enabled;
  const BackIcon = isRTL ? ChevronRight : ChevronLeft;

  const tabItems = [
    { key: 'chat', label: t('notifSettings.tabs.chat') || 'Messages', Icon: MessageCircle },
    { key: 'reminders', label: t('notifSettings.tabs.reminders') || 'Reminders', Icon: AlarmClock },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <View style={HS.headerShell}>
        <LinearGradient
          colors={[gradient.from, primary[700], gradient.via || primary[700]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={HS.headerInner}>
          <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -40, start: -80, backgroundColor: 'rgba(255,255,255,0.06)' }} />
          <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -40, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
          <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
            {/* In RTL (row-reverse) the LAST child sits on the physical left — back arrow stays left in both directions */}
            {!!onBack && !isRTL && (
              <TouchableOpacity onPress={onBack} activeOpacity={0.85} style={HS.headerBtn}>
                <BackIcon size={20} color='#fff' strokeWidth={2.4} />
              </TouchableOpacity>
            )}

            <Reanimated.View entering={ZoomIn.delay(40).duration(320)} style={HS.headerIcon}>
              <Bell size={20} color='#fff' strokeWidth={2} />
            </Reanimated.View>

            <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: fontBlack,
                  fontSize: titleSize + 2,
                  color: '#fff',
                  lineHeight: 24,
                  letterSpacing: -0.3,
                  textAlign: isRTL ? 'right' : 'left',
                }}
                numberOfLines={1}>
                {t('notifSettings.unifiedTitle') || t('notifSettings.title')}
              </Text>
              <Text
                style={{
                  fontFamily: fontMedium,
                  fontSize: 10,
                  color: 'rgba(255,255,255,0.55)',
                  marginTop: 2,
                  textAlign: isRTL ? 'right' : 'left',
                }}
                numberOfLines={1}>
                {t('notifSettings.unifiedSubtitle') || t('notifSettings.subtitle')}
              </Text>
            </Reanimated.View>

            {!!onBack && isRTL && (
              <TouchableOpacity onPress={onBack} activeOpacity={0.85} style={HS.headerBtn}>
                <BackIcon size={20} color='#fff' strokeWidth={2.4} />
              </TouchableOpacity>
            )}
          </View>

          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[2], backgroundColor: 'rgba(255,255,255,0.18)' }} />

          <HeaderTabs
            tabs={tabItems.map(item => ({ key: item.key, label: item.label, Icon: item.Icon }))}
            active={tab}
            onChange={setTab}
            isRTL={isRTL}
            showCount={false}
          />
        </LinearGradient>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: SPACING[10] }} showsVerticalScrollIndicator={false}>
        <View style={{ height: SPACING[3] }} />
        <PermissionBanner
          granted={granted}
          prefsEnabled={!!prefs.enabled}
          onFix={handleFixPermission}
          t={t}
          fontFamily={fontMedium}
          fontBold={fontBold}
          isRTL={isRTL}
        />

        {tab === 'chat' ? (
          <>
            <Reanimated.View entering={FadeInDown.delay(40).duration(220)}>
              <GroupLabel title={t('notifSettings.sections.master')} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                <PressableRow
                  icon={prefs.enabled ? Bell : BellOff}
                  iconBg={prefs.enabled ? `${primary[500]}14` : '#fee2e2'}
                  iconColor={prefs.enabled ? primary[500] : S.danger}
                  title={t('notifSettings.rows.enable.title')}
                  subtitle={t('notifSettings.rows.enable.subtitle')}
                  right={<Toggle value={prefs.enabled} onChange={v => updatePref('enabled', v)} onColor={primary[400]} />}
                  last
                  fontFamily={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
              </Card>
            </Reanimated.View>

            <Reanimated.View entering={FadeInDown.delay(70).duration(220)}>
              <GroupLabel title={t('notifSettings.sections.appearance')} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                <PressableRow
                  icon={prefs.showPreview ? Eye : EyeOff}
                  iconBg={`${primary[500]}12`}
                  iconColor={primary[500]}
                  title={t('notifSettings.rows.showPreview.title')}
                  subtitle={t('notifSettings.rows.showPreview.subtitle')}
                  right={<Toggle value={prefs.showPreview} onChange={v => updatePref('showPreview', v)} disabled={masterOff} onColor={primary[400]} />}
                  fontFamily={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
                <PressableRow
                  icon={Layers}
                  iconBg='#ede9fe'
                  iconColor='#6d28d9'
                  title={t('notifSettings.rows.groupByConvo.title')}
                  subtitle={t('notifSettings.rows.groupByConvo.subtitle')}
                  right={<Toggle value={prefs.groupByConversation} onChange={v => updatePref('groupByConversation', v)} disabled={masterOff} onColor={primary[400]} />}
                  last
                  fontFamily={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
              </Card>
            </Reanimated.View>

            <Reanimated.View entering={FadeInDown.delay(100).duration(220)}>
              <GroupLabel title={t('notifSettings.sections.alerts')} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                <PressableRow
                  icon={prefs.sound ? Volume2 : VolumeX}
                  iconBg='#d1fae5'
                  iconColor='#059669'
                  title={t('notifSettings.rows.sound.title')}
                  subtitle={t('notifSettings.rows.sound.subtitle')}
                  right={<Toggle value={prefs.sound} onChange={v => updatePref('sound', v)} disabled={masterOff} onColor={primary[400]} />}
                  fontFamily={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
                <PressableRow
                  icon={Smartphone}
                  iconBg='#fef3c7'
                  iconColor='#d97706'
                  title={t('notifSettings.rows.vibration.title')}
                  subtitle={t('notifSettings.rows.vibration.subtitle')}
                  right={<Toggle value={prefs.vibration} onChange={v => updatePref('vibration', v)} disabled={masterOff} onColor={primary[400]} />}
                  fontFamily={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
                <PressableRow
                  icon={Moon}
                  iconBg='#ede9fe'
                  iconColor='#7c3aed'
                  title={t('notifSettings.rows.backgroundOnly.title')}
                  subtitle={t('notifSettings.rows.backgroundOnly.subtitle')}
                  right={<Toggle value={prefs.backgroundOnly} onChange={v => updatePref('backgroundOnly', v)} disabled={masterOff} onColor={primary[400]} />}
                  last
                  fontFamily={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
              </Card>
            </Reanimated.View>

            <Reanimated.View entering={FadeInDown.delay(130).duration(220)}>
              <GroupLabel title={t('notifSettings.sections.badge')} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                <PressableRow
                  icon={Hash}
                  iconBg={`${COLORS.primary[500]}12`}
                  iconColor={COLORS.primary[500]}
                  title={t('notifSettings.rows.badge.title')}
                  subtitle={t('notifSettings.rows.badge.subtitle')}
                  right={<Toggle value={prefs.badge} onChange={v => updatePref('badge', v)} disabled={masterOff} onColor={primary[400]} />}
                  last
                  fontFamily={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
              </Card>
            </Reanimated.View>

            <Reanimated.View entering={FadeInDown.delay(160).duration(220)}>
              <GroupLabel title={t('notifSettings.sections.muted')} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                {mutedConvos.length === 0 ? (
                  <View style={{ alignItems: 'center', paddingVertical: SPACING[6], gap: SPACING[2] }}>
                    <MessageCircle size={20} color={COLORS.primary[300]} strokeWidth={1.5} />
                    <Text style={{ fontSize: 13, fontFamily: fontMedium, color: S.textMuted, textAlign: isRTL ? 'right' : 'left' }}>{t('notifSettings.muted.none')}</Text>
                  </View>
                ) : (
                  mutedConvos.map((id, idx) => (
                    <PressableRow
                      key={id}
                      icon={BellOff}
                      iconBg='#fee2e2'
                      iconColor={S.danger}
                      title={id}
                      subtitle={t('notifSettings.muted.tapToUnmute')}
                      onPress={() => handleUnmute(id)}
                      right={
                        <View style={{ paddingHorizontal: SPACING[3], paddingVertical: 5, borderRadius: RADIUS.md, backgroundColor: `${COLORS.primary[500]}12` }}>
                          <Text style={{ fontSize: 12, fontFamily: fontBold, color: COLORS.primary[600] }}>{t('notifSettings.muted.unmute')}</Text>
                        </View>
                      }
                      last={idx === mutedConvos.length - 1}
                      fontFamily={fontMedium}
                      fontBold={fontBold}
                      isRTL={isRTL}
                    />
                  ))
                )}
              </Card>
            </Reanimated.View>
          </>
        ) : (
          <>
            <Reanimated.View entering={FadeInDown.delay(40).duration(220)}>
              <GroupLabel title={t('notifSettings.reminder.location') || 'Location & Time'} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                <Field
                  label={t('notifSettings.reminder.timezone') || 'Timezone'}
                  value={remSettings.timezone}
                  onChangeText={v => patchRem({ timezone: v })}
                  placeholder='Africa/Cairo'
                  fontMedium={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
                <Field
                  label={t('notifSettings.reminder.city') || 'City'}
                  value={remSettings.city}
                  onChangeText={v => patchRem({ city: v })}
                  placeholder='Cairo'
                  fontMedium={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
                <View style={{ paddingBottom: 4 }}>
                  <Field
                    label={t('notifSettings.reminder.country') || 'Country'}
                    value={remSettings.country}
                    onChangeText={v => patchRem({ country: v })}
                    placeholder='Egypt'
                    fontMedium={fontMedium}
                    fontBold={fontBold}
                    isRTL={isRTL}
                  />
                </View>
              </Card>
            </Reanimated.View>

            <Reanimated.View entering={FadeInDown.delay(70).duration(220)}>
              <GroupLabel title={t('notifSettings.reminder.defaults') || 'Reminder Defaults'} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                <View style={{ paddingHorizontal: SPACING[4], paddingTop: 14, paddingBottom: 10 }}>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <Timer size={16} color={COLORS.primary[500]} />
                    <Text style={{ fontSize: 14, fontFamily: fontBold, color: S.text, textAlign: isRTL ? 'right' : 'left' }}>{t('notifSettings.reminder.snooze') || 'Default snooze'}</Text>
                  </View>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
                    {SNOOZE_OPTIONS.map(m => (
                      <Chip
                        key={m}
                        label={`${m} ${t('reminders.minutesShort') || 'min'}`}
                        active={Number(remSettings.defaultSnooze) === m}
                        onPress={() => patchRem({ defaultSnooze: m })}
                        fontBold={fontBold}
                      />
                    ))}
                  </View>
                </View>

                <View style={{ paddingHorizontal: SPACING[4], paddingTop: 8, paddingBottom: 14, borderTopWidth: 1, borderTopColor: S.border }}>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <Volume2 size={16} color='#059669' />
                    <Text style={{ fontSize: 14, fontFamily: fontBold, color: S.text, textAlign: isRTL ? 'right' : 'left' }}>{t('notifSettings.reminder.sound') || 'Default sound'}</Text>
                  </View>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
                    {SOUND_OPTIONS.map(opt => (
                      <Chip
                        key={opt.id}
                        label={t(opt.labelKey)}
                        active={remSettings.soundDefault === opt.id}
                        onPress={() => patchRem({ soundDefault: opt.id })}
                        fontBold={fontBold}
                      />
                    ))}
                  </View>
                </View>
              </Card>
            </Reanimated.View>

            <Reanimated.View entering={FadeInDown.delay(100).duration(220)}>
              <GroupLabel title={t('notifSettings.reminder.quiet') || 'Quiet Hours'} fontBold={fontBold} isRTL={isRTL} />
              <Card>
                <Field
                  label={t('notifSettings.reminder.quietStart') || 'Start'}
                  value={remSettings.quietHours?.start || ''}
                  onChangeText={v => patchRem({ quietHours: { ...remSettings.quietHours, start: v } })}
                  placeholder='10:00 PM'
                  fontMedium={fontMedium}
                  fontBold={fontBold}
                  isRTL={isRTL}
                />
                <View style={{ paddingBottom: 4 }}>
                  <Field
                    label={t('notifSettings.reminder.quietEnd') || 'End'}
                    value={remSettings.quietHours?.end || ''}
                    onChangeText={v => patchRem({ quietHours: { ...remSettings.quietHours, end: v } })}
                    placeholder='07:00 AM'
                    fontMedium={fontMedium}
                    fontBold={fontBold}
                    isRTL={isRTL}
                  />
                </View>
              </Card>
            </Reanimated.View>

            <View style={{ marginHorizontal: SPACING[4], marginTop: SPACING[4] }}>
              <TouchableOpacity
                onPress={saveRemSettings}
                disabled={savingRem}
                activeOpacity={0.85}
                style={{
                  height: 50,
                  borderRadius: RADIUS.xl,
                  overflow: 'hidden',
                  opacity: savingRem ? 0.7 : 1,
                  shadowColor: '#4338ca',
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.35,
                  shadowRadius: 16,
                  elevation: 10,
                }}>
                <LinearGradient
                  colors={[COLORS.primary[500], COLORS.primary[700]]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    flex: 1,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}>
                  {savingRem ? (
                    <ActivityIndicator color='#fff' />
                  ) : (
                    <Text style={{ fontSize: 15, fontFamily: fontBold, color: '#fff' }}>
                      {t('notifSettings.reminder.save') || 'Save reminder settings'}
                    </Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </>
        )}

        <Reanimated.View entering={FadeInDown.delay(190).duration(220)}>
          <GroupLabel title={t('notifSettings.sections.system')} fontBold={fontBold} isRTL={isRTL} />
          <Card>
            <PressableRow
              icon={ShieldCheck}
              iconBg={`${COLORS.primary[500]}12`}
              iconColor={COLORS.primary[500]}
              title={t('notifSettings.rows.systemSettings.title')}
              subtitle={t('notifSettings.rows.systemSettings.subtitle')}
              onPress={() => Linking.openSettings()}
              right={isRTL ? <ChevronLeft size={16} color={S.textMuted} strokeWidth={2} /> : <ChevronRight size={16} color={S.textMuted} strokeWidth={2} />}
              last
              fontFamily={fontMedium}
              fontBold={fontBold}
              isRTL={isRTL}
            />
          </Card>
        </Reanimated.View>

        <View
          style={{
            marginHorizontal: SPACING[4],
            marginTop: SPACING[4],
            padding: SPACING[4],
            flexDirection: isRTL ? 'row-reverse' : 'row',
            gap: SPACING[3],
            ...neuRaisedStyle('#eef4ff', 0.65, RADIUS.lg),
          }}>
          <Info size={15} color={primary[400]} strokeWidth={2} style={{ marginTop: 1 }} />
          <Text style={{ flex: 1, fontSize: 12, fontFamily: fontMedium, color: primary[600], lineHeight: 18, textAlign: isRTL ? 'right' : 'left' }}>
            {t('notifSettings.infoNote')}
          </Text>
        </View>
      </ScrollView>
    </View>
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
    paddingBottom: SPACING[2],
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
