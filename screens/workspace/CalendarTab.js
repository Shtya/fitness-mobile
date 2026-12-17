import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Reanimated, { FadeIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { CalendarDays, Check, Clock, CloudUpload, LayoutGrid, MoreVertical, Pencil, Plus, Repeat, Settings, Trash2 } from 'lucide-react-native';

import { useToday } from '../../helpers/useToday';
import { calendarStore, deleteItem, saveItem, setDone, useCalendar } from '../../helpers/calendarStore';
import { itemIsOn } from '../../helpers/occurrences';
import { useBarSpace } from '../../helpers/barSpace';
import { dayKey, daysAgo, formatClock, formatDate, fromDayKey } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont, readableOn } from '../../helpers/theme';
import { Alert } from '../../components/atoms/SoftAlert';
import { useChoiceSheet } from '../../components/atoms/ChoiceSheet';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import { SoftAction } from '../../components/atoms/SoftControls';
import { LoadErrorView } from '../../components/atoms/StateView';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import { useUser } from '../workouts/useUser';
import CalendarMonth from './CalendarMonth';
import CalendarSettingsSheet from './CalendarSettingsSheet';
import ItemSheet from './ItemSheet';
import { byTime, eventTypes, monthOf, repeatText, typeOf } from './calendarParts';

// ── One item of the day ──────────────────────────────────────────────────────
const Item = memo(function Item({ item, type, done, waiting, marked, onToggle, onOpen, onMenu }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';
  const repeat = repeatText(item, t, isRTL);
  // The space at the end keeps Android from cutting the last word when the screen scale is not a whole number.
  const fact = (Icon, text, color = UI.textSub) => (
    <View key={text} style={{ flexDirection: row, alignItems: 'center', gap: 5 }}>
      <Icon size={13} color={color} strokeWidth={2.2} />
      <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: color === UI.warningInk ? color : UI.textSub }}>{`${text} `}</Text>
    </View>
  );
  return (
    <Soft radius={RADIUS.card} style={{ flexDirection: row, alignItems: 'center', gap: 12, padding: 12, borderWidth: marked ? 1.5 : 0, borderColor: UI.primary }}>
      <SoftButton
        selected={done}
        selectedOn='brand'
        selectedBg={UI.success}
        size='sm'
        radius={RADIUS.full}
        hitSlop={6}
        accessibilityRole='checkbox'
        accessibilityState={{ checked: done }}
        accessibilityLabel={item.title}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onToggle(item.id, !done);
        }}
        style={{ width: 42, height: 42 }}>
        {done ? <Check size={20} color={readableOn(UI.success)} strokeWidth={3} /> : <type.Icon size={18} color={type.hex} strokeWidth={2.2} />}
      </SoftButton>
      <Pressable accessibilityRole='button' accessibilityHint={t('common.edit')} onPress={() => onOpen(item)} style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontSize: 14.5, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: done ? UI.textSub : UI.text, textDecorationLine: done ? 'line-through' : 'none', textAlign: align }}>{item.title}</Text>
        {item.note ? <Text numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{item.note}</Text> : null}
        <View style={{ flexDirection: row, flexWrap: 'wrap', columnGap: 12, rowGap: 2 }}>
          {item.startTime ? fact(Clock, formatClock(item.startTime, isRTL)) : null}
          {fact(type.Icon, type.label, type.hex)}
          {repeat ? fact(Repeat, repeat) : null}
          {waiting ? fact(CloudUpload, t('sync.waitingOne'), UI.warningInk) : null}
        </View>
      </Pressable>
      <SoftButton size='sm' radius={RADIUS.full} hitSlop={6} accessibilityLabel={`${t('calendar.options')}: ${item.title}`} onPress={() => onMenu(item)} style={{ width: 36, height: 36 }}>
        <MoreVertical size={17} color={UI.textSub} strokeWidth={2.2} />
      </SoftButton>
    </Soft>
  );
});

function Loading() {
  return (
    <Soft size='lg' radius={RADIUS['2xl']} style={{ marginHorizontal: SPACING[4], padding: 18 }}>
      <Pulse style={{ gap: 20 }}>
        <Bone w='45%' h={16} style={{ alignSelf: 'center' }} />
        {[0, 1, 2, 3, 4].map(w => (
          <View key={w} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {[0, 1, 2, 3, 4, 5, 6].map(d => <Bone key={d} w={30} h={30} />)}
          </View>
        ))}
      </Pulse>
    </Soft>
  );
}


// ── Screen ───────────────────────────────────────────────────────────────────
/** `request` ({ itemId, date }) comes from a tapped notification. */
export default function CalendarTab({ request }) {
  // Six tabs side by side do not fit a small phone.
  const narrow = useWindowDimensions().width < 400;
  const { t, isRTL } = useTranslation();
  const barSpace = useBarSpace();
  const me = useUser();
  const calendar = useCalendar(me?.id ?? null);
  const { items, completions, waiting, online, ready, known, refreshing, failed } = calendar;
  const today = useToday();
  const [picked, setPicked] = useState(() => dayKey(new Date()));
  const [month, setMonth] = useState(() => monthOf(dayKey(new Date())));
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null); // an item, or { } for a new one
  const [settings, setSettings] = useState(false);
  const [marked, setMarked] = useState(null);
  const [pulling, setPulling] = useState(false);
  const [menuSheet, ask] = useChoiceSheet();
  const scroll = useRef(null);
  const listY = useRef(0);

  const types = useMemo(() => eventTypes(calendar.eventTypes, t), [calendar.eventTypes, t]);
  const itemsOn = useCallback(key => items.filter(x => (filter === 'all' || x.type === filter) && itemIsOn(x, key)), [items, filter]);
  const list = useMemo(() => itemsOn(picked).sort(byTime), [itemsOn, picked]);
  const colorsOn = useCallback(key => itemsOn(key).map(x => typeOf(types, x.type).hex), [itemsOn, types]);
  const unsent = useMemo(() => new Set(waiting.map(x => x.itemId || x.id)), [waiting]);
  const isDone = id => !!completions[`${id}_${picked}`];
  const done = list.filter(x => isDone(x.id)).length;

  const pick = useCallback(key => {
    Haptics.selectionAsync();
    setPicked(key);
    setMonth(monthOf(key));
    setMarked(null);
  }, []);

  // ── Opened from a notification: the day it rang, with that item marked ──
  const answered = useRef(null);
  useEffect(() => {
    if (!request?.itemId || answered.current === request || !ready) return;
    const item = items.find(x => x.id === request.itemId);
    if (!item && refreshing) return;
    answered.current = request;
    const date = request.date || (item && (itemIsOn(item, today) ? today : item.startDate)) || today;
    setFilter('all');
    setPicked(date);
    setMonth(monthOf(date));
    setMarked(request.itemId);
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, listY.current - 90), animated: true }), 350);
  }, [request, items, ready, refreshing, today]);

  const remove = useCallback(
    item =>
      Alert.alert(t('common.deleteTitle', { name: item.title }), t(item.recurrence && item.recurrence !== 'none' ? 'calendar.deleteAll' : 'common.cannotUndo'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            setEditing(null);
            deleteItem(item.id);
          },
        },
      ]),
    [t],
  );
  const menu = useCallback(
    item =>
      ask({
        title: item.title,
        options: [
          { icon: Pencil, label: t('common.edit'), onPress: () => setEditing(item) },
          { icon: Trash2, label: t('common.delete'), destructive: true, onPress: () => remove(item) },
        ],
      }),
    [ask, remove, t],
  );
  const toggle = useCallback((id, value) => setDone(id, picked, value), [picked]);
  const save = data => {
    saveItem(editing?.id || null, data);
    setEditing(null);
    // Show where it went.
    if (!itemIsOn(data, picked)) pick(data.startDate);
    if (filter !== 'all' && data.type !== filter) setFilter('all');
  };
  const pull = useCallback(async () => {
    setPulling(true);
    await calendarStore.refresh({ force: true, retry: true });
    setPulling(false);
  }, []);

  const loading = !ready || (!known && (refreshing || (online && !failed)));
  const distance = -daysAgo(fromDayKey(picked));
  const near = { 0: 'common.today', 1: 'common.tomorrow', [-1]: 'common.yesterday' }[distance];

  let body;
  if (loading) body = <Loading />;
  else if (!known && !items.length && failed) body = <LoadErrorView onRetry={pull} />;
  else {
    body = (
      <>
        <CalendarMonth month={month} today={today} picked={picked} colorsOn={colorsOn} onPick={pick} onMonth={setMonth} />

        <View
          onLayout={e => {
            listY.current = e.nativeEvent.layout.y;
          }}
          style={{ marginHorizontal: SPACING[4], marginTop: SPACING[5], gap: SPACING[4] }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text accessibilityRole='header' numberOfLines={1} style={{ fontSize: 17, lineHeight: 27, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{near ? t(near) : formatDate(picked, isRTL, { weekday: narrow ? 'short' : 'long', day: 'numeric', month: narrow ? 'short' : 'long' })}</Text>
              <Text numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>
                {list.length ? t('calendar.doneOf', { done, total: list.length }) : near ? formatDate(picked, isRTL, { weekday: 'long', day: 'numeric', month: 'long' }) : t('calendar.noTasksTitle')}
              </Text>
            </View>
            {picked !== today || month !== monthOf(today) ? (
              <SoftButton size='sm' radius={RADIUS.full} onPress={() => pick(today)} style={{ height: 42, paddingHorizontal: 16 }}>
                <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{t('common.today')}</Text>
              </SoftButton>
            ) : null}
            <SoftButton on='brand' bg={UI.buttonColors[0]} size='sm' radius={RADIUS.full} accessibilityLabel={t('calendar.addToThisDay')} onPress={() => setEditing({})} style={{ width: 42, height: 42 }}>
              <Plus size={20} color={UI.onButton} strokeWidth={2.6} />
            </SoftButton>
          </View>

          {list.length ? (
            <Reanimated.View key={picked} entering={FadeIn.duration(180)} style={{ gap: SPACING[4] }}>
              {list.map(item => (
                <Item key={item.id} item={item} type={typeOf(types, item.type)} done={isDone(item.id)} waiting={unsent.has(item.id)} marked={marked === item.id} onToggle={toggle} onOpen={setEditing} onMenu={menu} />
              ))}
            </Reanimated.View>
          ) : (
            <Soft up={false} radius={RADIUS['2xl']} style={{ alignItems: 'center', paddingVertical: 26, paddingHorizontal: 20, gap: 14 }}>
              <Text style={{ fontSize: 13.5, lineHeight: 22, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: 'center' }}>{t(filter === 'all' ? 'calendar.noTasksSubtitle' : 'calendar.noneOfType')}</Text>
              <SoftAction icon={Plus} label={t('calendar.addToThisDay')} onPress={() => setEditing({})} style={{ minHeight: 46 }} />
            </Soft>
          )}
        </View>
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: barSpace }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} progressBackgroundColor={UI.card} />}>
        <ScreenHeader
          icon={CalendarDays}
          title={t('calendar.calendar')}
          subtitle={formatDate(today, isRTL, { weekday: narrow ? 'short' : 'long', day: 'numeric', month: narrow ? 'short' : 'long' })}
          actions={
            <>
              <HeaderButton icon={Settings} label={t('calendar.settings')} onPress={() => setSettings(true)} />
              <HeaderButton icon={Plus} label={t('calendar.addNewItem')} text={t('calendar.add')} onPress={() => setEditing({})} />
            </>
          }>
          <HeaderTabs isRTL={isRTL} showCount={false} compact layout={types.length > 5 || narrow ? 'scroll' : 'fit'} active={filter} onChange={setFilter} tabs={[{ key: 'all', label: t('calendar.types.all'), Icon: LayoutGrid }, ...types.map(x => ({ key: x.id, label: x.label, Icon: x.Icon }))]} />
        </ScreenHeader>
        {known || waiting.length ? <SyncLine quiet {...syncOf({ online, waiting, refreshing, failed, known })} onRetry={calendarStore.retry} /> : null}
        {body}
      </ScrollView>

      <ItemSheet item={editing} date={picked} types={types} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />
      <CalendarSettingsSheet visible={settings} calendar={calendar} me={me} types={types} onClose={() => setSettings(false)} />
      {menuSheet}
    </View>
  );
}

