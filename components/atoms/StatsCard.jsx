import React, { useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
  Easing,
  StyleSheet,
} from 'react-native';
import { COLORS, RADIUS, getFontObject, withAlpha, UI, themed } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';
import { neuRaisedStyle, NEU_BG, softStyle } from '../../helpers/NeuRaised';
import { useTenantTheme } from '../../context/TenantThemeContext';

const SIZE = {
  sm: { px: 10, py: 10, icon: 13, label: 9, value: 18, sub: 9 },
  md: { px: 14, py: 14, icon: 15, label: 10, value: 22, sub: 10 },
  lg: { px: 18, py: 18, icon: 17, label: 11, value: 28, sub: 11 },
};

/**
 * Flat single-surface card — no nested fill / gradient / dual borders
 * (those cause Android “box inside the box”).
 *
 * @param {'onPrimary'|'default'} [tone='default']
 */
export default function StatsCard({
  icon: Icon,
  label,
  value,
  subtext,
  size = 'md',
  compact = false,
  onPress,
  enterDelay = 0,
  style,
  tone = 'default',
}) {
  const { isRTL } = useTranslation();
  const { palette } = useTenantTheme();
  const sz = SIZE[size] || SIZE.md;
  const onPrimary = tone === 'onPrimary';

  const entryO = useRef(new Animated.Value(0)).current;
  const entryY = useRef(new Animated.Value(10)).current;
  const pressS = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(entryO, {
        toValue: 1,
        duration: 350,
        delay: enterDelay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(entryY, {
        toValue: 0,
        duration: 350,
        delay: enterDelay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
      entryO.stopAnimation();
      entryY.stopAnimation();
    };
  }, []);

  const handlePressIn = useCallback(() => {
    if (!onPress) return;
    Animated.spring(pressS, { toValue: 0.96, useNativeDriver: true, speed: 60 }).start();
  }, [onPress]);

  const handlePressOut = useCallback(() => {
    if (!onPress) return;
    Animated.spring(pressS, { toValue: 1, useNativeDriver: true, speed: 60 }).start();
  }, [onPress]);

  const handlePress = useCallback(() => {
    if (!onPress) return;
    onPress();
  }, [onPress]);

  const Wrapper = onPress ? TouchableOpacity : View;
  const wrapperProps = onPress
    ? { activeOpacity: 1, onPressIn: handlePressIn, onPressOut: handlePressOut, onPress: handlePress }
    : {};

  const iconColor = onPrimary ? withAlpha(UI.onHeader, 0.85) : palette.primaryDark || COLORS.primary.ink;
  const labelColor = onPrimary ? withAlpha(UI.onHeader, 0.7) : palette.muted || COLORS.lightMuted;
  const valueColor = onPrimary ? UI.onHeader : palette.text || COLORS.lightText;
  const subColor = onPrimary ? withAlpha(UI.onHeader, 0.5) : palette.muted || COLORS.lightMuted;

  return (
    <Animated.View
      style={[
        { opacity: entryO, transform: [{ translateY: entryY }, { scale: pressS }] },
        style,
      ]}>
      <Wrapper {...wrapperProps}>
        {compact ? (
          <View
            style={[
              styles.compactCard,
              { flexDirection: isRTL ? 'row-reverse' : 'row' },
              onPrimary ? styles.compactOnPrimary : styles.cardDefault,
            ]}>
            <View style={[styles.compactIcon, onPrimary ? styles.compactIconOnPrimary : null]}>
              {Icon ? <Icon size={13} color={iconColor} strokeWidth={2} /> : null}
            </View>
            <View style={styles.compactText}>
              <Text
                style={[
                  styles.compactValue,
                  getFontObject('black', isRTL),
                  { color: valueColor, textAlign: isRTL ? 'right' : 'left' },
                ]}
                numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}>
                {value}
              </Text>
              <Text
                style={[
                  styles.compactLabel,
                  getFontObject('bold', isRTL),
                  { color: labelColor, textAlign: isRTL ? 'right' : 'left' },
                ]}
                numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}>
                {label}
              </Text>
            </View>
          </View>
        ) : (
        <View style={[styles.card, onPrimary ? styles.cardOnPrimary : styles.cardDefault]}>
          {onPrimary ? (
            <>
              {/* Bevel highlight/shade lines — Android-safe 3D (no per-side borders) */}
              <View pointerEvents='none' style={styles.bevelTop} />
              <View pointerEvents='none' style={styles.bevelBottom} />
            </>
          ) : null}
          <View
            style={[
              styles.topRow,
              {
                flexDirection: isRTL ? 'row-reverse' : 'row',
                paddingHorizontal: sz.px,
                paddingTop: sz.py,
              },
            ]}>
            <Text
              style={[
                styles.label,
                getFontObject('black', isRTL),
                {
                  fontSize: sz.label,
                  flex: 1,
                  color: labelColor,
                  textAlign: isRTL ? 'right' : 'left',
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}>
              {label}
            </Text>
            {Icon ? <Icon size={sz.icon} color={iconColor} strokeWidth={2.2} /> : null}
          </View>

          <Text
            style={[
              styles.value,
              getFontObject('black', isRTL),
              {
                fontSize: sz.value,
                color: valueColor,
                textAlign: isRTL ? 'right' : 'left',
                paddingHorizontal: sz.px,
                marginTop: 6,
              },
            ]}
            numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}>
            {value}
          </Text>

          {subtext ? (
            <Text
              style={[
                styles.subtext,
                getFontObject('medium', isRTL),
                {
                  fontSize: sz.sub,
                  color: subColor,
                  textAlign: isRTL ? 'right' : 'left',
                  paddingHorizontal: sz.px,
                  paddingBottom: sz.py,
                  marginTop: 2,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}>
              {subtext}
            </Text>
          ) : (
            <View style={{ height: sz.py }} />
          )}
        </View>
        )}
      </Wrapper>
    </Animated.View>
  );
}

export function StatsRow({ children, padded = true, showDivider = false, style }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        { gap: 12, paddingHorizontal: padded ? 16 : 0, paddingVertical: 8 },
        style,
      ]}>
      {React.Children.map(children, (child, i) =>
        showDivider && i < React.Children.count(children) - 1 ? (
          <>
            {child}
            <View style={styles.divider} />
          </>
        ) : (
          child
        ),
      )}
    </ScrollView>
  );
}

export function StatsGrid({ items = [], columns = 2, padded = true, style }) {
  const { isRTL } = useTranslation();
  const rows = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));

  return (
    <View style={[{ paddingHorizontal: padded ? 16 : 0, gap: 12 }, style]}>
      {rows.map((row, ri) => (
        <View key={ri} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12 }}>
          {row.map((item, ci) => (
            <StatsCard
              key={item.key ?? `${ri}-${ci}`}
              {...item}
              enterDelay={(ri * columns + ci) * 80}
              style={{ flex: 1 }}
            />
          ))}
          {row.length < columns &&
            Array.from({ length: columns - row.length }).map((_, fi) => (
              <View key={`fill-${fi}`} style={{ flex: 1 }} />
            ))}
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: {
    borderRadius: RADIUS.xl,
  },
  compactCard: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.xl,
  },
  /** A read-only number sits in the header; what can be pressed stands out of it. */
  compactOnPrimary: softStyle(false, { on: 'header', size: 'sm', radius: RADIUS.xl }),
  compactIcon: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  compactIconOnPrimary: {
    backgroundColor: withAlpha(UI.onHeader, 0.16),
  },
  compactText: {
    flex: 1,
    minWidth: 0,
  },
  compactValue: {
    fontSize: 15,
    lineHeight: 24,
  },
  compactLabel: {
    fontSize: 10.5,
    lineHeight: 17,
    marginTop: 1,
  },
  /**
   * Glass chip on gradient headers — headerBtn-like 3D chrome, Android-safe:
   * uniform border + inner highlight/shade lines. Per-side border colors and
   * elevation on translucent fills draw a sharp inner rectangle on Android.
   */
  cardOnPrimary: {
    backgroundColor: withAlpha(UI.onHeader, 0.16),
    borderWidth: 1.3,
    borderColor: withAlpha(UI.onHeader, 0.3),
    overflow: 'hidden',
  },
  bevelTop: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    height: 1.3,
    backgroundColor: withAlpha(UI.onHeader, 0.45),
  },
  bevelBottom: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    height: 1.3,
    backgroundColor: withAlpha(UI.headerShadow, 0.35),
  },
  cardDefault: {
    ...neuRaisedStyle(NEU_BG, 1.05, RADIUS.xl),
  },
  topRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  label: {
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    lineHeight: 13,
  },
  value: {
    letterSpacing: -0.5,
    lineHeight: 24,
  },
  subtext: {
    letterSpacing: 0.2,
  },
  divider: {
    width: 1,
    height: '60%',
    alignSelf: 'center',
    backgroundColor: withAlpha(UI.onHeader, 0.1),
  },
}));
