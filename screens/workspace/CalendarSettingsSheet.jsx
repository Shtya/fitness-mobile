import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarClock, Pause, Play, Plus, RotateCcw, Settings, Timer, Trash2, Trophy, Volume2, VolumeX } from 'lucide-react-native';

import apiClient from '../../helpers/apiClient';
import { calendarStore, changeCommitment, setCalendarSound } from '../../helpers/calendarStore';
import { dayKey, formatDateTime } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { Soft, SoftButton, softStyle } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { Alert } from '../../components/atoms/SoftAlert';
import DateField from '../../components/atoms/DateField';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import { Card, SettingRow, SoftAction } from '../../components/atoms/SoftControls';

const two = n => String(n).padStart(2, '0');

/** How long the commitment has been running, second by second. */
function Elapsed({ from }) {
  const { t, isRTL } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const total = Math.max(0, Math.floor((now - from) / 1000));
  const days = Math.floor(total / 86400);
  const reached = days >= 30 ? 'month' : days >= 7 ? 'week' : days >= 1 ? 'day' : null;
  return (
    <Soft up={false} radius={RADIUS.xl} style={{ alignItems: 'center', paddingVertical: 16, gap: 2 }}>
      {days ? <Text style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{t('calendar.dayCount', { count: days })}</Text> : null}
      <Text style={{ fontSize: 30, lineHeight: 42, fontFamily: getFont('bold', false), color: UI.text, fontVariant: ['tabular-nums'] }}>{`${two(Math.floor((total % 86400) / 3600))}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`}</Text>
      {reached ? (
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
          <Trophy size={14} color={UI.warningInk} strokeWidth={2.2} />
          <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('semiBold', isRTL), color: UI.warningInk }}>{t(`calendar.milestone.${reached}`)}</Text>
        </View>
      ) : null}
    </Soft>
  );
}

function Commitment({ commitment }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const [past, setPast] = useState(null); // { date, time } while choosing an earlier start
  const { isRunning, startTimeMs } = commitment;
  const well = [softStyle(false, { size: 'sm', radius: RADIUS.field }), { flex: 1, paddingHorizontal: 12 }];
  const startPast = () => {
    const at = new Date(`${past?.date}T${past?.time}:00`).getTime();
    if (at > Date.now()) return Alert.alert(t('calendar.commitment'), t('calendar.futureStart'));
    setPast(null);
    changeCommitment('start', at);
  };
  const reset = () =>
    Alert.alert(t('calendar.resetTitle'), t('common.cannotUndo'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('calendar.reset'), style: 'destructive', onPress: () => changeCommitment('reset') },
    ]);
  return (
    <Card style={{ gap: 14 }}>
      <SettingRow icon={Timer} title={t('calendar.commitment')} hint={startTimeMs ? `${t(isRunning ? 'calendar.commitmentSince' : 'calendar.commitmentPaused')} · ${formatDateTime(startTimeMs, isRTL)}` : t('calendar.commitmentHint')} />
      {isRunning && startTimeMs ? <Elapsed from={startTimeMs} /> : null}
      {past ? (
        <>
          <View style={{ flexDirection: row, gap: 12 }}>
            <View style={well}><DateField compact value={past.date} label={t('calendar.startDate')} maximumDate={new Date()} onChange={date => setPast(p => ({ ...p, date }))} /></View>
            <View style={well}><DateField mode='time' value={past.time} label={t('calendar.startTime')} onChange={time => setPast(p => ({ ...p, time }))} /></View>
          </View>
          <View style={{ flexDirection: row, gap: 12 }}>
            <SoftAction quiet label={t('common.cancel')} onPress={() => setPast(null)} style={{ flex: 1 }} />
            <SoftAction icon={Play} label={t('calendar.start')} onPress={startPast} style={{ flex: 1 }} />
          </View>
        </>
      ) : (
        <View style={{ flexDirection: row, gap: 12 }}>
          {isRunning ? (
            <SoftAction icon={Pause} label={t('calendar.pause')} onPress={() => changeCommitment('pause')} style={{ flex: 1 }} />
          ) : (
            <SoftAction icon={Play} label={t('calendar.startNow')} onPress={() => changeCommitment('start')} style={{ flex: 1 }} />
          )}
          {startTimeMs ? (
            <SoftAction quiet icon={RotateCcw} label={t('calendar.reset')} onPress={reset} style={{ flex: 1 }} />
          ) : (
            <SoftAction quiet icon={CalendarClock} label={t('calendar.startFrom')} onPress={() => setPast({ date: dayKey(new Date()), time: '08:00' })} style={{ flex: 1 }} />
          )}
        </View>
      )}
    </Card>
  );
}

/** The organization's own types. Only its admins may change them, and only online. */
function CustomTypes({ types, online }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const change = async run => {
    if (!online) return Alert.alert(t('calendar.customTypes'), t('common.networkError'));
    setBusy(true);
    try {
      await run();
      await calendarStore.refresh({ force: true });
      setName('');
    } catch {
      Alert.alert(t('calendar.customTypes'), t('common.networkError'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={t('calendar.customTypes')} style={{ gap: 12 }}>
      {types.filter(x => x.custom).map(x => (
        <SettingRow key={x.id} icon={x.Icon} title={x.label}>
          <SoftButton
            size='sm'
            radius={RADIUS.full}
            disabled={busy}
            accessibilityLabel={`${t('common.delete')}: ${x.label}`}
            onPress={() =>
              Alert.alert(t('common.deleteTitle', { name: x.label }), t('common.cannotUndo'), [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('common.delete'), style: 'destructive', onPress: () => change(() => apiClient.delete(`/calendar/types/${x.id}`)) },
              ])
            }
            style={{ width: 40, height: 40 }}>
            <Trash2 size={16} color={UI.dangerInk} strokeWidth={2.2} />
          </SoftButton>
        </SettingRow>
      ))}
      <View style={{ flexDirection: row, alignItems: 'center', gap: 12 }}>
        <SoftInput style={{ flex: 1 }} value={name} onChangeText={setName} placeholder={t('calendar.typeName')} maxLength={60} />
        <SoftButton on='brand' bg={UI.buttonColors[0]} size='sm' radius={RADIUS.full} disabled={busy || !name.trim()} accessibilityLabel={t('calendar.add')} onPress={() => change(() => apiClient.post('/calendar/types', { name: name.trim(), color: COLORS.primary[500], isActive: true }))} style={{ width: 48, height: 48 }}>
          <Plus size={20} color={UI.onButton} strokeWidth={2.5} />
        </SoftButton>
      </View>
    </Card>
  );
}

export default function CalendarSettingsSheet({ visible, calendar, me, types, onClose }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { soundEnabled, commitment, online } = calendar;
  const admin = /admin/i.test(String(me?.role || ''));
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={Settings} title={t('calendar.settings')} height={0.8}>
      <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: 6, paddingBottom: insets.bottom + SPACING[6], gap: SPACING[5] }}>
        <Card>
          <SettingRow icon={soundEnabled ? Volume2 : VolumeX} title={t('calendar.sound')} hint={t('calendar.soundHint')} value={soundEnabled} onValueChange={setCalendarSound} />
        </Card>
        <Commitment commitment={commitment} />
        {admin ? <CustomTypes types={types} online={online} /> : null}
      </ScrollView>
    </SoftSheet>
  );
}
