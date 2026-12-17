// helpers/NeuRaised.jsx
//
// Depth. Every surface in the app sits at one of three levels (see DESIGN_SYSTEM.md):
//
//   raised   a surface on the page: cards, sections, sheets, the tab bar, a primary control.
//            A light edge and one soft shadow down and to the side.
//   pressed  sunk into its surface: text fields, wells, tracks, the chosen item of a toggle.
//            A slightly deeper fill and a border, no shadow.
//   flat     inside a raised surface: rows, chips, small tiles. A border only, because
//            shadows stacked on shadows turn muddy.
//
// Controls (buttons, chips, day boxes, steppers) use softStyle() / SoftButton from the same
// file: layered shadows with the light always at the top left, raised at rest and pressed in
// when touched or selected.
//
// The organization's card style still wins: with 'flat' or 'outlined' cards nothing is raised.

import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { COLORS, RADIUS, UI, elevation, mixHex, onTheme, shadowOpacity, withAlpha } from './theme';

// `let` on purpose: importers see the current value after the theme changes.
const softCache = new Map();

export let NEU_DARK;
/** Raised surfaces, bars and sheets. */
export let NEU_BG;
/** The page behind everything. */
export let NEU_PAGE;
/** The panel soft controls sit on: a touch deeper than white, so their light edge can be seen. */
export let NEU_SOFT;

/** A panel's own color, a touch deeper in light mode so a white edge still shows on it. */
export function softGround(bg, scheme = UI) {
  return scheme.isDark ? bg : mixHex(bg, scheme.shadowColor, 0.07);
}

onTheme(() => {
  NEU_DARK = UI.shadowColor;
  NEU_BG = UI.surface;
  NEU_PAGE = UI.page;
  NEU_SOFT = softGround(UI.surface);
  softCache.clear();
});

/** Build neu page fill from tenant palette when available. */
export function neuPageFromPalette(palette) {
  return palette?.background || NEU_PAGE;
}

export function neuBgFromPalette(palette) {
  return palette?.surface || palette?.card || NEU_BG;
}

export const DEPTH_LEVELS = ['raised', 'pressed', 'flat'];

const NO_SHADOW = { shadowColor: 'transparent', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0 };

/** The edge (border and shadow) of a level, without a fill. */
function edge(level, dark = NEU_DARK) {
  const brandFlat = UI.cardStyle === 'flat' || UI.cardStyle === 'outlined';
  if (level === 'raised' && !brandFlat) {
    return {
      borderWidth: 1,
      borderColor: UI.shadow ? UI.highlight : UI.border,
      shadowColor: dark,
      shadowOffset: { width: 5, height: 5 },
      shadowOpacity: shadowOpacity(0.4),
      shadowRadius: 8,
      elevation: elevation(12),
    };
  }
  if (level === 'raised' && UI.cardStyle === 'flat') return { borderWidth: 0, borderColor: 'transparent', ...NO_SHADOW };
  return { borderWidth: 1, borderColor: UI.border, ...NO_SHADOW };
}

/** Only the shadow of the raised level, for a surface that draws its own fill and border. */
export function raisedShadow(dark = NEU_DARK) {
  const { borderWidth, borderColor, ...shadow } = edge('raised', dark);
  return shadow;
}

/** The fill of a pressed surface: a little deeper than what it is set into. */
export function pressedFill(bg = NEU_BG, scheme = UI) {
  return mixHex(bg, scheme.shadowColor, scheme.isDark ? 0.18 : 0.05);
}

/**
 * Style of a surface at a depth level:
 *   depth('raised', { radius: RADIUS.lg })
 *   depth('pressed', { bg: UI.card, radius: RADIUS.md })
 * `bg` is the surface's own fill; for 'pressed' it is the surface it is set into.
 */
export function depth(level = 'raised', { bg = NEU_BG, radius, dark } = {}) {
  return {
    backgroundColor: level === 'pressed' ? pressedFill(bg) : bg,
    ...(radius != null ? { borderRadius: radius } : null),
    ...edge(level, dark),
  };
}

/** A surface at a depth level. */
export function Surface({ level = 'raised', bg = NEU_BG, radius, style, children, ...rest }) {
  return (
    <View {...rest} style={[depth(level, { bg, radius }), style]}>
      {children}
    </View>
  );
}

// ── Older entry points ────────────────────────────────────────────────────────
// Screens written before the three levels pass a strength from 0.4 to 1.2. A strong one is a
// surface on the page (raised); a weak one was always something set inside a card (flat).
const levelFor = intensity => (intensity >= 0.8 ? 'raised' : 'flat');

/**
 * Raised soft-UI surface styles (for StyleSheet / inline).
 *
 * IMPORTANT (Android): do NOT use per-side borderTopColor/borderBottomColor —
 * Android draws them as a smaller sharp rectangle inside the rounded view
 * (“box inside the box”). Use one borderColor + diagonal shadow instead.
 */
export function neuRaisedStyle(bg = NEU_BG, intensity = 1, radius) {
  return depth(levelFor(intensity), { bg, radius });
}

/** Raised soft-UI surface component. */
export function NeuRaised({ children, style, bg = NEU_BG, dark = NEU_DARK, intensity = 1 }) {
  return <View style={[{ backgroundColor: bg }, edge(levelFor(intensity), dark), style, { backgroundColor: bg }]}>{children}</View>;
}

/** Inset / pressed soft-UI: the fill it is given, a border, no shadow (Android-safe). */
export function neuInsetStyle(bg = NEU_BG, radius = 16) {
  return { backgroundColor: bg, borderRadius: radius, ...edge('pressed') };
}

// ── Soft controls ─────────────────────────────────────────────────────────────
// Inset box shadows need Android 10. Below that a control keeps a border and the old shadow.
const LAYERED = Platform.OS !== 'android' || Platform.Version >= 29;

const THEME = UI;
const REACH = { sm: [2, 5], md: [3, 8], lg: [6, 16] };

const layer = (x, y, blur, color, inset = false, spread = 0) => ({ offsetX: x, offsetY: y, blurRadius: blur, spreadDistance: spread, color, inset });

/** The shadow and light colors for a ground. Strength follows the organization's shadow level. */
function lightOn(on, bg, UI) {
  const a = value => Math.min(1, value * UI.shadow);
  const white = value => `rgba(255,255,255,${a(value)})`;
  if (on === 'header') return { dark: withAlpha(UI.headerShadow, a(0.5)), light: white(0.26), rim: white(0.42), shade: withAlpha(UI.headerShadow, a(0.18)), sink: withAlpha(UI.headerShadow, a(0.7)) };
  if (on === 'brand') return { dark: withAlpha(mixHex(bg, '#000000', 0.45), a(UI.isDark ? 0.5 : 0.42)), light: white(UI.isDark ? 0.05 : 0.9), rim: white(0.45), shade: withAlpha(mixHex(bg, '#000000', 0.6), a(0.21)), sink: withAlpha(mixHex(bg, '#000000', 0.6), a(0.6)) };
  if (on === 'photo') return { dark: `rgba(0,0,0,${a(0.45)})`, light: 'transparent', rim: white(UI.isDark ? 0.16 : 1), shade: withAlpha(UI.shadowColor, a(0.18)), sink: withAlpha(UI.shadowColor, a(UI.isDark ? 0.7 : 0.45)) };
  if (UI.isDark) return { dark: withAlpha(UI.shadowColor, a(0.6)), light: white(0.07), rim: white(0.16), shade: withAlpha(UI.shadowColor, a(0.24)), sink: withAlpha(UI.shadowColor, a(0.7)) };
  return { dark: withAlpha(UI.shadowColor, a(0.34)), light: white(1), rim: white(1), shade: withAlpha(UI.shadowColor, a(0.08)), sink: withAlpha(UI.shadowColor, a(0.42)) };
}

const gradient = (from, to) => `linear-gradient(145deg, ${from}, ${to})`;

/**
 * The look of a control.
 *   up    true: raised, the resting state. false: pressed into what it sits on.
 *   on    'surface' a card or the page · 'header' the colored header · 'photo' over a picture
 *         · 'brand' a control filled with a color (`bg`, the primary color by default)
 *   bg    its fill. On the header it is see-through unless a fill is given.
 *   size  how far it stands out: sm · md · lg
 *   scheme  another theme's isDark, shadow, shadowColor, cardStyle, onHeader and headerShadow,
 *           for a screen that does not wear the live one (the first sign-in step)
 */
export function softStyle(up = true, { on = 'surface', bg, size = 'md', radius, scheme } = {}) {
  const UI = scheme || THEME;
  const key = [up, on, bg, size, radius, scheme ? Object.values(scheme).join() : ''].join('|');
  const cached = softCache.get(key);
  if (cached) return cached;

  const fill = bg || (on === 'brand' ? COLORS.primary[500] : on === 'header' ? null : on === 'photo' ? UI.card : NEU_SOFT);
  const [reach, blur] = REACH[size] || REACH.md;
  const c = lightOn(on, fill, UI);
  const corner = radius != null ? { borderRadius: radius } : null;
  const flat = !UI.shadow || UI.cardStyle === 'flat' || UI.cardStyle === 'outlined';
  const glass = withAlpha(UI.onHeader, up ? 0.14 : 0.24);

  let style;
  if (flat || !LAYERED) {
    style = {
      ...corner,
      backgroundColor: fill ? (up ? fill : pressedFill(fill, UI)) : glass,
      borderWidth: 1,
      borderColor: on === 'header' ? withAlpha(UI.onHeader, up ? 0.35 : 0.6) : UI.border,
    };
  } else if (up) {
    style = {
      ...corner,
      ...(fill
        ? {
            backgroundColor: fill,
            experimental_backgroundImage: on === 'brand'
              ? gradient(mixHex(fill, '#ffffff', 0.16), mixHex(fill, '#000000', 0.08))
              : gradient(mixHex(fill, '#ffffff', UI.isDark ? 0.11 : 0.8), mixHex(fill, UI.isDark ? '#ffffff' : UI.shadowColor, UI.isDark ? 0.02 : 0.05)),
          }
        : { backgroundColor: 'transparent', experimental_backgroundImage: gradient('rgba(255,255,255,0.20)', withAlpha(UI.headerShadow, 0.12)) }),
      boxShadow: [
        layer(reach, reach, blur, c.dark),
        ...(on === 'photo' ? [] : [layer(-reach, -reach, blur, c.light)]),
        // The edges are sharp on purpose: Android blurs an inset over the whole surface, on
        // every frame of a scroll.
        layer(1, 1, 0, c.rim, true),
        layer(-1, -1, 0, c.shade, true),
      ],
    };
  } else {
    style = {
      ...corner,
      backgroundColor: fill ? (on === 'brand' ? mixHex(fill, '#000000', 0.06) : pressedFill(fill, UI)) : withAlpha(UI.headerShadow, 0.24),
      boxShadow: [
        layer(reach, reach, blur, c.sink, true),
        layer(-reach, -reach, blur, on === 'brand' ? 'rgba(255,255,255,0.22)' : on === 'photo' && fill === UI.card ? lightOn('surface', null, UI).light : c.light, true),
      ],
    };
  }
  softCache.set(key, style);
  return style;
}

/**
 * For a control with a badge over its edge. iOS draws the shadows of a view over its children
 * while its four corners are equal, so the rim would cross the badge. A corner that differs by
 * less than the eye sees puts them behind.
 */
export const badgeHost = radius => (Platform.OS === 'ios' ? { borderTopLeftRadius: radius - 0.5 } : null);

/** A control at rest, or a well things are set into (`up={false}`). */
export function Soft({ up = true, on, bg, size, radius, scheme, style, children, ...rest }) {
  return (
    <View {...rest} style={[softStyle(up, { on, bg, size, radius, scheme }), style]}>
      {children}
    </View>
  );
}

/**
 * The inner shadow of a well, drawn over its content: pictures and fills would otherwise
 * cover it. Put it last inside the well.
 */
export function WellShade({ on, bg, size, radius, scheme }) {
  const { boxShadow: both } = softStyle(false, { on, bg, size, scheme });
  if (!both) return null;
  // Over a picture the light edge reads as fog, so only the shadow is drawn.
  const boxShadow = on === 'photo' ? both.slice(0, 1) : both;
  return <View pointerEvents='none' style={[StyleSheet.absoluteFill, { borderRadius: radius, boxShadow }]} />;
}

/** A button that stands out, and goes in while touched or `selected`. */
export function SoftButton({ selected = false, on, bg, selectedBg, selectedOn, size, radius = RADIUS.lg, scheme, style, disabled, children, ...rest }) {
  return (
    <Pressable
      accessibilityRole='button'
      {...rest}
      disabled={disabled}
      style={({ pressed }) => [
        { alignItems: 'center', justifyContent: 'center' },
        selected
          ? softStyle(false, { on: selectedOn || on, bg: selectedBg || bg, size, radius, scheme })
          : softStyle(!pressed, { on, bg, size, radius, scheme }),
        style,
        pressed ? { transform: [{ scale: 0.96 }] } : null,
        disabled ? { opacity: 0.4 } : null,
      ]}>
      {children}
    </Pressable>
  );
}
