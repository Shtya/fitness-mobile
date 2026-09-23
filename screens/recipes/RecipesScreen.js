/* 

	check on the direction 

	*/

import React, { useState, useRef, useCallback, useEffect, useMemo, memo } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, Image, Platform, Pressable, FlatList, Linking, useWindowDimensions, AppState, Dimensions, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Reanimated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, withRepeat, withSequence, FadeIn, FadeInDown, ZoomIn, useAnimatedScrollHandler } from 'react-native-reanimated';
import { Search, X, SlidersHorizontal, ChevronLeft, ChevronRight, Flame, Dumbbell, Zap, Droplets, BookOpen, Star, Video, RotateCcw, Check, Utensils, Salad, Coffee, Moon, Sun, Cookie, Soup, Apple, ChefHat, Lightbulb, Heart, Plus, Minus } from 'lucide-react-native';

import apiClient from '../../helpers/apiClient';
import Logger from '../../helpers/logger';
import CacheManager from '../../helpers/cacheManager';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import NetInfo from '@react-native-community/netinfo';

const PER_PAGE = 9;
const FAV_CACHE_KEY = 'recipes_favorites_v1';
const SEARCH_DEBOUNCE_MS = 350;
const { height: SH } = Dimensions.get('window');

 

/* ─── Satiety ─── */
const SAT_CONFIG = {
  LOW: { hex: '#10b981', bg: '#ecfdf5', border: '#a7f3d0', text: '#065f46' },
  MEDIUM: { hex: '#f59e0b', bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
  HIGH: { hex: '#f43f5e', bg: '#fff1f2', border: '#fecdd3', text: '#9f1239' },
};
const satCfg = v => SAT_CONFIG[String(v || '').toUpperCase()] ?? SAT_CONFIG.MEDIUM;

/* ─── Meal icons ─── */
const MEAL_ICON_MAP = {
  savory_breakfast: Utensils,
  breakfast: Sun,
  lunch: Sun,
  dinner: Moon,
  snack: Apple,
  sweet: Cookie,
  salad: Salad,
  soup: Soup,
  drink: Coffee,
  dessert: Cookie,
  default: Utensils,
};
const mealIcon = v => MEAL_ICON_MAP[v] ?? MEAL_ICON_MAP.default;

function mealTypeLabel(t, mt) {
  if (!mt) return '';
  const key = `Recipes.mealType.${mt}`;
  const tr = t(key);
  return tr === key ? String(mt).replace(/_/g, ' ') : tr;
}

function normalizeImage(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `https://api.so7bafit.com${url}`;
}

function mapRecipe(item) {
  return {
    id: item.id,
    title: item.title || '',
    satiety: String(item.satiety_index || 'MEDIUM').toUpperCase(),
    category: item.meal_type || '',
    calories: Number(item?.nutrition?.calories ?? 0),
    protein: Number(item?.nutrition?.protein_g ?? 0),
    carbs: Number(item?.nutrition?.carbs_g ?? 0),
    fat: Number(item?.nutrition?.fat_g ?? 0),
    ingredients: item.ingredients || [],
    creamIngredients: item.cream_ingredients || [],
    sauceIngredients: item.sauce_ingredients || [],
    directions: item.directions || [],
    tips: Array.isArray(item.tips) ? item.tips : [],
    videoUrl: item.video_url || '',
    imageUrl: normalizeImage(item.image_url),
    createdAt: item.created_at || '',
  };
}

const CACHE_TTL = 5 * 60 * 1000;

async function withCache(key, fetcher, ttl = CACHE_TTL) {
  const cached = await CacheManager.get(`recipes_${key}`);
  if (cached.data != null && !cached.stale) return cached.data;

  try {
    const fresh = await fetcher();
    await CacheManager.set(`recipes_${key}`, fresh, ttl);
    return fresh;
  } catch (err) {
    if (cached.data != null) return cached.data; // stale-while-error / offline
    throw err;
  }
}

const RecipesAPI = {
  async getStats() {
    return withCache(
      'stats',
      async () => {
        const { data } = await apiClient.get('/recipes/stats');
        return data;
      },
      10 * 60 * 1000,
    );
  },
  async getFilterMeta() {
    return withCache(
      'filter_meta',
      async () => {
        const { data } = await apiClient.get('/recipes/filters/meta');
        return data;
      },
      30 * 60 * 1000,
    );
  },
  async getRecipes(p) {
    // Cap cache key size — only stable filter params
    const cacheKey = `list_${p.page}_${p.limit}_${p.search || ''}_${p.meal_type || ''}_${p.satiety_index || ''}_${p.max_calories || ''}_${p.sort_by || ''}`;
    return withCache(cacheKey, async () => {
      const { data } = await apiClient.get('/recipes', { params: p });
      return data;
    });
  },
  async getFavorites(params = {}) {
    const { data } = await apiClient.get('/recipes/user/favorites', { params });
    return data;
  },
  async addFavorite(id) {
    await apiClient.post(`/recipes/${id}/favorite`);
  },
  async removeFavorite(id) {
    await apiClient.delete(`/recipes/${id}/favorite`);
  },
};

function SkeletonPulse({ width, height, radius = 10, style }) {
  const op = useSharedValue(0.35);
  useEffect(() => {
    op.value = withRepeat(withSequence(withTiming(0.75, { duration: 850 }), withTiming(0.35, { duration: 850 })), -1, false);
  }, []);
  const anim = useAnimatedStyle(() => ({ opacity: op.value }));
  return (
    <Reanimated.View
      style={[
        { borderRadius: radius, backgroundColor: COLORS.primary[200] },
        typeof width === 'number' ? { width, height } : { width: width || '100%', height },
        style,
        anim,
      ]}
    />
  );
}

function SkeletonCard({ cardW, isRTL }) {
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ width: cardW, overflow: 'hidden', ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']) }}>
      <SkeletonPulse height={112} radius={0} />
      <View style={{ padding: SPACING[3], gap: 8 }}>
        <View style={{ flexDirection: row, gap: 6 }}>
          <SkeletonPulse width={52} height={18} radius={RADIUS.full} />
          <SkeletonPulse width={44} height={18} radius={RADIUS.full} />
        </View>
        <SkeletonPulse width="78%" height={12} />
        <SkeletonPulse width="55%" height={10} />
        <SkeletonPulse height={6} radius={3} />
      </View>
    </View>
  );
}

function RecipesSkeleton({ isRTL, cardW }) {
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <View style={{ margin: 5, overflow: 'hidden', ...neuRaisedStyle(COLORS.primary[700], 1.1, RADIUS['2xl']) }}>
        <View style={{ backgroundColor: COLORS.primary[800], padding: SPACING[4] }}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: SPACING[3], marginBottom: SPACING[4] }}>
            <SkeletonPulse width={44} height={44} radius={RADIUS.xl} />
            <View style={{ flex: 1, gap: 8 }}>
              <SkeletonPulse width={140} height={18} radius={6} />
              <SkeletonPulse width={100} height={10} radius={5} />
            </View>
            <SkeletonPulse width={44} height={44} radius={RADIUS.xl} />
          </View>
          <View style={{ flexDirection: row, gap: 6 }}>
            {[0, 1, 2].map(i => (
              <View key={i} style={{ flex: 1, flexDirection: row, alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: RADIUS.xl, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' }}>
                <SkeletonPulse width={28} height={28} radius={RADIUS.lg} />
                <View style={{ flex: 1, gap: 4 }}>
                  <SkeletonPulse width={36} height={12} radius={5} />
                  <SkeletonPulse width={48} height={8} radius={4} />
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: SPACING[3], paddingTop: SPACING[4], gap: 14 }}>
        <View style={{ flexDirection: row, gap: 8 }}>
          <View style={{ flex: 1, ...neuRaisedStyle(NEU_BG, 0.8, RADIUS['2xl']) }}>
            <SkeletonPulse height={44} radius={RADIUS['2xl']} />
          </View>
          <SkeletonPulse width={88} height={44} radius={RADIUS['2xl']} />
        </View>

        <View style={{ ...neuRaisedStyle(NEU_BG, 1, RADIUS['2xl']), overflow: 'hidden' }}>
          <SkeletonPulse height={160} radius={0} />
          <View style={{ padding: SPACING[4], gap: 8 }}>
            <SkeletonPulse width="40%" height={12} />
            <SkeletonPulse width="70%" height={16} />
            <SkeletonPulse width="50%" height={10} />
          </View>
        </View>

        <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 10 }}>
          {[0, 1, 2, 3, 4, 5].map(i => (
            <SkeletonCard key={i} cardW={cardW} isRTL={isRTL} />
          ))}
        </View>
      </View>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MacroBar — per-macro progress with the value sitting above each bar
════════════════════════════════════════════════════════════════════════════ */
function MacroBar({ protein, carbs, fat, calories, fontBold, fontBlack, isRTL, t, showCalories = false, compact = false }) {
  const items = [
    showCalories
      ? {
          key: 'cal',
          value: Number(calories) || 0,
          unit: '',
          label: t ? t('Recipes.kcal') : 'kcal',
          color: '#f97316',
          Icon: Flame,
        }
      : null,
    {
      key: 'p',
      value: Number(protein) || 0,
      unit: 'g',
      label: t ? t('Recipes.protein') : 'P',
      color: '#3b82f6',
      Icon: Dumbbell,
    },
    {
      key: 'c',
      value: Number(carbs) || 0,
      unit: 'g',
      label: t ? t('Recipes.carbs') : 'C',
      color: '#f59e0b',
      Icon: Zap,
    },
    {
      key: 'f',
      value: Number(fat) || 0,
      unit: 'g',
      label: t ? t('Recipes.fat') : 'F',
      color: '#ec4899',
      Icon: Droplets,
    },
  ].filter(Boolean);

  const gramItems = items.filter(i => i.key !== 'cal');
  const gramMax = Math.max(...gramItems.map(i => i.value), 1);
  const calMax = 600;

  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: compact ? 5 : 7 }}>
      {items.map(item => {
        const scaleMax = item.key === 'cal' ? calMax : gramMax;
        const pct = Math.max(6, Math.min(100, Math.round((item.value / scaleMax) * 100)));
        const Icon = item.Icon;
        return (
          <View key={item.key} style={{ flex: 1, minWidth: 0, gap: compact ? 3 : 4 }}>
            <Text
              style={{
                fontFamily: fontBlack,
                fontSize: compact ? 10 : 11,
                color: item.color,
                textAlign: 'center',
                lineHeight: compact ? 12 : 14,
              }}
              numberOfLines={1}>
              {item.value}
              {item.unit}
            </Text>

            <View
              style={{
                height: compact ? 5 : 6,
                borderRadius: RADIUS.full,
                backgroundColor: `${item.color}1A`,
                overflow: 'hidden',
              }}>
              <View
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  borderRadius: RADIUS.full,
                  backgroundColor: item.color,
                }}
              />
            </View>

            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Icon size={compact ? 8 : 9} color={item.color} strokeWidth={2.4} />
              <Text
                style={{
                  fontFamily: fontBold,
                  fontSize: compact ? 7 : 8,
                  color: '#94a3b8',
                  textTransform: 'uppercase',
                  letterSpacing: 0.2,
                }}
                numberOfLines={1}>
                {item.label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   StatCard  — compact header metric (no per-side borders: Android draws a
   smaller inner box when borderTopColor/borderBottomColor differ)
════════════════════════════════════════════════════════════════════════════ */
function StatCard({ label, value, Icon, fontBold, fontBlack, delay = 0, isRTL }) {
  return (
    <Reanimated.View
      entering={FadeInDown.delay(delay).duration(320).springify()}
      style={{
        flex: 1,
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderRadius: RADIUS.xl,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
        shadowColor: COLORS.primary[900],
        shadowOpacity: 0.28,
        shadowRadius: 5,
        shadowOffset: { width: 2, height: 3 },
        elevation: 4,
      }}>
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: RADIUS.lg,
          backgroundColor: 'rgba(255,255,255,0.16)',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.28)',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
        <Icon size={13} color='#fff' strokeWidth={2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fontBlack, fontSize: 15, color: '#fff', lineHeight: 18, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
          {value}
        </Text>
        <Text style={{ fontFamily: fontBold, fontSize: 9, color: 'rgba(255,255,255,0.65)', marginTop: 1, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Reanimated.View>
  );
}

function FavoriteButton({ recipeId, isFavorite, onToggle, style: extraStyle }) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    scale.value = withSequence(withSpring(1.35, { damping: 8, stiffness: 300 }), withSpring(1, { damping: 14, stiffness: 200 }));
    onToggle(recipeId);
  };
  return (
    <Reanimated.View style={[animStyle, extraStyle]}>
      <TouchableOpacity onPress={handlePress} activeOpacity={0.8} style={{ width: 30, height: 30, borderRadius: RADIUS.lg, backgroundColor: isFavorite ? 'rgba(244,63,94,0.15)' : 'rgba(0,0,0,0.38)', borderWidth: 1, borderColor: isFavorite ? 'rgba(244,63,94,0.4)' : 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
        <Heart size={13} color={isFavorite ? '#f43f5e' : '#fff'} fill={isFavorite ? '#f43f5e' : 'transparent'} strokeWidth={isFavorite ? 2.5 : 2} />
      </TouchableOpacity>
    </Reanimated.View>
  );
}
 

function FavoritesModal({ visible, onClose, favorites, favRecipesMap, onOpen, onToggleFav, t, fontMedium, fontBold, fontBlack, isRTL }) {
  const insets = useSafeAreaInsets();
  useHideFloatingBar(visible);
  const favRecipes = useMemo(() => [...favorites].map(id => favRecipesMap.get(id)).filter(Boolean), [favorites, favRecipesMap]);

  return (
    <Modal visible={visible} transparent animationType='slide' onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.78)' }} onPress={onClose} />
        <View
          style={{
            backgroundColor: '#f8fafc',
            borderTopLeftRadius: RADIUS['3xl'],
            borderTopRightRadius: RADIUS['3xl'],
            height: SH * 0.88,
            maxHeight: SH * 0.88,
            borderWidth: 1.5,
            borderTopColor: 'rgba(255,255,255,0.95)',
            borderStartColor: 'rgba(255,255,255,0.88)',
            borderBottomColor: 'rgba(100,116,139,0.22)',
            borderEndColor: 'rgba(100,116,139,0.18)',
            shadowColor: '#64748b',
            shadowOpacity: 0.42,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: -6 },
            elevation: 20,
            overflow: 'hidden',
          }}>
          {/* Drag handle */}
          <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 6 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: '#e2e8f0' }} />
          </View>

          {/* Header */}
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: SPACING[4],
              paddingBottom: SPACING[3],
              borderBottomWidth: 1,
              borderBottomColor: '#f1f5f9',
            }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: RADIUS.lg,
                  backgroundColor: 'rgba(244,63,94,0.10)',
                  borderWidth: 1,
                  borderColor: 'rgba(244,63,94,0.20)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Heart size={16} color='#f43f5e' fill='#f43f5e' strokeWidth={2} />
              </View>
              <View>
                <Text style={{ fontFamily: fontBlack, fontSize: 16, color: '#1e293b' }}>{t('Recipes.myFavorites')}</Text>
                <Text style={{ fontFamily: fontMedium, fontSize: 11, color: '#94a3b8', marginTop: 1 }}>
                  {favRecipes.length} {t('Recipes.recipes') || 'وصفة'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{
                width: 32,
                height: 32,
                borderRadius: RADIUS.md,
                backgroundColor: '#f1f5f9',
                borderWidth: 1,
                borderColor: '#e2e8f0',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <X size={14} color='#64748b' strokeWidth={2.5} />
            </TouchableOpacity>
          </View>

          {/* Empty state */}
          {favRecipes.length === 0 ? (
            <View style={{ alignItems: 'center', paddingVertical: 60, gap: 16 }}>
              <View
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: 'rgba(244,63,94,0.06)',
                  borderWidth: 1,
                  borderColor: 'rgba(244,63,94,0.12)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Heart size={30} color='#fca5a5' strokeWidth={1.3} />
              </View>
              <Text style={{ fontFamily: fontBold, fontSize: 14, color: '#94a3b8' }}>{t('Recipes.noFavorites')}</Text>
            </View>
          ) : (
            <FlatList
              style={{ flex: 1 }}
              data={favRecipes}
              keyExtractor={item => item.id}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
              contentContainerStyle={{
                padding: SPACING[3],
                gap: 10,
                paddingBottom: Math.max(insets.bottom + 16, 32),
              }}
              renderItem={({ item: recipe }) => {
                const sat = satCfg(recipe.satiety);
                const isFav = favorites.has(recipe.id);
                return (
                  <TouchableOpacity
                    onPress={() => {
                      Haptics.selectionAsync();
                      onClose();
                      setTimeout(() => onOpen(recipe), 180);
                    }}
                    activeOpacity={0.88}
                    style={{
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                      overflow: 'hidden',
                      ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']),
                    }}>
                    {/* صورة */}
                    <View style={{ width: 90, height: 90, backgroundColor: '#f1f5f9', position: 'relative', flexShrink: 0 }}>
                      {recipe.imageUrl ? (
                        <Image source={{ uri: recipe.imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode='cover' />
                      ) : (
                        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                          <BookOpen size={24} color='#cbd5e1' strokeWidth={1.2} />
                        </View>
                      )}
                      <View
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          left: 0,
                          right: 0,
                          backgroundColor: 'rgba(0,0,0,0.22)',
                        }}
                      />
                      {/* satiety dot */}
                      <View
                        style={{
                          position: 'absolute',
                          bottom: 6,
                          start: 6,
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: sat.hex,
                          borderWidth: 1.5,
                          borderColor: '#fff',
                        }}
                      />
                    </View>

                    {/* محتوى */}
                    <View style={{ flex: 1, padding: SPACING[3], gap: 6 }}>
                      <View
                        style={{
                          flexDirection: isRTL ? 'row-reverse' : 'row',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}>
                        <Text
                          style={{
                            fontFamily: fontBlack,
                            fontSize: 13,
                            color: '#1e293b',
                            lineHeight: 17,
                            flex: 1,
                            textAlign: isRTL ? 'right' : 'left',
                          }}
                          numberOfLines={2}>
                          {recipe.title}
                        </Text>
                        <FavoriteButton recipeId={recipe.id} isFavorite={isFav} onToggle={onToggleFav} />
                      </View>

                      <MacroBar
                        protein={recipe.protein}
                        carbs={recipe.carbs}
                        fat={recipe.fat}
                        calories={recipe.calories}
                        showCalories
                        compact
                        fontBold={fontBold}
                        fontBlack={fontBlack}
                        isRTL={isRTL}
                        t={t}
                      />
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   RecipeCard
════════════════════════════════════════════════════════════════════════════ */
const RecipeCard = memo(function RecipeCard({ recipe, onOpen, onToggleFav, favorites, t, fontMedium, fontBold, fontBlack, isRTL, index }) {
  const sat = satCfg(recipe.satiety);
  const MealIcon = mealIcon(recipe.category);
  const isFav = favorites.has(recipe.id);
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Reanimated.View
      entering={FadeInDown.delay(index * 42)
        .duration(260)
        .springify()}
      style={[animStyle, { flex: 1 }]}>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync();
          onOpen(recipe);
        }}
        onPressIn={() => {
          scale.value = withSpring(0.965, { damping: 22 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 22 });
        }}
        style={{ flex: 1, overflow: 'hidden', ...neuRaisedStyle(NEU_BG, 0.95, RADIUS['2xl']) }}>
        <View style={{ height: 3 }}>
          <LinearGradient colors={[COLORS.gradient.from, '#8b5cf6', COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </View>
        <View style={{ height: 112, backgroundColor: '#e2e8f0', overflow: 'hidden', position: 'relative' }}>
          {recipe.imageUrl ? (
            <Image source={{ uri: recipe.imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode='cover' />
          ) : (
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
              <BookOpen size={32} color='#cbd5e1' strokeWidth={1.2} />
            </View>
          )}
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.34)' }} />
          <View style={{ position: 'absolute', bottom: 8, start: 8, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <MealIcon size={9} color='#fff' strokeWidth={2} />
            <Text style={{ fontFamily: fontBold, fontSize: 8, color: '#fff' }} numberOfLines={1}>
              {mealTypeLabel(t, recipe.category)}
            </Text>
          </View>
          <View style={{ position: 'absolute', top: 8, end: 8, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: sat.bg, borderWidth: 1, borderColor: sat.border }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: sat.hex }} />
            <Text style={{ fontFamily: fontBold, fontSize: 7, color: sat.text }}>{t(`Recipes.satiety.${recipe.satiety.toLowerCase()}`)}</Text>
          </View>
          <View style={{ position: 'absolute', top: 8, start: 8 }}>
            <FavoriteButton recipeId={recipe.id} isFavorite={isFav} onToggle={onToggleFav} />
          </View>
        </View>
        <View style={{ flex: 1, padding: SPACING[3], gap: 8 }}>
          <Text style={{ fontFamily: fontBlack, fontSize: 11, color: '#1e293b', lineHeight: 15, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={2}>
            {recipe.title}
          </Text>
          <View style={{ borderRadius: RADIUS.xl, padding: SPACING[2], ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.xl) }}>
            <MacroBar
              protein={recipe.protein}
              carbs={recipe.carbs}
              fat={recipe.fat}
              calories={recipe.calories}
              showCalories
              compact
              fontBold={fontBold}
              fontBlack={fontBlack}
              isRTL={isRTL}
              t={t}
            />
          </View>
        </View>
      </Pressable>
    </Reanimated.View>
  );
});

/* ════════════════════════════════════════════════════════════════════════════
   FeaturedBanner
════════════════════════════════════════════════════════════════════════════ */
const FeaturedBanner = memo(function FeaturedBanner({ recipe, onOpen, onToggleFav, favorites, t, fontMedium, fontBold, fontBlack, isRTL }) {
  const sat = satCfg(recipe.satiety);
  const isFav = favorites.has(recipe.id);
  return (
    <Reanimated.View entering={FadeInDown.duration(360).springify()} style={{ marginBottom: SPACING[4] }}>
      <TouchableOpacity
        onPress={() => {
          Haptics.selectionAsync();
          onOpen(recipe);
        }}
        activeOpacity={0.92}
        style={{ overflow: 'hidden', ...neuRaisedStyle(NEU_BG, 1.05, RADIUS['2xl']) }}>
        <View style={{ height: 3 }}>
          <LinearGradient colors={[COLORS.gradient.from, '#8b5cf6', COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
        </View>
        <View style={{ height: 176, backgroundColor: '#f1f5f9', overflow: 'hidden', position: 'relative' }}>
          {recipe.imageUrl ? (
            <Image source={{ uri: recipe.imageUrl }} style={{ width: '100%', height: '100%' }} resizeMode='cover' />
          ) : (
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
              <BookOpen size={48} color='#cbd5e1' strokeWidth={1.2} />
            </View>
          )}
          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.72)']} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
          <View style={{ position: 'absolute', top: 12, start: 14, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.full, backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 1, borderColor: `${COLORS.primary[500]}25` }}>
              <Star size={9} color={COLORS.primary[500]} fill={COLORS.primary[500]} strokeWidth={2} />
              <Text style={{ fontFamily: fontBold, fontSize: 8, color: COLORS.primary[700], textTransform: 'uppercase', letterSpacing: 0.8 }}>{t('Recipes.featured')}</Text>
            </View>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 4, borderRadius: RADIUS.full, backgroundColor: sat.bg, borderWidth: 1, borderColor: sat.border }}>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: sat.hex }} />
              <Text style={{ fontFamily: fontBold, fontSize: 7, color: sat.text }}>{t(`Recipes.satiety.${recipe.satiety.toLowerCase()}`)}</Text>
            </View>
          </View>
          <View style={{ position: 'absolute', top: 10, end: 12 }}>
            <FavoriteButton recipeId={recipe.id} isFavorite={isFav} onToggle={onToggleFav} />
          </View>
          <View style={{ position: 'absolute', bottom: 12, start: 14, end: 14 }}>
            <Text style={{ fontFamily: fontBlack, fontSize: 17, color: '#fff', lineHeight: 22, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={2}>
              {recipe.title}
            </Text>
          </View>
        </View>
        <View style={{ padding: SPACING[4], gap: SPACING[3] }}>
          <MacroBar
            protein={recipe.protein}
            carbs={recipe.carbs}
            fat={recipe.fat}
            calories={recipe.calories}
            showCalories
            fontBold={fontBold}
            fontBlack={fontBlack}
            isRTL={isRTL}
            t={t}
          />
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              onOpen(recipe);
            }}
            style={{ borderRadius: RADIUS.xl, overflow: 'hidden' }}>
            <LinearGradient colors={[COLORS.gradient.from, COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ paddingVertical: 10, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <ChefHat size={13} color='#fff' strokeWidth={2.5} />
              <Text style={{ fontFamily: fontBold, fontSize: 12, color: '#fff' }}>{t('Recipes.viewFull')}</Text>
              {isRTL ? <ChevronLeft size={13} color='rgba(255,255,255,0.7)' strokeWidth={2.5} /> : <ChevronRight size={13} color='rgba(255,255,255,0.7)' strokeWidth={2.5} />}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Reanimated.View>
  );
});

function RecipeModal({ recipe, onClose, onToggleFav, favorites, t, fontMedium, fontBold, fontBlack, isRTL }) {
  const insets = useSafeAreaInsets();
  const { width: SW } = useWindowDimensions();
  useHideFloatingBar(!!recipe);
  if (!recipe) return null;

  const sat = satCfg(recipe.satiety);
  const MealIcon = mealIcon(recipe.category);
  const isFav = favorites.has(recipe.id);
  const HERO_H = 228;
  const SHEET_MAX_H = SH * 0.91;

  const Section = ({ title, items, numbered = false, accent = false }) => {
    if (!items?.length) return null;

    return (
      <View style={{ gap: 10 }}>
        <Text
          style={{
            fontFamily: fontBold,
            fontSize: 9,
            textTransform: 'uppercase',
            letterSpacing: 1.2,
            color: COLORS.primary[500],
            textAlign: isRTL ? 'right' : 'left',
          }}>
          {title}
        </Text>

        {items.map((item, i) => (
          <View
            key={i}
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'flex-start',
              gap: 10,
            }}>
            {numbered ? (
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: RADIUS.md,
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: 1,
                }}>
                <LinearGradient colors={[COLORS.gradient.from, COLORS.gradient.to]} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
                <Text style={{ fontFamily: fontBlack, fontSize: 8, color: '#fff', zIndex: 1 }}>{i + 1}</Text>
              </View>
            ) : (
              <View
                style={{
                  marginTop: 7,
                  width: 5,
                  height: 5,
                  borderRadius: 3,
                  flexShrink: 0,
                  backgroundColor: accent ? COLORS.primary[400] : '#cbd5e1',
                }}
              />
            )}

            <Text
              style={{
                fontFamily: fontMedium,
                flex: 1,
                fontSize: 13,
                color: '#475569',
                lineHeight: 20,
                textAlign: isRTL ? 'right' : 'left',
              }}>
              {item}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  return (
    <Modal visible={!!recipe} transparent animationType='slide' onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          style={{
            ...StyleSheet.absoluteFillObject,
            backgroundColor: 'rgba(15,23,42,0.78)',
          }}
          onPress={onClose}
        />
        {/* View (not Pressable): wrapping Pressable steals vertical pan from ScrollView */}
        <View
          style={{
            backgroundColor: '#fff',
            borderTopLeftRadius: RADIUS['3xl'],
            borderTopRightRadius: RADIUS['3xl'],
            height: SHEET_MAX_H,
            maxHeight: SHEET_MAX_H,
            borderWidth: 1.5,
            borderTopColor: 'rgba(255,255,255,0.95)',
            borderStartColor: 'rgba(255,255,255,0.88)',
            borderBottomColor: 'rgba(100,116,139,0.22)',
            borderEndColor: 'rgba(100,116,139,0.18)',
            shadowColor: '#64748b',
            shadowOpacity: 0.42,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: -6 },
            elevation: 20,
            overflow: 'hidden',
          }}>
          {/* Drag handle */}
          <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 2 }}>
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: '#e2e8f0',
              }}
            />
          </View>

          {/* Hero */}
          <View
            style={{
              height: HERO_H,
              overflow: 'hidden',
              position: 'relative',
              backgroundColor: '#0f172a',
            }}>
            {recipe.imageUrl ? (
              <>
                <Image
                  source={{ uri: recipe.imageUrl }}
                  style={{
                    position: 'absolute',
                    top: -24,
                    left: -24,
                    width: SW + 48,
                    height: HERO_H + 48,
                  }}
                  resizeMode='cover'
                  blurRadius={Platform.OS === 'ios' ? 22 : 8}
                />
                <View
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: 0,
                    right: 0,
                    backgroundColor: 'rgba(15,23,42,0.50)',
                  }}
                />
                <Image
                  source={{ uri: recipe.imageUrl }}
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: 0,
                    right: 0,
                    width: '100%',
                    height: '100%',
                  }}
                  resizeMode='contain'
                />
              </>
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <BookOpen size={56} color='#475569' strokeWidth={1} />
              </View>
            )}

            <LinearGradient colors={['transparent', 'rgba(0,0,0,0.68)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 100 }} />

            {/* badges */}
            <View
              style={{
                position: 'absolute',
                top: 12,
                start: 14,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: 7,
              }}>
              <View
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: RADIUS.full,
                  backgroundColor: 'rgba(0,0,0,0.48)',
                }}>
                <MealIcon size={10} color='#fff' strokeWidth={2} />
                <Text style={{ fontFamily: fontBold, fontSize: 9, color: '#fff' }}>{mealTypeLabel(t, recipe.category)}</Text>
              </View>

              <View
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 7,
                  paddingVertical: 4,
                  borderRadius: RADIUS.full,
                  backgroundColor: sat.bg,
                  borderWidth: 1,
                  borderColor: sat.border,
                }}>
                <View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 3,
                    backgroundColor: sat.hex,
                  }}
                />
                <Text style={{ fontFamily: fontBold, fontSize: 8, color: sat.text }}>{t(`Recipes.satiety.${recipe.satiety.toLowerCase()}`)}</Text>
              </View>
            </View>

            {/* fav + close */}
            <View
              style={{
                position: 'absolute',
                top: 10,
                end: 14,
                flexDirection: isRTL ? 'row-reverse' : 'row',
                gap: 8,
              }}>
              <FavoriteButton recipeId={recipe.id} isFavorite={isFav} onToggle={onToggleFav} />

              <TouchableOpacity
                onPress={onClose}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: RADIUS.md,
                  backgroundColor: 'rgba(0,0,0,0.42)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.22)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <X size={14} color='#fff' strokeWidth={2.5} />
              </TouchableOpacity>
            </View>

            {/* title */}
            <View style={{ position: 'absolute', bottom: 14, start: 14, end: 14 }}>
              <Text
                style={{
                  fontFamily: fontBlack,
                  fontSize: 17,
                  color: '#fff',
                  lineHeight: 22,
                  textAlign: isRTL ? 'right' : 'left',
                }}
                numberOfLines={2}>
                {recipe.title}
              </Text>
            </View>
          </View>

          {/* Bounded ScrollView — needs flex:1 under a fixed-height sheet or it grows with content and never scrolls */}
          <ScrollView
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            bounces={Platform.OS === 'ios'}
            keyboardShouldPersistTaps='handled'
            contentContainerStyle={{
              padding: SPACING[4],
              gap: SPACING[5],
              paddingBottom: Math.max(insets.bottom + 16, 36),
            }}>
            {/* nutrition */}
            <View
              style={{
                padding: SPACING[4],
                gap: SPACING[3],
                ...neuRaisedStyle(NEU_BG, 0.85, RADIUS['2xl']),
              }}>
              <Text
                style={{
                  fontFamily: fontBold,
                  fontSize: 8,
                  textTransform: 'uppercase',
                  letterSpacing: 1.2,
                  color: COLORS.primary[500],
                  textAlign: isRTL ? 'right' : 'left',
                }}>
                {t('Recipes.nutrition')}
              </Text>

              <View
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: SPACING[3],
                }}>
                <View>
                  <Text
                    style={{
                      fontFamily: fontBlack,
                      fontSize: 48,
                      color: COLORS.primary[700],
                      lineHeight: 52,
                    }}>
                    {recipe.calories}
                  </Text>
                  <Text
                    style={{
                      fontFamily: fontBold,
                      fontSize: 9,
                      textTransform: 'uppercase',
                      letterSpacing: 0.8,
                      color: '#94a3b8',
                      marginTop: 2,
                    }}>
                    {t('Recipes.calories')}
                  </Text>
                </View>
              </View>

              <MacroBar
                protein={recipe.protein}
                carbs={recipe.carbs}
                fat={recipe.fat}
                fontBold={fontBold}
                fontBlack={fontBlack}
                isRTL={isRTL}
                t={t}
              />
            </View>

            <Section title={t('Recipes.ingredients')} items={recipe.ingredients} accent />
            <Section title={t('Recipes.creamIngredients')} items={recipe.creamIngredients} />
            <Section title={t('Recipes.sauceIngredients')} items={recipe.sauceIngredients} />
            <Section title={t('Recipes.directions')} items={recipe.directions} numbered />

            {recipe.tips?.length > 0 && (
              <View
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  gap: SPACING[3],
                  borderRadius: RADIUS['2xl'],
                  borderWidth: 1,
                  borderColor: '#fde68a',
                  backgroundColor: '#fffbeb',
                  padding: SPACING[4],
                }}>
                <Lightbulb size={18} color='#f59e0b' strokeWidth={2} />
                <View style={{ flex: 1, gap: 6 }}>
                  {recipe.tips.map((tip, i) => (
                    <Text
                      key={i}
                      style={{
                        fontFamily: fontMedium,
                        fontSize: 12,
                        color: '#92400e',
                        lineHeight: 18,
                        textAlign: isRTL ? 'right' : 'left',
                      }}>
                      {tip}
                    </Text>
                  ))}
                </View>
              </View>
            )}

            {recipe.videoUrl && (
              <TouchableOpacity
                onPress={() => Linking.openURL(recipe.videoUrl).catch(() => {})}
                activeOpacity={0.85}
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  gap: SPACING[3],
                  borderRadius: RADIUS['2xl'],
                  padding: SPACING[4],
                  ...neuRaisedStyle(NEU_BG, 0.8, RADIUS['2xl']),
                }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: RADIUS.lg,
                    overflow: 'hidden',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                  <LinearGradient colors={[COLORS.gradient.from, COLORS.gradient.to]} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
                  <Video size={16} color='#fff' strokeWidth={2} />
                </View>

                <Text
                  style={{
                    fontFamily: fontBold,
                    fontSize: 14,
                    color: COLORS.primary[700],
                    flex: 1,
                    textAlign: isRTL ? 'right' : 'left',
                  }}>
                  {t('Recipes.watchVideo')}
                </Text>

                {isRTL ? <ChevronLeft size={16} color={COLORS.primary[400]} strokeWidth={2} /> : <ChevronRight size={16} color={COLORS.primary[400]} strokeWidth={2} />}
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   FilterPanel
════════════════════════════════════════════════════════════════════════════ */
function FilterPanel({ mealTypeTabs, activeTab, onTabChange, satietyOpts, satFilter, onSatChange, sortBy, onSortChange, caloriesMax, calAbsMax, onCaloriesChange, onReset, hasAny, t, fontMedium, fontBold, isRTL }) {
  const sortOpts = [
    { v: 'created_at', l: t('Recipes.sortNewest') },
    { v: 'calories', l: t('Recipes.sortCalories') },
    { v: 'protein', l: t('Recipes.sortProtein') },
    { v: 'carbs', l: t('Recipes.sortCarbs') },
    { v: 'fat', l: t('Recipes.sortFat') },
    { v: 'title', l: t('Recipes.sortTitle') },
  ];
  const PillBtn = ({ isActive, onPress, children }) => (
    <TouchableOpacity
      onPress={onPress}
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: RADIUS.full,
        overflow: 'hidden',
        ...(isActive
          ? {
              backgroundColor: COLORS.primary[600],
              shadowColor: COLORS.primary[800],
              shadowOpacity: 0.35,
              shadowRadius: 5,
              shadowOffset: { width: 2, height: 3 },
              elevation: 5,
              borderWidth: 1,
              borderTopColor: 'rgba(255,255,255,0.35)',
              borderStartColor: 'rgba(255,255,255,0.25)',
              borderBottomColor: 'rgba(15,48,120,0.3)',
              borderEndColor: 'rgba(15,48,120,0.2)',
            }
          : neuRaisedStyle(NEU_BG, 0.7, RADIUS.full)),
      }}>
      {children}
    </TouchableOpacity>
  );
  const SL = ({ children }) => <Text style={{ fontFamily: fontBold, fontSize: 8, textTransform: 'uppercase', letterSpacing: 1.1, color: '#94a3b8', marginBottom: 8, textAlign: isRTL ? 'right' : 'left' }}>{children}</Text>;
  return (
    <Reanimated.View entering={FadeInDown.duration(240).springify()} style={{ padding: SPACING[4], gap: SPACING[4], marginBottom: SPACING[4], ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']) }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fontBold, fontSize: 9, textTransform: 'uppercase', letterSpacing: 1.1, color: COLORS.primary[500] }}>{t('Recipes.filterTitle')}</Text>
        {hasAny && (
          <TouchableOpacity onPress={onReset} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5 }}>
            <RotateCcw size={11} color='#f43f5e' strokeWidth={2.5} />
            <Text style={{ fontFamily: fontBold, fontSize: 9, color: '#f43f5e' }}>{t('Recipes.reset')}</Text>
          </TouchableOpacity>
        )}
      </View>
      <View>
        <SL>{t('Recipes.filterMealType')}</SL>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 7 }}>
          {mealTypeTabs.map(opt => {
            const isActive = activeTab === opt.key;
            return (
              <PillBtn key={opt.key} isActive={isActive} onPress={() => onTabChange(opt.key)}>
                <Text style={{ fontFamily: fontBold, fontSize: 10, color: isActive ? '#fff' : '#475569', zIndex: 1 }}>{opt.label}</Text>
                {isActive && <Check size={10} color='#fff' strokeWidth={3} />}
              </PillBtn>
            );
          })}
        </ScrollView>
      </View>
      <View>
        <SL>{t('Recipes.satietyLabel')}</SL>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 7 }}>
          {satietyOpts.map(opt => {
            const isActive = satFilter === opt.value;
            const sat = satCfg(opt.value);
            return (
              <PillBtn key={opt.value} isActive={isActive} onPress={() => onSatChange(opt.value)}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: isActive ? '#fff' : sat.hex, zIndex: 1 }} />
                <Text style={{ fontFamily: fontBold, fontSize: 10, color: isActive ? '#fff' : '#475569', zIndex: 1 }}>{opt.label}</Text>
                {isActive && <Check size={10} color='#fff' strokeWidth={3} />}
              </PillBtn>
            );
          })}
        </View>
      </View>
      {calAbsMax > 0 && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <SL>{t('Recipes.maxCalories')}</SL>
            <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, ...neuRaisedStyle(NEU_BG, 0.55, RADIUS.full) }}>
              <Text style={{ fontFamily: fontBold, fontSize: 10, color: COLORS.primary[600] }}>≤ {caloriesMax}</Text>
            </View>
          </View>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
            <TouchableOpacity onPress={() => onCaloriesChange(Math.max(100, caloriesMax - 50))} style={{ width: 32, height: 32, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...neuRaisedStyle(NEU_BG, 0.75, RADIUS.lg) }}>
              <Minus size={14} color={COLORS.primary[500]} strokeWidth={2.5} />
            </TouchableOpacity>
            <View style={{ flex: 1, height: 6, borderRadius: RADIUS.full, backgroundColor: '#dbe4f0', overflow: 'hidden' }}>
              <LinearGradient colors={[COLORS.gradient.from, COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: '100%', borderRadius: RADIUS.full, width: `${Math.round(((caloriesMax - 100) / Math.max(1, calAbsMax - 100)) * 100)}%` }} />
            </View>
            <TouchableOpacity
              onPress={() => onCaloriesChange(Math.min(calAbsMax, caloriesMax + 50))}
              style={{
                width: 32,
                height: 32,
                borderRadius: RADIUS.lg,
                overflow: 'hidden',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: COLORS.primary[600],
                shadowColor: COLORS.primary[800],
                shadowOpacity: 0.4,
                shadowRadius: 5,
                shadowOffset: { width: 2, height: 3 },
                elevation: 6,
                borderWidth: 1,
                borderTopColor: 'rgba(255,255,255,0.35)',
                borderBottomColor: 'rgba(15,48,120,0.3)',
              }}>
              <Plus size={14} color='#fff' strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: fontMedium, fontSize: 8, color: '#94a3b8' }}>100</Text>
            <Text style={{ fontFamily: fontMedium, fontSize: 8, color: '#94a3b8' }}>{calAbsMax}</Text>
          </View>
        </View>
      )}
      <View>
        <SL>{t('Recipes.sortLabel')}</SL>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 7 }}>
          {sortOpts.map(opt => {
            const isActive = sortBy === opt.v;
            return (
              <PillBtn key={opt.v} isActive={isActive} onPress={() => onSortChange(opt.v)}>
                <Text style={{ fontFamily: fontBold, fontSize: 10, color: isActive ? '#fff' : '#475569', zIndex: 1 }}>{opt.l}</Text>
              </PillBtn>
            );
          })}
        </ScrollView>
      </View>
    </Reanimated.View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   ActiveFilterChips
════════════════════════════════════════════════════════════════════════════ */
function ActiveFilterChips({ activeTab, satFilter, search, onClearTab, onClearSat, onClearSearch, t, fontMedium, isRTL }) {
  if (activeTab === 'all' && !satFilter && !search) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 7, paddingVertical: 2 }} style={{ marginBottom: SPACING[3] }}>
      <Text style={{ fontFamily: fontMedium, fontSize: 8, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 0.8, flexShrink: 0 }}>{t('Recipes.filters')}:</Text>
      {activeTab !== 'all' && (
        <TouchableOpacity onPress={onClearTab} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, overflow: 'hidden' }}>
          <LinearGradient colors={[COLORS.gradient.from, COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
          <Text style={{ fontFamily: fontMedium, fontSize: 9, color: '#fff', zIndex: 1 }}>{mealTypeLabel(t, activeTab)}</Text>
          <X size={9} color='rgba(255,255,255,0.75)' strokeWidth={3} />
        </TouchableOpacity>
      )}
      {satFilter && (
        <TouchableOpacity onPress={onClearSat} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, overflow: 'hidden' }}>
          <LinearGradient colors={[COLORS.gradient.from, COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
          <Text style={{ fontFamily: fontMedium, fontSize: 9, color: '#fff', zIndex: 1 }}>{t(`Recipes.satiety.${satFilter.toLowerCase()}`)}</Text>
          <X size={9} color='rgba(255,255,255,0.75)' strokeWidth={3} />
        </TouchableOpacity>
      )}
      {search && (
        <TouchableOpacity onPress={onClearSearch} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' }}>
          <Text style={{ fontFamily: fontMedium, fontSize: 9, color: '#475569' }}>"{search}"</Text>
          <X size={9} color='#94a3b8' strokeWidth={3} />
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   EmptyState / Pagination
════════════════════════════════════════════════════════════════════════════ */
function EmptyState({ onReset, hasFilter, t, fontMedium, fontBold, isRTL }) {
  return (
    <Reanimated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', paddingVertical: 80, gap: 20 }}>
      <View style={{ width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', ...neuRaisedStyle(NEU_BG, 0.9, 40) }}>
        <BookOpen size={34} color={COLORS.primary[300]} strokeWidth={1.3} />
      </View>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Text style={{ fontFamily: fontBold, fontSize: 15, color: '#334155', textAlign: 'center' }}>{t('Recipes.emptyTitle')}</Text>
        <Text style={{ fontFamily: fontMedium, fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>{t('Recipes.emptySubtitle')}</Text>
      </View>
      {hasFilter && (
        <TouchableOpacity onPress={onReset} style={{ borderRadius: RADIUS.xl, overflow: 'hidden' }}>
          <LinearGradient colors={[COLORS.gradient.from, COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, paddingHorizontal: SPACING[5], paddingVertical: 11 }}>
            <RotateCcw size={14} color='#fff' strokeWidth={2.5} />
            <Text style={{ fontFamily: fontBold, fontSize: 13, color: '#fff' }}>{t('Recipes.reset')}</Text>
          </LinearGradient>
        </TouchableOpacity>
      )}
    </Reanimated.View>
  );
}

function Pagination({ page, totalPages, onPage, fontMedium, fontBold, isRTL }) {
  const pageButtons = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const start = Math.max(1, Math.min(page - 3, totalPages - 6));
    return Array.from({ length: Math.min(7, totalPages) }, (_, i) => start + i);
  }, [page, totalPages]);
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: SPACING[4], paddingBottom: SPACING[4], flexWrap: 'wrap' }}>
      <TouchableOpacity disabled={page === 1} onPress={() => onPage(p => p - 1)} style={{ width: 32, height: 32, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', opacity: page === 1 ? 0.35 : 1, ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg) }}>
        {isRTL ? <ChevronRight size={14} color='#64748b' strokeWidth={2.5} /> : <ChevronLeft size={14} color='#64748b' strokeWidth={2.5} />}
      </TouchableOpacity>
      {pageButtons.map(p => {
        const isActive = p === page;
        return (
          <TouchableOpacity
            key={p}
            onPress={() => onPage(p)}
            style={{
              width: 32,
              height: 32,
              borderRadius: RADIUS.lg,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              ...(isActive
                ? {
                    backgroundColor: COLORS.primary[600],
                    shadowColor: COLORS.primary[800],
                    shadowOpacity: 0.4,
                    shadowRadius: 5,
                    shadowOffset: { width: 2, height: 3 },
                    elevation: 6,
                    borderWidth: 1,
                    borderTopColor: 'rgba(255,255,255,0.35)',
                    borderBottomColor: 'rgba(15,48,120,0.3)',
                  }
                : neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg)),
            }}>
            <Text style={{ fontFamily: fontBold, fontSize: 11, color: isActive ? '#fff' : '#64748b', zIndex: 1 }}>{p}</Text>
          </TouchableOpacity>
        );
      })}
      <TouchableOpacity disabled={page === totalPages} onPress={() => onPage(p => p + 1)} style={{ width: 32, height: 32, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', opacity: page === totalPages ? 0.35 : 1, ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg) }}>
        {isRTL ? <ChevronLeft size={14} color='#64748b' strokeWidth={2.5} /> : <ChevronRight size={14} color='#64748b' strokeWidth={2.5} />}
      </TouchableOpacity>
    </View>
  );
}

const RScrollView = Reanimated.createAnimatedComponent(ScrollView);

export default function RecipesScreen() {
  const { t, isRTL } = useTranslation();
  const fontBlack = getFont('black', isRTL);
  const fontBold = getFont('bold', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const { width: SW } = useWindowDimensions();
  const CARD_W = (SW - SPACING[3] * 2 - 10) / 2;

  const [recipes, setRecipes] = useState([]);
  const [stats, setStats] = useState(null);
  const [filterMeta, setFilterMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [favorites, setFavorites] = useState(() => new Set());
  const [favRecipesMap, setFavRecipesMap] = useState(() => new Map());
  const [showFavModal, setShowFavModal] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [satFilter, setSatFilter] = useState('');
  const [caloriesMax, setCaloriesMax] = useState(null);
  const [sortBy, setSortBy] = useState('created_at');
  const [filterOpen, setFilterOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);

  const scrollRef = useRef(null);
  const scrollY = useSharedValue(0);
  const searchTimer = useRef(null);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: e => {
      scrollY.value = e.contentOffset.y;
    },
  });

  useEffect(() => {
    const unsub = NetInfo.addEventListener(s => setIsOnline(!!s.isConnected));
    return () => unsub();
  }, []);

  const persistFavoritesLocal = useCallback(async (favIds, favMap) => {
    try {
      await CacheManager.set(
        FAV_CACHE_KEY,
        {
          ids: [...favIds],
          items: [...favMap.values()],
        },
        24 * 60 * 60 * 1000,
      );
    } catch {}
  }, []);

  const loadFavorites = useCallback(async () => {
    // hydrate from cache first so remount doesn't flash empty
    try {
      const cached = await CacheManager.get(FAV_CACHE_KEY);
      if (cached.data?.ids) {
        setFavorites(new Set(cached.data.ids));
        setFavRecipesMap(new Map((cached.data.items || []).map(item => [item.id, item])));
        setFavoritesLoaded(true);
      }
    } catch {}

    try {
      const res = await RecipesAPI.getFavorites({ page: 1, limit: 200 });
      const items = res?.items || [];
      const mappedItems = items.map(item => mapRecipe(item));
      const favIds = new Set(mappedItems.map(item => item.id).filter(Boolean));
      const favMap = new Map(mappedItems.map(item => [item.id, item]));
      setFavorites(favIds);
      setFavRecipesMap(favMap);
      await persistFavoritesLocal(favIds, favMap);
    } catch (e) {
      Logger.error('loadFavorites', e);
      // keep existing / cached favorites — do not wipe
    } finally {
      setFavoritesLoaded(true);
    }
  }, [persistFavoritesLocal]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  useEffect(() => {
    const bootstrap = () => {
      Promise.allSettled([RecipesAPI.getStats(), RecipesAPI.getFilterMeta()]).then(([sR, mR]) => {
        if (sR.status === 'fulfilled') setStats(sR.value);
        if (mR.status === 'fulfilled') {
          setFilterMeta(mR.value);
          const cMax = mR.value?.filters?.nutrition_ranges?.calories?.max;
          if (cMax) setCaloriesMax(prev => prev ?? cMax);
        }
      });
    };
    bootstrap();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        bootstrap();
        loadFavorites();
      }
    });
    return () => sub.remove();
  }, [loadFavorites]);

  const mealTypeTabs = useMemo(() => {
    const types = filterMeta?.filters?.meal_type ?? [];
    return [
      { key: 'all', label: t('Recipes.tabAll') },
      ...types.map(mt => ({
        key: mt,
        label: mealTypeLabel(t, mt),
      })),
    ];
  }, [filterMeta, t]);

  const satietyOpts = useMemo(() => {
    const vals = filterMeta?.filters?.satiety_index ?? ['LOW', 'MEDIUM', 'HIGH'];
    return vals.map(v => ({ value: v.toUpperCase(), label: t(`Recipes.satiety.${v.toLowerCase()}`) }));
  }, [filterMeta, t]);

  const calAbsMax = filterMeta?.filters?.nutrition_ranges?.calories?.max ?? 600;

  const fetchRecipes = useCallback(async () => {
    try {
      setLoading(true);
      const params = { page, limit: PER_PAGE, is_active: true, sort_by: sortBy };
      if (search.trim()) params.search = search.trim();
      if (activeTab !== 'all') params.meal_type = activeTab;
      if (satFilter) params.satiety_index = satFilter;
      if (caloriesMax && caloriesMax < calAbsMax) params.max_calories = caloriesMax;
      const res = await RecipesAPI.getRecipes(params);
      setRecipes((res?.items ?? []).map(mapRecipe));
      setTotal(res?.total ?? 0);
    } catch (e) {
      Logger.error('fetchRecipes', e);
      // keep previous recipes on error instead of wiping when offline
    } finally {
      setLoading(false);
    }
  }, [page, search, activeTab, satFilter, caloriesMax, sortBy, calAbsMax]);

  useEffect(() => {
    fetchRecipes();
  }, [fetchRecipes]);

  useEffect(() => {
    if (page >= 1) setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: true }), 60);
  }, [page]);

  // Debounced search
  const handleSearch = useCallback(v => {
    setSearchInput(v);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setSearch(v);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
  }, []);

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  const handleToggleFav = useCallback(
    async recipeId => {
      const snapshotFavs = new Set(favorites);
      const snapshotMap = new Map(favRecipesMap);
      const becomeFav = !favorites.has(recipeId);
      const recipeObj = recipes.find(r => r.id === recipeId) ?? favRecipesMap.get(recipeId);

      const nextFavs = new Set(favorites);
      const nextMap = new Map(favRecipesMap);
      if (becomeFav) {
        nextFavs.add(recipeId);
        if (recipeObj) nextMap.set(recipeId, recipeObj);
      } else {
        nextFavs.delete(recipeId);
        nextMap.delete(recipeId);
      }
      setFavorites(nextFavs);
      setFavRecipesMap(nextMap);
      persistFavoritesLocal(nextFavs, nextMap);

      try {
        if (becomeFav) await RecipesAPI.addFavorite(recipeId);
        else await RecipesAPI.removeFavorite(recipeId);
      } catch (e) {
        Logger.error('toggleFav', e);
        // Keep optimistic state when offline; only roll back when online API fails
        if (isOnline) {
          setFavorites(snapshotFavs);
          setFavRecipesMap(snapshotMap);
          persistFavoritesLocal(snapshotFavs, snapshotMap);
        }
      }
    },
    [favorites, favRecipesMap, recipes, isOnline, persistFavoritesLocal],
  );

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleTab = k => {
    Haptics.selectionAsync();
    setActiveTab(k);
    setPage(1);
  };
  const handleSat = v => {
    Haptics.selectionAsync();
    setSatFilter(satFilter === v ? '' : v);
    setPage(1);
  };
  const handleReset = () => {
    setActiveTab('all');
    setSatFilter('');
    setSearch('');
    setSearchInput('');
    setPage(1);
    setSortBy('created_at');
    if (calAbsMax) setCaloriesMax(calAbsMax);
  };
  const handlePage = updater => {
    const next = typeof updater === 'function' ? updater(page) : updater;
    setPage(next);
  };

  // ── Derived ──────────────────────────────────────────────────────────────
  const totalPages = Math.ceil(total / PER_PAGE);
  const hasFilter = activeTab !== 'all' || !!satFilter || (!!caloriesMax && caloriesMax < calAbsMax) || sortBy !== 'created_at';
  const hasActiveFilter = hasFilter || !!search;
  const showFeatured = page === 1 && !search && activeTab === 'all' && !satFilter && recipes.length > 0;
  const featuredRecipe = showFeatured ? recipes[0] : null;
  const gridRecipes = showFeatured ? recipes.slice(1) : recipes;
  const statTotal = stats?.summary?.total_recipes ?? total;
  const statAvgCal = Math.round(stats?.summary?.avg_calories ?? 0);
  const statAvgPro = Math.round(stats?.summary?.avg_protein ?? 0);

  if (loading && recipes.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
        <RecipesSkeleton isRTL={isRTL} cardW={CARD_W} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: NEU_PAGE }} edges={[]}>
      <RScrollView ref={scrollRef} onScroll={scrollHandler} scrollEventThrottle={16} style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps='handled' keyboardDismissMode='on-drag' decelerationRate='normal' bounces={Platform.OS === 'ios'}>
        <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: COLORS.primary[900], shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
          <LinearGradient
            colors={[COLORS.gradient.from, COLORS.primary[700], '#1a3fbf']}
            style={{
              borderRadius: RADIUS['2xl'],
              overflow: 'hidden',
              borderWidth: 1.5,
              borderTopColor: 'rgba(255,255,255,0.38)',
              borderStartColor: 'rgba(255,255,255,0.28)',
              borderBottomColor: 'rgba(15,34,128,0.45)',
              borderEndColor: 'rgba(15,34,128,0.35)',
            }}>
            <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -140, start: -80, backgroundColor: 'rgba(255,255,255,0.05)' }} />
            <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -80, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
            <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />

            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', padding: 15, gap: SPACING[3] }}>
              <Reanimated.View
                entering={ZoomIn.delay(40).duration(320)}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: RADIUS.xl,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1.3,
                  borderTopColor: 'rgba(255,255,255,0.45)',
                  borderStartColor: 'rgba(255,255,255,0.35)',
                  borderBottomColor: 'rgba(15,48,120,0.35)',
                  borderEndColor: 'rgba(15,48,120,0.25)',
                  flexShrink: 0,
                }}>
                <BookOpen size={20} color='#fff' strokeWidth={1.8} />
              </Reanimated.View>
              <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
                <Text style={{ fontFamily: fontBlack, fontSize: 20, color: '#fff', lineHeight: 24, letterSpacing: -0.3, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                  {t('Recipes.title')}
                </Text>
                <Text style={{ fontFamily: fontMedium, fontSize: 10, color: 'rgba(255,255,255,0.5)', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>{t('Recipes.desc')}</Text>
              </Reanimated.View>

              {favoritesLoaded && favorites.size > 0 && (
                <TouchableOpacity
                  onPress={() => setShowFavModal(true)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: RADIUS.xl,
                    backgroundColor: 'rgba(244,63,94,0.18)',
                    borderWidth: 1.3,
                    borderTopColor: 'rgba(255,255,255,0.4)',
                    borderStartColor: 'rgba(255,255,255,0.3)',
                    borderBottomColor: 'rgba(127,29,29,0.35)',
                    borderEndColor: 'rgba(127,29,29,0.25)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    position: 'relative',
                  }}>
                  <Heart size={18} color='#f43f5e' fill='#f43f5e' strokeWidth={2} />
                  <View
                    style={{
                      position: 'absolute',
                      top: -4,
                      end: -4,
                      minWidth: 16,
                      height: 16,
                      borderRadius: 8,
                      backgroundColor: '#f43f5e',
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 3,
                    }}>
                    <Text style={{ fontFamily: fontBold, fontSize: 8, color: '#fff' }}>{favorites.size}</Text>
                  </View>
                </TouchableOpacity>
              )}
            </View>

            <View style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
              <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginBottom: SPACING[2] }} />
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 }}>
                <StatCard label={t('Recipes.statTotal')} value={statTotal} Icon={BookOpen} fontBold={fontBold} fontBlack={fontBlack} delay={60} isRTL={isRTL} />
                <StatCard label={t('Recipes.statAvgCal')} value={statAvgCal} Icon={Flame} fontBold={fontBold} fontBlack={fontBlack} delay={120} isRTL={isRTL} />
                <StatCard label={t('Recipes.statAvgPro')} value={statAvgPro} Icon={Dumbbell} fontBold={fontBold} fontBlack={fontBlack} delay={180} isRTL={isRTL} />
              </View>
            </View>
          </LinearGradient>
        </View>

        <View style={{ paddingHorizontal: SPACING[3], paddingTop: SPACING[4], paddingBottom: 12 }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <View style={{ flex: 1, position: 'relative', ...neuRaisedStyle(NEU_BG, 0.85, RADIUS['2xl']) }}>
              <View style={{ position: 'absolute', start: 12, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }}>
                <Search size={14} color='#94a3b8' strokeWidth={2} />
              </View>
              <TextInput
                value={searchInput}
                onChangeText={handleSearch}
                placeholder={t('Recipes.searchPlaceholder')}
                placeholderTextColor='#94a3b8'
                style={{
                  fontFamily: fontMedium,
                  height: 44,
                  borderRadius: RADIUS['2xl'],
                  color: '#1e293b',
                  fontSize: 13,
                  paddingStart: 38,
                  paddingEnd: searchInput ? 36 : 14,
                  textAlign: isRTL ? 'right' : 'left',
                  writingDirection: isRTL ? 'rtl' : 'ltr',
                }}
              />
              {searchInput ? (
                <TouchableOpacity onPress={() => handleSearch('')} style={{ position: 'absolute', end: 12, top: 0, bottom: 0, justifyContent: 'center' }}>
                  <X size={13} color='#94a3b8' strokeWidth={2.5} />
                </TouchableOpacity>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={() => setFilterOpen(o => !o)}
              style={{
                height: 44,
                paddingHorizontal: 14,
                borderRadius: RADIUS['2xl'],
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
                overflow: 'hidden',
                ...(filterOpen || hasFilter
                  ? {
                      backgroundColor: COLORS.primary[600],
                      shadowColor: COLORS.primary[800],
                      shadowOpacity: 0.4,
                      shadowRadius: 6,
                      shadowOffset: { width: 3, height: 4 },
                      elevation: 7,
                      borderWidth: 1.2,
                      borderTopColor: 'rgba(255,255,255,0.35)',
                      borderStartColor: 'rgba(255,255,255,0.25)',
                      borderBottomColor: 'rgba(15,48,120,0.35)',
                      borderEndColor: 'rgba(15,48,120,0.25)',
                    }
                  : neuRaisedStyle(NEU_BG, 0.85, RADIUS['2xl'])),
              }}>
              <SlidersHorizontal size={13} color={filterOpen || hasFilter ? '#fff' : '#64748b'} strokeWidth={2} />
              <Text style={{ fontFamily: fontBold, fontSize: 11, color: filterOpen || hasFilter ? '#fff' : '#64748b', zIndex: 1 }}>{t('Recipes.filters')}</Text>
            </TouchableOpacity>
          </View>

          {/* filter panel */}
          {filterOpen && (
            <FilterPanel
              mealTypeTabs={mealTypeTabs}
              activeTab={activeTab}
              onTabChange={handleTab}
              satietyOpts={satietyOpts}
              satFilter={satFilter}
              onSatChange={handleSat}
              sortBy={sortBy}
              onSortChange={v => {
                setSortBy(v);
                setPage(1);
              }}
              caloriesMax={caloriesMax ?? calAbsMax}
              calAbsMax={calAbsMax}
              onCaloriesChange={v => {
                setCaloriesMax(v);
                setPage(1);
              }}
              onReset={handleReset}
              hasAny={hasFilter}
              t={t}
              fontMedium={fontMedium}
              fontBold={fontBold}
              isRTL={isRTL}
            />
          )}

          {/* active filter chips */}
          <ActiveFilterChips
            activeTab={activeTab}
            satFilter={satFilter}
            search={search}
            onClearTab={() => handleTab('all')}
            onClearSat={() => {
              setSatFilter('');
              setPage(1);
            }}
            onClearSearch={() => handleSearch('')}
            t={t}
            fontMedium={fontMedium}
            isRTL={isRTL}
          />

          {/* results */}
          {loading && recipes.length === 0 ? (
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 10 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} cardW={CARD_W} isRTL={isRTL} />
              ))}
            </View>
          ) : recipes.length === 0 ? (
            <EmptyState
              onReset={() => {
                handleReset();
                handleSearch('');
              }}
              hasFilter={hasActiveFilter}
              t={t}
              fontMedium={fontMedium}
              fontBold={fontBold}
              isRTL={isRTL}
            />
          ) : (
            <>
              {featuredRecipe && <FeaturedBanner recipe={featuredRecipe} onOpen={setSelected} onToggleFav={handleToggleFav} favorites={favorites} t={t} fontMedium={fontMedium} fontBold={fontBold} fontBlack={fontBlack} isRTL={isRTL} />}
              {gridRecipes.length > 0 && (
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 10 }}>
                  {gridRecipes.map((recipe, i) => (
                    <View key={recipe.id} style={{ width: CARD_W }}>
                      <RecipeCard recipe={recipe} onOpen={setSelected} onToggleFav={handleToggleFav} favorites={favorites} t={t} fontMedium={fontMedium} fontBold={fontBold} fontBlack={fontBlack} isRTL={isRTL} index={i} />
                    </View>
                  ))}
                </View>
              )}
            </>
          )}

          {totalPages > 1 && !loading && <Pagination page={page} totalPages={totalPages} onPage={handlePage} fontMedium={fontMedium} fontBold={fontBold} isRTL={isRTL} />}
        </View>
      </RScrollView>

      <FavoritesModal visible={showFavModal} onClose={() => setShowFavModal(false)} favorites={favorites} favRecipesMap={favRecipesMap} onOpen={setSelected} onToggleFav={handleToggleFav} t={t} fontMedium={fontMedium} fontBold={fontBold} fontBlack={fontBlack} isRTL={isRTL} />

      <RecipeModal recipe={selected} onClose={() => setSelected(null)} onToggleFav={handleToggleFav} favorites={favorites} t={t} fontMedium={fontMedium} fontBold={fontBold} fontBlack={fontBlack} isRTL={isRTL} />
    </SafeAreaView>
  );
}
