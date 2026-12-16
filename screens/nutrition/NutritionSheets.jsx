import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import {
  Apple, Beef, BookMarked, BookOpen, CalendarDays, Candy, Check, ChefHat, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CloudUpload, Droplet, Filter,
  History, Info, Leaf, Lightbulb, Milk, Pill, Play, Scale, Star, Utensils, Wheat, X,
} from 'lucide-react-native';
import SoftSheet from '../../components/atoms/SoftSheet';
import StateView from '../../components/atoms/StateView';
import HScroll from '../../components/atoms/HScroll';
import { Soft, SoftButton, WellShade, softStyle } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont, themed, withAlpha } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';
import ENV from '../../helpers/env';
import { formatDate, formatTime } from '../../helpers/format';
import { WEEK_ORDER, list, logDate } from '../../helpers/nutritionData';
import { Groove } from './MealCard';
import ar from '../../locales/ar.json';
import en from '../../locales/en.json';

const useRow = () => (useTranslation().isRTL ? 'row-reverse' : 'row');
const useBottom = () => useSafeAreaInsets().bottom + SPACING[6];

function Label({ children, style }) {
  const { isRTL } = useTranslation();
  return <Text style={[S.label, { fontFamily: getFont('bold', isRTL), textAlign: isRTL ? 'right' : 'left' }, style]}>{children}</Text>;
}

// ── Notes ────────────────────────────────────────────────────────────────────
export function NotesSheet({ visible, notes, planName, onClose }) {
  const { t, isRTL } = useTranslation();
  const bottom = useBottom();
  // A blank line starts another note, as coaches write them.
  const parts = String(notes || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={BookOpen} title={t('MyNutrition.notesTitle')} subtitle={planName || t('MyNutrition.planNotes')} height={0.65}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[S.body, { paddingBottom: bottom }]}>
        {parts.map((note, i) => (
          <Soft key={i} size='md' radius={RADIUS.xl} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: SPACING[3], padding: SPACING[4] }}>
            <Soft up={false} size='sm' radius={RADIUS.full} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[S.number, { color: UI.primaryInk }]}>{i + 1}</Text>
            </Soft>
            <Text selectable style={[S.note, { flex: 1, paddingTop: 3 }, { fontFamily: getFont('medium', isRTL), textAlign: isRTL ? 'right' : 'left' }]}>{note}</Text>
          </Soft>
        ))}
      </ScrollView>
    </SoftSheet>
  );
}

// ── History ──────────────────────────────────────────────────────────────────
function Stars({ value, label }) {
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map(s => (
        <Star key={s} size={12} color={s <= value ? UI.warning : UI.border} fill={s <= value ? UI.warning : 'transparent'} strokeWidth={1.8} />
      ))}
    </View>
  );
}

function Chip({ label, active, onPress }) {
  const { isRTL } = useTranslation();
  return (
    <SoftButton accessibilityRole='tab' accessibilityState={{ selected: active }} selected={active} selectedOn='brand' size='sm' radius={RADIUS.full} onPress={onPress} style={S.chip}>
      <Text numberOfLines={1} style={{ maxWidth: 160, fontSize: 12.5, lineHeight: 20, fontFamily: getFont(active ? 'bold' : 'medium', isRTL), color: active ? UI.onPrimary : UI.textSub }}>{label}</Text>
    </SoftButton>
  );
}

const mealId = log => (typeof log?.mealIndex === 'number' ? String(log.mealIndex) : 'day');

function LogCard({ log }) {
  const { t, isRTL } = useTranslation();
  const row = useRow();
  const [open, setOpen] = useState(false);
  const daily = mealId(log) === 'day';
  const items = list(log.items);
  const supps = list(log.supplementsTaken);
  const main = items.length ? items : supps;
  const taken = main.filter(i => i?.taken).length;
  const extras = list(log.extraFoods).length;
  const align = isRTL ? 'right' : 'left';
  const title = daily ? t('MyNutrition.supplements') : log.mealTitle || `${t('MyNutrition.meal')} ${Number(log.mealIndex) + 1}`;
  const Icon = daily ? Pill : Utensils;
  const value = Math.round(Number(log.adherence) || 0);

  return (
    <Pressable accessibilityRole='button' accessibilityState={{ expanded: open }} onPress={() => setOpen(v => !v)} style={S.logCard}>
      <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
        <Soft up={false} size='sm' radius={RADIUS.lg} style={S.logIcon}>
          <Icon size={18} color={UI.primaryFg} strokeWidth={2.2} />
        </Soft>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={[S.logTitle, { fontFamily: getFont('bold', isRTL), textAlign: align }]}>{title}</Text>
          <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
            <Text style={[S.small, { fontFamily: getFont('medium', isRTL) }]}>{formatTime(log.eatenAt || log.createdAt, isRTL)}</Text>
            {log.waiting ? (
              <View style={{ flexDirection: row, alignItems: 'center', gap: 4 }}>
                <CloudUpload size={12} color={UI.warningInk} strokeWidth={2.2} />
                <Text style={[S.small, { fontFamily: getFont('bold', isRTL), color: UI.warningInk }]}>{t('MyNutrition.waitingTag')}</Text>
              </View>
            ) : null}
            {extras ? <Text style={[S.small, { fontFamily: getFont('medium', isRTL) }]}>{t('MyNutrition.extras', { count: extras })}</Text> : null}
          </View>
        </View>
        <View style={{ alignItems: isRTL ? 'flex-start' : 'flex-end', gap: 5 }}>
          {daily ? null : <Stars value={value} label={t('MyNutrition.adherence', { value })} />}
          {main.length ? <Text style={S.number}>{taken}/{main.length}</Text> : null}
        </View>
        {open ? <ChevronUp size={16} color={UI.textMuted} /> : <ChevronDown size={16} color={UI.textMuted} />}
      </View>
      {open ? (
        <View style={{ marginTop: 12, gap: 8 }}>
          {main.length ? <Groove value={taken / main.length} done={taken === main.length} height={8} /> : null}
          {[...items, ...supps].map((i, n) => (
            <View key={n} style={{ flexDirection: row, alignItems: 'flex-start', gap: 8 }}>
              <View style={{ height: 20, justifyContent: 'center' }}>
                {i.taken ? <Check size={14} color={UI.successInk} strokeWidth={3} /> : <X size={14} color={UI.textMuted} strokeWidth={2.4} />}
              </View>
              <Text style={[S.small, { flex: 1, fontSize: 13, lineHeight: 20, fontFamily: getFont('medium', isRTL), color: i.taken ? UI.text : UI.textSub, textAlign: align }]}>{i.name}</Text>
            </View>
          ))}
          {list(log.extraFoods).map((i, n) => (
            <Text key={`x${n}`} style={[S.small, { fontFamily: getFont('medium', isRTL), textAlign: align }]}>+ {i.name}</Text>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

/** Everything logged lately, newest first, with what is still waiting to be sent. */
function HistoryList({ logs, waiting }) {
  const { t, isRTL } = useTranslation();
  const bottom = useBottom();
  const [day, setDay] = useState(null);
  const [meal, setMeal] = useState(null);

  const all = useMemo(() => {
    const id = l => `${logDate(l)}|${l.planId}|${String(l.day).toLowerCase()}|${mealId(l)}`;
    const byId = new Map(Object.values(logs).flat().map(l => [id(l), l]));
    for (const x of waiting) byId.set(id(x.payload), { ...byId.get(id(x.payload)), ...x.payload, waiting: true });
    return [...byId.values()].sort((a, b) => new Date(b.eatenAt || b.createdAt) - new Date(a.eatenAt || a.createdAt));
  }, [logs, waiting]);

  const days = WEEK_ORDER.filter(k => all.some(l => String(l.day).toLowerCase() === k));
  const meals = useMemo(() => {
    const names = new Map();
    for (const l of all) {
      const id = mealId(l);
      if (!names.has(id)) names.set(id, id === 'day' ? t('MyNutrition.supplements') : l.mealTitle || `${t('MyNutrition.meal')} ${Number(id) + 1}`);
    }
    return [...names].sort(([a], [b]) => (a === 'day' ? 1 : b === 'day' ? -1 : a - b));
  }, [all, t]);

  const rows = useMemo(() => {
    const out = [];
    let date = null;
    for (const l of all) {
      if ((day && String(l.day).toLowerCase() !== day) || (meal && mealId(l) !== meal)) continue;
      if (logDate(l) !== date) {
        date = logDate(l);
        out.push({ key: date, date });
      }
      out.push({ key: `${date}-${l.id || l.day}-${mealId(l)}`, log: l });
    }
    return out;
  }, [all, day, meal]);

  if (!all.length) return <StateView icon={CalendarDays} title={t('MyNutrition.noHistory')} hint={t('MyNutrition.noHistoryHint')} />;

  return (
    <FlatList
      data={rows}
      keyExtractor={r => r.key}
      showsVerticalScrollIndicator={false}
      initialNumToRender={8}
      windowSize={7}
      contentContainerStyle={{ paddingBottom: bottom, gap: 10 }}
      ListHeaderComponent={
        <View>
          {[
            [t('MyNutrition.allDays'), days.map(k => [k, t(`MyNutrition.days.${k}`)]), day, setDay],
            [t('MyNutrition.allMeals'), meals, meal, setMeal],
          ].map(([everything, options, value, pick]) => (
            <HScroll key={everything} contentContainerStyle={S.chips}>
              <Chip label={everything} active={!value} onPress={() => pick(null)} />
              {options.map(([k, label]) => (
                <Chip key={k} label={label} active={value === k} onPress={() => pick(value === k ? null : k)} />
              ))}
            </HScroll>
          ))}
        </View>
      }
      ListEmptyComponent={<StateView icon={Filter} title={t('MyNutrition.noMatch')} hint={t('MyNutrition.noMatchHint')} />}
      renderItem={({ item }) =>
        item.date ? (
          <Label style={{ paddingHorizontal: SPACING[5], paddingTop: 6 }}>{formatDate(item.date, isRTL, { weekday: 'long', day: 'numeric', month: 'long' })}</Label>
        ) : (
          <LogCard log={item.log} />
        )
      }
    />
  );
}

export function HistorySheet({ visible, logs, waiting, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={History} title={t('MyNutrition.historyTitle')} subtitle={t('MyNutrition.historyHint')} height={0.88}>
      <HistoryList logs={logs} waiting={waiting} />
    </SoftSheet>
  );
}

// ── Food exchange guide ──────────────────────────────────────────────────────
const SECTION_ICONS = { measurements: Scale, dairy: Milk, grains: Wheat, vegetables: Leaf, fruits: Apple, proteins: Beef, fats: Droplet, extras: Candy };

function Badge({ children }) {
  const { isRTL } = useTranslation();
  return (
    <View style={S.badge}>
      <Text style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{children}</Text>
    </View>
  );
}

function GuideText({ children, style }) {
  const { isRTL } = useTranslation();
  return <Text style={[S.guideText, { fontFamily: getFont('medium', isRTL), textAlign: isRTL ? 'right' : 'left' }, style]}>{children}</Text>;
}

function GuideSection({ icon: Icon, data, open, onToggle }) {
  const { isRTL } = useTranslation();
  const row = useRow();
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={S.guideCard}>
      <Pressable accessibilityRole='button' accessibilityState={{ expanded: open }} onPress={onToggle} style={{ flexDirection: row, alignItems: 'center', gap: 12, padding: 12 }}>
        <Soft up={!open} on={open ? 'brand' : 'surface'} size='sm' radius={RADIUS.lg} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={21} color={open ? UI.onPrimary : UI.primaryFg} strokeWidth={2.1} />
        </Soft>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[S.logTitle, { fontFamily: getFont('bold', isRTL), textAlign: align }]}>{data.title}</Text>
          {data.subtitle ? <Text style={[S.small, { fontFamily: getFont('medium', isRTL), textAlign: align }]}>{data.subtitle}</Text> : null}
        </View>
        {open ? <ChevronUp size={18} color={UI.textSub} /> : <ChevronDown size={18} color={UI.textSub} />}
      </Pressable>

      {open ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 16, gap: 12 }}>
          {data.badge ? (
            <View style={{ flexDirection: row }}>
              <Badge>{data.badge}</Badge>
            </View>
          ) : null}
          {data.note ? <GuideText style={{ color: UI.textSub }}>{data.note}</GuideText> : null}

          {data.caloriesInfo ? (
            <View style={{ flexDirection: row, gap: 8 }}>
              {data.caloriesInfo.map(c => (
                <Soft key={c.label} up={false} size='sm' radius={RADIUS.lg} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4 }}>
                  <Text style={{ fontSize: 14, lineHeight: 22, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{c.value}</Text>
                  <Text style={[S.small, { fontFamily: getFont('medium', isRTL), textAlign: 'center' }]}>{c.label}</Text>
                </Soft>
              ))}
            </View>
          ) : null}

          {data.table ? (
            <Soft up={false} size='sm' radius={RADIUS.lg} style={{ paddingHorizontal: 12, paddingVertical: 4 }}>
              {[data.table.headers, ...data.table.rows].map((cells, r) => (
                <View key={r} style={[{ flexDirection: row, gap: 8, paddingVertical: 9 }, r ? S.line : null]}>
                  {cells.map((cell, c) => (
                    <Text
                      key={c}
                      style={{
                        flex: c ? 1 : 1.7,
                        fontSize: 12.5,
                        lineHeight: 20,
                        fontFamily: getFont(r ? 'medium' : 'bold', isRTL),
                        color: r ? UI.text : UI.textSub,
                        textAlign: c ? 'center' : align,
                      }}>
                      {cell}
                    </Text>
                  ))}
                </View>
              ))}
            </Soft>
          ) : null}

          {list(data.items).length ? (
            <View>
              {data.itemsTitle ? <Label style={{ marginBottom: 4 }}>{data.itemsTitle}</Label> : null}
              {data.items.map((i, n) => (
                <View key={n} style={[{ flexDirection: row, gap: 12, paddingVertical: 8 }, n ? S.line : null]}>
                  <Text style={[S.guideText, { flex: 1, fontFamily: getFont('medium', isRTL), textAlign: align }]}>{i.name}</Text>
                  <Text style={[S.guideText, { maxWidth: '45%', fontFamily: getFont('bold', isRTL), color: UI.primaryInk, textAlign: isRTL ? 'left' : 'right' }]}>{i.amount}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {list(data.subGroups).map(g => (
            <Soft key={g.title} up={false} size='sm' radius={RADIUS.lg} style={{ padding: 12, gap: 6 }}>
              <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <Text style={[S.logTitle, { fontFamily: getFont('bold', isRTL) }]}>{g.title}</Text>
                {g.badge ? <Badge>{g.badge}</Badge> : null}
              </View>
              {g.note ? <GuideText style={{ color: UI.textSub, fontSize: 12.5 }}>{g.note}</GuideText> : null}
              {list(g.items).map((i, n) => (
                <View key={n} style={{ flexDirection: row, gap: 8 }}>
                  <View style={S.dot} />
                  <GuideText style={{ flex: 1 }}>{i}</GuideText>
                </View>
              ))}
            </Soft>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function GuideList() {
  const { locale } = useTranslation();
  const row = useRow();
  const bottom = useBottom();
  const guide = (locale === 'ar' ? ar : en).MyNutrition.guide;
  const keys = Object.keys(SECTION_ICONS).filter(k => guide.sections[k]);
  const [open, setOpen] = useState('measurements');
  const scroller = useRef(null);
  const tops = useRef({});
  const jump = useRef(null);

  useEffect(() => () => clearTimeout(jump.current), []);
  const go = key => {
    setOpen(key);
    // After the section that was open has closed, so the place is the final one.
    clearTimeout(jump.current);
    jump.current = setTimeout(() => scroller.current?.scrollTo({ y: Math.max(0, (tops.current[key] || 0) - 10), animated: true }), 120);
  };

  return (
    <View style={{ flex: 1 }}>
      <View>
        <HScroll contentContainerStyle={S.chips}>
          {keys.map(k => (
            <Chip key={k} label={guide.sections[k].shortTitle || guide.sections[k].title} active={open === k} onPress={() => go(k)} />
          ))}
        </HScroll>
      </View>
      <ScrollView ref={scroller} showsVerticalScrollIndicator={false} contentContainerStyle={[S.body, { paddingBottom: bottom }]}>
        {keys.map(k => (
          <View
            key={k}
            onLayout={e => {
              tops.current[k] = e.nativeEvent.layout.y;
            }}>
            <GuideSection icon={SECTION_ICONS[k]} data={guide.sections[k]} open={open === k} onToggle={() => setOpen(open === k ? null : k)} />
          </View>
        ))}
        <View style={[S.tip, { flexDirection: row }]}>
          <Info size={17} color={UI.warningInk} strokeWidth={2.2} style={{ marginTop: 2 }} />
          <GuideText style={{ flex: 1, color: UI.warningInk }}>{guide.disclaimer}</GuideText>
        </View>
      </ScrollView>
    </View>
  );
}

export function GuideSheet({ visible, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={BookMarked} title={t('MyNutrition.guide.title')} subtitle={t('MyNutrition.guide.subtitle')} height={0.9}>
      <GuideList />
    </SoftSheet>
  );
}

// ── Recipe ───────────────────────────────────────────────────────────────────
const mediaUrl = path => {
  const url = String(path || '').trim();
  if (!url || /^https?:\/\//.test(url)) return url;
  return `${ENV.BASE_IMG_URL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
};
const texts = value => list(value).map(x => (typeof x === 'string' ? x : x?.text || x?.instruction)).filter(Boolean);

function Steps({ title, items, numbered }) {
  const { isRTL } = useTranslation();
  const row = useRow();
  if (!items.length) return null;
  return (
    <Soft size='md' radius={RADIUS.xl} style={{ padding: SPACING[4], gap: 10 }}>
      <Label>{title}</Label>
      {items.map((text, i) => (
        <View key={i} style={{ flexDirection: row, alignItems: 'flex-start', gap: 10 }}>
          {numbered ? (
            <Soft up={false} size='sm' radius={RADIUS.full} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[S.number, { color: UI.primaryInk }]}>{i + 1}</Text>
            </Soft>
          ) : (
            <View style={S.dot} />
          )}
          <Text style={[S.guideText, { flex: 1, paddingTop: numbered ? 3 : 0, fontFamily: getFont('medium', isRTL), textAlign: isRTL ? 'right' : 'left' }]}>{text}</Text>
        </View>
      ))}
    </Soft>
  );
}

function RecipeBody({ item }) {
  const { t, isRTL } = useTranslation();
  const row = useRow();
  const bottom = useBottom();
  const r = item.recipe;
  const [failed, setFailed] = useState(false);
  const image = mediaUrl(r.imageUrl ?? r.image);
  const macros = [
    ['carbs', Number(r.carbsG ?? r.carbs) || 0, UI.warning],
    ['protein', Number(r.proteinG ?? r.protein) || 0, UI.info],
    ['fat', Number(r.fatG ?? r.fat) || 0, UI.catPink],
  ];
  const total = macros.reduce((a, m) => a + m[1], 0);
  const tips = texts(r.tips);
  const Next = isRTL ? ChevronLeft : ChevronRight;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[S.body, { paddingBottom: bottom }]}>
      {image && !failed ? (
        <Soft up={false} on='photo' size='md' radius={RADIUS.xl} style={{ height: 210, overflow: 'hidden' }}>
          <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit='cover' cachePolicy='disk' transition={150} onError={() => setFailed(true)} />
          <WellShade on='photo' size='md' radius={RADIUS.xl} />
        </Soft>
      ) : null}

      <Soft size='md' radius={RADIUS.xl} style={{ padding: SPACING[4], gap: 14 }}>
        <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
            <Text style={{ fontSize: 32, lineHeight: 40, fontFamily: getFont('extraBold', false), color: UI.primaryInk }}>{Math.round(Number(r.calories) || 0)}</Text>
            <Text style={[S.small, { fontFamily: getFont('medium', isRTL) }]}>{t('Recipes.calories')}</Text>
          </View>
          <View style={{ flexDirection: row, gap: 18 }}>
            {macros.map(([k, v, color]) => (
              <View key={k} style={{ alignItems: 'center', gap: 2 }}>
                <Text style={{ fontSize: 16, lineHeight: 24, fontFamily: getFont('bold', isRTL), color: UI.text }}>{v} {t('MyNutrition.units.g')}</Text>
                <View style={{ flexDirection: row, alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 7, height: 7, borderRadius: RADIUS.full, backgroundColor: color }} />
                  <Text style={[S.small, { fontFamily: getFont('medium', isRTL) }]}>{t(`Recipes.${k}`)}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
        {total ? (
          <View style={[softStyle(false, { size: 'sm', radius: RADIUS.full }), { height: 10, overflow: 'hidden', flexDirection: row }]}>
            {macros.map(([k, v, color]) => (
              <View key={k} style={{ flex: v / total, backgroundColor: color }} />
            ))}
            <WellShade size='sm' radius={RADIUS.full} />
          </View>
        ) : null}
      </Soft>

      <Steps title={t('Recipes.ingredients')} items={texts(r.ingredients)} />
      <Steps title={t('Recipes.creamIngredients')} items={texts(r.creamIngredients)} />
      <Steps title={t('Recipes.sauceIngredients')} items={texts(r.sauceIngredients)} />
      <Steps title={t('Recipes.directions')} items={texts(r.directions)} numbered />

      {tips.length ? (
        <View style={[S.tip, { flexDirection: row }]}>
          <Lightbulb size={17} color={UI.warningInk} strokeWidth={2.2} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, gap: 6 }}>
            {tips.map((tip, i) => (
              <GuideText key={i} style={{ color: UI.warningInk }}>{tip}</GuideText>
            ))}
          </View>
        </View>
      ) : null}

      {r.videoUrl ? (
        <SoftButton size='md' radius={RADIUS.xl} onPress={() => Linking.openURL(mediaUrl(r.videoUrl)).catch(() => {})} style={{ flexDirection: row, gap: 12, padding: 12 }}>
          <Soft on='brand' size='sm' radius={RADIUS.full} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Play size={17} color={UI.onPrimary} fill={UI.onPrimary} />
          </Soft>
          <Text style={[S.logTitle, { flex: 1, fontFamily: getFont('bold', isRTL), textAlign: isRTL ? 'right' : 'left' }]}>{t('Recipes.watchVideo')}</Text>
          <Next size={18} color={UI.textSub} />
        </SoftButton>
      ) : null}
    </ScrollView>
  );
}

/** `item.recipe` is a recipe of the plan or of the recipe list; `actions` sit next to the close button. */
export function RecipeSheet({ item, onClose, actions }) {
  const { t } = useTranslation();
  // The recipe stays while the sheet slides away.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) setShown(item);
  const r = shown?.recipe;
  const label = (key, fallback) => {
    const text = t(key);
    return text === key ? fallback : text;
  };
  const subtitle = r
    ? [(r.mealType || r.category) && label(`Recipes.mealType.${r.mealType || r.category}`, String(r.mealType || r.category).replace(/_/g, ' ')), r.satiety && label(`Recipes.satiety.${String(r.satiety).toLowerCase()}`, '')]
        .filter(Boolean)
        .join('  ·  ')
    : '';
  return (
    <SoftSheet visible={!!item} onClose={onClose} icon={ChefHat} title={r?.title || shown?.name || ''} subtitle={subtitle} actions={r ? actions : null} height={0.9}>
      {r ? <RecipeBody key={r.id} item={shown} /> : null}
    </SoftSheet>
  );
}

const S = themed(() =>
  StyleSheet.create({
    body: { paddingHorizontal: SPACING[4], paddingTop: SPACING[2], gap: SPACING[3] },
    label: { fontSize: 13, lineHeight: 21, color: UI.textSub },
    small: { fontSize: 12, lineHeight: 19, color: UI.textSub },
    note: { fontSize: 14, lineHeight: 25, color: UI.text },
    number: { fontSize: 12.5, lineHeight: 18, fontFamily: getFont('extraBold', false), color: UI.textSub, fontVariant: ['tabular-nums'] },
    chips: { gap: 10, paddingHorizontal: SPACING[4], paddingVertical: 9 },
    chip: { height: 38, paddingHorizontal: 15 },
    logCard: { ...softStyle(true, { size: 'sm', radius: RADIUS.xl }), marginHorizontal: SPACING[4], padding: 12 },
    logIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    logTitle: { fontSize: 14, lineHeight: 22, color: UI.text },
    guideCard: { ...softStyle(true, { size: 'md', radius: RADIUS.xl }) },
    guideText: { fontSize: 13.5, lineHeight: 22, color: UI.text },
    badge: { borderRadius: RADIUS.full, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: withAlpha(UI.primary, 0.12) },
    line: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: withAlpha(COLORS.textMuted, 0.2) },
    dot: { width: 6, height: 6, marginTop: 8, borderRadius: RADIUS.full, backgroundColor: UI.primary },
    tip: { gap: 10, padding: 14, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: UI.warningLine, backgroundColor: UI.warningSoft },
  }),
);
