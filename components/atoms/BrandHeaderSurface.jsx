import React from 'react';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { UI, withAlpha } from '../../helpers/theme';
import { useTenantTheme } from '../../context/TenantThemeContext';

const CORNER = { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } };

/**
 * The colored block at the top of every screen: the organization's header gradient and,
 * when it has one, its banner image under a tint that keeps the text readable.
 */
export default function BrandHeaderSurface({ style, children, ...rest }) {
  const { assets } = useTenantTheme();
  const [from, middle, to] = UI.headerColors;
  return (
    <LinearGradient colors={UI.headerColors} {...CORNER} style={[{ overflow: 'hidden' }, style]} {...rest}>
      {assets.headerImage ? (
        <>
          <Image source={{ uri: assets.headerImage }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <LinearGradient colors={[withAlpha(from, 0.82), withAlpha(middle, 0.68), withAlpha(to, 0.82)]} {...CORNER} style={StyleSheet.absoluteFill} pointerEvents="none" />
        </>
      ) : null}
      {children}
    </LinearGradient>
  );
}
