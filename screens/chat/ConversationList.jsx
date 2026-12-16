import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BellOff, Building2, Clock, Dumbbell, Inbox, MessageCircle, Search, Settings, Users, X } from 'lucide-react-native';

import { chatStore, searchPeople } from '../../helpers/chatStore';
import { messagePreview } from '../../helpers/chatText';
import { usePrefs } from '../../helpers/prefsStore';
import { useBarSpace } from '../../helpers/barSpace';
import { spoken, useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont, readableOn } from '../../helpers/theme';
import Avatar from '../../components/atoms/Avatar';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import SoftInput from '../../components/atoms/SoftInput';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import SyncLine from '../../components/atoms/SyncLine';
import { listTime, otherOf, titleOf } from './chatParts';

const Row = memo(function Row({ conversation, meId, unread, online, typing, draft, waiting, muted, active, onOpen }) {
  const { t, isRTL, locale } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const title = titleOf(conversation, meId, t);
  const last = waiting || conversation.lastMessage;
  const mine = !!waiting || last?.sender?.id === meId;
  const text = typing ? t('chat.header.typing') : draft ? draft : `${mine && last ? `${t('chat.you')}: ` : ''}${messagePreview(last, t) || t('chat.noMessagesYet')}`;
  const color = typing ? UI.successInk : unread ? UI.text : UI.textSub;
  return (
    <SoftButton
      selected={active}
      onPress={() => {
        Haptics.selectionAsync();
        onOpen(conversation.id);
      }}
      radius={RADIUS.card}
      accessibilityLabel={[title, unread ? t('chat.appbar.unread', { count: unread }) : null, text].filter(Boolean).join(', ')}
      style={{ flexDirection: row, alignItems: 'center', justifyContent: 'flex-start', gap: 12, padding: 12, marginHorizontal: SPACING[4] }}>
      <Avatar name={title} group={conversation.isGroup} size={50} online={online} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 6 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, lineHeight: 24, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
          {muted ? <BellOff size={13} color={UI.textMuted} strokeWidth={2.2} accessibilityLabel={t('chat.muted')} /> : null}
          <Text style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont(unread ? 'bold' : 'medium', isRTL), color: unread ? UI.primaryInk : UI.textSub }}>{listTime(last?.created_at, t, locale === 'ar')}</Text>
        </View>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 6, minHeight: 24 }}>
          {waiting && !draft && !typing ? <Clock size={13} color={UI.warningInk} strokeWidth={2.2} /> : null}
          {draft && !typing ? <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('semiBold', isRTL), color: UI.dangerInk }}>{t('chat.draft')}</Text> : null}
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, lineHeight: 21, fontFamily: getFont(unread ? 'semiBold' : 'medium', isRTL), color, textAlign: isRTL ? 'right' : 'left' }}>{text}</Text>
          {unread ? (
            <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center', backgroundColor: muted ? UI.textMuted : UI.primary }}>
              <Text style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont('bold', false), color: readableOn(muted ? UI.textMuted : UI.primary) }}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </SoftButton>
  );
});

function Loading() {
  const { isRTL } = useTranslation();
  return (
    <View style={{ gap: SPACING[4] }}>
      {[0, 1, 2, 3, 4].map(i => (
        <Soft key={i} radius={RADIUS.card} style={{ marginHorizontal: SPACING[4], padding: 12 }}>
          <Pulse style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12 }}>
            <Bone w={50} h={50} />
            <View style={{ flex: 1, gap: 10, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
              <Bone w='45%' h={13} />
              <Bone w='75%' h={10} />
            </View>
          </Pulse>
        </Soft>
      ))}
    </View>
  );
}

/** Find a person by name or email, and the two a client needs most: their coach and the gym. */
function SearchPanel({ me, online, onPerson }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const [query, setQuery] = useState('');
  const [found, setFound] = useState({ q: '', people: null, failed: false });
  const q = query.trim();

  useEffect(() => {
    if (!q || !online) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      searchPeople(q).then(
        people => current && setFound({ q, people, failed: false }),
        () => current && setFound({ q, people: null, failed: true }),
      );
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, online]);

  const shortcut = (Icon, label, person) => (
    <SoftButton key={label} size='sm' radius={RADIUS.button} onPress={() => onPerson(person)} style={{ flex: 1, flexDirection: row, gap: 8, minHeight: 46 }}>
      <Icon size={16} color={UI.primaryInk} strokeWidth={2.2} />
      <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{label}</Text>
    </SoftButton>
  );
  const note = !q ? null : !online ? t('common.networkError') : found.q !== q ? null : found.failed ? t('common.networkError') : found.people?.length ? null : t('chat.search.none');
  const client = String(me?.role || '').toLowerCase() === 'client';
  return (
    <View style={{ marginHorizontal: SPACING[4], marginBottom: SPACING[4], gap: 12 }}>
      <SoftInput
        value={query}
        onChangeText={setQuery}
        autoFocus
        autoCapitalize='none'
        autoCorrect={false}
        returnKeyType='search'
        placeholder={t('chat.search.placeholder')}
        before={<Search size={17} color={UI.textMuted} strokeWidth={2.2} />}
        after={q && online && found.q !== q ? <ActivityIndicator size={16} color={UI.primaryFg} /> : null}
      />
      {client && (me?.coachId || me?.adminId) ? (
        <View style={{ flexDirection: row, gap: 12 }}>
          {me.coachId ? shortcut(Dumbbell, t('chat.quick.coach'), me.coachId) : null}
          {me.adminId ? shortcut(Building2, t('chat.quick.admin'), me.adminId) : null}
        </View>
      ) : null}
      {note ? <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: 'center' }}>{note}</Text> : null}
      {q && found.q === q && found.people?.length ? (
        <Soft radius={RADIUS.card} style={{ padding: 8, gap: 4 }}>
          {found.people.map(p => (
            <SoftButton key={p.id} size='sm' radius={RADIUS.item} onPress={() => onPerson(p.id)} style={{ flexDirection: row, justifyContent: 'flex-start', gap: 12, padding: 8, margin: 4 }}>
              <Avatar name={p.name || p.email} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 22, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{p.name || p.email}</Text>
                <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{p.email}</Text>
              </View>
            </SoftButton>
          ))}
        </Soft>
      ) : null}
    </View>
  );
}

export default function ConversationList({ chat, me, activeId, onOpen, onPerson, onOpenSettings }) {
  const { t, isRTL } = useTranslation();
  const barSpace = useBarSpace();
  const { mutedConversationIds } = usePrefs(me?.id ?? null).chat;
  const [tab, setTab] = useState('all');
  const [searching, setSearching] = useState(false);
  const [pulling, setPulling] = useState(false);
  const { conversations, unread, drafts, typing, present, waiting, unreadTotal, ready, known, online, live, failed, refreshing } = chat;

  const counts = { all: conversations.length, unread: conversations.filter(c => unread[c.id]).length, groups: conversations.filter(c => c.isGroup).length };
  const shown = useMemo(() => (tab === 'all' ? conversations : conversations.filter(c => (tab === 'groups' ? c.isGroup : unread[c.id]))), [conversations, unread, tab]);
  /** The last message of mine that is still on this phone, by conversation. */
  const unsent = useMemo(() => {
    const out = {};
    for (const x of waiting) if (x.type === 'message') out[x.conversationId] = { content: x.content, messageType: x.messageType, created_at: new Date(x.createdAt).toISOString() };
    return out;
  }, [waiting]);

  const pull = useCallback(async () => {
    setPulling(true);
    await chatStore.refresh({ force: true, retry: true });
    setPulling(false);
  }, []);
  const onPerson2 = useCallback(
    person => {
      setSearching(false);
      onPerson(person);
    },
    [onPerson],
  );

  // A connection that is back within a moment is not worth a word.
  const [away, setAway] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (live) started.current = true;
    if (live || !online) return setAway(false);
    const timer = setTimeout(() => setAway(true), started.current ? 3000 : 8000);
    return () => clearTimeout(timer);
  }, [live, online]);

  const loading = !ready || (!known && (refreshing || (online && !failed)));
  const messages = waiting.filter(x => x.type === 'message');
  const client = String(me?.role || '').toLowerCase() === 'client';

  const renderItem = useCallback(
    ({ item: c }) => (
      <Row
        conversation={c}
        meId={me?.id}
        unread={unread[c.id] || 0}
        online={!!present?.[otherOf(c, me?.id)?.id]}
        typing={!!typing?.[c.id]}
        draft={drafts[c.id]}
        waiting={unsent[c.id]}
        muted={mutedConversationIds.includes(c.id)}
        active={c.id === activeId}
        onOpen={onOpen}
      />
    ),
    [me?.id, unread, present, typing, drafts, unsent, mutedConversationIds, activeId, onOpen],
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: NEU_PAGE }}
      data={loading ? [] : shown}
      keyExtractor={c => c.id}
      renderItem={renderItem}
      initialNumToRender={8}
      windowSize={7}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps='handled'
      contentContainerStyle={{ paddingBottom: barSpace }}
      ItemSeparatorComponent={Gap}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} progressBackgroundColor={UI.card} />}
      ListHeaderComponent={
        <>
          <ScreenHeader
            icon={MessageCircle}
            title={t('chat.appbar.title')}
            subtitle={unreadTotal ? t('chat.appbar.unread', { count: unreadTotal }) : t('chat.appbar.allRead')}
            actions={
              <>
                <HeaderButton icon={searching ? X : Search} label={searching ? spoken('close', isRTL) : t('chat.search.open')} onPress={() => setSearching(v => !v)} />
                <HeaderButton icon={Settings} label={spoken('notificationSettings', isRTL)} onPress={onOpenSettings} />
              </>
            }>
            <HeaderTabs
              layout='fit'
              isRTL={isRTL}
              active={tab}
              onChange={setTab}
              tabs={[
                { key: 'all', label: t('chat.tabs.all'), Icon: Inbox },
                { key: 'unread', label: t('chat.tabs.unread'), Icon: MessageCircle, count: counts.unread || null },
                { key: 'groups', label: t('chat.tabs.groups'), Icon: Users },
              ]}
            />
          </ScreenHeader>
          {searching ? <SearchPanel me={me} online={online} onPerson={onPerson2} /> : null}
          {known ? (
            away ? (
              <SyncLine ns='chat.sync' online syncing waiting={1} />
            ) : (
              <SyncLine ns='chat.sync' quiet online={online} waiting={messages.filter(x => !x.refused).length} refused={messages.filter(x => x.refused).length} failed={failed && !refreshing} onRetry={chatStore.retry} />
            )
          ) : null}
        </>
      }
      ListEmptyComponent={
        loading ? (
          <Loading />
        ) : !known ? (
          <LoadErrorView onRetry={pull} />
        ) : tab === 'unread' ? (
          <StateView icon={MessageCircle} title={t('chat.list.emptyUnread')} />
        ) : tab === 'groups' ? (
          <StateView icon={Users} title={t('chat.list.emptyGroups')} />
        ) : (
          <StateView
            icon={MessageCircle}
            title={t('chat.list.empty')}
            hint={t(client && me?.coachId ? 'chat.list.emptyHintCoach' : 'chat.list.emptyHint')}
            actionLabel={t(client && me?.coachId ? 'chat.quick.coach' : 'chat.search.open')}
            actionIcon={client && me?.coachId ? Dumbbell : Search}
            onAction={() => (client && me?.coachId ? onPerson(me.coachId) : setSearching(true))}
          />
        )
      }
    />
  );
}

const Gap = () => <View style={{ height: SPACING[4] }} />;
