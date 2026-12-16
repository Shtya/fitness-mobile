/**
 * White-label theme engine. Pure functions only (no React Native imports) so it can be
 * unit-tested with `npm test`.
 *
 * raw API payload → normalizeBundle() → buildTheme() → helpers/theme.js applyTheme()
 *
 * Anything missing or invalid falls back to a default here, so screens never need to check.
 */

// ── Color math ───────────────────────────────────────────────────────────────
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isHex = v => typeof v === 'string' && HEX.test(v.trim());

export function hexToRgb(hex) {
  const raw = isHex(hex) ? hex.trim().slice(1) : '000000';
  const n = parseInt(raw.length === 3 ? raw.replace(/./g, '$&$&') : raw, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Mix `hex` toward `target` by `amount` (0..1). */
export function mixHex(hex, target, amount = 0.5) {
  const a = hexToRgb(hex);
  const t = hexToRgb(target);
  const ch = k => Math.round(a[k] + (t[k] - a[k]) * amount).toString(16).padStart(2, '0');
  return `#${ch('r')}${ch('g')}${ch('b')}`;
}

/** A value that is not a plain hex color (already transparent, for example) comes back unchanged. */
export function withAlpha(hex, alpha = 1) {
  if (!isHex(hex)) return hex;
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

/** '#abc' → '#aabbcc'. Screens append an alpha pair to brand colors, which needs the long form. */
const sixDigits = hex => mixHex(hex, hex, 0);

function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const f = v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** WCAG contrast ratio, 1..21. */
export function contrastRatio(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Moves `color` towards black or white just enough to be read as small text on `on`. */
export function readableText(color, on, min = 4.5) {
  const target = luminance(on) > 0.4 ? '#000000' : '#ffffff';
  for (let amount = 0; amount < 1; amount += 0.04) {
    const next = amount ? mixHex(color, target, amount) : color;
    if (contrastRatio(next, on) >= min) return next;
  }
  return target;
}

/** Text color over brand fills: the chosen one, unless it would disappear on any of them. */
function textOver(color, fills) {
  const worst = ink => Math.min(...fills.map(fill => contrastRatio(ink, fill)));
  if (worst(color) >= 2.5) return color;
  return worst('#0f172a') > worst('#ffffff') ? '#0f172a' : '#ffffff';
}

export function buildColorScale(base) {
  return {
    50: mixHex(base, '#ffffff', 0.92),
    100: mixHex(base, '#ffffff', 0.84),
    200: mixHex(base, '#ffffff', 0.7),
    300: mixHex(base, '#ffffff', 0.48),
    400: mixHex(base, '#ffffff', 0.28),
    500: base,
    600: mixHex(base, '#000000', 0.14),
    700: mixHex(base, '#000000', 0.28),
    800: mixHex(base, '#000000', 0.42),
    900: mixHex(base, '#000000', 0.56),
    /** The brand color used as text on a page or card. */
    ink: readableText(mixHex(base, '#000000', 0.28), '#ffffff'),
  };
}

/** On dark surfaces the pale tints become deep ones; the darker end stays dark (gradients use it). */
function buildDarkScale(base, surface) {
  return {
    ...buildColorScale(base),
    50: mixHex(base, surface, 0.88),
    100: mixHex(base, surface, 0.8),
    200: mixHex(base, surface, 0.66),
    300: mixHex(base, surface, 0.4),
    ink: readableText(mixHex(base, '#ffffff', 0.4), surface),
  };
}

// ── Defaults ─────────────────────────────────────────────────────────────────
export const LATIN_FONTS = ['Inter', 'Space Grotesk', 'Cairo', 'Tajawal', 'Almarai', 'Readex Pro', 'IBM Plex Sans Arabic'];
export const ARABIC_FONTS = ['Cairo', 'Tajawal', 'Almarai', 'Readex Pro', 'IBM Plex Sans Arabic'];
export const TAB_KEYS = ['MyWorkouts', 'Chat', 'Workspace', 'MyNutrition'];
export const MENU_KEYS = ['notifications', 'ChatSettings', 'calculator', 'MyProfile', 'MyStats', 'WeeklyReport', 'MyRecipes', 'MyReminders', 'MyWallet'];
const SOCIAL_KEYS = ['facebook', 'instagram', 'x', 'tiktok', 'youtube', 'telegram'];
/** Keys that stay null when unset: the theme derives them. */
const AUTO_COLORS = [
  'headerFrom', 'headerTo', 'headerText', 'navBackground', 'navActive', 'navInactive', 'buttonBackground', 'buttonText', 'loadingBackground',
  'darkSecondary', 'darkMutedText', 'darkHeaderFrom', 'darkHeaderTo', 'darkHeaderText', 'darkNavBackground', 'darkNavActive', 'darkNavInactive',
  'darkButtonBackground', 'darkButtonText',
];

const DEFAULT_COLORS = {
  primary: '#2563eb', primaryForeground: '#ffffff',
  secondary: '#0284c7', secondaryForeground: '#ffffff',
  accent: '#0ea5e9', accentForeground: '#ffffff',
  background: '#f8fafc', surface: '#ffffff', card: '#ffffff',
  textPrimary: '#0f172a', textSecondary: '#475569', mutedText: '#94a3b8',
  border: '#e2e8f0', divider: '#e2e8f0',
  success: '#10b981', warning: '#f59e0b', danger: '#ef4444', info: '#3b82f6',
  darkPrimary: '#3b82f6', darkBackground: '#0b1120', darkSurface: '#111827', darkCard: '#1f2937',
  darkTextPrimary: '#f8fafc', darkTextSecondary: '#94a3b8', darkBorder: '#334155',
};

/** The web dashboard's --color-gradient-from / -via / -to (frontend globals.css). */
export const PLATFORM_HEADER = ['#3b82f6', '#2563eb', '#1d4ed8'];

export const DEFAULT_APP_NAME = 'So7baFit';

export const DEFAULT_BUNDLE = {
  tenant: { id: null, name: DEFAULT_APP_NAME, slug: null },
  branding: {
    appName: DEFAULT_APP_NAME, shortName: 'So7ba', tagline: 'Train smarter. Live stronger.', companyName: DEFAULT_APP_NAME,
    supportEmail: null, supportPhone: null, websiteUrl: null,
    logoLightUrl: null, logoDarkUrl: null, splashLogoUrl: null, loginBackgroundUrl: null, placeholderImageUrl: null, headerImageUrl: null,
    colors: { ...DEFAULT_COLORS, ...Object.fromEntries(AUTO_COLORS.map(k => [k, null])) },
    radius: { border: 10, button: 12, card: 16 },
    typography: { fontFamily: 'Inter', arabicFontFamily: 'Cairo' },
    themeMode: 'light',
    style: { button: 'gradient', card: 'raised', shadow: 'soft' },
    texts: { ar: {}, en: {} },
    contact: { whatsapp: null, ...Object.fromEntries(SOCIAL_KEYS.map(k => [k, null])) },
    navigation: { tabs: TAB_KEYS.map(key => ({ key, visible: true })), menu: MENU_KEYS.map(key => ({ key, visible: true })) },
    brandingVersion: 0,
  },
};

// ── Normalising ──────────────────────────────────────────────────────────────
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const str = (v, fallback = null) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);
const num = (v, max, fallback) => (Number.isFinite(v) && v >= 0 ? Math.min(v, max) : fallback);

/** Uploaded files come back as `/uploads/...`; a phone needs the full address. */
export function absoluteUrl(value, root = '') {
  const url = str(value);
  if (!url) return null;
  if (url.startsWith('/')) return `${root.replace(/\/$/, '')}${url}`;
  return /^https?:\/\//i.test(url) ? url : null;
}

function cleanNav(value, allowed, minVisible) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(value) ? value : []) {
    const { key, visible } = obj(raw);
    if (!allowed.includes(key) || seen.has(key)) continue;
    seen.add(key);
    // Profile holds the account and legal actions, so it can never be hidden.
    out.push({ key, visible: key === 'MyProfile' || visible !== false });
  }
  allowed.forEach(key => seen.has(key) || out.push({ key, visible: true }));
  for (const entry of out) {
    if (out.filter(e => e.visible).length >= minVisible) break;
    entry.visible = true;
  }
  return out;
}

/** A complete, safe bundle from any payload: full, partial, old cache, or garbage. */
export function normalizeBundle(bundle, assetRoot = '') {
  const b = obj(obj(bundle).branding);
  const tenant = obj(obj(bundle).tenant);
  const D = DEFAULT_BUNDLE.branding;
  const colors = {};
  for (const key of Object.keys(D.colors)) colors[key] = isHex(obj(b.colors)[key]) ? sixDigits(b.colors[key]) : D.colors[key];
  const texts = {};
  for (const lang of ['ar', 'en']) {
    texts[lang] = Object.fromEntries(Object.entries(obj(obj(b.texts)[lang])).filter(([, v]) => str(v)).map(([k, v]) => [k, str(v)]));
  }
  const appName = str(b.appName, D.appName);
  return {
    tenant: { id: str(tenant.id), name: str(tenant.name, appName), slug: str(tenant.slug) },
    branding: {
      appName,
      shortName: str(b.shortName, appName),
      tagline: str(b.tagline),
      companyName: str(b.companyName, appName),
      supportEmail: str(b.supportEmail),
      supportPhone: str(b.supportPhone),
      websiteUrl: absoluteUrl(b.websiteUrl),
      ...Object.fromEntries(
        ['logoLightUrl', 'logoDarkUrl', 'splashLogoUrl', 'loginBackgroundUrl', 'placeholderImageUrl', 'headerImageUrl'].map(k => [k, absoluteUrl(b[k], assetRoot)]),
      ),
      colors,
      radius: {
        border: num(obj(b.radius).border, 48, D.radius.border),
        button: num(obj(b.radius).button, 48, D.radius.button),
        card: num(obj(b.radius).card, 48, D.radius.card),
      },
      typography: {
        fontFamily: pick(obj(b.typography).fontFamily, LATIN_FONTS, 'Inter'),
        arabicFontFamily: pick(obj(b.typography).arabicFontFamily, ARABIC_FONTS, 'Cairo'),
      },
      themeMode: pick(b.themeMode, ['light', 'dark', 'system'], 'light'),
      style: {
        button: pick(obj(b.style).button, ['solid', 'gradient', 'outline'], D.style.button),
        card: pick(obj(b.style).card, ['raised', 'flat', 'outlined'], D.style.card),
        shadow: pick(obj(b.style).shadow, ['none', 'soft', 'strong'], D.style.shadow),
      },
      texts,
      contact: {
        whatsapp: str(obj(b.contact).whatsapp),
        ...Object.fromEntries(SOCIAL_KEYS.map(k => [k, absoluteUrl(obj(b.contact)[k])])),
      },
      navigation: { tabs: cleanNav(obj(b.navigation).tabs, TAB_KEYS, 2), menu: cleanNav(obj(b.navigation).menu, MENU_KEYS, 1) },
      brandingVersion: Number(b.brandingVersion) || 0,
    },
  };
}

export function resolveMode(themeMode, systemScheme) {
  if (themeMode === 'system') return systemScheme === 'dark' ? 'dark' : 'light';
  return themeMode === 'dark' ? 'dark' : 'light';
}

/** Changes exactly when something visible changes; used as a React key. */
export const themeKeyOf = (branding, mode) => `${mode}|${JSON.stringify(branding)}`;

// ── Tokens ───────────────────────────────────────────────────────────────────
/** A status or accent color with the variants screens need. */
function tone(base, card, isDark) {
  return {
    base,
    soft: mixHex(base, card, isDark ? 0.84 : 0.91),
    line: mixHex(base, card, isDark ? 0.6 : 0.62),
    ink: readableText(isDark ? mixHex(base, '#ffffff', 0.4) : mixHex(base, '#000000', 0.42), card),
  };
}

/** `branding` must come from normalizeBundle(). */
export function buildTheme(branding, mode = 'light') {
  const c = branding.colors;
  const isDark = mode === 'dark';
  /** Dark value when in dark mode, else the light one. */
  const d = (darkValue, lightValue) => (isDark ? darkValue : lightValue);

  const background = d(c.darkBackground, c.background);
  const surface = d(c.darkSurface, c.surface);
  const card = d(c.darkCard, c.card);
  const text = d(c.darkTextPrimary, c.textPrimary);
  const textSub = d(c.darkTextSecondary, c.textSecondary);
  const textMuted = readableText(d(c.darkMutedText || mixHex(c.darkTextSecondary, c.darkBackground, 0.25), c.mutedText), card);
  const border = d(c.darkBorder, c.border);
  const divider = d(c.darkBorder, c.divider);
  const primary = d(c.darkPrimary, c.primary);
  const secondary = d(c.darkSecondary || c.secondary, c.secondary);
  const scale = base => (isDark ? buildDarkScale(base, card) : buildColorScale(base));
  const primaryScale = scale(primary);
  const secondaryScale = scale(secondary);

  const ownFrom = d(c.darkHeaderFrom || c.headerFrom, c.headerFrom);
  const ownTo = d(c.darkHeaderTo || c.headerTo, c.headerTo);
  // A coach who kept the platform blue and set no header gets the web dashboard's exact gradient.
  const platformHeader = !ownFrom && !ownTo && c.primary === DEFAULT_COLORS.primary;
  const headerFrom = platformHeader ? PLATFORM_HEADER[0] : ownFrom || primary;
  const headerTo = platformHeader ? PLATFORM_HEADER[2] : ownTo || mixHex(headerFrom, '#000000', 0.28);
  const headerMiddle = platformHeader ? PLATFORM_HEADER[1] : mixHex(headerFrom, headerTo, 0.5);
  const buttonBackground = d(c.darkButtonBackground || c.buttonBackground, c.buttonBackground) || primary;
  const outline = branding.style.button === 'outline';
  const buttonEnd = branding.style.button === 'solid' ? buttonBackground : mixHex(buttonBackground, '#000000', 0.28);
  const buttonText = outline ? buttonBackground : textOver(d(c.darkButtonText || c.buttonText, c.buttonText) || c.primaryForeground, [buttonBackground, buttonEnd]);

  return {
    mode, isDark,
    background, surface, card, text, textSub, textMuted, border, divider,
    textFaint: mixHex(textMuted, card, 0.45),
    /** Slightly recessed fill: inputs, chips, tracks. */
    soft: mixHex(card, text, isDark ? 0.07 : 0.035),
    /** Solid dark block behind white text (toasts, dark chips). */
    inverse: isDark ? mixHex(card, '#ffffff', 0.14) : mixHex(text, '#ffffff', 0.08),
    primary, secondary,
    /** Brand color for text and icons on cards: darkened or lightened only when too faint. */
    primaryFg: readableText(primary, card, 3),
    accent: c.accent, onAccent: c.accentForeground,
    onPrimary: textOver(c.primaryForeground, [primary]), onSecondary: textOver(c.secondaryForeground, [secondary]),
    primaryScale, secondaryScale,
    success: tone(c.success, card, isDark),
    warning: tone(c.warning, card, isDark),
    danger: tone(c.danger, card, isDark),
    info: tone(c.info, card, isDark),
    accentTone: tone(c.accent, card, isDark),
    header: {
      colors: [headerFrom, headerMiddle, headerTo],
      text: textOver(d(c.darkHeaderText || c.headerText, c.headerText) || c.primaryForeground, [headerFrom, headerTo]),
      deep: mixHex(headerTo, '#000000', 0.3),
    },
    nav: {
      background: d(c.darkNavBackground, c.navBackground) || surface,
      active: d(c.darkNavActive || c.navActive, c.navActive) || primary,
      inactive: d(c.darkNavInactive, c.navInactive) || textMuted,
    },
    button: {
      background: buttonBackground,
      text: buttonText,
      colors: outline
        ? [card, card]
        : [buttonBackground, buttonEnd],
      borderWidth: outline ? 1.5 : 0,
      borderColor: buttonBackground,
    },
    loadingBackground: c.loadingBackground || '#000000',
    radius: branding.radius,
    style: branding.style,
    /** Multiplies the designed shadow strength. */
    shadow: { none: 0, soft: 1, strong: 1.6 }[branding.style.shadow],
    fonts: { latin: branding.typography.fontFamily, arabic: branding.typography.arabicFontFamily },
  };
}
