// Ported from frontend/src/app/[locale]/dashboard/whatsapp/whatsapp-utils.js
// Keep behavior identical to the web implementation — mobile and web share the
// same WhatsApp data shapes coming from the backend.

const DISPLAYABLE_MEDIA_TYPES = new Set([
  'image',
  'sticker',
  'video',
  'audio',
  'ptt',
  'voice',
  'document',
]);

export function isRenderableWhatsAppMessage(message) {
  if (!message) return false;
  if (String(message.text || '').trim()) return true;
  if (
    Array.isArray(message.attachments) &&
    message.attachments.some(attachment => attachment?.id || attachment?.url)
  ) {
    return true;
  }
  return DISPLAYABLE_MEDIA_TYPES.has(String(message.type || '').toLowerCase());
}

export function mergeMessages(current = [], incoming = []) {
  const map = new Map();
  for (const item of [...current, ...incoming]) {
    map.set(item.providerMessageId || item.id, item);
  }
  return [...map.values()].sort(
    (a, b) =>
      new Date(a.providerTimestamp || a.created_at) -
      new Date(b.providerTimestamp || b.created_at),
  );
}

export function conversationTitle(conversation) {
  const raw =
    conversation?.group?.subject ||
    conversation?.contact?.name ||
    conversation?.contact?.phoneNumber ||
    conversation?.providerChatId ||
    '';
  return (
    String(raw)
      .replace(/@(c\.us|s\.whatsapp\.net|g\.us|lid)$/i, '')
      .trim() || 'Chat'
  );
}

export function normalizeWhatsAppIdentity(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/@(c\.us|s\.whatsapp\.net|g\.us|lid)$/i, '');
}

export function updateConversationPreview(conversations = [], payload = {}) {
  const conversationId = payload?.conversationId;
  const preview = payload?.preview;
  if (!conversationId || !preview) return conversations;
  const hasRenderablePreview = isRenderableWhatsAppMessage(preview);

  let changed = false;
  const next = conversations.map(conversation => {
    if (conversation.id !== conversationId) return conversation;

    const nextTimestamp = preview.providerTimestamp || payload.lastMessageAt;
    const currentTimestamp =
      conversation.lastMessage?.providerTimestamp || conversation.lastMessageAt;
    const nextTime = new Date(nextTimestamp || 0).getTime();
    const currentTime = new Date(currentTimestamp || 0).getTime();
    const isLatest =
      !Number.isFinite(currentTime) ||
      !currentTimestamp ||
      (Number.isFinite(nextTime) && nextTime >= currentTime);
    const unreadCount =
      payload.unreadCount == null
        ? conversation.unreadCount
        : Math.max(0, Number(payload.unreadCount) || 0);

    changed = true;
    return {
      ...conversation,
      unreadCount,
      ...(isLatest && hasRenderablePreview
        ? {
            lastMessageAt: nextTimestamp || conversation.lastMessageAt,
            lastMessage: {
              ...conversation.lastMessage,
              ...preview,
              providerTimestamp:
                nextTimestamp || conversation.lastMessage?.providerTimestamp,
            },
          }
        : {}),
    };
  });

  return changed ? next : conversations;
}

export function relativeTime(dateStr, nowOrLocale = Date.now(), locale = 'en') {
  if (!dateStr) return '';
  const now = typeof nowOrLocale === 'number' ? nowOrLocale : Date.now();
  const language = typeof nowOrLocale === 'string' ? nowOrLocale : locale;
  const time = new Date(dateStr).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = Math.max(0, now - time);
  const min = Math.floor(diff / 60000);
  if (min < 1) return language === 'ar' ? 'الآن' : 'now';
  if (min < 60) return language === 'ar' ? `${min} د` : `${min} min`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return language === 'ar' ? `${hr} س` : `${hr} hr`;
  const day = Math.floor(hr / 24);
  if (day < 30) return language === 'ar' ? `${day} ي` : `${day}d`;
  const month = Math.floor(day / 30);
  if (month < 12) return language === 'ar' ? `${month} ش` : `${month} mo`;
  const year = Math.floor(day / 365);
  return language === 'ar' ? `${year} س` : `${year}y`;
}

/** Small-clock time label used in chat rows / bubbles (e.g. "3:45 PM"). */
export function clockTime(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    let h = d.getHours();
    const m = d.getMinutes();
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${String(m).padStart(2, '0')} ${ap}`;
  } catch {
    return '';
  }
}

export function isMessageOutbound(message) {
  return message?.direction === 'outbound';
}

export function isMessageRead(message) {
  return ['read', 'played'].includes(message?.status);
}
