import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont, withAlpha } from '../../helpers/theme';
import { spoken, useTranslation } from '../../helpers/i18n';
import { useKeyboardHeight } from '../../helpers/useKeyboard';
import { useHideFloatingBar } from './GlobalProvider';

const CLOSE_MS = 230;

/** A round button for a sheet's header. */
export function SheetAction({ icon: Icon, label, onPress, color = UI.textSub }) {
  return (
    <SoftButton accessibilityLabel={label} hitSlop={4} size='sm' radius={RADIUS.full} onPress={onPress} style={{ width: 40, height: 40 }}>
      <Icon size={17} color={color} strokeWidth={2.4} />
    </SoftButton>
  );
}

/**
 * A sheet from the bottom in the soft style: a grip, an icon with the title and what it is
 * about, round buttons, then the content. Back, a tap outside, the X and pulling the header
 * down all close it.
 *
 *   height    share of the window it may fill (0–1)
 *   actions   extra <SheetAction>s before the X
 *   onDismiss what back, a tap outside and a pull do, when that is not onClose
 */
export default function SoftSheet({ visible, onClose, onDismiss, icon: Icon, title, subtitle, actions, height = 0.75, children }) {
  const { isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height: windowH } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  // Above the keyboard, and shorter when the two do not fit together.
  const sheetH = Math.round(Math.min(windowH * height, windowH - insets.top - 12 - keyboard));
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';

  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  const ty = useSharedValue(sheetH);
  const shade = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      shade.value = withTiming(1, { duration: 240 });
      ty.value = withSpring(0, { damping: 30, stiffness: 280, mass: 0.9 });
      return undefined;
    }
    shade.value = withTiming(0, { duration: CLOSE_MS });
    ty.value = withTiming(sheetH, { duration: CLOSE_MS, easing: Easing.in(Easing.cubic) });
    const timer = setTimeout(() => setMounted(false), CLOSE_MS + 20);
    return () => clearTimeout(timer);
  }, [visible, sheetH, shade, ty]);

  const dismiss = onDismiss || onClose;
  useHideFloatingBar(visible, dismiss);
  const dismissRef = useRef(dismiss);
  useEffect(() => {
    dismissRef.current = dismiss;
  }, [dismiss]);

  const pull = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          ty.value = Math.max(0, g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy > 110 || g.vy > 0.9) dismissRef.current?.();
          else ty.value = withSpring(0, { damping: 30, stiffness: 280 });
        },
        onPanResponderTerminate: () => {
          ty.value = withSpring(0, { damping: 30, stiffness: 280 });
        },
      }),
    [ty],
  );

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const shadeStyle = useAnimatedStyle(() => ({ opacity: shade.value }));

  if (!mounted) return null;

  return (
    // Not a <Modal>: Android paints its own strip behind the system buttons of a modal's window.
    // Screens start below the status bar, so the shade reaches up over it.
    <View style={{ position: 'absolute', top: -insets.top, left: 0, right: 0, bottom: 0, zIndex: 999, justifyContent: 'flex-end', paddingBottom: keyboard }}>
        <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(UI.isDark ? '#000000' : UI.shadowColor, 0.55) }, shadeStyle]}>
          <Pressable accessibilityRole='button' accessibilityLabel={spoken('close', isRTL)} style={{ flex: 1 }} onPress={dismiss} />
        </Reanimated.View>

        <Reanimated.View
          accessibilityViewIsModal
          style={[
            {
              height: sheetH,
              backgroundColor: NEU_PAGE,
              borderTopLeftRadius: RADIUS['2xl'],
              borderTopRightRadius: RADIUS['2xl'],
              overflow: 'hidden',
            },
            sheetStyle,
          ]}>
          <View {...pull.panHandlers} style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
            <Soft up={false} size='sm' radius={RADIUS.full} style={{ width: 48, height: 6, alignSelf: 'center', marginTop: 10, marginBottom: 14 }} />
            <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
              {Icon ? (
                <Soft on='brand' size='sm' radius={RADIUS.lg} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={21} color={UI.onPrimary} strokeWidth={2.2} />
                </Soft>
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text accessibilityRole='header' numberOfLines={1} style={{ fontSize: 17, lineHeight: 27, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>
                  {title}
                </Text>
                {typeof subtitle === 'string' ? (
                  <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>
                    {subtitle}
                  </Text>
                ) : (
                  subtitle
                )}
              </View>
              <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
                {actions}
                <SheetAction icon={X} label={spoken('close', isRTL)} onPress={onClose} />
              </View>
            </View>
          </View>
          <View style={{ flex: 1 }}>{children}</View>
        </Reanimated.View>
    </View>
  );
}
