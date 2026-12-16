import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlarmClockPlus, BellRing, Check, Plus, Trash2, X } from 'lucide-react-native';

import { dayKey, formatClock } from '../../helpers/format';
import { phoneClock, timeKey } from '../../helpers/occurrences';
import { loadPrayerTimes, remindersStore } from '../../helpers/remindersStore';
import { useTranslation } from '../../helpers/i18n';
import { Soft, SoftButton, softStyle } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import DateField from '../../components/atoms/DateField';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet, { SheetAction } from '../../components/atoms/SoftSheet';
import { Chips, FieldLabel, SettingRow, SoftAction } from '../../components/atoms/SoftControls';
import { DAYS, MODES, PRAYERS, cleanSchedule, dayName } from './reminderParts';

const STEPS = { minute: [5, 10, 15, 20, 30, 45], hour: [1, 2, 3, 4, 6, 8, 12], day: [1, 2, 3, 4, 5, 7, 10, 14] };
const OFFSETS = [0, 5, 10, 15, 20, 30, 45, 60];
/** The choices, and the value that is already set when it is not one of them. */
const withValue = (list, value) => (list.includes(value) ? list : [...list, value].sort((a, b) => a - b));

const formOf = reminder => ({
  title: reminder?.title || '',
  notes: reminder?.notes || '',
  priority: reminder?.priority || 'normal',
  schedule: reminder?.schedule
    ? { ...reminder.schedule, times: reminder.schedule.times?.length ? reminder.schedule.times.map(x => timeKey(x) || '09:00') : ['09:00'] }
    : { mode: 'daily', times: ['09:00'], daysOfWeek: [], startDate: null, endDate: null },
});

/** Adds or changes a reminder. `reminder` is null when closed and {} for a new one. */
export default function ReminderSheet({ reminder, prayerTimes, onSave, onDelete, onClose }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const row = isRTL ? 'row-reverse' : 'row';
  const [form, setForm] = useState(() => formOf(reminder));
  const [tried, setTried] = useState(false);
  const isNew = !reminder?.id;
  const { schedule } = form;
  const { mode } = schedule;
  const todayTimes = prayerTimes?.[dayKey(new Date())];

  useEffect(() => {
    if (!reminder) return;
    setForm(formOf(reminder));
    setTried(false);
  }, [reminder]);

  // A prayer reminder rings by these, also without network, so they are kept as soon as one is made.
  const needsPrayers = !!reminder && mode === 'prayer' && !todayTimes;
  useEffect(() => {
    if (!needsPrayers) return;
    loadPrayerTimes()
      .then(days => remindersStore.set({ prayerTimes: days }))
      .catch(() => {});
  }, [needsPrayers]);

  const set = patch => setForm(prev => ({ ...prev, ...patch }));
  const plan = patch => setForm(prev => ({ ...prev, schedule: { ...prev.schedule, ...patch } }));
  const setMode = next =>
    plan({
      mode: next,
      times: schedule.times.length ? schedule.times : ['09:00'],
      interval: next === 'interval' ? schedule.interval || { every: 2, unit: 'hour' } : schedule.interval,
      prayer: next === 'prayer' ? schedule.prayer || { name: 'Fajr', direction: 'before', offsetMin: 10 } : schedule.prayer,
      startDate: next === 'once' && (!schedule.startDate || schedule.startDate < dayKey(new Date())) ? dayKey(new Date()) : schedule.startDate,
    });
  const setTime = (i, value) => plan({ times: schedule.times.map((x, n) => (n === i ? value : x)) });

  const noTitle = !form.title.trim();
  const noDays = mode === 'weekly' && !schedule.daysOfWeek?.length;
  const past = mode === 'once' && !!schedule.startDate && schedule.times.every(x => phoneClock.toMs(schedule.startDate, x) <= Date.now());
  const endsFirst = mode !== 'once' && !!schedule.endDate && schedule.endDate < (schedule.startDate || dayKey(new Date()));

  const save = () => {
    setTried(true);
    if (noTitle || noDays || past || endsFirst) return;
    onSave({ title: form.title.trim(), notes: form.notes.trim(), type: reminder?.type || 'custom', priority: form.priority, schedule: cleanSchedule(schedule) });
  };

  const well = [softStyle(false, { size: 'sm', radius: RADIUS.field }), { flex: 1, minHeight: 50, paddingHorizontal: 14 }];
  const warn = text => <Text style={{ marginTop: 8, fontSize: 12.5, lineHeight: 20, fontFamily: getFont('semiBold', isRTL), color: UI.dangerInk, textAlign: isRTL ? 'right' : 'left' }}>{text}</Text>;
  const clear = (label, onPress) => (
    <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44 }}>
      <X size={17} color={UI.textSub} strokeWidth={2.4} />
    </SoftButton>
  );
  const dateRow = (key, label, hint, optional, props) => (
    <View>
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
        <View style={well}>
          <DateField value={schedule[key] || ''} label={label} placeholder={t(key === 'endDate' ? 'reminders.form.noEnd' : 'common.today')} onChange={value => plan({ [key]: value })} {...props} />
        </View>
        {optional && schedule[key] ? clear(t('reminders.form.clearDate'), () => plan({ [key]: null })) : null}
      </View>
    </View>
  );

  return (
    <SoftSheet
      visible={!!reminder}
      onClose={onClose}
      icon={AlarmClockPlus}
      title={t(isNew ? 'reminders.form.newTitle' : 'reminders.form.editTitle')}
      height={0.9}
      actions={isNew ? null : <SheetAction icon={Trash2} color={UI.dangerInk} label={t('common.delete')} onPress={() => onDelete(reminder)} />}>
      <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: 6, paddingBottom: SPACING[6], gap: SPACING[5] }}>
        <SoftInput label={t('reminders.form.title')} value={form.title} onChangeText={title => set({ title })} placeholder={t('reminders.form.titlePh')} maxLength={200} autoFocus={isNew} returnKeyType='done' error={tried && noTitle ? t('reminders.errors.title') : null} />

        <View>
          <FieldLabel>{t('reminders.form.mode')}</FieldLabel>
          <Chips value={mode} onChange={setMode} options={MODES.map(id => ({ id, label: t(`reminders.mode.${id}`) }))} />
        </View>

        {mode === 'weekly' ? (
          <View>
            <FieldLabel>{t('reminders.form.weekdays')}</FieldLabel>
            <Chips value={schedule.daysOfWeek || []} onChange={daysOfWeek => plan({ daysOfWeek })} options={DAYS.map(id => ({ id, label: dayName(id, t) }))} />
            {tried && noDays ? warn(t('calendar.needDays')) : null}
          </View>
        ) : null}

        {mode === 'interval' ? (
          <View style={{ gap: SPACING[4] }}>
            <View>
              <FieldLabel>{t('reminders.form.intervalEvery')}</FieldLabel>
              <Chips
                value={schedule.interval?.unit || 'hour'}
                onChange={unit => plan({ interval: { unit, every: STEPS[unit].includes(schedule.interval?.every) ? schedule.interval.every : STEPS[unit][1] } })}
                options={['minute', 'hour', 'day'].map(id => ({ id, label: t(`reminders.interval.unit.${id}`) }))}
              />
            </View>
            <Chips
              value={Number(schedule.interval?.every) || 1}
              onChange={every => plan({ interval: { unit: 'hour', ...schedule.interval, every } })}
              options={withValue(STEPS[schedule.interval?.unit] || STEPS.hour, Number(schedule.interval?.every) || 1).map(id => ({ id, label: String(id) }))}
            />
          </View>
        ) : null}

        {mode === 'prayer' ? (
          <View style={{ gap: SPACING[4] }}>
            <View>
              <FieldLabel>{t('reminders.form.prayer')}</FieldLabel>
              <Chips
                value={schedule.prayer?.name}
                onChange={name => plan({ prayer: { ...schedule.prayer, name } })}
                options={PRAYERS.map(id => ({ id, label: [t(`reminders.prayer.${id.toLowerCase()}`), todayTimes?.[id] && formatClock(todayTimes[id], isRTL)].filter(Boolean).join(' · ') }))}
              />
            </View>
            <Chips value={schedule.prayer?.direction || 'before'} onChange={direction => plan({ prayer: { ...schedule.prayer, direction } })} options={['before', 'after'].map(id => ({ id, label: t(`reminders.${id}`) }))} />
            <View>
              <FieldLabel>{t('reminders.form.minutes')}</FieldLabel>
              <Chips value={Number(schedule.prayer?.offsetMin) || 0} onChange={offsetMin => plan({ prayer: { ...schedule.prayer, offsetMin } })} options={withValue(OFFSETS, Number(schedule.prayer?.offsetMin) || 0).map(id => ({ id, label: String(id) }))} />
            </View>
          </View>
        ) : null}

        {mode === 'once' || mode === 'monthly' ? dateRow('startDate', t(mode === 'once' ? 'reminders.form.date' : 'reminders.form.startDate'), mode === 'monthly' ? t('reminders.form.monthlyHint') : undefined, false) : null}

        {mode !== 'prayer' ? (
          <View>
            <FieldLabel>{t(mode === 'interval' ? 'reminders.form.intervalStart' : 'reminders.form.times')}</FieldLabel>
            <View style={{ gap: 12 }}>
              {(mode === 'interval' ? schedule.times.slice(0, 1) : schedule.times).map((time, i) => (
                <View key={i} style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
                  <View style={well}>
                    <DateField mode='time' value={time} label={t('reminders.form.times')} onChange={value => setTime(i, value)} />
                  </View>
                  {mode !== 'interval' && schedule.times.length > 1 ? clear(t('reminders.form.removeTime'), () => plan({ times: schedule.times.filter((_, n) => n !== i) })) : null}
                </View>
              ))}
              {mode === 'interval' || mode === 'once' ? null : <SoftAction quiet icon={Plus} label={t('reminders.form.addTime')} onPress={() => plan({ times: [...schedule.times, '12:00'] })} style={{ minHeight: 46 }} />}
            </View>
            {tried && past ? warn(t('reminders.errors.past')) : null}
          </View>
        ) : null}

        {mode === 'interval' ? dateRow('startDate', t('reminders.form.startDate'), undefined, true) : null}
        {mode !== 'once' ? (
          <View>
            {dateRow('endDate', t('reminders.form.endDate'), undefined, true, { minimumDate: new Date() })}
            {tried && endsFirst ? warn(t('reminders.errors.endsFirst')) : null}
          </View>
        ) : null}

        <Soft radius={RADIUS.card} style={{ padding: 12 }}>
          <SettingRow icon={BellRing} title={t('reminders.form.important')} hint={t('reminders.form.importantHint')} value={form.priority === 'high'} onValueChange={on => set({ priority: on ? 'high' : 'normal' })} />
        </Soft>

        <SoftInput label={t('reminders.form.notes')} value={form.notes} onChangeText={notes => set({ notes })} placeholder={t('reminders.form.notesPh')} multiline inputStyle={{ minHeight: 76, maxHeight: 160 }} />
      </ScrollView>
      <View style={{ paddingHorizontal: SPACING[4], paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
        <SoftAction icon={Check} label={t('common.save')} onPress={save} />
      </View>
    </SoftSheet>
  );
}
