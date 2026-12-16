import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Reanimated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { BookMarked, BookOpen, CalendarDays, Flame, History, RefreshCw, Salad, Target, Utensils } from 'lucide-react-native';

import { useBarSpace } from '../../helpers/barSpace';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, Soft } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI } from '../../helpers/theme';
import { caloriesOf, dateOfDay, isTaken, list, planDays, suppKey, timelineOf, weekdayOf } from '../../helpers/nutritionData';
import { DayTabs } from '../../components/atoms/DayTabs';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import StatsCard from '../../components/atoms/StatsCard';
import SyncLine from '../../components/atoms/SyncLine';
import { useUser } from '../workouts/useUser';
import { MealCard, SuppCard } from './MealCard';
import { GuideSheet, HistorySheet, NotesSheet, RecipeSheet } from './NutritionSheets';
import { markTaken, refreshNutrition, syncNow, useNutrition, useTicks } from './nutritionStore';

const TAB_COUNT = 5;

// ── Loading ──────────────────────────────────────────────────────────────────
/** The shape of the cards to come. One pulse drives all of it. */
function Skeleton() {
  const { isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const pulse = useSharedValue(0.45);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 800 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const bar = (width, height) => <View style={{ width, height, borderRadius: RADIUS.full, backgroundColor: UI.border }} />;
  const lines = (a, b) => (
    <View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
      {bar(a, 13)}
      {bar(b, 9)}
    </View>
  );
  return (
    <View accessibilityRole='progressbar' style={{ gap: SPACING[4] }}>
      {[0, 1].map(card => (
        <Soft key={card} size='lg' radius={RADIUS['2xl']} style={{ marginHorizontal: SPACING[4], padding: 14 }}>
          <Reanimated.View style={[{ gap: 18 }, style]}>
            <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
              <View style={{ width: 46, height: 46, borderRadius: RADIUS.lg, backgroundColor: UI.border }} />
              {lines('55%', '35%')}
              {bar(92, 40)}
            </View>
            {bar('100%', 10)}
            {[0, 1, 2].map(i => (
              <View key={i} style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
                {bar(32, 32)}
                {lines('60%', '32%')}
              </View>
            ))}
          </Reanimated.View>
        </Soft>
      ))}
    </View>
  );
}

// ── Header ───────────────────────────────────────────────────────────────────
const Header = memo(function Header({ subtitle, target, calories, meals, tabs, active, onDay, hasNotes, onSheet }) {
  const { t, isRTL } = useTranslation();
  const stats = [
    [Target, 'dailyTarget', target || '—'],
    [Flame, 'todayCalories', calories],
    [Utensils, 'mealsToday', meals],
  ];
  return (
    <ScreenHeader
      icon={Salad}
      title={t('MyNutrition.screenTitle')}
      subtitle={subtitle}
      actions={
        <>
          {hasNotes ? <HeaderButton icon={BookOpen} label={t('a11y.planNotes')} onPress={() => onSheet('notes')} /> : null}
          <HeaderButton icon={BookMarked} label={t('MyNutrition.guide.buttonLabel')} onPress={() => onSheet('guide')} />
          <HeaderButton icon={History} label={t('a11y.history')} onPress={() => onSheet('history')} />
        </>
      }>
      {tabs.length ? (
        <>
          <View style={[S.stats, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {stats.map(([icon, key, value]) => (
              <View key={key} style={{ flex: 1 }}>
                <StatsCard icon={icon} label={t(`MyNutrition.${key}`)} value={String(value)} tone='onPrimary' compact />
              </View>
            ))}
          </View>
          <DayTabs tabs={tabs} active={active} onChange={onDay} isRTL={isRTL} variant='dayCards' align='auto' tone='onPrimary' />
        </>
      ) : null}
    </ScreenHeader>
  );
});

// ── Screen ───────────────────────────────────────────────────────────────────
export default function MyNutritionScreen() {
  const barSpace = useBarSpace();
  const { t } = useTranslation();
  const user = useUser();
  const { ready, plan, known, logs, refreshing, failed, online, today, drafts } = useNutrition(user?.id ?? null);

  const [picked, setPicked] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [recipe, setRecipe] = useState(null);
  const [pulling, setPulling] = useState(false);
  const closeSheet = useCallback(() => setSheet(null), []);
  const closeRecipe = useCallback(() => setRecipe(null), []);

  const days = useMemo(() => planDays(plan), [plan]);
  // The day someone picked holds until the date changes; then it is today's turn again.
  const pickedKey = picked?.on === today ? picked.day : null;
  const day = days.find(d => d.key === pickedKey) || days.find(d => d.key === weekdayOf(today)) || days[0] || null;
  const dayName = day?.key;
  const pickDay = useCallback(key => setPicked({ day: key, on: today }), [today]);

  const tabs = useMemo(() => {
    const at = Math.max(0, days.findIndex(d => d.key === dayName));
    const start = Math.max(0, Math.min(at - 2, days.length - TAB_COUNT));
    return days.slice(start, start + TAB_COUNT).map(d => ({ key: d.key, label: t(`MyNutrition.days.${d.key}`), date: Number(dateOfDay(d.key, today).slice(8)) }));
  }, [days, dayName, today, t]);

  const ticks = useTicks(logs, drafts.items, dayName ? dateOfDay(dayName, today) : '');
  const timeline = useMemo(() => timelineOf(day), [day]);

  const totals = useMemo(() => {
    let [all, eaten, done] = [0, 0, 0];
    list(day?.meals).forEach((meal, i) => {
      const items = list(meal?.items);
      const taken = items.filter(it => isTaken(ticks, dayName, i, it));
      all += caloriesOf(items);
      eaten += caloriesOf(taken);
      if (items.length && taken.length === items.length) done += 1;
    });
    return { all: Math.round(all), eaten: Math.round(eaten), done };
  }, [day, dayName, ticks]);

  const onTake = useCallback(
    (meal, changes) => markTaken({ day, meal, changes, titles: { meal: t('MyNutrition.meal'), supplements: t('MyNutrition.supplements') } }),
    [day, t],
  );

  const renderItem = useCallback(
    ({ item }) => {
      if (item.type === 'supp') return <SuppCard dayKey={dayName} supp={item.supp} on={!!ticks[suppKey(dayName, null, item.supp?.name)]} onTake={onTake} />;
      const on = [
        ...list(item.meal?.items).map(i => isTaken(ticks, dayName, item.index, i)),
        ...list(item.meal?.supplements).map(s => !!ticks[suppKey(dayName, item.index, s?.name)]),
      ].map(v => (v ? '1' : '0')).join('');
      return <MealCard dayKey={dayName} index={item.index} meal={item.meal} on={on} onTake={onTake} onRecipe={setRecipe} />;
    },
    [dayName, ticks, onTake],
  );

  const onPull = useCallback(async () => {
    setPulling(true);
    await refreshNutrition({ force: true });
    setPulling(false);
  }, []);

  const refused = drafts.items.filter(x => x.refused).length;
  const loading = !ready || (!known && (refreshing || (online && !failed)));
  let subtitle;
  if (day) {
    subtitle = t('MyNutrition.mealsProgress', { taken: totals.done, total: day.meals.length });
    if (totals.eaten) subtitle = t('MyNutrition.eaten', { eaten: totals.eaten, total: totals.all });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <FlatList
        data={loading ? [] : timeline}
        keyExtractor={item => item.key}
        renderItem={renderItem}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={7}
        showsVerticalScrollIndicator={false}
        decelerationRate='normal'
        contentContainerStyle={{ paddingBottom: barSpace }}
        ItemSeparatorComponent={Gap}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onPull} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} progressBackgroundColor={UI.card} />}
        // Part of the content, so it leaves with the scroll and is back at the top.
        ListHeaderComponent={
          <>
            <Header
              subtitle={subtitle}
              target={Number(user?.caloriesTarget) || 0}
              calories={totals.all}
              meals={day ? day.meals.length : 0}
              tabs={tabs}
              active={dayName}
              onDay={pickDay}
              hasNotes={!!String(plan?.notes || '').trim()}
              onSheet={setSheet}
            />
            {known || drafts.items.length ? (
              <SyncLine ns='MyNutrition.sync' onRetry={syncNow} online={online} syncing={drafts.syncing} waiting={drafts.items.length - refused} refused={refused} refreshing={refreshing} failed={failed} />
            ) : null}
          </>
        }
        ListEmptyComponent={
          loading ? (
            <Skeleton />
          ) : !known ? (
            <LoadErrorView onRetry={onPull} />
          ) : !days.length ? (
            <StateView icon={CalendarDays} title={t('MyNutrition.notFoundTitle')} hint={t('MyNutrition.notFoundDesc')} actionLabel={t('MyNutrition.refresh')} actionIcon={RefreshCw} onAction={onPull} />
          ) : (
            <StateView icon={Utensils} title={t('MyNutrition.noMeals')} hint={t('MyNutrition.pickAnotherDay')} />
          )
        }
      />

      <NotesSheet visible={sheet === 'notes'} notes={plan?.notes} planName={plan?.name} onClose={closeSheet} />
      <GuideSheet visible={sheet === 'guide'} onClose={closeSheet} />
      <HistorySheet visible={sheet === 'history'} logs={logs} waiting={drafts.items} onClose={closeSheet} />
      <RecipeSheet item={recipe} onClose={closeRecipe} />
    </SafeAreaView>
  );
}

const Gap = () => <View style={{ height: SPACING[4] }} />;

const S = StyleSheet.create({
  stats: { gap: 8, paddingHorizontal: SPACING[4], marginBottom: SPACING[3] },
});
