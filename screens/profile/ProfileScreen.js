import React, { useEffect, useRef, useState, useCallback, memo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Dimensions, ActivityIndicator, Pressable, Image, RefreshControl, KeyboardAvoidingView, Platform, useWindowDimensions, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withSpring, withDelay, withSequence, interpolate, FadeIn, FadeInDown, ZoomIn, Easing, withRepeat } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { User, Dumbbell, Scale, Ruler, Camera, Image as ImageIcon, Upload, Clock, X, ImagePlus, Trash2, Edit3, Save, Flame, User2, Apple, TrendingUp, Calendar, Trophy, Target, Zap, Heart, Award, Plus, CheckCircle, WifiOff, RefreshCw, Sparkles, Activity, ChevronRight, Info, Star, AlignLeft, PersonStanding, Bike, Beef, Droplets, Shield, FileText } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, neuInsetStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import apiClient from '../../helpers/apiClient';
import CacheManager from '../../helpers/cacheManager';
import { sessionTeardown } from '../../helpers/sessionTeardown';
import { privacyPolicyUrl, termsOfServiceUrl } from '../../helpers/legal';
import { DayTabs } from '../../components/atoms/DayTabs';

const { height: SCREEN_H } = Dimensions.get('window');

const CACHE_KEYS = {
  profile: 'profile_me',
  measurements: 'profile_measurements',
  photos: 'profile_photos',
};

const PENDING_KEY_BASE = '@profile_pending_sync';

function pendingStorageKey() {
  const scope = CacheManager.getScope?.() || '';
  return scope ? `${PENDING_KEY_BASE}:${scope}` : PENDING_KEY_BASE;
}

function isFreshCache(entry) {
  return !!entry?.data && !entry.stale && !entry.miss;
}

/** 3D glass chrome for header icons/buttons (matches MyWorkouts / Inbox). */
const HEADER_GLASS = {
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
};

/** Soft section header — 3D icon well + title (design-system aligned). */
function SoftCardHeader({ icon: Icon, title, subtitle, accent = COLORS.primary[600] }) {
  const { isRTL } = useTranslation();
  return (
    <View
      style={{
        paddingHorizontal: SPACING[4],
        paddingTop: SPACING[4],
        paddingBottom: SPACING[2],
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: SPACING[3],
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: RADIUS.lg,
          alignItems: 'center',
          justifyContent: 'center',
          ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg),
          borderWidth: 1,
          borderColor: `${accent}30`,
        }}>
        <Icon size={18} color={accent} strokeWidth={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontFamily: getFont('bold', isRTL), color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        {subtitle ? (
          <Text style={{ fontSize: 12, fontFamily: getFont('regular', isRTL), color: '#94a3b8', textAlign: isRTL ? 'right' : 'left', marginTop: 1 }}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
}

const softCardShell = {
  ...neuRaisedStyle(NEU_BG, 0.95, RADIUS['2xl']),
  overflow: 'hidden',
};

/** Compact 3D action icon button (delete / edit / save). */
function NeuIconButton({ onPress, disabled, icon: Icon, iconColor, bg = NEU_BG, size = 32, loading = false }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={{
        width: size,
        height: size,
        borderRadius: RADIUS.md,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled || loading ? 0.6 : 1,
        ...neuRaisedStyle(bg, 0.65, RADIUS.md),
      }}>
      {loading ? <ActivityIndicator size='small' color={iconColor} /> : <Icon size={Math.round(size * 0.44)} color={iconColor} strokeWidth={2.2} />}
    </TouchableOpacity>
  );
}

// ─── API helpers ─────────────────────────────────────────────────────────────

async function fetchMe() {
  try {
    const { data } = await apiClient.get('/auth/me');
    return data;
  } catch {
    return null;
  }
}

async function fetchPlanName(type, id) {
  if (!id) return null;
  try {
    const { data } = await apiClient.get(type === 'exercise' ? `/plans/${id}` : `/nutrition/meal-plans/${id}`);
    return data?.name || null;
  } catch {
    return null;
  }
}

async function fetchCoach(id) {
  if (!id) return null;
  try {
    const { data } = await apiClient.get(`/auth/profile/${id}`);
    return data;
  } catch {
    return null;
  }
}

async function getMeasurements() {
  const { data } = await apiClient.get('/profile/measurements', {
    params: { days: 120 },
  });
  return Array.isArray(data) ? data : [];
}

async function postMeasurement(payload) {
  const { data } = await apiClient.post('/profile/measurements', payload);
  return data;
}

async function putMeasurement(id, payload) {
  const { data } = await apiClient.put(`/profile/measurements/${id}`, payload);
  return data;
}

async function deleteMeasurementApi(id) {
  return apiClient.delete(`/profile/measurements/${id}`);
}

async function getPhotosTimeline() {
  const { data } = await apiClient.get('/profile/photos/timeline', {
    params: { months: 12 },
  });
  return Array.isArray(data.records) ? data.records : [];
}

async function deletePhotoSetApi(photoId) {
  return apiClient.delete(`/profile/photos/${photoId}`);
}

async function uploadProgressPhotos(sideUris = {}) {
  const form = new FormData();
  const takenAt = new Date().toISOString().slice(0, 10);
  form.append('data', JSON.stringify({ takenAt, note: '', weight: null }));

  for (const side of ['front', 'back', 'left', 'right']) {
    const uri = sideUris[side];
    if (!uri) continue;
    const name = `${side}-${Date.now()}.jpg`;
    form.append(side, { uri, name, type: 'image/jpeg' });
  }

  const { data } = await apiClient.post('/profile/photos', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    silentErrors: true,
  });
  return data;
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonBox({ style }) {
  const opacity = useSharedValue(0.4);
  useEffect(() => {
    opacity.value = withRepeat(withSequence(withTiming(1, { duration: 700 }), withTiming(0.4, { duration: 700 })), -1, false);
  }, []);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ backgroundColor: COLORS.primary[200], borderRadius: RADIUS.md }, style, animStyle]} />;
}

function LoadingSkeleton({ isRTL }) {
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'flex-end' : 'flex-start';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      {/* Header shell — matches real gradient header */}
      <View
        style={{
          margin: 5,
          borderRadius: RADIUS['2xl'],
          overflow: 'hidden',
          shadowColor: COLORS.primary[900],
          shadowOpacity: 0.45,
          shadowRadius: 14,
          shadowOffset: { width: 5, height: 7 },
          elevation: 12,
        }}>
        <LinearGradient
          colors={[COLORS.gradient?.from || COLORS.primary[900], COLORS.primary[700], COLORS.primary[800]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: RADIUS['2xl'],
            overflow: 'hidden',
            borderWidth: 1.5,
            borderTopColor: 'rgba(255,255,255,0.38)',
            borderStartColor: 'rgba(255,255,255,0.28)',
            borderBottomColor: 'rgba(15,34,128,0.45)',
            borderEndColor: 'rgba(15,34,128,0.35)',
            padding: SPACING[4],
            paddingBottom: SPACING[3],
            gap: SPACING[3],
          }}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: SPACING[3] }}>
            <SkeletonBox style={{ width: 44, height: 44, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.22)' }} />
            <View style={{ flex: 1, gap: 6, alignItems: align }}>
              <SkeletonBox style={{ height: 18, width: 150, backgroundColor: 'rgba(255,255,255,0.22)' }} />
              <SkeletonBox style={{ height: 10, width: 110, backgroundColor: 'rgba(255,255,255,0.14)' }} />
            </View>
            <SkeletonBox style={{ width: 44, height: 44, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.18)' }} />
          </View>

          <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.18)' }} />

          {/* DayTabs pills */}
          <View style={{ flexDirection: row, gap: 6 }}>
            {[90, 70, 80].map((w, i) => (
              <SkeletonBox key={i} style={{ width: w, height: 34, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.16)' }} />
            ))}
          </View>

          {/* HeaderStatPill grid 2×2 */}
          <View style={{ gap: 6 }}>
            {[0, 1].map(r => (
              <View key={r} style={{ flexDirection: row, gap: 6 }}>
                {[0, 1].map(i => (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      flexDirection: row,
                      alignItems: 'center',
                      gap: 8,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: RADIUS.xl,
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.22)',
                    }}>
                    <SkeletonBox style={{ width: 28, height: 28, borderRadius: RADIUS.lg, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                    <View style={{ flex: 1, gap: 4, alignItems: align }}>
                      <SkeletonBox style={{ height: 12, width: '70%', backgroundColor: 'rgba(255,255,255,0.25)' }} />
                      <SkeletonBox style={{ height: 8, width: '45%', backgroundColor: 'rgba(255,255,255,0.16)' }} />
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </LinearGradient>
      </View>

      {/* Overview cards skeleton */}
      <View style={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[3], gap: SPACING[4] }}>
        {/* Nutrition goals — header + 4 macro chips */}
        <View style={softCardShell}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: SPACING[3], padding: SPACING[4], paddingBottom: SPACING[2] }}>
            <SkeletonBox style={{ width: 40, height: 40, borderRadius: RADIUS.lg }} />
            <View style={{ flex: 1, gap: 6, alignItems: align }}>
              <SkeletonBox style={{ height: 14, width: '55%' }} />
              <SkeletonBox style={{ height: 10, width: '40%' }} />
            </View>
          </View>
          <View style={{ flexDirection: row, gap: 8, paddingHorizontal: SPACING[4], paddingBottom: SPACING[4] }}>
            {[0, 1, 2, 3].map(i => (
              <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: SPACING[3], ...neuRaisedStyle(NEU_BG, 0.5, RADIUS.lg) }}>
                <SkeletonBox style={{ width: 34, height: 34, borderRadius: RADIUS.lg }} />
                <SkeletonBox style={{ height: 16, width: 28 }} />
                <SkeletonBox style={{ height: 8, width: 36 }} />
              </View>
            ))}
          </View>
        </View>

        {/* Personal info rows */}
        <View style={softCardShell}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: SPACING[3], padding: SPACING[4], paddingBottom: SPACING[2] }}>
            <SkeletonBox style={{ width: 40, height: 40, borderRadius: RADIUS.lg }} />
            <View style={{ flex: 1, gap: 6, alignItems: align }}>
              <SkeletonBox style={{ height: 14, width: '50%' }} />
              <SkeletonBox style={{ height: 10, width: '35%' }} />
            </View>
          </View>
          {[0, 1, 2, 3].map(i => (
            <View key={i} style={{ flexDirection: row, alignItems: 'center', gap: SPACING[3], paddingHorizontal: SPACING[4], paddingVertical: SPACING[3], borderTopWidth: 1, borderTopColor: '#f1f5f9' }}>
              <SkeletonBox style={{ width: 34, height: 34, borderRadius: RADIUS.lg }} />
              <View style={{ flex: 1, gap: 5, alignItems: align }}>
                <SkeletonBox style={{ height: 10, width: '30%' }} />
                <SkeletonBox style={{ height: 13, width: '55%' }} />
              </View>
            </View>
          ))}
        </View>

        {/* Subscription + weight cards */}
        <View style={{ height: 140, ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']) }} />
        <View style={{ height: 160, ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']) }} />
      </View>
    </SafeAreaView>
  );
}

// ─── Bottom Sheet ──────────────────────────────────────────────────────────────

function BottomSheet({ visible, onClose, children, title, icon: SheetIcon }) {
  const { isRTL } = useTranslation();
  const translateY = useSharedValue(SCREEN_H);
  const overlayOpacity = useSharedValue(0);

  useHideFloatingBar(visible);

  useEffect(() => {
    if (visible) {
      overlayOpacity.value = withTiming(1, { duration: 280 });
      translateY.value = withSpring(0, { damping: 28, stiffness: 260, mass: 0.9 });
    } else {
      overlayOpacity.value = withTiming(0, { duration: 220 });
      translateY.value = withTiming(SCREEN_H, { duration: 260 });
    }
  }, [visible]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  if (!visible) return null;

  return (
    <View style={{ position: 'absolute', top: 0, start: 0, end: 0, bottom: 0, zIndex: 99000000009 }}>
      <Animated.View
        style={[
          overlayStyle,
          {
            position: 'absolute',
            top: 0,
            start: 0,
            end: 0,
            bottom: 0,
            backgroundColor: 'rgba(15,23,42,0.45)',
          },
        ]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>

      <Animated.View
        style={[
          sheetStyle,
          {
            position: 'absolute',
            start: 0,
            end: 0,
            bottom: 0,
            backgroundColor: NEU_BG,
            borderTopStartRadius: RADIUS['3xl'],
            borderTopEndRadius: RADIUS['3xl'],
            height: SCREEN_H * 0.8,
            overflow: 'hidden',
            ...neuRaisedStyle(NEU_BG, 1.05, RADIUS['3xl']),
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
          },
        ]}>
        <View style={{ alignItems: 'center', paddingTop: 12, paddingBottom: 4 }}>
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: '#cbd5e1' }} />
        </View>

        {(title || SheetIcon) ? (
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: SPACING[5],
              paddingBottom: 12,
              paddingTop: SPACING[2],
              borderBottomWidth: 1,
              borderBottomColor: 'rgba(100,116,139,0.12)',
            }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3], flex: 1 }}>
              {SheetIcon ? (
                <LinearGradient colors={['#2563eb', '#1a3fbf', '#0284c7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 36, height: 36, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' }}>
                  <SheetIcon size={16} color='#fff' />
                </LinearGradient>
              ) : null}
              {title ? (
                <Text style={{ fontSize: 17, fontFamily: getFont('black', isRTL), color: '#0f172a', textAlign: isRTL ? 'right' : 'left', flex: 1 }} numberOfLines={1}>
                  {title}
                </Text>
              ) : null}
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 34,
                height: 34,
                borderRadius: RADIUS.md,
                alignItems: 'center',
                justifyContent: 'center',
                ...neuRaisedStyle(NEU_BG, 0.65, RADIUS.md),
              }}>
              <X size={16} color='#64748b' />
            </TouchableOpacity>
          </View>
        ) : null}

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: SPACING[5], paddingBottom: 40, flexGrow: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps='handled'>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </Animated.View>
    </View>
  );
}

// ─── Confirm Sheet ─────────────────────────────────────────────────────────────

function ConfirmSheet({ visible, title, message, onConfirm, onCancel, confirmText, dangerous }) {
  const { t, isRTL } = useTranslation();
  return (
    <BottomSheet visible={visible} onClose={onCancel}>
      <View style={{ gap: SPACING[4] }}>
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: RADIUS['2xl'],
            alignItems: 'center',
            justifyContent: 'center',
            alignSelf: 'center',
            ...neuRaisedStyle(dangerous ? '#fef2f2' : COLORS.primary[50], 0.7, RADIUS['2xl']),
          }}>
          <Trash2 size={24} color={dangerous ? '#ef4444' : COLORS.primary[500]} />
        </View>
        <View style={{ alignItems: 'center', gap: SPACING[2] }}>
          <Text style={{ fontSize: 17, fontFamily: getFont('black', isRTL), color: '#0f172a', textAlign: 'center' }}>{title}</Text>
          <Text style={{ fontSize: 14, fontFamily: getFont('regular', isRTL), color: '#64748b', lineHeight: 22, textAlign: 'center' }}>{message}</Text>
        </View>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10, marginTop: SPACING[2] }}>
          <TouchableOpacity onPress={onConfirm} activeOpacity={0.8} style={{ flex: 1, borderRadius: RADIUS.xl, overflow: 'hidden', shadowColor: dangerous ? '#9f1239' : COLORS.primary[900], shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 2, height: 4 }, elevation: 6 }}>
            <LinearGradient colors={dangerous ? ['#dc2626', '#ef4444'] : [COLORS.primary[600], COLORS.primary[700]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 50, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 14, color: '#fff' }}>{confirmText || t('profile.actions.confirm')}</Text>
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity onPress={onCancel} style={{ flex: 1, height: 50, borderRadius: RADIUS.xl, alignItems: 'center', justifyContent: 'center', ...neuRaisedStyle(NEU_BG, 0.75, RADIUS.xl) }}>
            <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 14, color: '#64748b' }}>{t('profile.actions.cancel')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </BottomSheet>
  );
}

// ─── Offline Badge ─────────────────────────────────────────────────────────────

function PendingBadge({ count, isOnline }) {
  const { t, isRTL } = useTranslation();
  if (!count) return null;
  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: SPACING[2],
        ...neuRaisedStyle(isOnline ? '#fffbeb' : '#fef2f2', 0.55, RADIUS.md),
        paddingHorizontal: SPACING[3],
        paddingVertical: SPACING[2],
        marginHorizontal: SPACING[3],
        marginBottom: SPACING[3],
      }}>
      {isOnline ? <RefreshCw size={13} color='#d97706' /> : <WifiOff size={13} color='#ef4444' />}
      <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL), color: isOnline ? '#92400e' : '#dc2626', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>{isOnline ? t('profile.sync.syncing', { count }) : t('profile.sync.pendingOffline', { count })}</Text>
    </Animated.View>
  );
}

// ─── Header Stat Pill ──────────────────────────────────────────────────────────

const HeaderStatPill = memo(({ label, value, icon: Icon, delay = 0 }) => {
  const { isRTL } = useTranslation();
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(320).springify()}
      style={{
        flex: 1,
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: RADIUS.xl,
        ...HEADER_GLASS,
        backgroundColor: 'rgba(255,255,255,0.14)',
      }}>
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: RADIUS.lg,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          ...HEADER_GLASS,
          backgroundColor: 'rgba(255,255,255,0.16)',
        }}>
        {Icon ? <Icon size={13} color="#fff" strokeWidth={2} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            fontFamily: getFont('black', isRTL),
            fontSize: 12,
            color: '#fff',
            lineHeight: 15,
            textAlign: isRTL ? 'right' : 'left',
            textTransform: 'capitalize',
          }}
          numberOfLines={1}>
          {value ?? '—'}
        </Text>
        <Text
          style={{
            fontFamily: getFont('bold', isRTL),
            fontSize: 8,
            color: 'rgba(255,255,255,0.65)',
            marginTop: 1,
            textAlign: isRTL ? 'right' : 'left',
          }}
          numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Animated.View>
  );
});

// ─── Section Header ────────────────────────────────────────────────────────────

const SectionHeader = memo(({ icon: Icon, title, subtitle, action, accentColor }) => {
  const { isRTL } = useTranslation();
  const bgColor = accentColor ? `${accentColor}15` : COLORS.primary[50];
  const borderColor = accentColor ? `${accentColor}30` : COLORS.primary[100];
  const iconColor = accentColor || COLORS.primary[500];

  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING[4] }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3], flex: 1 }}>
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: RADIUS.lg,
            backgroundColor: bgColor,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor,
          }}>
          <Icon size={17} color={iconColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontFamily: getFont('black', isRTL), color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
          {subtitle ? <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8', textAlign: isRTL ? 'right' : 'left' }}>{subtitle}</Text> : null}
        </View>
      </View>
      {action && <View>{action}</View>}
    </View>
  );
});

// ─── Profile tabs (rendered inside the gradient header, onPrimary tone) ────────

function ProfileHeaderTabs({ tab, onTab }) {
  const { t, isRTL } = useTranslation();
  const tabs = [
    { key: 'overview', label: t('profile.tabs.overview') },
    { key: 'body', label: t('profile.tabs.body') },
    { key: 'photos', label: t('profile.tabs.photos') },
  ];

  return (
    <View style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[2] }}>
      <DayTabs
        tabs={tabs}
        active={tab}
        onChange={key => {
          Haptics.selectionAsync();
          onTab(key);
        }}
        isRTL={isRTL}
        tone='onPrimary'
      />
    </View>
  );
}

// ─── Info Row ──────────────────────────────────────────────────────────────────

function InfoRow({ icon: Icon, label, value, accentColor, last }) {
  const { isRTL } = useTranslation();
  if (value == null || value === '' || value === undefined) return null;
  const color = accentColor || COLORS.primary[500];
  return (
    <View
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: '#f8fafc',
        gap: SPACING[3],
      }}>
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: RADIUS.md,
          backgroundColor: `${color}12`,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
          borderColor: `${color}22`,
        }}>
        <Icon size={15} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8', textAlign: isRTL ? 'right' : 'left' }}>{label}</Text>
        <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }}>{value}</Text>
      </View>
    </View>
  );
}

// ─── Macro Chip ────────────────────────────────────────────────────────────────

function MacroChip({ label, value, unit, color, bg, icon: Icon, delay = 0 }) {
  const { isRTL } = useTranslation();

  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(380).springify()}
      style={{
        flex: 1,
        padding: SPACING[3],
        alignItems: 'center',
        gap: 4,
        ...neuRaisedStyle(bg ?? NEU_BG, 0.5, RADIUS.lg),
      }}>
      {/* icon pill */}
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: RADIUS.lg,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 2,
          ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.lg),
          borderWidth: 1,
          borderColor: `${color}28`,
        }}>
        <Icon size={15} color={color} strokeWidth={2} />
      </View>

      {/* value */}
      <Text
        style={{
          fontSize: 17,
          fontFamily: getFont('bold', isRTL),
          color: '#1e293b',
          lineHeight: 21,
          textAlign: 'center',
        }}>
        {value != null && value !== '' ? String(value) : '—'}
      </Text>

      {/* unit */}
      {unit ? (
        <Text
          style={{
            fontSize: 9,
            fontFamily: getFont('medium', isRTL),
            color: '#94a3b8',
            marginTop: -2,
            textAlign: 'center',
          }}>
          {unit}
        </Text>
      ) : null}

      {/* divider */}
      <View
        style={{
          width: 20,
          height: 2,
          borderRadius: 1,
          backgroundColor: `${color}40`,
        }}
      />

      {/* label */}
      <Text
        style={{
          fontSize: 9,
          fontFamily: getFont('medium', isRTL),
          color,
          letterSpacing: 0.4,
          opacity: 0.9,
          textAlign: 'center',
        }}>
        {label}
      </Text>
    </Animated.View>
  );
}

// ─── Nutrition Goals Card ──────────────────────────────────────────────────────

function NutritionGoalsCard({ user }) {
  const { t, isRTL } = useTranslation();

  return (
    <Animated.View entering={FadeInDown.delay(60).duration(400).springify()} style={softCardShell}>
      <SoftCardHeader icon={Target} title={t('profile.nutrition.title')} subtitle={t('profile.nutrition.subtitle')} />

      <View style={{ padding: SPACING[4], paddingTop: SPACING[2], gap: SPACING[3] }}>
        {/* macro chips */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
          <MacroChip label={t('profile.nutrition.calories')} value={user?.caloriesTarget} unit={t('profile.units.kcal')} color='#f97316' bg='#fff7ed' icon={Flame} delay={0} />
          <MacroChip label={t('profile.nutrition.protein')} value={user?.proteinPerDay} unit={t('profile.units.g')} color='#2563eb' bg='#eff6ff' icon={Beef} delay={40} />
          <MacroChip label={t('profile.nutrition.carbs')} value={user?.carbsPerDay} unit={t('profile.units.g')} color='#f59e0b' bg='#fffbeb' icon={Zap} delay={80} />
          <MacroChip label={t('profile.nutrition.fats')} value={user?.fatsPerDay} unit={t('profile.units.g')} color='#ec4899' bg='#fdf2f8' icon={Droplets} delay={120} />
        </View>

        {/* fiber row */}
        {user?.FiberTarget ? (
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: SPACING[2],
              backgroundColor: '#f0fdf4',
              borderRadius: RADIUS.md,
              paddingHorizontal: SPACING[3],
              paddingVertical: 10,
              borderWidth: 1,
              borderColor: '#bbf7d0',
            }}>
            <Activity size={13} color='#059669' />
            <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL), color: '#065f46', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
              {`${t('profile.nutrition.fiber')}: ${user.FiberTarget}g`}
            </Text>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}
// ─── Personal Info Card ────────────────────────────────────────────────────────

function PersonalInfoCard({ user }) {
  const { t, isRTL } = useTranslation();

  const formatDate = d => {
    if (!d) return null;
    try {
      return new Date(d).toLocaleDateString();
    } catch {
      return d;
    }
  };

  const activityLabels = {
    sedentary: t('profile.activity.sedentary'),
    light: t('profile.activity.light'),
    moderate: t('profile.activity.moderate'),
    active: t('profile.activity.active'),
    very_active: t('profile.activity.veryActive'),
  };

  const genderLabel = user?.gender ? (user.gender === 'male' ? t('profile.gender.male') : user.gender === 'female' ? t('profile.gender.female') : user.gender) : null;

  const rows = [
    { icon: User, label: t('profile.info.name'), value: user?.name, color: COLORS.primary[500], bg: COLORS.primary[50] },
    { icon: Info, label: t('profile.info.email'), value: user?.email, color: '#64748b', bg: '#f8fafc' },
    { icon: Activity, label: t('profile.info.phone'), value: user?.phone, color: '#10b981', bg: '#f0fdf4' },
    { icon: PersonStanding, label: t('profile.info.gender'), value: genderLabel, color: '#8b5cf6', bg: '#f5f3ff' },
    { icon: Calendar, label: t('profile.info.birthDate'), value: formatDate(user?.birthDate), color: '#f59e0b', bg: '#fffbeb' },
    { icon: Award, label: t('profile.info.membership'), value: user?.membership, color: '#f97316', bg: '#fff7ed' },
    { icon: Bike, label: t('profile.info.activityLevel'), value: user?.activityLevel ? activityLabels[user.activityLevel] || user.activityLevel : null, color: '#06b6d4', bg: '#ecfeff' },
    { icon: Star, label: t('profile.info.points'), value: user?.points != null ? String(user.points) : null, color: '#eab308', bg: '#fefce8' },
  ];

  const visibleRows = rows.filter(r => r.value != null && r.value !== '');
  if (!visibleRows.length) return null;

  return (
    <Animated.View style={softCardShell}>
      <SoftCardHeader icon={User} title={t('profile.info.title')} subtitle={t('profile.info.subtitle')} />

      <View>
        {visibleRows.map((r, i) => {
          const Icon = r.icon;
          const last = i === visibleRows.length - 1;
          return (
            <View
              key={r.label}
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                paddingHorizontal: SPACING[4],
                paddingVertical: SPACING[3],
                gap: SPACING[3],
                borderBottomWidth: last && !user?.notes ? 0 : 1,
                borderBottomColor: '#f1f5f9',
              }}>
              {/* icon pill */}
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  ...neuRaisedStyle(r.bg, 0.55, RADIUS.lg),
                }}>
                <Icon size={15} color={r.color} strokeWidth={2} />
              </View>

              {/* label + value */}
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8', textAlign: isRTL ? 'right' : 'left' }}>{r.label}</Text>
                <Text style={{ fontSize: 13, fontFamily: getFont('semiBold', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                  {String(r.value)}
                </Text>
              </View>
            </View>
          );
        })}

        {/* ── Notes ── */}
        {user?.notes ? (
          <View
            style={{
              margin: SPACING[3],
              backgroundColor: '#fffbeb',
              borderRadius: RADIUS.md,
              padding: SPACING[3],
              borderWidth: 1,
              borderColor: '#fef3c7',
              flexDirection: isRTL ? 'row-reverse' : 'row',
              gap: SPACING[2],
            }}>
            <AlignLeft size={14} color='#d97706' style={{ marginTop: 2, flexShrink: 0 }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#92400e', marginBottom: 4, textAlign: isRTL ? 'right' : 'left' }}>{t('profile.info.notes')}</Text>
              <Text style={{ fontSize: 13, fontFamily: getFont('regular', isRTL), color: '#78350f', lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>{user.notes}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

// ─── Subscription Card ─────────────────────────────────────────────────────────

function SubscriptionCard({ user }) {
  const { t, isRTL } = useTranslation();

  const daysLeft = end => {
    if (!end) return null;
    return Math.ceil((new Date(end + 'T23:59:59').getTime() - Date.now()) / 86400000);
  };

  const leftDaysVal = daysLeft(user?.subscriptionEnd);
  const isExpiringSoon = leftDaysVal != null && leftDaysVal > 0 && leftDaysVal <= 7;
  const isExpired = leftDaysVal != null && leftDaysVal <= 0;

  const statusColor = isExpired ? '#ef4444' : isExpiringSoon ? '#f59e0b' : '#10b981';
  const statusBg = isExpired ? '#fef2f2' : isExpiringSoon ? '#fffbeb' : '#f0fdf4';
  const statusBorder = isExpired ? '#fecaca' : isExpiringSoon ? '#fef3c7' : '#bbf7d0';
  const statusLabel = isExpired ? t('profile.subscription.expired') : leftDaysVal == null ? t('profile.subscription.noEnd') : t('profile.subscription.daysLeft', { count: leftDaysVal });

  return (
    <Animated.View style={softCardShell}>
      <SoftCardHeader icon={Calendar} title={t('profile.subscription.title')} subtitle={t('profile.subscription.subtitle')} accent={statusColor} />

      <View style={{ padding: SPACING[4], paddingTop: SPACING[2], gap: SPACING[3] }}>
        {/* date pills */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
          {user?.subscriptionStart ? (
            <View
              style={{
                flex: 1,
                backgroundColor: '#f8fafc',
                borderRadius: RADIUS.lg,
                padding: SPACING[3],
                borderWidth: 1,
                borderColor: '#f1f5f9',
                gap: 4,
              }}>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5 }}>
                <Calendar size={11} color='#94a3b8' />
                <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: '#94a3b8', textAlign: isRTL ? 'right' : 'left' }}>{t('profile.subscription.start')}</Text>
              </View>
              <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }}>{user.subscriptionStart}</Text>
            </View>
          ) : null}
          {user?.subscriptionEnd ? (
            <View
              style={{
                flex: 1,
                backgroundColor: '#f8fafc',
                borderRadius: RADIUS.lg,
                padding: SPACING[3],
                borderWidth: 1,
                borderColor: '#f1f5f9',
                gap: 4,
              }}>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5 }}>
                <Calendar size={11} color='#94a3b8' />
                <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: '#94a3b8', textAlign: isRTL ? 'right' : 'left' }}>{t('profile.subscription.end')}</Text>
              </View>
              <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }}>{user.subscriptionEnd}</Text>
            </View>
          ) : null}
        </View>

        {/* status bar */}
        <View
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: SPACING[2],
            backgroundColor: statusBg,
            borderRadius: RADIUS.md,
            paddingHorizontal: SPACING[3],
            paddingVertical: 10,
            borderWidth: 1,
            borderColor: statusBorder,
          }}>
          <Clock size={13} color={statusColor} />
          <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: statusColor, flex: 1, textAlign: isRTL ? 'right' : 'left' }}>{statusLabel}</Text>
        </View>
      </View>
    </Animated.View>
  );
}

// ─── Weight Trend Chart ────────────────────────────────────────────────────────

function WeightTrendChart({ data = [] }) {
  const { t, isRTL } = useTranslation();
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data.length) return null;

  const sorted = [...data].sort((a, b) => new Date(a.date) - new Date(b.date));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const delta = last.weight != null && first.weight != null ? (last.weight - first.weight).toFixed(1) : '0.0';
  const isLoss = parseFloat(delta) < 0;
  const isGain = parseFloat(delta) > 0;
  const deltaColor = isLoss ? '#10b981' : isGain ? '#ef4444' : '#94a3b8';

  const stats = [
    { label: t('profile.weight.start'), value: `${first.weight ?? '-'} ${t('profile.units.kg')}`, color: '#64748b', bg: '#f8fafc', icon: Scale },
    { label: t('profile.weight.current'), value: `${last.weight ?? '-'} ${t('profile.units.kg')}`, color: COLORS.primary[600], bg: COLORS.primary[50], icon: TrendingUp },
    { label: t('profile.weight.change'), value: `${isLoss ? '↓' : isGain ? '↑' : '→'} ${Math.abs(parseFloat(delta))} ${t('profile.units.kg')}`, color: deltaColor, bg: isLoss ? '#f0fdf4' : isGain ? '#fef2f2' : '#f8fafc', icon: Activity },
  ];

  return (
    <Animated.View entering={FadeInDown.delay(120).duration(400).springify()} style={softCardShell}>
      <SoftCardHeader icon={TrendingUp} title={t('profile.weight.title')} subtitle={t('profile.weight.subtitle')} />

      <View style={{ padding: SPACING[4], paddingTop: SPACING[2], gap: SPACING[3] }}>
        {/* stat pills */}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
          {stats.map((s, i) => {
            const StatIcon = s.icon;
            return (
              <View
                key={i}
                style={{
                  flex: 1,
                  backgroundColor: s.bg,
                  borderRadius: RADIUS.lg,
                  padding: SPACING[3],
                  borderWidth: 1,
                  borderColor: '#f1f5f9',
                  alignItems: 'center',
                  gap: 4,
                }}>
                <StatIcon size={13} color={s.color} strokeWidth={2} />
                <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: '#94a3b8', textAlign: 'center' }}>{s.label}</Text>
                <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: s.color, textAlign: 'center' }}>{s.value}</Text>
              </View>
            );
          })}
        </View>

        {/* scrollable weight cards */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate={0.92} snapToInterval={72} contentContainerStyle={{ gap: 8, paddingBottom: 4, flexDirection: isRTL ? 'row-reverse' : 'row' }}>
          {sorted.map((m, i) => {
            const isPrev = i > 0;
            const diff = isPrev ? (Number(m.weight) - Number(sorted[i - 1].weight)).toFixed(1) : null;
            const diffNum = parseFloat(diff);
            const isActive = hoveredIdx === i;
            return (
              <Pressable
                key={m.id || m.date}
                onPress={() => setHoveredIdx(isActive ? null : i)}
                style={{
                  alignItems: 'center',
                  minWidth: 64,
                  borderRadius: RADIUS.md,
                  borderWidth: 1,
                  borderColor: isActive ? COLORS.primary[300] : '#e2e8f0',
                  backgroundColor: isActive ? COLORS.primary[50] : '#f8fafc',
                  paddingHorizontal: SPACING[3],
                  paddingVertical: 10,
                  gap: 2,
                }}>
                <Text style={{ fontSize: 9, color: '#94a3b8', fontFamily: getFont('semiBold', isRTL) }}>{String(m.date || '').slice(5)}</Text>
                <Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: isActive ? COLORS.primary[700] : '#1e293b', marginTop: 2 }}>{m.weight ?? '-'}</Text>
                <Text style={{ fontSize: 8, color: '#94a3b8', fontFamily: getFont('bold', isRTL) }}>{t('profile.units.kg')}</Text>
                {diff !== null && (
                  <Text style={{ fontSize: 8, fontFamily: getFont('black', isRTL), color: diffNum < 0 ? '#10b981' : diffNum > 0 ? '#ef4444' : '#94a3b8' }}>
                    {diffNum > 0 ? '+' : ''}
                    {diff}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Animated.View>
  );
}

// ─── Measurements Form ─────────────────────────────────────────────────────────

function MeasurementsForm({ onAdd, saving, isOnline }) {
  const { t, isRTL } = useTranslation();
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    weight: '',
    waist: '',
    chest: '',
  });

  const handleSubmit = () => {
    if (!form.weight) return;
    onAdd(form);
    setForm({ date: new Date().toISOString().slice(0, 10), weight: '', waist: '', chest: '' });
  };

  const inputStyle = {
    flex: 1,
    height: 46,
    paddingHorizontal: SPACING[3],
    fontSize: 14,
    fontFamily: getFont('medium', isRTL),
    color: '#1e293b',
    textAlign: isRTL ? 'right' : 'left',
    ...neuInsetStyle(NEU_BG, RADIUS.lg),
  };

  const fields = [
    [
      { key: 'date', placeholder: t('profile.measurements.date'), keyboard: 'default' },
      { key: 'weight', placeholder: t('profile.measurements.weightKg'), keyboard: 'decimal-pad' },
    ],
    [
      { key: 'waist', placeholder: t('profile.measurements.waistCm'), keyboard: 'decimal-pad' },
      { key: 'chest', placeholder: t('profile.measurements.chestCm'), keyboard: 'decimal-pad' },
    ],
  ];

  return (
    <Animated.View entering={FadeInDown.delay(60).duration(400).springify()} style={softCardShell}>
      <SoftCardHeader icon={Plus} title={t('profile.measurements.addTitle')} subtitle={t('profile.measurements.addSubtitle')} />

      <View style={{ padding: SPACING[4], paddingTop: SPACING[2], gap: SPACING[3] }}>
        {fields.map((row, ri) => (
          <View key={ri} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
            {row.map(({ key, placeholder, keyboard }) => (
              <TextInput key={key} style={inputStyle} placeholder={placeholder} placeholderTextColor='#94a3b8' keyboardType={keyboard} value={form[key]} onChangeText={v => setForm(s => ({ ...s, [key]: v }))} />
            ))}
          </View>
        ))}

        {/* offline notice */}
        {!isOnline && (
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: SPACING[2],
              backgroundColor: '#fffbeb',
              borderRadius: RADIUS.md,
              padding: SPACING[3],
              borderWidth: 1,
              borderColor: '#fef3c7',
            }}>
            <WifiOff size={13} color='#d97706' />
            <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL), color: '#92400e', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>{t('profile.sync.offlineNotice')}</Text>
          </View>
        )}

        {/* submit button */}
        <TouchableOpacity
          onPress={handleSubmit}
          disabled={saving}
          activeOpacity={0.85}
          style={{
            height: 50,
            borderRadius: RADIUS.xl,
            overflow: 'hidden',
            opacity: saving ? 0.7 : 1,
            shadowColor: COLORS.primary[900],
            shadowOpacity: 0.35,
            shadowRadius: 8,
            shadowOffset: { width: 2, height: 4 },
            elevation: 6,
          }}>
          <LinearGradient
            colors={[COLORS.primary[600], COLORS.primary[700]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: isRTL ? 'row-reverse' : 'row',
              gap: 8,
              borderWidth: 1.2,
              borderTopColor: 'rgba(255,255,255,0.35)',
              borderStartColor: 'rgba(255,255,255,0.25)',
              borderBottomColor: 'rgba(15,48,120,0.35)',
              borderEndColor: 'rgba(15,48,120,0.25)',
              borderRadius: RADIUS.xl,
            }}>
            {saving ? (
              <ActivityIndicator color='#fff' size='small' />
            ) : (
              <>
                <Plus size={18} color='#fff' />
                <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 14, color: '#fff' }}>{t('profile.actions.save')}</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

// ─── Measurements Table ────────────────────────────────────────────────────────

function MeasurementsTable({ measurements, onEdit, onDelete, editRowId, editRow, setEditRow, onSave, onCancel, saving }) {
  const { t, isRTL } = useTranslation();

  if (!measurements.length) {
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: SPACING[8],
          borderRadius: RADIUS.xl,
          borderWidth: 1.5,
          borderColor: '#f1f5f9',
          borderStyle: 'dashed',
          backgroundColor: '#fafafa',
          marginHorizontal: SPACING[4],
          marginBottom: SPACING[4],
        }}>
        <Ruler size={36} color='#cbd5e1' strokeWidth={1.5} />
        <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 14, color: '#64748b', marginTop: SPACING[3], textAlign: 'center' }}>{t('profile.measurements.empty')}</Text>
        <Text style={{ fontFamily: getFont('medium', isRTL), fontSize: 12, color: '#94a3b8', marginTop: 4, textAlign: 'center' }}>{t('profile.measurements.emptyHint')}</Text>
      </View>
    );
  }

  const inlineInput = (val, onChange) => (
    <TextInput
      style={{
        width: 72,
        height: 36,
        paddingHorizontal: SPACING[2],
        fontSize: 13,
        fontFamily: getFont('medium', isRTL),
        color: '#1e293b',
        textAlign: isRTL ? 'right' : 'left',
        ...neuInsetStyle(COLORS.primary[50], RADIUS.md),
      }}
      value={String(val)}
      onChangeText={onChange}
      keyboardType='decimal-pad'
    />
  );

  const headers = [t('profile.table.date'), t('profile.table.weight'), t('profile.table.waist'), t('profile.table.chest'), t('profile.table.actions')];

  return (
    <Animated.View entering={FadeInDown.delay(80).duration(400).springify()} style={softCardShell}>
      <SoftCardHeader icon={Ruler} title={t('profile.measurements.historyTitle')} subtitle={t('profile.measurements.historySubtitle')} />

      {/* ── Table ── */}
      <View style={{ overflow: 'hidden' }}>
        {/* column headers */}
        <View
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            backgroundColor: '#f8fafc',
            borderBottomWidth: 1,
            borderBottomColor: '#f1f5f9',
            paddingHorizontal: SPACING[4],
            paddingVertical: SPACING[3],
          }}>
          {headers.map((h, i) => (
            <Text
              key={i}
              style={{
                flex: i === 4 ? 0.7 : 1,
                fontSize: 10,
                fontFamily: getFont('black', isRTL),
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: 0.6,
                textAlign: isRTL ? 'right' : 'left',
              }}>
              {h}
            </Text>
          ))}
        </View>

        {/* rows */}
        {[...measurements].reverse().map((m, idx) => {
          const isEditing = editRowId === m.id;
          const last = idx === measurements.length - 1;
          return (
            <View
              key={m.id || idx}
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                paddingHorizontal: SPACING[4],
                paddingVertical: 12,
                borderBottomWidth: last ? 0 : 1,
                borderBottomColor: '#f8fafc',
                backgroundColor: isEditing ? COLORS.primary[50] : m._pending ? '#fffbeb' : NEU_BG,
              }}>
              {/* date */}
              <View style={{ flex: 1 }}>
                {isEditing ? (
                  <TextInput
                    style={{
                      width: 90,
                      height: 36,
                      paddingHorizontal: SPACING[2],
                      fontSize: 12,
                      fontFamily: getFont('medium', isRTL),
                      color: '#1e293b',
                      textAlign: isRTL ? 'right' : 'left',
                      ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.md),
                    }}
                    value={editRow.date}
                    onChangeText={v => setEditRow(s => ({ ...s, date: v }))}
                  />
                ) : (
                  <Text style={{ fontSize: 12, fontFamily: getFont('semiBold', isRTL), color: '#334155', textAlign: isRTL ? 'right' : 'left' }}>{m.date}</Text>
                )}
                {m._pending ? <Text style={{ fontSize: 9, color: '#d97706', fontFamily: getFont('medium', isRTL), textAlign: isRTL ? 'right' : 'left' }}>{t('profile.sync.pending')}</Text> : null}
              </View>

              {/* weight */}
              <View style={{ flex: 1 }}>
                {isEditing ? (
                  inlineInput(editRow.weight, v => setEditRow(s => ({ ...s, weight: v })))
                ) : (
                  <Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>
                    {m.weight ?? '-'}
                    <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8' }}>{t('profile.units.kg')}</Text>
                  </Text>
                )}
              </View>

              {/* waist */}
              <View style={{ flex: 1 }}>
                {isEditing ? (
                  inlineInput(editRow.waist, v => setEditRow(s => ({ ...s, waist: v })))
                ) : (
                  <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: '#475569', textAlign: isRTL ? 'right' : 'left' }}>
                    {m.waist ?? '-'}
                    <Text style={{ fontSize: 10, color: '#94a3b8' }}>{t('profile.units.cm')}</Text>
                  </Text>
                )}
              </View>

              {/* chest */}
              <View style={{ flex: 1 }}>
                {isEditing ? (
                  inlineInput(editRow.chest, v => setEditRow(s => ({ ...s, chest: v })))
                ) : (
                  <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: '#475569', textAlign: isRTL ? 'right' : 'left' }}>
                    {m.chest ?? '-'}
                    <Text style={{ fontSize: 10, color: '#94a3b8' }}>{t('profile.units.cm')}</Text>
                  </Text>
                )}
              </View>

              {/* actions */}
              <View style={{ flex: 0.7, flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'center', gap: 6 }}>
                {!isEditing ? (
                  <>
                    <NeuIconButton onPress={() => onEdit?.(m)} icon={Edit3} iconColor={COLORS.primary[600]} bg={COLORS.primary[50]} />
                    <NeuIconButton onPress={() => onDelete(m.id)} icon={Trash2} iconColor='#ef4444' bg='#fef2f2' />
                  </>
                ) : (
                  <>
                    <NeuIconButton onPress={onSave} disabled={saving} loading={saving} icon={Save} iconColor={COLORS.primary[700]} bg={COLORS.primary[100]} />
                    <NeuIconButton onPress={onCancel} icon={X} iconColor='#64748b' bg={NEU_BG} />
                  </>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

// ─── Photo Timeline Card ───────────────────────────────────────────────────────

function PhotoTimelineCard({ entry, onDelete, onPreview, cardWidth }) {
  const { t, isRTL } = useTranslation();
  const sides = ['front', 'back', 'left', 'right'];

  return (
    <View
      style={{
        width: cardWidth,
        overflow: 'hidden',
        marginEnd: SPACING[3],
        ...neuRaisedStyle(NEU_BG, 0.95, RADIUS.xl),
      }}>
      {/* ── card header ── */}
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          backgroundColor: '#f8fafc',
          borderBottomWidth: 1,
          borderBottomColor: '#f1f5f9',
          paddingHorizontal: SPACING[3],
          paddingVertical: SPACING[3],
        }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13, fontFamily: getFont('black', isRTL), color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>{entry.takenAt}</Text>
          {entry.note ? (
            <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
              {entry.note}
            </Text>
          ) : null}
        </View>

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
          {entry.weight != null && (
            <View
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: SPACING[2],
                paddingVertical: 6,
                ...neuRaisedStyle(COLORS.primary[50], 0.5, RADIUS.md),
              }}>
              <Scale size={12} color={COLORS.primary[500]} />
              <Text style={{ fontSize: 12, fontFamily: getFont('black', isRTL), color: COLORS.primary[700] }}>{entry.weight}</Text>
              <Text style={{ fontSize: 9, color: COLORS.primary[500] }}>{t('profile.units.kg')}</Text>
            </View>
          )}
          <NeuIconButton onPress={() => onDelete(entry.id)} icon={Trash2} iconColor='#ef4444' bg='#fef2f2' size={28} />
        </View>
      </View>

      {/* ── photo grid ── */}
      <View
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          flexWrap: 'wrap',
          gap: 6,
          padding: SPACING[3],
        }}>
        {sides.map(side => (
          <TouchableOpacity
            key={side}
            onPress={() => onPreview({ src: entry.sides?.[side], label: `${entry.takenAt} — ${t(`profile.sides.${side}`)}` })}
            style={{
              width: (cardWidth - SPACING[3] * 2 - 18) / 4,
              aspectRatio: 1,
              borderRadius: RADIUS.md,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: '#f1f5f9',
              backgroundColor: '#f8fafc',
            }}
            activeOpacity={0.85}>
            {entry.sides?.[side] ? (
              <Image source={{ uri: entry.sides[side] }} style={{ width: '100%', height: '100%' }} resizeMode='cover' />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <ImagePlus size={16} color='#cbd5e1' />
              </View>
            )}
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                start: 0,
                end: 0,
                backgroundColor: 'rgba(0,0,0,0.45)',
                paddingVertical: 3,
                paddingHorizontal: 4,
              }}>
              <Text style={{ fontSize: 8, fontFamily: getFont('bold', isRTL), color: '#fff' }}>{t(`profile.sides.${side}`)}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ─── Edit Profile Sheet ────────────────────────────────────────────────────────

function EditProfileSheet({ visible, user, onClose, onSave, saving }) {
  const { t, isRTL } = useTranslation();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    gender: '',
    birthDate: '',
    activityLevel: '',
    notes: '',
    caloriesTarget: '',
    proteinPerDay: '',
    carbsPerDay: '',
    fatsPerDay: '',
    FiberTarget: '',
    defaultRestSeconds: '',
  });
  const [showBirthDatePicker, setShowBirthDatePicker] = useState(false);
  useEffect(() => {
    if (visible && user) {
      setForm({
        name: user.name || '',
        phone: user.phone || '',
        gender: user.gender || '',
        birthDate: user.birthDate || '',
        activityLevel: user.activityLevel || '',
        notes: user.notes || '',
        caloriesTarget: String(user.caloriesTarget || ''),
        proteinPerDay: String(user.proteinPerDay || ''),
        carbsPerDay: String(user.carbsPerDay || ''),
        fatsPerDay: String(user.fatsPerDay || ''),
        FiberTarget: String(user.FiberTarget || ''),
        defaultRestSeconds: String(user.defaultRestSeconds || ''),
      });
    }
  }, [visible, user]);

  const inputStyle = {
    height: 46,
    paddingHorizontal: SPACING[3],
    fontSize: 14,
    fontFamily: getFont('medium', isRTL),
    color: '#1e293b',
    textAlign: isRTL ? 'right' : 'left',
    ...neuInsetStyle(NEU_BG, RADIUS.lg),
  };

  const SectionDivider = ({ label }) => (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2], marginTop: SPACING[2] }}>
      <Text style={{ fontSize: 10, fontFamily: getFont('black', isRTL), color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8 }}>{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: '#f1f5f9' }} />
    </View>
  );

  const genderOptions = [
    { value: 'male', label: t('profile.gender.male') },
    { value: 'female', label: t('profile.gender.female') },
  ];

  const activityOptions = [
    { value: 'sedentary', label: t('profile.activity.sedentary') },
    { value: 'light', label: t('profile.activity.light') },
    { value: 'moderate', label: t('profile.activity.moderate') },
    { value: 'active', label: t('profile.activity.active') },
    { value: 'very_active', label: t('profile.activity.veryActive') },
  ];

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('profile.edit.title')} icon={Edit3}>
      <View style={{ gap: 10 }}>
        <SectionDivider label={t('profile.edit.sections.personal')} />
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
          <TextInput style={[inputStyle, { flex: 1 }]} placeholder={t('profile.edit.name')} placeholderTextColor='#94a3b8' value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} />
          <TextInput style={[inputStyle, { flex: 1 }]} placeholder={t('profile.edit.phone')} placeholderTextColor='#94a3b8' keyboardType='phone-pad' value={form.phone} onChangeText={v => setForm(f => ({ ...f, phone: v }))} />
        </View>

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
          {genderOptions.map(opt => {
            const active = form.gender === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                onPress={() => setForm(f => ({ ...f, gender: opt.value }))}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  alignItems: 'center',
                  ...(active
                    ? {
                        backgroundColor: COLORS.primary[600],
                        borderRadius: RADIUS.lg,
                        borderWidth: 1,
                        borderColor: 'rgba(255,255,255,0.4)',
                        elevation: 6,
                      }
                    : neuRaisedStyle(NEU_BG, 0.5, RADIUS.lg)),
                }}>
                <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: active ? '#fff' : '#64748b' }}>{opt.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setShowBirthDatePicker(true)}
          style={[
            inputStyle,
            {
              justifyContent: 'center',
            },
          ]}>
          <Text
            style={{
              fontSize: 14,
              fontFamily: getFont('medium', isRTL),
              color: form.birthDate ? '#1e293b' : '#94a3b8',
            }}>
            {form.birthDate || t('profile.edit.birthDate')}
          </Text>
        </TouchableOpacity>

        {showBirthDatePicker && (
          <DateTimePicker
            value={form.birthDate ? new Date(form.birthDate) : new Date()}
            mode='date'
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            maximumDate={new Date()}
            onChange={(event, selectedDate) => {
              setShowBirthDatePicker(Platform.OS === 'ios');
              if (selectedDate) {
                const formatted = selectedDate.toISOString().slice(0, 10);
                setForm(f => ({ ...f, birthDate: formatted }));
              }
            }}
          />
        )}

        <TextInput
          style={[inputStyle, { height: 84, paddingTop: 12, textAlignVertical: 'top' }]}
          placeholder={t('profile.edit.notes')}
          placeholderTextColor='#94a3b8'
          multiline
          value={form.notes}
          onChangeText={v => setForm(f => ({ ...f, notes: v }))}
        />

        <SectionDivider label={t('profile.edit.sections.activity')} />
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
          {activityOptions.map(opt => (
            <TouchableOpacity
              key={opt.value}
              onPress={() => setForm(f => ({ ...f, activityLevel: opt.value }))}
              style={{
                paddingHorizontal: SPACING[3],
                paddingVertical: 8,
                borderRadius: RADIUS.full,
                borderWidth: 1.5,
                borderColor: form.activityLevel === opt.value ? COLORS.primary[400] : '#e2e8f0',
                backgroundColor: form.activityLevel === opt.value ? COLORS.primary[50] : '#fafafa',
              }}>
              <Text style={{ fontSize: 12, fontFamily: getFont(form.activityLevel === opt.value ? 'bold' : 'medium', isRTL), color: form.activityLevel === opt.value ? COLORS.primary[700] : '#64748b' }}>{opt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <SectionDivider label={t('profile.edit.sections.training')} />
        <TextInput
          style={inputStyle}
          placeholder={t('profile.edit.defaultRest')}
          placeholderTextColor='#94a3b8'
          keyboardType='number-pad'
          value={form.defaultRestSeconds}
          onChangeText={v => setForm(f => ({ ...f, defaultRestSeconds: v }))}
        />

        <SectionDivider label={t('profile.edit.sections.nutrition')} />
        <View
          style={{
            borderRadius: RADIUS.lg,
            backgroundColor: COLORS.primary[50],
            borderWidth: 1,
            borderColor: COLORS.primary[100],
            padding: SPACING[4],
            gap: 10,
          }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
            <TextInput style={[inputStyle, { flex: 1 }]} placeholder={t('profile.edit.calories')} placeholderTextColor='#94a3b8' keyboardType='decimal-pad' value={form.caloriesTarget} onChangeText={v => setForm(f => ({ ...f, caloriesTarget: v }))} />
            <TextInput style={[inputStyle, { flex: 1 }]} placeholder={t('profile.edit.protein')} placeholderTextColor='#94a3b8' keyboardType='decimal-pad' value={form.proteinPerDay} onChangeText={v => setForm(f => ({ ...f, proteinPerDay: v }))} />
          </View>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
            <TextInput style={[inputStyle, { flex: 1 }]} placeholder={t('profile.edit.carbs')} placeholderTextColor='#94a3b8' keyboardType='decimal-pad' value={form.carbsPerDay} onChangeText={v => setForm(f => ({ ...f, carbsPerDay: v }))} />
            <TextInput style={[inputStyle, { flex: 1 }]} placeholder={t('profile.edit.fats')} placeholderTextColor='#94a3b8' keyboardType='decimal-pad' value={form.fatsPerDay} onChangeText={v => setForm(f => ({ ...f, fatsPerDay: v }))} />
          </View>
          <TextInput style={inputStyle} placeholder={t('profile.edit.fiber')} placeholderTextColor='#94a3b8' keyboardType='decimal-pad' value={form.FiberTarget} onChangeText={v => setForm(f => ({ ...f, FiberTarget: v }))} />
        </View>

        <TouchableOpacity onPress={() => onSave(form)} disabled={saving} activeOpacity={0.8} style={{ borderRadius: RADIUS.xl, overflow: 'hidden', marginTop: SPACING[2] }}>
          <LinearGradient colors={['#2563eb', '#1a3fbf', '#0284c7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 52, alignItems: 'center', justifyContent: 'center', flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
            {saving ? (
              <ActivityIndicator color='#fff' />
            ) : (
              <>
                <Save size={18} color='#fff' />
                <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 15, color: '#fff' }}>{t('profile.actions.save')}</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </BottomSheet>
  );
}

// ─── Main Screen ───────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const { t, isRTL } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const photoCardWidth = Math.min(windowWidth - SPACING[8], 420);

  const [tab, setTab] = useState('overview');
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [measurements, setMeasurements] = useState([]);
  const [photoMonths, setPhotoMonths] = useState([]);

  const [editOpen, setEditOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [savingMeasure, setSavingMeasure] = useState(false);
  const [editRowId, setEditRowId] = useState(null);
  const [editRow, setEditRow] = useState({ date: '', weight: '', waist: '', chest: '' });
  const [savingEditRow, setSavingEditRow] = useState(false);

  const [confirmDeletePhotoId, setConfirmDeletePhotoId] = useState(null);
  const [confirmDeleteMeasurementId, setConfirmDeleteMeasurementId] = useState(null);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [isOnline, setIsOnline] = useState(true);
  const [pendingDrafts, setPendingDrafts] = useState([]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener(state => {
      setIsOnline(!!state.isConnected && state.isInternetReachable !== false);
    });
    AsyncStorage.getItem(pendingStorageKey())
      .then(raw => {
        if (!raw) return;
        try {
          setPendingDrafts(JSON.parse(raw));
        } catch {
          setPendingDrafts([]);
        }
      })
      .catch(() => {});
    return unsub;
  }, []);

  const syncPendingDrafts = useCallback(async () => {
    const drafts = [...pendingDrafts];
    if (!drafts.length) return;
    const synced = [];
    for (const draft of drafts) {
      try {
        const payload = {
          date: draft.date,
          weight: draft.weight ? Number(draft.weight) : undefined,
          waist: draft.waist ? Number(draft.waist) : undefined,
          chest: draft.chest ? Number(draft.chest) : undefined,
        };
        const created = await postMeasurement(payload);
        const newM = { id: created?.id || draft._localId, ...payload };
        setMeasurements(prev => {
          const without = prev.filter(m => m.id !== draft._localId);
          return [...without, newM];
        });
        synced.push(draft._localId);
      } catch {}
    }
    const remaining = drafts.filter(d => !synced.includes(d._localId));
    setPendingDrafts(remaining);
    const key = pendingStorageKey();
    if (remaining.length === 0) await AsyncStorage.removeItem(key);
    else await AsyncStorage.setItem(key, JSON.stringify(remaining));
  }, [pendingDrafts]);

  useEffect(() => {
    if (isOnline && pendingDrafts.length > 0) syncPendingDrafts();
  }, [isOnline, pendingDrafts.length, syncPendingDrafts]);

  const loadData = useCallback(
    async (isRefresh = false) => {
      try {
        if (!isRefresh) {
          const cachedProfile = await CacheManager.get(CACHE_KEYS.profile);
          const cachedMeasurements = await CacheManager.get(CACHE_KEYS.measurements);
          const cachedPhotos = await CacheManager.get(CACHE_KEYS.photos);
          if (cachedProfile.data) setUser(cachedProfile.data);
          if (cachedMeasurements.data) {
            let merged = cachedMeasurements.data;
            try {
              const rawPending = await AsyncStorage.getItem(pendingStorageKey());
              const pending = rawPending ? JSON.parse(rawPending) : [];
              if (pending.length) {
                const pendingRows = pending.map(d => ({
                  id: d._localId,
                  date: d.date,
                  weight: d.weight ? Number(d.weight) : undefined,
                  waist: d.waist ? Number(d.waist) : undefined,
                  chest: d.chest ? Number(d.chest) : undefined,
                  _pending: true,
                }));
                const ids = new Set(merged.map(m => m.id));
                merged = [...merged, ...pendingRows.filter(p => !ids.has(p.id))];
              }
            } catch {}
            setMeasurements(merged);
          }
          if (cachedPhotos.data) setPhotoMonths(cachedPhotos.data);
          // Only skip network when ALL keys have real, non-stale cached data (miss ≠ fresh).
          if (isFreshCache(cachedProfile) && isFreshCache(cachedMeasurements) && isFreshCache(cachedPhotos)) {
            setLoading(false);
            return;
          }
        }

        const me = await fetchMe();
        if (!me) {
          setLoading(false);
          return;
        }

        const computedName = me?.name && String(me.name).includes('@') ? me.email?.split('@')[0] : me?.name;
        const [exName, mpName, coach] = await Promise.all([fetchPlanName('exercise', me?.activeExercisePlanId), fetchPlanName('meal', me?.activeMealPlanId), fetchCoach(me?.coachId)]);

        const userData = {
          ...me,
          name: computedName || me?.email || t('profile.user'),
          activeExercisePlan: exName ? { name: exName } : null,
          activeMealPlan: mpName ? { name: mpName } : null,
          coach: coach ? { id: coach.id, name: coach.name || coach.email } : null,
        };

        setUser(userData);
        await CacheManager.set(CACHE_KEYS.profile, userData, 5 * 60 * 1000);

        const [mRes, pRes] = await Promise.allSettled([getMeasurements(), getPhotosTimeline()]);

        if (mRes.status === 'fulfilled') {
          const mData = (mRes.value || []).map(m => ({
            id: m.id,
            date: m.date?.slice(0, 10) ?? m.date,
            weight: m.weight,
            waist: m.waist,
            chest: m.chest,
          }));
          setMeasurements(mData);
          await CacheManager.set(CACHE_KEYS.measurements, mData, 5 * 60 * 1000);
        }

        if (pRes.status === 'fulfilled') {
          const pData = Array.isArray(pRes.value) ? pRes.value : [];
          setPhotoMonths(pData);
          await CacheManager.set(CACHE_KEYS.photos, pData, 5 * 60 * 1000);
        }
      } catch {
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [t],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(true);
  }, [loadData]);

  const handleSaveProfile = async form => {
    const prevUser = user;
    setSavingProfile(true);
    const payload = {};
    const numericFields = ['caloriesTarget', 'proteinPerDay', 'carbsPerDay', 'fatsPerDay', 'FiberTarget', 'defaultRestSeconds'];
    Object.entries(form).forEach(([key, val]) => {
      if (val !== '') payload[key] = numericFields.includes(key) ? Number(val) : val;
    });
    const optimistic = { ...user, ...payload };
    setUser(optimistic);
    setEditOpen(false);
    try {
      const { data } = await apiClient.put(`/auth/profile/${user.id}`, payload);
      const updated = { ...optimistic, ...(data || {}) };
      setUser(updated);
      await CacheManager.set(CACHE_KEYS.profile, updated, 5 * 60 * 1000);
    } catch {
      setUser(prevUser);
      setEditOpen(true);
    } finally {
      setSavingProfile(false);
    }
  };

  async function addMeasurement(form) {
    setSavingMeasure(true);
    const localId = `local-${Date.now()}`;
    const payload = {
      date: form.date,
      weight: form.weight ? Number(form.weight) : undefined,
      waist: form.waist ? Number(form.waist) : undefined,
      chest: form.chest ? Number(form.chest) : undefined,
    };
    const optimistic = { id: localId, ...payload, _pending: true };
    setMeasurements(prev => [...prev, optimistic]);

    if (!isOnline) {
      const draft = { ...form, _localId: localId };
      const next = [...pendingDrafts, draft];
      setPendingDrafts(next);
      await AsyncStorage.setItem(pendingStorageKey(), JSON.stringify(next));
      setSavingMeasure(false);
      return;
    }

    try {
      const created = await postMeasurement(payload);
      const newM = { id: created?.id || localId, ...payload };
      setMeasurements(prev => {
        const without = prev.filter(m => m.id !== localId);
        const next = [...without, newM];
        CacheManager.set(CACHE_KEYS.measurements, next.filter(m => !m._pending), 5 * 60 * 1000);
        return next;
      });
    } catch {
      setMeasurements(prev => prev.filter(m => m.id !== localId));
    } finally {
      setSavingMeasure(false);
    }
  }

  function startEditRow(m) {
    setEditRowId(m.id);
    setEditRow({ date: m.date || '', weight: String(m.weight ?? ''), waist: String(m.waist ?? ''), chest: String(m.chest ?? '') });
  }

  async function saveEditRow() {
    if (!editRowId) return;
    setSavingEditRow(true);
    const prevMeasurements = measurements;
    const payload = {
      date: editRow.date,
      weight: editRow.weight ? Number(editRow.weight) : undefined,
      waist: editRow.waist ? Number(editRow.waist) : undefined,
      chest: editRow.chest ? Number(editRow.chest) : undefined,
    };
    const optimistic = measurements.map(m => (m.id === editRowId ? { ...m, ...payload } : m));
    setMeasurements(optimistic);
    setEditRowId(null);
    try {
      await putMeasurement(editRowId, payload);
      await CacheManager.set(CACHE_KEYS.measurements, optimistic, 5 * 60 * 1000);
    } catch {
      setMeasurements(prevMeasurements);
      setEditRowId(editRowId);
    } finally {
      setSavingEditRow(false);
    }
  }

  async function confirmDeleteMeasurement() {
    if (!confirmDeleteMeasurementId) return;
    const prev = measurements;
    const updated = measurements.filter(m => m.id !== confirmDeleteMeasurementId);
    setMeasurements(updated);
    setConfirmDeleteMeasurementId(null);
    try {
      await deleteMeasurementApi(confirmDeleteMeasurementId);
      await CacheManager.set(CACHE_KEYS.measurements, updated, 5 * 60 * 1000);
    } catch {
      setMeasurements(prev);
    }
  }

  async function confirmDeletePhotoSet() {
    if (!confirmDeletePhotoId) return;
    const prev = photoMonths;
    const updated = photoMonths.filter(p => p.id !== confirmDeletePhotoId);
    setPhotoMonths(updated);
    setConfirmDeletePhotoId(null);
    try {
      await deletePhotoSetApi(confirmDeletePhotoId);
      await CacheManager.set(CACHE_KEYS.photos, updated, 5 * 60 * 1000);
    } catch {
      setPhotoMonths(prev);
    }
  }

  async function handlePickProgressPhotos() {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('profile.photos.uploadTitle'), t('profile.photos.permissionDenied'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.85,
        selectionLimit: 4,
      });
      if (result.canceled || !result.assets?.length) return;

      const sides = ['front', 'back', 'left', 'right'];
      const sideUris = {};
      result.assets.slice(0, 4).forEach((asset, i) => {
        if (asset?.uri) sideUris[sides[i]] = asset.uri;
      });

      setUploadingPhotos(true);
      await uploadProgressPhotos(sideUris);
      const pData = await getPhotosTimeline();
      setPhotoMonths(Array.isArray(pData) ? pData : pData?.data || photoMonths);
      await CacheManager.set(CACHE_KEYS.photos, pData, 5 * 60 * 1000);
      Alert.alert(t('profile.photos.uploadTitle'), t('profile.photos.uploadSuccess'));
    } catch {
      Alert.alert(t('profile.photos.uploadTitle'), t('profile.photos.uploadFailed'));
    } finally {
      setUploadingPhotos(false);
    }
  }

  function openLegal(kind) {
    const url = kind === 'terms' ? termsOfServiceUrl(isRTL ? 'ar' : 'en') : privacyPolicyUrl(isRTL ? 'ar' : 'en');
    Linking.openURL(url).catch(() => {});
  }

  function handleDeleteAccount() {
    Alert.alert(t('profile.legal.deleteConfirmTitle'), t('profile.legal.deleteConfirmBody'), [
      { text: t('profile.legal.deleteCancel'), style: 'cancel' },
      {
        text: t('profile.legal.deleteConfirmAction'),
        style: 'destructive',
        onPress: async () => {
          setDeletingAccount(true);
          try {
            await apiClient.delete('/auth/me', { silentErrors: true });
            await sessionTeardown({ unregisterPush: true, serverLogout: false, clearTenant: true });
            router.replace('/TenantDiscoveryScreen');
          } catch {
            Alert.alert(t('profile.legal.deleteAccount'), t('profile.legal.deleteFailed'));
          } finally {
            setDeletingAccount(false);
          }
        },
      },
    ]);
  }

  if (loading) return <LoadingSkeleton isRTL={isRTL} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <ScrollView showsVerticalScrollIndicator={false} decelerationRate={0.92} scrollEventThrottle={16} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary[500]} />}>
        {/* ── Header — same chrome as MyWorkouts StaticHeader ── */}
        <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: COLORS.primary[900], shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
          <LinearGradient
            colors={[COLORS.gradient.from, COLORS.primary[700], '#1a3fbf']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: RADIUS['2xl'],
              overflow: 'hidden',
              borderWidth: 1.5,
              borderTopColor: 'rgba(255,255,255,0.38)',
              borderStartColor: 'rgba(255,255,255,0.28)',
              borderBottomColor: 'rgba(15,34,128,0.45)',
              borderEndColor: 'rgba(15,34,128,0.35)',
              paddingBottom: SPACING[3],
            }}>
            <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -40, start: -80, backgroundColor: 'rgba(255,255,255,0.06)' }} />
            <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -40, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
            <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

            <View
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                padding: SPACING[4],
                paddingBottom: SPACING[2],
                gap: SPACING[3],
              }}>
              <Animated.View
                entering={ZoomIn.delay(40).duration(320)}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  ...HEADER_GLASS,
                }}>
                <User size={20} color="#fff" strokeWidth={2} />
                <View
                  style={{
                    position: 'absolute',
                    bottom: -1,
                    end: -1,
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    backgroundColor: COLORS.success,
                    borderWidth: 2,
                    borderColor: COLORS.primary[700],
                  }}
                />
              </Animated.View>

              <Animated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: getFont('black', isRTL),
                    fontSize: 20,
                    color: '#fff',
                    lineHeight: 24,
                    letterSpacing: -0.3,
                    textAlign: isRTL ? 'right' : 'left',
                  }}
                  numberOfLines={1}>
                  {user?.name || t('profile.user')}
                </Text>
                <Text
                  style={{
                    fontFamily: getFont('medium', isRTL),
                    fontSize: 10,
                    color: 'rgba(255,255,255,0.55)',
                    marginTop: 2,
                    textAlign: isRTL ? 'right' : 'left',
                  }}
                  numberOfLines={1}>
                  {user?.email}
                </Text>
              </Animated.View>

              <TouchableOpacity
                onPress={() => setEditOpen(true)}
                activeOpacity={0.85}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  ...HEADER_GLASS,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                }}>
                <Edit3 size={18} color="#fff" strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[2], backgroundColor: 'rgba(255,255,255,0.18)' }} />

            <ProfileHeaderTabs tab={tab} onTab={setTab} />

            <View style={{ paddingHorizontal: SPACING[4], gap: 6 }}>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 }}>
                <HeaderStatPill label={t('profile.stats.membership')} value={user?.membership || t('profile.stats.basic')} icon={Award} delay={50} />
                <HeaderStatPill label={t('profile.stats.coach')} value={user?.coach?.name || t('profile.stats.noCoach')} icon={User2} delay={100} />
              </View>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 }}>
                <HeaderStatPill label={t('profile.stats.workoutPlan')} value={user?.activeExercisePlan?.name || t('profile.stats.none')} icon={Dumbbell} delay={150} />
                <HeaderStatPill label={t('profile.stats.mealPlan')} value={user?.activeMealPlan?.name || t('profile.stats.none')} icon={Apple} delay={200} />
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Offline Badge */}
        {pendingDrafts.length > 0 && (
          <View style={{ paddingTop: SPACING[3] }}>
            <PendingBadge count={pendingDrafts.length} isOnline={isOnline} />
          </View>
        )}

        {/* ── Tab Content ── */}
        <View style={{ padding: SPACING[4], gap: SPACING[4] }}>
          {tab === 'overview' && (
            <Animated.View entering={FadeInDown.duration(350)} style={{ gap: SPACING[4] }}>
              <NutritionGoalsCard user={user} />
              <PersonalInfoCard user={user} />
              <SubscriptionCard user={user} />
              <WeightTrendChart data={measurements} />
            </Animated.View>
          )}

          {tab === 'body' && (
            <Animated.View entering={FadeInDown.duration(350)} style={{ gap: SPACING[4] }}>
              <MeasurementsForm onAdd={addMeasurement} saving={savingMeasure} isOnline={isOnline} />
              <MeasurementsTable measurements={measurements} onEdit={startEditRow} onDelete={id => setConfirmDeleteMeasurementId(id)} editRowId={editRowId} editRow={editRow} setEditRow={setEditRow} onSave={saveEditRow} onCancel={() => setEditRowId(null)} saving={savingEditRow} />
            </Animated.View>
          )}

          {tab === 'photos' && (
            <Animated.View entering={FadeInDown.duration(350)} style={{ gap: SPACING[4] }}>
              <Animated.View entering={FadeInDown.delay(60).duration(400).springify()} style={softCardShell}>
                <SoftCardHeader icon={Camera} title={t('profile.photos.uploadTitle')} subtitle={t('profile.photos.uploadSubtitle')} />

                <View style={{ padding: SPACING[4], paddingTop: SPACING[2] }}>
                  <TouchableOpacity
                    onPress={handlePickProgressPhotos}
                    disabled={uploadingPhotos || !isOnline}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={t('profile.photos.uploadCta')}
                    style={{
                      borderRadius: RADIUS.xl,
                      borderWidth: 1.5,
                      borderColor: '#e2e8f0',
                      borderStyle: 'dashed',
                      padding: SPACING[6],
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#fafafa',
                      opacity: uploadingPhotos || !isOnline ? 0.6 : 1,
                    }}>
                    <View
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: RADIUS.xl,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: SPACING[3],
                        ...neuRaisedStyle(COLORS.primary[50], 0.7, RADIUS.xl),
                      }}>
                      {uploadingPhotos ? (
                        <ActivityIndicator color={COLORS.primary[500]} />
                      ) : (
                        <Upload size={24} color={COLORS.primary[500]} />
                      )}
                    </View>
                    <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 13, color: '#475569', marginBottom: 4, textAlign: 'center' }}>
                      {uploadingPhotos ? t('profile.photos.uploading') : t('profile.photos.uploadCta')}
                    </Text>
                    <Text style={{ fontFamily: getFont('medium', isRTL), fontSize: 11, color: '#94a3b8', textAlign: 'center' }}>{t('profile.photos.uploadHint')}</Text>
                  </TouchableOpacity>
                </View>
              </Animated.View>

              <Animated.View entering={FadeInDown.delay(60).duration(400).springify()} style={softCardShell}>
                <SoftCardHeader icon={ImageIcon} title={t('profile.photos.timelineTitle')} subtitle={t('profile.photos.timelineSubtitle')} />

                <View style={{ padding: SPACING[4], paddingTop: SPACING[2] }}>
                  {!photoMonths.length ? (
                    <View
                      style={{
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingVertical: SPACING[8],
                        borderRadius: RADIUS.xl,
                        borderWidth: 1.5,
                        borderColor: '#f1f5f9',
                        borderStyle: 'dashed',
                        backgroundColor: '#fafafa',
                      }}>
                      <ImagePlus size={36} color='#cbd5e1' strokeWidth={1.5} />
                      <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 14, color: '#64748b', marginTop: SPACING[3], textAlign: 'center' }}>{t('profile.photos.empty')}</Text>
                    </View>
                  ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate={0.92} snapToInterval={photoCardWidth + SPACING[3]} contentContainerStyle={{ paddingEnd: SPACING[2], flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                      {photoMonths.map(entry => (
                        <PhotoTimelineCard key={entry.id} entry={entry} cardWidth={photoCardWidth} onDelete={id => setConfirmDeletePhotoId(id)} onPreview={() => {}} />
                      ))}
                    </ScrollView>
                  )}
                </View>
              </Animated.View>
            </Animated.View>
          )}

          <Animated.View entering={FadeInDown.delay(80).duration(400)} style={softCardShell}>
            <SoftCardHeader icon={Shield} title={t('profile.legal.title')} subtitle={t('profile.legal.subtitle')} accent="#64748b" />
            <View style={{ padding: SPACING[4], paddingTop: SPACING[2], gap: SPACING[2] }}>
              <TouchableOpacity
                onPress={() => openLegal('privacy')}
                accessibilityRole="link"
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: RADIUS.lg,
                  ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg),
                }}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
                  <Shield size={16} color={COLORS.primary[600]} />
                  <Text style={{ fontFamily: getFont('semiBold', isRTL), fontSize: 13, color: '#0f172a' }}>{t('profile.legal.privacy')}</Text>
                </View>
                <ChevronRight size={16} color="#94a3b8" style={{ transform: [{ scaleX: isRTL ? -1 : 1 }] }} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => openLegal('terms')}
                accessibilityRole="link"
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderRadius: RADIUS.lg,
                  ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg),
                }}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
                  <FileText size={16} color={COLORS.primary[600]} />
                  <Text style={{ fontFamily: getFont('semiBold', isRTL), fontSize: 13, color: '#0f172a' }}>{t('profile.legal.terms')}</Text>
                </View>
                <ChevronRight size={16} color="#94a3b8" style={{ transform: [{ scaleX: isRTL ? -1 : 1 }] }} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleDeleteAccount}
                disabled={deletingAccount}
                accessibilityRole="button"
                style={{
                  marginTop: SPACING[2],
                  paddingVertical: 14,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  backgroundColor: '#fef2f2',
                  borderWidth: 1,
                  borderColor: '#fecaca',
                }}>
                {deletingAccount ? (
                  <ActivityIndicator color="#b91c1c" />
                ) : (
                  <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 13, color: '#b91c1c' }}>{t('profile.legal.deleteAccount')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </ScrollView>

      <EditProfileSheet visible={editOpen} user={user} onClose={() => setEditOpen(false)} onSave={handleSaveProfile} saving={savingProfile} />

      <ConfirmSheet visible={!!confirmDeletePhotoId} title={t('profile.confirm.deleteTitle')} message={t('profile.confirm.deletePhotoMessage')} onConfirm={confirmDeletePhotoSet} onCancel={() => setConfirmDeletePhotoId(null)} confirmText={t('profile.actions.delete')} dangerous />

      <ConfirmSheet visible={!!confirmDeleteMeasurementId} title={t('profile.confirm.deleteTitle')} message={t('profile.confirm.deleteMeasurementMessage')} onConfirm={confirmDeleteMeasurement} onCancel={() => setConfirmDeleteMeasurementId(null)} confirmText={t('profile.actions.delete')} dangerous />
    </SafeAreaView>
  );
}
