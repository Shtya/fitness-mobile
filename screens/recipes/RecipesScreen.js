// screens/recipes/RecipesScreen.js
//
// The recipe library (the website's my/recipes): numbers at the top, search, filters (meal type,
// satiety, highest calories, order), a featured recipe, the list in pages, and favorites.
// Every page that was opened is kept on the phone, so the library also opens without a connection.
// A favorite shows at once and waits on the phone until the server has it (helpers/recipeData.js).
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Reanimated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Image } from 'expo-image';
import NetInfo from '@react-native-community/netinfo';
import * as Haptics from 'expo-haptics';
import {
  Apple, BookOpen, ChefHat, ChevronLeft, ChevronRight, CloudOff, Coffee, Cookie, Dumbbell, Flame, Heart, Minus, Moon, Plus,
  RotateCcw, Salad, Search, SlidersHorizontal, Soup, Sun, Utensils, X,
} from 'lucide-react-native';

import { useTranslation, spoken } from '../../helpers/i18n';
import { useBarSpace } from '../../helpers/barSpace';
import { RADIUS, SPACING, UI, getFont, readableOn, withAlpha } from '../../helpers/theme';
import { NEU_PAGE, NEU_SOFT, Soft, SoftButton, pressedFill, softStyle } from '../../helpers/NeuRaised';
import { formatDateTime } from '../../helpers/format';
import { PER_PAGE, RecipesAPI, SATIETY, SORTS, favoriteStore, listParams, toggleFavorite, useFavorites } from '../../helpers/recipeData';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import { Chips, FieldLabel, SoftAction } from '../../components/atoms/SoftControls';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import BrandPlaceholder from '../../components/atoms/BrandPlaceholder';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import { RecipeSheet } from '../nutrition/NutritionSheets';
import { useUserId } from '../workouts/useUser';

const SEARCH_MS = 350;
const CAL_STEP = 50;
const CAL_MIN = 100;

const MEAL_ICONS = { savory_breakfast: Utensils, breakfast: Sun, lunch: Sun, dinner: Moon, snack: Apple, sweet: Cookie, salad: Salad, soup: Soup, drink: Coffee, dessert: Cookie };
const mealIcon = type => MEAL_ICONS[type] || Utensils;
const satietyColor = s => ({ LOW: UI.success, MEDIUM: UI.warning, HIGH: UI.danger })[s] || UI.warning;
const macroColors = () => ({ kcal: UI.catOrange, protein: UI.info, carbs: UI.warning, fat: UI.catPink });

function useLabel() {
  const { t } = useTranslation();
  return useCallback((key, fallback) => {
    const text = t(key);
    return text === key ? fallback : text;
  }, [t]);
}

// ── Pieces ──────────────────────────────────────────────────────────────────

// A set-in look without a blurred inner shadow: Android draws those again on every frame of a
// scroll, and a page of cards holds dozens of them. The cards themselves stay raised.
const well = radius => ({ backgroundColor: pressedFill(NEU_SOFT), borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: UI.border });

/** The photo of a recipe, or the organization's placeholder, or the chef's hat. */
const Photo = memo(function Photo({ uri, height, radius, iconSize = 34 }) {
  const [failed, setFailed] = useState(false);
  return (
    <View style={[well(radius), { height, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }]}>
      {uri && !failed ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit='cover' cachePolicy='disk' transition={150} recyclingKey={uri} onError={() => setFailed(true)} />
      ) : (
        <BrandPlaceholder>
          <ChefHat size={iconSize} color={UI.textFaint} strokeWidth={1.6} />
        </BrandPlaceholder>
      )}
    </View>
  );
});

function FavoriteButton({ on, onPress, size = 36 }) {
  const { t } = useTranslation();
  return (
    <SoftButton
      size='sm'
      radius={RADIUS.full}
      hitSlop={6}
      accessibilityRole='button'
      accessibilityState={{ selected: on }}
      accessibilityLabel={t(on ? 'Recipes.unfavorite' : 'Recipes.favorite')}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      style={{ width: size, height: size }}>
      <Heart size={size * 0.45} color={on ? UI.danger : UI.textSub} fill={on ? UI.danger : 'transparent'} strokeWidth={2.2} />
    </SoftButton>
  );
}

/** A small label on the card: the meal type or the satiety. */
function Tag({ icon: Icon, dot, label }) {
  const { isRTL } = useTranslation();
  return (
    <View style={[well(RADIUS.full), { flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, height: 26, maxWidth: '100%' }]}>
      {Icon ? <Icon size={12} color={UI.textSub} strokeWidth={2.2} /> : <View style={{ width: 7, height: 7, borderRadius: RADIUS.full, backgroundColor: dot }} />}
      <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 17, fontFamily: getFont('semiBold', isRTL), color: UI.textSub, flexShrink: 1 }}>{label}</Text>
    </View>
  );
}

/** Calories and the three macros, each with its color. */
function Macros({ recipe, big }) {
  const { t, isRTL } = useTranslation();
  const c = macroColors();
  const items = [
    ['kcal', recipe.calories, t('Recipes.kcal')],
    ['protein', recipe.protein, t('Recipes.protein')],
    ['carbs', recipe.carbs, t('Recipes.carbs')],
    ['fat', recipe.fat, t('Recipes.fat')],
  ];
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 }}>
      {items.map(([k, v, label]) => (
        <View key={k} style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 1 }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: big ? 15 : 13, lineHeight: big ? 23 : 20, fontFamily: getFont('extraBold', false), color: UI.text }}>
            {Math.round(Number(v) || 0)}
            {k === 'kcal' ? '' : ` ${t('MyNutrition.units.g')}`}
          </Text>
          <View style={{ width: 16, height: 3, borderRadius: RADIUS.full, backgroundColor: c[k] }} />
          <Text numberOfLines={1} style={{ fontSize: 10.5, lineHeight: 16, fontFamily: getFont('medium', isRTL), color: UI.textSub }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const RecipeCard = memo(function RecipeCard({ recipe, width, favorite, onOpen, onFavorite }) {
  const { t, isRTL } = useTranslation();
  const label = useLabel();
  const align = isRTL ? 'right' : 'left';
  return (
    <SoftButton
      size='md'
      radius={RADIUS.xl}
      accessibilityRole='button'
      accessibilityLabel={`${recipe.title}, ${recipe.calories} ${t('Recipes.kcal')}`}
      onPress={() => onOpen(recipe)}
      style={{ width, padding: 8, alignItems: 'stretch', justifyContent: 'flex-start', gap: 8 }}>
      <View>
        <Photo uri={recipe.imageUrl} height={112} radius={RADIUS.lg} />
        <View style={{ position: 'absolute', top: 6, [isRTL ? 'left' : 'right']: 6 }}>
          <FavoriteButton on={favorite} size={32} onPress={() => onFavorite(recipe)} />
        </View>
      </View>
      <View style={{ paddingHorizontal: 4, gap: 6 }}>
        <Text numberOfLines={2} style={{ fontSize: 13.5, lineHeight: 21, minHeight: 42, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>{recipe.title}</Text>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 5 }}>
          {recipe.category ? <Tag icon={mealIcon(recipe.category)} label={label(`Recipes.mealType.${recipe.category}`, recipe.category.replace(/_/g, ' '))} /> : null}
          <Tag dot={satietyColor(recipe.satiety)} label={t(`Recipes.satiety.${recipe.satiety.toLowerCase()}`)} />
        </View>
      </View>
      <View style={[well(RADIUS.lg), { paddingVertical: 8, paddingHorizontal: 4 }]}>
        <Macros recipe={recipe} />
      </View>
    </SoftButton>
  );
});

function Featured({ recipe, favorite, onOpen, onFavorite }) {
  const { t, isRTL } = useTranslation();
  const label = useLabel();
  const Next = isRTL ? ChevronLeft : ChevronRight;
  return (
    <Reanimated.View entering={FadeInDown.duration(320)}>
      <Soft radius={RADIUS['2xl']} style={{ padding: 10, gap: 12 }}>
        <View>
          <Photo uri={recipe.imageUrl} height={170} radius={RADIUS.xl} iconSize={46} />
          <View style={{ position: 'absolute', top: 10, [isRTL ? 'right' : 'left']: 10 }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, height: 28, borderRadius: RADIUS.full, backgroundColor: UI.primary }}>
              <Flame size={13} color={readableOn(UI.primary)} strokeWidth={2.4} />
              <Text style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont('bold', isRTL), color: readableOn(UI.primary) }}>{t('Recipes.featured')}</Text>
            </View>
          </View>
          <View style={{ position: 'absolute', top: 8, [isRTL ? 'left' : 'right']: 8 }}>
            <FavoriteButton on={favorite} onPress={() => onFavorite(recipe)} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 6, gap: 8 }}>
          <Text numberOfLines={2} style={{ fontSize: 18, lineHeight: 28, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{recipe.title}</Text>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6 }}>
            {recipe.category ? <Tag icon={mealIcon(recipe.category)} label={label(`Recipes.mealType.${recipe.category}`, recipe.category.replace(/_/g, ' '))} /> : null}
            <Tag dot={satietyColor(recipe.satiety)} label={t(`Recipes.satiety.${recipe.satiety.toLowerCase()}`)} />
          </View>
        </View>
        <Soft up={false} size='sm' radius={RADIUS.lg} style={{ paddingVertical: 10, paddingHorizontal: 6 }}>
          <Macros recipe={recipe} big />
        </Soft>
        <SoftButton on='brand' bg={UI.buttonColors[0]} radius={RADIUS.button} onPress={() => onOpen(recipe)} style={{ minHeight: 50, flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
          <ChefHat size={17} color={UI.onButton} strokeWidth={2.3} />
          <Text style={{ fontSize: 14.5, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: UI.onButton }}>{t('Recipes.viewFull')}</Text>
          <Next size={16} color={UI.onButton} strokeWidth={2.4} />
        </SoftButton>
      </Soft>
    </Reanimated.View>
  );
}

function Stat({ icon: Icon, value, label }) {
  const { isRTL } = useTranslation();
  return (
    <Soft on='header' radius={RADIUS.lg} style={{ flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 10, gap: 2, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
      <Icon size={15} color={withAlpha(UI.onHeader, 0.8)} strokeWidth={2.2} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 19, lineHeight: 28, fontFamily: getFont('extraBold', false), color: UI.onHeader }}>{value}</Text>
      <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 17, fontFamily: getFont('medium', isRTL), color: withAlpha(UI.onHeader, 0.8) }}>{label}</Text>
    </Soft>
  );
}

function Skeleton({ cardW }) {
  return (
    <Pulse style={{ gap: 12 }}>
      <Soft radius={RADIUS['2xl']} style={{ padding: 10, gap: 12 }}>
        <Bone w='100%' h={170} radius={RADIUS.xl} />
        <Bone w='60%' h={16} />
        <Bone w='100%' h={50} radius={RADIUS.lg} />
      </Soft>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {[0, 1, 2, 3].map(i => (
          <Soft key={i} radius={RADIUS.xl} style={{ width: cardW, padding: 8, gap: 8 }}>
            <Bone w='100%' h={112} radius={RADIUS.lg} />
            <Bone w='80%' h={13} />
            <Bone w='100%' h={44} radius={RADIUS.lg} />
          </Soft>
        ))}
      </View>
    </Pulse>
  );
}

function Pager({ page, pages, onPage }) {
  const { t, isRTL } = useTranslation();
  const Prev = isRTL ? ChevronRight : ChevronLeft;
  const Next = isRTL ? ChevronLeft : ChevronRight;
  const button = (Icon, target, label) => (
    <SoftButton size='sm' radius={RADIUS.full} disabled={target < 1 || target > pages} accessibilityLabel={label} onPress={() => onPage(target)} style={{ width: 46, height: 46, opacity: target < 1 || target > pages ? 0.4 : 1 }}>
      <Icon size={19} color={UI.text} strokeWidth={2.3} />
    </SoftButton>
  );
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: 16, paddingTop: SPACING[2] }}>
      {button(Prev, page - 1, spoken('previous', isRTL))}
      <Soft up={false} size='sm' radius={RADIUS.full} style={{ paddingHorizontal: 18, height: 40, justifyContent: 'center' }}>
        <Text style={{ fontSize: 13.5, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.text }}>{t('Recipes.page', { page, pages })}</Text>
      </Soft>
      {button(Next, page + 1, spoken('next', isRTL))}
    </View>
  );
}

// ── Sheets ──────────────────────────────────────────────────────────────────

function FilterSheet({ visible, onClose, filters, onChange, mealTypes, calMax, onReset }) {
  const { t, isRTL } = useTranslation();
  const label = useLabel();
  const limit = filters.maxCalories ?? calMax;
  const setCal = v => onChange({ maxCalories: Math.max(CAL_MIN, Math.min(calMax, v)) >= calMax ? null : Math.max(CAL_MIN, v) });
  const share = Math.max(0, Math.min(1, (limit - CAL_MIN) / Math.max(1, calMax - CAL_MIN)));
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={SlidersHorizontal} title={t('Recipes.filterTitle')} height={0.82}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[6], gap: SPACING[5] }} showsVerticalScrollIndicator={false}>
        <View>
          <FieldLabel>{t('Recipes.filterMealType')}</FieldLabel>
          <Chips
            value={filters.mealType}
            onChange={mealType => onChange({ mealType })}
            options={[{ id: 'all', label: t('Recipes.tabAll') }, ...mealTypes.map(mt => ({ id: mt, icon: mealIcon(mt), label: label(`Recipes.mealType.${mt}`, String(mt).replace(/_/g, ' ')) }))]}
          />
        </View>
        <View>
          <FieldLabel>{t('Recipes.satietyLabel')}</FieldLabel>
          <Chips
            value={filters.satiety || 'any'}
            onChange={v => onChange({ satiety: v === 'any' ? '' : v })}
            options={[{ id: 'any', label: t('Recipes.tabAll') }, ...SATIETY.map(s => ({ id: s, label: t(`Recipes.satiety.${s.toLowerCase()}`) }))]}
          />
        </View>
        {calMax > CAL_MIN ? (
          <View>
            <FieldLabel>{t('Recipes.maxCalories')}</FieldLabel>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
              <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={spoken('decrease', isRTL)} onPress={() => setCal(limit - CAL_STEP)} style={{ width: 44, height: 44 }}>
                <Minus size={17} color={UI.text} strokeWidth={2.4} />
              </SoftButton>
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={{ fontSize: 15, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: UI.primaryInk, textAlign: 'center' }}>
                  {filters.maxCalories ? t('Recipes.upTo', { kcal: limit }) : t('Recipes.anyCalories')}
                </Text>
                <View style={[softStyle(false, { size: 'sm', radius: RADIUS.full }), { height: 10, overflow: 'hidden', flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <View style={{ width: `${Math.round(share * 100)}%`, backgroundColor: UI.primary, borderRadius: RADIUS.full }} />
                </View>
              </View>
              <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={spoken('increase', isRTL)} onPress={() => setCal(limit + CAL_STEP)} style={{ width: 44, height: 44 }}>
                <Plus size={17} color={UI.text} strokeWidth={2.4} />
              </SoftButton>
            </View>
          </View>
        ) : null}
        <View>
          <FieldLabel>{t('Recipes.sortLabel')}</FieldLabel>
          <Chips
            value={filters.sortBy}
            onChange={sortBy => onChange({ sortBy })}
            options={SORTS.map(s => ({ id: s, label: t(`Recipes.${{ created_at: 'sortNewest', calories: 'sortCalories', protein: 'sortProtein', carbs: 'sortCarbs', fat: 'sortFat', title: 'sortTitle' }[s]}`) }))}
          />
        </View>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12 }}>
          <SoftAction quiet icon={RotateCcw} label={t('Recipes.reset')} onPress={onReset} style={{ flex: 1 }} />
          <SoftAction label={t('Recipes.showResults')} onPress={onClose} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    </SoftSheet>
  );
}

function FavoritesSheet({ visible, onClose, favorites, sync, onRetry, onOpen, onFavorite }) {
  const { t, isRTL } = useTranslation();
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={Heart} title={t('Recipes.myFavorites')} subtitle={t('Recipes.favoritesHint')} height={0.85}>
      <SyncLine {...sync} quiet onRetry={onRetry} />
      {favorites.length ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[6], gap: 12 }} showsVerticalScrollIndicator={false}>
          {favorites.map(r => (
            <SoftButton key={r.id} size='md' radius={RADIUS.xl} onPress={() => onOpen(r)} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', padding: 8, gap: 12, justifyContent: 'flex-start' }}>
              <View style={{ width: 84 }}>
                <Photo uri={r.imageUrl} height={84} radius={RADIUS.lg} iconSize={26} />
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 22, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{r.title}</Text>
                <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>
                  {`${r.calories} ${t('Recipes.kcal')} · ${t('Recipes.protein')} ${Math.round(r.protein)} ${t('MyNutrition.units.g')}`}
                </Text>
              </View>
              <FavoriteButton on onPress={() => onFavorite(r)} />
            </SoftButton>
          ))}
        </ScrollView>
      ) : (
        <StateView icon={Heart} title={t('Recipes.noFavorites')} hint={t('Recipes.noFavoritesHint')} />
      )}
    </SoftSheet>
  );
}

// ── Screen ──────────────────────────────────────────────────────────────────

const START = { search: '', mealType: 'all', satiety: '', maxCalories: null, sortBy: 'created_at' };

export default function RecipesScreen() {
  const { t, isRTL } = useTranslation();
  const label = useLabel();
  const barSpace = useBarSpace();
  const userId = useUserId();
  const { width } = useWindowDimensions();
  const cardW = Math.floor((width - SPACING[4] * 2 - 12) / 2);
  const row = isRTL ? 'row-reverse' : 'row';

  const fav = useFavorites(userId);
  const favIds = useMemo(() => new Set(fav.items.map(r => r.id)), [fav.items]);

  const [filters, setFilters] = useState(START);
  const [typed, setTyped] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null); // { items, total, saved, at }
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [stats, setStats] = useState(null);
  const [meta, setMeta] = useState(null);
  const [sheet, setSheet] = useState(null); // 'filters' | 'favorites'
  const [open, setOpen] = useState(null);
  const [online, setOnline] = useState(true);
  const scrollRef = useRef(null);

  useEffect(() => NetInfo.addEventListener(s => setOnline(s.isConnected !== false && s.isInternetReachable !== false)), []);

  // The numbers and the filter choices: from the phone at once, the server when it answers.
  const loadTop = useCallback(force => {
    RecipesAPI.stats({ force }).then(r => setStats(r.data)).catch(() => {});
    RecipesAPI.meta({ force }).then(r => setMeta(r.data)).catch(() => {});
  }, []);
  useEffect(() => loadTop(false), [loadTop]);

  const params = useMemo(() => listParams({ ...filters, page }), [filters, page]);
  const asked = useRef(0);
  const load = useCallback(
    async force => {
      const id = ++asked.current;
      setLoading(true);
      try {
        const res = await RecipesAPI.page(params, { force });
        if (id !== asked.current) return;
        setResult(res);
        setFailed(false);
      } catch {
        // No answer and no copy of this search or page: the old list would answer another question.
        if (id !== asked.current) return;
        setResult(null);
        setFailed(true);
      } finally {
        if (id === asked.current) setLoading(false);
      }
    },
    [params],
  );
  useEffect(() => {
    load(false);
  }, [load]);

  // Back online with an old copy on screen: ask again.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) {
      load(true);
      loadTop(true);
    }
    wasOnline.current = online;
  }, [online, load, loadTop]);

  useEffect(() => {
    const id = setTimeout(() => {
      if (typed !== filters.search) {
        setFilters(f => ({ ...f, search: typed }));
        setPage(1);
      }
    }, SEARCH_MS);
    return () => clearTimeout(id);
  }, [typed, filters.search]);

  const change = useCallback(patch => {
    setFilters(f => ({ ...f, ...patch }));
    setPage(1);
  }, []);
  const reset = useCallback(() => {
    setFilters(START);
    setTyped('');
    setPage(1);
  }, []);
  const goTo = useCallback(p => {
    setPage(p);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  const onFavorite = useCallback(recipe => toggleFavorite(recipe), []);
  const openRecipe = useCallback(recipe => setOpen({ recipe }), []);

  const mealTypes = useMemo(() => (Array.isArray(meta?.filters?.meal_type) ? meta.filters.meal_type.filter(Boolean) : []), [meta]);
  const calMax = Math.round(Number(meta?.filters?.nutrition_ranges?.calories?.max) || 0);
  const activeCount = (filters.mealType !== 'all') + !!filters.satiety + !!filters.maxCalories + (filters.sortBy !== 'created_at');
  const searching = !!filters.search.trim();
  const items = result?.items ?? [];
  const pages = Math.max(1, Math.ceil((result?.total || 0) / PER_PAGE));
  const showFeatured = page === 1 && !searching && !activeCount && items.length > 0;
  const grid = showFeatured ? items.slice(1) : items;
  const sync = syncOf(fav);

  const statTotal = stats?.summary?.total_recipes ?? result?.total ?? 0;
  const statCal = Math.round(stats?.summary?.avg_calories ?? 0);
  const statPro = Math.round(stats?.summary?.avg_protein ?? 0);

  // The chips under the search: what narrows the list now, each one with its own way out.
  const active = [
    filters.mealType !== 'all' && { key: 'mealType', text: label(`Recipes.mealType.${filters.mealType}`, filters.mealType), clear: { mealType: 'all' } },
    filters.satiety && { key: 'satiety', text: t(`Recipes.satiety.${filters.satiety.toLowerCase()}`), clear: { satiety: '' } },
    filters.maxCalories && { key: 'cal', text: t('Recipes.upTo', { kcal: filters.maxCalories }), clear: { maxCalories: null } },
  ].filter(Boolean);

  let body;
  if (!result && loading) body = <Skeleton cardW={cardW} />;
  else if (!result && failed) body = online ? <LoadErrorView onRetry={() => load(true)} /> : <StateView icon={CloudOff} title={t('Recipes.offlineTitle')} hint={t('Recipes.offlineHint')} actionLabel={t('common.retry')} onAction={() => load(true)} />;
  else if (!items.length)
    body = <StateView icon={BookOpen} title={t('Recipes.emptyTitle')} hint={t(searching || activeCount ? 'Recipes.emptySubtitle' : 'Recipes.emptyNone')} actionLabel={searching || activeCount ? t('Recipes.reset') : undefined} onAction={reset} />;
  else
    body = (
      <View style={{ gap: 12, opacity: loading ? 0.6 : 1 }}>
        {showFeatured ? <Featured recipe={items[0]} favorite={favIds.has(items[0].id)} onOpen={openRecipe} onFavorite={onFavorite} /> : null}
        <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 12 }}>
          {grid.map((r, i) => (
            <Reanimated.View key={r.id} entering={FadeIn.delay(Math.min(i, 6) * 40).duration(240)}>
              <RecipeCard recipe={r} width={cardW} favorite={favIds.has(r.id)} onOpen={openRecipe} onFavorite={onFavorite} />
            </Reanimated.View>
          ))}
        </View>
        {pages > 1 ? <Pager page={page} pages={pages} onPage={goTo} /> : null}
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: barSpace }} keyboardShouldPersistTaps='handled' keyboardDismissMode='on-drag' showsVerticalScrollIndicator={false}>
        <ScreenHeader
          icon={BookOpen}
          title={t('Recipes.title')}
          subtitle={t('Recipes.desc')}
          actions={
            <>
              <HeaderButton icon={Heart} label={t('Recipes.myFavorites')} count={fav.items.length} onPress={() => setSheet('favorites')} />
              <HeaderButton icon={SlidersHorizontal} label={t('Recipes.filters')} count={activeCount} onPress={() => setSheet('filters')} />
            </>
          }>
          <View style={{ flexDirection: row, gap: 10, paddingHorizontal: SPACING[4], paddingBottom: SPACING[2] }}>
            <Stat icon={BookOpen} value={statTotal} label={t('Recipes.statTotal')} />
            <Stat icon={Flame} value={statCal} label={t('Recipes.statAvgCal')} />
            <Stat icon={Dumbbell} value={`${statPro} ${t('MyNutrition.units.g')}`} label={t('Recipes.statAvgPro')} />
          </View>
        </ScreenHeader>

        <View style={{ paddingHorizontal: SPACING[4], gap: 12 }}>
          <SoftInput
            value={typed}
            onChangeText={setTyped}
            placeholder={t('Recipes.searchPlaceholder')}
            returnKeyType='search'
            accessibilityLabel={t('Recipes.searchPlaceholder')}
            before={<Search size={17} color={UI.textSub} strokeWidth={2.2} />}
            after={
              typed ? (
                <SoftButton size='sm' radius={RADIUS.full} hitSlop={8} accessibilityLabel={spoken('clear', isRTL)} onPress={() => setTyped('')} style={{ width: 30, height: 30 }}>
                  <X size={14} color={UI.textSub} strokeWidth={2.5} />
                </SoftButton>
              ) : null
            }
          />

          {active.length ? (
            <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 8 }}>
              {active.map(a => (
                <SoftButton key={a.key} selected selectedOn='brand' size='sm' radius={RADIUS.full} accessibilityLabel={`${a.text}, ${spoken('clear', isRTL)}`} onPress={() => change(a.clear)} style={{ flexDirection: row, gap: 6, height: 36, paddingHorizontal: 12 }}>
                  <Text style={{ fontSize: 12.5, lineHeight: 19, fontFamily: getFont('semiBold', isRTL), color: readableOn(UI.primary) }}>{a.text}</Text>
                  <X size={13} color={readableOn(UI.primary)} strokeWidth={2.6} />
                </SoftButton>
              ))}
            </View>
          ) : null}

          {result?.saved ? (
            <View style={{ flexDirection: row, alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
              <CloudOff size={15} color={UI.warningInk} strokeWidth={2.3} />
              <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 20, fontFamily: getFont('semiBold', isRTL), color: UI.warningInk, textAlign: isRTL ? 'right' : 'left' }}>
                {t('Recipes.savedCopy', { date: formatDateTime(result.at, isRTL) })}
              </Text>
            </View>
          ) : null}

          {body}
        </View>
      </ScrollView>

      <FilterSheet visible={sheet === 'filters'} onClose={() => setSheet(null)} filters={filters} onChange={change} mealTypes={mealTypes} calMax={calMax} onReset={reset} />
      <FavoritesSheet visible={sheet === 'favorites'} onClose={() => setSheet(null)} favorites={fav.items} sync={sync} onRetry={() => favoriteStore.retry()} onOpen={openRecipe} onFavorite={onFavorite} />
      <RecipeSheet item={open} onClose={() => setOpen(null)} actions={open ? <FavoriteButton on={favIds.has(open.recipe.id)} size={40} onPress={() => onFavorite(open.recipe)} /> : null} />
    </View>
  );
}

