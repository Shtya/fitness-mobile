import React, { useEffect } from 'react';
import { View } from 'react-native';
import Reanimated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { RADIUS, UI } from '../../helpers/theme';

/** Grey shapes of what is on its way. One <Pulse> drives everything inside it. */
export default function Pulse({ style, children }) {
  const still = useReducedMotion();
  const pulse = useSharedValue(still ? 0.75 : 0.45);
  useEffect(() => {
    if (still) return undefined;
    pulse.value = withRepeat(withTiming(1, { duration: 800 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [pulse, still]);
  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Reanimated.View accessibilityRole='progressbar' style={[style, animated]}>
      {children}
    </Reanimated.View>
  );
}

export const Bone = ({ w, h, radius = RADIUS.full, style }) => <View style={[{ width: w, height: h, borderRadius: radius, backgroundColor: UI.border }, style]} />;
