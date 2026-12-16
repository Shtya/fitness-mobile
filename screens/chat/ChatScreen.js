import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Reanimated, { FadeIn, SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { MessageCircle } from 'lucide-react-native';

import { openConversation, openDirect, useChat } from '../../helpers/chatStore';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE } from '../../helpers/NeuRaised';
import { UI } from '../../helpers/theme';
import { Alert } from '../../components/atoms/SoftAlert';
import StateView from '../../components/atoms/StateView';
import { useUser } from '../workouts/useUser';
import ConversationList from './ConversationList';
import Thread from './Thread';

/** From this width the list and the conversation are side by side (tablets). */
const WIDE = 680;

/** `request` ({ conversationId }) comes from a tapped notification. */
export default function ChatScreen({ request, onOpenSettings }) {
  const { t, isRTL } = useTranslation();
  const wide = useWindowDimensions().width >= WIDE;
  const me = useUser();
  const chat = useChat(me?.id ?? null);
  const [openId, setOpenId] = useState(request?.conversationId ?? null);
  // A conversation a notification opened is there at once; one from the list slides in.
  const [slide, setSlide] = useState(false);

  useEffect(() => {
    if (!request?.conversationId) return;
    setSlide(false);
    setOpenId(request.conversationId);
  }, [request]);

  // The store knows which conversation is being read: no notification for it, and it is marked read.
  const userId = chat.userId;
  useEffect(() => {
    if (!userId) return undefined;
    openConversation(openId);
    return () => openConversation(null);
  }, [openId, userId]);

  const open = useCallback(id => {
    setSlide(true);
    setOpenId(id);
  }, []);
  const close = useCallback(() => setOpenId(null), []);

  const openPerson = useCallback(
    async person => {
      const known = chat.conversations.find(c => !c.isGroup && c.people.some(p => p.id === person));
      if (known) return open(known.id);
      try {
        open(await openDirect(person));
      } catch {
        Alert.alert(t('chat.alerts.errorTitle'), t(chat.online ? 'chat.alerts.openFailed' : 'common.networkError'));
      }
    },
    [chat.conversations, chat.online, open, t],
  );

  const conversation = useMemo(() => chat.conversations.find(c => c.id === openId) || null, [chat.conversations, openId]);
  const list = <ConversationList chat={chat} me={me} activeId={wide ? openId : null} onOpen={open} onPerson={openPerson} onOpenSettings={onOpenSettings} />;
  const thread = openId ? <Thread key={openId} id={openId} conversation={conversation} chat={chat} me={me} wide={wide} onClose={close} /> : null;

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row', backgroundColor: NEU_PAGE }}>
        <View style={{ width: 340 }}>{list}</View>
        <View style={{ width: 1, backgroundColor: UI.divider }} />
        <View style={{ flex: 1 }}>{thread || <StateView icon={MessageCircle} title={t('chat.empty.pick')} hint={t('chat.empty.hint')} style={{ flex: 1 }} />}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      {/* The list stays where it was under the conversation, and is not drawn while it is covered. */}
      <View style={{ flex: 1, display: thread ? 'none' : 'flex' }}>{list}</View>
      {thread ? (
        <Reanimated.View key={openId} entering={slide ? (isRTL ? SlideInLeft : SlideInRight).duration(220) : FadeIn.duration(120)} style={{ flex: 1, backgroundColor: NEU_PAGE }}>
          {thread}
        </Reanimated.View>
      ) : null}
    </View>
  );
}
