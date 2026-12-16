import React, { memo, useEffect, useRef } from 'react';
import { View, Text, ScrollView } from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS, RADIUS, SPACING, getFont, UI, withAlpha } from '../../helpers/theme';
import { SoftButton } from '../../helpers/NeuRaised';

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
  const scrollRef = useRef(null);
  // Where everything is: the tabs by key, the window on them, and how far it is scrolled.
  const at = useRef({ boxes: {}, view: 0, content: 0, x: 0, placed: null }).current;
  const fitLayout = layout === 'fit';
  const innerRow = isRTL ? 'row-reverse' : 'row';

  // Logical order: [All, Habit, Task, …]. RTL display: All anchored on the right.
  const visualTabs = isRTL ? [...(tabs || [])].reverse() : tabs || [];

  const scrollTo = (x, animated) => {
    at.x = Math.min(Math.max(0, x), Math.max(0, at.content - at.view));
    scrollRef.current?.scrollTo({ x: at.x, animated });
  };
  /** Arabic starts at the right end; after that the bar only moves to keep the chosen tab in sight. */
  const settle = animated => {
    if (fitLayout || !at.view || !at.content) return;
    const set = `${isRTL}-${visualTabs.length}`;
    const first = at.placed !== set;
    if (first) {
      at.placed = set;
      scrollTo(isRTL ? at.content : 0, false);
    }
    const box = at.boxes[active];
    if (box && (box.x < at.x || box.x + box.width > at.x + at.view)) scrollTo(box.x - (at.view - box.width) / 2, animated && !first);
  };
  useEffect(() => {
    settle(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, isRTL, visualTabs.length]);

  const containerStyle = [
    {
      gap: compact ? 6 : 8,
      paddingHorizontal: SPACING[4],
      paddingVertical: SPACING[2],
      flexDirection: 'row',
      flexWrap: 'nowrap',
      alignItems: 'center',
      justifyContent: isRTL && !fitLayout ? 'flex-end' : 'flex-start',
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
      <SoftButton
        on='header'
        selected={on}
        selectedOn='surface'
        selectedBg={UI.card}
        size='sm'
        key={String(key)}
        onLayout={e => {
          at.boxes[key] = e.nativeEvent.layout;
          if (on) settle(true);
        }}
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
        accessibilityRole='tab'
        accessibilityLabel={hasCount ? `${label}, ${count}` : label}
        accessibilityState={{ selected: on }}
        style={{
          flexDirection: innerRow,
          alignItems: 'center',
          justifyContent: 'center',
          gap: compact ? 3 : 5,
          paddingHorizontal: compact ? 6 : fitLayout ? SPACING[2] : SPACING[3],
          minHeight: 44,
          minWidth: 48,
          ...(fitLayout ? { flex: 1, minWidth: 0, flexShrink: 1 } : null),
        }}>
        {showIcon ? (
          <Icon
            size={compact ? 12 : 14}
            color={on ? COLORS.primary.ink : withAlpha(UI.onHeader, 0.85)}
            strokeWidth={on ? 2.5 : 2}
          />
        ) : null}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit={fitLayout}
          minimumFontScale={0.8}
          style={{
            fontSize: compact ? 11 : 12,
            lineHeight: 19,
            fontFamily: getFont(on ? 'bold' : 'semiBold', isRTL),
            color: on ? COLORS.primary.ink : withAlpha(UI.onHeader, 0.85),
            flexShrink: 1,
            // Android can measure a two-word Arabic label a hair too narrow and drop the second word.
            paddingHorizontal: 2,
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
              backgroundColor: on ? UI.accent : withAlpha(UI.onHeader, 0.12),
            }}>
            <Text
              style={{
                fontSize: 10.5,
                fontFamily: getFont('bold', isRTL),
                color: on ? UI.onAccent : withAlpha(UI.onHeader, 0.85),
              }}>
              {count}
            </Text>
          </View>
        ) : null}
      </SoftButton>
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
      scrollEventThrottle={32}
      onScroll={e => {
        at.x = e.nativeEvent.contentOffset.x;
      }}
      onLayout={e => {
        at.view = e.nativeEvent.layout.width;
        settle(false);
      }}
      onContentSizeChange={w => {
        at.content = w;
        settle(false);
      }}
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
