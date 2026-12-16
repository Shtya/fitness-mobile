import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, BackHandler, Keyboard } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import NetInfo from '@react-native-community/netinfo';
import { CloudOff, Eye, EyeOff, Lock, Mail, PenLine, WifiOff } from 'lucide-react-native';
import apiClient from '../../helpers/apiClient';
import SecureStore from '../../helpers/secureStore';
import CacheManager from '../../helpers/cacheManager';
import { saveUser } from '../../screens/workouts/useUser';
import { useTranslation } from '../../helpers/i18n';
import { classifyRequestError, REQUEST_ERROR_KEYS, signInProblem } from '../../helpers/requestError';
import { UI, getFontObject } from '../../helpers/theme';
import { DEFAULT_BUNDLE, PLATFORM_HEADER } from '../../helpers/brandTheme';
import { discoverTenantByEmail, useTenantTheme } from '../../context/TenantThemeContext';
import SoftAlertHost, { Alert } from '../atoms/SoftAlert';
import { ContactIcons, useBrandContact } from '../atoms/BrandContact';
import {
  AuthStage, Field, HeroEmblem, HeroTitle, LegalLinks, Notice, PrimaryButton, SheetButton, SheetDivider, SheetHeading, SheetLink, SheetStep, SheetWell, StageTopBar, brandPalette, platformPalette, EMAIL_RE,
} from './AuthStage';

const LAST_EMAIL_CACHE_KEY = 'discovery_last_email_v1';
const LAST_EMAIL_TTL = 30 * 24 * 60 * 60 * 1000;

/**
 * Sign-in: the email, then the password. Both steps share one stage, so moving between them is a
 * change of colors and content in place, not a new screen. `startEmail` opens on the password.
 *
 * Step 1 is always the platform blue: whose look comes next is only known once the email is in.
 * Step 2 wears the coach's look that the email step found.
 */
export default function SignInFlow({ startEmail = '' }) {
  const { t } = useTranslation();
  const { appName, branding, assets } = useTenantTheme();
  const [email, setEmail] = useState(startEmail);
  const [step, setStep] = useState(startEmail ? 2 : 1);
  const [back, setBack] = useState(false);

  const toPassword = useCallback(value => {
    setEmail(value);
    setBack(false);
    setStep(2);
  }, []);
  const toEmail = useCallback(() => {
    setBack(true);
    setStep(1);
  }, []);

  const second = step === 2;
  // The platform's own tagline is English only; its translated one is used instead.
  const tagline = assets.isPlatformBrand && branding.tagline === DEFAULT_BUNDLE.branding.tagline ? t('auth.brandTagline') : branding.tagline;
  return (
    <>
      <AuthStage
        colors={second ? UI.headerColors : PLATFORM_HEADER}
        ink={second ? UI.onHeader : '#ffffff'}
        palette={second ? brandPalette() : platformPalette()}
        image={second ? assets.loginBackground : null}
        top={<StageTopBar />}
        hero={
          <>
            <HeroEmblem logo={second} />
            <HeroTitle title={second ? appName : t('auth.discovery.heroTitle')} lead={second ? tagline : t('auth.discovery.heroLead')} />
          </>
        }>
        <SheetStep step={step} back={back}>
          {second ? <PasswordStep email={email} onChangeEmail={toEmail} /> : <EmailStep email={email} setEmail={setEmail} onNext={toPassword} />}
        </SheetStep>
      </AuthStage>
      <SoftAlertHost />
    </>
  );
}

/**
 * The answer is the same shape for every address, so nothing here says whether an account exists;
 * an unknown one continues with the platform look.
 */
function EmailStep({ email, setEmail, onNext }) {
  const { previewBranding, discoveryToken } = useTenantTheme();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null); // { key, field?: boolean, retry?: boolean, offline?: boolean }
  const busy = useRef(false);

  useEffect(() => {
    CacheManager.get(LAST_EMAIL_CACHE_KEY)
      .then(cached => {
        if (typeof cached?.data === 'string') setEmail(current => current || cached.data.trim());
      })
      .catch(() => {});
  }, [setEmail]);

  const fail = problem => {
    setError(problem);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };

  const next = async () => {
    if (busy.current) return;
    setError(null);
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      fail({ field: true, key: 'auth.discovery.invalidEmail' });
      return;
    }
    Keyboard.dismiss();
    busy.current = true;
    setLoading(true);
    try {
      // A brand already chosen for this session decides at sign-in.
      if (!discoveryToken) await previewBranding(await discoverTenantByEmail(value));
      await CacheManager.set(LAST_EMAIL_CACHE_KEY, value, LAST_EMAIL_TTL);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      onNext(value);
    } catch (e) {
      const net = await NetInfo.fetch().catch(() => null);
      const reason = classifyRequestError(e, { isOnline: net?.isConnected });
      if (reason === 'client') {
        fail({ field: true, key: 'auth.discovery.invalidEmail' });
      } else {
        fail({ key: REQUEST_ERROR_KEYS[reason], retry: reason !== 'rateLimited', offline: reason === 'offline' });
      }
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  return (
    <>
      <SheetHeading step={1} title={t('auth.discovery.title')} lead={t('auth.discovery.lead')} />
      {error && !error.field ? <Notice icon={error.offline ? WifiOff : error.retry ? CloudOff : undefined} message={t(error.key)} /> : null}
      <Field
        first
        label={t('auth.email')}
        placeholder={t('auth.emailPlaceholder')}
        Icon={Mail}
        value={email}
        onChangeText={value => {
          setEmail(value);
          setError(null);
        }}
        error={error?.field ? t(error.key) : undefined}
        returnKeyType="next"
        onSubmitEditing={next}
        editable={!loading}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="username"
      />
      <PrimaryButton label={t(error?.retry ? 'auth.discovery.retry' : 'auth.discovery.next')} onPress={next} loading={loading} disabled={!EMAIL_RE.test(email.trim())} />
      <LegalLinks />
    </>
  );
}

function PasswordStep({ email, onChangeEmail }) {
  const { t, isRTL } = useTranslation();
  const { discoveryToken, adoptSession, endPreview } = useTenantTheme();
  const { direct, social } = useBrandContact();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldError, setFieldError] = useState('');
  const [apiError, setApiError] = useState(null); // { key } or { text }
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const busy = useRef(false);

  const changeEmail = useCallback(() => {
    if (!busy.current) {
      endPreview();
      onChangeEmail();
    }
    return true;
  }, [endPreview, onChangeEmail]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', changeEmail);
    const stopNet = NetInfo.addEventListener(state => setOffline(state.isConnected === false));
    return () => {
      back.remove();
      stopNet();
    };
  }, [changeEmail]);

  const signIn = async () => {
    if (busy.current) return;
    setApiError(null);
    if (!password.trim()) {
      setFieldError('auth.errors.passwordRequired');
      return;
    }
    Keyboard.dismiss();
    busy.current = true;
    setLoading(true);
    try {
      const { data } = await apiClient.post('/auth/login', { email, password, ...(discoveryToken ? { discoveryToken } : {}) }, { silentErrors: true });
      if (!data.accessToken || !data.refreshToken) throw new Error('no tokens');
      if (!(await SecureStore.saveTokens(data.accessToken, data.refreshToken))) throw new Error('save failed');
      await saveUser(data.user);
      await adoptSession();
      router.replace('/');
    } catch (err) {
      // Not a request failure: the answer had no tokens, or they could not be stored.
      if (!err?.response && !err?.config && !err?._offline) {
        setApiError({ key: 'auth.errors.loginFailed' });
        return;
      }
      const net = err?.response ? null : await NetInfo.fetch().catch(() => null);
      setApiError(signInProblem(err, { isOnline: net?.isConnected }));
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const forgotPassword = () => {
    Alert.alert(t('auth.forgotPassword'), t('auth.forgotPasswordConfirm'), [
      { text: t('auth.forgotCancel'), style: 'cancel' },
      {
        text: t('auth.forgotSendOtp'),
        onPress: async () => {
          try {
            await apiClient.post('/auth/forgot-password', { email }, { silentErrors: true });
            Alert.alert(t('auth.resetTitle'), t('auth.resetCheckEmail'));
          } catch (e) {
            const net = e?.response ? null : await NetInfo.fetch().catch(() => null);
            const reason = classifyRequestError(e, { isOnline: net?.isConnected });
            Alert.alert(t('auth.forgotPassword'), t(REQUEST_ERROR_KEYS[reason] || 'auth.errors.serverError'));
          }
        },
      },
    ]);
  };

  const contacts = [...direct, ...social];
  const p = brandPalette();
  return (
    <>
      <SheetHeading step={2} title={t('auth.passwordTitle')} lead={t('auth.passwordLead')} />

      <SheetButton
        onPress={changeEmail}
        accessibilityLabel={`${t('auth.changeEmail')}: ${email}`}
        style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'flex-start', gap: 10, minHeight: 54, paddingHorizontal: 12, marginBottom: 18 }}>
        <SheetWell size={34}>
          <Mail size={16} color={p.focus} strokeWidth={2.2} />
        </SheetWell>
        <Text style={[getFontObject('600'), { flex: 1, fontSize: 14, color: p.text, textAlign: isRTL ? 'right' : 'left' }]} numberOfLines={1}>
          {email}
        </Text>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
          <Text style={[getFontObject('700', isRTL), { fontSize: 13, color: p.focus }]}>{t('auth.changeEmail')}</Text>
          <PenLine size={14} color={p.focus} strokeWidth={2.4} />
        </View>
      </SheetButton>

      {offline ? <Notice icon={WifiOff} message={t('auth.offline')} /> : null}
      <Notice message={apiError && (apiError.text || t(apiError.key))} />

      <Field
        first
        label={t('auth.password')}
        placeholder={t('auth.passwordPlaceholder')}
        Icon={Lock}
        value={password}
        onChangeText={value => {
          setPassword(value);
          setFieldError('');
          setApiError(null);
        }}
        error={fieldError && t(fieldError)}
        secureTextEntry={!showPassword}
        autoComplete="password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={signIn}
        rightIcon={
          <SheetButton onPress={() => setShowPassword(v => !v)} hitSlop={6} radius={18} style={{ width: 36, height: 36, marginEnd: isRTL ? 0 : -6, marginStart: isRTL ? -6 : 0 }} accessibilityLabel={t(showPassword ? 'auth.hidePassword' : 'auth.showPassword')}>
            {showPassword ? <EyeOff size={19} color={p.muted} strokeWidth={2} /> : <Eye size={19} color={p.muted} strokeWidth={2} />}
          </SheetButton>
        }
      />
      <SheetLink strong label={t('auth.forgotPassword')} onPress={forgotPassword} style={{ alignSelf: isRTL ? 'flex-start' : 'flex-end', marginTop: 8 }} />

      <PrimaryButton label={t('auth.signInButton')} onPress={signIn} loading={loading} />

      <SheetDivider />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
        <Text style={[getFontObject('500', isRTL), { fontSize: 13, color: p.sub }]} numberOfLines={1}>{t('auth.noAccountCoach')}</Text>
        <SheetLink strong label={t('auth.contactCoachCta')} onPress={() => Alert.alert(t('auth.needAccount'), t('auth.contactCoachHint'))} />
      </View>
      {contacts.length ? <ContactIcons items={contacts} style={{ marginTop: 10 }} /> : null}
      <LegalLinks />
    </>
  );
}
