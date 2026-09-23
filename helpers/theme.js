// helpers/theme.js

export const COLORS = {
  primary: {
    50:  '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#2563eb',
    600: '#1d4ed8',
    700: '#1a3fbf',
    800: '#1530a0',
    900: '#0f2280',
  },
  secondary: {
    50:  '#e0f2fe',
    100: '#bae6fd',
    200: '#7dd3fc',
    300: '#38bdf8',
    400: '#0ea5e9',
    500: '#0284c7',
    600: '#0369a1',
    700: '#045a87',
    800: '#034a70',
    900: '#023758',
  },
  gradient: {
    from: '#2563eb',
    via:  '#1a3fbf',
    to:   '#0284c7',
  },

  // ── App surfaces ──────────────────────────────────────────────────────────
  // Legacy dark tokens — most screens now use TenantThemeContext.palette (light).
  // Prefer palette.background / palette.surface / colors.primaryScale in new UI.
  background: '#04080f',
  card:        '#070e1c',
  foreground:  '#ffffff',

  // ── Borders / inputs ──────────────────────────────────────────────────────
  border:      'rgba(255,255,255,0.08)',
  input:       'rgba(255,255,255,0.04)',
  muted:       'rgba(255,255,255,0.06)',
  mutedFg:     'rgba(255,255,255,0.35)',

  // ── Text ──────────────────────────────────────────────────────────────────
  text:        '#ffffff',
  textSub:     'rgba(255,255,255,0.55)',
  textMuted:   'rgba(255,255,255,0.28)',
  placeholder: 'rgba(255,255,255,0.2)',
  skeleton:    'rgba(255,255,255,0.08)',

  // ── Semantic ──────────────────────────────────────────────────────────────
  destructive: '#ef4444',
  ring:        '#2563eb',
  warning:     '#fbbf24',
  success:     '#34d399',

  // ── Light-surface semantic (used in workout cards, sets table, etc.) ──────
  // These are LIGHT-mode equivalents used against white backgrounds
  lightDanger:    '#ef4444',
  lightDangerBg:  '#fff1f2',
  lightDangerBrd: '#fecdd3',

  lightSuccess:    '#059669',
  lightSuccessBg:  '#f0fdf4',
  lightSuccessBrd: '#bbf7d0',

  lightWarning:    '#d97706',
  lightWarningBg:  '#fffbeb',
  lightWarningBrd: '#fde68a',

  lightWarn:     '#f97316',   // ← 10-second countdown warning (orange)
  lightWarnBg:   '#fff7ed',
  lightWarnBrd:  '#fed7aa',

  // ── Light surface backgrounds ─────────────────────────────────────────────
  lightBg:      '#f8fafc',
  lightSurface: '#ffffff',
  lightBorder:  '#e2e8f0',
  lightMuted:   '#94a3b8',
  lightSub:     '#475569',
  lightText:    '#0f172a',
};

// ── Radius  (matches --radius: 0.625rem → ~10px) ─────────────────────────────
export const RADIUS = {
  sm:   6,
  md:   10,
  lg:   16,
  xl:   20,
  '2xl': 24,
  '3xl': 28,
  full: 9999,
};

// ── Spacing ───────────────────────────────────────────────────────────────────
export const SPACING = {
  1:  4,
  2:  8,
  3:  12,
  4:  16,
  5:  20,
  6:  24,
  7:  28,
  8:  32,
  10: 40,
  12: 48,
};

// ── Fonts ─────────────────────────────────────────────────────────────────────
export const FONTS = {
  ltr: {
    light:     'Inter-Light',
    regular:   'Inter-Regular',
    medium:    'Inter-Medium',
    semiBold:  'Inter-SemiBold',
    bold:      'Inter-Bold',
    extraBold: 'Inter-ExtraBold',
    black:     'Inter-Black',
  },
  rtl: {
    light:     'Cairo-Light',
    regular:   'Cairo-Regular',
    medium:    'Cairo-Medium',
    semiBold:  'Cairo-SemiBold',
    bold:      'Cairo-Bold',
    extraBold: 'Cairo-ExtraBold',
    black:     'Cairo-Black',
  },
};

export function getFontObject(weight = 'regular', isRTL = false) {
  const family = isRTL ? FONTS.rtl : FONTS.ltr;
  const weightMap = {
    '300': family.light,
    '400': family.regular,
    '500': family.medium,
    '600': family.semiBold,
    '700': family.bold,
    '800': family.extraBold,
    '900': family.black,
    light:     family.light,
    regular:   family.regular,
    medium:    family.medium,
    semiBold:  family.semiBold,
    bold:      family.bold,
    extraBold: family.extraBold,
    black:     family.black,
  };
  return { fontFamily: weightMap[weight] || family.regular };
}

export function getFont(weight = 'regular', isRTL = false) {
  const family = isRTL ? FONTS.rtl : FONTS.ltr;
  return family[weight] || family.regular;
}

// ── Shadows ───────────────────────────────────────────────────────────────────
export const SHADOWS = {
  card: {
    shadowColor:   '#000',
    shadowOpacity: 0.6,
    shadowRadius:  32,
    shadowOffset:  { width: 0, height: 16 },
    elevation:     16,
  },
  button: {
    shadowColor:   '#4338ca',
    shadowOpacity: 0.5,
    shadowRadius:  20,
    shadowOffset:  { width: 0, height: 8 },
    elevation:     10,
  },
  glow: (color = '#6366f1') => ({
    shadowColor:   color,
    shadowOpacity: 0.55,
    shadowRadius:  24,
    shadowOffset:  { width: 0, height: 8 },
    elevation:     12,
  }),
  // ── New light-mode card shadow using primary brand color ──────────────────
  primaryCard: {
    shadowColor:   '#2563eb',
    shadowOpacity: 0.10,
    shadowRadius:  20,
    shadowOffset:  { width: 0, height: 5 },
    elevation:     5,
  },
};