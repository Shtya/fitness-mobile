import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import apiClient from '../helpers/apiClient';
import SecureStore from '../helpers/secureStore';
import ENV from '../helpers/env';
import { applyTheme } from '../helpers/theme';
import { loadBrandFonts } from '../helpers/brandFonts';
import { textOverrides } from '../helpers/brandTexts';
import { setBrandStrings } from '../helpers/i18n';
import { buildTheme, contrastRatio, DEFAULT_APP_NAME, DEFAULT_BUNDLE, normalizeBundle, resolveMode, themeKeyOf, withAlpha } from '../helpers/brandTheme';

export { mixHex, withAlpha, buildColorScale } from '../helpers/brandTheme';

/** The last signed-in client's branding. Kept after sign-out so the same phone opens branded. */
export const TENANT_STORAGE_KEY = '@so7bafit_tenant_branding_v1';
/** Light or dark chosen in the menu, for this phone. */
export const THEME_MODE_KEY = '@so7bafit_theme_mode';

const normalize = bundle => normalizeBundle(bundle, ENV.API_ROOT);
const withTimeout = (promise, ms) => Promise.race([Promise.resolve(promise).catch(() => null), new Promise(done => setTimeout(done, ms))]);

/** Everything a branded screen needs on its first frame. Never holds the user up for long. */
async function preload(branding) {
  const images = [branding.logoLightUrl, branding.logoDarkUrl, branding.loginBackgroundUrl, branding.splashLogoUrl, branding.headerImageUrl].filter(Boolean);
  await Promise.all([
    withTimeout(loadBrandFonts(branding.typography), 3000),
    images.length ? withTimeout(Image.prefetch(images, 'memory-disk'), 2500) : null,
  ]);
}

export const TenantThemeContext = createContext(null);

export function TenantThemeProvider({ children }) {
  'use no memo'; // Applies the theme while rendering, before any screen reads it.

  const [saved, setSaved] = useState(null); // the signed-in organization, also on disk
  const [preview, setPreview] = useState(null); // the one being signed in to; memory only
  const [discoveryToken, setDiscoveryToken] = useState(null);
  const [ready, setReady] = useState(false);
  const previewRef = useRef(null);
  const latestRefresh = useRef(0);
  const systemScheme = useColorScheme();
  // The person's own choice from the menu; null follows the organization's setting.
  const [userMode, setUserModeState] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const mine = await AsyncStorage.getItem(THEME_MODE_KEY);
        if (mine === 'light' || mine === 'dark') setUserModeState(mine);
        const raw = await AsyncStorage.getItem(TENANT_STORAGE_KEY);
        if (raw) {
          const bundle = normalize(JSON.parse(raw));
          await withTimeout(loadBrandFonts(bundle.branding.typography), 3000);
          setSaved(bundle);
        }
      } catch {}
      setReady(true);
    })();
  }, []);

  const showPreview = useCallback(bundle => {
    previewRef.current = bundle;
    setPreview(bundle);
  }, []);

  const save = useCallback(async bundle => {
    // Replaces the previous organization as a whole; nothing is merged across organizations.
    setSaved(bundle);
    try {
      await AsyncStorage.setItem(TENANT_STORAGE_KEY, JSON.stringify({ ...bundle, cachedAt: Date.now() }));
    } catch {}
  }, []);

  /** Before signing in: wear this organization's look without keeping it. */
  const previewBranding = useCallback(
    async (raw, token = null) => {
      const bundle = normalize(raw);
      await preload(bundle.branding);
      setDiscoveryToken(token);
      showPreview(bundle);
    },
    [showPreview],
  );

  /** Back to what the phone last signed in with, or the platform look. */
  const endPreview = useCallback(() => {
    setDiscoveryToken(null);
    showPreview(null);
  }, [showPreview]);

  /**
   * The server picks the organization from the session, so this can only return the client's own.
   * Offline or on error the current look stays.
   */
  const refreshBranding = useCallback(async () => {
    const mine = ++latestRefresh.current;
    try {
      const { accessToken } = await SecureStore.getTokens();
      if (!accessToken) return null;
      const { data } = await apiClient.get('/tenant/branding', { silentErrors: true });
      if (!data?.branding) return null;
      const bundle = normalize(data);
      await preload(bundle.branding);
      // Signed out, or someone else signed in meanwhile: this answer is not theirs.
      if (mine !== latestRefresh.current || !(await SecureStore.getTokens()).accessToken) return null;
      await save(bundle);
      showPreview(null);
      return data;
    } catch {
      return null;
    }
  }, [save, showPreview]);

  /** Right after signing in, before the first screen. Never leaves the previous client's look. */
  const adoptSession = useCallback(async () => {
    setDiscoveryToken(null);
    if ((await refreshBranding()) || !previewRef.current) return;
    await save(previewRef.current);
    showPreview(null);
  }, [refreshBranding, save, showPreview]);

  /** Light or dark from the menu: kept on the phone, every screen changes at once (they re-mount through themeKey). */
  const setUserMode = useCallback(next => {
    const value = next === 'light' || next === 'dark' ? next : null;
    setUserModeState(value);
    (value ? AsyncStorage.setItem(THEME_MODE_KEY, value) : AsyncStorage.removeItem(THEME_MODE_KEY)).catch(() => {});
  }, []);

  const clearTenant = useCallback(async () => {
    endPreview();
    setSaved(null);
    try {
      await AsyncStorage.removeItem(TENANT_STORAGE_KEY);
    } catch {}
  }, [endPreview]);

  // Pick up dashboard edits whenever the app opens or comes back.
  useEffect(() => {
    if (!ready) return undefined;
    refreshBranding();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') refreshBranding();
    });
    return () => sub.remove();
  }, [ready, refreshBranding]);

  const bundle = preview || saved || normalize(DEFAULT_BUNDLE);
  const { tenant, branding } = bundle;
  const mode = resolveMode(userMode || branding.themeMode, systemScheme);
  const { brandingVersion: _ignored, ...look } = branding;
  const themeKey = themeKeyOf(look, mode);

  const value = useMemo(() => {
    const theme = buildTheme(branding, mode);
    applyTheme(theme);
    setBrandStrings({ overrides: textOverrides(branding.texts), vars: { app: branding.appName, supportEmail: branding.supportEmail || 'info@so7bafit.com' } });
    return {
      tenant,
      branding,
      mode,
      isDark: theme.isDark,
      themeKey,
      theme,
      appName: branding.appName,
      colors: legacyColors(theme),
      palette: legacyPalette(theme),
      assets: buildAssets(branding),
    };
    // themeKey covers every visible part of branding and mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeKey, tenant.id]);

  const api = useMemo(
    () => ({ ...value, ready, discoveryToken, hasSavedBrand: !!saved, previewBranding, endPreview, adoptSession, refreshBranding, clearTenant, userMode, setUserMode }),
    [value, ready, discoveryToken, saved, previewBranding, endPreview, adoptSession, refreshBranding, clearTenant, userMode, setUserMode],
  );

  // The native splash stays up until the remembered brand is in place, so no other look flashes by.
  return <TenantThemeContext.Provider value={api}>{ready ? children : null}</TenantThemeContext.Provider>;
}

function buildAssets(b) {
  const light = b.logoLightUrl || b.logoDarkUrl;
  const dark = b.logoDarkUrl || b.logoLightUrl;
  return {
    logo: light,
    /** The logo variant that reads on this background color. */
    logoFor: background => (contrastRatio(background, '#ffffff') > 2.2 ? dark : light),
    /** Only the upload made for the loading screen; without one the loader picks the logo that reads on its colors. */
    loadingLogo: b.splashLogoUrl,
    loginBackground: b.loginBackgroundUrl,
    headerImage: b.headerImageUrl,
    placeholder: b.placeholderImageUrl,
    /** The bundled So7baFit mark may only stand in for So7baFit itself. */
    isPlatformBrand: b.appName === DEFAULT_APP_NAME,
  };
}

/** `colors` shape used by existing screens, already resolved for light or dark. */
function legacyColors(t) {
  return {
    primary: t.primary, primaryForeground: t.onPrimary, secondary: t.secondary, secondaryForeground: t.onSecondary,
    accent: t.accent, accentForeground: t.onAccent,
    background: t.background, surface: t.surface, card: t.card, textPrimary: t.text, textSecondary: t.textSub, mutedText: t.textMuted,
    border: t.border, divider: t.divider, success: t.success.base, warning: t.warning.base, danger: t.danger.base, info: t.info.base,
    primaryScale: t.primaryScale, secondaryScale: t.secondaryScale,
    gradient: { from: t.primary, via: t.primaryScale[700], to: t.secondary },
  };
}

/** Flat palette for navigation chrome and older screens. */
function legacyPalette(t) {
  const p = t.primaryScale;
  return {
    primary: t.primary, primaryFg: t.primaryFg, primaryDark: p.ink, primaryDeep: p[800], primaryLight: p[400], primary50: p[50], primary100: p[100], primary200: p[200], primary300: p[300],
    secondary: t.secondary, secondaryDark: t.secondaryScale[700], accent: t.accent, onPrimary: t.onPrimary, onSecondary: t.onSecondary,
    background: t.background, surface: t.surface, card: t.card, text: t.text, textSecondary: t.textSub, muted: t.textMuted,
    border: t.border, divider: t.divider, success: t.success.base, warning: t.warning.base, danger: t.danger.base, info: t.info.base,
    gradient: [t.primary, p[700], t.secondary], radius: t.radius, alpha: (hex, a) => withAlpha(hex || t.primary, a),
  };
}

export function useTenantTheme() {
  return useContext(TenantThemeContext);
}

export async function discoverTenantByEmail(email) {
  const { data } = await apiClient.post('/auth/discover-tenant', { email }, { silentErrors: true });
  return data;
}
