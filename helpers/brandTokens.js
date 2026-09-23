import { useMemo } from 'react';
import { COLORS } from './theme';
import { useTenantTheme } from '../context/TenantThemeContext';

/**
 * Resolve tenant primary/secondary scales with static COLORS as fallback.
 * Prefer this over importing COLORS.primary directly in feature screens.
 */
export function resolveBrandScales(colors) {
  const primary = colors?.primaryScale || COLORS.primary;
  const secondary = colors?.secondaryScale || COLORS.secondary;
  const gradient = colors?.gradient || {
    from: primary[500],
    via: primary[700],
    to: secondary[500],
  };
  return { primary, secondary, gradient };
}

export function useBrandScales() {
  const { colors, palette } = useTenantTheme();
  return useMemo(() => {
    const scales = resolveBrandScales(colors);
    return { ...scales, palette };
  }, [colors, palette]);
}

/** Auth screen token map driven by tenant branding. */
export function buildAuthTokens(colors) {
  const { primary, secondary, gradient } = resolveBrandScales(colors);
  return {
    bg: '#e8edf5',
    bgSheet: '#eef2f9',
    surface: '#eef2f9',

    ink: '#0B1120',
    inkMid: '#1E2D48',
    inkSoft: '#3C4E6E',
    inkMuted: '#6875A0',
    inkGhost: '#9BA8C8',
    inkHair: '#C8D1E8',

    blue: primary[500],
    blueDark: primary[700],
    blueDeep: primary[800],
    blueLight: primary[400],
    blue50: primary[50],
    blue100: primary[100],
    blue200: primary[200],

    sky: secondary[400],
    skyLight: secondary[300],

    gFrom: gradient.from,
    gVia: gradient.via || primary[700],
    gTo: gradient.to,

    error: '#EF4444',
    warn: '#F59E0B',
    success: '#10B981',

    borderLight: '#E4ECFF',
    borderFocus: primary[500],

    shadowBlue: `${primary[500]}33`,
    shadowDark: 'rgba(11,17,32,0.10)',
  };
}

/** Chat screen token map driven by tenant branding. */
export function buildChatTokens(colors) {
  const { primary, secondary, gradient } = resolveBrandScales(colors);
  return {
    bg: '#f5f7fa',
    surface: '#ffffff',
    surfaceAlt: primary[50],

    textPrimary: '#0f172a',
    textSecondary: '#475569',
    textMuted: '#94a3b8',

    brand: primary[500],
    brandDark: primary[700],
    brandLight: primary[100],
    brandLighter: primary[50],
    secondary: secondary[500],

    border: '#e2e8f0',
    borderLight: '#f1f5f9',

    bubbleMine: primary[100],
    bubbleOther: '#ffffff',
    bubbleMineText: primary[900],

    online: COLORS.success || '#34d399',
    tick: primary[500],
    unread: primary[500],
    danger: '#ef4444',

    gradientFrom: gradient.from,
    gradientVia: gradient.via || primary[700],
    gradientTo: gradient.to,

    primary400: primary[400],
    primary600: primary[600],
    primary700: primary[700],
    primary800: primary[800],
    primary900: primary[900],
    secondary50: secondary[50],
    secondary400: secondary[400],
    secondary600: secondary[600],
  };
}

/** @deprecated use buildChatTokens */
export function buildChatBrand(colors) {
  return buildChatTokens(colors);
}
