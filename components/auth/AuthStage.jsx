/**
 * The sign-in look. The brand gradient fills the top of the screen as a hero, with a gym emblem
 * (a weight plate) and a headline; the form sits below on a solid sheet. The same pieces serve the
 * platform blue on the email step and the coach's own colors on the password step:
 *   colors / ink   the hero gradient and the text that reads on it
 *   palette        the sheet (see platformPalette / brandPalette)
 */
import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  View, Text, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, StatusBar, StyleSheet, Linking, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  Easing, FadeIn, FadeInDown, FadeInLeft, FadeInRight, FadeOut, LayoutAnimationConfig, LinearTransition, ZoomIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';
import { AlertCircle, ArrowLeft, ArrowRight } from 'lucide-react-native';
import BrandLogo from '../atoms/BrandLogo';
import { RADIUS, UI, getFontObject, mixHex, withAlpha } from '../../helpers/theme';
import { Soft, SoftButton, softGround, softStyle, WellShade } from '../../helpers/NeuRaised';
import { buildTheme, DEFAULT_BUNDLE } from '../../helpers/brandTheme';
import { privacyPolicyUrl, termsOfServiceUrl } from '../../helpers/legal';
import { useTranslation } from '../../helpers/i18n';
import { useKeyboardOpen } from '../../helpers/useKeyboard';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── Palettes ──────────────────────────────────────────────────────────────────
function paletteFrom(theme, radius, scheme) {
  return {
    scheme,
    sheet: softGround(theme.card, scheme),
    text: theme.text,
    sub: theme.textSub,
    muted: theme.textMuted,
    field: theme.soft,
    border: theme.border,
    focus: theme.primaryFg,
    button: theme.button.colors,
    onButton: theme.button.text,
    buttonEdge: { borderWidth: theme.button.borderWidth, borderColor: theme.button.borderColor },
    glow: theme.button.background,
    danger: theme.danger.ink,
    dangerSoft: theme.danger.soft,
    dangerLine: theme.danger.line,
    radius,
  };
}

/** Same slate as the light theme's shadows; the platform step is always light. */
const LIGHT_SHADOW = '#64748b';

let platform;
/** The email step: always the platform look, whatever brand was used last. */
export function platformPalette() {
  if (!platform) {
    const theme = buildTheme(DEFAULT_BUNDLE.branding, 'light');
    const card = theme.radius.card;
    platform = paletteFrom(theme, { sheet: Math.round(card * 2), field: card, button: card }, {
      isDark: false, shadow: theme.shadow, shadowColor: LIGHT_SHADOW, cardStyle: theme.style.card,
    });
  }
  return platform;
}

/** The password step: the coach's look, as previewed into the live theme. */
export function brandPalette() {
  return paletteFrom(
    {
      card: UI.card, text: UI.text, textSub: UI.textSub, textMuted: UI.textMuted, soft: UI.soft, border: UI.border, primaryFg: UI.primaryFg,
      button: { colors: UI.buttonColors, text: UI.onButton, background: UI.buttonBackground, ...UI.buttonBorder },
      danger: { ink: UI.dangerInk, soft: UI.dangerSoft, line: UI.dangerLine },
    },
    { sheet: RADIUS['3xl'] + 4, field: RADIUS.field, button: RADIUS.button + 4 },
    { isDark: UI.isDark, shadow: UI.shadow, shadowColor: UI.shadowColor, cardStyle: UI.cardStyle },
  );
}

const Stage = createContext({ colors: ['#3b82f6', '#2563eb', '#1d4ed8'], ink: '#ffffff', palette: null });
const useStage = () => useContext(Stage);
/** What soft controls on the hero gradient take their light and shadow from. */
const heroScheme = ({ colors, ink, palette }) => ({ ...(palette || platformPalette()).scheme, onHeader: ink, headerShadow: mixHex(colors[2], '#000000', 0.35) });

// ── Moving between the steps ──────────────────────────────────────────────────
// One stage stays on screen for both steps: the gradient melts into the next one, the sheet
// glides to its new height and only what is written on them changes.
const GLIDE = 460;
/** The sheet turns into its next color instead of switching. */
const tint = { transitionProperty: 'backgroundColor', transitionDuration: GLIDE, transitionTimingFunction: 'ease-out' };
const glide = LinearTransition.duration(GLIDE).easing(Easing.bezier(0.22, 1, 0.36, 1));

/** Replaces its content with a soft crossfade whenever `id` changes; still on first show. */
function Swap({ id, children, style, duration = GLIDE }) {
  return (
    <LayoutAnimationConfig skipEntering>
      <Animated.View key={id} entering={FadeIn.duration(duration)} exiting={FadeOut.duration(duration * 0.6)} style={style}>
        {children}
      </Animated.View>
    </LayoutAnimationConfig>
  );
}

/** What is written on the sheet: the next step comes in from the reading direction, going back from the other side. */
export function SheetStep({ step, back = false, children }) {
  const { isRTL } = useTranslation();
  const From = back === isRTL ? FadeInRight : FadeInLeft;
  return (
    <LayoutAnimationConfig skipEntering>
      <Animated.View key={step} entering={From.delay(110).duration(380).easing(Easing.out(Easing.cubic))} exiting={FadeOut.duration(130)} needsOffscreenAlphaCompositing>
        {children}
      </Animated.View>
    </LayoutAnimationConfig>
  );
}

const gradientLine = { start: { x: 0.1, y: 0 }, end: { x: 0.9, y: 1 } };

/** The hero gradient. New colors fade in over the ones before them, which stay underneath. */
function StageGradient({ colors }) {
  const id = colors.join();
  const [layers, setLayers] = useState({ under: colors, over: colors, id });
  if (layers.id !== id) setLayers({ under: layers.over, over: colors, id });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={layers.under} {...gradientLine} style={StyleSheet.absoluteFill} />
      <LayoutAnimationConfig skipEntering>
        <Animated.View key={layers.id} entering={FadeIn.duration(GLIDE)} style={StyleSheet.absoluteFill}>
          <LinearGradient colors={layers.over} {...gradientLine} style={StyleSheet.absoluteFill} />
        </Animated.View>
      </LayoutAnimationConfig>
    </View>
  );
}

/** The coach's login picture behind the hero, under a wash of their header colors so the text stays readable. */
function StageImage({ uri, colors }) {
  return (
    <Animated.View pointerEvents="none" entering={FadeIn.duration(GLIDE)} style={StyleSheet.absoluteFill}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={0} />
      <LinearGradient colors={[withAlpha(colors[0], 0.55), withAlpha(colors[1], 0.72), withAlpha(colors[2] || colors[1], 0.92)]} {...gradientLine} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

// ── Stage ─────────────────────────────────────────────────────────────────────
/** Hero on the gradient, then the sheet down to the bottom edge; keeps the form above the keyboard. */
export function AuthStage({ colors, ink = '#ffffff', palette, top, hero, image, children }) {
  const insets = useSafeAreaInsets();
  const p = palette || platformPalette();
  const typing = useKeyboardOpen();
  return (
    <Stage.Provider value={{ colors, ink, palette: p }}>
      <View style={{ flex: 1, backgroundColor: colors[1] }}>
        <StatusBar barStyle={ink === '#ffffff' ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
        <StageGradient colors={colors} />
        {image ? <StageImage uri={image} colors={colors} /> : null}
        <HeroArt ink={ink} />
        {/* The sheet's color down to the bottom edge, also while the keyboard opens and closes. */}
        <Animated.View pointerEvents="none" entering={FadeIn.delay(400).duration(200)} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '22%', backgroundColor: p.sheet, ...tint }} />
        {/* Off while the keyboard is closed: on Android it would keep a gap under the form. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" enabled={typing}>
          <ScrollView
            contentContainerStyle={{ flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            bounces={false}>
            <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 22 }}>{top}</View>
            <View style={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingTop: 8, paddingBottom: 30 }}>
              <Animated.View layout={glide}>{hero}</Animated.View>
            </View>
            <Animated.View
              layout={glide}
              entering={FadeInDown.delay(120).duration(480).springify().damping(20)}
              style={{
                backgroundColor: p.sheet,
                ...tint,
                borderTopLeftRadius: p.radius.sheet,
                borderTopRightRadius: p.radius.sheet,
                paddingHorizontal: 24,
                paddingTop: 26,
                paddingBottom: Math.max(insets.bottom, 12) + 14,
                ...sheetShadow,
              }}>
              {children}
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Stage.Provider>
  );
}

const sheetShadow = Platform.select({
  ios: { shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: -8 } },
  default: { elevation: 24, shadowColor: '#000000' },
});

/** A weight plate turning slowly behind the hero, and a soft light from the top. */
function HeroArt({ ink }) {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const spin = useSharedValue(0);
  useEffect(() => {
    if (!reduced) spin.value = withRepeat(withTiming(1, { duration: 90000, easing: Easing.linear }), -1, false);
  }, [reduced, spin]);
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const size = width * 1.15;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={[withAlpha(ink, 0.16), withAlpha(ink, 0)]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 260 }} />
      <Animated.View style={[{ position: 'absolute', width: size, height: size, top: -size * 0.32, end: -size * 0.42 }, turn]}>
        <Swap id={ink} style={StyleSheet.absoluteFill}>
          <Plate size={size} ink={ink} strength={0.07} />
        </Swap>
      </Animated.View>
    </View>
  );
}

/** An olympic plate: rim, raised ring, grip windows and the hub. Lines only, in `ink`. */
function Plate({ size, ink, strength }) {
  const c = 100;
  const windows = [0, 120, 240];
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <G stroke={ink} strokeOpacity={strength * 2.2} fill="none">
        <Circle cx={c} cy={c} r={97} strokeWidth={3} />
        <Circle cx={c} cy={c} r={84} strokeWidth={1.2} />
        <Circle cx={c} cy={c} r={30} strokeWidth={1.2} />
        <Circle cx={c} cy={c} r={13} strokeWidth={3} />
        {windows.map(a => (
          <Rect key={a} x={c - 13} y={c - 70} width={26} height={30} rx={13} strokeWidth={1.4} transform={`rotate(${a} ${c} ${c})`} />
        ))}
      </G>
      <Circle cx={c} cy={c} r={90} fill={ink} fillOpacity={strength * 0.5} />
    </Svg>
  );
}

// ── Hero ──────────────────────────────────────────────────────────────────────
export function StageTopBar() {
  const { isRTL } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', justifyContent: isRTL ? 'flex-start' : 'flex-end' }}>
      <LangToggle />
    </View>
  );
}

/** A groove with one raised key in it: the chosen language. */
function LangToggle() {
  const stage = useStage();
  const { ink, colors } = stage;
  const { locale, setLocale } = useTranslation();
  const scheme = heroScheme(stage);
  return (
    <Soft up={false} on="header" size="sm" radius={RADIUS.full} scheme={scheme} style={{ height: 44, padding: 5, gap: 2, flexDirection: 'row' }}>
      {['en', 'ar'].map(lang => {
        const active = locale === lang;
        return (
          <Pressable
            key={lang}
            onPress={() => setLocale(lang)}
            hitSlop={{ top: 6, bottom: 6 }}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[{ width: 54, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' }, active && softStyle(true, { on: 'header', bg: ink, size: 'sm', radius: RADIUS.full, scheme })]}>
            <Text style={[getFontObject(active ? '700' : '600', lang === 'ar'), { fontSize: 13, color: active ? colors[2] : ink }]}>{lang === 'ar' ? 'عربي' : 'EN'}</Text>
          </Pressable>
        );
      })}
    </Soft>
  );
}

const EMBLEM = 128;
const DISC = 84;

/**
 * The hero's emblem: a knurled plate rim turning slowly around a solid disc. The disc holds a
 * dumbbell on the email step and the coach's logo on the password step.
 */
export function HeroEmblem({ logo = false }) {
  const stage = useStage();
  const { ink, colors } = stage;
  const scheme = heroScheme(stage);
  const reduced = useReducedMotion();
  const spin = useSharedValue(0);
  useEffect(() => {
    if (!reduced) spin.value = withRepeat(withTiming(1, { duration: 24000, easing: Easing.linear }), -1, false);
  }, [reduced, spin]);
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value * 360}deg` }] }));
  const ticks = Array.from({ length: 48 }, (_, i) => i * 7.5);

  return (
    <Animated.View entering={reduced ? undefined : ZoomIn.duration(520).springify().damping(14)} style={{ alignSelf: 'center', width: EMBLEM, height: EMBLEM, alignItems: 'center', justifyContent: 'center', borderRadius: EMBLEM / 2, boxShadow: softStyle(true, { on: 'header', size: 'lg', scheme }).boxShadow }}>
      <Animated.View style={[StyleSheet.absoluteFill, turn]}>
        <Swap id={ink} style={StyleSheet.absoluteFill}>
        <Svg width={EMBLEM} height={EMBLEM} viewBox="0 0 128 128">
          <Defs>
            <SvgGradient id="rim" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={ink} stopOpacity={0.34} />
              <Stop offset="1" stopColor={ink} stopOpacity={0.1} />
            </SvgGradient>
          </Defs>
          <Circle cx={64} cy={64} r={62} fill="url(#rim)" />
          <Circle cx={64} cy={64} r={62} fill="none" stroke={ink} strokeOpacity={0.45} strokeWidth={1.2} />
          {ticks.map(a => (
            <Line key={a} x1={64} y1={7} x2={64} y2={a % 30 === 0 ? 15 : 12} stroke={ink} strokeOpacity={a % 30 === 0 ? 0.9 : 0.5} strokeWidth={a % 30 === 0 ? 2.2 : 1.3} strokeLinecap="round" transform={`rotate(${a} 64 64)`} />
          ))}
          <Circle cx={64} cy={64} r={48} fill="none" stroke={ink} strokeOpacity={0.3} strokeWidth={1} />
        </Svg>
        </Swap>
      </Animated.View>
      <Animated.View
        style={{
          ...tint,
          width: DISC, height: DISC, borderRadius: DISC / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
          backgroundColor: logo ? mixHex(colors[1], '#ffffff', 0.12) : ink,
          boxShadow: softStyle(true, { on: 'header', bg: ink, size: 'md', scheme }).boxShadow,
        }}>
        <Swap id={logo ? 'logo' : 'dumbbell'} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          {logo ? <BrandLogo on={colors[1]} size={DISC} borderRadius={DISC / 2} /> : <Dumbbell color={colors[2]} size={52} />}
        </Swap>
      </Animated.View>
    </Animated.View>
  );
}

/** A solid dumbbell: two plates and a collar each side of the grip. */
function Dumbbell({ color, size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <G fill={color}>
        <Rect x={20} y={29} width={24} height={6} rx={2} />
        <Rect x={12} y={18} width={8} height={28} rx={3} />
        <Rect x={44} y={18} width={8} height={28} rx={3} />
        <Rect x={5} y={23} width={6} height={18} rx={2.5} />
        <Rect x={53} y={23} width={6} height={18} rx={2.5} />
        <Rect x={1} y={29} width={4} height={6} rx={1.5} />
        <Rect x={59} y={29} width={4} height={6} rx={1.5} />
      </G>
    </Svg>
  );
}

/** Big headline and a line under it, on the gradient. */
export function HeroTitle({ title, lead }) {
  const { ink } = useStage();
  const { isRTL } = useTranslation();
  return (
    <Swap id={`${title}|${lead || ''}`} style={{ alignItems: 'center', marginTop: 22 }}>
      <Text style={[getFontObject('800', isRTL), { fontSize: 30, lineHeight: isRTL ? 46 : 38, letterSpacing: isRTL ? 0 : -0.5, color: ink, textAlign: 'center', alignSelf: 'stretch' }]} numberOfLines={2}>
        {title}
      </Text>
      {lead ? (
        <Text style={[getFontObject('500', isRTL), { marginTop: 8, fontSize: 15, lineHeight: 23, color: withAlpha(ink, 0.82), textAlign: 'center', maxWidth: 320 }]} numberOfLines={3}>
          {lead}
        </Text>
      ) : null}
    </Swap>
  );
}

// ── Sheet ─────────────────────────────────────────────────────────────────────
/** "Step 1 of 2" with its bars, the step's title and a line. */
export function SheetHeading({ step, total = 2, title, lead }) {
  const { palette: p } = useStage();
  const { t, isRTL } = useTranslation();
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={{ marginBottom: 20 }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 4 }}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={{ width: i < step ? 22 : 10, height: 5, borderRadius: 3, backgroundColor: i < step ? p.focus : p.border }} />
          ))}
        </View>
        <Text style={[getFontObject('700', isRTL), { fontSize: 12, letterSpacing: isRTL ? 0 : 0.6, color: p.focus, textTransform: 'uppercase' }]}>
          {t('auth.step', { current: step, total })}
        </Text>
      </View>
      <Text style={[getFontObject('800', isRTL), { marginTop: 12, fontSize: 22, lineHeight: isRTL ? 34 : 30, color: p.text, textAlign: align }]}>{title}</Text>
      {lead ? <Text style={[getFontObject('500', isRTL), { marginTop: 4, fontSize: 14, lineHeight: 21, color: p.sub, textAlign: align }]}>{lead}</Text> : null}
    </View>
  );
}

export function Field({ label, Icon, error, rightIcon, first = false, ...input }) {
  const { palette: p } = useStage();
  const { isRTL } = useTranslation();
  const [focused, setFocused] = useState(false);
  const x = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  useEffect(() => {
    if (error) x.value = withSequence(...[10, -10, 6, -4, 0].map(to => withTiming(to, { duration: 48 })));
  }, [error, x]);

  const edge = error ? p.danger : p.focus;
  return (
    <View style={{ marginTop: first ? 0 : 16 }}>
      <Text style={[getFontObject('700', isRTL), { fontSize: 13, color: p.text, marginBottom: 8, textAlign: isRTL ? 'right' : 'left' }]}>{label}</Text>
      <Animated.View style={shakeStyle}>
        {/* A well in the sheet; the ring is drawn over it, so nothing moves on focus. */}
        <Soft up={false} bg={p.sheet} size="sm" radius={p.radius.field} scheme={p.scheme} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', height: 56, paddingHorizontal: 16 }}>
          <Icon size={19} color={error ? p.danger : focused ? p.focus : p.muted} strokeWidth={2} />
          <TextInput
            style={[getFontObject('500', isRTL), { flex: 1, fontSize: 16, color: p.text, paddingVertical: 12, paddingHorizontal: 12, textAlign: isRTL ? 'right' : 'left' }]}
            placeholderTextColor={p.muted}
            selectionColor={p.focus}
            cursorColor={p.focus}
            accessibilityLabel={label}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCapitalize="none"
            autoCorrect={false}
            {...input}
          />
          {rightIcon}
          {focused || error ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: p.radius.field, borderWidth: 1.8, borderColor: edge, boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: 10, spreadDistance: 1, color: withAlpha(edge, 0.28) }] }]} />
          ) : null}
        </Soft>
      </Animated.View>
      {error ? (
        <View accessibilityRole="alert" style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
          <AlertCircle size={14} color={p.danger} strokeWidth={2.4} />
          <Text style={[getFontObject('600', isRTL), { flex: 1, fontSize: 12.5, color: p.danger, textAlign: isRTL ? 'right' : 'left' }]}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The brand's button: its gradient, raised off the sheet, and pressed into it when touched. */
export function PrimaryButton({ label, onPress, loading, disabled }) {
  const { palette: p } = useStage();
  const { isRTL } = useTranslation();
  const Arrow = isRTL ? ArrowLeft : ArrowRight;
  const raised = softStyle(true, { on: 'brand', bg: p.glow, scheme: p.scheme }).boxShadow;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        { marginTop: 22, height: 56, borderRadius: p.radius.button },
        // The outer shadows only: the inner ones are drawn over the gradient below.
        raised && !pressed && !disabled ? { boxShadow: raised.filter(layer => !layer.inset) } : null,
        pressed ? { transform: [{ scale: 0.98 }] } : null,
        disabled && !loading ? { opacity: 0.5 } : null,
      ]}>
      {({ pressed }) => (
        <>
          <LinearGradient
            colors={p.button}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ flex: 1, borderRadius: p.radius.button, ...p.buttonEdge, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {loading ? (
              <ActivityIndicator color={p.onButton} size="small" />
            ) : (
              <>
                <Text style={[getFontObject('800', isRTL), { fontSize: 16, color: p.onButton }]}>{label}</Text>
                <Arrow size={18} color={p.onButton} strokeWidth={2.6} />
              </>
            )}
          </LinearGradient>
          {pressed ? (
            <WellShade on="brand" bg={p.glow} radius={p.radius.button} scheme={p.scheme} />
          ) : raised ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: p.radius.button, boxShadow: raised.filter(layer => layer.inset) }]} />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/** A raised button on the sheet, in the sheet's own color. */
export function SheetButton({ style, radius, ...rest }) {
  const { palette: p } = useStage();
  return <SoftButton bg={p.sheet} size="sm" radius={radius ?? p.radius.field} scheme={p.scheme} style={style} {...rest} />;
}

/** A small well on the sheet, for an icon. */
export function SheetWell({ size, style, children }) {
  const { palette: p } = useStage();
  return (
    <Soft up={false} bg={p.sheet} size="sm" radius={size / 2} scheme={p.scheme} style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      {children}
    </Soft>
  );
}

export function Notice({ icon: Icon = AlertCircle, message }) {
  const { palette: p } = useStage();
  const { isRTL } = useTranslation();
  if (!message) return null;
  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      accessibilityRole="alert"
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: 10, marginBottom: 16, paddingHorizontal: 14, paddingVertical: 12,
        borderRadius: p.radius.field, backgroundColor: p.dangerSoft, borderWidth: 1, borderColor: p.dangerLine,
      }}>
      <Icon size={18} color={p.danger} strokeWidth={2.2} style={{ marginTop: 1 }} />
      <Text style={[getFontObject('600', isRTL), { flex: 1, fontSize: 13.5, color: p.danger, lineHeight: 21, textAlign: isRTL ? 'right' : 'left' }]}>{message}</Text>
    </Animated.View>
  );
}

/** A text button on the sheet; `strong` for the brand color. */
export function SheetLink({ label, onPress, style, strong = false, role = 'button' }) {
  const { palette: p } = useStage();
  const { isRTL } = useTranslation();
  return (
    <Pressable onPress={onPress} accessibilityRole={role} hitSlop={10} style={({ pressed }) => [{ opacity: pressed ? 0.6 : 1, minHeight: 32, justifyContent: 'center' }, style]}>
      <Text style={[getFontObject(strong ? '700' : '600', isRTL), { fontSize: 13, color: strong ? p.focus : p.muted, textAlign: 'center' }]}>{label}</Text>
    </Pressable>
  );
}

export function LegalLinks() {
  const { palette: p } = useStage();
  const { t, isRTL, locale } = useTranslation();
  const open = url => Linking.openURL(url).catch(() => {});
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 18 }}>
      <SheetLink role="link" label={t('legal.privacy')} onPress={() => open(privacyPolicyUrl(locale))} />
      <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: p.border }} />
      <SheetLink role="link" label={t('legal.terms')} onPress={() => open(termsOfServiceUrl(locale))} />
    </View>
  );
}

/** A hairline across the sheet. */
export function SheetDivider() {
  const { palette: p } = useStage();
  return <View style={{ height: 1, backgroundColor: p.border, marginVertical: 20 }} />;
}

export function useSheetPalette() {
  return useStage().palette;
}
