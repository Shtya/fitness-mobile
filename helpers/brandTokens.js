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
