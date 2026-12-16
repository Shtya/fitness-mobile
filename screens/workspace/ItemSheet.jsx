import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarPlus, Check, Trash2, X } from 'lucide-react-native';

import { timeKey } from '../../helpers/occurrences';
import { useTranslation } from '../../helpers/i18n';
import { SoftButton, softStyle } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI } from '../../helpers/theme';
import DateField from '../../components/atoms/DateField';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet, { SheetAction } from '../../components/atoms/SoftSheet';
import { Chips, FieldLabel, SoftAction } from '../../components/atoms/SoftControls';
import { WEEKDAYS, weekOrder } from './calendarParts';

const REPEATS = ['none', 'daily', 'weekly', 'monthly', 'every_x_days', 'custom'];
const EVERY = [2, 3, 4, 5, 6, 7, 10, 14];

const formOf = (item, date) => ({
  title: item?.title || '',
  note: item?.note || '',
  type: item?.type || 'task',
  startDate: item?.startDate || date,
  startTime: timeKey(item?.startTime) || '',
  recurrence: item?.recurrence || 'none',
  recurrenceInterval: item?.recurrenceInterval || 1,
  recurrenceDays: item?.recurrenceDays || [],
});

/** Adds or changes an item. `item` is null when closed and {} for a new one. */
export default function ItemSheet({ item, date, types, onSave, onDelete, onClose }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState(() => formOf(item, date));
  const [tried, setTried] = useState(false);
  const isNew = !item?.id;

  useEffect(() => {
    if (!item) return;
    setForm(formOf(item, date));
    setTried(false);
    // The day may change under an open sheet; what was typed stays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const set = patch => setForm(prev => ({ ...prev, ...patch }));
  const noTitle = !form.title.trim();
  const noDays = form.recurrence === 'custom' && !form.recurrenceDays.length;

  const save = () => {
    setTried(true);
    if (noTitle || noDays) return;
    const simple = ['none', 'daily', 'weekly', 'monthly', 'custom'].includes(form.recurrence);
    onSave({
      title: form.title.trim(),
      note: form.note.trim(),
      type: form.type,
      startDate: form.startDate,
      startTime: form.startTime || null,
      recurrence: form.recurrence,
      // A different step set on the web stays as it is.
      recurrenceInterval: simple && form.recurrence !== item?.recurrence ? 1 : form.recurrenceInterval || 1,
      recurrenceDays: form.recurrence === 'custom' ? form.recurrenceDays : [],
    });
  };
  const setRepeat = recurrence => set({ recurrence, recurrenceInterval: recurrence === 'every_x_days' ? Math.max(2, form.recurrenceInterval) : recurrence === item?.recurrence ? item?.recurrenceInterval || 1 : 1 });

  const well = [softStyle(false, { size: 'sm', radius: RADIUS.field }), { flex: 1, minHeight: 50, paddingHorizontal: 14 }];
  const every = EVERY.includes(form.recurrenceInterval) || form.recurrenceInterval < 2 ? EVERY : [...EVERY, form.recurrenceInterval].sort((a, b) => a - b);
  return (
    <SoftSheet
      visible={!!item}
      onClose={onClose}
      icon={CalendarPlus}
      title={t(isNew ? 'calendar.addNewItem' : 'calendar.editItem')}
      height={0.88}
      actions={isNew ? null : <SheetAction icon={Trash2} color={UI.dangerInk} label={t('common.delete')} onPress={() => onDelete(item)} />}>
      <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: 6, paddingBottom: SPACING[6], gap: SPACING[5] }}>
        <SoftInput label={t('calendar.titleLabel')} value={form.title} onChangeText={title => set({ title })} placeholder={t('calendar.enterTitle')} maxLength={255} autoFocus={isNew} returnKeyType='done' error={tried && noTitle ? t('calendar.needTitle') : null} />
        <View>
          <FieldLabel>{t('calendar.type')}</FieldLabel>
          <Chips value={form.type} onChange={type => set({ type })} options={types.map(x => ({ id: x.id, label: x.label, icon: x.Icon, color: x.hex }))} />
        </View>
        <View>
          <FieldLabel>{t('calendar.startDate')}</FieldLabel>
          <View style={well}>
            <DateField value={form.startDate} label={t('calendar.startDate')} onChange={startDate => set({ startDate })} />
          </View>
        </View>
        <View>
          <FieldLabel hint={t(form.startTime ? 'calendar.timeHint' : 'calendar.noTimeHint')}>{t('calendar.startTime')}</FieldLabel>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
            <View style={well}>
              <DateField mode='time' value={form.startTime} label={t('calendar.startTime')} placeholder={t('calendar.noTime')} onChange={startTime => set({ startTime })} />
            </View>
            {form.startTime ? (
              <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('calendar.clearTime')} onPress={() => set({ startTime: '' })} style={{ width: 44, height: 44 }}>
                <X size={17} color={UI.textSub} strokeWidth={2.4} />
              </SoftButton>
            ) : null}
          </View>
        </View>
        <View>
          <FieldLabel>{t('calendar.recurrence')}</FieldLabel>
          <Chips value={form.recurrence} onChange={setRepeat} options={REPEATS.map(id => ({ id, label: t(`calendar.recurrenceOptions.${id}`) }))} />
        </View>
        {form.recurrence === 'every_x_days' ? (
          <View>
            <FieldLabel>{t('calendar.repeatEveryDays')}</FieldLabel>
            <Chips value={form.recurrenceInterval} onChange={recurrenceInterval => set({ recurrenceInterval })} options={every.map(id => ({ id, label: String(id) }))} />
          </View>
        ) : null}
        {form.recurrence === 'custom' ? (
          <View>
            <FieldLabel hint={tried && noDays ? t('calendar.needDays') : undefined}>{t('calendar.selectDays')}</FieldLabel>
            <Chips value={form.recurrenceDays} onChange={recurrenceDays => set({ recurrenceDays })} options={weekOrder.map(id => ({ id, label: t(`calendar.weekdays.${WEEKDAYS[id]}`) }))} />
          </View>
        ) : null}
        <SoftInput label={t('calendar.note')} value={form.note} onChangeText={note => set({ note })} placeholder={t('calendar.addNote')} multiline inputStyle={{ minHeight: 76, maxHeight: 160 }} />
      </ScrollView>
      <View style={{ paddingHorizontal: SPACING[4], paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
        <SoftAction icon={Check} label={t(isNew ? 'calendar.add' : 'calendar.save')} onPress={save} />
      </View>
    </SoftSheet>
  );
}
