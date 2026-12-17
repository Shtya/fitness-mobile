import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import Reanimated, { ZoomIn, ZoomOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ban, Bell, BellOff, ChevronDown, CloudOff, Flag, MessageCircle, MoreVertical, RotateCw, Trash2 } from 'lucide-react-native';

import { blockPerson, discardMessage, loadOlder, loadThread, reportContent, retryMessage, waitingMessages } from '../../helpers/chatStore';
import { setMuted, usePrefs } from '../../helpers/prefsStore';
import { dayLabel } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { useBarSpace } from '../../helpers/barSpace';
import { useKeyboardHeight } from '../../helpers/useKeyboard';
import { NEU_PAGE, badgeHost, Soft, SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont, readableOn } from '../../helpers/theme';
import { Alert } from '../../components/atoms/SoftAlert';
import Avatar from '../../components/atoms/Avatar';
import { useChoiceSheet } from '../../components/atoms/ChoiceSheet';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import { otherOf, threadRows, titleOf } from './chatParts';
import Composer from './Composer';
import MediaViewer from './MediaViewer';
import MessageBubble from './MessageBubble';

const NONE = [];

function Loading() {
  const { isRTL } = useTranslation();
  return (
    <Pulse style={{ flex: 1, justifyContent: 'flex-end', gap: 12, padding: SPACING[4] }}>
      {[['52%', 44], ['38%', 44, true], ['66%', 66], ['48%', 44, true], ['58%', 44], ['34%', 44, true]].map(([w, h, mine], i) => (
        <Bone key={i} w={w} h={h} radius={RADIUS.lg} style={{ alignSelf: !!mine === isRTL ? 'flex-start' : 'flex-end' }} />
      ))}
    </Pulse>
  );
}

function DayPill({ value }) {
  const { t, isRTL } = useTranslation();
  return (
    <Soft up={false} size='sm' radius={RADIUS.full} style={{ alignSelf: 'center', marginVertical: 14, paddingHorizontal: 14, paddingVertical: 4 }}>
      <Text style={{ fontSize: 11.5, lineHeight: 19, fontFamily: getFont('semiBold', isRTL), color: UI.textSub }}>{dayLabel(value, t, isRTL)}</Text>
    </Soft>
  );
}

function MoreLine({ online }) {
  const { t, isRTL } = useTranslation();
  if (online) return <Pulse style={{ alignItems: 'center', paddingVertical: 16 }}><Bone w={90} h={10} /></Pulse>;
  return <Text style={{ paddingVertical: 14, textAlign: 'center', fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub }}>{t('chat.olderOffline')}</Text>;
}

export default function Thread({ id, conversation, chat, me, wide, onClose }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  // Beside the list the tab bar stays: the message box sits above it.
  const barSpace = useBarSpace(8);
  const keyboard = useKeyboardHeight();
  const { mutedConversationIds } = usePrefs(me?.id ?? null).chat;
  const [choiceSheet, ask] = useChoiceSheet();
  const [media, setMedia] = useState(null);
  const listRef = useRef(null);
  // The bar is not here on a phone, and Android's back closes the conversation first.
  useHideFloatingBar(!wide, onClose);

  const { threads, waiting, online, typing, present, loadingThread, drafts } = chat;
  const thread = threads[id];
  const saved = thread?.messages ?? NONE;
  const state = loadingThread?.[id];
  const messages = useMemo(() => {
    const unsent = waitingMessages(id, waiting, me, online, saved);
    return unsent.length ? [...saved, ...unsent] : saved;
  }, [id, waiting, me, online, saved]);
  const rows = useMemo(() => threadRows(messages), [messages]);

  const other = otherOf(conversation, me?.id);
  const title = titleOf(conversation, me?.id, t);
  const muted = mutedConversationIds.includes(id);
  const here = !!present?.[other?.id];

  // ── Away from the newest message ──
  const [away, setAway] = useState(false);
  const [seenUpTo, setSeenUpTo] = useState(null);
  const newestAt = saved[saved.length - 1]?.created_at;
  const onScroll = e => {
    const far = e.nativeEvent.contentOffset.y > 320;
    if (far === away) return;
    setAway(far);
    if (far) setSeenUpTo(newestAt);
  };
  const missed = away && seenUpTo ? saved.filter(m => m.created_at > seenUpTo && m.sender?.id !== me?.id).length : 0;
  const toNewest = useCallback((animated = true) => listRef.current?.scrollToOffset({ offset: 0, animated }), []);

  // ── Report, block, mute ──
  const report = useCallback(
    message => {
      const send = async reason => {
        try {
          await reportContent({ conversationId: id, messageId: message?.id, reportedUserId: message?.sender?.id || other?.id, reason });
          Alert.alert(t('chatModeration.reportTitle'), t('chatModeration.reportSuccess'));
        } catch {
          Alert.alert(t('chatModeration.reportTitle'), t('chatModeration.reportFailed'));
        }
      };
      ask({
        title: t('chatModeration.reportTitle'),
        message: t('chatModeration.reportBody'),
        options: [['spam', 'reportSpam'], ['abuse', 'reportAbuse'], ['inappropriate', 'reportInappropriate']].map(([reason, label]) => ({ label: t(`chatModeration.${label}`), onPress: () => send(reason) })),
      });
    },
    [ask, id, other?.id, t],
  );
  const block = () =>
    Alert.alert(t('chatModeration.blockTitle'), t('chatModeration.blockBody'), [
      { text: t('chatModeration.cancel'), style: 'cancel' },
      {
        text: t('chatModeration.blockConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            await blockPerson(other?.id, id);
            onClose();
          } catch {
            Alert.alert(t('chatModeration.block'), t('chatModeration.blockFailed'));
          }
        },
      },
    ]);
  const menu = () =>
    ask({
      title,
      options: [
        { icon: muted ? Bell : BellOff, label: t(muted ? 'chat.unmute' : 'chat.mute'), onPress: () => setMuted(id, !muted) },
        ...(other ? [{ icon: Flag, label: t('chatModeration.report'), onPress: () => report(null) }, { icon: Ban, label: t('chatModeration.block'), destructive: true, onPress: block }] : []),
      ],
    });

  const onHold = useCallback(
    message => {
      if (message.sync === 'failed') {
        ask({
          title: t('chat.message.failedTitle'),
          options: [
            { icon: RotateCw, label: t('common.retry'), onPress: retryMessage },
            { icon: Trash2, label: t('chat.message.discard'), destructive: true, onPress: () => discardMessage(message.id) },
          ],
        });
      } else if (message.sender?.id && message.sender.id !== me?.id) report(message);
    },
    [ask, me?.id, report, t],
  );

  const renderItem = useCallback(
    ({ item }) =>
      item.day ? (
        <DayPill value={item.day} />
      ) : (
        <MessageBubble message={item.message} first={item.first} last={item.last} mine={item.message.sender?.id === me?.id} group={!!conversation?.isGroup} onHold={onHold} onRetry={retryMessage} onMedia={setMedia} />
      ),
    [me?.id, conversation?.isGroup, onHold],
  );

  let body;
  if (rows.length) {
    body = (
      <FlatList
        ref={listRef}
        inverted
        style={{ flex: 1 }}
        data={rows}
        keyExtractor={r => r.key}
        renderItem={renderItem}
        initialNumToRender={14}
        maxToRenderPerBatch={10}
        windowSize={9}
        // Someone reading older messages stays where they are when a new one arrives.
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 120 }}
        contentContainerStyle={{ paddingVertical: SPACING[3], paddingHorizontal: SPACING[4] }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='interactive'
        onScroll={onScroll}
        scrollEventThrottle={100}
        onEndReached={() => loadOlder(id)}
        onEndReachedThreshold={1.2}
        ListFooterComponent={thread?.hasMore ? <MoreLine online={online} /> : null}
      />
    );
  } else if (!chat.ready || state === 'loading' || (online && !thread && state !== 'failed')) body = <Loading />;
  else if (state === 'failed') body = <LoadErrorView onRetry={() => loadThread(id)} style={{ flex: 1 }} />;
  else if (!online && !thread) body = <StateView icon={CloudOff} title={t('chat.notSavedTitle')} hint={t('chat.notSavedHint')} style={{ flex: 1 }} />;
  else body = <StateView icon={MessageCircle} title={t('chat.noMessagesYet')} hint={t('chat.sayHello')} style={{ flex: 1 }} />;

  let subtitle;
  if (typing?.[id]) subtitle = t('chat.header.typing');
  else if (here) subtitle = t('chat.header.online');
  else if (conversation?.isGroup) subtitle = t('chat.header.members', { count: conversation.people.length });

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE, paddingBottom: keyboard }}>
      <ScreenHeader
        onBack={wide ? undefined : onClose}
        leading={<Avatar name={title} group={conversation?.isGroup} on='header' size={46} online={here} />}
        title={title}
        subtitle={subtitle}
        actions={<HeaderButton icon={MoreVertical} label={t('chat.options')} onPress={menu} />}
      />
      <View style={{ flex: 1 }}>
        {body}
        {away ? (
          <Reanimated.View entering={ZoomIn.duration(160)} exiting={ZoomOut.duration(140)} style={{ position: 'absolute', bottom: 12, [isRTL ? 'left' : 'right']: 16 }}>
            <SoftButton radius={RADIUS.full} accessibilityLabel={missed ? t('chat.newBelow', { count: missed }) : t('chat.toNewest')} onPress={() => toNewest()} style={[{ width: 46, height: 46 }, missed ? badgeHost(RADIUS.full) : null]}>
              <ChevronDown size={22} color={UI.primaryInk} strokeWidth={2.4} />
              {missed ? (
                <View style={{ position: 'absolute', top: -6, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.primary }}>
                  <Text style={{ fontSize: 11, lineHeight: 16, fontFamily: getFont('bold', false), color: readableOn(UI.primary) }}>{missed}</Text>
                </View>
              ) : null}
            </SoftButton>
          </Reanimated.View>
        ) : null}
      </View>
      <Composer conversationId={id} draft={drafts[id]} online={online} bottomInset={keyboard ? 0 : wide ? barSpace : insets.bottom} onSent={toNewest} />
      <MediaViewer media={media} onClose={() => setMedia(null)} />
      {choiceSheet}
    </View>
  );
}
