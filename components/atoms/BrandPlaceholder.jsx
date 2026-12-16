import React from 'react';
import { StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useTenantTheme } from '../../context/TenantThemeContext';

/** Fills the frame of a missing exercise or recipe photo. `children` is the app's own icon. */
export default function BrandPlaceholder({ children }) {
  const { assets } = useTenantTheme();
  if (!assets.placeholder) return children;
  return <Image source={{ uri: assets.placeholder }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />;
}
