import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  StatusBar,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { KeyRound, Mail, ArrowRight, ArrowLeft, AlertCircle } from 'lucide-react-native';
import BrandLogo from '../components/atoms/BrandLogo';
import {
  discoverTenantByEmail,
  discoverTenantByLicense,
  useTenantTheme,
} from '../context/TenantThemeContext';
import CacheManager from '../helpers/cacheManager';
import { useTranslation } from '../helpers/i18n';
import { COLORS, getFontObject, SPACING, RADIUS } from '../helpers/theme';
import { neuRaisedStyle, neuInsetStyle, NEU_BG, NEU_PAGE } from '../helpers/NeuRaised';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LICENSE_RE = /^SF-[A-F0-9]{6}-[A-F0-9]{6}-[A-F0-9]{4}$/i;
const LAST_EMAIL_CACHE_KEY = 'discovery_last_email_v1';
const LAST_EMAIL_TTL = 30 * 24 * 60 * 60 * 1000;

function LangToggle({ locale, setLocale, isRTL }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        padding: 2,
        overflow: 'hidden',
        ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.md),
      }}>
      {['en', 'ar'].map(lang => {
        const active = locale === lang;
        return (
          <TouchableOpacity
            key={lang}
            onPress={() => {
              Haptics.selectionAsync();
              setLocale(lang);
            }}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: RADIUS.md - 2,
              backgroundColor: active ? COLORS.primary[600] : 'transparent',
            }}>
            <Text
              style={[
                getFontObject(active ? '700' : '500', isRTL),
                { fontSize: 12, color: active ? '#fff' : '#64748b' },
              ]}>
              {lang === 'ar' ? 'عربي' : 'EN'}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function TenantDiscoveryScreen() {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const { t, isRTL, locale, setLocale } = useTranslation();
  const { colors, setTenantBranding, assets, appName } = useTenantTheme();
  const [mode, setMode] = useState('email');
  const [email, setEmail] = useState('');
  const [licenseKey, setLicenseKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef(null);
  const inputAnchorY = useRef(0);

  const primary = colors.primary || COLORS.primary[500];
  const primaryDark = colors.primaryScale?.[700] || COLORS.primary[700];
  const textPrimary = colors.textPrimary || '#0f172a';
  const textSecondary = colors.textSecondary || '#64748b';
  const danger = colors.danger || COLORS.destructive || '#ef4444';

  const rowDir = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';
  const writingDirection = isRTL ? 'rtl' : 'ltr';
  const titleSize = winW < 360 ? 20 : 22;

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const cached = await CacheManager.get(LAST_EMAIL_CACHE_KEY);
        if (!dead && typeof cached?.data === 'string' && cached.data.trim()) {
          setEmail(cached.data.trim());
        }
      } catch {
      } finally {
        if (!dead) setBooting(false);
      }
    })();
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, event => {
      setKeyboardHeight(event?.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollInputIntoView = useCallback(() => {
    requestAnimationFrame(() => {
      const y = Math.max(0, inputAnchorY.current - 40);
      scrollRef.current?.scrollTo({ y, animated: true });
    });
  }, []);

  const goToLogin = useCallback((prefillEmail = '') => {
    const trimmed = (prefillEmail || '').trim();
    if (trimmed) {
      router.replace({ pathname: '/AuthScreen', params: { email: trimmed } });
    } else {
      router.replace('/AuthScreen');
    }
  }, []);

  const validateLocal = () => {
    if (mode === 'email') {
      const value = email.trim();
      if (!value || !EMAIL_RE.test(value)) {
        setError(t('auth.discovery.invalidEmail'));
        return false;
      }
      return true;
    }
    const key = licenseKey.trim().toUpperCase();
    if (!key || !LICENSE_RE.test(key)) {
      setError(t('auth.discovery.invalidLicenseFormat'));
      return false;
    }
    return true;
  };

  const onContinue = async () => {
    setError('');
    if (!validateLocal()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setLoading(true);
    try {
      if (mode === 'email') {
        const data = await discoverTenantByEmail(email.trim());
        if (!data?.found) {
          setError(t('auth.discovery.emailNotFound'));
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          return;
        }
        await CacheManager.set(LAST_EMAIL_CACHE_KEY, email.trim(), LAST_EMAIL_TTL);
        await setTenantBranding(data, data.discoveryToken || null);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        goToLogin(email.trim());
        return;
      }

      const data = await discoverTenantByLicense(licenseKey.trim().toUpperCase());
      if (!data?.found) {
        setError(t('auth.discovery.invalidLicense'));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
      await setTenantBranding(data, data.discoveryToken || null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      goToLogin('');
    } catch (e) {
      const status = e?.response?.status;
      const msg = e?.response?.data?.message;
      if (mode === 'license' && (status === 401 || status === 403)) {
        setError(msg || t('auth.discovery.invalidLicense'));
      } else {
        setError(msg || t('auth.discovery.resolveError'));
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  const canSubmit = mode === 'email' ? !!email.trim() : !!licenseKey.trim();
  const keyboardOpen = keyboardHeight > 0;

  if (booting) {
    const Bone = ({ w, h, r = 10, style }) => (
      <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: '#dbe3f0' }, style]} />
    );
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={['top', 'bottom']}>
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: SPACING[5] }}>
          <View style={{ padding: SPACING[5], ...neuRaisedStyle(NEU_BG, 0.95, RADIUS['2xl']) }}>
            <View style={{ flexDirection: rowDir, justifyContent: 'flex-end', marginBottom: SPACING[4] }}>
              <Bone w={96} h={34} r={10} />
            </View>
            <View style={{ flexDirection: rowDir, gap: 12, marginBottom: 20 }}>
              <Bone w={52} h={52} r={16} />
              <View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
                <Bone w='70%' h={20} />
                <Bone w='95%' h={12} />
              </View>
            </View>
            <View style={{ flexDirection: rowDir, gap: 8, marginBottom: 16 }}>
              <Bone w='48%' h={44} r={12} style={{ flex: 1 }} />
              <Bone w='48%' h={44} r={12} style={{ flex: 1 }} />
            </View>
            <Bone w='40%' h={12} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: 10 }} />
            <Bone w='100%' h={52} r={14} />
            <Bone w='100%' h={52} r={14} style={{ marginTop: 14 }} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={['top', 'bottom']}>
      <StatusBar barStyle='dark-content' backgroundColor={NEU_PAGE} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={0}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: keyboardOpen ? 'flex-start' : 'center',
            paddingHorizontal: SPACING[4],
            paddingTop: SPACING[5],
            paddingBottom: Math.max(insets.bottom, SPACING[6]) + (keyboardOpen ? keyboardHeight * 0.2 : 0),
          }}
          keyboardShouldPersistTaps='handled'
          keyboardDismissMode='on-drag'
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          showsVerticalScrollIndicator={false}>
          {/* Brand hero card */}
          <View
            style={{
              marginBottom: SPACING[3],
              borderRadius: RADIUS['2xl'],
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.28)',
              shadowColor: '#1e3a8a',
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.32,
              shadowRadius: 16,
              elevation: 12,
            }}>
            <LinearGradient
              colors={[primary, primaryDark, COLORS.secondary?.[400] || '#38bdf8']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                paddingHorizontal: SPACING[5],
                paddingTop: SPACING[5],
                paddingBottom: SPACING[5],
              }}>
              <View style={{ flexDirection: rowDir, alignItems: 'center', gap: SPACING[3] }}>
                <BrandLogo
                  uri={assets?.logo}
                  size={52}
                  borderRadius={RADIUS.xl}
                  fallbackName={appName}
                  style={{
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.35)',
                  }}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      getFontObject('900', isRTL),
                      {
                        fontSize: titleSize,
                        color: '#fff',
                        textAlign,
                        letterSpacing: -0.4,
                        lineHeight: 28,
                      },
                    ]}>
                    {t('auth.discovery.title')}
                  </Text>
                  <Text
                    style={[
                      getFontObject('500', isRTL),
                      {
                        fontSize: 12.5,
                        color: 'rgba(255,255,255,0.75)',
                        textAlign,
                        marginTop: 4,
                        lineHeight: 18,
                      },
                    ]}>
                    {t('auth.discovery.subtitle')}
                  </Text>
                </View>
              </View>
            </LinearGradient>
          </View>

          {/* Form card */}
          <View
            onLayout={event => {
              inputAnchorY.current = event.nativeEvent.layout.y;
            }}
            style={{
              padding: SPACING[5],
              ...neuRaisedStyle(NEU_BG, 0.95, RADIUS['2xl']),
            }}>
            <View style={{ flexDirection: rowDir, justifyContent: 'flex-end', marginBottom: SPACING[4] }}>
              <LangToggle locale={locale} setLocale={setLocale} isRTL={isRTL} />
            </View>

            {/* Mode tabs */}
            <View style={{ flexDirection: rowDir, gap: SPACING[2], marginBottom: SPACING[4] }}>
              {[
                { key: 'email', label: t('auth.discovery.tabEmail'), Icon: Mail },
                { key: 'license', label: t('auth.discovery.tabLicense'), Icon: KeyRound },
              ].map(item => {
                const active = mode === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setMode(item.key);
                      setError('');
                    }}
                    style={{
                      flex: 1,
                      height: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: rowDir,
                      gap: 6,
                      ...(active
                        ? {
                            backgroundColor: primary,
                            borderRadius: RADIUS.lg,
                            borderWidth: 1,
                            borderColor: 'rgba(255,255,255,0.35)',
                            elevation: 6,
                          }
                        : neuRaisedStyle(NEU_BG, 0.5, RADIUS.lg)),
                    }}>
                    <item.Icon size={15} color={active ? '#fff' : '#64748b'} strokeWidth={2.2} />
                    <Text
                      style={[
                        getFontObject('700', isRTL),
                        { fontSize: 13, color: active ? '#fff' : '#64748b' },
                      ]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text
              style={[
                getFontObject('700', isRTL),
                {
                  fontSize: 12.5,
                  color: textPrimary,
                  textAlign,
                  marginBottom: SPACING[2],
                },
              ]}>
              {mode === 'email' ? t('auth.discovery.emailLabel') : t('auth.discovery.licenseLabel')}
            </Text>
            <Text
              style={[
                getFontObject('500', isRTL),
                {
                  fontSize: 11.5,
                  color: textSecondary,
                  textAlign,
                  marginBottom: SPACING[3],
                  lineHeight: 17,
                },
              ]}>
              {mode === 'email' ? t('auth.discovery.hintEmail') : t('auth.discovery.hintLicense')}
            </Text>

            <View
              style={{
                flexDirection: rowDir,
                alignItems: 'center',
                height: 52,
                paddingHorizontal: SPACING[3],
                marginBottom: SPACING[3],
                gap: SPACING[2],
                ...neuInsetStyle(NEU_BG, RADIUS.lg),
                borderColor: error ? danger : 'rgba(100,116,139,0.18)',
                borderWidth: error ? 1.5 : 1,
              }}>
              {mode === 'email' ? (
                <Mail size={17} color={error ? danger : '#94a3b8'} strokeWidth={2} />
              ) : (
                <KeyRound size={17} color={error ? danger : '#94a3b8'} strokeWidth={2} />
              )}
              <TextInput
                value={mode === 'email' ? email : licenseKey}
                onChangeText={v => {
                  if (mode === 'email') setEmail(v);
                  else setLicenseKey(v);
                  if (error) setError('');
                }}
                onFocus={scrollInputIntoView}
                autoCapitalize={mode === 'license' ? 'characters' : 'none'}
                autoCorrect={false}
                keyboardType={mode === 'email' ? 'email-address' : 'default'}
                placeholder={
                  mode === 'email'
                    ? t('auth.discovery.emailPlaceholder')
                    : t('auth.discovery.licensePlaceholder')
                }
                placeholderTextColor='#94a3b8'
                style={[
                  getFontObject('500', isRTL),
                  {
                    flex: 1,
                    fontSize: 15,
                    color: textPrimary,
                    textAlign,
                    writingDirection,
                    paddingVertical: 0,
                  },
                ]}
              />
            </View>

            {!!error && (
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: 'flex-start',
                  gap: 8,
                  marginBottom: SPACING[3],
                  paddingHorizontal: SPACING[3],
                  paddingVertical: SPACING[3],
                  ...neuRaisedStyle('#fff5f5', 0.55, RADIUS.lg),
                  borderColor: '#fecaca',
                }}>
                <AlertCircle size={14} color={danger} strokeWidth={2.4} style={{ marginTop: 1 }} />
                <Text
                  style={[
                    getFontObject('600', isRTL),
                    { flex: 1, fontSize: 12.5, color: danger, textAlign, lineHeight: 18 },
                  ]}>
                  {error}
                </Text>
              </View>
            )}

            <TouchableOpacity
              onPress={onContinue}
              disabled={loading || !canSubmit}
              activeOpacity={0.9}
              style={{
                height: 52,
                borderRadius: RADIUS.xl,
                overflow: 'hidden',
                opacity: loading || !canSubmit ? 0.55 : 1,
                shadowColor: primaryDark,
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.35,
                shadowRadius: 14,
                elevation: 10,
              }}>
              <LinearGradient
                colors={[primary, primaryDark]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: rowDir,
                  gap: SPACING[2],
                }}>
                {loading ? (
                  <ActivityIndicator color='#fff' />
                ) : (
                  <>
                    <Text style={[getFontObject('800', isRTL), { fontSize: 15, color: '#fff' }]}>
                      {t('auth.discovery.continue')}
                    </Text>
                    {isRTL ? (
                      <ArrowLeft size={18} color='#fff' strokeWidth={2.6} />
                    ) : (
                      <ArrowRight size={18} color='#fff' strokeWidth={2.6} />
                    )}
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => goToLogin(mode === 'email' ? email : '')}
              style={{ marginTop: SPACING[4], alignItems: 'center', paddingVertical: SPACING[2] }}>
              <Text
                style={[
                  getFontObject('600', isRTL),
                  { fontSize: 12.5, color: textSecondary, textAlign: 'center' },
                ]}>
                {t('auth.discovery.skip')}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
