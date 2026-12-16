import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AlarmClock, AlarmClockOff, Bell, CalendarDays, Check, CloudUpload, LayoutList, ListOrdered, MoreVertical, Pencil, Plus, Repeat, Settings, Trash2, Zap } from 'lucide-react-native';

import { useBarSpace } from '../../helpers/barSpace';
import { dayLabel, formatDuration, formatTime, fromDayKey } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import { addDays, weekdayOf } from '../../helpers/occurrences';
import { usePrefs } from '../../helpers/prefsStore';
import { completeReminder, deleteReminder, prayerLookup, remindersStore, saveReminder, setReminderActive, snoozeReminder, useReminders } from '../../helpers/remindersStore';
import { COLORS, RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { useNow, useToday } from '../../helpers/useToday';
import { Alert } from '../../components/atoms/SoftAlert';
import { useChoiceSheet } from '../../components/atoms/ChoiceSheet';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import ToggleSwitch from '../../components/atoms/ToggleSwitch';
import CalendarMonth from '../workspace/CalendarMonth';
import { monthOf } from '../workspace/calendarParts';
import { useUser } from '../workouts/useUser';
import ReminderSheet from './ReminderSheet';
import { DueSheet, QuickSheet } from './ReminderSheets';
import { dayName, inMinutes, nextRing, ringsOn, scheduleText, timesText } from './reminderParts';

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

// ── A reminder ───────────────────────────────────────────────────────────────
const ReminderCard = memo(function ReminderCard({ reminder, next, now, waiting, marked, onToggle, onOpen, onMenu }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';
  const on = reminder.active && !reminder.isCompleted;
  const left = next ? next - now : 0;
  const snoozed = on && !!reminder.snoozedUntil && new Date(reminder.snoozedUntil).getTime() === next;
  const when = !on
    ? t(reminder.isCompleted ? 'reminders.finished' : 'reminders.off')
    : !next
      ? t(reminder.schedule.mode === 'prayer' ? 'reminders.noPrayerTimes' : 'reminders.passed')
      : left < 3600000
        ? t('reminders.inTime', { time: formatDuration(Math.max(60000, left), isRTL) })
        : `${dayLabel(next, t, isRTL)} · ${formatTime(next, isRTL)}`;
  const details = [scheduleText(reminder.schedule, t, isRTL), timesText(reminder.schedule, isRTL)].filter(Boolean).join(' · ');
  const fact = (Icon, text, color = UI.textSub) => (
    <View style={{ flexDirection: row, alignItems: 'center', gap: 6 }}>
      <Icon size={13} color={color} strokeWidth={2.2} />
      <Text numberOfLines={2} style={{ flexShrink: 1, fontSize: 12.5, lineHeight: 20, fontFamily: getFont('medium', isRTL), color, textAlign: align }}>{text}</Text>
    </View>
  );
  return (
    <Soft radius={RADIUS['2xl']} style={{ padding: 14, gap: 12, borderWidth: marked ? 1.5 : 0, borderColor: UI.primary }}>
      <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
        <Soft up={on} on={on ? 'brand' : 'surface'} size='sm' radius={RADIUS.lg} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
          {on ? <AlarmClock size={21} color={UI.onPrimary} strokeWidth={2.2} /> : <AlarmClockOff size={21} color={UI.textMuted} strokeWidth={2.2} />}
        </Soft>
        <Pressable accessibilityRole='button' accessibilityHint={t('common.edit')} onPress={() => onOpen(reminder)} style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ fontSize: 15.5, lineHeight: 25, fontFamily: getFont('bold', isRTL), color: on ? UI.text : UI.textSub, textAlign: align }}>{reminder.title || t('reminders.untitled')}</Text>
          {fact(Repeat, details)}
        </Pressable>
        <ToggleSwitch value={on} onValueChange={value => onToggle(reminder, value)} accessibilityLabel={reminder.title || t('reminders.untitled')} />
      </View>
      {reminder.notes ? <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{reminder.notes}</Text> : null}
      <View style={{ flexDirection: row, alignItems: 'center', gap: 10 }}>
        <Soft up={false} size='sm' radius={RADIUS.full} style={{ flexShrink: 1, paddingHorizontal: 14, paddingVertical: 6 }}>
          <Text numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('bold', isRTL), color: on && next ? UI.primaryInk : UI.textSub }}>{snoozed ? `${t('reminders.snoozed')} · ${when}` : when}</Text>
        </Soft>
        {waiting ? fact(CloudUpload, t('sync.waitingOne'), UI.warningInk) : null}
        <View style={{ flex: 1 }} />
        <SoftButton size='sm' radius={RADIUS.full} hitSlop={6} accessibilityLabel={`${t('calendar.options')}: ${reminder.title}`} onPress={() => onMenu(reminder)} style={{ width: 38, height: 38 }}>
          <MoreVertical size={17} color={UI.textSub} strokeWidth={2.2} />
        </SoftButton>
      </View>
    </Soft>
  );
});

// ── One ring of a day ────────────────────────────────────────────────────────
const Ring = memo(function Ring({ reminder, at, state, first, last, onOpen }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';
  const color = { done: UI.success, now: UI.primary, past: UI.textMuted, upcoming: UI.primary }[state];
  const line = hidden => <View style={{ flex: 1, width: 2, backgroundColor: hidden ? 'transparent' : UI.divider }} />;
  return (
    <View style={{ flexDirection: row, gap: 12 }}>
      <View style={{ width: 22, alignItems: 'center' }}>
        {line(first)}
        <Soft size='sm' up={state !== 'past'} radius={RADIUS.full} style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
          {state === 'done' ? <Check size={13} color={UI.successInk} strokeWidth={3} /> : <View style={{ width: 9, height: 9, borderRadius: RADIUS.full, backgroundColor: color }} />}
        </Soft>
        {line(last)}
      </View>
      <Pressable accessibilityRole='button' onPress={() => onOpen(reminder, at)} style={{ flex: 1, paddingVertical: 8 }}>
        <Soft radius={RADIUS.card} style={{ flexDirection: row, alignItems: 'center', gap: 12, padding: 12, borderWidth: state === 'now' ? 1.5 : 0, borderColor: UI.primary }}>
          <Text style={{ minWidth: 74, fontSize: 14.5, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: state === 'past' || state === 'done' ? UI.textSub : UI.primaryInk, textAlign: align }}>{formatTime(at, isRTL)}</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('semiBold', isRTL), color: state === 'past' || state === 'done' ? UI.textSub : UI.text, textAlign: align }}>{reminder.title || t('reminders.untitled')}</Text>
            {reminder.notes ? <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>{reminder.notes}</Text> : null}
          </View>
          <Text style={{ fontSize: 11.5, lineHeight: 19, fontFamily: getFont('semiBold', isRTL), color: state === 'done' ? UI.successInk : UI.textSub }}>{t(state === 'done' ? 'reminders.actions.done' : `reminders.timeline.status.${state}`)}</Text>
        </Soft>
      </Pressable>
    </View>
  );
});

/** The next seven days, all in view, with how many times each one rings. */
function Week({ days, active, onChange }) {
  const { t, isRTL } = useTranslation();
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, paddingHorizontal: SPACING[4], paddingBottom: 12 }}>
      {days.map(({ key, label, count }) => {
        const selected = key === active;
        const ink = selected ? UI.primaryInk : UI.onHeader;
        return (
          <SoftButton
            key={key}
            on={selected ? 'surface' : 'header'}
            size='sm'
            radius={RADIUS.lg}
            accessibilityRole='tab'
            accessibilityState={{ selected }}
            accessibilityLabel={`${label}, ${t('reminders.ringCount', { count })}`}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(key);
            }}
            style={{ flex: 1, minHeight: 58, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} style={{ fontSize: 10.5, lineHeight: 18, fontFamily: getFont('semiBold', isRTL), color: ink }}>{label}</Text>
            <Text maxFontSizeMultiplier={1.1} style={{ fontSize: 16, lineHeight: 24, fontFamily: getFont('bold', false), color: ink }}>{Number(key.slice(8))}</Text>
            <View style={{ width: 5, height: 5, borderRadius: RADIUS.full, backgroundColor: count ? ink : 'transparent' }} />
          </SoftButton>
        );
      })}
    </View>
  );
}

const Loading = () => (
  <Pulse style={{ paddingHorizontal: SPACING[4], gap: SPACING[4] }}>
    {[0, 1, 2, 3].map(i => (
      <Soft key={i} radius={RADIUS['2xl']} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Bone w={46} h={26} />
        <View style={{ flex: 1, gap: 10, alignItems: 'flex-end' }}>
          <Bone w='60%' h={14} />
          <Bone w='40%' h={11} />
        </View>
        <Bone w={46} h={46} radius={RADIUS.lg} />
      </Soft>
    ))}
  </Pulse>
);

// ── Screen ───────────────────────────────────────────────────────────────────
/** `request` ({ reminderId, at }) comes from a tapped notification. */
export default function RemindersScreen({ request, onOpenSettings }) {
  const { t, isRTL } = useTranslation();
  const barSpace = useBarSpace();
  const narrow = useWindowDimensions().width < 400;
  const me = useUser();
  const state = useReminders(me?.id ?? null);
  const { list, prayerTimes, waiting, online, ready, known, refreshing, failed } = state;
  const { reminders: settings } = usePrefs(me?.id ?? null);
  const now = useNow();
  const today = useToday();
  const [view, setView] = useState('list'); // list · timeline · calendar
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(() => monthOf(today));
  const [editing, setEditing] = useState(null); // a reminder, or { } for a new one
  const [quick, setQuick] = useState(false);
  const [due, setDue] = useState(null);
  const [marked, setMarked] = useState(null);
  const [pulling, setPulling] = useState(false);
  const [menuSheet, ask] = useChoiceSheet();
  const listRef = useRef(null);

  // A day that was left open is not "today" any more after midnight.
  const [lastToday, setLastToday] = useState(today);
  if (lastToday !== today) {
    setLastToday(today);
    if (day < today) setDay(today);
  }

  const prayerTime = useMemo(() => prayerLookup(prayerTimes), [prayerTimes]);
  // The nearest first, then the ones that are off or over.
  const rows = useMemo(
    () => list.map(reminder => ({ reminder, next: nextRing(reminder, now, prayerTime) })).sort((a, b) => (a.next ?? Infinity) - (b.next ?? Infinity) || a.reminder.title.localeCompare(b.reminder.title)),
    [list, now, prayerTime],
  );
  const rings = useMemo(() => {
    if (view === 'list') return [];
    return ringsOn(list, day, prayerTime).map(x => {
      const acked = x.reminder.metrics?.lastAckAt ? new Date(x.reminder.metrics.lastAckAt).getTime() : 0;
      const past = x.at < now - 60000;
      // Marked done after this ring and before the next one.
      const done = (x.reminder.isCompleted && past) || (past && acked >= x.at - 60000 && acked < x.at + 86400000);
      return { ...x, state: done ? 'done' : past ? 'past' : x.at <= now + 60000 ? 'now' : 'upcoming' };
    });
  }, [list, day, prayerTime, now, view]);
  const days = useMemo(
    () =>
      view !== 'timeline'
        ? []
        : Array.from({ length: 7 }, (_, i) => {
            const key = addDays(today, i);
            return { key, label: i === 0 ? t('common.today') : isRTL ? dayName(WEEKDAYS[weekdayOf(key)], t) : dayName(WEEKDAYS[weekdayOf(key)], t).slice(0, 3), count: ringsOn(list, key, prayerTime).length };
          }),
    [view, today, list, prayerTime, t],
  );
  const colorsOn = useCallback(key => ringsOn(list, key, prayerTime, 4).map(x => (x.reminder.priority === 'high' ? UI.danger : UI.primary)), [list, prayerTime]);
  const unsent = useMemo(() => new Set(waiting.map(x => x.id)), [waiting]);
  const nearest = rows[0]?.next ? rows[0] : null;

  // ── Opened from a notification: what rang, with done and later ──
  const answered = useRef(null);
  useEffect(() => {
    if (!request?.reminderId || answered.current === request || !ready) return;
    const reminder = list.find(r => r.id === request.reminderId);
    if (!reminder && refreshing) return;
    answered.current = request;
    setView('list');
    if (!reminder) {
      Alert.alert(t('reminders.title'), t('reminders.gone'));
      return;
    }
    setMarked(reminder.id);
    setDue({ reminder, at: request.at ? new Date(Number(request.at) || request.at).getTime() : null });
  }, [request, list, ready, refreshing, t]);

  const remove = useCallback(
    reminder =>
      Alert.alert(t('common.deleteTitle', { name: reminder.title || t('reminders.untitled') }), t('common.cannotUndo'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            setEditing(null);
            deleteReminder(reminder.id);
          },
        },
      ]),
    [t],
  );
  const toggle = useCallback(
    (reminder, value) => {
      Haptics.selectionAsync();
      // A one-time reminder whose time has gone needs a new time to ring again.
      if (value && !nextRing({ ...reminder, active: true, isCompleted: false }, Date.now(), prayerTime) && reminder.schedule.mode === 'once') {
        setEditing({ ...reminder, wake: true });
        return;
      }
      setReminderActive(reminder.id, value);
    },
    [prayerTime],
  );
  const menu = useCallback(
    reminder => {
      const on = reminder.active && !reminder.isCompleted;
      ask({
        title: reminder.title || t('reminders.untitled'),
        options: [
          { icon: Pencil, label: t('common.edit'), onPress: () => setEditing(reminder) },
          on && { icon: Check, label: t('reminders.markDone'), onPress: () => completeReminder(reminder.id) },
          on && { icon: AlarmClock, label: t('reminders.remindIn', { time: t('reminders.minuteCount', { count: settings.defaultSnooze }) }), onPress: () => snoozeReminder(reminder.id, settings.defaultSnooze) },
          { icon: Trash2, label: t('common.delete'), destructive: true, onPress: () => remove(reminder) },
        ].filter(Boolean),
      });
    },
    [ask, remove, settings.defaultSnooze, t],
  );
  const save = data => {
    saveReminder(editing?.id || null, editing?.wake ? { ...data, active: true, isCompleted: false } : data);
    setEditing(null);
    if (!editing?.id) setView('list');
  };
  const pull = useCallback(async () => {
    setPulling(true);
    await remindersStore.refresh({ force: true, retry: true });
    setPulling(false);
  }, []);
  const openRing = useCallback((reminder, at) => setDue({ reminder, at }), []);

  const loading = !ready || (!known && (refreshing || (online && !failed)));
  const broken = !loading && !known && !list.length && failed;
  const empty = !loading && !broken && !list.length;
  const data = loading || broken || empty ? [] : view === 'list' ? rows : rings;

  const renderItem = ({ item, index }) =>
    view === 'list' ? (
      <View style={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[4] }}>
        <ReminderCard reminder={item.reminder} next={item.next} now={now} waiting={unsent.has(item.reminder.id)} marked={marked === item.reminder.id} onToggle={toggle} onOpen={setEditing} onMenu={menu} />
      </View>
    ) : (
      <View style={{ paddingHorizontal: SPACING[4] }}>
        <Ring reminder={item.reminder} at={item.at} state={item.state} first={index === 0} last={index === rings.length - 1} onOpen={openRing} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={item => (view === 'list' ? item.reminder.id : `${item.reminder.id}_${item.at}`)}
        renderItem={renderItem}
        initialNumToRender={6}
        windowSize={7}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: barSpace }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} progressBackgroundColor={UI.card} />}
        ListHeaderComponent={
          <View>
            <ScreenHeader
              icon={Bell}
              title={t('reminders.title')}
              subtitle={nearest ? `${t('reminders.next')}: ${dayLabel(nearest.next, t, isRTL)} ${formatTime(nearest.next, isRTL)}` : t('reminders.subtitle')}
              actions={
                <>
                  <HeaderButton icon={Settings} label={t('reminders.settings.title')} onPress={onOpenSettings} />
                  <HeaderButton icon={Zap} label={t('reminders.quick.title')} onPress={() => setQuick(true)} />
                  <HeaderButton icon={Plus} label={t('reminders.form.newTitle')} text={t('reminders.actions.createNew')} brief={narrow} onPress={() => setEditing({})} />
                </>
              }>
              {view === 'timeline' && list.length ? (
                <Week days={days} active={day} onChange={setDay} />
              ) : null}
              <HeaderTabs
                isRTL={isRTL}
                showCount={false}
                layout='fit'
                active={view}
                onChange={next => {
                  if (next === 'timeline' && (day < today || day > addDays(today, 6))) setDay(today);
                  setView(next);
                }}
                tabs={[
                  { key: 'list', label: t('reminders.view.list'), Icon: LayoutList },
                  { key: 'timeline', label: t('reminders.view.timeline'), Icon: ListOrdered },
                  { key: 'calendar', label: t('calendar.calendar'), Icon: CalendarDays },
                ]}
              />
            </ScreenHeader>
            {known || waiting.length ? <SyncLine quiet {...syncOf({ online, waiting, refreshing, failed, known })} onRetry={remindersStore.retry} /> : null}
            {loading ? <Loading /> : null}
            {broken ? <LoadErrorView onRetry={pull} /> : null}
            {empty ? <StateView icon={AlarmClock} title={t('reminders.empty.title')} hint={t('reminders.empty.hint')} actionLabel={t('reminders.form.newTitle')} actionIcon={Plus} onAction={() => setEditing({})} /> : null}
            {view === 'calendar' && !loading && !broken && !empty ? (
              <>
                <CalendarMonth
                  month={month}
                  today={today}
                  picked={day}
                  colorsOn={colorsOn}
                  countLabel={false}
                  onPick={key => {
                    Haptics.selectionAsync();
                    setDay(key);
                  }}
                  onMonth={setMonth}
                />
                <Text accessibilityRole='header' style={{ marginHorizontal: SPACING[5], marginTop: SPACING[5], marginBottom: SPACING[2], fontSize: 16, lineHeight: 26, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{dayLabel(fromDayKey(day), t, isRTL)}</Text>
              </>
            ) : null}
            {view !== 'list' && !loading && !broken && !empty && !rings.length ? <StateView icon={AlarmClock} title={t('reminders.empty.day')} style={{ paddingVertical: 32 }} /> : null}
          </View>
        }
      />

      <ReminderSheet reminder={editing} prayerTimes={prayerTimes} onSave={save} onDelete={remove} onClose={() => setEditing(null)} />
      <QuickSheet
        visible={quick}
        onClose={() => setQuick(false)}
        onAdd={(minutes, title) => {
          saveReminder(null, { title, notes: '', type: 'custom', priority: 'normal', schedule: inMinutes(minutes) });
          setQuick(false);
          setView('list');
        }}
      />
      <DueSheet
        due={due}
        snooze={Number(settings.defaultSnooze) || 10}
        onClose={() => setDue(null)}
        onDone={reminder => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setDue(null);
          completeReminder(reminder.id);
        }}
        onSnooze={(reminder, minutes) => {
          setDue(null);
          snoozeReminder(reminder.id, minutes);
        }}
        onEdit={reminder => {
          setDue(null);
          setTimeout(() => setEditing(reminder), 350);
        }}
      />
      {menuSheet}
    </View>
  );
}
