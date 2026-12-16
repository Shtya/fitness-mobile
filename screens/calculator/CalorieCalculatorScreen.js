// screens/calculator/CalorieCalculatorScreen.js
//
// Calorie calculator: body data → daily calories and macros, a meal built from the food list,
// and saved calculations (the website's "Save calculation"). The numbers come from
// helpers/calorieEngine.js, the same steps as the website. The form and the meal are kept on the
// phone; a save waits on the phone until the server has it.
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import Reanimated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import {
  Bookmark, BookmarkCheck, Calculator, ChevronDown, CloudOff, Dumbbell, Flame, History, Info, Minus, Plus, RefreshCw,
  Scale, Search, Target, Trash2, User, UtensilsCrossed, X, Zap,
} from 'lucide-react-native';

import { useTranslation, spoken } from '../../helpers/i18n';
import { useBarSpace } from '../../helpers/barSpace';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { NEU_PAGE, Soft, SoftButton, softStyle } from '../../helpers/NeuRaised';
import { formatDate, parseNumber } from '../../helpers/format';
import UserStorage from '../../helpers/userStorage';
import { DEFAULT_FOODS } from '../../helpers/FoodCalorieDB.js';
import { ACTIVITY_IDS, GOAL_IDS, calculate, foodTotals, mealTotals, profileOfSaved, profileProblems, round, savedCalculationBody, searchFoods } from '../../helpers/calorieEngine';
import { calorieStore, discardSave, isRefusedSave, isWaiting, saveCalculation, useCalculations } from '../../helpers/calcStore';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import { Card, Chips, FieldLabel, SoftAction } from '../../components/atoms/SoftControls';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import StateView from '../../components/atoms/StateView';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import { useChoiceSheet } from '../../components/atoms/ChoiceSheet';
import { Alert } from '../../components/atoms/SoftAlert';
import { useUnits } from '../nutrition/MealCard';
import { useUser } from '../workouts/useUser';

// The same keys as before, so what a client already typed is still there.
const KEYS = { profile: 'dailycal_profile_v4', meal: 'dailycal_meal_v3' };
const EMPTY_PROFILE = { sex: 'male', age: '', height: '', weight: '', bodyFat: '', activity: '', goal: '' };

const ACTIVITY_KEYS = { '1.2': 'sedentary', '1.375': 'light', '1.55': 'moderate', '1.725': 'active', '1.9': 'athlete' };
const GOAL_KEYS = { '-20': 'cut20', '-10': 'cut10', 0: 'keep', '+10': 'bulk10', '+20': 'bulk20' };
const FOOD_BY_ID = new Map(DEFAULT_FOODS.map(f => [f.id, f]));
const findFood = id => FOOD_BY_ID.get(id);

/** Macro colors: categories, the same on every brand. */
const macroColor = () => ({ p: UI.primary, c: UI.warning, f: UI.catPink, kcal: UI.catOrange, fiber: UI.success });

function useLabels() {
  const { t, isRTL } = useTranslation();
  const units = useUnits();
  return useMemo(
    () => ({
      activity: id => (ACTIVITY_KEYS[id] ? t(`Calculator.activities.${ACTIVITY_KEYS[id]}`) : ''),
      goal: id => (GOAL_KEYS[id] ? t(`Calculator.goals.${GOAL_KEYS[id]}`) : ''),
      unit: food => (food?.unit === 'piece' ? units.count : food?.unit === 'ml' ? units.ml : units.g),
      food: food => (isRTL ? food.name || food.name_en : food.name_en || food.name),
    }),
    [t, isRTL, units],
  );
}

// ── Small parts ─────────────────────────────────────────────────────────────

/** A number field pressed into the card, with its unit inside. */
const NumberField = memo(function NumberField({ label, value, onChangeText, unit, error }) {
  const { isRTL } = useTranslation();
  return (
    <SoftInput
      style={{ flex: 1 }}
      label={label}
      value={value}
      onChangeText={onChangeText}
      keyboardType='decimal-pad'
      inputMode='decimal'
      placeholder='—'
      maxLength={6}
      error={error ? ' ' : undefined}
      inputStyle={{ textAlign: 'center', fontFamily: getFont('bold', isRTL), fontSize: 16 }}
      after={unit ? <Text style={{ fontSize: 12, lineHeight: 20, color: UI.textMuted, fontFamily: getFont('medium', isRTL) }}>{unit}</Text> : null}
    />
  );
});

/** A choice that opens a list: pressed into the card like a field. */
function SelectField({ label, icon: Icon, value, placeholder, onPress, error }) {
  const { isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View>
      <Text style={{ fontSize: 12.5, lineHeight: 20, marginBottom: 6, fontFamily: getFont('semiBold', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{label}</Text>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={`${label}: ${value || placeholder}`}
        onPress={() => {
          Haptics.selectionAsync();
          onPress();
        }}
        style={({ pressed }) => [
          softStyle(false, { size: 'sm', radius: RADIUS.field }),
          { flexDirection: row, alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderWidth: 1.5, borderColor: error ? UI.danger : 'transparent', opacity: pressed ? 0.8 : 1 },
        ]}>
        <Icon size={17} color={value ? UI.primaryInk : UI.textMuted} strokeWidth={2.1} />
        <Text numberOfLines={2} style={{ flex: 1, fontSize: 14, lineHeight: 22, fontFamily: getFont(value ? 'semiBold' : 'medium', isRTL), color: value ? UI.text : UI.textMuted, textAlign: isRTL ? 'right' : 'left' }}>
          {value || placeholder}
        </Text>
        <ChevronDown size={17} color={UI.textMuted} strokeWidth={2.1} />
      </Pressable>
    </View>
  );
}

/** A number in a well, with its label under it. */
function Tile({ value, label, color, icon: Icon }) {
  const { isRTL } = useTranslation();
  return (
    <Soft up={false} size='sm' radius={RADIUS.lg} style={{ flex: 1, minWidth: 0, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 3 }}>
      {Icon ? <Icon size={15} color={color} strokeWidth={2.2} /> : <View style={{ width: 18, height: 4, borderRadius: RADIUS.full, backgroundColor: color }} />}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 15, lineHeight: 24, fontFamily: getFont('black', isRTL), color: UI.text }}>
        {value}
      </Text>
      <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 17, fontFamily: getFont('medium', isRTL), color: UI.textSub }}>
        {label}
      </Text>
    </Soft>
  );
}

/** Where the calories come from: protein, carbs and fat side by side. */
function MacroSplit({ p, c, f }) {
  const { isRTL } = useTranslation();
  const kcal = { p: p * 4, c: c * 4, f: f * 9 };
  const total = kcal.p + kcal.c + kcal.f;
  if (!total) return null;
  const colors = macroColor();
  const parts = ['p', 'c', 'f'].map(k => [k, kcal[k] / total]);
  return (
    <View style={[softStyle(false, { size: 'sm', radius: RADIUS.full }), { flexDirection: isRTL ? 'row-reverse' : 'row', height: 12, overflow: 'hidden', padding: 2, gap: 2 }]}>
      {parts.map(([k, share]) => (share > 0 ? <View key={k} style={{ flex: share, borderRadius: RADIUS.full, backgroundColor: colors[k] }} /> : null))}
    </View>
  );
}

function Note({ icon: Icon, color, children }) {
  const { isRTL } = useTranslation();
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, alignItems: 'flex-start' }}>
      <Icon size={14} color={color} strokeWidth={2.2} style={{ marginTop: 3 }} />
      <Text style={{ flex: 1, fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{children}</Text>
    </View>
  );
}

// ── Body data and result ────────────────────────────────────────────────────

function Result({ result, onSave, saved }) {
  const { t, isRTL } = useTranslation();
  const units = useUnits();
  const colors = macroColor();
  const row = isRTL ? 'row-reverse' : 'row';
  const g = units.g;
  const goalLine = result.kgPerMonth ? t('Calculator.perMonth', { kg: round(Math.abs(result.kgPerMonth), 1) }) : t('Calculator.steady');
  return (
    <Reanimated.View entering={FadeInDown.duration(320)} layout={LinearTransition}>
      <Card title={t('Calculator.resultTitle')} hint={t('Calculator.resultHint')}>
        <Soft up={false} size='md' radius={RADIUS.xl} style={{ paddingVertical: 18, paddingHorizontal: 16, flexDirection: row, alignItems: 'center', gap: 14 }}>
          <Soft on='brand' size='sm' radius={RADIUS.lg} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <Flame size={22} color={UI.onPrimary} strokeWidth={2.2} />
          </Soft>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('semiBold', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{t('Calculator.dailyTarget')}</Text>
            <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textMuted, textAlign: isRTL ? 'right' : 'left' }}>{goalLine}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text accessibilityLabel={`${Math.round(result.calories)} ${t('Calculator.kcal')}`} style={{ fontSize: 32, lineHeight: 40, fontFamily: getFont('black', isRTL), color: UI.primaryInk }}>
              {Math.round(result.calories)}
            </Text>
            <Text style={{ fontSize: 11, lineHeight: 16, fontFamily: getFont('semiBold', isRTL), color: UI.textSub }}>
              {t('Calculator.kcal')} / {t('Calculator.day')}
            </Text>
          </View>
        </Soft>

        <View style={{ flexDirection: row, gap: 10, marginTop: 16 }}>
          <Tile value={`${Math.round(result.protein)} ${g}`} label={t('Calculator.protein')} color={colors.p} />
          <Tile value={`${Math.round(result.carbs)} ${g}`} label={t('Calculator.carbs')} color={colors.c} />
          <Tile value={`${Math.round(result.fat)} ${g}`} label={t('Calculator.fat')} color={colors.f} />
          <Tile value={`${Math.round(result.fiber)} ${g}`} label={t('Calculator.fiber')} color={colors.fiber} />
        </View>
        <View style={{ marginTop: 14 }}>
          <MacroSplit p={result.protein} c={result.carbs} f={result.fat} />
        </View>

        <View style={{ flexDirection: row, gap: 10, marginTop: 16 }}>
          <Tile icon={Flame} value={Math.round(result.bmr)} label={t('Calculator.bmr')} color={colors.kcal} />
          <Tile icon={Zap} value={Math.round(result.tdee)} label={t('Calculator.tdee')} color={UI.catPurple} />
          {result.bodyFat > 0 ? <Tile icon={Scale} value={`${round(result.lean, 1)} ${t('common.kg')}`} label={t('Calculator.leanMass')} color={UI.success} /> : null}
        </View>

        <View style={{ gap: 10, marginTop: 16 }}>
          {result.bodyFat > 0 ? null : <Note icon={Info} color={UI.warningInk}>{t('Calculator.tip')}</Note>}
          <Note icon={Info} color={UI.textMuted}>{t('Calculator.disclaimer')}</Note>
        </View>

        <SoftAction
          quiet
          icon={saved ? BookmarkCheck : Bookmark}
          label={saved ? t('Calculator.saved') : t('Calculator.save')}
          disabled={saved}
          onPress={onSave}
          style={{ marginTop: 16 }}
        />
      </Card>
    </Reanimated.View>
  );
}

// ── Meal ────────────────────────────────────────────────────────────────────

const MealRow = memo(function MealRow({ item, food, onQty, onRemove, labels }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const q = parseNumber(item.qty, 0);
  const tot = foodTotals(food, q);
  const step = food.unit === 'piece' ? 1 : food.unit === 'ml' ? 50 : 25;
  const name = labels.food(food);
  return (
    <Reanimated.View entering={FadeIn.duration(220)} layout={LinearTransition} style={{ flexDirection: row, alignItems: 'center', gap: 10, paddingVertical: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('semiBold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{name}</Text>
        <Text numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>
          {Math.round(tot.kcal)} {t('Calculator.kcal')} · {t('Calculator.proteinShort')} {round(tot.p, 1)} · {t('Calculator.carbsShort')} {round(tot.c, 1)} · {t('Calculator.fatShort')} {round(tot.f, 1)}
        </Text>
      </View>
      <View style={{ flexDirection: row, alignItems: 'center', gap: 6 }}>
        <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={spoken('decrease', isRTL)} onPress={() => onQty(item.id, Math.max(0, q - step))} style={{ width: 34, height: 34 }}>
          <Minus size={15} color={UI.textSub} strokeWidth={2.4} />
        </SoftButton>
        <Text style={{ minWidth: 52, textAlign: 'center', fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.text }}>
          {round(q, 1)} {labels.unit(food)}
        </Text>
        <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={spoken('increase', isRTL)} onPress={() => onQty(item.id, q + step)} style={{ width: 34, height: 34 }}>
          <Plus size={15} color={UI.primaryInk} strokeWidth={2.4} />
        </SoftButton>
        <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('Calculator.remove', { name })} onPress={() => onRemove(item.id)} style={{ width: 34, height: 34 }}>
          <Trash2 size={14} color={UI.dangerInk} strokeWidth={2.2} />
        </SoftButton>
      </View>
    </Reanimated.View>
  );
});

function FoodSheet({ visible, onClose, onPick, labels }) {
  const { t, isRTL } = useTranslation();
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchFoods(DEFAULT_FOODS, query), [query]);
  const close = () => {
    setQuery('');
    onClose();
  };
  return (
    <SoftSheet visible={visible} onClose={close} icon={Search} title={t('Calculator.searchTitle')} subtitle={query ? t('Calculator.found', { count: found.length }) : t('Calculator.addFoodSub')} height={0.85}>
      <View style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
        <SoftInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Calculator.foodNamePlaceholder')}
          autoCorrect={false}
          returnKeyType='search'
          before={<Search size={16} color={UI.textMuted} strokeWidth={2.2} />}
          after={
            query ? (
              <Pressable accessibilityRole='button' accessibilityLabel={spoken('clear', isRTL)} hitSlop={10} onPress={() => setQuery('')}>
                <X size={16} color={UI.textMuted} strokeWidth={2.2} />
              </Pressable>
            ) : null
          }
        />
      </View>
      <FlatList
        data={found}
        keyExtractor={f => f.id}
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='on-drag'
        initialNumToRender={14}
        contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[6], gap: 10 }}
        ListEmptyComponent={<StateView icon={Search} title={t('Calculator.noResults')} style={{ paddingVertical: 32 }} />}
        renderItem={({ item: f }) => (
          <SoftButton
            radius={RADIUS.lg}
            accessibilityLabel={labels.food(f)}
            onPress={() => {
              Haptics.selectionAsync();
              setQuery('');
              onPick(f);
            }}
            style={{ alignItems: 'stretch', paddingHorizontal: 14, paddingVertical: 10 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('semiBold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{labels.food(f)}</Text>
            <Text numberOfLines={1} style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>
              {t('Calculator.perServing', { amount: `${f.per} ${labels.unit(f)}` })} · {f.kcal} {t('Calculator.kcal')} · {t('Calculator.proteinShort')} {f.p} · {t('Calculator.carbsShort')} {f.c} · {t('Calculator.fatShort')} {f.f}
            </Text>
          </SoftButton>
        )}
      />
    </SoftSheet>
  );
}

function MealTab({ items, setItems, labels, food, setFood, qty, setQty, onSearch }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const colors = macroColor();
  const quick = foodTotals(food, qty);
  const totals = useMemo(() => mealTotals(items, findFood), [items]);
  const qtyN = parseNumber(qty, 0);

  const add = () => {
    if (!food || !(qtyN > 0)) return;
    setItems(prev => (prev.some(m => m.id === food.id) ? prev.map(m => (m.id === food.id ? { ...m, qty: parseNumber(m.qty, 0) + qtyN } : m)) : [...prev, { id: food.id, qty: qtyN }]));
    setQty('');
    setFood(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };
  const setQtyOf = useCallback((id, q) => setItems(prev => prev.map(m => (m.id === id ? { ...m, qty: Math.min(100000, q) } : m))), [setItems]);
  const remove = useCallback(
    id => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setItems(prev => prev.filter(m => m.id !== id));
    },
    [setItems],
  );
  const clearAll = () =>
    Alert.alert(t('Calculator.clearAll'), t('common.cannotUndo'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => setItems([]) },
    ]);

  return (
    <View style={{ gap: SPACING[5] }}>
      <Card title={t('Calculator.addFood')} hint={t('Calculator.addFoodSub')}>
        <SelectField label={t('Calculator.searchFood')} icon={Search} value={food ? labels.food(food) : ''} placeholder={t('Calculator.searchFoodPlaceholder')} onPress={onSearch} />
        {food ? (
          <Reanimated.View entering={FadeIn.duration(220)} style={{ gap: 14, marginTop: 14 }}>
            <View style={{ flexDirection: row, gap: 8 }}>
              <Tile value={Math.round(quick.kcal)} label={t('Calculator.kcal')} color={colors.kcal} />
              <Tile value={round(quick.p, 1)} label={t('Calculator.proteinShort')} color={colors.p} />
              <Tile value={round(quick.c, 1)} label={t('Calculator.carbsShort')} color={colors.c} />
              <Tile value={round(quick.f, 1)} label={t('Calculator.fatShort')} color={colors.f} />
            </View>
            <View style={{ flexDirection: row, gap: 12, alignItems: 'flex-end' }}>
              <NumberField label={t('Calculator.qty')} value={qty} onChangeText={setQty} unit={labels.unit(food)} />
              <SoftAction icon={Plus} label={t('Calculator.add')} disabled={!(qtyN > 0)} onPress={add} style={{ minWidth: 112 }} />
            </View>
          </Reanimated.View>
        ) : (
          <View style={{ marginTop: 12 }}>
            <Note icon={Info} color={UI.textMuted}>{t('Calculator.searchFoodHint')}</Note>
          </View>
        )}
      </Card>

      <Card>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <FieldLabel style={{ flex: 1, marginBottom: 0 }}>{items.length ? `${t('Calculator.meal')} (${items.length})` : t('Calculator.meal')}</FieldLabel>
          {items.length ? (
            <Pressable accessibilityRole='button' hitSlop={10} onPress={clearAll} style={{ flexDirection: row, alignItems: 'center', gap: 5, minHeight: 36 }}>
              <Trash2 size={14} color={UI.dangerInk} strokeWidth={2.2} />
              <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('bold', isRTL), color: UI.dangerInk }}>{t('Calculator.clearAll')}</Text>
            </Pressable>
          ) : null}
        </View>
        {items.length === 0 ? (
          <StateView icon={UtensilsCrossed} title={t('Calculator.noFoods')} hint={t('Calculator.noFoodsSub')} style={{ paddingVertical: 28 }} />
        ) : (
          <>
            {items.map((item, i) => {
              const f = findFood(item.id);
              return f ? (
                <View key={item.id} style={i ? { borderTopWidth: 1, borderTopColor: UI.divider } : null}>
                  <MealRow item={item} food={f} onQty={setQtyOf} onRemove={remove} labels={labels} />
                </View>
              ) : null;
            })}
            <Soft up={false} size='sm' radius={RADIUS.xl} style={{ padding: 14, marginTop: 10, gap: 12 }}>
              <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{t('Calculator.totals')}</Text>
              <View style={{ flexDirection: row, gap: 8 }}>
                {[
                  [Math.round(totals.kcal), t('Calculator.kcal'), colors.kcal],
                  [round(totals.p, 1), t('Calculator.protein'), colors.p],
                  [round(totals.c, 1), t('Calculator.carbs'), colors.c],
                  [round(totals.f, 1), t('Calculator.fat'), colors.f],
                ].map(([v, l, c]) => (
                  <View key={l} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: 16, lineHeight: 25, fontFamily: getFont('black', isRTL), color: UI.text }}>{v}</Text>
                    <View style={{ width: 18, height: 3, borderRadius: RADIUS.full, backgroundColor: c }} />
                    <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 17, fontFamily: getFont('medium', isRTL), color: UI.textSub }}>{l}</Text>
                  </View>
                ))}
              </View>
              <MacroSplit p={totals.p} c={totals.c} f={totals.f} />
            </Soft>
          </>
        )}
      </Card>

    </View>
  );
}

// ── Saved calculations ──────────────────────────────────────────────────────

function SavedSheet({ visible, onClose, list, onUse, sync, labels }) {
  const { t, isRTL } = useTranslation();
  const units = useUnits();
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={History} title={t('Calculator.savedList')} subtitle={t('Calculator.savedListHint')} height={0.8}>
      <SyncLine quiet {...sync} onRetry={calorieStore.retry} />
      <FlatList
        data={list}
        keyExtractor={x => String(x.id)}
        contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[6], gap: 12 }}
        ListEmptyComponent={<StateView icon={Bookmark} title={t('Calculator.savedEmpty')} hint={t('Calculator.savedEmptyHint')} />}
        renderItem={({ item }) => {
          const tg = item.targets || {};
          const waiting = isWaiting(item);
          return (
            <SoftButton radius={RADIUS.xl} onPress={() => onUse(item)} accessibilityLabel={item.name} style={{ alignItems: 'stretch', padding: 14, gap: 8 }}>
              <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 14.5, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{item.name}</Text>
                {waiting ? <CloudOff size={14} color={UI.warningInk} strokeWidth={2.2} accessibilityLabel={t('Calculator.waiting')} /> : null}
                <Text style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont('medium', isRTL), color: UI.textMuted }}>{item.createdAt ? formatDate(item.createdAt, isRTL) : ''}</Text>
              </View>
              <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>
                {labels.activity(String(item.activity))} · {labels.goal(String(item.goal))}
              </Text>
              <View style={{ flexDirection: row, gap: 8 }}>
                <Tile value={tg.caloriesTarget ?? '—'} label={t('Calculator.kcal')} color={UI.catOrange} />
                <Tile value={`${tg.proteinPerDay ?? '—'} ${units.g}`} label={t('Calculator.proteinShort')} color={UI.primary} />
                <Tile value={`${tg.carbsPerDay ?? '—'} ${units.g}`} label={t('Calculator.carbsShort')} color={UI.warning} />
                <Tile value={`${tg.fatsPerDay ?? '—'} ${units.g}`} label={t('Calculator.fatShort')} color={UI.catPink} />
              </View>
            </SoftButton>
          );
        }}
      />
    </SoftSheet>
  );
}

// ── Screen ──────────────────────────────────────────────────────────────────

export default function CalculatorScreen() {
  const { t, isRTL } = useTranslation();
  const barSpace = useBarSpace();
  const labels = useLabels();
  const me = useUser();
  const calcs = useCalculations(me?.id ?? null);
  const [choices, ask] = useChoiceSheet();

  const [tab, setTab] = useState('profile');
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [items, setItems] = useState([]);
  const [restored, setRestored] = useState(false);
  const [shown, setShown] = useState(false);
  const [problems, setProblems] = useState([]);
  const [savedKey, setSavedKey] = useState(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [notice, setNotice] = useState('');
  // The food being added: here, so its search sheet can sit over the whole screen.
  const [food, setFood] = useState(null);
  const [qty, setQty] = useState('');
  const [searching, setSearching] = useState(false);

  // Kept per account on the phone: read back before anything is written over it.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const p = JSON.parse((await UserStorage.getItem(KEYS.profile)) || 'null');
        const m = JSON.parse((await UserStorage.getItem(KEYS.meal)) || 'null');
        if (!live) return;
        if (p) {
          const next = { ...EMPTY_PROFILE, ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v == null ? '' : String(v)])) };
          setProfile(next);
          if (calculate(next)) setShown(true);
        }
        if (Array.isArray(m)) setItems(m.filter(x => findFood(x?.id)));
      } catch {}
      if (live) setRestored(true);
    })();
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (restored) UserStorage.setItem(KEYS.profile, JSON.stringify(profile)).catch(() => {});
  }, [profile, restored]);
  useEffect(() => {
    if (restored) UserStorage.setItem(KEYS.meal, JSON.stringify(items)).catch(() => {});
  }, [items, restored]);

  // Live while the numbers change, but never for a value out of range (900 kg, a child's age).
  const result = useMemo(() => (shown && !profileProblems(profile).length ? calculate(profile) : null), [shown, profile]);
  const body = useMemo(() => (result ? savedCalculationBody(profile, '') : null), [result, profile]);
  const thisKey = body ? JSON.stringify({ ...body, name: '' }) : null;

  const change = useCallback(patch => {
    setProfile(prev => ({ ...prev, ...patch }));
    setProblems(prev => prev.filter(p => !(p.key in patch)));
  }, []);

  const run = () => {
    const found = profileProblems(profile);
    setProblems(found);
    if (found.length) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShown(true);
  };

  const save = () => {
    if (!body) return;
    saveCalculation(body);
    setSavedKey(thisKey);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setNotice(calcs.online ? t('Calculator.saved') : t('Calculator.savedOffline'));
  };

  const use = item => {
    if (isWaiting(item)) {
      const refused = isRefusedSave(item);
      Alert.alert(item.name, refused ? t('Calculator.refused') : t('Calculator.savedOffline'), [
        { text: t('common.delete'), style: 'destructive', onPress: () => discardSave(item) },
        ...(refused ? [] : [{ text: t('Calculator.useIt'), onPress: () => fill(item) }]),
        { text: t('common.cancel'), style: 'cancel' },
      ]);
      return;
    }
    fill(item);
  };

  const fill = item => {
    const next = profileOfSaved(item);
    setProfile(next);
    setProblems([]);
    setShown(!!calculate(next));
    setSavedKey(JSON.stringify({ ...savedCalculationBody(next, ''), name: '' }));
    setSavedOpen(false);
    setTab('profile');
    setNotice(t('Calculator.savedLoaded', { name: item.name }));
  };

  const reset = () =>
    Alert.alert(t('Calculator.resetTitle'), t('Calculator.resetMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('a11y.reset'),
        style: 'destructive',
        onPress: () => {
          setProfile(EMPTY_PROFILE);
          setItems([]);
          setShown(false);
          setProblems([]);
          setSavedKey(null);
          setNotice('');
        },
      },
    ]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const bad = key => problems.some(p => p.key === key);
  const problemText = problems.length
    ? problems[0].range
      ? t('Calculator.outOfRange', { field: t(`Calculator.${problems[0].key}`), min: problems[0].min, max: problems[0].max })
      : t('Calculator.missing', { fields: problems.map(p => t(`Calculator.${p.key}`)).join(isRTL ? '، ' : ', ') })
    : '';

  const pickActivity = () =>
    ask({
      title: t('Calculator.chooseActivity'),
      options: ACTIVITY_IDS.map(id => ({ label: labels.activity(id), selected: profile.activity === id, onPress: () => change({ activity: id }) })),
    });
  const pickGoal = () => {
    const tdee = calculate({ ...profile, goal: '0', activity: profile.activity || '1.55' })?.tdee || 0;
    ask({
      title: t('Calculator.chooseGoal'),
      options: GOAL_IDS.map(id => {
        const kg = tdee ? round(Math.abs((tdee * (parseFloat(id) / 100) * 30) / 7700), 1) : 0;
        return { label: kg ? `${labels.goal(id)} · ${t('Calculator.perMonth', { kg })}` : labels.goal(id), selected: profile.goal === id, onPress: () => change({ goal: id }) };
      }),
    });
  };

  const row = isRTL ? 'row-reverse' : 'row';
  const sync = syncOf({ online: calcs.online, waiting: calcs.waiting, refreshing: calcs.refreshing, failed: calcs.failed, known: calcs.known });

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps='handled' keyboardDismissMode='on-drag' contentContainerStyle={{ paddingBottom: barSpace }}>
        <ScreenHeader
          icon={Calculator}
          title={t('Calculator.title')}
          subtitle={t('Calculator.subtitle')}
          actions={
            <>
              <HeaderButton icon={History} label={t('Calculator.savedList')} count={calcs.waiting.length} onPress={() => setSavedOpen(true)} />
              <HeaderButton icon={RefreshCw} label={t('a11y.reset')} onPress={reset} />
            </>
          }>
          <HeaderTabs
            isRTL={isRTL}
            layout='fit'
            showCount={false}
            active={tab}
            onChange={key => {
              Haptics.selectionAsync();
              setTab(key);
            }}
            tabs={[
              { key: 'profile', label: t('Calculator.tabProfile'), Icon: Scale },
              { key: 'meal', label: items.length ? `${t('Calculator.tabMeal')} (${items.length})` : t('Calculator.tabMeal'), Icon: UtensilsCrossed },
            ]}
          />
        </ScreenHeader>

        <View style={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[2], gap: SPACING[5] }}>
          {notice ? (
            <Reanimated.View entering={FadeIn.duration(200)}>
              <Soft up={false} size='sm' radius={RADIUS.lg} style={{ flexDirection: row, alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14 }}>
                <BookmarkCheck size={15} color={UI.successInk} strokeWidth={2.3} />
                <Text accessibilityLiveRegion='polite' style={{ flex: 1, fontSize: 12.5, lineHeight: 20, fontFamily: getFont('semiBold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{notice}</Text>
              </Soft>
            </Reanimated.View>
          ) : null}

          {tab === 'profile' ? (
            <>
              <Card title={t('Calculator.bodyData')} hint={t('Calculator.bodyDataSub')}>
                <FieldLabel>{t('Calculator.sex')}</FieldLabel>
                <Chips
                  value={profile.sex}
                  onChange={sex => change({ sex })}
                  options={[
                    { id: 'male', label: t('Calculator.male'), icon: User },
                    { id: 'female', label: t('Calculator.female'), icon: User },
                  ]}
                />
                <View style={{ flexDirection: row, gap: 12, marginTop: 18 }}>
                  <NumberField label={t('Calculator.age')} value={profile.age} onChangeText={age => change({ age })} error={bad('age')} />
                  <NumberField label={t('Calculator.height')} value={profile.height} onChangeText={height => change({ height })} error={bad('height')} />
                </View>
                <View style={{ flexDirection: row, gap: 12, marginTop: 14 }}>
                  <NumberField label={t('Calculator.weight')} value={profile.weight} onChangeText={weight => change({ weight })} error={bad('weight')} />
                  <NumberField label={t('Calculator.bodyFat')} value={profile.bodyFat} onChangeText={bodyFat => change({ bodyFat })} error={bad('bodyFat')} />
                </View>
                <View style={{ gap: 14, marginTop: 14 }}>
                  <SelectField label={t('Calculator.activity')} icon={Dumbbell} value={labels.activity(profile.activity)} placeholder={t('Calculator.select')} onPress={pickActivity} error={bad('activity')} />
                  <SelectField label={t('Calculator.goal')} icon={Target} value={labels.goal(profile.goal)} placeholder={t('Calculator.select')} onPress={pickGoal} error={bad('goal')} />
                </View>
                {problemText ? (
                  <View style={{ marginTop: 14 }}>
                    <Note icon={Info} color={UI.dangerInk}>{problemText}</Note>
                  </View>
                ) : null}
                <SoftAction icon={Calculator} label={t('Calculator.calculate')} onPress={run} style={{ marginTop: 18 }} />
              </Card>

              {result ? <Result result={result} onSave={save} saved={savedKey === thisKey} /> : null}
            </>
          ) : (
            <MealTab items={items} setItems={setItems} labels={labels} food={food} setFood={setFood} qty={qty} setQty={setQty} onSearch={() => setSearching(true)} />
          )}
        </View>
      </ScrollView>

      <FoodSheet
        visible={searching}
        onClose={() => setSearching(false)}
        labels={labels}
        onPick={f => {
          setFood(f);
          setQty(f.unit === 'piece' ? '1' : String(f.per));
          setSearching(false);
        }}
      />
      <SavedSheet visible={savedOpen} onClose={() => setSavedOpen(false)} list={calcs.list} onUse={use} sync={sync} labels={labels} />
      {choices}
    </View>
  );
}

