import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../helpers/apiClient';
import { COLORS as BASE_COLORS, RADIUS as BASE_RADIUS } from '../helpers/theme';

const STORAGE_KEY = '@so7bafit_tenant_branding_v1';

function hexToRgb(hex = '#000000') {
  const raw = String(hex || '').replace('#', '').trim();
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map(c => c + c)
          .join('')
      : raw.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex({ r, g, b }) {
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Mix `hex` toward `target` by `amount` (0..1). */
export function mixHex(hex, target, amount = 0.5) {
  const a = hexToRgb(hex);
  const t = hexToRgb(target);
  return rgbToHex({
    r: a.r + (t.r - a.r) * amount,
    g: a.g + (t.g - a.g) * amount,
    b: a.b + (t.b - a.b) * amount,
  });
}

export function withAlpha(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r},${g},${b},${a})`;
}

export function buildColorScale(base, fallbackScale = BASE_COLORS.primary) {
  const root = base || fallbackScale[500];
  return {
    50: mixHex(root, '#ffffff', 0.92),
    100: mixHex(root, '#ffffff', 0.84),
    200: mixHex(root, '#ffffff', 0.7),
    300: mixHex(root, '#ffffff', 0.48),
    400: mixHex(root, '#ffffff', 0.28),
    500: root,
    600: mixHex(root, '#000000', 0.14),
    700: mixHex(root, '#000000', 0.28),
    800: mixHex(root, '#000000', 0.42),
    900: mixHex(root, '#000000', 0.56),
  };
}

export const DEFAULT_BRANDING = {
  tenant: { id: null, name: 'So7baFit', slug: 'so7bafit', status: 'active' },
  branding: {
    appName: 'So7baFit',
    shortName: 'So7ba',
    tagline: 'Train smarter. Live stronger.',
    logoLightUrl: null,
    colors: {
      primary: BASE_COLORS.primary[500],
      primaryForeground: '#ffffff',
      secondary: BASE_COLORS.secondary[500],
      secondaryForeground: '#ffffff',
      accent: BASE_COLORS.secondary[400],
      accentForeground: '#ffffff',
      background: '#f8fafc',
      surface: '#ffffff',
      card: '#ffffff',
      textPrimary: '#0f172a',
      textSecondary: '#475569',
      mutedText: '#94a3b8',
      border: '#e2e8f0',
      divider: '#e2e8f0',
      success: '#10b981',
      warning: '#f59e0b',
      danger: '#ef4444',
      info: '#3b82f6',
    },
    radius: { border: BASE_RADIUS.md, button: BASE_RADIUS.lg, card: BASE_RADIUS['2xl'] },
    brandingVersion: 1,
  },
};

function buildColors(brandingColors = {}) {
  const merged = {
    ...DEFAULT_BRANDING.branding.colors,
    ...brandingColors,
  };
  const primaryScale = buildColorScale(merged.primary, BASE_COLORS.primary);
  const secondaryScale = buildColorScale(merged.secondary, BASE_COLORS.secondary);

  return {
    ...merged,
    primaryScale,
    secondaryScale,
    // Convenience aliases used across navigator / screens
    gradient: {
      from: merged.primary,
      via: primaryScale[700],
      to: merged.secondary,
    },
  };
}

/** Flat palette for navigation chrome — always derived from tenant branding. */
export function buildNavPalette(colors = {}) {
  const c = buildColors(colors);
  const p = c.primaryScale;
  const s = c.secondaryScale;
  return {
    primary: c.primary,
    primaryDark: p[700],
    primaryDeep: p[800],
    primaryLight: p[400],
    primary50: p[50],
    primary100: p[100],
    primary200: p[200],
    primary300: p[300],
    secondary: c.secondary,
    secondaryDark: s[700],
    accent: c.accent,
    onPrimary: c.primaryForeground || '#ffffff',
    onSecondary: c.secondaryForeground || '#ffffff',
    background: c.background,
    surface: c.surface,
    card: c.card,
    text: c.textPrimary,
    textSecondary: c.textSecondary,
    muted: c.mutedText,
    border: c.border,
    divider: c.divider || c.border,
    success: c.success,
    warning: c.warning,
    danger: c.danger,
    info: c.info,
    gradient: [c.primary, p[700], c.secondary],
    radius: {
      border: DEFAULT_BRANDING.branding.radius.border,
      button: DEFAULT_BRANDING.branding.radius.button,
      card: DEFAULT_BRANDING.branding.radius.card,
    },
    alpha: (hex, a) => withAlpha(hex || c.primary, a),
  };
}

const TenantThemeContext = createContext({
  ...DEFAULT_BRANDING,
  colors: buildColors(DEFAULT_BRANDING.branding.colors),
  palette: buildNavPalette(DEFAULT_BRANDING.branding.colors),
  appName: 'So7baFit',
  discoveryToken: null,
  ready: false,
  setTenantBranding: () => {},
  clearTenant: async () => {},
  refreshBranding: async () => {},
});

export function TenantThemeProvider({ children }) {
  const [tenant, setTenant] = useState(DEFAULT_BRANDING.tenant);
  const [branding, setBranding] = useState(DEFAULT_BRANDING.branding);
  const [discoveryToken, setDiscoveryToken] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.tenant) setTenant(parsed.tenant);
          if (parsed?.branding) setBranding(parsed.branding);
          if (parsed?.discoveryToken) setDiscoveryToken(parsed.discoveryToken);
        }
      } catch {}
      setReady(true);
    })();
  }, []);

  const persist = useCallback(async next => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const setTenantBranding = useCallback(
    async (bundle, token = null) => {
      if (!bundle) return;
      const nextTenant = bundle.tenant || DEFAULT_BRANDING.tenant;
      const nextBranding = {
        ...DEFAULT_BRANDING.branding,
        ...(bundle.branding || {}),
        colors: {
          ...DEFAULT_BRANDING.branding.colors,
          ...(bundle.branding?.colors || {}),
        },
        radius: {
          ...DEFAULT_BRANDING.branding.radius,
          ...(bundle.branding?.radius || {}),
        },
      };
      setTenant(nextTenant);
      setBranding(nextBranding);
      if (token !== undefined) setDiscoveryToken(token);
      await persist({
        tenant: nextTenant,
        branding: nextBranding,
        discoveryToken: token === undefined ? discoveryToken : token,
        brandingVersion: nextBranding.brandingVersion,
        cachedAt: Date.now(),
      });
    },
    [discoveryToken, persist],
  );

  const clearTenant = useCallback(async () => {
    setTenant(DEFAULT_BRANDING.tenant);
    setBranding(DEFAULT_BRANDING.branding);
    setDiscoveryToken(null);
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, []);

  const refreshBranding = useCallback(async () => {
    try {
      // Prefer authenticated tenant branding (fresh after dashboard edits)
      try {
        const { data } = await apiClient.get('/tenant/branding');
        if (data?.branding) {
          await setTenantBranding(data, discoveryToken);
          return data;
        }
      } catch {
        // fall through to public slug endpoint
      }

      if (tenant?.slug) {
        const { data } = await apiClient.get(`/public/tenants/${tenant.slug}/branding`);
        await setTenantBranding(data, discoveryToken);
        return data;
      }
    } catch {}
    return null;
  }, [discoveryToken, setTenantBranding, tenant?.slug]);

  // Re-fetch when app returns to foreground so branding edits apply without reinstall
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    const run = () => {
      if (!cancelled) refreshBranding();
    };
    run();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') run();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
    // Intentionally only when storage hydrate completes — avoid refreshBranding identity loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const colors = useMemo(() => buildColors(branding?.colors), [branding?.colors]);
  const palette = useMemo(
    () => ({
      ...buildNavPalette(branding?.colors),
      radius: {
        border: branding?.radius?.border ?? DEFAULT_BRANDING.branding.radius.border,
        button: branding?.radius?.button ?? DEFAULT_BRANDING.branding.radius.button,
        card: branding?.radius?.card ?? DEFAULT_BRANDING.branding.radius.card,
      },
    }),
    [branding?.colors, branding?.radius],
  );

  const value = useMemo(
    () => ({
      ready,
      tenant,
      branding,
      discoveryToken,
      colors,
      palette,
      appName: branding?.appName || 'So7baFit',
      assets: {
        // Remote tenant logo wins; otherwise the bundled So7baFit mark (assets/logo.png).
        logo: branding?.logoLightUrl || branding?.logoDarkUrl || null,
        logoSource: branding?.logoLightUrl || branding?.logoDarkUrl
          ? { uri: branding?.logoLightUrl || branding?.logoDarkUrl }
          : require('../assets/logo.png'),
      },
      setTenantBranding,
      clearTenant,
      refreshBranding,
    }),
    [ready, tenant, branding, discoveryToken, colors, palette, setTenantBranding, clearTenant, refreshBranding],
  );

  return <TenantThemeContext.Provider value={value}>{children}</TenantThemeContext.Provider>;
}

export function useTenantTheme() {
  return useContext(TenantThemeContext);
}

export async function discoverTenantByEmail(email) {
  const { data } = await apiClient.post('/auth/discover-tenant', { email });
  return data;
}

export async function discoverTenantByLicense(licenseKey) {
  const { data } = await apiClient.post('/auth/discover-tenant-by-license', { licenseKey });
  return data;
}
