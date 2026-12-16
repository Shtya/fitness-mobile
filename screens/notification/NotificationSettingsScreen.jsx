import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Audio } from 'expo-av';
import { AlarmClock, Bell, BellOff, BellRing, Eye, EyeOff, Hash, Layers, MapPin, Moon, Settings, Smartphone, Timer, Volume2, VolumeX } from 'lucide-react-native';

import NotificationService from '../../helpers/NotificationService';
import { planSoon } from '../../helpers/alarms';
import { useBarSpace } from '../../helpers/barSpace';
import { useChat } from '../../helpers/chatStore';
import { placeName } from '../../helpers/cities';
import { exactAlarmsAllowed, openExactAlarmSettings } from '../../helpers/exactAlarms';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, Soft, SoftButton, softStyle } from '../../helpers/NeuRaised';
import { timeKey } from '../../helpers/occurrences';
import { changePrefs, changeReminderSettings, prefsStore, setMuted, usePrefs } from '../../helpers/prefsStore';
import { remindersStore } from '../../helpers/remindersStore';
import { COLORS, RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import Avatar from '../../components/atoms/Avatar';
import DateField from '../../components/atoms/DateField';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import ScreenHeader from '../../components/atoms/ScreenHeader';
import { Card, Chips, FieldLabel, SettingRow, SoftAction } from '../../components/atoms/SoftControls';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import { titleOf } from '../chat/chatParts';
import { useUser } from '../workouts/useUser';
import CitySheet from './CitySheet';

const SNOOZES = [5, 10, 15, 30, 60];
const SOUNDS = { soft: require('../../assets/sounds/reminder_soft.wav'), drop: require('../../assets/sounds/reminder_drop.wav') };

/** Quiet hours are kept as "10:00 PM", the way the web writes them. */
function to12(time) {
  const [h, m] = time.split(':').map(Number);
  return `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

async function listen(id) {
  if (!SOUNDS[id]) return;
  try {
    await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
    const { sound } = await Audio.Sound.createAsync(SOUNDS[id], { shouldPlay: true });
    sound.setOnPlaybackStatusUpdate(status => status.didJustFinish && sound.unloadAsync());
  } catch {}
}

/** What the phone itself allows; asked again each time the user comes back from its settings. */
function usePhoneAllows() {
  const [state, setState] = useState({ notifications: true, exact: true });
  const check = useCallback(async () => {
    const notifications = !NotificationService.isAvailable || (await NotificationService.hasPermission());
    const exact = exactAlarmsAllowed();
    setState(prev => {
      if (prev.notifications === notifications && prev.exact === exact) return prev;
      planSoon();
      return { notifications, exact };
    });
  }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', s => s === 'active' && check());
    return () => sub.remove();
  }, [check]);
  return [state, check];
}

function Blocked({ icon: Icon, title, hint, action, onPress }) {
  const { isRTL } = useTranslation();
  const align = isRTL ? 'right' : 'left';
  return (
    <Soft radius={RADIUS['2xl']} style={{ padding: SPACING[4], gap: 14, borderWidth: 1.5, borderColor: UI.warning }}>
      <View accessibilityRole='alert' style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12 }}>
        <Icon size={22} color={UI.warningInk} strokeWidth={2.2} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14.5, lineHeight: 24, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>{title}</Text>
          <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>{hint}</Text>
        </View>
      </View>
      <SoftAction icon={Settings} label={action} onPress={onPress} style={{ minHeight: 48 }} />
    </Soft>
  );
}

function General({ prefs, me }) {
  const { t, isRTL } = useTranslation();
  const { conversations } = useChat(me?.id ?? null);
  const off = !prefs.notificationsEnabled;
  const row = (key, icon) => <SettingRow key={key} icon={icon} title={t(`notifSettings.rows.${key}.title`)} hint={t(`notifSettings.rows.${key}.subtitle`)} value={prefs[key]} disabled={off} onValueChange={on => changePrefs({ [key]: on })} />;
  return (
    <>
      <Card>
        <SettingRow
          icon={off ? BellOff : Bell}
          title={t('notifSettings.rows.enable.title')}
          hint={t('notifSettings.rows.enable.subtitle')}
          value={prefs.notificationsEnabled}
          onValueChange={on => {
            changePrefs({ notificationsEnabled: on });
            if (on) NotificationService.requestPermissions().then(() => planSoon());
          }}
        />
      </Card>
      <Card title={t('notifSettings.sections.alerts')} style={{ gap: 10 }}>
        {row('sound', prefs.sound ? Volume2 : VolumeX)}
        {row('vibration', Smartphone)}
        {row('badge', Hash)}
      </Card>
      <Card title={t('notifSettings.sections.appearance')} style={{ gap: 10 }}>
        {row('showPreview', prefs.showPreview ? Eye : EyeOff)}
        {row('groupByConversation', Layers)}
        {row('backgroundOnly', Moon)}
      </Card>
      <Card title={t('notifSettings.sections.muted')} hint={prefs.mutedConversationIds.length ? undefined : t('notifSettings.muted.none')} style={{ gap: 12 }}>
        {prefs.mutedConversationIds.map(id => {
          const conversation = conversations.find(c => c.id === id);
          const name = conversation ? titleOf(conversation, me?.id, t) : t('notifSettings.muted.unknown');
          return (
            <View key={id} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={name} group={!!conversation?.isGroup} size={40} on='brand' />
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, lineHeight: 23, fontFamily: getFont('semiBold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{name}</Text>
              <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={`${t('notifSettings.muted.unmute')}: ${name}`} onPress={() => setMuted(id, false)} style={{ height: 40, paddingHorizontal: 16 }}>
                <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{t('notifSettings.muted.unmute')}</Text>
              </SoftButton>
            </View>
          );
        })}
      </Card>
      <SoftAction quiet icon={Settings} label={t('notifSettings.rows.systemSettings.subtitle')} onPress={() => Linking.openSettings()} />
    </>
  );
}

function ReminderChoices({ settings, onCity }) {
  const { t, isRTL } = useTranslation();
  const snooze = Number(settings.defaultSnooze) || 10;
  const quiet = settings.quietHours || {};
  const well = [softStyle(false, { size: 'sm', radius: RADIUS.field }), { minHeight: 50, paddingHorizontal: 12, justifyContent: 'center' }];
  return (
    <>
      <Card style={{ gap: 14 }}>
        <SettingRow icon={Moon} title={t('notifSettings.reminder.quiet')} hint={t('notifSettings.reminder.quietHint')} value={settings.quietHoursEnabled} onValueChange={on => changeReminderSettings({ quietHoursEnabled: on })} />
        {settings.quietHoursEnabled ? (
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12 }}>
            {['start', 'end'].map(side => (
              <View key={side} style={{ flex: 1 }}>
                <FieldLabel style={{ marginBottom: 6 }}>{t(`notifSettings.reminder.${side === 'start' ? 'quietStart' : 'quietEnd'}`)}</FieldLabel>
                <View style={well}>
                  <DateField compact mode='time' value={timeKey(quiet[side]) || ''} label={t(`notifSettings.reminder.${side === 'start' ? 'quietStart' : 'quietEnd'}`)} onChange={time => changeReminderSettings({ quietHours: { ...quiet, [side]: to12(time) } })} />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </Card>
      <Card style={{ gap: 14 }}>
        <SettingRow icon={Volume2} title={t('notifSettings.reminder.sound')} hint={t('notifSettings.reminder.soundHint')} />
        <Chips
          value={settings.soundDefault === 'soft' || settings.soundDefault === 'drop' ? settings.soundDefault : 'chime'}
          onChange={soundDefault => {
            changeReminderSettings({ soundDefault });
            listen(soundDefault);
          }}
          options={['chime', 'soft', 'drop'].map(id => ({ id, label: t(`notifSettings.reminder.sounds.${id}`) }))}
        />
      </Card>
      <Card style={{ gap: 14 }}>
        <SettingRow icon={Timer} title={t('notifSettings.reminder.snooze')} hint={t('notifSettings.reminder.snoozeHint')} />
        <Chips value={snooze} onChange={defaultSnooze => changeReminderSettings({ defaultSnooze })} options={[...new Set([...SNOOZES, snooze])].sort((a, b) => a - b).map(id => ({ id, label: t('reminders.minuteCount', { count: id }) }))} />
      </Card>
      <Card style={{ gap: 14 }}>
        <SettingRow icon={MapPin} title={t('notifSettings.reminder.city')} hint={placeName(settings, isRTL)}>
          <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('notifSettings.reminder.changeCity')} onPress={onCity} style={{ height: 40, paddingHorizontal: 16 }}>
            <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{t('notifSettings.reminder.changeCity')}</Text>
          </SoftButton>
        </SettingRow>
        <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{t('notifSettings.reminder.zoneAuto', { zone: settings.timezone })}</Text>
      </Card>
    </>
  );
}

/** `initialTab`: chat | reminders */
export default function NotificationSettingsScreen({ onBack, initialTab = 'chat' }) {
  const { t, isRTL } = useTranslation();
  const barSpace = useBarSpace();
  const me = useUser();
  const { chat, reminders, ready, known, waiting, online, refreshing, failed } = usePrefs(me?.id ?? null);
  const [tab, setTab] = useState(initialTab === 'reminders' ? 'reminders' : 'chat');
  const [city, setCity] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [phone, check] = usePhoneAllows();
  const pull = async () => {
    setPulling(true);
    await prefsStore.refresh({ force: true, retry: true });
    setPulling(false);
  };
  const allow = async () => {
    if (!(await NotificationService.requestPermissions())) await Linking.openSettings();
    check();
  };
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: barSpace }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} progressBackgroundColor={UI.card} />}>
        <ScreenHeader icon={Bell} title={t('notifSettings.unifiedTitle')} subtitle={t('notifSettings.unifiedSubtitle')} onBack={onBack}>
          <HeaderTabs
            isRTL={isRTL}
            layout='fit'
            showCount={false}
            active={tab}
            onChange={setTab}
            tabs={[
              { key: 'chat', label: t('notifSettings.tabs.chat'), Icon: Settings },
              { key: 'reminders', label: t('notifSettings.tabs.reminders'), Icon: AlarmClock },
            ]}
          />
        </ScreenHeader>
        {ready ? <SyncLine quiet {...syncOf({ online, waiting, refreshing, failed, known })} onRetry={prefsStore.retry} /> : null}
        <View style={{ paddingHorizontal: SPACING[4], gap: SPACING[5] }}>
          {!phone.notifications ? <Blocked icon={BellOff} title={t('notifSettings.permission.denied')} hint={t('notifSettings.permission.deniedHint')} action={t('notifSettings.permission.openSettings')} onPress={allow} /> : null}
          {phone.notifications && !phone.exact ? <Blocked icon={BellRing} title={t('notifSettings.exact.title')} hint={t('notifSettings.exact.hint')} action={t('notifSettings.exact.action')} onPress={openExactAlarmSettings} /> : null}
          {!ready ? (
            <Pulse style={{ gap: SPACING[5] }}>
              {[0, 1, 2].map(i => (
                <Soft key={i} radius={RADIUS['2xl']} style={{ padding: 18, gap: 16, alignItems: 'flex-end' }}>
                  <Bone w='40%' h={14} />
                  <Bone w='75%' h={12} />
                </Soft>
              ))}
            </Pulse>
          ) : tab === 'chat' ? (
            <General prefs={chat} me={me} />
          ) : (
            <ReminderChoices settings={reminders} onCity={() => setCity(true)} />
          )}
        </View>
      </ScrollView>
      {/* Outside the list: inside it, the sheet scrolls away with it. */}
      <CitySheet
        visible={city}
        value={reminders}
        onClose={() => setCity(false)}
        onPick={async place => {
          setCity(false);
          await changeReminderSettings(place);
          // The prayer times of the old city are not these.
          await prefsStore.sendNow();
          remindersStore.refresh({ force: true });
        }}
      />
    </View>
  );
}
