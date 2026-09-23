import React, { useEffect, useState, memo, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
  withDelay,
  withRepeat,
  interpolate,
  Extrapolation,
  cancelAnimation,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { NEU_BG, neuRaisedStyle } from '../../helpers/NeuRaised';
import { useTenantTheme } from '../../context/TenantThemeContext';

const { width: SW } = Dimensions.get('window');

const PILL_H = 30;
const CHIP_PX = 16;
const TRACK_PY = 3;
const FONT_SZ = 11;

const DAY_CARD_MIN_W = 56;
const DAY_CARD_H = 58;
const DAY_CARD_GAP = 8;

const CHIP = {
  activeText: '#ffffff',
  inactiveText: COLORS.lightMuted,
  glowRing: COLORS.primary[200],
};

function ShimmerStreak({ top, opacity }) {
  const tx = useSharedValue(-SW * 0.5);
  useEffect(() => {
    tx.value = withDelay(
      1200,
      withRepeat(
        withSequence(
          withTiming(SW * 1.2, { duration: 2800 }),
          withTiming(-SW * 0.5, { duration: 0 }),
          withTiming(-SW * 0.5, { duration: 5000 }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(tx);
  }, []);
  const s = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  return (
    <Animated.View pointerEvents='none' style={[s, { position: 'absolute', top, left: 0, width: SW * 0.35, height: 1 }]}>
      <LinearGradient colors={['transparent', `rgba(255,255,255,${opacity})`, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

function Particle({ x, y, size, delay, color }) {
  const ty = useSharedValue(0);
  const o = useSharedValue(0);
  useEffect(() => {
    o.value = withDelay(delay, withRepeat(withSequence(withTiming(0.5, { duration: 1400 }), withTiming(0, { duration: 1400 })), -1, false));
    ty.value = withDelay(delay, withRepeat(withSequence(withTiming(-8, { duration: 2400 }), withTiming(0, { duration: 2400 })), -1, true));
    return () => {
      cancelAnimation(o);
      cancelAnimation(ty);
    };
  }, []);
  const s = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateY: ty.value }] }));
  return (
    <Animated.View
      pointerEvents='none'
      style={[s, { position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}
    />
  );
}

export function DayTabsHeader({ children, tabs, active, isRTL, style }) {
  const { colors } = useTenantTheme();
  const primary = colors?.primaryScale || COLORS.primary;
  const secondary = colors?.secondaryScale || COLORS.secondary;
  const shift = useSharedValue(0);
  const orbScale = useSharedValue(1);

  useEffect(() => {
    const list = tabs || [];
    const idx = list.findIndex(t => t.key === active);
    const total = Math.max(list.length - 1, 1);
    const norm = isRTL ? 1 - idx / total : idx / total;
    shift.value = withSpring(norm, { damping: 26, stiffness: 170, mass: 0.9 });
    orbScale.value = withSequence(withTiming(1.2, { duration: 180 }), withSpring(1.0, { damping: 13, stiffness: 200 }));
    return () => {
      cancelAnimation(shift);
      cancelAnimation(orbScale);
    };
  }, [active, isRTL, tabs]);

  const meshStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(shift.value, [0, 1], [0, isRTL ? SW * 0.3 : -SW * 0.3], Extrapolation.CLAMP),
      },
    ],
  }));
  const orb3Style = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(shift.value, [0, 1], isRTL ? [SW * 0.3, SW * 0.05] : [SW * 0.05, SW * 0.3], Extrapolation.CLAMP) }],
    opacity: interpolate(shift.value, [0, 0.5, 1], [0.09, 0.16, 0.09], Extrapolation.CLAMP),
  }));

  return (
    <View style={[{ overflow: 'hidden', position: 'relative', backgroundColor: primary[900] }, style]}>
      <LinearGradient
        colors={[primary[900], primary[800], primary[700], secondary[700]]}
        start={{ x: isRTL ? 1 : 0, y: 0 }}
        end={{ x: isRTL ? 0 : 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <View pointerEvents='none' style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.010)' }} />
      <Animated.View
        pointerEvents='none'
        style={[meshStyle, { position: 'absolute', top: 0, bottom: 0, left: isRTL ? undefined : 0, right: isRTL ? 0 : undefined, width: SW * 1.65 }]}>
        <LinearGradient
          colors={['transparent', `${primary[400]}35`, `${secondary[300]}25`, `${primary[500]}15`, 'transparent']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <Animated.View
        pointerEvents='none'
        style={[orb3Style, { position: 'absolute', top: '30%', left: 0, width: SW * 0.26, height: SW * 0.26, borderRadius: SW * 0.13, backgroundColor: primary[300] }]}
      />
      <View
        pointerEvents='none'
        style={{
          position: 'absolute',
          top: -28,
          left: isRTL ? undefined : -38,
          right: isRTL ? -38 : undefined,
          width: SW * 0.52,
          height: SW * 0.52,
          borderRadius: SW * 0.26,
          backgroundColor: 'rgba(255,255,255,0.033)',
          transform: [{ rotate: isRTL ? '30deg' : '-30deg' }],
        }}
      />
      <LinearGradient
        pointerEvents='none'
        colors={['transparent', 'rgba(0,0,0,0.15)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 24 }}
      />
      <LinearGradient
        pointerEvents='none'
        colors={['rgba(255,255,255,0.09)', 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 32 }}
      />
      <Particle x={SW * 0.15} y={6} size={2} delay={0} color={`${primary[300]}BB`} />
      <Particle x={SW * 0.48} y={12} size={1.5} delay={500} color={`${secondary[300]}88`} />
      <Particle x={SW * 0.75} y={5} size={2} delay={900} color={`${primary[200]}77`} />
      <Particle x={SW * 0.88} y={16} size={1.5} delay={1400} color={`${secondary[400]}66`} />
      <ShimmerStreak top={1} opacity={0.055} />
      <ShimmerStreak top={16} opacity={0.025} />

      <View style={{ position: 'relative', zIndex: 10 }}>{children}</View>
    </View>
  );
}

/** Compact vertical day cards — used only for workout day selector */
function DayCardChip({ label, date, isActive, isRTL, onPress, enterDelay, tone = 'default', onLayout }) {
  const entryScale = useSharedValue(0.85);
  const entryO = useSharedValue(0);
  const press = useSharedValue(1);
  const onPrimary = tone === 'onPrimary';

  useEffect(() => {
    entryO.value = withDelay(enterDelay, withTiming(1, { duration: 220 }));
    entryScale.value = withDelay(enterDelay, withSpring(1, { damping: 18, stiffness: 240 }));
  }, [enterDelay]);

  useEffect(() => {
    press.value = withSpring(isActive ? 1.02 : 1, { damping: 14, stiffness: 220 });
  }, [isActive]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: entryO.value,
    transform: [{ scale: entryScale.value * press.value }],
  }));

  const activeStyle = onPrimary
    ? {
        backgroundColor: '#fff',
        shadowColor: COLORS.primary[900],
        shadowOpacity: 0.4,
        shadowRadius: 10,
        shadowOffset: { width: 4, height: 5 },
        elevation: 8,
      }
    : {
        backgroundColor: COLORS.primary[500],
        shadowColor: COLORS.primary[700],
        shadowOpacity: 0.45,
        shadowRadius: 10,
        shadowOffset: { width: 4, height: 5 },
        elevation: 8,
      };

  // headerBtn-like glass chrome, Android-safe: uniform border only
  // (per-side border colors / elevation on rgba draw an inner rectangle)
  const inactiveStyle = onPrimary
    ? {
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1.3,
        borderColor: 'rgba(255,255,255,0.30)',
        overflow: 'hidden',
      }
    : neuRaisedStyle(NEU_BG, 0.85, RADIUS.lg);

  const labelColor = isActive ? (onPrimary ? COLORS.primary[700] : '#fff') : onPrimary ? 'rgba(255,255,255,0.7)' : COLORS.lightMuted;
  const dateColor = isActive ? (onPrimary ? COLORS.primary[800] : '#fff') : onPrimary ? '#fff' : COLORS.lightText;

  return (
    <Animated.View style={wrapStyle}>
      <TouchableOpacity
        onPressIn={() => {
          press.value = withTiming(0.94, { duration: 55 });
        }}
        onPress={onPress}
        onPressOut={() => {
          press.value = withSpring(isActive ? 1.02 : 1, { damping: 12, stiffness: 400 });
        }}
        onLayout={event => {
          const { width, x } = event.nativeEvent.layout;
          if (onLayout) onLayout(width, x);
        }}
        activeOpacity={1}
        style={{
          minWidth: DAY_CARD_MIN_W,
          height: DAY_CARD_H,
          paddingHorizontal: SPACING[2],
          borderRadius: RADIUS.lg,
          alignItems: 'center',
          justifyContent: 'center',
          ...(isActive ? activeStyle : inactiveStyle),
        }}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 10,
            fontFamily: getFont(isActive ? 'bold' : 'medium', isRTL),
            color: labelColor,
            letterSpacing: 0.2,
            textTransform: 'uppercase',
            marginBottom: 2,
          }}>
          {label}
        </Text>
        <Text
          style={{
            fontSize: 18,
            fontFamily: getFont('black', isRTL),
            color: dateColor,
            letterSpacing: -0.5,
            lineHeight: 22,
            fontVariant: ['tabular-nums'],
          }}>
          {date != null ? String(date) : '—'}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

/**
 * @param {'pills'|'dayCards'} [variant='pills']
 *   - pills: compact chip track (section / filter tabs)
 *   - dayCards: tall day cards with date — same as MyWorkouts day selector
 * @param {'auto'|'start'|'end'} [align='auto']
 *   - auto/start: pack toward reading start (RIGHT in RTL, LEFT in LTR)
 *   - end: pack toward the opposite edge
 *
 * Chronological order: first tab in `tabs` is the earliest day.
 * In RTL that first day sits on the RIGHT (row-reverse) so reading starts at day 20, not 24.
 */
export function DayTabs({ tabs, active, onChange, isRTL, variant = 'pills', align = 'auto', tone = 'default' }) {
  const [tabLayouts, setTabLayouts] = useState({});
  const scrollViewRef = useRef(null);
  const containerRef = useRef(null);

  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);

  const isDayCards = variant === 'dayCards';
  const onPrimary = tone === 'onPrimary';
  // RTL: earliest day on the RIGHT. LTR: earliest day on the LEFT.
  const rowDir = isRTL ? 'row-reverse' : 'row';
  // With the correct rowDir, flex-start = reading start side.
  const justify = align === 'end' ? 'flex-end' : 'flex-start';

  useEffect(() => {
    const layout = tabLayouts[active];
    if (!layout?.width) return;

    // Prefer measured x — correct for both row and row-reverse.
    if (!isDayCards) {
      pillX.value = withSpring(layout.x, { damping: 22, stiffness: 280, mass: 0.75 });
      pillW.value = withSpring(layout.width, { damping: 22, stiffness: 280, mass: 0.75 });
    }

    setTimeout(() => {
      if (!scrollViewRef.current) return;
      const target = Math.max(0, layout.x - Math.max(24, (SW - layout.width) / 2));
      scrollViewRef.current.scrollTo({ x: target, animated: true });
    }, 50);
  }, [active, tabLayouts, isRTL, isDayCards]);

  const pillStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: pillX.value,
    width: pillW.value,
    top: TRACK_PY - 3,
    bottom: TRACK_PY + 2,
    borderRadius: RADIUS.full,
    backgroundColor: onPrimary ? '#fff' : COLORS.primary[500],
    shadowColor: onPrimary ? COLORS.primary[900] : COLORS.primary[700],
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 3, height: 4 },
    elevation: 6,
    zIndex: 5,
  }));

  const handlePress = key => {
    Haptics.selectionAsync();
    onChange(key);
  };

  const handleTabLayout = (key, width, x) => {
    setTabLayouts(prev => ({ ...prev, [key]: { width, x } }));
  };

  if (isDayCards) {
    return (
      <ScrollView
        ref={scrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate='fast'
        contentContainerStyle={{
          paddingHorizontal: SPACING[4],
          paddingVertical: 2,
          paddingBottom: SPACING[3],
          gap: DAY_CARD_GAP,
          flexGrow: 1,
          flexDirection: rowDir,
          justifyContent: justify,
        }}>
        {(tabs || []).map(({ key, label, date }, index) => (
          <DayCardChip
            key={key}
            label={label}
            date={date}
            isActive={key === active}
            isRTL={!!isRTL}
            enterDelay={index * 40}
            onPress={() => handlePress(key)}
            tone={tone}
            onLayout={(width, x) => handleTabLayout(key, width, x)}
          />
        ))}
      </ScrollView>
    );
  }

  return (
    <View>
      <ScrollView
        ref={scrollViewRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate='fast'
        onContentSizeChange={() => {
          // Packing sits on the right in RTL; keep the reading-start edge visible.
          if (!isRTL) return;
          requestAnimationFrame(() => {
            scrollViewRef.current?.scrollToEnd?.({ animated: false });
          });
        }}
        contentContainerStyle={{
          paddingHorizontal: onPrimary ? 0 : SPACING[4],
          paddingVertical: TRACK_PY,
          flexGrow: 1,
          flexDirection: rowDir,
          justifyContent: justify,
        }}>
        <View
          ref={containerRef}
          style={{
            gap: 4,
            flexDirection: rowDir,
            position: 'relative',
            minHeight: PILL_H + TRACK_PY * 2,
          }}>
          <Animated.View style={[pillStyle, onPrimary && { opacity: 0 }]} pointerEvents='none' />
          {(tabs || []).map(({ key, label }, index) => {
            const isActive = key === active;
            return (
              <TabChip
                key={key}
                tabKey={key}
                label={label}
                index={index}
                isActive={isActive}
                isRTL={!!isRTL}
                enterDelay={index * 45}
                onPress={() => handlePress(key)}
                onLayout={(width, x) => handleTabLayout(key, width, x)}
                allTabs={tabs}
                tone={tone}
              />
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const TabChip = memo(function TabChip({ tabKey, label, isActive, onPress, isRTL, enterDelay, onLayout, index, allTabs, tone = 'default' }) {
  const entryScale = useSharedValue(0.78);
  const entryO = useSharedValue(0);
  const press = useSharedValue(1);
  const glowO = useSharedValue(0);
  const onPrimary = tone === 'onPrimary';

  useEffect(() => {
    entryO.value = withDelay(enterDelay, withTiming(1, { duration: 220 }));
    entryScale.value = withDelay(enterDelay, withSpring(1, { damping: 18, stiffness: 240 }));
  }, [enterDelay]);

  useEffect(() => {
    glowO.value = isActive
      ? withRepeat(withSequence(withTiming(1, { duration: 900 }), withTiming(0.3, { duration: 900 })), -1, true)
      : withTiming(0, { duration: 250 });
  }, [isActive]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: entryO.value,
    transform: [{ scale: entryScale.value * press.value }],
    zIndex: isActive ? 6 : 1,
  }));

  const handleLayout = event => {
    const { width, x } = event.nativeEvent.layout;
    if (onLayout) onLayout(width, x);
  };

  const inactiveChip = onPrimary
    ? {
        backgroundColor: 'rgba(255,255,255,0.10)',
        borderWidth: 1.2,
        borderColor: 'rgba(255,255,255,0.28)',
      }
    : neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg);

  const activeChip = onPrimary
    ? {
        backgroundColor: '#fff',
        borderWidth: 1.2,
        borderColor: 'rgba(255,255,255,0.9)',
        shadowColor: COLORS.primary[900],
        shadowOpacity: 0.4,
        shadowRadius: 7,
        shadowOffset: { width: 2, height: 4 },
        elevation: 7,
      }
    : { backgroundColor: 'transparent' };

  const textColor = isActive
    ? onPrimary
      ? COLORS.primary[700]
      : CHIP.activeText
    : onPrimary
      ? 'rgba(255,255,255,0.65)'
      : CHIP.inactiveText;

  return (
    <Animated.View style={wrapStyle}>
      <TouchableOpacity
        onPressIn={() => {
          press.value = withTiming(0.91, { duration: 55 });
        }}
        onPress={onPress}
        onPressOut={() => {
          press.value = withSpring(1.0, { damping: 12, stiffness: 400 });
        }}
        onLayout={handleLayout}
        activeOpacity={1}
        style={{
          height: PILL_H,
          paddingHorizontal: CHIP_PX,
          borderRadius: RADIUS.lg,
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 48,
          overflow: 'visible',
          ...(isActive ? activeChip : inactiveChip),
        }}>
        <Text
          style={{
            fontSize: FONT_SZ,
            fontFamily: getFont(isActive ? 'bold' : 'semiBold', isRTL),
            color: textColor,
            letterSpacing: 0.15,
            zIndex: 3,
            includeFontPadding: false,
            textAlignVertical: 'center',
          }}>
          {label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
});

export default DayTabs;
