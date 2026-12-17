import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Reanimated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import BrandHeaderSurface from './BrandHeaderSurface';
import { RADIUS, SPACING, UI, getFont, readableOn, themed, withAlpha } from '../../helpers/theme';
import { badgeHost, Soft, SoftButton, softStyle } from '../../helpers/NeuRaised';
import { useTranslation } from '../../helpers/i18n';

const BOX = { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' };

/** The raised box at the start of the header: the screen's icon or the organization's logo. */
export function HeaderBox({ style, children }) {
  return <Soft on='header' radius={RADIUS.lg} style={[BOX, style]}>{children}</Soft>;
}

/** A button in the header. `label` is read by screen readers; `text` also shows next to the icon. */
/** `brief`: the main action without its word, where there is no room for it. */
export function HeaderButton({ icon: Icon, label, text, brief = false, count = 0, onPress, disabled, iconProps }) {
  const { isRTL } = useTranslation();
  const ink = text ? UI.headerColors[0] : UI.onHeader;
  return (
    <SoftButton
      on='header'
      bg={text ? UI.onHeader : undefined}
      onPress={() => {
        Haptics.selectionAsync();
        onPress?.();
      }}
      disabled={disabled}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      accessibilityState={{ disabled: !!disabled }}
      style={[
        BOX,
        text && !brief ? { width: undefined, paddingHorizontal: 14, gap: 6, flexDirection: isRTL ? 'row-reverse' : 'row' } : null,
        count ? badgeHost(RADIUS.lg) : null,
      ]}>
      <Icon size={text && !brief ? 16 : 19} color={ink} strokeWidth={2.1} {...iconProps} />
      {text && !brief ? <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: ink }}>{text}</Text> : null}
      {count ? (
        <View style={{ position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, borderRadius: RADIUS.full, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.danger }}>
          <Text style={{ fontSize: 11, lineHeight: 16, fontFamily: getFont('bold', isRTL), color: readableOn(UI.danger) }}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </SoftButton>
  );
}

/** The lit top edge and shaded bottom edge of the block, over the gradient or banner. */
const RIM = themed(() => ({
  borderRadius: RADIUS['2xl'],
  ...(UI.shadow
    ? { boxShadow: [{ offsetX: 1.5, offsetY: 1.5, blurRadius: 2, color: 'rgba(255,255,255,0.45)', inset: true }, { offsetX: -1.5, offsetY: -1.5, blurRadius: 3, color: withAlpha(UI.headerShadow, 0.45), inset: true }] }
    : { borderWidth: 1, borderColor: withAlpha(UI.onHeader, 0.3) }),
}));

/**
 * The header of every screen: icon, title and actions, and under the line whatever belongs
 * to that screen (days, tabs, numbers). In Arabic the same order starts from the right.
 */
export default function ScreenHeader({ icon: Icon, leading, onBack, title, subtitle, actions, style, children }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';
  return (
    <View
      style={[
        { margin: 6, marginBottom: 10 },
        softStyle(true, { on: 'brand', bg: UI.headerColors[1], size: 'lg', radius: RADIUS['2xl'] }),
        style,
      ]}>
      <BrandHeaderSurface style={{ borderRadius: RADIUS['2xl'], overflow: 'hidden', paddingBottom: children ? SPACING[2] : 0 }}>
        <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: RADIUS.full, top: -40, start: -80, backgroundColor: withAlpha(UI.onHeader, 0.06) }} />
        <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: RADIUS.full, bottom: -40, end: -60, backgroundColor: withAlpha(UI.onHeader, 0.04) }} />

        <View style={{ flexDirection: row, alignItems: 'center', paddingHorizontal: SPACING[4], paddingVertical: SPACING[3], gap: SPACING[3] }}>
          {onBack ? <HeaderButton icon={isRTL ? ChevronRight : ChevronLeft} label={t('common.back')} onPress={onBack} /> : null}
          {leading || (
            <Reanimated.View entering={ZoomIn.delay(40).duration(320)} >
              <HeaderBox>
                <Icon size={20} color={UI.onHeader} strokeWidth={2} />
              </HeaderBox>
            </Reanimated.View>
          )}
          <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1, minWidth: 0 }}>
            <Text
              accessibilityRole='header'
              style={{ fontFamily: getFont('black', isRTL), fontSize: 20, lineHeight: 32, color: UI.onHeader, textAlign: align }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={{ fontFamily: getFont('medium', isRTL), fontSize: 11, lineHeight: 18, color: withAlpha(UI.onHeader, 0.8), textAlign: align }} numberOfLines={2}>
                {subtitle}
              </Text>
            ) : null}
          </Reanimated.View>
          {actions ? <View style={{ flexDirection: row, alignItems: 'center', gap: 8, flexShrink: 0 }}>{actions}</View> : null}
        </View>

        {children ? <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: withAlpha(UI.onHeader, 0.18) }} /> : null}
        {children}
        <View pointerEvents='none' style={[StyleSheet.absoluteFill, RIM]} />
      </BrandHeaderSurface>
    </View>
  );
}
