import React, { memo, useMemo, useRef } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { formatDate } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { Soft, SoftButton } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont, readableOn } from '../../helpers/theme';
import { MONTHS, SHORT_DAYS, monthWeeks, shiftMonth, weekOrder } from './calendarParts';

// ── One day of the month ─────────────────────────────────────────────────────
const Day = memo(function Day({ date, colors, count, today, selected, label, onPick }) {
  const number = Number(date.slice(8));
  const ink = selected ? readableOn(COLORS.primary[500]) : today ? UI.primaryInk : UI.text;
  const face = (
    <>
      <Text allowFontScaling={false} style={{ fontSize: 14.5, lineHeight: 20, fontFamily: getFont(today || selected ? 'bold' : 'semiBold', false), color: ink }}>{number}</Text>
      <View style={{ flexDirection: 'row', gap: 3, height: 5, alignItems: 'center' }}>
        {colors.map((color, i) => (
          <View key={i} style={{ width: 5, height: 5, borderRadius: RADIUS.full, backgroundColor: selected ? ink : color }} />
        ))}
        {count > 3 ? <View style={{ width: 8, height: 2.5, borderRadius: RADIUS.full, backgroundColor: selected ? ink : UI.textMuted }} /> : null}
      </View>
    </>
  );
  const box = { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', gap: 1 };
  return (
    <Pressable accessibilityRole='button' accessibilityState={{ selected }} accessibilityLabel={label} onPress={() => onPick(date)} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
      {selected || today ? (
        <Soft on={selected ? 'brand' : 'surface'} size='sm' radius={RADIUS.full} style={box}>{face}</Soft>
      ) : (
        <View style={box}>{face}</View>
      )}
    </Pressable>
  );
});

/**
 * A month to pick a day from.
 *   colorsOn(day)  a color for each thing on that day: up to three are drawn as dots
 */
export default function CalendarMonth({ month, today, picked, colorsOn, countLabel = true, onPick, onMonth }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const days = useMemo(() => new Map(weeks.flat().filter(Boolean).map(key => [key, colorsOn(key)])), [weeks, colorsOn]);
  const all = [...days.values()];
  const total = all.reduce((sum, list) => sum + list.length, 0);
  const [year, m] = month.split('-').map(Number);
  const Back = isRTL ? ChevronRight : ChevronLeft;
  const Next = isRTL ? ChevronLeft : ChevronRight;

  // A swipe turns the month, the way the page would move.
  const turn = useRef(null);
  turn.current = by => onMonth(shiftMonth(month, by));
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 50) turn.current(g.dx > 0 === isRTL ? 1 : -1);
        },
      }),
    [isRTL],
  );

  const arrow = (Icon, label, by) => (
    <SoftButton size='sm' radius={RADIUS.full} hitSlop={4} accessibilityLabel={label} onPress={() => onMonth(shiftMonth(month, by))} style={{ width: 42, height: 42 }}>
      <Icon size={19} color={UI.primaryInk} strokeWidth={2.4} />
    </SoftButton>
  );
  return (
    <Soft {...swipe.panHandlers} size='lg' radius={RADIUS['2xl']} style={{ marginHorizontal: SPACING[4], paddingHorizontal: 10, paddingTop: 14, paddingBottom: 12 }}>
      <View style={{ flexDirection: row, alignItems: 'center', paddingHorizontal: 4, marginBottom: 10 }}>
        {arrow(Back, t('calendar.previousMonth'), -1)}
        <View accessibilityLiveRegion='polite' style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontSize: 18, lineHeight: 29, fontFamily: getFont('bold', isRTL), color: UI.text }}>{`${t(`calendar.${MONTHS[m - 1]}`)} ${year}`}</Text>
          <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub }}>{`${countLabel ? `${t('calendar.eventCount', { count: total })} · ` : ''}${t('calendar.activeDayCount', { count: all.filter(x => x.length).length })}`}</Text>
        </View>
        {arrow(Next, t('calendar.nextMonth'), 1)}
      </View>
      <Soft up={false} size='sm' radius={RADIUS.full} style={{ flexDirection: row, paddingVertical: 5, marginBottom: 6 }}>
        {weekOrder.map(d => (
          <Text key={d} allowFontScaling={false} style={{ flex: 1, textAlign: 'center', fontSize: 12, lineHeight: 20, fontFamily: getFont('bold', isRTL), color: d === 5 || d === 6 ? UI.primaryInk : UI.textSub }}>{t(`calendar.${SHORT_DAYS[d]}`)}</Text>
        ))}
      </Soft>
      {weeks.map((week, i) => (
        <View key={i} style={{ flexDirection: row }}>
          {week.map((date, n) => {
            if (!date) return <View key={n} style={{ flex: 1 }} />;
            const list = days.get(date);
            return (
              <Day
                key={date}
                date={date}
                colors={list.slice(0, 3)}
                count={list.length}
                today={date === today}
                selected={date === picked}
                label={[formatDate(date, isRTL, { weekday: 'long', day: 'numeric', month: 'long' }), date === today ? t('common.today') : null, countLabel ? t('calendar.eventCount', { count: list.length }) : null].filter(Boolean).join(', ')}
                onPick={onPick}
              />
            );
          })}
        </View>
      ))}
    </Soft>
  );
}
