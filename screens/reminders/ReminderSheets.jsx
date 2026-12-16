import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlarmClock, BellRing, Check, Pencil, Plus, Zap } from 'lucide-react-native';

import { dayLabel, formatTime } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { Soft } from '../../helpers/NeuRaised';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet, { SheetAction } from '../../components/atoms/SoftSheet';
import { Chips, FieldLabel, SoftAction } from '../../components/atoms/SoftControls';
import { SNOOZES } from './reminderParts';

/** A reminder that rang: done, or later. `due` is { reminder, at } or null. */
export function DueSheet({ due, snooze, onDone, onSnooze, onEdit, onClose }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const [minutes, setMinutes] = useState(snooze);
  useEffect(() => {
    if (due) setMinutes(snooze);
  }, [due, snooze]);
  // Stays drawn while the sheet goes down.
  const [shown, setShown] = useState(due);
  if (due && due !== shown) setShown(due);
  const reminder = shown?.reminder;
  const options = [...new Set([...SNOOZES, snooze])].sort((a, b) => a - b);
  return (
    <SoftSheet
      visible={!!due}
      onClose={onClose}
      icon={BellRing}
      title={t(shown?.at > Date.now() ? 'reminders.untitled' : 'reminders.dueTitle')}
      subtitle={shown?.at ? `${dayLabel(shown.at, t, isRTL)} · ${formatTime(shown.at, isRTL)}` : undefined}
      actions={<SheetAction icon={Pencil} label={t('common.edit')} onPress={() => onEdit(reminder)} />}>
      <View style={{ paddingHorizontal: SPACING[4], paddingTop: 6, paddingBottom: insets.bottom + SPACING[5], gap: SPACING[5] }}>
        <Soft up={false} radius={RADIUS['2xl']} style={{ padding: 18, gap: 4 }}>
          <Text style={{ fontSize: 18, lineHeight: 29, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{reminder?.title || t('reminders.untitled')}</Text>
          {reminder?.notes ? <Text style={{ fontSize: 13.5, lineHeight: 22, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{reminder.notes}</Text> : null}
        </Soft>
        <SoftAction icon={Check} label={t('reminders.actions.done')} onPress={() => onDone(reminder)} />
        <View>
          <FieldLabel>{t('reminders.snoozeFor')}</FieldLabel>
          <Chips value={minutes} onChange={setMinutes} options={options.map(id => ({ id, label: t('reminders.minuteCount', { count: id }) }))} />
        </View>
        <SoftAction quiet icon={AlarmClock} label={t('reminders.actions.snooze')} onPress={() => onSnooze(reminder, minutes)} />
      </View>
    </SoftSheet>
  );
}

/** One ring, some minutes from now. */
export function QuickSheet({ visible, onAdd, onClose }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(10);
  const [own, setOwn] = useState('');
  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setMinutes(10);
    setOwn('');
  }, [visible]);
  const typed = Number(own.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, ''));
  const value = own ? Math.min(typed, 7 * 24 * 60) : minutes;
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={Zap} title={t('reminders.quick.title')} subtitle={t('reminders.quick.hint')}>
      <View style={{ paddingHorizontal: SPACING[4], paddingTop: 6, paddingBottom: insets.bottom + SPACING[5], gap: SPACING[5] }}>
        <SoftInput label={t('reminders.quick.name')} value={title} onChangeText={setTitle} placeholder={t('reminders.quick.defaultTitle')} maxLength={200} returnKeyType='done' />
        <View>
          <FieldLabel>{t('reminders.quick.createIn')}</FieldLabel>
          <Chips
            value={own ? null : minutes}
            onChange={id => {
              setOwn('');
              setMinutes(id);
            }}
            options={[1, ...SNOOZES].map(id => ({ id, label: t('reminders.minuteCount', { count: id }) }))}
          />
        </View>
        <SoftInput label={t('reminders.quick.custom')} value={own} onChangeText={setOwn} placeholder='90' keyboardType='number-pad' maxLength={5} />
        <SoftAction icon={Plus} label={t('reminders.actions.add')} disabled={!value} onPress={() => onAdd(value, title.trim() || t('reminders.quick.defaultTitle'))} />
      </View>
    </SoftSheet>
  );
}
