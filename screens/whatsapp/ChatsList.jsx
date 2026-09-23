import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, FlatList, Image, ActivityIndicator } from 'react-native';
import { MessageCircle, CheckCheck, Check } from 'lucide-react-native';
import { getFont } from '../../helpers/theme';
import { WA, waStyles } from './waTheme';
import { conversationTitle, clockTime } from '../../helpers/whatsappUtils';

const FILTERS = ['all', 'unread', 'favorites'];

function getInitial(title) {
  const s = String(title || '').trim();
  return s ? s[0].toUpperCase() : '?';
}

function ChatAvatar({ conversation }) {
  const uri = conversation?.contact?.avatarUrl;
  const title = conversationTitle(conversation);
  if (uri) {
    return <Image source={{ uri }} style={waStyles.avatar} />;
  }
  return (
    <View style={waStyles.avatar}>
      <Text style={waStyles.avatarText}>{getInitial(title)}</Text>
    </View>
  );
}

function previewText(conversation) {
  const last = conversation?.lastMessage;
  if (!last) return '';
  if (String(last.text || '').trim()) return last.text;
  const type = String(last.type || '').toLowerCase();
  if (type === 'image' || type === 'sticker') return '📷 Photo';
  if (type === 'video') return '🎬 Video';
  if (type === 'audio' || type === 'ptt' || type === 'voice') return '🎤 Voice message';
  if (type === 'document') return '📎 Document';
  return '';
}

function ChatRow({ conversation, isRTL, active, onPress, fontRegular, fontMedium }) {
  const title = conversationTitle(conversation);
  const last = conversation?.lastMessage;
  const unread = Math.max(0, Number(conversation?.unreadCount) || 0);
  const outbound = last?.direction === 'outbound';
  const isRead = ['read', 'played'].includes(last?.status);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.6}
      style={[waStyles.chatRow, active && waStyles.chatRowActive, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      <ChatAvatar conversation={conversation} />
      <View style={waStyles.chatRowContent}>
        <View style={[waStyles.chatRowTop, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Text style={[waStyles.chatRowName, { fontFamily: unread > 0 ? fontMedium : fontRegular }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[waStyles.chatRowTime, unread > 0 && { color: WA.accent, fontFamily: fontMedium }]}>
            {clockTime(last?.providerTimestamp || conversation?.lastMessageAt)}
          </Text>
        </View>
        <View style={[waStyles.chatRowBottom, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          {outbound && (
            isRead ? <CheckCheck size={15} color={WA.blue} style={{ marginEnd: 3 }} /> : <Check size={15} color={WA.secondary} style={{ marginEnd: 3 }} />
          )}
          <Text
            style={[
              waStyles.chatRowPreview,
              { fontFamily: unread > 0 ? fontMedium : fontRegular, color: unread > 0 ? WA.text : WA.secondary },
            ]}
            numberOfLines={1}>
            {previewText(conversation)}
          </Text>
          {unread > 0 && (
            <View style={waStyles.unreadBadge}>
              <Text style={waStyles.unreadBadgeText}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Conversation list with search + all|unread|favorites filters, matching the
 * WhatsApp web mobile chats tab.
 */
export default function ChatsList({
  isRTL,
  t,
  conversations = [],
  loading,
  filter,
  onFilterChange,
  search,
  activeConversationId,
  onSelectConversation,
  accountConnected,
  onRefresh,
  refreshing,
}) {
  const fontRegular = getFont('regular', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const fontBold = getFont('bold', isRTL);

  const filtered = useMemo(() => {
    let list = conversations;
    if (filter === 'unread') list = list.filter(c => (c.unreadCount || 0) > 0);
    if (filter === 'favorites') list = list.filter(c => c.isFavorite);
    const q = String(search || '').trim().toLowerCase();
    if (q) list = list.filter(c => conversationTitle(c).toLowerCase().includes(q));
    return [...list].sort(
      (a, b) => new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime(),
    );
  }, [conversations, filter, search]);

  return (
    <View style={{ flex: 1, backgroundColor: WA.appBg }}>
      <View style={[waStyles.filterRow, { paddingHorizontal: 16, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {FILTERS.map(key => {
          const active = filter === key;
          const labelKey = key === 'all' ? 'allChats' : key === 'unread' ? 'unreadChats' : 'favoriteChats';
          return (
            <TouchableOpacity
              key={key}
              style={[waStyles.filterChip, active && waStyles.filterChipActive]}
              onPress={() => onFilterChange(key)}>
              <Text style={[waStyles.filterChipText, { fontFamily: fontMedium }, active && waStyles.filterChipTextActive]}>
                {t(labelKey)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={waStyles.emptyState}>
          <ActivityIndicator color={WA.accent} />
        </View>
      ) : !accountConnected ? (
        <View style={waStyles.emptyState}>
          <MessageCircle size={48} color={WA.secondary} strokeWidth={1.3} />
          <Text style={[waStyles.emptyTitle, { fontFamily: fontBold }]}>{t('connectToSeeChats')}</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={waStyles.emptyState}>
          <MessageCircle size={48} color={WA.secondary} strokeWidth={1.3} />
          <Text style={[waStyles.emptyTitle, { fontFamily: fontBold }]}>{t('noConversations')}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => String(item.id)}
          showsVerticalScrollIndicator={false}
          onRefresh={onRefresh}
          refreshing={!!refreshing}
          ItemSeparatorComponent={() => <View style={waStyles.separator} />}
          renderItem={({ item }) => (
            <ChatRow
              conversation={item}
              isRTL={isRTL}
              active={item.id === activeConversationId}
              onPress={() => onSelectConversation(item)}
              fontRegular={fontRegular}
              fontMedium={fontMedium}
            />
          )}
        />
      )}
    </View>
  );
}
