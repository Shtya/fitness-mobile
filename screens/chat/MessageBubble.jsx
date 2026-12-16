import React, { memo, useSyncExternalStore } from 'react';
import { Linking, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { AlertCircle, Check, CheckCheck, Clock, FileText, Play, RotateCw } from 'lucide-react-native';

import { uploadProgress } from '../../helpers/chatStore';
import { fileUrl, kindOf } from '../../helpers/chatUpload';
import { contentAlign, formatTime } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { SoftButton, softStyle } from '../../helpers/NeuRaised';
import { RADIUS, UI, getFont, withAlpha } from '../../helpers/theme';
import Avatar from '../../components/atoms/Avatar';
import VoiceNote from './VoiceNote';

const LINK = /(https?:\/\/[^\s]+)/g;
const openUrl = url => Linking.openURL(url).catch(() => {});

/** Addresses in a message open when tapped. */
function Body({ text, color, isRTL }) {
  const parts = text.split(LINK);
  return (
    <Text style={{ fontSize: 15, lineHeight: 24, fontFamily: getFont('medium', isRTL), color, textAlign: contentAlign(text, isRTL) }}>
      {parts.length === 1
        ? text
        : parts.map((part, i) =>
            i % 2 ? (
              <Text key={i} accessibilityRole='link' onPress={() => openUrl(part)} style={{ textDecorationLine: 'underline' }}>{part}</Text>
            ) : (
              part
            ),
          )}
    </Text>
  );
}

function Progress({ id, color }) {
  const value = useSyncExternalStore(uploadProgress.subscribe, () => uploadProgress.get(id));
  if (value == null) return null;
  const percent = Math.round(value * 100);
  return (
    <View accessibilityRole='progressbar' accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 4, borderRadius: RADIUS.full, backgroundColor: withAlpha(color, 0.25), marginTop: 6, overflow: 'hidden' }}>
      <View style={{ width: `${percent}%`, height: 4, borderRadius: RADIUS.full, backgroundColor: color }} />
    </View>
  );
}

function Attachments({ message, ink, width, onMedia }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const files = message.attachments ?? [];
  if (!files.length) return null;
  const pictures = files.filter(f => ['image', 'video'].includes(kindOf(f)));
  const others = files.filter(f => !pictures.includes(f));
  const many = pictures.length > 1;
  const side = many ? (width - 6) / 2 : width;
  return (
    <View style={{ gap: 6, width }}>
      {pictures.length ? (
        <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 6 }}>
          {pictures.map((file, i) => {
            const video = kindOf(file) === 'video';
            return (
              <Pressable
                key={i}
                accessibilityRole='button'
                accessibilityLabel={video ? t('chat.preview.video') : t('chat.preview.photo')}
                onPress={() => onMedia({ url: fileUrl(file), video })}
                style={{ width: side, height: many ? side : side * 0.78, borderRadius: RADIUS.md, overflow: 'hidden', backgroundColor: withAlpha(ink, 0.15), alignItems: 'center', justifyContent: 'center' }}>
                {video ? (
                  <View style={{ width: 46, height: 46, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.card }}>
                    <Play size={20} color={UI.primaryInk} strokeWidth={2.4} />
                  </View>
                ) : (
                  <Image source={{ uri: fileUrl(file) }} style={{ width: '100%', height: '100%' }} contentFit='cover' transition={150} recyclingKey={file.url || file.uri} />
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {others.map((file, i) =>
        message.messageType === 'voice' || kindOf(file) === 'audio' ? (
          <VoiceNote key={i} url={fileUrl(file)} seconds={file.duration} ink={ink} />
        ) : (
          <Pressable
            key={i}
            accessibilityRole='button'
            accessibilityLabel={`${t('chat.preview.file')}: ${file.name || ''}`}
            onPress={() => {
              // A file that is still on this phone has no address to open yet.
              if (file.url) openUrl(fileUrl(file));
            }}
            style={{ flexDirection: row, alignItems: 'center', gap: 8, padding: 8, borderRadius: RADIUS.md, backgroundColor: withAlpha(ink, 0.12) }}>
            <FileText size={20} color={ink} strokeWidth={2} />
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, lineHeight: 21, fontFamily: getFont('semiBold', isRTL), color: ink, textAlign: isRTL ? 'right' : 'left' }}>{file.name || t('chat.preview.file')}</Text>
          </Pressable>
        ),
      )}
    </View>
  );
}

/** One message. The last of a few that belong together carries the picture and the tail. */
export default memo(function MessageBubble({ message, first, last, mine, group, onHold, onRetry, onMedia }) {
  const { t, isRTL } = useTranslation();
  const { width: screen } = useWindowDimensions();
  const row = isRTL ? 'row-reverse' : 'row';
  const { sync } = message;
  const ink = mine ? UI.onPrimary : UI.text;
  const faint = mine ? withAlpha(UI.onPrimary, 0.85) : UI.textSub;
  const name = message.sender?.name || message.sender?.email;
  const tail = mine === isRTL ? 'borderBottomLeftRadius' : 'borderBottomRightRadius';
  const Status = sync === 'failed' ? AlertCircle : sync ? Clock : message.readBy ? CheckCheck : Check;
  const state = t(`chat.message.${sync || (message.readBy ? 'read' : 'sent')}`);
  const time = formatTime(message.created_at, isRTL);
  return (
    <View style={{ flexDirection: row, justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'flex-end', gap: 8, marginTop: first ? 10 : 4 }}>
      {mine ? null : <View style={{ width: 30 }}>{last ? <Avatar name={name} size={30} /> : null}</View>}
      <View style={{ maxWidth: '78%', alignItems: mine === isRTL ? 'flex-start' : 'flex-end' }}>
        <Pressable
          onLongPress={() => onHold(message)}
          delayLongPress={350}
          style={[
            softStyle(true, { on: mine ? 'brand' : 'surface', bg: mine ? UI.primary : undefined, size: 'sm', radius: RADIUS.lg }),
            last ? { [tail]: RADIUS.xs } : null,
            { paddingHorizontal: 12, paddingTop: 7, paddingBottom: 6, opacity: sync === 'waiting' ? 0.85 : 1 },
          ]}>
          {group && !mine && first ? <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 20, fontFamily: getFont('bold', isRTL), color: UI.primaryInk, textAlign: isRTL ? 'right' : 'left' }}>{name}</Text> : null}
          <Attachments message={message} ink={ink} width={Math.min(250, screen * 0.6)} onMedia={onMedia} />
          {message.content ? <Body text={message.content} color={ink} isRTL={isRTL} /> : null}
          {sync ? <Progress id={message.id} color={ink} /> : null}
          <View accessible accessibilityLabel={mine ? `${time}, ${state}` : time} style={{ flexDirection: row, alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 1 }}>
            {sync === 'waiting' ? <Text style={{ fontSize: 10.5, lineHeight: 17, fontFamily: getFont('semiBold', isRTL), color: faint }}>{state}</Text> : null}
            <Text style={{ fontSize: 10.5, lineHeight: 17, fontFamily: getFont('medium', isRTL), color: faint }}>{time}</Text>
            {mine ? <Status size={13} color={faint} strokeWidth={2.4} /> : null}
          </View>
        </Pressable>
        {sync === 'failed' ? (
          <View style={{ flexDirection: row, alignItems: 'center', gap: 8, marginTop: 8, marginBottom: 4 }}>
            <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('semiBold', isRTL), color: UI.dangerInk }}>{state}</Text>
            <SoftButton size='sm' radius={RADIUS.full} hitSlop={6} onPress={onRetry} style={{ flexDirection: row, gap: 6, height: 34, paddingHorizontal: 12 }}>
              <RotateCw size={13} color={UI.primaryInk} strokeWidth={2.4} />
              <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{t('common.retry')}</Text>
            </SoftButton>
          </View>
        ) : null}
      </View>
    </View>
  );
});
