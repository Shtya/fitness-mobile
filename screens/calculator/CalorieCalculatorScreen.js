import React, { useState, useRef, useEffect, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, FlatList, Animated, StyleSheet, Platform, Pressable, Dimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Reanimated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Flame, Target, Zap, User, Dumbbell, ChevronDown, Search, X, Plus, Minus, Trash2, RefreshCw, Calculator, UtensilsCrossed, CheckCircle2, TrendingUp, Info, BarChart3, Leaf, Scale, BookOpen, SlidersHorizontal } from 'lucide-react-native';

import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, neuInsetStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import { DayTabs } from '../../components/atoms/DayTabs';
import { DEFAULT_FOODS } from '../../helpers/FoodCalorieDB.js';

const { height: SCREEN_H } = Dimensions.get('window');

const softCardShell = {
  ...neuRaisedStyle(NEU_BG, 0.95, RADIUS['2xl']),
  overflow: 'hidden',
};

/** Soft section header — flat tinted icon, no primary color bar. */
function SoftCardHeader({ icon: Icon, title, subtitle, accent = COLORS.primary[600], isRTL, fontBold }) {
  return (
    <View
      style={{
        paddingHorizontal: SPACING[4],
        paddingTop: SPACING[4],
        paddingBottom: SPACING[2],
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: SPACING[3],
      }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: RADIUS.lg,
          backgroundColor: `${accent}14`,
          borderWidth: 1,
          borderColor: `${accent}28`,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Icon size={18} color={accent} strokeWidth={2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontFamily: fontBold, color: '#0f172a', textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 12, color: '#94a3b8', textAlign: isRTL ? 'right' : 'left', marginTop: 1 }}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const LS = {
  PROFILE: 'dailycal_profile_v4',
  MEAL: 'dailycal_meal_v3',
};

const ACTIVITY = [
  { id: '1.2', ar: 'خامل / بدون تمرين', en: 'Sedentary (No Exercise)' },
  { id: '1.375', ar: 'نشاط خفيف + تمرين بسيط', en: 'Light Activity + Light Training' },
  { id: '1.55', ar: 'نشاط متوسط + تمرين منتظم', en: 'Moderate Activity + Regular Training' },
  { id: '1.725', ar: 'نشاط عالي + تمرين يومي', en: 'High Activity + Daily Training' },
  { id: '1.9', ar: 'نشاط شديد + رياضي/مجهود عالي', en: 'Very High Activity / Athlete' },
];

const GOALS = [
  { id: '-20', ar: 'خفض قوي  −20%', en: 'Aggressive Cut −20%' },
  { id: '-10', ar: 'خفض خفيف −10%', en: 'Light Cut −10%' },
  { id: '0', ar: 'ثبات 0%', en: 'Maintenance 0%' },
  { id: '+10', ar: 'زيادة خفيفة +10%', en: 'Lean Bulk +10%' },
  { id: '+20', ar: 'زيادة قوية +20%', en: 'Aggressive Bulk +20%' },
];

/* ─── helpers ─── */
const toNum = (v, d = 0) => {
  if (v === '' || v == null) return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const round = (n, p = 0) => {
  const k = 10 ** p;
  return Math.round(n * k) / k;
};

function bmrMifflin({ sex, weightKg, heightCm, age }) {
  if (!sex || !weightKg || !heightCm || !age) return 0;
  const s = sex === 'male' ? 5 : -161;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + s;
}
function goalKgPerMonth(tdee, goalStr) {
  const pct = parseFloat(goalStr || '0') / 100;
  if (!tdee || !pct) return 0;
  return (tdee * pct * 30) / 7700;
}

/* ════════════════════════════════════════════════════════════════════════════
   SkeletonPulse
════════════════════════════════════════════════════════════════════════════ */
function SkeletonPulse({ width, height, borderRadius = RADIUS.md }) {
  const anim = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(anim, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(anim, { toValue: 0.4, duration: 900, useNativeDriver: true })])).start();
  }, []);
  return <Animated.View style={{ width, height, borderRadius, backgroundColor: '#e2e8f0', opacity: anim }} />;
}

/* ════════════════════════════════════════════════════════════════════════════
   StatCard  — same glassmorphism pattern as RecipesScreen
════════════════════════════════════════════════════════════════════════════ */
function StatCard({ label, value, Icon, color, fontBold, fontBlack, delay = 0 }) {
  return (
    <Reanimated.View entering={FadeInDown.delay(delay).duration(380).springify()} style={S.statCard}>
      <View style={S.statCardAccent}>
        <LinearGradient colors={[COLORS.gradient.from, '#0284c7', COLORS.gradient.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </View>
      <View style={S.statCardBody}>
        <View style={S.statIconWrap}>
          <Icon size={13} color='#fff' strokeWidth={2} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: 6 }}>
          <Text style={[S.statValue, { fontFamily: fontBlack }]} numberOfLines={1}>
            {value ?? 0}
          </Text>
          <Text style={[S.statLabelSmall, { fontFamily: fontBold }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      </View>
      <View style={S.statCardBottom}>
        <LinearGradient colors={['transparent', 'rgba(255,255,255,0.08)', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </View>
    </Reanimated.View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MacroBar
════════════════════════════════════════════════════════════════════════════ */
function MacroBar({ protein, carbs, fat }) {
  const total = protein + carbs + fat || 1;
  const pC = Math.round((carbs / total) * 100);
  const pP = Math.round((protein / total) * 100);
  const pF = Math.max(0, 100 - pC - pP);
  return (
    <View>
      <View style={S.macroBarTrack}>
        <View style={[S.macroBarSegment, { width: `${pC}%`, backgroundColor: '#f59e0b' }]} />
        <View style={[S.macroBarSegment, { width: `${pP}%`, backgroundColor: COLORS.primary[500] }]} />
        <View style={[S.macroBarSegment, { width: `${pF}%`, backgroundColor: '#ec4899' }]} />
      </View>
      <View style={S.macroBarLegend}>
        {[
          ['#f59e0b', 'C', pC],
          [COLORS.primary[500], 'P', pP],
          ['#ec4899', 'F', pF],
        ].map(([color, l, pct]) => (
          <View key={l} style={S.macroLegendItem}>
            <View style={[S.macroLegendDot, { backgroundColor: color }]} />
            <Text style={S.macroLegendText}>
              {l} {pct}%
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   ProgressBar
════════════════════════════════════════════════════════════════════════════ */
function ProgressBar({ pct, fontMedium }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: pct, duration: 250, useNativeDriver: false }).start();
  }, [pct]);
  const width = anim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  return (
    <View style={S.progressWrap}>
      <View style={S.progressTrack}>
        <Animated.View style={[S.progressFill, { width }]} />
      </View>
      <Text style={[S.progressLabel, { fontFamily: fontMedium }]}>{pct}%</Text>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   BottomSheet
════════════════════════════════════════════════════════════════════════════ */
function BottomSheet({ visible, options, value, onSelect, onClose, title, fontMedium, fontBold }) {
  const { isRTL } = useTranslation();
  const slide = useRef(new Animated.Value(400)).current;
  useHideFloatingBar(visible);
  useEffect(() => {
    if (visible) {
      Animated.spring(slide, { toValue: 0, tension: 65, friction: 11, useNativeDriver: true }).start();
    } else {
      Animated.timing(slide, { toValue: 400, duration: 220, useNativeDriver: true }).start();
    }
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType='none' onRequestClose={onClose}>
      <View style={S.sheetOverlay}>
        <TouchableOpacity style={StyleSheet.absoluteFillObject} onPress={onClose} activeOpacity={1} />
        <Animated.View style={[S.sheetCard, { transform: [{ translateY: slide }] }]}>
          <View style={S.sheetHandle} />
          <View style={[S.sheetHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Text style={[S.sheetTitle, { fontFamily: fontBold, textAlign: isRTL ? 'right' : 'left' }]}>{title}</Text>
            <TouchableOpacity style={S.sheetClose} onPress={onClose}>
              <X size={14} color='#64748b' strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
          {/* maxHeight (not flex:1) — pickers are often short; avoid a tall empty sheet */}
          <ScrollView style={{ maxHeight: SCREEN_H * 0.55 }} showsVerticalScrollIndicator={false} nestedScrollEnabled>
            {options.map(opt => {
              const isActive = opt.id === value;
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onSelect(opt.id);
                    onClose();
                  }}
                  style={[S.sheetOption, { flexDirection: isRTL ? 'row-reverse' : 'row' }, isActive && S.sheetOptionActive]}>
                  <Text style={[S.sheetOptionText, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }, isActive && S.sheetOptionTextActive]} numberOfLines={2}>
                    {opt.label}
                  </Text>
                  {isActive && <CheckCircle2 size={17} color={COLORS.primary[500]} strokeWidth={2} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   FoodSearchModal
════════════════════════════════════════════════════════════════════════════ */
function FoodSearchModal({ visible, foods, onPick, onClose, isRTL, fontMedium, fontBold, t }) {
  const [query, setQuery] = useState('');
  useHideFloatingBar(visible);
  const norm = s => (s || '').toLowerCase().trim();

  const results = useMemo(() => {
    const q = norm(query);
    if (!q) return [];
    return foods.filter(f => norm(f.name).includes(q) || norm(f.name_en).includes(q)).slice(0, 40);
  }, [foods, query]);

  const labelOf = f => (isRTL ? f.name || f.name_en : f.name_en || f.name);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType='slide' onRequestClose={handleClose}>
      <View style={S.sheetOverlay}>
        <View style={[S.sheetCard, { maxHeight: '88%', height: '88%' }]}>
          <View style={S.sheetHandle} />
          <View style={[S.sheetHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row',  alignItems: 'center', gap: SPACING[2] }}>
              <Search size={16} color={COLORS.primary[500]} strokeWidth={2} />
              <Text style={[S.sheetTitle, { fontFamily: fontBold, textAlign: isRTL ? 'right' : 'left' }]}>{t('Calculator.searchFood')}</Text>
            </View>
            <TouchableOpacity style={S.sheetClose} onPress={handleClose}>
              <X size={14} color='#64748b' strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
          <View style={[S.searchInputWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Search size={15} color='#94a3b8' strokeWidth={2} />
            <TextInput style={[S.searchInput, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }]} placeholder={t('Calculator.foodNamePlaceholder')} placeholderTextColor='#94a3b8' value={query} onChangeText={setQuery} autoFocus />
            {query ? (
              <TouchableOpacity onPress={() => setQuery('')}>
                <X size={14} color='#94a3b8' strokeWidth={2} />
              </TouchableOpacity>
            ) : null}
          </View>
          {!query ? (
            <View style={S.searchEmpty}>
              <Search size={36} color='#cbd5e1' strokeWidth={1.5} />
              <Text style={[S.searchEmptyText, { fontFamily: fontMedium }]}>{t('Calculator.typeToSearch')}</Text>
            </View>
          ) : results.length === 0 ? (
            <View style={S.searchEmpty}>
              <UtensilsCrossed size={36} color='#cbd5e1' strokeWidth={1.5} />
              <Text style={[S.searchEmptyText, { fontFamily: fontMedium }]}>{t('Calculator.noResults')}</Text>
            </View>
          ) : (
            <FlatList
              style={{ flex: 1 }}
              data={results}
              keyExtractor={item => item.id}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps='handled'
              nestedScrollEnabled
              ItemSeparatorComponent={() => <View style={S.listSep} />}
              renderItem={({ item: f }) => (
                <TouchableOpacity
                  onPress={() => {
                    onPick(f);
                    handleClose();
                  }}
                  style={[S.foodResultRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                  activeOpacity={0.75}>
                  <View style={S.foodResultIcon}>
                    <Leaf size={13} color={COLORS.primary[500]} strokeWidth={2} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[S.foodResultName, { fontFamily: fontBold, textAlign: isRTL ? 'right' : 'left' }]} numberOfLines={1}>
                      {labelOf(f)}
                    </Text>
                    <Text style={[S.foodResultMeta, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }]}>
                      {f.per}
                      {f.unit} · {f.kcal} kcal · P{f.p}g C{f.c}g F{f.f}g
                    </Text>
                  </View>
                  <ChevronDown size={14} color='#cbd5e1' strokeWidth={2} style={{ transform: [{ rotate: isRTL ? '90deg' : '-90deg' }] }} />
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const INPUT_INSET = neuInsetStyle('#e4eaf3', RADIUS.lg);
const DROPDOWN_RAISED = neuRaisedStyle(NEU_BG, 0.75, RADIUS.lg);

const FieldRow = React.memo(function FieldRow({ label, value, onChangeText, keyboardType = 'numeric', placeholder = '—', fontMedium, fontBold, isRTL, icon: Icon }) {
  const [focused, setFocused] = useState(false);
  const dir = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';

  return (
    <View style={[S.fieldWrap, { flex: 1 }]}>
      <Text style={[S.fieldLabel, { fontFamily: fontBold, textAlign: align }]}>{label}</Text>
      {/* Stable inset shell — never swap elevation on focus (Android focus loop). */}
      <View
        style={[
          S.fieldInputShell,
          INPUT_INSET,
          { flexDirection: dir },
          focused && S.fieldInputFocusedBorder,
        ]}>
        {Icon ? (
          <View style={{ marginEnd: isRTL ? 0 : 6, marginStart: isRTL ? 6 : 0 }}>
            <Icon size={13} color={focused ? COLORS.primary[500] : '#94a3b8'} strokeWidth={2} />
          </View>
        ) : null}
        <TextInput
          style={[S.fieldInput, { fontFamily: fontMedium, flex: 1, textAlign: align }]}
          value={value == null ? '' : String(value)}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          placeholder={placeholder}
          placeholderTextColor='#cbd5e1'
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          blurOnSubmit={false}
          returnKeyType='next'
        />
      </View>
    </View>
  );
});

function SelectRow({ label, value, options, onSelect, fontMedium, fontBold, isRTL, icon: Icon }) {
  const [open, setOpen] = useState(false);
  const selected = options.find(o => o.id === value);
  const dir = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={S.fieldWrap}>
      <Text style={[S.fieldLabel, { fontFamily: fontBold, textAlign: align }]}>{label}</Text>
      {/* Raised shell — visually different from inset text inputs. */}
      <TouchableOpacity
        style={[S.fieldInputShell, DROPDOWN_RAISED, { flexDirection: dir }, open && S.fieldInputFocusedBorder]}
        onPress={() => {
          Haptics.selectionAsync();
          setOpen(true);
        }}
        activeOpacity={0.8}>
        {Icon ? (
          <View style={{ marginEnd: isRTL ? 0 : 6, marginStart: isRTL ? 6 : 0 }}>
            <Icon size={13} color={selected ? COLORS.primary[500] : '#94a3b8'} strokeWidth={2} />
          </View>
        ) : null}
        <Text style={[S.selectText, { fontFamily: fontMedium, flex: 1, textAlign: align }, selected ? S.selectTextFilled : S.selectTextEmpty]} numberOfLines={1}>
          {selected?.label || (isRTL ? 'اختر...' : 'Select...')}
        </Text>
        <ChevronDown size={14} color='#94a3b8' strokeWidth={2} />
      </TouchableOpacity>
      <BottomSheet visible={open} options={options} value={value} onSelect={onSelect} onClose={() => setOpen(false)} title={label} fontMedium={fontMedium} fontBold={fontBold} />
    </View>
  );
}

function SectionCard({ title, subtitle, icon: Icon, iconColor = COLORS.primary[600], children, isRTL, fontBold }) {
  return (
    <View style={softCardShell}>
      <SoftCardHeader icon={Icon} title={title} subtitle={subtitle} accent={iconColor} isRTL={isRTL} fontBold={fontBold} />
      <View style={S.sectionBody}>{children}</View>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MacroChip
════════════════════════════════════════════════════════════════════════════ */
function MacroChip({ value, label, color, fontMedium, fontBold }) {
  return (
    <View style={[S.macroChip, { borderColor: `${color}30`, backgroundColor: `${color}0d` }]}>
      <Text style={[S.macroChipValue, { fontFamily: fontBold, color }]}>{value}</Text>
      <View style={[S.macroChipDivider, { backgroundColor: `${color}40` }]} />
      <Text style={[S.macroChipLabel, { fontFamily: fontMedium, color }]}>{label}</Text>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MealItemRow
════════════════════════════════════════════════════════════════════════════ */
function MealItemRow({ item, food, onUpdateQty, onRemove, isRTL, fontMedium, fontBold }) {
  const qty = toNum(item.qty, 0);
  const factor = food.per > 0 ? qty / food.per : 0;
  const label = isRTL ? food.name || food.name_en : food.name_en || food.name;
  const unitLabel = food.unit === 'piece' ? (isRTL ? 'عدد' : 'pcs') : food.unit;
  const step = food.unit === 'piece' ? 1 : 10;

  return (
    <View style={S.mealItemRow}>
      <View style={[S.mealItemHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={S.mealItemIconWrap}>
          <Leaf size={13} color={COLORS.primary[500]} strokeWidth={2} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[S.mealItemName, { fontFamily: fontBold, textAlign: isRTL ? 'right' : 'left' }]} numberOfLines={1}>
            {label}
          </Text>
          <Text style={[S.mealItemMeta, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }]}>
            {food.per}
            {unitLabel} · {food.kcal} kcal
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onRemove(item.id);
          }}
          style={S.mealItemRemove}>
          <Trash2 size={13} color='#ef4444' strokeWidth={2.2} />
        </TouchableOpacity>
      </View>

      <View style={[S.mealItemFooter, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={S.stepperWrap}>
          <TouchableOpacity
            style={S.stepperBtn}
            onPress={() => {
              Haptics.selectionAsync();
              onUpdateQty(item.id, Math.max(0, qty - step));
            }}>
            <Minus size={13} color={COLORS.primary[600]} strokeWidth={2.5} />
          </TouchableOpacity>
          <TextInput style={[S.stepperInput, { fontFamily: fontBold }]} value={String(item.qty ?? '')} onChangeText={v => onUpdateQty(item.id, clamp(toNum(v, 0), 0, 100000))} keyboardType='numeric' textAlign='center' />
          <TouchableOpacity
            style={[S.stepperBtn, S.stepperBtnPlus, { backgroundColor: COLORS.primary[600] }]}
            onPress={() => {
              Haptics.selectionAsync();
              onUpdateQty(item.id, qty + step);
            }}>
            <Plus size={13} color='#fff' strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        <View style={[S.mealItemMacros, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {[
            [round(food.kcal * factor), 'kcal', '#f97316'],
            [round(food.p * factor, 1) + 'g', 'P', COLORS.primary[500]],
            [round(food.c * factor, 1) + 'g', 'C', '#f59e0b'],
            [round(food.f * factor, 1) + 'g', 'F', '#ec4899'],
          ].map(([v, l, color]) => (
            <View key={l} style={[S.miniChip, { backgroundColor: `${color}10`, borderColor: `${color}25` }]}>
              <Text style={[S.miniChipVal, { color, fontFamily: fontBold }]}>{v}</Text>
              <Text style={[S.miniChipLbl, { color, fontFamily: fontMedium }]}>{l}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   SexToggle — pill toggle matching RecipesScreen filter pills
════════════════════════════════════════════════════════════════════════════ */
function SexToggle({ value, onChange, isRTL, fontBold, t }) {
  const options = [
    { id: 'male', label: t('Calculator.male') },
    { id: 'female', label: t('Calculator.female') },
  ];
  return (
    <View style={[S.sexToggleWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {options.map(opt => {
        const isActive = opt.id === value;
        return (
          <TouchableOpacity
            key={opt.id}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(opt.id);
            }}
            style={[
              S.sexToggleBtn,
              { flexDirection: isRTL ? 'row-reverse' : 'row' },
              isActive
                ? {
                    backgroundColor: COLORS.primary[600],
                    borderRadius: RADIUS.lg,
                    margin: 3,
                    ...neuRaisedStyle(COLORS.primary[600], 0.7, RADIUS.lg),
                  }
                : null,
            ]}
            activeOpacity={0.85}>
            <User size={13} color={isActive ? '#fff' : '#64748b'} strokeWidth={2} />
            <Text style={[S.sexToggleTxt, { fontFamily: fontBold, color: isActive ? '#fff' : '#64748b' }]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   Main Screen
════════════════════════════════════════════════════════════════════════════ */
export default function CalculatorScreen() {
  const insets = useSafeAreaInsets();
  const { t, isRTL, locale } = useTranslation();

  const fontBlack = getFont('black', isRTL);
  const fontBold = getFont('bold', isRTL);
  const fontMedium = getFont('medium', isRTL);

  /* ── profile state ── */
  const [sex, setSex] = useState('male');
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [activity, setActivity] = useState('');
  const [goal, setGoal] = useState('');
  const [validationMsg, setValidationMsg] = useState('');

  /* ── meal state ── */
  const [mealItems, setMealItems] = useState([]);
  const [selectedFood, setSelectedFood] = useState(null);
  const [qty, setQty] = useState('');
  const [foodSearchOpen, setFoodSearchOpen] = useState(false);

  /* ── ui state ── */
  const [generating, setGenerating] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeTab, setActiveTab] = useState('profile');

  /* ── header animation ── */
  const headerAnim = useRef(new Animated.Value(0)).current;
  const headerSlide = useRef(new Animated.Value(-10)).current;

  useEffect(() => {
    Animated.parallel([Animated.timing(headerAnim, { toValue: 1, duration: 380, useNativeDriver: true }), Animated.timing(headerSlide, { toValue: 0, duration: 380, useNativeDriver: true })]).start();
  }, []);

  /* ── persistence ── */
  useEffect(() => {
    (async () => {
      try {
        const prof = JSON.parse((await AsyncStorage.getItem(LS.PROFILE)) || 'null');
        if (prof) {
          setSex(prof.sex ?? 'male');
          setAge(prof.age ?? '');
          setHeight(prof.height ?? '');
          setWeight(prof.weight ?? '');
          setBodyFat(prof.bodyFat ?? '');
          setActivity(prof.activity ?? '');
          setGoal(prof.goal ?? '');
        }
        const meal = JSON.parse((await AsyncStorage.getItem(LS.MEAL)) || 'null');
        if (Array.isArray(meal)) setMealItems(meal);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(LS.PROFILE, JSON.stringify({ sex, age, height, weight, bodyFat, activity, goal })).catch(() => {});
  }, [sex, age, height, weight, bodyFat, activity, goal]);

  useEffect(() => {
    AsyncStorage.setItem(LS.MEAL, JSON.stringify(mealItems)).catch(() => {});
  }, [mealItems]);

  /* ── computed ── */
  const ageN = toNum(age, 0);
  const heightN = toNum(height, 0);
  const weightN = toNum(weight, 0);
  const bodyFatN = clamp(toNum(bodyFat, 0), 0, 70);
  const actMult = activity ? parseFloat(activity) : 0;
  const goalPct = goal ? parseFloat(goal) / 100 : 0;

  const leanMass = useMemo(() => {
    if (!weightN) return 0;
    if (!bodyFatN) return weightN;
    return weightN * (1 - bodyFatN / 100);
  }, [weightN, bodyFatN]);

  const bmr = useMemo(() => bmrMifflin({ sex, weightKg: weightN, heightCm: heightN, age: ageN }), [sex, weightN, heightN, ageN]);
  const tdee = useMemo(() => (bmr && actMult ? bmr * actMult : 0), [bmr, actMult]);
  const target = useMemo(() => (tdee ? tdee * (1 + goalPct) : 0), [tdee, goalPct]);

  const proteinG = useMemo(() => {
    const base = leanMass || weightN;
    return base ? clamp(2.2 * base, 80, 250) : 0;
  }, [leanMass, weightN]);

  const fatG = useMemo(() => {
    const base = leanMass || weightN;
    return base ? clamp(0.9 * base, 40, 140) : 0;
  }, [leanMass, weightN]);

  const carbsG = useMemo(() => {
    if (!target) return 0;
    return Math.max(0, (target - proteinG * 4 - fatG * 9) / 4);
  }, [target, proteinG, fatG]);

  /* ── options ── */
  const activityOptions = ACTIVITY.map(a => ({ id: a.id, label: isRTL ? a.ar : a.en }));

  const goalOptions = GOALS.map(g => {
    const kg = Math.abs(goalKgPerMonth(tdee, g.id)).toFixed(2);
    const isCut = parseFloat(g.id) < 0;
    const isBulk = parseFloat(g.id) > 0;
    const suffix = isCut ? (isRTL ? ` → نقص ≈ ${kg} كجم/شهر` : ` → ≈${kg} kg/mo loss`) : isBulk ? (isRTL ? ` → زيادة ≈ ${kg} كجم/شهر` : ` → ≈${kg} kg/mo gain`) : isRTL ? ' → بدون تغيير' : ' → no change';
    return { id: g.id, label: (isRTL ? g.ar : g.en) + suffix };
  });

  /* ── meal helpers ── */
  const findFood = id => DEFAULT_FOODS.find(f => f.id === id);
  const labelOf = f => (isRTL ? f.name || f.name_en : f.name_en || f.name);
  const qtyN = toNum(qty, 0);

  const quickTotals = useMemo(() => {
    if (!selectedFood || !qtyN) return { kcal: 0, p: 0, c: 0, f: 0 };
    const factor = qtyN / selectedFood.per;
    return {
      kcal: round(selectedFood.kcal * factor),
      p: round(selectedFood.p * factor, 1),
      c: round(selectedFood.c * factor, 1),
      f: round(selectedFood.f * factor, 1),
    };
  }, [selectedFood, qtyN]);

  const mealTotals = useMemo(() => {
    let kcal = 0,
      p = 0,
      c = 0,
      f = 0;
    for (const it of mealItems) {
      const food = findFood(it.id);
      const q = toNum(it.qty, 0);
      if (!food || !q) continue;
      const factor = q / food.per;
      kcal += food.kcal * factor;
      p += food.p * factor;
      c += food.c * factor;
      f += food.f * factor;
    }
    return { kcal: round(kcal), p: round(p, 1), c: round(c, 1), f: round(f, 1) };
  }, [mealItems]);

  const addItem = () => {
    if (!selectedFood || qtyN <= 0) return;
    const exists = mealItems.find(m => m.id === selectedFood.id);
    if (exists) {
      setMealItems(prev => prev.map(m => (m.id === selectedFood.id ? { ...m, qty: toNum(m.qty, 0) + qtyN } : m)));
    } else {
      setMealItems(prev => [...prev, { id: selectedFood.id, qty: qtyN }]);
    }
    setQty('');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const updateQty = (id, newQty) => setMealItems(prev => prev.map(m => (m.id === id ? { ...m, qty: clamp(toNum(newQty, 0), 0, 100000) } : m)));
  const removeItem = id => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setMealItems(prev => prev.filter(m => m.id !== id));
  };

  const generateSummary = () => {
    setValidationMsg('');

    const missing = [];
    if (!ageN) missing.push(t('Calculator.age'));
    if (!heightN) missing.push(t('Calculator.height'));
    if (!weightN) missing.push(t('Calculator.weight'));
    if (!activity) missing.push(t('Calculator.activity'));
    if (!goal) missing.push(t('Calculator.goal'));

    if (missing.length > 0) {
      setValidationMsg(isRTL ? `يرجى إدخال: ${missing.join('، ')}` : `Please fill in: ${missing.join(', ')}`);
      return;
    }

    setShowSummary(false);
    setGenerating(true);
    setProgress(0);
    const steps = [12, 35, 62, 84, 100];
    let i = 0;
    const tick = () => {
      setProgress(steps[i]);
      i++;
      if (i < steps.length) setTimeout(tick, 220);
      else {
        setGenerating(false);
        setShowSummary(true);
      }
    };
    setTimeout(tick, 160);
  };

  // 5. Update resetAll to clear the message
  const resetAll = () => {
    setSex('male');
    setAge('');
    setHeight('');
    setWeight('');
    setBodyFat('');
    setActivity('');
    setGoal('');
    setMealItems([]);
    setSelectedFood(null);
    setQty('');
    setShowSummary(false);
    setGenerating(false);
    setProgress(0);
    setValidationMsg(''); // ← add this line
  };

  /* ── render ── */
  const calcTabs = [
    { key: 'profile', label: t('Calculator.tabProfile') },
    {
      key: 'meal',
      label: mealItems.length > 0 ? `${t('Calculator.tabMeal')} (${mealItems.length})` : t('Calculator.tabMeal'),
    },
  ];

  return (
    <SafeAreaView style={S.screen} edges={[]}>
      <ScrollView style={S.scrollView} contentContainerStyle={{ paddingBottom: insets.bottom + SPACING[10] }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps='handled' keyboardDismissMode='on-drag'>
        {/* ── Header — same chrome as Profile / Workouts ── */}
        <Animated.View style={[{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: COLORS.primary[900], shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }, { opacity: headerAnim, transform: [{ translateY: headerSlide }] }]}>
          <LinearGradient
            colors={[COLORS.gradient.from, COLORS.primary[700], '#1a3fbf']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: RADIUS['2xl'],
              overflow: 'hidden',
              borderWidth: 1.5,
              borderTopColor: 'rgba(255,255,255,0.38)',
              borderStartColor: 'rgba(255,255,255,0.28)',
              borderBottomColor: 'rgba(15,34,128,0.45)',
              borderEndColor: 'rgba(15,34,128,0.35)',
              paddingBottom: SPACING[3],
            }}>
            <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -40, start: -80, backgroundColor: 'rgba(255,255,255,0.06)' }} />
            <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -40, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
            <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

            <View
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                padding: SPACING[4],
                paddingBottom: SPACING[2],
                gap: SPACING[3],
              }}>
              <Reanimated.View
                entering={ZoomIn.delay(40).duration(320)}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(255,255,255,0.18)',
                  borderWidth: 1.3,
                  borderTopColor: 'rgba(255,255,255,0.45)',
                  borderStartColor: 'rgba(255,255,255,0.35)',
                  borderBottomColor: 'rgba(15,48,120,0.35)',
                  borderEndColor: 'rgba(15,48,120,0.25)',
                  shadowColor: COLORS.primary[900],
                  shadowOpacity: 0.35,
                  shadowRadius: 6,
                  shadowOffset: { width: 2, height: 3 },
                  elevation: 5,
                  flexShrink: 0,
                }}>
                <Calculator size={20} color='#fff' strokeWidth={2} />
              </Reanimated.View>

              <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: fontBlack,
                    fontSize: 20,
                    color: '#fff',
                    lineHeight: 24,
                    letterSpacing: -0.3,
                    textAlign: isRTL ? 'right' : 'left',
                  }}
                  numberOfLines={1}>
                  {t('Calculator.title')}
                </Text>
                <Text
                  style={{
                    fontFamily: fontMedium,
                    fontSize: 10,
                    color: 'rgba(255,255,255,0.55)',
                    marginTop: 2,
                    textAlign: isRTL ? 'right' : 'left',
                  }}
                  numberOfLines={1}>
                  {t('Calculator.subtitle')}
                </Text>
              </Reanimated.View>

              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  resetAll();
                }}
                activeOpacity={0.85}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: RADIUS.lg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  borderWidth: 1.3,
                  borderTopColor: 'rgba(255,255,255,0.45)',
                  borderStartColor: 'rgba(255,255,255,0.35)',
                  borderBottomColor: 'rgba(15,48,120,0.35)',
                  borderEndColor: 'rgba(15,48,120,0.25)',
                  shadowColor: COLORS.primary[900],
                  shadowOpacity: 0.35,
                  shadowRadius: 6,
                  shadowOffset: { width: 2, height: 3 },
                  elevation: 5,
                  flexShrink: 0,
                }}>
                <RefreshCw size={18} color='#fff' strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[2], backgroundColor: 'rgba(255,255,255,0.18)' }} />

            <View style={{ paddingHorizontal: SPACING[4] }}>
              <DayTabs
                tabs={calcTabs}
                active={activeTab}
                onChange={key => {
                  Haptics.selectionAsync();
                  setActiveTab(key);
                }}
                isRTL={isRTL}
                tone='onPrimary'
              />
            </View>
          </LinearGradient>
        </Animated.View>

        {/* ── Content ── */}
        <View style={S.scrollContent}>
          {/* ══ Profile Tab ══ */}
          {activeTab === 'profile' && (
            <View style={{ gap: SPACING[4] }}>
              <SectionCard title={t('Calculator.bodyData')} subtitle={t('Calculator.bodyDataSub')} icon={Scale} iconColor={COLORS.primary[500]} isRTL={isRTL} fontBold={fontBold}>
                {/* Sex toggle */}
                <View style={S.fieldWrap}>
                  <Text style={[S.fieldLabel, { fontFamily: fontBold, textAlign: isRTL ? 'right' : 'left' }]}>{t('Calculator.sex')}</Text>
                  <SexToggle value={sex} onChange={setSex} isRTL={isRTL} fontBold={fontBold} t={t} />
                </View>

                {/* Age + Height */}
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[3] }}>
                  <FieldRow label={t('Calculator.age')} value={age} onChangeText={setAge} fontMedium={fontMedium} fontBold={fontBold} isRTL={isRTL} icon={User} />
                  <FieldRow label={t('Calculator.height')} value={height} onChangeText={setHeight} fontMedium={fontMedium} fontBold={fontBold} isRTL={isRTL} icon={TrendingUp} />
                </View>

                {/* Weight + Body Fat */}
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[3] }}>
                  <FieldRow label={t('Calculator.weight')} value={weight} onChangeText={setWeight} fontMedium={fontMedium} fontBold={fontBold} isRTL={isRTL} icon={Scale} />
                  <FieldRow label={t('Calculator.bodyFat')} value={bodyFat} onChangeText={setBodyFat} fontMedium={fontMedium} fontBold={fontBold} isRTL={isRTL} icon={BarChart3} />
                </View>

                <SelectRow label={t('Calculator.activity')} value={activity} options={activityOptions} onSelect={setActivity} fontMedium={fontMedium} fontBold={fontBold} isRTL={isRTL} icon={Dumbbell} />
                <SelectRow label={t('Calculator.goal')} value={goal} options={goalOptions} onSelect={setGoal} fontMedium={fontMedium} fontBold={fontBold} isRTL={isRTL} icon={Target} />

                {validationMsg ? (
                  <View style={[S.validationBox, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Info size={13} color='#dc2626' strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
                    <Text style={[S.validationText, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }]}>{validationMsg}</Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  style={[S.calculateBtn, { flexDirection: isRTL ? 'row-reverse' : 'row', backgroundColor: COLORS.primary[600] }]}
                  onPress={() => {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    generateSummary();
                  }}
                  activeOpacity={0.85}>
                  <Calculator size={16} color='#fff' strokeWidth={2.2} />
                  <Text style={[S.calculateBtnText, { fontFamily: fontBold }]}>{t('Calculator.calculate')}</Text>
                </TouchableOpacity>
                {generating && (
                  <View style={{ marginTop: SPACING[2] }}>
                    <ProgressBar pct={progress} fontMedium={fontMedium} />
                  </View>
                )}
              </SectionCard>

              {/* ── Summary ── */}
              {showSummary && (
                <View style={{ gap: SPACING[3] }}>
                  {/* Target banner — soft card, no gradient fill */}
                  <View style={[softCardShell, { padding: SPACING[5], paddingVertical: SPACING[4] }]}>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
                        <View
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: RADIUS.lg,
                            backgroundColor: `${COLORS.primary[600]}14`,
                            borderWidth: 1,
                            borderColor: `${COLORS.primary[600]}28`,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <Flame size={20} color={COLORS.primary[600]} strokeWidth={2} />
                        </View>
                        <Text style={{ fontSize: 13, color: '#64748b', fontFamily: fontMedium }}>{t('Calculator.dailyTarget')}</Text>
                      </View>
                      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 4 }}>
                        <Text style={{ fontSize: 36, color: COLORS.primary[700], letterSpacing: -1.5, fontFamily: fontBlack }}>{Math.round(target || 0)}</Text>
                        <View style={{ alignItems: isRTL ? 'flex-start' : 'flex-end', paddingBottom: 4 }}>
                          <Text style={{ fontSize: 14, color: COLORS.primary[600], fontFamily: fontBold }}>kcal</Text>
                          <Text style={{ fontSize: 11, color: '#94a3b8', fontFamily: fontMedium }}>/ {t('Calculator.day')}</Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* Macros */}
                  <SectionCard title={t('Calculator.macros')} subtitle={t('Calculator.macrosSub')} icon={BarChart3} iconColor='#10b981' isRTL={isRTL} fontBold={fontBold}>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[2] }}>
                      <MacroChip value={`${Math.round(proteinG || 0)}g`} label={t('Calculator.protein')} color={COLORS.primary[500]} fontMedium={fontMedium} fontBold={fontBold} />
                      <MacroChip value={`${Math.round(carbsG || 0)}g`} label={t('Calculator.carbs')} color='#f59e0b' fontMedium={fontMedium} fontBold={fontBold} />
                      <MacroChip value={`${Math.round(fatG || 0)}g`} label={t('Calculator.fat')} color='#ec4899' fontMedium={fontMedium} fontBold={fontBold} />
                    </View>
                    <MacroBar protein={proteinG} carbs={carbsG} fat={fatG} />
                  </SectionCard>

                  {/* Details */}
                  <SectionCard title={t('Calculator.details')} subtitle='' icon={Info} iconColor='#f97316' isRTL={isRTL} fontBold={fontBold}>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[2] }}>
                      {[
                        [t('Calculator.bmr'), `${Math.round(bmr || 0)} kcal`, Flame, '#f97316'],
                        [t('Calculator.tdee'), `${Math.round(tdee || 0)} kcal`, Zap, '#8b5cf6'],
                      ].map(([l, v, Icon, c]) => (
                        <View key={l} style={[S.detailCard, { flex: 1 }]}>
                          <Icon size={14} color={c} strokeWidth={2} />
                          <Text style={[S.detailCardValue, { fontFamily: fontBold }]}>{v}</Text>
                          <Text style={[S.detailCardLabel, { fontFamily: fontMedium }]}>{l}</Text>
                        </View>
                      ))}
                    </View>

                    {(leanMass > 0 || bodyFatN > 0) && (
                      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[2] }}>
                        {[
                          [t('Calculator.bodyFatLabel'), bodyFat ? `${round(bodyFatN, 1)}%` : '—', BarChart3, '#ec4899'],
                          [t('Calculator.leanMass'), leanMass ? `${round(leanMass, 1)} kg` : '—', Scale, '#10b981'],
                        ].map(([l, v, Icon, c]) => (
                          <View key={l} style={[S.detailCard, { flex: 1 }]}>
                            <Icon size={14} color={c} strokeWidth={2} />
                            <Text style={[S.detailCardValue, { fontFamily: fontBold }]}>{v}</Text>
                            <Text style={[S.detailCardLabel, { fontFamily: fontMedium }]}>{l}</Text>
                          </View>
                        ))}
                      </View>
                    )}

                    <View style={[S.tipBox, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                      <Info size={13} color='#d97706' strokeWidth={2} style={{ flexShrink: 0, marginTop: 1 }} />
                      <Text style={[S.tipText, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }]}>{t('Calculator.tip')}</Text>
                    </View>
                  </SectionCard>
                </View>
              )}
            </View>
          )}

          {/* ══ Meal Tab ══ */}
          {activeTab === 'meal' && (
            <View style={{ gap: SPACING[4] }}>
              <SectionCard title={t('Calculator.addFood')} subtitle={t('Calculator.addFoodSub')} icon={Search} iconColor='#10b981' isRTL={isRTL} fontBold={fontBold}>
                {/* Food search trigger */}
                <TouchableOpacity
                  style={{
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    gap: SPACING[2],
                    height: 46,
                    paddingHorizontal: SPACING[3],
                    ...neuRaisedStyle(NEU_BG, 0.65, RADIUS.lg),
                  }}
                  onPress={() => setFoodSearchOpen(true)}
                  activeOpacity={0.8}>
                  <Search size={15} color={selectedFood ? COLORS.primary[500] : '#94a3b8'} strokeWidth={2} />
                  <Text style={[S.foodSearchTriggerText, { fontFamily: fontMedium, flex: 1, textAlign: isRTL ? 'right' : 'left' }, selectedFood ? S.foodSearchTriggerFilled : {}]} numberOfLines={1}>
                    {selectedFood ? labelOf(selectedFood) : t('Calculator.searchFoodPlaceholder')}
                  </Text>
                  {selectedFood ? (
                    <TouchableOpacity
                      onPress={() => {
                        setSelectedFood(null);
                        setQty('');
                      }}
                      hitSlop={{ top: 8, bottom: 8, start: 8, end: 8 }}>
                      <X size={14} color='#94a3b8' strokeWidth={2} />
                    </TouchableOpacity>
                  ) : (
                    <ChevronDown size={14} color='#94a3b8' strokeWidth={2} />
                  )}
                </TouchableOpacity>

                {selectedFood ? (
                  <View style={S.selectedFoodCard}>
                    {/* Quick macros */}
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[2], marginBottom: SPACING[3] }}>
                      {[
                        [quickTotals.kcal, 'kcal', '#f97316'],
                        [`${quickTotals.p}g`, t('Calculator.proteinShort'), COLORS.primary[500]],
                        [`${quickTotals.c}g`, t('Calculator.carbsShort'), '#f59e0b'],
                        [`${quickTotals.f}g`, t('Calculator.fatShort'), '#ec4899'],
                      ].map(([v, l, color]) => (
                        <View key={l} style={[S.selectedFoodChip, { flex: 1, borderColor: `${color}30`, backgroundColor: `${color}0d` }]}>
                          <Text style={[S.selectedFoodChipVal, { fontFamily: fontBold, color }]}>{v}</Text>
                          <Text style={[S.selectedFoodChipLbl, { fontFamily: fontMedium, color }]}>{l}</Text>
                        </View>
                      ))}
                    </View>
                    {/* Qty + Add */}
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[2] }}>
                      <View style={{ flex: 1 }}>
                        <TextInput
                          style={{
                            height: 46,
                            paddingHorizontal: SPACING[3],
                            fontSize: 14,
                            color: '#1e293b',
                            fontFamily: fontMedium,
                            textAlign: 'center',
                            ...neuInsetStyle(NEU_BG, RADIUS.lg),
                          }}
                          value={String(qty)}
                          onChangeText={setQty}
                          keyboardType='decimal-pad'
                          placeholder={`${t('Calculator.qty')} (${selectedFood.unit === 'piece' ? (isRTL ? 'عدد' : 'pcs') : selectedFood.unit})`}
                          placeholderTextColor='#94a3b8'
                        />
                      </View>
                      <TouchableOpacity
                        onPress={addItem}
                        disabled={!selectedFood || qtyN <= 0}
                        style={[
                          S.addFoodBtn,
                          {
                            flexDirection: isRTL ? 'row-reverse' : 'row',
                            backgroundColor: COLORS.primary[600],
                            ...neuRaisedStyle(COLORS.primary[600], 0.7, RADIUS.lg),
                          },
                          (!selectedFood || qtyN <= 0) && { opacity: 0.45 },
                        ]}
                        activeOpacity={0.85}>
                        <Plus size={15} color='#fff' strokeWidth={2.5} />
                        <Text style={[S.addFoodBtnText, { fontFamily: fontBold }]}>{t('Calculator.add')}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={S.emptyFoodHint}>
                    <UtensilsCrossed size={28} color='#cbd5e1' strokeWidth={1.5} />
                    <Text style={[S.emptyFoodHintText, { fontFamily: fontMedium }]}>{t('Calculator.searchFoodHint')}</Text>
                  </View>
                )}
              </SectionCard>

              {/* Meal list */}
              <SectionCard title={`${t('Calculator.meal')}${mealItems.length > 0 ? ` (${mealItems.length})` : ''}`} subtitle='' icon={UtensilsCrossed} iconColor={COLORS.primary[500]} isRTL={isRTL} fontBold={fontBold}>
                {mealItems.length > 0 && (
                  <TouchableOpacity
                    style={[S.clearBtn, { flexDirection: isRTL ? 'row-reverse' : 'row', position: 'absolute', top: -50, end: SPACING[3] }]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                      setMealItems([]);
                    }}>
                    <Trash2 size={12} color='#ef4444' strokeWidth={2.2} />
                    <Text style={[S.clearBtnText, { fontFamily: fontBold }]}>{t('Calculator.clearAll')}</Text>
                  </TouchableOpacity>
                )}

                {mealItems.length === 0 ? (
                  <View style={S.emptyMeal}>
                    <UtensilsCrossed size={36} color='#cbd5e1' strokeWidth={1.5} />
                    <Text style={[S.emptyMealTitle, { fontFamily: fontBold }]}>{t('Calculator.noFoods')}</Text>
                    <Text style={[S.emptyMealSub, { fontFamily: fontMedium }]}>{t('Calculator.noFoodsSub')}</Text>
                  </View>
                ) : (
                  <>
                    {mealItems.map(item => {
                      const food = findFood(item.id);
                      if (!food) return null;
                      return <MealItemRow key={item.id} item={item} food={food} onUpdateQty={updateQty} onRemove={removeItem} isRTL={isRTL} fontMedium={fontMedium} fontBold={fontBold} />;
                    })}

                    {/* Totals */}
                    <View style={[S.mealTotalsBox, { backgroundColor: COLORS.primary[50], overflow: 'hidden' }]}>
                      <Text style={[S.mealTotalsTitle, { fontFamily: fontBold, textAlign: isRTL ? 'right' : 'left' }]}>{t('Calculator.totals')}</Text>
                      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACING[2], marginBottom: SPACING[3] }}>
                        {[
                          [mealTotals.kcal, 'kcal', '#f97316'],
                          [`${mealTotals.p}g`, t('Calculator.protein'), COLORS.primary[500]],
                          [`${mealTotals.c}g`, t('Calculator.carbs'), '#f59e0b'],
                          [`${mealTotals.f}g`, t('Calculator.fat'), '#ec4899'],
                        ].map(([v, l, color]) => (
                          <View key={l} style={[S.totalChip, { flex: 1, borderColor: `${color}25` }]}>
                            <Text style={[S.totalChipVal, { fontFamily: fontBold, color }]}>{v}</Text>
                            <View style={[S.totalChipBar, { backgroundColor: color }]} />
                            <Text style={[S.totalChipLbl, { fontFamily: fontMedium }]}>{l}</Text>
                          </View>
                        ))}
                      </View>
                      <MacroBar protein={mealTotals.p} carbs={mealTotals.c} fat={mealTotals.f} />
                    </View>
                  </>
                )}
              </SectionCard>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Food search modal */}
      <FoodSearchModal
        visible={foodSearchOpen}
        foods={DEFAULT_FOODS}
        onPick={f => {
          setSelectedFood(f);
          if (f.unit === 'piece' && (!qty || qtyN <= 0)) setQty('1');
          setFoodSearchOpen(false);
        }}
        onClose={() => setFoodSearchOpen(false)}
        isRTL={isRTL}
        fontMedium={fontMedium}
        fontBold={fontBold}
        t={t}
      />
    </SafeAreaView>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   Styles
════════════════════════════════════════════════════════════════════════════ */
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: NEU_PAGE },
  // 8. Add these two styles to StyleSheet.create({}):
  validationBox: {
    gap: SPACING[2],
    alignItems: 'flex-start',
    backgroundColor: '#fef2f2',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#fecaca',
    padding: SPACING[3],
  },
  validationText: {
    fontSize: 12,
    color: '#dc2626',
    lineHeight: 18,
    flex: 1,
  },
  /* header */
  headerWrap: {
    margin: SPACING[4],
    marginBottom: SPACING[2],
    borderRadius: RADIUS['2xl'],
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    shadowColor: '#1e3a8a',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 12,
  },
  headerGradient: {
    borderRadius: RADIUS['2xl'],
  },
  headerOrb1: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    top: -140,
    start: -80,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  headerOrb2: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    bottom: -80,
    end: -60,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  headerTitleRow: {
    alignItems: 'center',
    paddingHorizontal: SPACING[4],
    paddingTop: SPACING[4],
    paddingBottom: SPACING[3],
    gap: SPACING[3],
  },
  headerIconWrap: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.3,
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
  },
  headerTitle: { fontSize: 20, color: '#fff', letterSpacing: -0.3, lineHeight: 24 },
  headerSubtitle: { fontSize: 10, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.28)',
    flexShrink: 0,
  },
  headerBtnText: { fontSize: 11, color: '#fff' },

  /* stat cards */
  statRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SPACING[4],
    paddingBottom: SPACING[4],
    marginTop: SPACING[1],
  },
  statCard: {
    flex: 1,
    borderRadius: RADIUS['2xl'],
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.11)',
  },
  statCardAccent: { height: 2.5 },
  statCardBody: { padding: SPACING[3], gap: 4 },
  statCardBottom: { height: 1 },
  statIconWrap: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: { fontSize: 22, color: '#fff', lineHeight: 24 },
  statLabelSmall: {
    fontSize: 7,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 3,
  },

  /* tabs */
  tabBar: {
    backgroundColor: NEU_BG,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING[2],
    paddingVertical: SPACING[3],
    position: 'relative',
    overflow: 'hidden',
  },
  tabActive: {},
  tabText: { fontSize: 12, color: '#94a3b8' },
  tabTextActive: { color: COLORS.primary[600] },
  tabIndicator: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    height: 2,
    backgroundColor: COLORS.primary[500],
  },
  tabBadge: {
    position: 'absolute',
    top: 8,
    end: 16,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.primary[500],
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: { fontSize: 9, color: '#fff' },

  /* scroll */
  scrollView: { flex: 1 },
  scrollContent: { padding: SPACING[4], gap: SPACING[4] },

  /* section card */
  sectionCard: {
    ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']),
  },
  sectionHeader: {
    alignItems: 'center',
    gap: SPACING[3],
    paddingHorizontal: SPACING[4],
    paddingVertical: SPACING[3],
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  sectionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  sectionTitle: { fontSize: 15, color: '#0f172a', fontWeight: '600' },
  sectionSubtitle: { fontSize: 13, color: '#94a3b8', marginTop: 1, fontWeight: '600' },
  sectionBody: { padding: SPACING[4], gap: SPACING[3] },

  /* sex toggle */
  sexToggleWrap: {
    overflow: 'hidden',
    ...neuInsetStyle(NEU_BG, RADIUS.xl),
  },
  sexToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
  },
  sexToggleTxt: { fontSize: 13 },

  /* fields — inputs = inset (pressed), dropdowns = raised (3D out) */
  fieldWrap: { gap: SPACING[1] + 2 },
  fieldLabel: { fontSize: 11, color: '#64748b', letterSpacing: 0.4 },
  fieldInputShell: {
    alignItems: 'center',
    height: 46,
    paddingHorizontal: SPACING[3],
  },
  fieldInputFocusedBorder: {
    borderColor: COLORS.primary[400],
  },
  fieldInputWrap: {
    alignItems: 'center',
    height: 46,
    paddingHorizontal: SPACING[3],
    ...neuInsetStyle(NEU_BG, RADIUS.lg),
  },
  fieldInputFocused: {
    borderColor: COLORS.primary[400],
  },
  fieldInput: { fontSize: 14, color: '#1e293b', height: '100%', paddingVertical: 0 },
  selectText: { fontSize: 14, marginEnd: 4 },
  selectTextFilled: { color: '#1e293b' },
  selectTextEmpty: { color: '#94a3b8' },

  /* calculate button */
  calculateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING[2],
    height: 50,
    borderRadius: RADIUS.xl,
    marginTop: SPACING[1],
    shadowColor: '#4338ca',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  calculateBtnText: { fontSize: 15, color: '#fff', letterSpacing: 0.2 },

  /* progress */
  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: SPACING[3] },
  progressTrack: {
    flex: 1,
    height: 6,
    backgroundColor: '#f1f5f9',
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.full,
  },
  progressLabel: { fontSize: 11, color: '#94a3b8', minWidth: 32, textAlign: 'right' },

  /* target banner */
  targetBanner: {
    borderRadius: RADIUS['2xl'],
    padding: SPACING[5],
    paddingVertical: SPACING[2],
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#4338ca',
    shadowOpacity: 0.3,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  targetBannerOrb: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    top: -80,
    end: -40,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  targetBannerLabel: { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginBottom: 4 },
  targetBannerValue: { fontSize: 44, color: '#fff', letterSpacing: -2 },
  targetBannerUnit: { fontSize: 18, color: '#fff', letterSpacing: -0.5 },
  targetBannerHint: { fontSize: 12, color: 'rgba(255,255,255,0.6)' },

  /* macro chip */
  macroChip: {
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING[3],
    alignItems: 'center',
    gap: 2,
  },
  macroChipValue: { fontSize: 18, letterSpacing: -0.5 },
  macroChipDivider: { width: 20, height: 2, borderRadius: 1, marginVertical: 2 },
  macroChipLabel: { fontSize: 9, letterSpacing: 0.5, opacity: 0.8 },

  /* macro bar */
  macroBarTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    gap: 2,
    marginTop: SPACING[2],
  },
  macroBarSegment: { height: '100%', borderRadius: RADIUS.full },
  macroBarLegend: { flexDirection: 'row', justifyContent: 'center', gap: SPACING[4], marginTop: SPACING[2] },
  macroLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  macroLegendDot: { width: 8, height: 8, borderRadius: 4 },
  macroLegendText: { fontSize: 10, color: '#64748b' },

  /* detail card */
  detailCard: {
    padding: SPACING[3],
    gap: 4,
    alignItems: 'flex-start',
    ...neuRaisedStyle(NEU_BG, 0.5, RADIUS.lg),
  },
  detailCardValue: { fontSize: 15, color: '#0f172a', marginTop: 2 },
  detailCardLabel: { fontSize: 10, color: '#94a3b8' },

  /* tip */
  tipBox: {
    gap: SPACING[2],
    alignItems: 'flex-start',
    backgroundColor: '#fffbeb',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#fef3c7',
    padding: SPACING[3],
  },
  tipText: { fontSize: 12, color: '#92400e', lineHeight: 18, flex: 1 },

  /* sheet */
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: NEU_BG,
    borderTopLeftRadius: RADIUS['3xl'],
    borderTopRightRadius: RADIUS['3xl'],
    maxHeight: '78%',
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
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e2e8f0',
    alignSelf: 'center',
    marginTop: SPACING[3],
    marginBottom: SPACING[1],
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING[5],
    paddingVertical: SPACING[3],
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  sheetTitle: { fontSize: 15, color: '#0f172a' },
  sheetClose: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.md,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING[5],
    paddingVertical: SPACING[4],
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  sheetOptionActive: { backgroundColor: '#eff6ff' },
  sheetOptionText: { fontSize: 13, color: '#475569', flex: 1, marginEnd: SPACING[2] },
  sheetOptionTextActive: { color: COLORS.primary[700] },

  /* food search */
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING[2],
    marginHorizontal: SPACING[4],
    marginVertical: SPACING[3],
    ...neuInsetStyle(NEU_BG, RADIUS.xl),
    paddingHorizontal: SPACING[3],
    height: 46,
  },
  searchInput: { flex: 1, height: 46, fontSize: 14, color: '#1e293b' },
  searchEmpty: { alignItems: 'center', paddingVertical: SPACING[12], gap: SPACING[3] },
  searchEmptyText: { fontSize: 13, color: '#94a3b8' },
  listSep: { height: 1, backgroundColor: '#f8fafc', marginHorizontal: SPACING[4] },
  foodResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING[3],
    paddingHorizontal: SPACING[4],
    paddingVertical: SPACING[3],
  },
  foodResultIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  foodResultName: { fontSize: 13, color: '#1e293b', marginBottom: 2 },
  foodResultMeta: { fontSize: 10, color: '#94a3b8' },

  /* food search trigger */
  foodSearchTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING[2],
    height: 46,
    paddingHorizontal: SPACING[3],
    ...neuInsetStyle(NEU_BG, RADIUS.lg),
  },
  foodSearchTriggerText: { fontSize: 13, color: '#94a3b8' },
  foodSearchTriggerFilled: { color: '#1e293b' },

  /* selected food */
  selectedFoodCard: {
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    backgroundColor: '#f8fbff',
    padding: SPACING[3],
  },
  selectedFoodChip: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING[2],
    alignItems: 'center',
    gap: 2,
  },
  selectedFoodChipVal: { fontSize: 15, letterSpacing: -0.3 },
  selectedFoodChipLbl: { fontSize: 9, opacity: 0.8 },

  qtyInput: {
    height: 46,
    paddingHorizontal: SPACING[3],
    fontSize: 14,
    color: '#1e293b',
    ...neuInsetStyle(NEU_BG, RADIUS.lg),
  },
  addFoodBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 46,
    paddingHorizontal: SPACING[4],
    borderRadius: RADIUS.lg,
  },
  addFoodBtnText: { fontSize: 13, color: '#fff' },

  emptyFoodHint: {
    alignItems: 'center',
    paddingVertical: SPACING[6],
    gap: SPACING[2],
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
    borderStyle: 'dashed',
    backgroundColor: '#fafafa',
  },
  emptyFoodHintText: { fontSize: 13, color: '#94a3b8' },

  /* meal list */
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
    borderRadius: RADIUS.lg,
    backgroundColor: '#fff5f5',
    borderWidth: 1,
    borderColor: '#fecaca',
    alignSelf: 'flex-end',
  },
  clearBtnText: { fontSize: 11, color: '#ef4444' },
  emptyMeal: { alignItems: 'center', paddingVertical: SPACING[10], gap: SPACING[2] },
  emptyMealTitle: { fontSize: 14, color: '#64748b' },
  emptyMealSub: { fontSize: 12, color: '#94a3b8' },

  mealItemRow: { borderBottomWidth: 1, borderBottomColor: '#f8fafc', paddingVertical: SPACING[3] },
  mealItemHeader: { alignItems: 'center', gap: SPACING[3], marginBottom: SPACING[2] },
  mealItemIconWrap: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.md,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealItemName: { fontSize: 13, color: '#0f172a', marginBottom: 2 },
  mealItemMeta: { fontSize: 10, color: '#94a3b8' },
  mealItemRemove: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    backgroundColor: '#fff5f5',
    borderWidth: 1,
    borderColor: '#fecaca',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealItemFooter: { alignItems: 'center', gap: SPACING[2] },

  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
  },
  stepperBtn: {
    width: 36,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  stepperBtnPlus: { overflow: 'hidden', position: 'relative' },
  stepperInput: {
    width: 56,
    height: 38,
    textAlign: 'center',
    fontSize: 13,
    color: '#1e293b',
    backgroundColor: '#fff',
    borderStartWidth: 1,
    borderEndWidth: 1,
    borderColor: '#e2e8f0',
  },

  mealItemMacros: { flex: 1, gap: 4, flexWrap: 'wrap' },
  miniChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  miniChipVal: { fontSize: 10 },
  miniChipLbl: { fontSize: 9, opacity: 0.75 },

  /* meal totals */
  mealTotalsBox: {
    borderRadius: RADIUS.xl,
    padding: SPACING[4],
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#dbeafe',
    marginTop: SPACING[2],
  },
  mealTotalsTitle: {
    fontSize: 11,
    color: COLORS.primary[600],
    letterSpacing: 0.8,
    marginBottom: SPACING[3],
    textTransform: 'uppercase',
  },
  totalChip: {
    alignItems: 'center',
    padding: SPACING[2],
    backgroundColor: '#fff',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 3,
  },
  totalChipVal: { fontSize: 15, letterSpacing: -0.3 },
  totalChipBar: { width: 16, height: 2, borderRadius: 1 },
  totalChipLbl: { fontSize: 9, color: '#94a3b8' },
});
