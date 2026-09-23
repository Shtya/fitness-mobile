import React from 'react';
import { View } from 'react-native';

export const NEU_DARK = '#64748b';
export const NEU_LIGHT = '#ffffff';
/** Default soft-UI fill — matches tenant light surface, not the legacy dark COLORS.background. */
export const NEU_BG = '#eef2f9';
export const NEU_PAGE = '#e8edf5';

/** Build neu page fill from tenant palette when available. */
export function neuPageFromPalette(palette) {
  return palette?.background || palette?.primary50 || NEU_PAGE;
}

export function neuBgFromPalette(palette) {
  return palette?.surface || palette?.card || NEU_BG;
}

/**
 * Raised soft-UI surface styles (for StyleSheet / inline).
 *
 * IMPORTANT (Android): do NOT use per-side borderTopColor/borderBottomColor —
 * Android draws them as a smaller sharp rectangle inside the rounded view
 * (“box inside the box”). Use one borderColor + diagonal shadow instead.
 */
export function neuRaisedStyle(bg = NEU_BG, intensity = 1, radius) {
  const d = Math.max(3, Math.round(5 * intensity));
  return {
    backgroundColor: bg,
    ...(radius != null ? { borderRadius: radius } : null),
    shadowColor: NEU_DARK,
    shadowOffset: { width: d, height: d },
    shadowOpacity: 0.4,
    shadowRadius: 8 * intensity,
    elevation: Math.max(6, Math.round(12 * intensity)),
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  };
}

/** Raised soft-UI surface component. */
export function NeuRaised({ children, style, bg = NEU_BG, dark = NEU_DARK, intensity = 1 }) {
  const d = Math.max(3, Math.round(5 * intensity));

  return (
    <View
      style={[
        {
          backgroundColor: bg,
          shadowColor: dark,
          shadowOffset: { width: d, height: d },
          shadowOpacity: 0.42,
          shadowRadius: 8 * intensity,
          elevation: Math.max(6, Math.round(12 * intensity)),
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.85)',
        },
        style,
        { backgroundColor: bg },
      ]}>
      {children}
    </View>
  );
}

/**
 * Inset / pressed soft-UI.
 * Uses a slightly recessed fill + single soft border (Android-safe).
 */
export function neuInsetStyle(bg = NEU_BG, radius = 16) {
  return {
    backgroundColor: bg,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: 'rgba(100,116,139,0.18)',
    elevation: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
  };
}
