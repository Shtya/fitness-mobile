import React, { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Reanimated, { ZoomIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Check, ChefHat, ChevronDown, ChevronUp, Clock, Flame, ListChecks, Pill, Utensils } from 'lucide-react-native';
import { Soft, SoftButton, WellShade, softStyle } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont, readableOn, themed, withAlpha } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';
import { formatClock } from '../../helpers/format';
import { alternativesOf, amountOf, caloriesOf, itemKey, list, suppKey } from '../../helpers/nutritionData';

export const useUnits = () => {
  const { t } = useTranslation();
  return { g: t('MyNutrition.units.g'), mg: t('MyNutrition.units.mg'), ml: t('MyNutrition.units.ml'), count: t('MyNutrition.units.count') };
};

/** A groove that fills from the reading side. */
export function Groove({ value, done, height = 10, style }) {
  const { isRTL } = useTranslation();
  const width = useSharedValue(value);
  useEffect(() => {
    width.value = withTiming(value, { duration: 420 });
  }, [value, width]);
  const fill = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));
  return (
    <View style={[softStyle(false, { size: 'sm', radius: RADIUS.full }), { height, overflow: 'hidden', alignItems: isRTL ? 'flex-end' : 'flex-start' }, style]}>
      <Reanimated.View style={[{ height, borderRadius: RADIUS.full, backgroundColor: done ? UI.success : UI.primary }, fill]} />
      <WellShade size='sm' radius={RADIUS.full} />
    </View>
  );
}

/** A disc that stands out, and is pressed in with a check once the thing is taken. */
function CheckDisc({ on, pressed }) {
  // Only a fresh tick pops; the ones that were there when the card opened just are.
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
  }, []);
  return (
    <Soft up={!on && !pressed} on={on ? 'brand' : 'surface'} size='sm' radius={RADIUS.full} style={S.disc}>
      {on ? (
        <Reanimated.View entering={shown.current ? ZoomIn.duration(140) : undefined}>
          <Check size={16} color={UI.onPrimary} strokeWidth={3.4} />
        </Reanimated.View>
      ) : (
        <Check size={14} color={withAlpha(UI.textMuted, 0.45)} strokeWidth={2.8} />
      )}
    </Soft>
  );
}

/** One thing to tick. The whole row is the touch area. */
const CheckRow = memo(function CheckRow({ id, title, detail, icon: Icon, on, onToggle, children }) {
  const { isRTL } = useTranslation();
  const align = isRTL ? 'right' : 'left';
  const from = useRef(null);
  const direction = isRTL ? 'row-reverse' : 'row';
  return (
    <View collapsable={false} style={[S.row, { flexDirection: direction }, on ? S.rowOn : null]}>
      <Pressable
        accessibilityRole='checkbox'
        accessibilityState={{ checked: on }}
        accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
        hitSlop={{ left: 14, right: 14 }}
        onPressIn={e => {
          from.current = e.nativeEvent.pageY;
        }}
        onPress={e => {
          // On a slow frame a scroll can arrive as a press. It must never log food.
          const { pageY } = e.nativeEvent;
          if (from.current != null && pageY != null && Math.abs(pageY - from.current) > 24) return;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onToggle(id, !on);
        }}
        style={[S.rowPress, { flexDirection: direction }]}>
        {({ pressed }) => (
          <>
            <CheckDisc on={on} pressed={pressed} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={2} style={[S.name, { fontFamily: getFont('bold', isRTL), textAlign: align }, on ? S.nameOn : null]}>
                {title}
              </Text>
              {detail ? (
                <View style={[S.detail, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {Icon ? <Icon size={12} color={UI.textSub} strokeWidth={2.2} /> : null}
                  <Text numberOfLines={1} style={[S.detailText, { fontFamily: getFont('medium', isRTL), textAlign: align }]}>{detail}</Text>
                </View>
              ) : null}
            </View>
          </>
        )}
      </Pressable>
      {children}
    </View>
  );
});

/** What the food may be swapped for. */
function Alternatives({ items, units }) {
  const { t, isRTL } = useTranslation();
  const mark = isRTL ? '\u200F' : '\u200E';
  return (
    <View style={[S.alts, isRTL ? { paddingRight: ALT_INSET } : { paddingLeft: ALT_INSET }]}>
      {items.map((a, i) => (
        <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: 7 }}>
          <View style={S.orTag}>
            <Text style={[S.orText, { fontFamily: getFont('bold', isRTL) }]}>{t('MyNutrition.or')}</Text>
          </View>
          <Text style={[S.altText, { fontFamily: getFont('medium', isRTL), textAlign: isRTL ? 'right' : 'left' }]}>
            {/* The line follows the app's direction, whatever language the name is in. */}
            {`${mark}${a.name}${mark}`}
            {a.type === 'recipe' ? ` (${t('MyNutrition.recipe')})` : ''}
            <Text style={{ color: UI.textSub }}>
              {[amountOf(a, units), a.calories != null && a.calories !== '' ? `${Number(a.calories)} ${t('MyNutrition.kcal')}` : ''].filter(Boolean).map(x => `  ·  ${x}`).join('')}
            </Text>
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * One meal: its foods with their other choices, and its supplements.
 * `on` is the ticks of this meal only, as a string of 0 and 1 (foods, then supplements), so a
 * tick in another meal does not draw this one again.
 */
export const MealCard = memo(function MealCard({ dayKey, index, meal, on, onTake, onRecipe }) {
  const { t, isRTL } = useTranslation();
  const { width } = useWindowDimensions();
  const units = useUnits();
  const [open, setOpen] = useState(true);
  const items = list(meal?.items);
  const supps = list(meal?.supplements);
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';

  const taken = items.filter((_, i) => on[i] === '1').length;
  const done = items.length > 0 && taken === items.length;
  const title = meal?.title || `${t('MyNutrition.meal')} ${index + 1}`;

  const toggle = (key, value) => {
    const last = value && key.startsWith('i|') && items.filter(i => itemKey(dayKey, index, i) !== key).every(i => on[items.indexOf(i)] === '1');
    if (last) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onTake(index, { [key]: value });
  };
  // Rows are kept as they are while the function behind them changes with every tick.
  const latest = useRef(toggle);
  useEffect(() => {
    latest.current = toggle;
  });
  const onToggle = useRef((key, value) => latest.current(key, value)).current;

  const takeAll = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onTake(index, Object.fromEntries(items.map(i => [itemKey(dayKey, index, i), !done])));
  };

  return (
    <View style={S.card}>
      <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
        <Soft on='brand' bg={done ? UI.success : undefined} size='sm' radius={RADIUS.lg} style={S.mealIcon}>
          {done ? <Check size={22} color={readableOn(UI.success)} strokeWidth={3} /> : <Utensils size={20} color={UI.onPrimary} strokeWidth={2.2} />}
        </Soft>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole='header' numberOfLines={1} style={[S.title, { fontFamily: getFont('black', isRTL), textAlign: align }]}>{title}</Text>
          <View style={[S.meta, { flexDirection: row }]}>
            {meal?.time ? (
              <View style={{ flexDirection: row, alignItems: 'center', gap: 4 }}>
                <Clock size={12} color={UI.textSub} strokeWidth={2.2} />
                <Text style={[S.metaText, { fontFamily: getFont('medium', isRTL) }]}>{formatClock(meal.time, isRTL)}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: row, alignItems: 'center', gap: 4 }}>
              <Flame size={12} color={UI.primaryFg} strokeWidth={2.4} />
              <Text style={[S.metaText, { fontFamily: getFont('bold', isRTL), color: UI.primaryInk }]}>{caloriesOf(items)} {t('MyNutrition.kcal')}</Text>
            </View>
          </View>
        </View>
        {items.length ? (
          <SoftButton
            accessibilityRole='checkbox'
            accessibilityState={{ checked: done }}
            accessibilityLabel={`${t(done ? 'MyNutrition.clearMeal' : 'MyNutrition.markMeal')}, ${title}`}
            selected={done}
            on={done ? 'surface' : 'brand'}
            size='sm'
            radius={RADIUS.full}
            onPress={takeAll}
            style={[S.allBtn, { flexDirection: row }, width < 380 ? S.allBtnSmall : null]}>
            {done ? <Check size={16} color={UI.successInk} strokeWidth={3} /> : <ListChecks size={16} color={UI.onPrimary} strokeWidth={2.4} />}
            {width < 380 ? null : (
              <Text style={[S.allText, { fontFamily: getFont('bold', isRTL), color: done ? UI.successInk : UI.onPrimary }]}>{t(done ? 'MyNutrition.allMarked' : 'MyNutrition.markAll')}</Text>
            )}
          </SoftButton>
        ) : null}
      </View>

      {items.length ? (
        <View style={{ flexDirection: row, alignItems: 'center', gap: 10, marginTop: SPACING[4], marginBottom: SPACING[2] }}>
          <Groove value={taken / items.length} done={done} style={{ flex: 1 }} />
          <Text style={S.count}>{taken}/{items.length}</Text>
        </View>
      ) : null}

      <View style={{ gap: 4 }}>
        {items.map((it, i) => {
          const alts = alternativesOf(it);
          const key = itemKey(dayKey, index, it);
          return (
            <View key={it?.id || `${i}-${it?.name}`}>
              <CheckRow
                id={key}
                title={it?.name || '—'}
                detail={[amountOf(it, units), it?.calories != null ? `${Number(it.calories) || 0} ${t('MyNutrition.kcal')}` : ''].filter(Boolean).join('  ·  ')}
                on={on[i] === '1'}
                onToggle={onToggle}>
                {it?.recipe ? (
                  <SoftButton accessibilityLabel={`${t('MyNutrition.viewRecipe')}, ${it.name}`} hitSlop={4} size='sm' radius={RADIUS.full} onPress={() => onRecipe(it)} style={S.recipeBtn}>
                    <ChefHat size={18} color={UI.primaryFg} strokeWidth={2.2} />
                  </SoftButton>
                ) : null}
              </CheckRow>
              {alts.length ? <Alternatives items={alts} units={units} /> : null}
            </View>
          );
        })}
      </View>

      {supps.length ? (
        <View style={S.supps}>
          <Pressable accessibilityRole='button' accessibilityState={{ expanded: open }} onPress={() => setOpen(v => !v)} style={[S.suppHead, { flexDirection: row }]}>
            <Pill size={15} color={UI.primaryFg} strokeWidth={2.2} />
            <Text style={[S.suppTitle, { fontFamily: getFont('bold', isRTL), textAlign: align }]}>{t('MyNutrition.supplements')} ({supps.length})</Text>
            {open ? <ChevronUp size={17} color={UI.textSub} strokeWidth={2.2} /> : <ChevronDown size={17} color={UI.textSub} strokeWidth={2.2} />}
          </Pressable>
          {open ? (
            <View style={{ gap: 4 }}>
              {supps.map((s, i) => (
                <SuppRow key={s?.id || `${i}-${s?.name}`} supp={s} id={suppKey(dayKey, index, s?.name)} on={on[items.length + i] === '1'} onToggle={onToggle} />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});

function SuppRow({ supp, ...rest }) {
  const { isRTL } = useTranslation();
  const detail = [supp?.time ? formatClock(supp.time, isRTL) : '', supp?.timing, supp?.bestWith].filter(Boolean).join('  ·  ');
  return <CheckRow title={supp?.name || '—'} detail={detail} icon={supp?.time ? Clock : undefined} {...rest} />;
}

/** A supplement of the whole day, between the meals at its own time. */
export const SuppCard = memo(function SuppCard({ dayKey, supp, on, onTake }) {
  const onToggle = (key, value) => onTake(null, { [key]: value });
  return (
    <View style={[S.card, { paddingVertical: 8 }]}>
      <SuppRow supp={supp} id={suppKey(dayKey, null, supp?.name)} on={on} onToggle={onToggle}>
        <Soft up={false} size='sm' radius={RADIUS.full} style={S.recipeBtn}>
          <Pill size={17} color={UI.primaryFg} strokeWidth={2.2} />
        </Soft>
      </SuppRow>
    </View>
  );
});

const DISC = 32;
const ROW_PAD = 8;
const ALT_INSET = DISC + ROW_PAD + 12;

const S = themed(() => StyleSheet.create({
  card: {
    ...softStyle(true, { size: 'lg', radius: RADIUS['2xl'] }),
    marginHorizontal: SPACING[4],
    padding: 14,
  },
  mealIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, lineHeight: 26, color: UI.text },
  meta: { alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  metaText: { fontSize: 12, lineHeight: 19, color: UI.textSub },
  allBtn: { height: 42, paddingHorizontal: 14, gap: 7, flexShrink: 0 },
  allBtnSmall: { width: 44, height: 44, paddingHorizontal: 0 },
  allText: { fontSize: 12.5, lineHeight: 20 },
  count: { fontSize: 13, lineHeight: 19, fontFamily: getFont('extraBold', false), color: UI.textSub, fontVariant: ['tabular-nums'] },
  /** The clear fill keeps the corners: Android squares them when the first fill comes later. */
  row: { backgroundColor: 'transparent', alignItems: 'center', paddingHorizontal: ROW_PAD, borderRadius: RADIUS.xl },
  rowPress: { flex: 1, alignItems: 'center', gap: 12, minHeight: 50, paddingVertical: 7 },
  /** Taken: a soft band of the brand color behind the row, like a finished set. */
  rowOn: { backgroundColor: withAlpha(UI.primary, UI.isDark ? 0.12 : 0.1) },
  disc: { width: DISC, height: DISC, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, lineHeight: 22, color: UI.text },
  nameOn: { color: UI.textSub, textDecorationLine: 'line-through' },
  detail: { alignItems: 'center', gap: 4 },
  detailText: { flexShrink: 1, fontSize: 12, lineHeight: 19, color: UI.textSub },
  recipeBtn: { width: 38, height: 38, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  alts: { gap: 5, paddingHorizontal: ROW_PAD, paddingTop: 6, paddingBottom: 6 },
  orTag: { borderRadius: RADIUS.full, paddingHorizontal: 8, backgroundColor: UI.warningSoft, borderWidth: 1, borderColor: UI.warningLine },
  orText: { fontSize: 11, lineHeight: 18, color: UI.warningInk },
  altText: { flex: 1, fontSize: 12, lineHeight: 20, color: UI.text },
  supps: { marginTop: SPACING[3], paddingTop: SPACING[1], borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: withAlpha(COLORS.textMuted, 0.22) },
  suppHead: { minHeight: 44, alignItems: 'center', gap: 8, paddingHorizontal: ROW_PAD },
  suppTitle: { flex: 1, fontSize: 13, lineHeight: 21, color: UI.textSub },
}));
