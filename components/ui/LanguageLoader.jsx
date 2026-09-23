import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Globe } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';

export default function LanguageLoader({ visible }) {
  if (!visible) return null;

  return <LoaderContent />;
}

function LoaderContent() {
  const { locale } = useTranslation();
  const isArabic = locale === 'ar';
  const overlayOp = useRef(new Animated.Value(0)).current;

  // spinner rotation
  const spin = useRef(new Animated.Value(0)).current;

  // progress bar shimmer
  const progW = useRef(new Animated.Value(0.2)).current;

  // three dot pulse
  const dot1 = useRef(new Animated.Value(0.18)).current;
  const dot2 = useRef(new Animated.Value(0.18)).current;
  const dot3 = useRef(new Animated.Value(0.18)).current;

  // icon glow pulse
  const glowShadow = useRef(new Animated.Value(8)).current;
  const glowOp = useRef(new Animated.Value(0.42)).current;

  useEffect(() => {
    const animations = [];

    // Fade in overlay
    animations.push(
      Animated.timing(overlayOp, {
        toValue: 1,
        duration: 260,
        useNativeDriver: true,
      }),
    );
    animations[0].start();

    // Spinner loop
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1100,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animations.push(spinLoop);
    spinLoop.start();

    // Progress shimmer loop
    const progLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(progW, {
          toValue: 0.85,
          duration: 1700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.timing(progW, {
          toValue: 0.2,
          duration: 1700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
      ]),
    );
    animations.push(progLoop);
    progLoop.start();

    // Dot stagger
    const makeDot = (dot, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, { toValue: 1, duration: 380, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0.18, duration: 380, useNativeDriver: true }),
          Animated.delay(380),
        ]),
      );
    const d1 = makeDot(dot1, 0);
    const d2 = makeDot(dot2, 200);
    const d3 = makeDot(dot3, 400);
    animations.push(d1, d2, d3);
    d1.start();
    d2.start();
    d3.start();

    // Glow pulse
    const glowR = Animated.loop(
      Animated.sequence([
        Animated.timing(glowShadow, {
          toValue: 26,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(glowShadow, {
          toValue: 8,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ]),
    );
    const glowO = Animated.loop(
      Animated.sequence([
        Animated.timing(glowOp, {
          toValue: 0.76,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(glowOp, {
          toValue: 0.38,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ]),
    );
    animations.push(glowR, glowO);
    glowR.start();
    glowO.start();

    return () => {
      animations.forEach(a => {
        try {
          a.stop?.();
        } catch {}
      });
      overlayOp.stopAnimation();
      spin.stopAnimation();
      progW.stopAnimation();
      dot1.stopAnimation();
      dot2.stopAnimation();
      dot3.stopAnimation();
      glowShadow.stopAnimation();
      glowOp.stopAnimation();
    };
  }, []);

  const spinDeg = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const progWidth = progW.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View style={[S.overlay, { opacity: overlayOp }]}>
      <View style={S.card}>
        {/* Globe icon with animated glow */}
        <Animated.View
          style={[
            S.iconWrap,
            {
              shadowRadius: glowShadow,
              shadowOpacity: glowOp,
            },
          ]}>
          <LinearGradient colors={['#2563eb', '#0284c7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={S.iconGradient}>
            <Globe size={26} color='#fff' strokeWidth={1.8} />
          </LinearGradient>
        </Animated.View>

        {/* Spinning ring */}
        <Animated.View style={[S.spinnerWrap, { transform: [{ rotate: spinDeg }] }]}>
          <View style={S.ringTrack} />
          <View style={S.ringArc} />
        </Animated.View>

        {/* Labels */}
        {/* Labels */}
        <Text style={S.label}>{isArabic ? 'جارٍ تغيير اللغة…' : 'Switching language…'}</Text>
        <Text style={S.sublabel}>{isArabic ? 'يرجى الانتظار لحظة' : 'Please wait a moment'}</Text>
        {/* Progress bar */}
        <View style={S.progTrack}>
          <Animated.View style={[S.progFill, { width: progWidth }]} />
        </View>

        {/* Animated dots */}
        <View style={S.dotsRow}>
          {[dot1, dot2, dot3].map((anim, i) => (
            <Animated.View key={i} style={[S.dot, { opacity: anim }]} />
          ))}
        </View>
      </View>
    </Animated.View>
  );
}

const S = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(8,12,28,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },

  card: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 24,
    paddingHorizontal: 36,
    paddingTop: 28,
    paddingBottom: 24,
    minWidth: 180,
  },

  iconWrap: {
    width: 58,
    height: 58,
    borderRadius: 18,
    marginBottom: 18,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 6 },
    elevation: 14,
  },
  iconGradient: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  spinnerWrap: {
    width: 40,
    height: 40,
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringTrack: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  ringArc: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: 'transparent',
    borderTopColor: '#3b82f6',
    borderRightColor: '#3b82f6',
  },

  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#f1f5f9',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  sublabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.40)',
    letterSpacing: 0.3,
    marginTop: 4,
    textAlign: 'center',
  },

  progTrack: {
    width: 100,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
    marginTop: 16,
  },
  progFill: {
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 2,
  },

  dotsRow: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 10,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#3b82f6',
  },
});
