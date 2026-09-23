import React, { useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Paperclip, Mic, Send, Check, CheckCheck, MessageCircle } from 'lucide-react-native';
import { getFont } from '../../helpers/theme';
import { WA, waStyles } from './waTheme';
import { conversationTitle, clockTime, isRenderableWhatsAppMessage } from '../../helpers/whatsappUtils';

function dateLabel(dateStr, t) {
  try {
    const d = new Date(dateStr);
    const today = new Date();
    const yday = new Date();
    yday.setDate(today.getDate() - 1);
    const same = (a, b) => a.toDateString() === b.toDateString();
    if (same(d, today)) return t('today') || 'Today';
    if (same(d, yday)) return t('yesterday') || 'Yesterday';
    return d.toLocaleDateString();
  } catch {
    return '';
  }
}

function mediaFallbackLabel(message) {
  const type = String(message?.type || '').toLowerCase();
  if (type === 'image' || type === 'sticker') return '📷 Photo';
  if (type === 'video') return '🎬 Video';
  if (['audio', 'ptt', 'voice'].includes(type)) return '🎤 Voice message';
  if (type === 'document') return '📎 Document';
  return '';
}

function MessageBubble({ message, isRTL, fontRegular }) {
  const outbound = message.direction === 'outbound';
  const isRead = ['read', 'played'].includes(message.status);
  const text = String(message.text || '').trim() || mediaFallbackLabel(message);

  return (
    <View
      style={[
        waStyles.bubbleRow,
        { alignItems: outbound ? 'flex-end' : 'flex-start' },
      ]}>
      <View style={[waStyles.bubble, outbound ? waStyles.bubbleOutgoing : waStyles.bubbleIncoming]}>
        <Text style={[waStyles.bubbleText, { fontFamily: fontRegular, textAlign: isRTL ? 'right' : 'left' }]}>
          {text || ' '}
        </Text>
        <View style={waStyles.bubbleMeta}>
          <Text style={waStyles.bubbleTime}>{clockTime(message.providerTimestamp || message.created_at)}</Text>
          {outbound &&
            (message.status === 'failed' ? (
              <Text style={{ fontSize: 11, color: WA.danger }}>!</Text>
            ) : isRead ? (
              <CheckCheck size={14} color={WA.blue} />
            ) : (
              <Check size={14} color='#8696a0' />
            ))}
        </View>
      </View>
    </View>
  );
}

/**
 * Message thread with beige wallpaper, WhatsApp-green outgoing bubbles, and a
 * composer (paperclip / mic stubs + working text send).
 */
export default function ChatThread({
  isRTL,
  t,
  conversation,
  messages = [],
  loading,
  sending,
  onSend,
  onBack,
  showBack,
  socketConnected,
  onLoadMore,
  hasMore,
  loadingMore,
  typingLabel,
}) {
  const fontRegular = getFont('regular', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const fontBold = getFont('bold', isRTL);
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const listRef = useRef(null);

  const rows = useMemo(() => {
    const out = [];
    let lastDate = '';
    (messages || []).filter(isRenderableWhatsAppMessage).forEach((m, index) => {
      const stamp = m.providerTimestamp || m.created_at;
      const d = stamp ? new Date(stamp).toDateString() : '';
      if (d && d !== lastDate) {
        out.push({ type: 'sep', id: `sep-${d}`, label: dateLabel(stamp, t) });
        lastDate = d;
      }
      out.push({ type: 'msg', id: String(m.id || m.tempId || `msg-${index}`), data: m });
    });
    return out;
  }, [messages, t]);

  const handleSend = useCallback(() => {
    const value = draft.trim();
    if (!value || sending) return;
    setDraft('');
    onSend(value);
    setTimeout(() => listRef.current?.scrollToEnd?.({ animated: true }), 60);
  }, [draft, sending, onSend]);

  const stub = useCallback(
    label => Alert.alert(label, isRTL ? 'قريباً' : 'Coming soon'),
    [isRTL],
  );

  const title = conversation ? conversationTitle(conversation) : '';

  return (
    <View style={{ flex: 1, backgroundColor: WA.appBg }}>
      <View style={[waStyles.threadHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {showBack && (
          <TouchableOpacity onPress={onBack} style={waStyles.roundIconButton} hitSlop={8}>
            <ArrowLeft size={22} color={WA.text} style={isRTL ? { transform: [{ scaleX: -1 }] } : null} />
          </TouchableOpacity>
        )}
        <View style={{ flex: 1 }}>
          <Text style={[waStyles.threadHeaderTitle, { fontFamily: fontBold }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={waStyles.threadHeaderSubtitle} numberOfLines={1}>
            {typingLabel ? t('typing') : socketConnected ? t('online') : t('offline')}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={waStyles.threadWallpaper}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 56 : 0}>
        {!conversation ? (
          <View style={waStyles.emptyState}>
            <MessageCircle size={48} color={WA.secondary} strokeWidth={1.3} />
            <Text style={[waStyles.emptyTitle, { fontFamily: fontBold }]}>{t('selectConversation')}</Text>
          </View>
        ) : loading ? (
          <View style={waStyles.emptyState}>
            <ActivityIndicator color={WA.accent} />
            <Text style={[waStyles.emptySubtitle, { fontFamily: fontRegular }]}>{t('loadingMessages')}</Text>
          </View>
        ) : rows.length === 0 ? (
          <View style={waStyles.emptyState}>
            <MessageCircle size={48} color={WA.secondary} strokeWidth={1.3} />
            <Text style={[waStyles.emptyTitle, { fontFamily: fontBold }]}>{t('noMessagesYet')}</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={rows}
            keyExtractor={item => item.id}
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingVertical: 10, flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            onStartReached={onLoadMore}
            onStartReachedThreshold={0.2}
            maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
            ListHeaderComponent={
              loadingMore ? (
                <View style={{ alignItems: 'center', paddingVertical: 10 }}>
                  <ActivityIndicator size='small' color={WA.accent} />
                </View>
              ) : null
            }
            onContentSizeChange={() => {
              if (!loadingMore) listRef.current?.scrollToEnd?.({ animated: false });
            }}
            renderItem={({ item }) =>
              item.type === 'sep' ? (
                <View style={waStyles.dateChip}>
                  <Text style={waStyles.dateChipText}>{item.label}</Text>
                </View>
              ) : (
                <MessageBubble message={item.data} isRTL={isRTL} fontRegular={fontRegular} />
              )
            }
          />
        )}

        <View style={[waStyles.composerBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <TouchableOpacity
            style={waStyles.roundIconButton}
            onPress={() => stub('Attachments')}
            disabled={!conversation}
            hitSlop={6}>
            <Paperclip size={22} color={WA.secondary} />
          </TouchableOpacity>

          <View style={[waStyles.composerInputWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <TextInput
              style={[waStyles.composerInput, { fontFamily: fontRegular, textAlign: isRTL ? 'right' : 'left' }]}
              value={draft}
              onChangeText={setDraft}
              placeholder={t('messagePlaceholder')}
              placeholderTextColor={WA.secondary}
              editable={!!conversation}
              multiline
            />
          </View>

          {draft.trim() ? (
            <TouchableOpacity style={waStyles.sendButton} onPress={handleSend} disabled={sending} hitSlop={6}>
              {sending ? <ActivityIndicator size='small' color='#fff' /> : <Send size={18} color='#fff' style={isRTL ? { transform: [{ scaleX: -1 }] } : null} />}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={waStyles.roundIconButton}
              onPress={() => stub('Voice message')}
              disabled={!conversation}
              hitSlop={6}>
              <Mic size={22} color={WA.secondary} />
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
