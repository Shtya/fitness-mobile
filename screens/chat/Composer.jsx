import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Keyboard, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import Reanimated, { FadeIn, ZoomIn, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Audio } from 'expo-av';
import { Image } from 'expo-image';
import { Camera, FileText, Image as ImageIcon, Mic, Paperclip, Plus, Send, Smile, Video, X } from 'lucide-react-native';

import { iAmTyping, sendChatMessage, setDraft } from '../../helpers/chatStore';
import { pickedFiles } from '../../helpers/chatUpload';
import Logger from '../../helpers/logger';
import { spoken, useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { Alert } from '../../components/atoms/SoftAlert';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import { clock } from './VoiceNote';

const EMOJI = [
  '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🥴 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥺 😢 😭 😤 😠 😡 💀',
  '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👋 🤚 🖐️ ✋ 💪 🦾 🦿 ✍️ 🤳 🫶 🤝 🙌 👏 🫵 🤜 🤛 👊 ✊ 🙏 🤲 👐',
  '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟',
  '🏋️ 🏃 🚴 🏊 🧘 ⚽ 🏀 🎾 🥊 🏆 🥇 🥈 🥉 🎖️ 🏅 🎯 🥗 🍎 🍌 🥑 🍗 🥚 🥛 💧 ☕ 🔥 ⭐ 🌟 ✨ ☀️ 🌙 🎉 🎊 🎁',
].map(set => set.split(' '));
const MAX_RECORD = 5 * 60;

const ROUND = { width: 46, height: 46 };
const Glyph = ({ icon: Icon, color = UI.primaryInk }) => <Icon size={19} color={color} strokeWidth={2.3} />;

/** Without the permission only the phone's own settings can help. */
function refusedAccess(t, body) {
  Alert.alert(t('chat.alerts.permissionTitle'), body, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('chat.alerts.openSettings'), onPress: () => Linking.openSettings() },
  ]);
}

function EmojiSheet({ visible, onClose, onPick }) {
  const { t, isRTL } = useTranslation();
  const [set, setSet] = useState(0);
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={Smile} title={t('chat.emoji')} height={0.5}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12, paddingHorizontal: SPACING[4], paddingBottom: 12 }}>
        {EMOJI.map((list, i) => (
          <SoftButton key={i} size='sm' selected={i === set} accessibilityRole='tab' accessibilityState={{ selected: i === set }} onPress={() => setSet(i)} style={{ flex: 1, height: 46 }}>
            <Text style={{ fontSize: 22 }}>{list[0]}</Text>
          </SoftButton>
        ))}
      </View>
      <FlatList
        key={set}
        style={{ flex: 1 }}
        data={EMOJI[set]}
        numColumns={7}
        keyExtractor={e => e}
        contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingBottom: 30 }}
        renderItem={({ item }) => (
          <Pressable accessibilityRole='button' accessibilityLabel={item} onPress={() => onPick(item)} style={({ pressed }) => ({ width: `${100 / 7}%`, height: 50, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
            <Text style={{ fontSize: 28 }}>{item}</Text>
          </Pressable>
        )}
      />
    </SoftSheet>
  );
}

function AttachSheet({ visible, onClose, onPick }) {
  const { t, isRTL } = useTranslation();
  const choices = [
    ['library', ImageIcon, t('chat.attach.photoLibrary')],
    ['camera', Camera, t('chat.attach.camera')],
    ['file', FileText, t('chat.attach.document')],
  ];
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={Paperclip} title={t('chat.attach.title')} subtitle={t('chat.attach.hint')} height={0.36}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 14, paddingHorizontal: SPACING[4], paddingTop: 8 }}>
        {choices.map(([kind, icon, label]) => (
          <SoftButton key={kind} accessibilityLabel={label} onPress={() => onPick(kind)} radius={RADIUS.card} style={{ flex: 1, minHeight: 116, gap: 10, paddingHorizontal: 6 }}>
            <Soft on='brand' size='sm' radius={RADIUS.full} style={{ width: 50, height: 50, alignItems: 'center', justifyContent: 'center' }}>
              <Glyph icon={icon} color={UI.onPrimary} />
            </Soft>
            <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('semiBold', isRTL), color: UI.text }}>{label}</Text>
          </SoftButton>
        ))}
      </View>
    </SoftSheet>
  );
}

/** What was picked, before it is sent. */
function Picked({ files, onRemove }) {
  const { isRTL } = useTranslation();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps='handled' contentContainerStyle={{ flexGrow: 1, flexDirection: isRTL ? 'row-reverse' : 'row', gap: 14, paddingHorizontal: 8, paddingTop: 10, paddingBottom: 12 }}>
      {files.map((file, i) => (
        <Reanimated.View key={file.uri} entering={ZoomIn.duration(160)}>
          <Soft size='sm' radius={RADIUS.md} style={{ width: 72, height: 72, padding: 4 }}>
            {file.kind === 'image' ? (
              <Image source={{ uri: file.uri }} style={{ flex: 1, borderRadius: RADIUS.sm }} contentFit='cover' accessibilityLabel={file.name} />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                <Glyph icon={file.kind === 'video' ? Video : FileText} />
                <Text numberOfLines={1} style={{ maxWidth: 60, fontSize: 10, lineHeight: 15, fontFamily: getFont('medium', false), color: UI.textSub }}>{file.name}</Text>
              </View>
            )}
          </Soft>
          <View style={{ position: 'absolute', top: -8, right: -8 }}>
            <SoftButton size='sm' radius={RADIUS.full} hitSlop={8} accessibilityLabel={`${spoken('delete', isRTL)}: ${file.name}`} onPress={() => onRemove(i)} style={{ width: 26, height: 26 }}>
              <X size={13} color={UI.dangerInk} strokeWidth={2.6} />
            </SoftButton>
          </View>
        </Reanimated.View>
      ))}
    </ScrollView>
  );
}

/** In place of the field while a voice note is recorded. */
function Recorder({ onCancel, onDone }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const [seconds, setSeconds] = useState(0);
  const blink = useSharedValue(1);
  const dot = useAnimatedStyle(() => ({ opacity: blink.value }));
  useEffect(() => {
    blink.value = withRepeat(withTiming(0.25, { duration: 600 }), -1, true);
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => {
      clearInterval(timer);
      cancelAnimation(blink);
    };
  }, [blink]);
  useEffect(() => {
    if (seconds >= MAX_RECORD) onDone(seconds);
  }, [seconds, onDone]);
  return (
    <Reanimated.View entering={FadeIn.duration(160)} style={{ flex: 1, flexDirection: row, alignItems: 'center', gap: 12 }}>
      <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('common.cancel')} onPress={onCancel} style={ROUND}>
        <Glyph icon={X} color={UI.dangerInk} />
      </SoftButton>
      <Soft up={false} size='sm' radius={RADIUS.full} style={{ flex: 1, minHeight: 50, flexDirection: row, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <Reanimated.View style={[{ width: 10, height: 10, borderRadius: RADIUS.full, backgroundColor: UI.danger }, dot]} />
        <Text style={{ fontSize: 15, lineHeight: 24, fontFamily: getFont('bold', false), color: UI.text }}>{clock(seconds)}</Text>
        <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('medium', isRTL), color: UI.textSub }}>{t('chat.recording')}</Text>
      </Soft>
      <SoftButton on='brand' bg={UI.buttonColors[0]} size='sm' radius={RADIUS.full} accessibilityLabel={t('chat.send')} onPress={() => onDone(seconds)} style={ROUND}>
        <Glyph icon={Send} color={UI.onButton} />
      </SoftButton>
    </Reanimated.View>
  );
}

export default memo(function Composer({ conversationId, draft, online, bottomInset, onSent }) {
  const { t, isRTL } = useTranslation();
  const [text, setText] = useState(draft || '');
  const [files, setFiles] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [recording, setRecording] = useState(false);
  const closeSheet = useCallback(() => setSheet(null), []);

  // ── The half-written message stays with its conversation ──
  const latest = useRef(text);
  useEffect(() => {
    latest.current = text;
    const timer = setTimeout(() => setDraft(conversationId, text), 500);
    return () => clearTimeout(timer);
  }, [text, conversationId]);
  useEffect(() => () => setDraft(conversationId, latest.current), [conversationId]);

  const send = () => {
    if (!text.trim() && !files.length) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sendChatMessage(conversationId, { text, files });
    setText('');
    setFiles([]);
    setDraft(conversationId, '');
    onSent(false);
  };

  // ── Files ──
  const add = assets => {
    const { files: good, tooBig } = pickedFiles(assets, files.length);
    setFiles(prev => [...prev, ...good]);
    if (tooBig.length) Alert.alert(t('chat.alerts.tooBigTitle'), t('chat.alerts.tooBig', { names: tooBig.join(isRTL ? '، ' : ', ') }));
    else if (assets.length > good.length) Alert.alert(t('chat.alerts.tooManyTitle'), t('chat.alerts.tooMany'));
  };
  const pick = async kind => {
    setSheet(null);
    try {
      if (kind === 'file') {
        const result = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
        if (result.assets?.length) add(result.assets);
        return;
      }
      if (kind === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        refusedAccess(t, t('chat.alerts.cameraPermission'));
        return;
      }
      const result =
        kind === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: 120 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 6, quality: 0.8 });
      if (!result.canceled && result.assets?.length) add(result.assets);
    } catch (e) {
      Logger.warn('Attach', e?.message);
      Alert.alert(t('chat.alerts.errorTitle'), t('chat.alerts.pickFailed'));
    }
  };

  // ── Voice ──
  const active = useRef(null);
  const record = async () => {
    try {
      if (!(await Audio.requestPermissionsAsync()).granted) {
        refusedAccess(t, t('chat.alerts.micPermission'));
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording: made } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      active.current = made;
      setRecording(true);
    } catch (e) {
      Logger.warn('Recording', e?.message);
      Alert.alert(t('chat.alerts.errorTitle'), t('chat.alerts.recordFailed'));
    }
  };
  const stop = useCallback(async () => {
    const made = active.current;
    if (!made) return null;
    active.current = null;
    await made.stopAndUnloadAsync().catch(() => {});
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true }).catch(() => {});
    return made.getURI();
  }, []);
  const cancelVoice = useCallback(() => {
    setRecording(false);
    stop();
  }, [stop]);
  const sendVoice = useCallback(
    async seconds => {
      setRecording(false);
      const uri = await stop();
      if (!uri || seconds < 1) return;
      const ext = (uri.match(/\.([a-z0-9]+)$/i)?.[1] || 'm4a').toLowerCase();
      // 'audio/m4a' is not a real type, and players refuse it.
      const mimeType = ['m4a', 'mp4'].includes(ext) ? 'audio/mp4' : `audio/${ext}`;
      const { files: voice } = pickedFiles([{ uri, name: `voice-${Date.now()}.${ext}`, mimeType, duration: seconds, voice: true }]);
      sendChatMessage(conversationId, { files: voice, voice: true });
      onSent(false);
    },
    [conversationId, onSent, stop],
  );
  // Leaving the conversation ends the recording; it is not sent.
  useEffect(
    () => () => {
      stop();
    },
    [stop],
  );

  const full = !!text.trim() || files.length > 0;
  return (
    <>
      <View style={{ backgroundColor: NEU_PAGE, paddingHorizontal: SPACING[3], paddingTop: 6, paddingBottom: Math.max(bottomInset, 10) }}>
        {files.length ? <Picked files={files} onRemove={i => setFiles(prev => prev.filter((_, n) => n !== i))} /> : null}
        <Soft size='lg' radius={RADIUS['2xl']} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 10, padding: 9 }}>
          {recording ? (
            <Recorder onCancel={cancelVoice} onDone={sendVoice} />
          ) : (
            <>
              <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('chat.attach.title')} onPress={() => setSheet('attach')} style={[ROUND, { marginBottom: 2 }]}>
                <Glyph icon={Plus} />
              </SoftButton>
              <SoftInput
                style={{ flex: 1 }}
                radius={RADIUS['2xl']}
                value={text}
                onChangeText={value => {
                  setText(value);
                  if (value) iAmTyping(conversationId);
                }}
                multiline
                maxLength={4000}
                placeholder={t(online ? 'chat.composer.placeholder' : 'chat.composer.offline')}
                inputStyle={{ maxHeight: 116 }}
                after={
                  <Pressable
                    accessibilityRole='button'
                    accessibilityLabel={t('chat.emoji')}
                    hitSlop={12}
                    onPress={() => {
                      Keyboard.dismiss();
                      setSheet('emoji');
                    }}
                    style={{ height: 46, justifyContent: 'center' }}>
                    <Smile size={20} color={UI.textSub} strokeWidth={2.1} />
                  </Pressable>
                }
              />
              {full ? (
                <SoftButton on='brand' bg={UI.buttonColors[0]} size='sm' radius={RADIUS.full} accessibilityLabel={t('chat.send')} onPress={send} style={[ROUND, { marginBottom: 2 }]}>
                  <Glyph icon={Send} color={UI.onButton} />
                </SoftButton>
              ) : (
                <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('chat.record')} onPress={record} style={[ROUND, { marginBottom: 2 }]}>
                  <Glyph icon={Mic} />
                </SoftButton>
              )}
            </>
          )}
        </Soft>
      </View>
      <EmojiSheet visible={sheet === 'emoji'} onClose={closeSheet} onPick={e => setText(prev => prev + e)} />
      <AttachSheet visible={sheet === 'attach'} onClose={closeSheet} onPick={pick} />
    </>
  );
});
