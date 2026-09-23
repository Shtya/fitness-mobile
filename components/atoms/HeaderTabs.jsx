import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { useBrandScales } from '../../helpers/brandTokens';

/**
 * Unified header tabs — same visual language as Money (Income / Zakat / …).
 *
 * RTL is handled manually (locale `isRTL`, not I18nManager.forceRTL):
 * tab order is reversed so index 0 ("All") sits on the RIGHT without scrolling.
 */
export function HeaderTabs({
  tabs = [],
  active,
  onChange,
  isRTL = false,
  showCount = true,
  contentContainerStyle,
  trailing = null,
  layout = 'scroll',
  compact = false,
}) {
  const { primary } = useBrandScales();
  const scrollRef = useRef(null);
  const [viewportW, setViewportW] = useState(0);
  const fitLayout = layout === 'fit';
  const innerRow = isRTL ? 'row-reverse' : 'row';

  // Logical order: [All, Habit, Task, …]. RTL display: All anchored on the right.
  const visualTabs = isRTL ? [...(tabs || [])].reverse() : tabs || [];

  const scrollToRtlStart = useCallback(
    (contentW = 0) => {
      if (fitLayout || !isRTL || !scrollRef.current) return;
      const maxX = Math.max(0, contentW - viewportW);
      scrollRef.current.scrollTo({ x: maxX, animated: false });
    },
    [fitLayout, isRTL, viewportW],
  );

  useEffect(() => {
    if (fitLayout || !isRTL) return;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd?.({ animated: false });
    });
  }, [visualTabs.length, isRTL, fitLayout, scrollToRtlStart]);

  const containerStyle = [
    {
      gap: compact ? 4 : 6,
      paddingHorizontal: SPACING[4],
      paddingVertical: SPACING[2],
      flexDirection: 'row',
      flexWrap: 'nowrap',
      alignItems: 'center',
      justifyContent: 'flex-start',
      ...(fitLayout ? { width: '100%' } : { flexGrow: 1 }),
    },
    contentContainerStyle,
  ];

  const renderTab = tab => {
    const key = tab.key ?? tab.id;
    const on = active === key;
    const Icon = tab.Icon || tab.I;
    const label = tab.label ?? tab.l;
    const count = tab.count ?? tab.n;
    const hasCount = showCount && count != null;
    const showIcon = !!Icon && !compact;

    return (
      <TouchableOpacity
        key={String(key)}
        onPress={() => {
          Haptics.selectionAsync();
          onChange?.(key);
        }}
        onLongPress={
          tab.onLongPress
            ? () => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                tab.onLongPress(key);
              }
            : undefined
        }
        delayLongPress={380}
        activeOpacity={0.85}
        style={{
          flexDirection: innerRow,
          alignItems: 'center',
          justifyContent: 'center',
          gap: compact ? 3 : 5,
          paddingHorizontal: compact ? 6 : fitLayout ? SPACING[2] : SPACING[3],
          paddingVertical: compact ? 6 : 8,
          borderRadius: RADIUS.lg,
          backgroundColor: on ? '#fff' : 'rgba(255,255,255,0.10)',
          borderWidth: 1.2,
          borderColor: on ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.28)',
          ...(fitLayout ? { flex: 1, minWidth: 0, flexShrink: 1 } : null),
          ...(on
            ? {
                shadowColor: primary[900] || COLORS.primary[900],
                shadowOpacity: 0.4,
                shadowRadius: 7,
                shadowOffset: { width: 2, height: 4 },
                elevation: 7,
              }
            : null),
        }}>
        {showIcon ? (
          <Icon
            size={compact ? 10 : 11}
            color={on ? primary[700] || COLORS.primary[700] : 'rgba(255,255,255,0.65)'}
            strokeWidth={on ? 2.5 : 2}
          />
        ) : null}
        <Text
          numberOfLines={1}
          style={{
            fontSize: compact ? 9 : fitLayout ? 10 : 11,
            fontFamily: getFont(on ? 'bold' : 'semiBold', isRTL),
            color: on ? primary[700] || COLORS.primary[700] : 'rgba(255,255,255,0.65)',
            flexShrink: 1,
            textAlign: 'center',
          }}>
          {label}
        </Text>
        {hasCount ? (
          <View
            style={{
              paddingHorizontal: 5,
              paddingVertical: 2,
              borderRadius: RADIUS.md,
              backgroundColor: on ? primary[100] || COLORS.primary[100] : 'rgba(255,255,255,0.12)',
            }}>
            <Text
              style={{
                fontSize: 9,
                fontFamily: getFont('bold', isRTL),
                color: on ? primary[600] || COLORS.primary[600] : 'rgba(255,255,255,0.55)',
              }}>
              {count}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const tabNodes = visualTabs.map(renderTab);
  const trailingNode = trailing ? <React.Fragment key='header-tabs-trailing'>{trailing}</React.Fragment> : null;

  if (fitLayout) {
    return (
      <View style={containerStyle}>
        {isRTL ? (
          <>
            {trailingNode}
            {tabNodes}
          </>
        ) : (
          <>
            {tabNodes}
            {trailingNode}
          </>
        )}
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate='fast'
      onLayout={e => setViewportW(e.nativeEvent.layout.width)}
      onContentSizeChange={w => scrollToRtlStart(w)}
      contentContainerStyle={containerStyle}>
      {isRTL ? (
        <>
          {trailingNode}
          {tabNodes}
        </>
      ) : (
        <>
          {tabNodes}
          {trailingNode}
        </>
      )}
    </ScrollView>
  );
}

export default memo(HeaderTabs);
