import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StatusBar, StyleSheet, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { RotateCw } from 'lucide-react-native';
import BrandLogo from '../atoms/BrandLogo';
import Barbell, { BARBELL_RATIO, BarbellFloor } from './Barbell';
import Glint from './Glint';
import { LogoMark, MARK_HEIGHT, MARK_WIDTH } from './LogoMark';
import { DEFAULT_APP_NAME, PLATFORM_HEADER, mixHex } from '../../helpers/brandTheme';
import { getFontObject, withAlpha } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';

const gradientLine = { start: { x: 0.1, y: 0 }, end: { x: 0.9, y: 1 } };
const glideOut = Easing.bezier(0.22, 1, 0.36, 1);

// ── Timing ───────────────────────────────────────────────────────────────────
/** The logo on its own, from the native splash to the moment the bar comes out of it. */
const LOGO_MS = 1150;
/** Plates, counted from that moment: the first one sets off, then one after the other. */
const PLATES_FROM = 420;
const PLATE_EVERY = 190;
const PLATE_MS = 250;
const hitAt = i => PLATES_FROM + i * PLATE_EVERY + PLATE_MS;
/** Plates and clips are on by then; an early "ready" waits for it, never longer. */
const LOADED_AT = hitAt(3) + 140;
const EXIT_MS = 440;

/** Where the dumbbell sits inside the mark, from its middle: the bar starts there. */
const DUMBBELL_Y = 18;
const BAR_START = 0.36;

// ── Stage ────────────────────────────────────────────────────────────────────
/** The lights of the room: edges go dark, a lamp above and its glow on the floor. */
function Lights({ width, height, dark, floorY }) {
  const x = width / 2;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <RadialGradient id="edge" gradientUnits="userSpaceOnUse" cx={x} cy={height * 0.47} rx={width * 0.95} ry={height * 0.6}>
          <Stop offset="0" stopColor={dark} stopOpacity={0.1} />
          <Stop offset="0.45" stopColor={dark} stopOpacity={0.5} />
          <Stop offset="1" stopColor={dark} stopOpacity={0.94} />
        </RadialGradient>
        <RadialGradient id="pool" gradientUnits="userSpaceOnUse" cx={x} cy={floorY} rx={width * 0.62} ry={height * 0.1}>
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.3} />
          <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="lamp" gradientUnits="userSpaceOnUse" cx={x} cy={-height * 0.04} rx={width * 0.62} ry={height * 0.5}>
          <Stop offset="0" stopColor="#ffffff" stopOpacity={0.3} />
          <Stop offset="0.45" stopColor="#ffffff" stopOpacity={0.08} />
          <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={height} fill="url(#edge)" />
      <Rect width={width} height={height * 0.5} fill="url(#lamp)" />
      <Rect y={floorY - height * 0.1} width={width} height={height * 0.2} fill="url(#pool)" />
    </Svg>
  );
}

/** A ring that leaves the logo and thins out. */
function Ring({ progress, size }) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.08, 1], [0, 0.6, 0]),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.35, 1]) }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: '#ffffff' }, style]} />;
}

/** One letter of the name, rising into place in its turn. */
function Letter({ char, index, count, shown }) {
  const from = (index / count) * 0.55;
  const style = useAnimatedStyle(() => {
    const p = interpolate(shown.value, [from, from + 0.45], [0, 1], 'clamp');
    return { opacity: p, transform: [{ translateY: (1 - p) * 22 }, { scale: 0.8 + p * 0.2 }] };
  });
  return <Animated.Text style={[getFontObject('900', false), { fontSize: 36, lineHeight: 46, letterSpacing: -0.6, color: '#ffffff' }, style]}>{char}</Animated.Text>;
}

/**
 * Opening screen, in one take: it starts as the native splash left off, the lights go down on the
 * logo, a barbell comes out of it and is loaded plate by plate, and once the app is ready the bar
 * is lifted away. After the opening only `ready` decides how long it stays.
 *
 * known    whose look to use is decided; the logo waits for it before the bar comes in
 * colors   the gradient behind it (the platform blue, or the coach's header)
 * logo     the coach's logo takes the place of the So7baFit mark (never on a first open)
 * logoUri  the coach's own loading-screen logo, when they uploaded one
 * stalled  loading takes too long: stop the loop and offer `onRetry`
 * onLifted the bar is off the screen; the gradient stays, so a screen on the same gradient can take over
 * fadeOut  then fade the gradient too (when the next screen is drawn underneath), and call onDone
 */
export default function BarbellLoader({ known = true, colors, ink = '#ffffff', logo = false, logoUri, ready, stalled, onRetry, onLifted, fadeOut = false, onDone }) {
  const { t, isRTL } = useTranslation();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();

  const [drawn, setDrawn] = useState(false);
  const [logoShown, setLogoShown] = useState(reduced);
  const [loaded, setLoaded] = useState(false);
  const [lifted, setLifted] = useState(false);
  const barIn = logoShown && known;

  // Sizes: the bar spans the screen; the logo ends up above it, also on a short phone.
  const barWidth = Math.min(width * 1.04, 460);
  const barHeight = barWidth * BARBELL_RATIO;
  const barY = Math.min(height * 0.05, 40);
  const markY = barY - barHeight * 0.5 - Math.min(height * 0.085, 72);
  const floorY = height / 2 + barY + barHeight * 0.36;

  // The logo's own part.
  const pop = useSharedValue(1);
  const ringA = useSharedValue(0);
  const ringB = useSharedValue(0);
  const name = useSharedValue(0);
  const shine = useSharedValue(0);
  const dim = useSharedValue(0);
  // From the logo to the bar, then the plates.
  const move = useSharedValue(0);
  const grow = useSharedValue(0);
  const plate1 = useSharedValue(1);
  const plate2 = useSharedValue(1);
  const plate3 = useSharedValue(1);
  const clips = useSharedValue(1);
  const plates = useMemo(() => [plate1, plate2, plate3], [plate1, plate2, plate3]);
  const jolt = useSharedValue(0);
  const flash = useSharedValue(0);
  // Waiting and leaving.
  const lift = useSharedValue(0);
  const barShine = useSharedValue(0);
  const sweep = useSharedValue(0);
  const fill = useSharedValue(0);
  const out = useSharedValue(0);
  const root = useSharedValue(1);

  // Drawn exactly over the native splash, which can go now.
  const onMark = useCallback(() => {
    requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => {});
      setDrawn(true);
    });
  }, []);
  // The picture is bundled; should it ever not report back, the opening goes on without it.
  useEffect(() => {
    const timer = setTimeout(onMark, 700);
    return () => clearTimeout(timer);
  }, [onMark]);

  // 1. The logo: draws breath, strikes, and the lights go down around it.
  useEffect(() => {
    if (!drawn || reduced) return undefined;
    pop.value = withSequence(withTiming(0.88, { duration: 190, easing: Easing.out(Easing.quad) }), withSpring(1.12, { damping: 9, stiffness: 190, mass: 0.7 }));
    dim.value = withDelay(120, withTiming(1, { duration: 620, easing: Easing.out(Easing.quad) }));
    ringA.value = withDelay(210, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
    ringB.value = withDelay(340, withTiming(1, { duration: 1000, easing: Easing.out(Easing.cubic) }));
    name.value = withDelay(250, withTiming(1, { duration: 620, easing: Easing.out(Easing.quad) }));
    shine.value = withDelay(400, withTiming(1, { duration: 640, easing: Easing.inOut(Easing.quad) }));
    const timer = setTimeout(() => setLogoShown(true), LOGO_MS);
    return () => clearTimeout(timer);
  }, [dim, drawn, name, pop, reduced, ringA, ringB, shine]);

  // 2. The bar grows out of the logo's dumbbell while the logo moves up, and the plates go on.
  useEffect(() => {
    if (!barIn) return undefined;
    if (reduced) {
      [...plates, clips].forEach(v => { v.value = 0; });
      dim.value = 1;
      grow.value = 1;
      move.value = 1;
      const timer = setTimeout(() => setLoaded(true), 0);
      return () => clearTimeout(timer);
    }
    move.value = withTiming(1, { duration: 620, easing: glideOut });
    grow.value = withSpring(1, { damping: 14, stiffness: 130, mass: 0.8 });
    [...plates, clips].forEach((plate, i) => {
      const last = i === plates.length;
      plate.value = withDelay(
        PLATES_FROM + i * PLATE_EVERY,
        // In at full speed, a short bounce off the one before it, then seated.
        withSequence(withTiming(0, { duration: PLATE_MS, easing: Easing.in(Easing.quad) }), withTiming(last ? 0 : 0.035, { duration: 60 }), withTiming(0, { duration: 80 })),
      );
    });
    const hits = plates.map((_, i) => setTimeout(() => {
      const force = 7 - i * 1.6;
      jolt.value = withSequence(withTiming(force, { duration: 45 }), withTiming(-force * 0.5, { duration: 65 }), withSpring(0, { damping: 9, stiffness: 320, mass: 0.5 }));
      flash.value = withSequence(withTiming(1, { duration: 40 }), withTiming(0, { duration: 260 }));
    }, hitAt(i)));
    const timer = setTimeout(() => setLoaded(true), LOADED_AT);
    return () => [...hits, timer].forEach(clearTimeout);
  }, [barIn, clips, dim, flash, grow, jolt, move, plates, reduced]);

  // 3. Slow reps for as long as loading takes.
  const leaving = !!ready && loaded;
  useEffect(() => {
    if (!loaded || reduced || stalled || leaving) return undefined;
    lift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 760, easing: Easing.out(Easing.cubic) }),
        withTiming(0, { duration: 640, easing: Easing.in(Easing.quad) }),
        withTiming(0, { duration: 130 }),
      ),
      -1,
      false,
    );
    barShine.value = 0;
    barShine.value = withRepeat(withSequence(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 630 }), withTiming(0, { duration: 0 })), -1, false);
    sweep.value = 0;
    sweep.value = withRepeat(withTiming(1, { duration: 1150, easing: Easing.inOut(Easing.quad) }), -1, false);
    return () => {
      [lift, barShine, sweep].forEach(cancelAnimation);
      lift.value = withTiming(0, { duration: 160 });
      barShine.value = withTiming(0, { duration: 100 });
    };
  }, [barShine, leaving, lift, loaded, reduced, stalled, sweep]);

  // 4. Ready: the line fills, the bar dips and is thrown up, and the lights come back on.
  useEffect(() => {
    if (!leaving) return;
    const off = done => {
      'worklet';
      if (done) runOnJS(setLifted)(true);
    };
    fill.value = withTiming(1, { duration: reduced ? 0 : 200 });
    if (reduced) {
      dim.value = withTiming(0, { duration: 200 });
      out.value = withTiming(1, { duration: 200 }, off);
      return;
    }
    out.value = withDelay(60, withSequence(withTiming(-0.09, { duration: 170, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: EXIT_MS, easing: Easing.in(Easing.cubic) }, off)));
    dim.value = withDelay(300, withTiming(0, { duration: EXIT_MS - 60 }));
  }, [dim, fill, leaving, out, reduced]);

  useEffect(() => {
    if (lifted) onLifted?.();
  }, [lifted, onLifted]);

  // The next screen is drawn underneath and ready: let it through.
  useEffect(() => {
    if (!lifted || !fadeOut) return;
    root.value = withTiming(0, { duration: reduced ? 120 : 300 }, done => done && onDone && runOnJS(onDone)());
  }, [fadeOut, lifted, onDone, reduced, root]);

  // Everything on the stage leaves with the bar.
  const gone = v => {
    'worklet';
    return interpolate(v, [0.25, 0.95], [1, 0], 'clamp');
  };
  const rise = reduced ? 0 : height * 0.34;

  const rootStyle = useAnimatedStyle(() => ({ opacity: root.value }));
  const gradientStyle = useAnimatedStyle(() => ({ opacity: move.value }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.value }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value * 0.07 }));
  const topStyle = useAnimatedStyle(() => ({
    opacity: gone(out.value),
    transform: [{ translateY: move.value * markY + jolt.value * 0.35 - Math.max(out.value, 0) * rise * 0.5 }, { scale: pop.value * interpolate(move.value, [0, 1], [1, 0.66]) }],
  }));
  const markStyle = useAnimatedStyle(() => ({ opacity: logo ? interpolate(move.value, [0, 0.6], [1, 0], 'clamp') : 1 }));
  const tileStyle = useAnimatedStyle(() => ({ opacity: interpolate(move.value, [0.25, 0.9], [0, 1], 'clamp') }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: interpolate(move.value, [0, 0.45], [1, 0], 'clamp'), transform: [{ translateY: MARK_HEIGHT / 2 + 48 + move.value * 46 }] }));
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(grow.value, [0, 0.12], [0, 1], 'clamp') * gone(out.value),
    transform: [
      { translateY: interpolate(grow.value, [0, 1], [DUMBBELL_Y, barY]) + jolt.value - lift.value * 20 - out.value * rise },
      { rotate: `${(1 - grow.value) * -6 - lift.value * 0.7}deg` },
      { scale: interpolate(grow.value, [0, 1], [BAR_START, 1]) + Math.max(out.value, 0) * 0.16 },
    ],
  }));
  const floorStyle = useAnimatedStyle(() => ({
    opacity: interpolate(grow.value, [0.3, 1], [0, 1], 'clamp') * (1 - plate1.value * 0.75) * (1 - lift.value * 0.35) * gone(out.value * 1.6),
    transform: [{ translateY: barY }, { scaleX: 1 - lift.value * 0.05 }],
  }));
  const lineStyle = useAnimatedStyle(() => ({ opacity: interpolate(move.value, [0.5, 1], [0, 1], 'clamp') * gone(out.value) }));
  const sweepStyle = useAnimatedStyle(() => ({ opacity: 1 - fill.value, transform: [{ translateX: -70 + sweep.value * 230 }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const onDark = ink === '#ffffff';
  const dark = mixHex(colors[2], '#000000', onDark ? 0.66 : 0.12);
  const center = [StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }];

  return (
    <Animated.View style={[{ flex: 1, direction: 'ltr', backgroundColor: PLATFORM_HEADER[1] }, rootStyle]} accessibilityRole="progressbar" accessibilityLabel={t('startup.loading')} accessibilityState={{ busy: !ready }}>
      <StatusBar barStyle={!barIn || onDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
      {/* Flat blue first, as the native splash; the gradient comes up with the bar. */}
      <Animated.View style={[StyleSheet.absoluteFill, gradientStyle]}>
        <LinearGradient colors={colors} {...gradientLine} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dimStyle]}>
        <Lights width={width} height={height} dark={dark} floorY={floorY} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#ffffff' }, flashStyle]} />

      <Animated.View pointerEvents="none" style={[center, floorStyle]}><BarbellFloor width={barWidth} /></Animated.View>

      {reduced ? null : (
        <View pointerEvents="none" style={center}>
          <Ring progress={ringA} size={width * 1.15} />
          <Ring progress={ringB} size={width * 0.85} />
        </View>
      )}

      <Animated.View pointerEvents="none" style={[center, topStyle]}>
        <Animated.View style={[{ width: MARK_WIDTH, height: MARK_HEIGHT }, markStyle]}>
          <LogoMark onReady={onMark} />
          {reduced ? null : <Glint progress={shine} width={MARK_WIDTH} height={MARK_HEIGHT} band={22} opacity={0.42}><LogoMark tintColor="#ffffff" /></Glint>}
        </Animated.View>
        {logo ? (
          <Animated.View style={[{ position: 'absolute', padding: 8, borderRadius: 40, backgroundColor: withAlpha(ink, 0.16), borderWidth: 1, borderColor: withAlpha(ink, 0.3) }, tileStyle]}>
            <BrandLogo uri={logoUri} on={colors[1]} size={108} borderRadius={32} />
          </Animated.View>
        ) : null}
      </Animated.View>

      {/* Someone's coach has their own name: ours is only for a first open. */}
      {reduced || logo ? null : (
        <Animated.View pointerEvents="none" style={[center, nameStyle]}>
          <View style={{ flexDirection: 'row' }}>
            {[...DEFAULT_APP_NAME].map((char, i) => <Letter key={i} char={char} index={i} count={DEFAULT_APP_NAME.length} shown={name} />)}
          </View>
        </Animated.View>
      )}

      <Animated.View pointerEvents="none" style={[center, barStyle]}>
        <Barbell width={barWidth} color={colors[0]} plates={plates} clips={clips} glint={reduced ? undefined : barShine} />
      </Animated.View>

      <Animated.View pointerEvents="none" style={[{ position: 'absolute', alignSelf: 'center', top: floorY + 46, width: 160, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: withAlpha(ink, 0.2) }, lineStyle]}>
        {reduced ? null : <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: 70, borderRadius: 2, backgroundColor: withAlpha(ink, 0.9) }, sweepStyle]} />}
        <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: ink }, fillStyle]} />
      </Animated.View>

      {stalled ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: floorY + 74, alignItems: 'center', paddingHorizontal: 32 }}>
          <Text style={[getFontObject('600', isRTL), { fontSize: 14, lineHeight: 22, color: ink, textAlign: 'center' }]}>{t('startup.slow')}</Text>
          <TouchableOpacity
            onPress={onRetry}
            accessibilityRole="button"
            activeOpacity={0.85}
            style={{ marginTop: 14, minHeight: 48, paddingHorizontal: 22, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, borderRadius: 14, backgroundColor: ink }}>
            <RotateCw size={16} color={colors[2]} strokeWidth={2.4} />
            <Text style={[getFontObject('700', isRTL), { fontSize: 14.5, color: colors[2] }]}>{t('startup.retry')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </Animated.View>
  );
}
