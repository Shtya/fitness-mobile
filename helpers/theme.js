// helpers/theme.js
//
// The one place screens read their look from. `applyTheme()` fills these objects from the
// signed-in client's organization (see helpers/brandTheme.js and context/TenantThemeContext.js).
// The objects are updated in place, so importing them once is enough; screens are re-mounted
// through `themeKey` when the theme changes.

import { Platform } from 'react-native';
import { buildTheme, contrastRatio, DEFAULT_BUNDLE, mixHex, withAlpha } from './brandTheme';

export const COLORS = {};

/** Live semantic tokens. Never write a hex value in a screen: add or reuse a token here. */
export const UI = {};

/**
 * Corner sizes. One scale for the whole app (DESIGN_SYSTEM.md); the steps follow the
 * organization's border and card radius, so never write a corner as a number in a screen.
 *   size steps  xs · sm · md · lg · xl · 2xl · 3xl · full
 *   by role     card (sections) · item (rows, tiles) · field (inputs) · sheet (bottom sheets)
 *               · chip (pills, badges) · button
 * A dot, a bar or a circle uses full; a hairline bar may keep half its own height.
 */
export const RADIUS = {};

// ── Spacing ───────────────────────────────────────────────────────────────────
export const SPACING = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 28, 8: 32, 10: 40, 12: 48 };

// ── Fonts ─────────────────────────────────────────────────────────────────────
const WEIGHTS = ['light', 'regular', 'medium', 'semiBold', 'bold', 'extraBold', 'black'];
export const FONTS = { ltr: {}, rtl: {} };

/** 'Space Grotesk' + 'bold' → 'SpaceGrotesk-Bold', the name the file is registered under. */
export const fontFace = (family, weight) => `${family.replace(/\s+/g, '')}-${weight[0].toUpperCase()}${weight.slice(1)}`;

const WEIGHT_NUMBERS = { 300: 'light', 400: 'regular', 500: 'medium', 600: 'semiBold', 700: 'bold', 800: 'extraBold', 900: 'black' };

export function getFont(weight = 'regular', isRTL = false) {
  const family = isRTL ? FONTS.rtl : FONTS.ltr;
  return family[WEIGHT_NUMBERS[weight] || weight] || family.regular;
}

export function getFontObject(weight = 'regular', isRTL = false) {
  return { fontFamily: getFont(weight, isRTL) };
}

// ── Shadows ───────────────────────────────────────────────────────────────────
export const SHADOWS = {
  /** The colored shadow under a filled control (a primary button, an active chip). */
  tint: (color = UI.primary) => ({
    shadowColor: color, shadowOpacity: shadowOpacity(0.35), shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: elevation(6),
  }),
  /** A strong halo, for the one thing on screen that should pull the eye. */
  glow: (color = UI.primary) => ({
    shadowColor: color, shadowOpacity: shadowOpacity(0.55), shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: elevation(12),
  }),
};

/** Designed strength × the organization's shadow level. */
export const shadowOpacity = value => Math.min(1, value * UI.shadow);
export const elevation = value => Math.round(value * UI.shadow);
/** The brand's text-on-primary color, unless it would disappear on this background. */
export function readableOn(background) {
  if (contrastRatio(background, UI.onPrimary) >= 2) return UI.onPrimary;
  return contrastRatio(background, '#ffffff') >= 3 ? '#ffffff' : '#0f172a';
}
/** A one-off corner size, scaled with the organization's card radius (16 = as designed). */
export const corner = value => Math.round((value * UI.cardRadius) / 16);

// ── Themed module constants ───────────────────────────────────────────────────
const themedObjects = [];

function refill(target, source) {
  // A frozen copy can be left behind by a hot reload in development; skip it rather than crash.
  if (Object.isFrozen(target)) return target;
  if (Array.isArray(target)) target.length = 0;
  else for (const key of Object.keys(target)) delete target[key];
  return Object.assign(target, source);
}

/**
 * For constants declared outside a component (StyleSheets, lookup tables) that use tokens:
 *   const S = themed(() => StyleSheet.create({ ... }));
 * The object keeps its identity and is refilled whenever the theme changes.
 */
export function themed(factory) {
  const first = factory();
  const target = refill(Array.isArray(first) ? [] : {}, first);
  themedObjects.push({ target, factory });
  return target;
}

/**
 * Translucent buttons and pills on the brand header. No Android elevation: on a see-through fill
 * it draws its shadow inside the shape as a dark block.
 */
export const HEADER_GLASS = themed(() => ({
  backgroundColor: withAlpha(UI.onHeader, 0.16),
  borderWidth: 1.3,
  borderColor: withAlpha(UI.onHeader, 0.4),
  ...(Platform.OS === 'ios' ? { shadowColor: '#000000', shadowOpacity: shadowOpacity(0.12), shadowRadius: 6, shadowOffset: { width: 0, height: 3 } } : null),
}));

/** Runs `fn` now and on every theme change, before the themed() objects that may read what it sets. */
const themeHooks = [];
export function onTheme(fn) {
  fn();
  themeHooks.push(fn);
}

// ── Applying a theme ──────────────────────────────────────────────────────────
export function applyTheme(theme) {
  const { success, warning, danger, info, isDark } = theme;
  const p = theme.primaryScale;
  const s = theme.secondaryScale;

  refill(UI, {
    isDark, shadow: theme.shadow, cardRadius: theme.radius.card,
    cardStyle: theme.style.card, buttonStyle: theme.style.button,

    // Surfaces
    page: theme.background, surface: theme.surface, card: theme.card, soft: theme.soft, inverse: theme.inverse,
    border: theme.border, divider: theme.divider,

    // Text
    text: theme.text, textSub: theme.textSub, textMuted: theme.textMuted, textFaint: theme.textFaint,

    // Brand
    primary: theme.primary, primarySoft: p[50], primaryLine: p[200], primaryInk: p.ink, primaryFg: theme.primaryFg, onPrimary: theme.onPrimary,
    secondary: theme.secondary, secondaryInk: s.ink, onSecondary: theme.onSecondary,
    accent: theme.accent, accentSoft: theme.accentTone.soft, accentLine: theme.accentTone.line, accentInk: theme.accentTone.ink, onAccent: theme.onAccent,

    // Status
    success: success.base, successSoft: success.soft, successLine: success.line, successInk: success.ink,
    warning: warning.base, warningSoft: warning.soft, warningLine: warning.line, warningInk: warning.ink,
    danger: danger.base, dangerSoft: danger.soft, dangerLine: danger.line, dangerInk: danger.ink,
    info: info.base, infoSoft: info.soft, infoLine: info.line, infoInk: info.ink,

    // Chrome
    headerColors: theme.header.colors, onHeader: theme.header.text,
    navBackground: theme.nav.background, navActive: theme.nav.active, navInactive: theme.nav.inactive,
    buttonColors: theme.button.colors, buttonBackground: theme.button.background, onButton: theme.button.text,
    buttonBorder: { borderWidth: theme.button.borderWidth, borderColor: theme.button.borderColor },
    loadingBackground: theme.loadingBackground,
    /** Spread last in a hand-made raised style: removes the edge for flat and outlined cards. */
    cardEdge: theme.style.card === 'raised' ? {} : {
      borderWidth: theme.style.card === 'outlined' ? 1 : 0,
      ...Object.fromEntries(['borderColor', 'borderTopColor', 'borderStartColor', 'borderEndColor', 'borderBottomColor'].map(k => [k, theme.border])),
      shadowOpacity: 0, shadowRadius: 0, elevation: 0,
    },

    // Category colors for charts, macros and event types. They tell things apart, so they are
    // not part of a brand; only their tints follow light or dark.
    catPurple: '#8b5cf6', catPink: '#ec4899', catOrange: '#f97316', catTeal: '#14b8a6',
    catPurpleSoft: mixHex('#8b5cf6', theme.card, 0.88), catPinkSoft: mixHex('#ec4899', theme.card, 0.88),
    catOrangeSoft: mixHex('#f97316', theme.card, 0.88), catTealSoft: mixHex('#14b8a6', theme.card, 0.88),
    /** Light edge on the top-left of raised shapes. */
    highlight: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.9)',
    /** Color of drop shadows on page surfaces. */
    shadowColor: isDark ? '#000000' : '#64748b',
    headerShadow: theme.header.deep,
  });

  refill(COLORS, {
    primary: p, secondary: s,
    gradient: { from: theme.primary, via: p[700], to: theme.secondary },
    background: theme.background, card: theme.card, foreground: theme.text,
    border: theme.border, input: theme.soft, muted: theme.soft, mutedFg: theme.textMuted,
    text: theme.text, textSub: theme.textSub, textMuted: theme.textMuted, placeholder: theme.textMuted, skeleton: theme.border,
    destructive: danger.base, ring: theme.primary, warning: warning.base, success: success.base,
    lightDanger: danger.base, lightDangerBg: danger.soft, lightDangerBrd: danger.line,
    lightSuccess: success.base, lightSuccessBg: success.soft, lightSuccessBrd: success.line,
    lightWarning: warning.base, lightWarningBg: warning.soft, lightWarningBrd: warning.line,
    lightWarn: UI.catOrange, lightWarnBg: UI.catOrangeSoft, lightWarnBrd: mixHex(UI.catOrange, theme.card, 0.62),
    lightBg: theme.soft, lightSurface: theme.card, lightBorder: theme.border, lightMuted: theme.textMuted, lightSub: theme.textSub, lightText: theme.text,
  });

  const card = theme.radius.card;
  const steps = {
    xs: Math.round(theme.radius.border * 0.4), sm: Math.round(theme.radius.border * 0.6), md: theme.radius.border, lg: card,
    xl: Math.round(card * 1.25), '2xl': Math.round(card * 1.5), '3xl': Math.round(card * 1.75), full: 9999,
  };
  refill(RADIUS, {
    ...steps,
    card: steps['2xl'], item: steps.lg, field: steps.lg, sheet: steps['3xl'], chip: steps.full,
    button: theme.radius.button,
  });

  for (const weight of WEIGHTS) {
    FONTS.ltr[weight] = fontFace(theme.fonts.latin, weight);
    FONTS.rtl[weight] = fontFace(theme.fonts.arabic, weight);
  }

  SHADOWS.card = {
    shadowColor: UI.shadowColor, shadowOpacity: shadowOpacity(0.3), shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: elevation(10),
  };
  SHADOWS.button = {
    shadowColor: UI.buttonBackground, shadowOpacity: shadowOpacity(0.35), shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: elevation(8),
  };
  SHADOWS.primaryCard = {
    shadowColor: theme.primary, shadowOpacity: shadowOpacity(0.1), shadowRadius: 20, shadowOffset: { width: 0, height: 5 }, elevation: elevation(5),
  };

  themeHooks.forEach(fn => fn());
  for (const { target, factory } of themedObjects) refill(target, factory());
}

// The bundled look, so importing this file is enough to render.
applyTheme(buildTheme(DEFAULT_BUNDLE.branding, 'light'));

export { mixHex, withAlpha };
