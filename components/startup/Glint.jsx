import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';

/**
 * A band of light that crosses a picture without leaving its outline. `children` is the same
 * picture in plain white; only the part under the moving band shows. `progress` runs 0 → 1.
 */
export default function Glint({ progress, width, height, band = 34, opacity = 0.55, children }) {
  const tall = height + width * 0.7;
  const from = -band - height * 0.4;
  const to = width + height * 0.4;
  const window = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.15, 0.85, 1], [0, opacity, opacity, 0]),
    transform: [{ translateX: interpolate(progress.value, [0, 1], [from, to]) }, { rotate: '18deg' }],
  }));
  // Undoes the band's own movement, so the picture inside stays where the real one is.
  const still = useAnimatedStyle(() => ({
    transform: [{ rotate: '-18deg' }, { translateX: -interpolate(progress.value, [0, 1], [from, to]) }],
  }));
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: (height - tall) / 2, width: band, height: tall, overflow: 'hidden' }, window]}>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: band, height: tall }, still]}>
          <View style={{ position: 'absolute', left: 0, top: (tall - height) / 2, width, height }}>{children}</View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
