import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, Animated, KeyboardAvoidingView, Keyboard, Platform, ActivityIndicator, AppState, Pressable, useWindowDimensions, Modal, ScrollView, Alert, Image, Linking, BackHandler } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Audio } from 'expo-av';
import Reanimated, { useSharedValue, useAnimatedStyle, withSpring, withSequence, withTiming, FadeIn, FadeInDown, ZoomIn, SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { MessageCircle, Send, Check, CheckCheck, Paperclip, Image as ImageIcon, ChevronRight, ChevronLeft, ArrowLeft, ArrowRight, Smile, Mic, Plus, Bell, User, Users, Inbox, Camera, File, X, Play, Pause, Video } from 'lucide-react-native';

import apiClient from '../../helpers/apiClient';
import CacheManager from '../../helpers/cacheManager';
import ENV from '../../helpers/env';
import NotificationService from '../../helpers/NotificationService';
import { acquireChatSocket, releaseChatSocket, emitChatEvent } from '../../helpers/chatSocket';
import { useTranslation } from '../../helpers/i18n';
import { RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { buildChatTokens } from '../../helpers/brandTokens';
import HeaderTabs from '../../components/atoms/HeaderTabs';

const PANEL_BREAKPOINT = 680;
const CONVOS_CACHE_KEY = 'chat_conversations';
const MSGS_CACHE_PREFIX = 'chat_msgs_';

function buildAbsoluteUrl(pathOrUrl) {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;

  const base = (ENV.BASE_URL || '').replace(/\/api\/v1\/?$/, '');
  if (!base) return pathOrUrl;

  if (pathOrUrl.startsWith('/')) return `${base}${pathOrUrl}`;
  return `${base}/${pathOrUrl}`;
}

async function uploadChatAsset(asset, kind = 'file') {
  const form = new FormData();

  const uri = asset.uri;
  const filename = asset.fileName || asset.name || `upload-${Date.now()}`;

  const mimeType =
    asset.mimeType ||
    asset.type ||
    (kind === 'image' ? 'image/jpeg' : kind === 'video' ? 'video/mp4' : 'application/octet-stream');

  form.append('file', {
    uri,
    name: filename,
    type: mimeType,
  });

  const endpoint =
    kind === 'image' ? '/chat/upload/image' : kind === 'video' ? '/chat/upload/video' : '/chat/upload/file';

  const { data } = await apiClient.post(endpoint, form, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  return {
    name: data?.originalname || filename,
    type: data?.mimetype || mimeType,
    size: data?.size || asset.fileSize || 0,
    // Persist the server-relative path (same as web). The API host changes
    // between dev machines and prod, so absolutes would break stored messages.
    url: data?.url || '',
    mimeType: data?.mimetype || mimeType,
  };
}

function detectAttachmentKind(asset, fallback = 'file') {
  const mime = String(asset?.mimeType || asset?.type || '').toLowerCase();
  if (mime.startsWith('image/') || fallback === 'image') return 'image';
  if (mime.startsWith('video/') || fallback === 'video') return 'video';
  return 'file';
}

/** Chat brand tokens — replaced on branding update, never mutated in place. */
let T = buildChatTokens();

function getAvatarPairs() {
  return [
    [T.primary600 || T.brandDark, T.primary400 || T.brand],
    [T.brandDark, T.secondary400 || T.secondary],
    [T.secondary600 || T.secondary, T.primary400 || T.brand],
    [T.brand, T.secondary],
    [T.primary800 || T.brandDark, T.secondary400 || T.secondary],
  ];
}

// ── Emoji sets ────────────────────────────────────────────────────────────────
const EMOJI_CATEGORIES = [
  { label: '😀', emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '🥲', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🥴', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🥵', '🥶', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '💀', '☠️'] },
  { label: '👍', emojis: ['👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️', '👋', '🤚', '🖐️', '✋', '🖖', '💪', '🦾', '🦿', '🖕', '✍️', '🤳', '💅', '🫶', '🤝', '🙌', '👏', '🫵', '🫱', '🫲', '🫳', '🫴', '🤜', '🤛', '👊', '✊', '🙏', '🤲', '👐', '🫶'] },
  { label: '❤️', emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟'] },
  { label: '🎉', emojis: ['🎉', '🎊', '🎈', '🎁', '🎀', '🏆', '🥇', '🥈', '🥉', '🎖️', '🏅', '🎪', '🎭', '🎨', '🎰', '🎲', '🧩', '🎯', '🎳'] },
  { label: '🌟', emojis: ['⭐', '🌟', '💫', '✨', '🌙', '☀️', '🌤️', '⛅', '🌦️', '🌈', '❄️', '☃️', '⛄', '🌊', '💧', '🔥', '🌺', '🌸', '🌼', '🌻', '🌹', '🌷', '🍀'] },
];

const ChatAPI = {
  async listConversations(page = 1, limit = 50) {
    const { data } = await apiClient.get('/chat/conversations', { params: { page, limit } });
    return data ?? [];
  },
  async getMessages(conversationId, page = 1, limit = 20) {
    const { data } = await apiClient.get(`/chat/conversations/${conversationId}/messages`, { params: { page, limit } });
    return data ?? [];
  },
  async searchUsers(q) {
    const { data } = await apiClient.get('/chat/users/search', { params: { q } });
    return Array.isArray(data) ? data : [];
  },
  async getOrCreateDirect(userId) {
    const { data } = await apiClient.post(`/chat/conversations/direct/${userId}`);
    return data;
  },
  async getMe() {
    const { data } = await apiClient.get('/auth/me');
    return data;
  },
};

function timeHHMM(dateStr, isRTL = false) {
  try {
    const d = new Date(dateStr);
    let h = d.getHours(),
      m = d.getMinutes();
    const ap = h >= 12 ? (isRTL ? 'م' : 'PM') : (isRTL ? 'ص' : 'AM');
    h = h % 12 || 12;
    return `${h}:${String(m).padStart(2, '0')} ${ap}`;
  } catch {
    return '';
  }
}

function dateLabel(dateStr, t, locale) {
  try {
    const d = new Date(dateStr);
    const today = new Date();
    const yday = new Date();
    yday.setDate(today.getDate() - 1);
    const same = (a, b) => a.toDateString() === b.toDateString();
    if (same(d, today)) return t('chat.date.today');
    if (same(d, yday)) return t('chat.date.yesterday');
    try {
      return d.toLocaleDateString(locale === 'ar' ? 'ar' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch {
      return d.toLocaleDateString();
    }
  } catch {
    return '';
  }
}

function getInitial(user) {
  const s = (user?.name || user?.email || '').trim();
  return s ? s[0].toUpperCase() : '?';
}

// ── Unified theme avatar — single gradient, no rainbow ───────────────────────
// `raised` adds a soft-UI ring; `tone='onPrimary'` adapts it to blue surfaces.
function Avatar({ user, size = 44, showOnline, raised = false, tone = 'surface' }) {
  // Generate a subtle shade variation from primary palette only
  const seed = String(user?.id || user?.email || '').charCodeAt(0) || 0;
  // Pick between primary and secondary gradients only
  const variants = getAvatarPairs();
  const [from, to] = variants[seed % variants.length];
  const ringPad = Math.max(3, Math.round(size * 0.09));

  const ringStyle =
    tone === 'onPrimary'
      ? {
          backgroundColor: 'rgba(255,255,255,0.16)',
          borderRadius: RADIUS.full,
          borderWidth: 1.3,
          borderTopColor: 'rgba(255,255,255,0.5)',
          borderStartColor: 'rgba(255,255,255,0.38)',
          borderBottomColor: 'rgba(15,48,120,0.4)',
          borderEndColor: 'rgba(15,48,120,0.3)',
          shadowColor: T.primary900 || T.brandDark,
          shadowOpacity: 0.4,
          shadowRadius: 6,
          shadowOffset: { width: 2, height: 3 },
          elevation: 6,
        }
      : neuRaisedStyle(NEU_BG, 0.8, RADIUS.full);

  const disc = (
    <LinearGradient
      colors={[from, to]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        ...(raised
          ? {
              borderWidth: 1.2,
              borderTopColor: 'rgba(255,255,255,0.5)',
              borderStartColor: 'rgba(255,255,255,0.35)',
              borderBottomColor: 'rgba(15,34,128,0.4)',
              borderEndColor: 'rgba(15,34,128,0.3)',
            }
          : null),
      }}>
      {/* top highlight */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '45%',
          borderTopLeftRadius: size / 2,
          borderTopRightRadius: size / 2,
          backgroundColor: raised ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.18)',
        }}
      />
      <Text
        style={{
          color: '#fff',
          fontSize: size * 0.38,
          fontWeight: '600',
          letterSpacing: -0.5,
        }}>
        {getInitial(user)}
      </Text>
    </LinearGradient>
  );

  return (
    <View style={{ position: 'relative', flexShrink: 0 }}>
      {raised ? <View style={{ padding: ringPad, ...ringStyle }}>{disc}</View> : disc}
      {showOnline && (
        <View
          style={{
            position: 'absolute',
            bottom: 1,
            end: 1,
            width: Math.round(size * 0.28),
            height: Math.round(size * 0.28),
            borderRadius: 99,
            backgroundColor: T.online,
            borderWidth: 2,
            borderColor: '#fff',
          }}
        />
      )}
    </View>
  );
}

function UnreadBadge({ count }) {
  if (!count || count <= 0) return null;
  return (
    <Reanimated.View entering={ZoomIn.duration(180)}>
      <View
        style={{
          minWidth: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: T.unread,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 5,
          shadowColor: T.brandDark,
          shadowOpacity: 0.4,
          shadowRadius: 5,
          shadowOffset: { width: 2, height: 3 },
          elevation: 4,
        }}>
        <Text style={{ color: '#fff', fontSize: 11, fontWeight: '600' }}>{count > 99 ? '99+' : count}</Text>
      </View>
    </Reanimated.View>
  );
}

// ── Skeleton pulse ────────────────────────────────────────────────────────────
function SkeletonPulse({ width, height, radius = 8, style }) {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(opacity, { toValue: 1, duration: 800, useNativeDriver: true }), Animated.timing(opacity, { toValue: 0.5, duration: 800, useNativeDriver: true })])).start();
  }, []);
  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: T.brandLight,
          opacity,
        },
        style,
      ]}
    />
  );
}

// ── Conversations loading skeleton — mirrors header + ConversationRow ─────────
function FullScreenLoading({ isRTL }) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const titleAlign = isRTL ? 'flex-end' : 'flex-start';
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      {/* Header skeleton — same structure as ConvoListHeader / exercise header */}
      <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: T.primary900 || T.brandDark, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
        <LinearGradient
          colors={[T.gradientFrom || T.brand, T.brandDark, T.gradientVia || T.brandDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: RADIUS['2xl'],
            overflow: 'hidden',
            borderWidth: 1.5,
            borderTopColor: 'rgba(255,255,255,0.38)',
            borderStartColor: 'rgba(255,255,255,0.28)',
            borderBottomColor: 'rgba(15,34,128,0.45)',
            borderEndColor: 'rgba(15,34,128,0.35)',
            paddingBottom: SPACING[2],
          }}>
          <View style={{ flexDirection: rowDir, alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
            <SkeletonPulse width={44} height={44} radius={RADIUS.lg} style={{ backgroundColor: 'rgba(255,255,255,0.25)' }} />
            <View style={{ flex: 1, alignItems: titleAlign, gap: 6 }}>
              <SkeletonPulse width={140} height={18} radius={6} style={{ backgroundColor: 'rgba(255,255,255,0.28)' }} />
              <SkeletonPulse width={90} height={10} radius={4} style={{ backgroundColor: 'rgba(255,255,255,0.18)' }} />
            </View>
            <SkeletonPulse width={44} height={44} radius={RADIUS.lg} style={{ backgroundColor: 'rgba(255,255,255,0.22)' }} />
          </View>

          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: 'rgba(255,255,255,0.18)' }} />

          <View style={{ flexDirection: rowDir, gap: 8, paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
            {[88, 100, 96].map((w, i) => (
              <SkeletonPulse
                key={i}
                width={w}
                height={36}
                radius={RADIUS.lg}
                style={{ backgroundColor: i === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.18)' }}
              />
            ))}
          </View>
        </LinearGradient>
      </View>

      {/* Conversation row skeletons */}
      <View style={{ paddingTop: 4 }}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
          <View
            key={i}
            style={{
              flexDirection: rowDir,
              alignItems: 'center',
              paddingHorizontal: 14,
              paddingVertical: 12,
              marginHorizontal: SPACING[3],
              marginBottom: SPACING[3],
              gap: 12,
              ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']),
            }}>
            <SkeletonPulse width={46} height={46} radius={23} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <SkeletonPulse width={`${42 + ((i * 7) % 30)}%`} height={14} radius={6} />
                <SkeletonPulse width={40} height={10} radius={5} />
              </View>
              <View style={{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between' }}>
                <SkeletonPulse width={`${50 + ((i * 11) % 35)}%`} height={12} radius={5} />
                {i % 3 === 0 && <SkeletonPulse width={20} height={20} radius={10} />}
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// ── Messages loading skeleton — mirrors MessageBubble layout ─────────────────
function MessagesLoadingSkeleton({ isRTL }) {
  const rows = [
    { mine: false, w: '55%', h: 58 },
    { mine: true, w: '44%', h: 42 },
    { mine: false, w: '66%', h: 74 },
    { mine: true, w: '50%', h: 42 },
    { mine: false, w: '52%', h: 58 },
    { mine: true, w: '38%', h: 42 },
    { mine: false, w: '60%', h: 42 },
  ];
  const rowDir = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12, justifyContent: 'flex-end', overflow: 'hidden' }}>
      {/* Date separator pill */}
      <View style={{ alignItems: 'center', marginVertical: 12 }}>
        <SkeletonPulse width={78} height={24} radius={RADIUS.full} />
      </View>
      {rows.map((row, i) => {
        const otherTail = isRTL ? { borderTopRightRadius: 4 } : { borderTopLeftRadius: 4 };
        const mineTail = isRTL ? { borderTopLeftRadius: 4 } : { borderTopRightRadius: 4 };
        return (
          <View
            key={i}
            style={{
              flexDirection: rowDir,
              justifyContent: row.mine ? 'flex-end' : 'flex-start',
              alignItems: 'flex-start',
              gap: 6,
              marginBottom: 10,
            }}>
            {/* Sender avatar — same 26px disc as MessageBubble */}
            {!row.mine && <SkeletonPulse width={26} height={26} radius={13} style={{ marginTop: 2 }} />}
            <SkeletonPulse width={row.w} height={row.h} radius={16} style={row.mine ? mineTail : otherTail} />
          </View>
        );
      })}
    </View>
  );
}

// ── Emoji Picker Modal ────────────────────────────────────────────────────────
function EmojiPicker({ visible, onClose, onSelect }) {
  const [activeCategory, setActiveCategory] = useState(0);
  return (
    <Modal visible={visible} transparent animationType='slide' onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose} />
      <View
        style={{
          backgroundColor: T.surface,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          paddingBottom: 30,
          maxHeight: 320,
          borderWidth: 1.5,
          borderTopColor: 'rgba(255,255,255,0.95)',
          borderStartColor: 'rgba(255,255,255,0.88)',
          borderBottomColor: 'rgba(100,116,139,0.22)',
          borderEndColor: 'rgba(100,116,139,0.18)',
          shadowColor: '#64748b',
          shadowOpacity: 0.42,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: -6 },
          elevation: 20,
        }}>
        <View style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 4 }}>
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: T.border }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 4, paddingBottom: 6 }}>
          {EMOJI_CATEGORIES.map((cat, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => setActiveCategory(i)}
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: activeCategory === i ? T.brandLighter : 'transparent',
                borderWidth: activeCategory === i ? 1.5 : 0,
                borderColor: T.brand,
              }}>
              <Text style={{ fontSize: 22 }}>{cat.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, gap: 2 }}>
          {EMOJI_CATEGORIES[activeCategory].emojis.map((emoji, i) => (
            <TouchableOpacity key={i} onPress={() => onSelect(emoji)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8 }}>
              <Text style={{ fontSize: 26 }}>{emoji}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

// ── Attachment Picker ─────────────────────────────────────────────────────────
function AttachmentPicker({ visible, onClose, onPickImage, onPickCamera, onPickFile, t, fontFamily, fontBold, isRTL }) {
  const options = [
    { icon: ImageIcon, label: t('chat.attach.photoLibrary'), color: T.brand, bg: T.brandLighter, onPress: onPickImage },
    { icon: Camera, label: t('chat.attach.camera'), color: T.secondary600 || T.secondary, bg: T.secondary50 || T.brandLighter, onPress: onPickCamera },
    { icon: File, label: t('chat.attach.document'), color: T.primary600 || T.brandDark, bg: T.brandLighter, onPress: onPickFile },
  ];
  return (
    <Modal visible={visible} transparent animationType='slide' onRequestClose={onClose}>
      <Pressable style={{ flex: 1 }} onPress={onClose} />
      <View
        style={{
          backgroundColor: T.surface,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingBottom: 36,
          paddingTop: 14,
          borderWidth: 1.5,
          borderTopColor: 'rgba(255,255,255,0.95)',
          borderStartColor: 'rgba(255,255,255,0.88)',
          borderBottomColor: 'rgba(100,116,139,0.22)',
          borderEndColor: 'rgba(100,116,139,0.18)',
          shadowColor: '#64748b',
          shadowOpacity: 0.42,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: -6 },
          elevation: 20,
        }}>
        <View style={{ alignItems: 'center', marginBottom: 16 }}>
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: T.border }} />
        </View>
        <Text
          style={{
            fontSize: 15,
            fontFamily: fontBold,
            color: T.textPrimary,
            paddingHorizontal: 20,
            marginBottom: 20,
            textAlign: isRTL ? 'right' : 'left',
          }}>
          {t('chat.attach.title')}
        </Text>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-around', paddingHorizontal: 20 }}>
          {options.map(({ icon: Icon, label, color, bg, onPress }, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => {
                onClose();
                setTimeout(onPress, 300);
              }}
              style={{ alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 20,
                  backgroundColor: bg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: `${color}22`,
                }}>
                <Icon size={26} color={color} strokeWidth={2} />
              </View>
              <Text style={{ fontSize: 12, color: T.textSecondary, fontFamily }}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>
  );
}

// ── Voice Recorder ────────────────────────────────────────────────────────────
function VoiceRecorderButton({ onVoiceSend, disabled, isRTL, t }) {
  const [recording, setRecording] = useState(false);
  const [recordingObj, setRecordingObj] = useState(null);
  const [duration, setDuration] = useState(0);
  const timerRef = useRef(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (recording) {
      Animated.loop(Animated.sequence([Animated.timing(pulseAnim, { toValue: 1.3, duration: 600, useNativeDriver: true }), Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true })])).start();
      timerRef.current = setInterval(() => setDuration(d => d + 1), 1000);
    } else {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(1);
      clearInterval(timerRef.current);
      setDuration(0);
    }
    return () => clearInterval(timerRef.current);
  }, [recording]);

  const startRecording = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('chat.alerts.permissionTitle'), t('chat.alerts.micPermission'));
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording: rec } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      setRecordingObj(rec);
      setRecording(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {
      console.error('Recording error:', e);
    }
  };

  const stopAndSend = async () => {
    if (!recordingObj) return;
    try {
      await recordingObj.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const uri = recordingObj.getURI();
      setRecordingObj(null);
      setRecording(false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (uri && duration > 0) onVoiceSend({ uri, duration });
    } catch (e) {
      setRecording(false);
    }
  };

  const cancelRecording = async () => {
    if (!recordingObj) return;
    try {
      await recordingObj.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
    } catch {}
    setRecordingObj(null);
    setRecording(false);
  };

  if (recording) {
    return (
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
        <TouchableOpacity onPress={cancelRecording} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#fee2e2', alignItems: 'center', justifyContent: 'center' }}>
          <X size={16} color={T.danger} strokeWidth={2.5} />
        </TouchableOpacity>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: T.brandLighter,
            borderRadius: 20,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderWidth: 1,
            borderColor: T.brandLight,
          }}>
          <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: T.danger, transform: [{ scale: pulseAnim }] }} />
          <Text style={{ fontSize: 13, fontWeight: '600', color: T.brand, minWidth: 36 }}>{`${String(Math.floor(duration / 60)).padStart(2, '0')}:${String(duration % 60).padStart(2, '0')}`}</Text>
        </View>
        <TouchableOpacity onPress={stopAndSend}>
          <LinearGradient colors={[T.gradientFrom || T.brand, T.gradientTo || T.secondary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
            <Send size={17} color='#fff' strokeWidth={2.5} style={{ marginEnd: 2 }} />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <TouchableOpacity onPress={startRecording} disabled={disabled} style={{ opacity: disabled ? 0.4 : 1 }}>
      <View
        style={{
          width: 44,
          height: 44,
          alignItems: 'center',
          justifyContent: 'center',
          ...neuRaisedStyle(NEU_BG, 0.9, 22),
        }}>
        <Mic size={19} color={T.brand} strokeWidth={2} />
      </View>
    </TouchableOpacity>
  );
}

// ── Voice Message Bubble ──────────────────────────────────────────────────────
const VOICE_BARS = 26;

// Only one voice note may play at a time across the whole thread.
let activeVoicePause = null;

function voiceWaveform(seed) {
  const key = String(seed || '');
  let h = 0;
  for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) % 100000;
  return Array.from({ length: VOICE_BARS }, (_, i) => {
    h = (h * 1103515245 + 12345) % 2147483648;
    return 5 + ((h >> 8) % 15);
  });
}

function VoiceMessageBubble({ duration, uri, fontFamily, isRTL, mine }) {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const soundRef = useRef(null);
  const mountedRef = useRef(true);
  const [trackWidth, setTrackWidth] = useState(0);

  // Backend may send seconds or milliseconds — normalise to seconds.
  const totalSeconds = useMemo(() => {
    const n = Number(duration) || 0;
    return n > 1000 ? Math.round(n / 1000) : Math.round(n);
  }, [duration]);

  const bars = useMemo(() => voiceWaveform(uri || totalSeconds), [uri, totalSeconds]);

  const accent = mine ? T.brandDark : T.brand;
  const timeColor = mine ? T.bubbleMineText : T.textMuted;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (activeVoicePause === soundRef.current) activeVoicePause = null;
      soundRef.current?.unloadAsync?.();
      soundRef.current = null;
    };
  }, []);

  const onStatus = useCallback(status => {
    if (!mountedRef.current || !status?.isLoaded) return;
    const total = status.durationMillis || 0;
    setProgress(total ? status.positionMillis / total : 0);
    setElapsed(Math.round((status.positionMillis || 0) / 1000));
    if (status.didJustFinish) {
      setPlaying(false);
      setProgress(0);
      setElapsed(0);
      soundRef.current?.setPositionAsync?.(0);
    }
  }, []);

  const togglePlay = useCallback(async () => {
    if (!uri || loading) return;

    if (playing) {
      await soundRef.current?.pauseAsync?.();
      if (mountedRef.current) setPlaying(false);
      return;
    }

    try {
      if (activeVoicePause && activeVoicePause !== soundRef.current) {
        await activeVoicePause.pauseAsync?.();
      }

      if (soundRef.current) {
        activeVoicePause = soundRef.current;
        await soundRef.current.playAsync();
        if (mountedRef.current) setPlaying(true);
        return;
      }

      setLoading(true);
      // Recording leaves iOS in record mode, which routes playback to the earpiece.
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
      const { sound } = await Audio.Sound.createAsync({ uri: buildAbsoluteUrl(uri) || uri }, { shouldPlay: true }, onStatus);

      if (!mountedRef.current) {
        await sound.unloadAsync();
        return;
      }

      soundRef.current = sound;
      activeVoicePause = sound;
      setPlaying(true);
    } catch (e) {
      console.error('Playback error:', e);
      if (mountedRef.current) setPlaying(false);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [uri, playing, loading, onStatus]);

  const seek = useCallback(
    async locationX => {
      const sound = soundRef.current;
      if (!sound || !trackWidth) return;
      const ratio = Math.min(1, Math.max(0, (isRTL ? trackWidth - locationX : locationX) / trackWidth));
      const status = await sound.getStatusAsync();
      if (!status?.isLoaded || !status.durationMillis) return;
      await sound.setPositionAsync(Math.round(status.durationMillis * ratio));
    },
    [trackWidth, isRTL],
  );

  const fmt = s => `${String(Math.floor((s || 0) / 60)).padStart(2, '0')}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;

  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, minWidth: 190 }}>
      <TouchableOpacity
        onPress={togglePlay}
        activeOpacity={0.85}
        accessibilityRole='button'
        style={{
          width: 38,
          height: 38,
          borderRadius: 19,
          backgroundColor: accent,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {loading ? <ActivityIndicator size='small' color='#fff' /> : playing ? <Pause size={15} color='#fff' strokeWidth={2.5} /> : <Play size={15} color='#fff' strokeWidth={2.5} style={{ marginStart: 2 }} />}
      </TouchableOpacity>

      <View style={{ flex: 1, gap: 5 }}>
        <Pressable
          onLayout={e => setTrackWidth(e.nativeEvent.layout.width)}
          onPress={e => seek(e.nativeEvent.locationX)}
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 24,
          }}>
          {bars.map((h, i) => {
            const filled = (i + 1) / VOICE_BARS <= progress;
            return (
              <View
                key={i}
                style={{
                  width: 3,
                  height: h,
                  borderRadius: 2,
                  backgroundColor: accent,
                  opacity: filled ? 1 : 0.3,
                }}
              />
            );
          })}
        </Pressable>

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
          <Mic size={11} color={timeColor} strokeWidth={2} />
          <Text style={{ fontSize: 10, fontFamily, color: timeColor }}>{playing || progress > 0 ? `${fmt(elapsed)} / ${fmt(totalSeconds)}` : fmt(totalSeconds)}</Text>
        </View>
      </View>
    </View>
  );
}

// ── Conversation Row ──────────────────────────────────────────────────────────
function ConversationRow({ convo, me, isActive, onPress, fontFamily, fontBold, isRTL, t }) {
  const others = (convo.chatParticipants || []).map(p => p.user).filter(u => u && u.id !== me?.id);
  const title = convo.isGroup ? convo.name || t('chat.group') : others[0]?.name || others[0]?.email || t('chat.direct');
  const last = convo.lastMessage;
  const preview =
    last?.messageType === 'text'
      ? last?.content
      : last?.messageType === 'image'
        ? `📷 ${t('chat.preview.photo')}`
        : last?.messageType === 'video'
          ? `🎬 ${t('chat.preview.video')}`
          : last?.messageType === 'file'
            ? `📎 ${t('chat.preview.file')}`
            : last?.messageType === 'voice'
              ? `🎤 ${t('chat.preview.voice')}`
              : '';
  const hasUnread = (convo.unreadCount || 0) > 0;
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Reanimated.View style={animStyle}>
      <Pressable
        onPressIn={() => {
          scale.value = withSpring(0.985, { damping: 22 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 22 });
        }}
        onPress={() => {
          Haptics.selectionAsync();
          onPress();
        }}
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingVertical: 12,
          marginHorizontal: SPACING[3],
          marginBottom: SPACING[3],
          gap: 12,
          ...neuRaisedStyle(NEU_BG, 1, RADIUS['2xl']),
          ...(isActive
            ? {
                borderTopColor: T.brandLight,
                borderStartColor: T.brandLight,
                borderBottomColor: T.brand,
                borderEndColor: T.brand,
              }
            : null),
        }}>
        <Avatar user={others[0] || {}} size={46} raised />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 4,
              gap: 6,
            }}>
            <Text style={{ fontSize: 15.5, fontFamily: fontBold, color: T.textPrimary, flex: 1, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
              {title}
            </Text>
            <Text style={{ fontSize: 11, fontFamily, color: hasUnread ? T.brand : T.textMuted, flexShrink: 0 }}>{last?.created_at ? timeHHMM(last.created_at, isRTL) : ''}</Text>
          </View>
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}>
            <Text
              style={{
                fontSize: 13,
                fontFamily,
                color: hasUnread ? T.textSecondary : T.textMuted,
                flex: 1,
                textAlign: isRTL ? 'right' : 'left',
              }}
              numberOfLines={1}>
              {preview}
            </Text>
            <UnreadBadge count={convo.unreadCount} />
          </View>
        </View>
      </Pressable>
    </Reanimated.View>
  );
}

// ── Message Bubble ────────────────────────────────────────────────────────────
function MessageBubble({ msg, me, fontFamily, fontBold, isRTL, t, onLongPress }) {
  const { width: winWidth } = useWindowDimensions();
  const mine = (msg?.sender?.id ?? msg?.senderId) === me?.id;
  const other = msg?.sender || {};
  const isRead = !!msg?.readBy;
  const mediaWidth = Math.min(240, Math.round(winWidth * 0.58));

  const renderContent = () => {
    if (msg.messageType === 'voice') {
      const voiceUri = msg.voiceUri || msg.attachments?.[0]?.url;
      const voiceDuration = msg.voiceDuration || msg.attachments?.[0]?.duration || 0;
      return <VoiceMessageBubble duration={voiceDuration} uri={voiceUri} fontFamily={fontFamily} isRTL={isRTL} mine={mine} />;
    }
    if (msg.messageType === 'text' && msg.content) {
      return (
        <Text
          style={{
            fontSize: 15,
            lineHeight: 22,
            fontFamily,
            color: mine ? T.bubbleMineText : T.textPrimary,
            textAlign: isRTL ? 'right' : 'left',
          }}>
          {msg.content}
        </Text>
      );
    }
    if (msg.messageType === 'image' && Array.isArray(msg.attachments)) {
      return (
        <View style={{ gap: 4 }}>
          {msg.attachments.map((a, i) => {
            const imgUri = buildAbsoluteUrl(a.url);
            return imgUri ? (
              <TouchableOpacity key={i} onPress={() => Linking.openURL(imgUri)} activeOpacity={0.85}>
                <Image
                  source={{ uri: imgUri }}
                  style={{
                    width: mediaWidth,
                    height: Math.round(mediaWidth * 0.8),
                    borderRadius: RADIUS.md,
                    backgroundColor: T.brandLighter,
                  }}
                  resizeMode='cover'
                />
              </TouchableOpacity>
            ) : (
              <View key={i} style={{ width: mediaWidth, height: Math.round(mediaWidth * 0.8), borderRadius: RADIUS.md, backgroundColor: T.brandLighter, alignItems: 'center', justifyContent: 'center' }}>
                <ImageIcon size={28} color={T.brand} strokeWidth={1.5} />
                <Text style={{ fontSize: 11, marginTop: 4, fontFamily: fontFamily, color: T.brand }}>{a.name}</Text>
              </View>
            );
          })}
        </View>
      );
    }
    if (msg.messageType === 'video' && Array.isArray(msg.attachments)) {
      return (
        <View style={{ gap: 4 }}>
          {msg.attachments.map((a, i) => {
            const videoUri = buildAbsoluteUrl(a.url);
            return (
              <TouchableOpacity
                key={i}
                onPress={() => videoUri && Linking.openURL(videoUri)}
                activeOpacity={0.85}
                style={{
                  width: mediaWidth,
                  height: Math.round(mediaWidth * 0.7),
                  borderRadius: RADIUS.md,
                  backgroundColor: '#0f172a',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Video size={28} color='#fff' strokeWidth={1.8} />
                <Text style={{ fontSize: 11, marginTop: 6, fontFamily, color: '#fff' }} numberOfLines={1}>
                  {a.name || t('chat.preview.video')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }
    if (msg.messageType === 'file' && Array.isArray(msg.attachments)) {
      return (
        <View style={{ gap: 4 }}>
          {msg.attachments.map((a, i) => {
            const fileUri = buildAbsoluteUrl(a.url);
            return (
              <TouchableOpacity
                key={i}
                onPress={() => fileUri && Linking.openURL(fileUri)}
                activeOpacity={0.85}
                style={{
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: mine ? 'rgba(37,99,235,0.08)' : T.brandLighter,
                  borderRadius: RADIUS.md,
                  padding: SPACING[2],
                }}>
                <Paperclip size={15} color={T.brand} strokeWidth={2} />
                <Text style={{ flex: 1, fontSize: 13, fontFamily, color: T.textPrimary, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                  {a.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      );
    }
    return null;
  };

  // Manual RTL: logical start/end props do NOT flip (native layout stays LTR),
  // so the bubble "tail" corner is computed explicitly per direction.
  const tailOnLeft = mine ? isRTL : !isRTL;

  return (
    <Pressable
      onLongPress={() => onLongPress?.(msg)}
      delayLongPress={380}
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        justifyContent: mine ? 'flex-end' : 'flex-start',
        alignItems: 'flex-start',
        gap: 6,
        marginBottom: 3,
        paddingHorizontal: 12,
      }}>
      {!mine && (
        <View style={{ marginTop: 2 }}>
          <Avatar user={other} size={26} raised />
        </View>
      )}
      <View
        style={{
          maxWidth: '76%',
          paddingHorizontal: 12,
          paddingVertical: 8,
          ...neuRaisedStyle(mine ? T.bubbleMine : NEU_BG, 0.7),
          borderRadius: 16,
          borderTopLeftRadius: tailOnLeft ? 4 : 16,
          borderTopRightRadius: tailOnLeft ? 16 : 4,
          ...(mine
            ? {
                borderTopColor: 'rgba(255,255,255,0.9)',
                borderStartColor: 'rgba(255,255,255,0.8)',
                borderBottomColor: 'rgba(37,99,235,0.25)',
                borderEndColor: 'rgba(37,99,235,0.2)',
              }
            : null),
        }}>
        {renderContent()}
        {msg?.failed && (
          <View style={{ marginTop: 8 }}>
            <Text
              style={{
                fontSize: 11,
                fontFamily,
                color: T.danger,
                textAlign: isRTL ? 'right' : 'left',
              }}>
              {t('chat.message.failed')}
            </Text>
          </View>
        )}

        <View
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: 3,
            marginTop: 4,
            justifyContent: 'flex-end',
          }}>
          <Text style={{ fontSize: 10, fontFamily, color: mine ? T.brand : T.textMuted }}>{timeHHMM(msg.created_at, isRTL)}</Text>
          {mine && (isRead ? <CheckCheck size={14} color={T.tick} strokeWidth={2.5} /> : <Check size={14} color={T.textMuted} strokeWidth={2.5} />)}
        </View>
      </View>
    </Pressable>
  );
}

// ── Typing indicator ──────────────────────────────────────────────────────────
function TypingIndicator({ fontFamily, isRTL }) {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const bounce = (anim, delay) => Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(anim, { toValue: -5, duration: 260, useNativeDriver: true }), Animated.timing(anim, { toValue: 0, duration: 260, useNativeDriver: true })])).start();
    bounce(dot1, 0);
    bounce(dot2, 130);
    bounce(dot3, 260);
  }, []);
  return (
    <View
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'flex-end',
        gap: 6,
        marginBottom: 4,
        paddingHorizontal: 12,
        justifyContent: 'flex-start',
      }}>
      <View style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 2, ...neuRaisedStyle(NEU_BG, 0.7, 13) }}>
        <User size={12} color={T.brand} strokeWidth={2} />
      </View>
      <View
        style={{
          paddingHorizontal: 14,
          paddingVertical: 12,
          ...neuRaisedStyle(NEU_BG, 0.7),
          borderRadius: 16,
          borderTopLeftRadius: isRTL ? 16 : 4,
          borderTopRightRadius: isRTL ? 4 : 16,
        }}>
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', height: 14 }}>
          {[dot1, dot2, dot3].map((anim, i) => (
            <Animated.View
              key={i}
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: T.brand,
                transform: [{ translateY: anim }],
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

// ── Date separator ────────────────────────────────────────────────────────────
function DateSeparator({ label, fontFamily }) {
  return (
    <View style={{ alignItems: 'center', marginVertical: 12 }}>
      <View
        style={{
          paddingHorizontal: 14,
          paddingVertical: 5,
          ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.full),
        }}>
        <Text style={{ fontSize: 11, fontFamily, color: T.brand, fontWeight: '600' }}>{label}</Text>
      </View>
    </View>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────
function EmptyMessagesState({ fontFamily, fontBold, t }) {
  return (
    <Reanimated.View
      entering={FadeIn.duration(380)}
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: SPACING[8],
        backgroundColor: NEU_PAGE,
      }}>
      <View
        style={{
          width: 88,
          height: 88,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 20,
          ...neuRaisedStyle(NEU_BG, 0.9, 44),
        }}>
        <MessageCircle size={38} color={T.brand} strokeWidth={1.5} />
      </View>
      <Text style={{ fontSize: 18, fontFamily: fontBold, color: T.textPrimary, textAlign: 'center', marginBottom: 8 }}>{t('chat.empty.pick')}</Text>
      <Text style={{ fontSize: 13, fontFamily, color: T.textSecondary, textAlign: 'center', lineHeight: 20, maxWidth: 240 }}>{t('chat.empty.hint')}</Text>
    </Reanimated.View>
  );
}

// ── Composer ──────────────────────────────────────────────────────────────────
function Composer({ onSend, onVoiceSend, sending, disabled, offline, onTyping, fontFamily, fontBold, isRTL, t, bottomInset = 0, keyboardVisible = false }) {
  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);
  // Typing is allowed whenever a conversation is open; send/attach need the socket
  const canType = !disabled;
  const actionsBlocked = disabled || !!offline;
  const canSend = text.trim().length > 0 && !sending && !actionsBlocked;

  const handleSend = () => {
    if (!canSend) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSend(text.trim());
    setText('');
  };

  const pickFromLibrary = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('chat.alerts.permissionTitle'), t('chat.alerts.photosPermission'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.All, allowsMultipleSelection: true, quality: 0.85 });
    if (!result.canceled && result.assets?.length) {
      const firstKind = detectAttachmentKind(result.assets[0], 'image');
      onSend(null, { type: firstKind, assets: result.assets });
    }
  };

  const pickFromCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('chat.alerts.permissionTitle'), t('chat.alerts.cameraPermission'));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.85 });
    if (!result.canceled && result.assets?.length) onSend(null, { type: 'image', assets: result.assets });
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
      if (result.assets?.length) onSend(null, { type: 'file', assets: result.assets });
    } catch (e) {
      console.error('Document pick error:', e);
    }
  };

  return (
    <>
      <EmojiPicker
        visible={showEmoji}
        onClose={() => setShowEmoji(false)}
        onSelect={emoji => {
          setText(prev => prev + emoji);
          setShowEmoji(false);
        }}
      />
      <AttachmentPicker visible={showAttach} onClose={() => setShowAttach(false)} onPickImage={pickFromLibrary} onPickCamera={pickFromCamera} onPickFile={pickDocument} t={t} fontFamily={fontFamily} fontBold={fontBold} isRTL={isRTL} />

      <View
        style={{
          backgroundColor: NEU_PAGE,
          paddingHorizontal: SPACING[3],
          paddingTop: SPACING[2],
          paddingBottom: keyboardVisible ? SPACING[2] : Math.max(bottomInset, SPACING[2]),
        }}>
        <View
          style={{
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: 10,
            padding: 10,
            ...neuRaisedStyle(NEU_BG, 1.05, RADIUS['2xl']),
          }}>
          {/* Attachment */}
          <TouchableOpacity
            disabled={actionsBlocked}
            onPress={() => setShowAttach(true)}
            hitSlop={8}
            style={{
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: actionsBlocked ? 0.4 : 1,
              ...neuRaisedStyle(NEU_BG, 1, 22),
            }}>
            <Plus size={18} color={T.brand} strokeWidth={2.5} />
          </TouchableOpacity>

          {/* Text input — same raised neumorphic border/shadow as + and mic */}
          <View
            style={{
              flex: 1,
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              paddingHorizontal: 14,
              paddingVertical: Platform.OS === 'android' ? 6 : 10,
              gap: 8,
              minHeight: 48,
              ...neuRaisedStyle(NEU_BG, 1, 22),
              ...(focused
                ? Platform.OS === 'android'
                  ? {
                      borderColor: 'rgba(37,99,235,0.35)',
                      shadowColor: T.brandDark,
                      shadowOpacity: 0.28,
                    }
                  : {
                      borderTopColor: 'rgba(255,255,255,0.95)',
                      borderStartColor: 'rgba(255,255,255,0.88)',
                      borderBottomColor: 'rgba(37,99,235,0.28)',
                      borderEndColor: 'rgba(37,99,235,0.22)',
                      shadowColor: T.brandDark,
                      shadowOpacity: 0.28,
                    }
                : null),
            }}>
            <TextInput
              ref={inputRef}
              style={{
                flex: 1,
                fontSize: 15,
                lineHeight: 20,
                fontFamily,
                color: T.textPrimary,
                textAlign: isRTL ? 'right' : 'left',
                maxHeight: 110,
                minHeight: 28,
                paddingVertical: Platform.OS === 'android' ? 4 : 2,
                margin: 0,
                ...(Platform.OS === 'android'
                  ? { textAlignVertical: 'center', includeFontPadding: false }
                  : null),
              }}
              value={text}
              onChangeText={v => {
                setText(v);
                onTyping?.();
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={disabled ? t('chat.composer.disabled') : t('chat.composer.placeholder')}
              placeholderTextColor={T.textMuted}
              multiline
              editable={canType}
              showSoftInputOnFocus
              blurOnSubmit={false}
              underlineColorAndroid='transparent'
            />
            <TouchableOpacity
              disabled={actionsBlocked}
              onPress={() => setShowEmoji(true)}
              hitSlop={8}
              style={{ opacity: actionsBlocked ? 0.3 : 1, paddingBottom: 2 }}>
              <Smile size={18} color={showEmoji || focused ? T.brand : T.textMuted} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {/* Send or Voice */}
          {canSend ? (
            <TouchableOpacity onPress={handleSend} hitSlop={6}>
              <LinearGradient
                colors={[T.gradientFrom || T.brand, T.gradientTo || T.secondary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  alignItems: 'center',
                  justifyContent: 'center',
                  shadowColor: T.brandDark,
                  shadowOpacity: 0.5,
                  shadowRadius: 8,
                  shadowOffset: { width: 3, height: 4 },
                  elevation: 8,
                  borderWidth: 1.3,
                  borderTopColor: 'rgba(255,255,255,0.4)',
                  borderStartColor: 'rgba(255,255,255,0.3)',
                  borderBottomColor: 'rgba(15,48,120,0.4)',
                  borderEndColor: 'rgba(15,48,120,0.3)',
                }}>
                {sending ? <ActivityIndicator size='small' color='#fff' /> : <Send size={17} color='#fff' strokeWidth={2.5} style={{ marginEnd: 2 }} />}
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <VoiceRecorderButton onVoiceSend={onVoiceSend} disabled={actionsBlocked} isRTL={isRTL} t={t} />
          )}
        </View>
      </View>
    </>
  );
}

// ── Header glass language (matches CalendarHeader) ───────────────────────────
const HEADER_GLASS = {
  backgroundColor: 'rgba(255,255,255,0.16)',
  borderWidth: 1.3,
  borderTopColor: 'rgba(255,255,255,0.45)',
  borderStartColor: 'rgba(255,255,255,0.35)',
  borderBottomColor: 'rgba(15,48,120,0.35)',
  borderEndColor: 'rgba(15,48,120,0.25)',
  shadowColor: '#0f2280',
  shadowOpacity: 0.35,
  shadowRadius: 6,
  shadowOffset: { width: 2, height: 3 },
  elevation: 5,
};

function GlassPressable({ onPress, style, children, activeScale = 0.9 }) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handlePress = () => {
    scale.value = withSequence(withTiming(activeScale, { duration: 70 }), withSpring(1, { damping: 12, stiffness: 380 }));
    onPress?.();
  };

  return (
    <Reanimated.View style={animStyle}>
      <TouchableOpacity onPress={handlePress} activeOpacity={0.92} style={style}>
        {children}
      </TouchableOpacity>
    </Reanimated.View>
  );
}

// ── Chat View Header ──────────────────────────────────────────────────────────
function ChatViewHeader({ otherUser, typing, onBack, t, fontFamily, fontBold, isRTL, showBack, onModeration }) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: T.primary900 || T.brandDark, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
      <LinearGradient
        colors={[T.gradientFrom || T.brand, T.brandDark, T.gradientVia || T.brandDark]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: RADIUS['2xl'],
          overflow: 'hidden',
          borderWidth: 1.5,
          borderTopColor: 'rgba(255,255,255,0.38)',
          borderStartColor: 'rgba(255,255,255,0.28)',
          borderBottomColor: 'rgba(15,34,128,0.45)',
          borderEndColor: 'rgba(15,34,128,0.35)',
        }}>
        <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, top: -100, start: -50, backgroundColor: 'rgba(255,255,255,0.05)' }} />
        <View style={{ position: 'absolute', width: 140, height: 140, borderRadius: 70, bottom: -50, end: -30, backgroundColor: 'rgba(255,255,255,0.04)' }} />
        <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

        {/* Order matches exercise header: Icon → Title/Desc → Actions */}
        <View style={{ flexDirection: rowDir, alignItems: 'center', padding: SPACING[4], gap: SPACING[3], minHeight: 60 }}>
          {otherUser ? (
            <Avatar user={otherUser} size={44} showOnline raised tone='onPrimary' />
          ) : (
            <View style={{ width: 44, height: 44, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
              <MessageCircle size={20} color='#fff' strokeWidth={2} />
            </View>
          )}

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontFamily: fontBold, color: '#fff', letterSpacing: isRTL ? 0 : -0.3, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
              {otherUser ? otherUser.name || otherUser.email : t('chat.appbar.title')}
            </Text>
            <Text style={{ fontSize: 11, fontFamily, color: typing ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.55)', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
              {otherUser ? (typing ? t('chat.header.typing') : t('chat.header.online')) : t('tabs.chat')}
            </Text>
          </View>

          {otherUser && onModeration ? (
            <GlassPressable
              onPress={onModeration}
              accessibilityLabel={t('chatModeration.report')}
              style={{ width: 44, height: 44, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
              <Bell size={18} color='#fff' strokeWidth={2.2} />
            </GlassPressable>
          ) : null}

          {showBack && (
            <GlassPressable onPress={onBack} style={{ width: 44, height: 44, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
              {isRTL ? <ArrowRight size={20} color='#fff' strokeWidth={2.5} /> : <ArrowLeft size={20} color='#fff' strokeWidth={2.5} />}
            </GlassPressable>
          )}
        </View>
      </LinearGradient>
    </View>
  );
}

// ── Conversation List Header (matches exercise StaticHeader order) ────────────
function ConvoListHeader({ totalUnread, onOpenSettings, filterTab, onFilterChange, t, fontBold, fontFamily, isRTL }) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const tabs = useMemo(
    () => [
      { key: 'all', label: t('chat.tabs.all'), Icon: Inbox },
      { key: 'unread', label: t('chat.tabs.unread'), Icon: Bell },
      { key: 'groups', label: t('chat.tabs.groups'), Icon: Users },
    ],
    [t],
  );

  return (
    <View style={{ backgroundColor: NEU_PAGE }}>
      <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: T.primary900 || T.brandDark, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
        <LinearGradient
          colors={[T.gradientFrom || T.brand, T.brandDark, T.gradientVia || T.brandDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            overflow: 'hidden',
            borderRadius: RADIUS['2xl'],
            borderWidth: 1.5,
            borderTopColor: 'rgba(255,255,255,0.38)',
            borderStartColor: 'rgba(255,255,255,0.28)',
            borderBottomColor: 'rgba(15,34,128,0.45)',
            borderEndColor: 'rgba(15,34,128,0.35)',
            paddingBottom: SPACING[2],
          }}>
          <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -40, start: -80, backgroundColor: 'rgba(255,255,255,0.06)' }} />
          <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -40, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
          <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

          {/* Icon → Title + Desc → Actions  (same as exercise header) */}
          <View style={{ flexDirection: rowDir, alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
            <View style={{ width: 44, height: 44, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
              <MessageCircle size={20} color='#fff' strokeWidth={2} />
            </View>

            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontFamily: fontBold,
                  fontSize: 20,
                  color: '#fff',
                  lineHeight: 24,
                  letterSpacing: isRTL ? 0 : -0.3,
                  textAlign: isRTL ? 'right' : 'left',
                }}
                numberOfLines={1}>
                {t('chat.appbar.title')}
              </Text>
              <Text style={{ fontFamily, fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                {totalUnread > 0 ? t('chat.appbar.unread', { count: totalUnread }) : t('tabs.chat')}
              </Text>
            </View>

            <View style={{ flexDirection: rowDir, gap: 8, flexShrink: 0 }}>
              <GlassPressable onPress={onOpenSettings} style={{ width: 44, height: 44, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', ...HEADER_GLASS }}>
                <Bell size={18} color='#fff' strokeWidth={2} />
                {totalUnread > 0 && (
                  <View
                    style={{
                      position: 'absolute',
                      top: 8,
                      ...(isRTL ? { left: 8 } : { right: 8 }),
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: '#fff',
                    }}
                  />
                )}
              </GlassPressable>
            </View>
          </View>

          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[2], backgroundColor: 'rgba(255,255,255,0.18)' }} />

          <HeaderTabs
            tabs={tabs}
            active={filterTab}
            onChange={onFilterChange}
            isRTL={isRTL}
            showCount={false}
          />
        </LinearGradient>
      </View>
    </View>
  );
}

// ── Socket hook ───────────────────────────────────────────────────────────────
function useChatSocket({ me, activeConvoId, onNewMessage, onMessagesRead, onUserTyping, onConversationUpdated, onMessageError, onSocketStateChange }) {
  const socketRef = useRef(null);
  const activeConvoIdRef = useRef(activeConvoId);
  const handlersRef = useRef({});

  useEffect(() => {
    activeConvoIdRef.current = activeConvoId;
  }, [activeConvoId]);

  useEffect(() => {
    handlersRef.current = {
      onNewMessage,
      onMessagesRead,
      onUserTyping,
      onConversationUpdated,
      onMessageError,
      onSocketStateChange,
    };
  }, [onNewMessage, onMessagesRead, onUserTyping, onConversationUpdated, onMessageError, onSocketStateChange]);

  useEffect(() => {
    if (!me?.id) return;

    let mounted = true;

    (async () => {
      const s = await acquireChatSocket();
      if (!mounted || !s) return;

      const wrap = name => payload => {
        handlersRef.current[name]?.(payload);
      };

      const onConnect = () => {
        handlersRef.current.onSocketStateChange?.(true);
        if (activeConvoIdRef.current) {
          s.emit('join_conversation', activeConvoIdRef.current);
        }
      };
      const onDisconnect = () => handlersRef.current.onSocketStateChange?.(false);
      const onConnectError = () => handlersRef.current.onSocketStateChange?.(false);

      const onNew = wrap('onNewMessage');
      const onRead = wrap('onMessagesRead');
      const onTyping = wrap('onUserTyping');
      const onUpdated = wrap('onConversationUpdated');
      const onError = wrap('onMessageError');

      s.on('connect', onConnect);
      s.on('disconnect', onDisconnect);
      s.on('connect_error', onConnectError);
      s.on('new_message', onNew);
      s.on('messages_read', onRead);
      s.on('user_typing', onTyping);
      s.on('conversation_updated', onUpdated);
      s.on('message_error', onError);

      if (s.connected) onConnect();
      socketRef.current = s;

      // cleanup binders for this subscriber
      socketRef.current._chatScreenCleanup = () => {
        s.off('connect', onConnect);
        s.off('disconnect', onDisconnect);
        s.off('connect_error', onConnectError);
        s.off('new_message', onNew);
        s.off('messages_read', onRead);
        s.off('user_typing', onTyping);
        s.off('conversation_updated', onUpdated);
        s.off('message_error', onError);
      };
    })();

    return () => {
      mounted = false;
      try {
        socketRef.current?._chatScreenCleanup?.();
      } catch {}
      socketRef.current = null;
      releaseChatSocket();
      onSocketStateChange?.(false);
    };
  }, [me?.id]);

  useEffect(() => {
    if (activeConvoId && socketRef.current?.connected) {
      socketRef.current.emit('join_conversation', activeConvoId);
    }
  }, [activeConvoId]);

  const emit = useCallback((event, ...args) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(event, ...args);
      return true;
    }
    return emitChatEvent(event, ...args);
  }, []);

  return { emit, isConnected: !!socketRef.current?.connected };
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function ChatScreen({ onUnreadChange, onOpenFullScreen, onCloseFullScreen, onOpenSettings }) {
  const { colors } = useTenantTheme();
  // Replace token map — never Object.assign into a worklet-captured object.
  T = buildChatTokens(colors);
  const { t, isRTL, locale } = useTranslation();
  const { width: winWidth } = useWindowDimensions();
  const fontBold = getFont('bold', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const [msgPage, setMsgPage] = useState(1);
  const [hasMoreMsgs, setHasMoreMsgs] = useState(true);
  const [loadingMoreMsgs, setLoadingMoreMsgs] = useState(false);
  const MSG_LIMIT = 20;
  const msgPageRef = useRef(1);
  const hasMoreMsgsRef = useRef(true);
  const loadingMoreRef = useRef(false);
  // Inverted FlatList reports the end as reached on mount — only paginate once the user scrolls.
  const paginationEnabledRef = useRef(false);

  const [me, setMe] = useState(null);
  const [convos, setConvos] = useState([]);
  const [filterTab, setFilterTab] = useState('all');
  const [activeId, setActiveId] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [typing, setTyping] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [mobileView, setMobileView] = useState('list');
  const unreadSyncTimer = useRef(null);
  const isWide = winWidth >= PANEL_BREAKPOINT;
  const flatRef = useRef(null);
  const typingTimer = useRef(null);
  const meRef = useRef(null);
  const activeIdRef = useRef(null);
  const selectConvoRef = useRef(null);

  useEffect(() => {
    meRef.current = me;
  }, [me]);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // Notify parent when entering / leaving full-screen messages view
  useEffect(() => {
    if (!isWide) {
      if (mobileView === 'messages') onOpenFullScreen?.();
      else onCloseFullScreen?.();
    }
  }, [mobileView, isWide]);

  const closeMessagesView = useCallback(() => {
    setMobileView('list');
    setActiveId(null);
    setMsgs([]);
    setLoadingMsgs(false);
  }, []);

  // Android hardware back: leave the thread before leaving the Chat tab.
  useEffect(() => {
    if (Platform.OS !== 'android' || isWide || mobileView !== 'messages') return undefined;
    const onHardwareBack = () => {
      closeMessagesView();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onHardwareBack);
    return () => sub.remove();
  }, [mobileView, isWide, closeMessagesView]);

  useEffect(() => {
    let unsubTap = null;
    (async () => {
      await NotificationService.init();
      unsubTap = NotificationService.onNotificationTap(convoId => {
        if (convoId) selectConvoRef.current?.(convoId);
      });
      const cached = await CacheManager.get('current_user');
      if (cached?.data) setMe(cached.data);
      try {
        const user = await ChatAPI.getMe();
        setMe(user);
        await CacheManager.set('current_user', user, 15 * 60 * 1000);
      } catch {}
    })();
    return () => {
      if (typeof unsubTap === 'function') unsubTap();
    };
  }, []);

  const onNewMessage = useCallback(
    message => {
      const myId = meRef.current?.id;
      const isMine = (message?.sender?.id ?? message?.senderId) === myId;
      const currentActiveId = activeIdRef.current;
      const convoId = message?.conversation?.id;

      setMsgs(prev => {
        if (convoId !== currentActiveId) return prev;

        const byRealId = prev.some(m => m.id === message.id);
        if (byRealId) return prev;

        if (message?.tempId) {
          const idx = prev.findIndex(m => m.tempId && m.tempId === message.tempId);
          if (idx !== -1) {
            const next = [...prev];
            next[idx] = { ...message, failed: false };
            return next;
          }
        }

        return [...prev, message];
      });

      setConvos(prev => {
        const exists = prev.some(c => c.id === convoId);
        let next;

        if (!exists && convoId) {
          next = [
            {
              id: convoId,
              lastMessage: message,
              lastMessageAt: message.created_at,
              unreadCount: isMine || convoId === currentActiveId ? 0 : 1,
              chatParticipants: [],
            },
            ...prev,
          ];
        } else {
          next = prev.map(c => {
            if (c.id !== convoId) return c;
            const isOpen = c.id === currentActiveId;
            return {
              ...c,
              lastMessage: message,
              lastMessageAt: message.created_at,
              unreadCount: isMine || isOpen ? 0 : (c.unreadCount || 0) + 1,
            };
          });
        }

        next = next.sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0));

        const total = next.reduce((s, c) => s + (c.unreadCount || 0), 0);
        onUnreadChange?.(total);
        NotificationService.updateBadge(total);
        return next;
      });

      // Match web: mark active conversation as read when receiving
      if (!isMine && convoId && convoId === currentActiveId) {
        emitChatEvent('mark_as_read', convoId);
      }

      if (!isMine) {
        NotificationService.handleIncomingMessage(message, myId);
      }

      if (convoId === currentActiveId) {
        flatRef.current?.scrollToOffset({ offset: 0, animated: true });
      }
    },
    [onUnreadChange],
  );

  const onMessagesRead = useCallback(({ conversationId, userId }) => {
    if (conversationId !== activeIdRef.current) return;
    setMsgs(prev =>
      prev.map(m => {
        if (m.sender?.id !== meRef.current?.id) return m;
        // Backend stores readBy as timestamptz, not an array
        return { ...m, readBy: m.readBy || new Date().toISOString(), _readByUserId: userId };
      }),
    );
  }, []);

  const onUserTyping = useCallback(({ conversationId, typing: isTyping, userId }) => {
    if (conversationId !== activeIdRef.current || userId === meRef.current?.id) return;
    setTyping(!!isTyping);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (isTyping) typingTimer.current = setTimeout(() => setTyping(false), 3000);
  }, []);

  const onConversationUpdated = useCallback(
    updatedConvo => {
      if (!updatedConvo?.id) return;

      setConvos(prev => {
        const exists = prev.some(c => c.id === updatedConvo.id);
        const next = exists ? prev.map(c => (c.id === updatedConvo.id ? { ...c, ...updatedConvo } : c)) : [updatedConvo, ...prev];

        const sorted = next.sort((a, b) => new Date(b.lastMessageAt || b.lastMessage?.created_at || 0) - new Date(a.lastMessageAt || a.lastMessage?.created_at || 0));

        const total = sorted.reduce((s, c) => s + (c.unreadCount || 0), 0);
        onUnreadChange?.(total);
        NotificationService.updateBadge(total);

        return [...sorted];
      });
    },
    [onUnreadChange],
  );

  const onMessageError = useCallback(({ tempId, error }) => {
    if (!tempId) return;

    setMsgs(prev => prev.map(m => (m.tempId === tempId ? { ...m, failed: true, error: error || 'Failed to send' } : m)));
  }, []);

	
  const { emit } = useChatSocket({
    me,
    activeConvoId: activeId,
    onNewMessage,
    onMessagesRead,
    onUserTyping,
    onConversationUpdated,
    onMessageError,
    onSocketStateChange: setSocketConnected,
  });


	  const handleSend = useCallback(
    async (textContent, attachment = null) => {
      if (!activeId || sending) return;

      setSending(true);
      const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

      try {
        if (attachment?.assets?.length) {
          const uploadedAttachments = await Promise.all(
            attachment.assets.map(asset => {
              const kind = detectAttachmentKind(asset, attachment.type || 'file');
              return uploadChatAsset(asset, kind === 'voice' ? 'file' : kind);
            }),
          );

          const firstMime = String(uploadedAttachments[0]?.mimeType || uploadedAttachments[0]?.type || '');
          let messageType = 'file';
          if (/^image\//.test(firstMime) || attachment.type === 'image') messageType = 'image';
          else if (/^video\//.test(firstMime) || attachment.type === 'video') messageType = 'video';

          const optimistic = {
            id: tempId,
            tempId,
            conversation: { id: activeId },
            sender: me,
            content: textContent || null,
            messageType,
            attachments: uploadedAttachments,
            created_at: new Date().toISOString(),
            readBy: null,
          };

          setMsgs(prev => [...prev, optimistic]);

          emit('send_message', {
            conversationId: activeId,
            content: textContent || null,
            messageType,
            attachments: uploadedAttachments,
            tempId,
          });
        } else if (textContent?.trim()) {
          const optimistic = {
            id: tempId,
            tempId,
            conversation: { id: activeId },
            sender: me,
            content: textContent.trim(),
            messageType: 'text',
            attachments: [],
            created_at: new Date().toISOString(),
            readBy: null,
          };

          setMsgs(prev => [...prev, optimistic]);

          emit('typing_stop', activeId);
          emit('send_message', {
            conversationId: activeId,
            content: textContent.trim(),
            messageType: 'text',
            attachments: [],
            tempId,
          });
        }

        flatRef.current?.scrollToOffset({ offset: 0, animated: true });
      } catch (e) {
        console.error('Send message error:', e);
        setMsgs(prev => prev.map(m => (m.tempId === tempId ? { ...m, failed: true } : m)));
        Alert.alert(t('chat.alerts.errorTitle'), t('chat.alerts.sendFailed'));
      } finally {
        setSending(false);
      }
    },
    [activeId, sending, me, emit, t],
  );
  const handleVoiceSend = useCallback(
    async ({ uri, duration }) => {
      if (!activeId || !uri) return;

      const tempId = `tmp-${Date.now()}`;

      try {
        const ext = (uri.match(/\.([a-z0-9]+)(?:\?|$)/i)?.[1] || 'm4a').toLowerCase();
        const uploaded = await uploadChatAsset(
          {
            uri,
            name: `voice-${Date.now()}.${ext}`,
            // 'audio/m4a' is not a registered MIME type — players reject it.
            mimeType: ext === 'm4a' || ext === 'mp4' ? 'audio/mp4' : `audio/${ext}`,
          },
          'voice',
        );

        const attachment = { ...uploaded, duration };

        const optimistic = {
          id: tempId,
          tempId,
          conversation: { id: activeId },
          sender: me,
          content: null,
          messageType: 'voice',
          attachments: [attachment],
          voiceUri: attachment.url,
          voiceDuration: duration,
          created_at: new Date().toISOString(),
          readBy: null,
        };

        setMsgs(prev => [...prev, optimistic]);

        emit('send_message', {
          conversationId: activeId,
          content: null,
          messageType: 'voice',
          attachments: [attachment],
          tempId,
        });

        flatRef.current?.scrollToOffset({ offset: 0, animated: true });
      } catch (e) {
        console.error('Voice send error:', e);
        Alert.alert(t('chat.alerts.errorTitle'), t('chat.alerts.voiceFailed'));
      }
    },
    [activeId, me, emit, t],
  );

  const syncUnreadOverview = useCallback(async () => {
    try {
      const res = await apiClient.get('/chat/unread');
      const overview = res?.data?.data ?? res?.data ?? res;

      const total = typeof overview?.totalUnread === 'number' ? overview.totalUnread : Number(overview?.totalUnread || 0);

      onUnreadChange?.(Math.max(0, total));
      NotificationService.updateBadge(Math.max(0, total));

      if (Array.isArray(overview?.conversations)) {
        setConvos(prev =>
          prev.map(c => {
            const found = overview.conversations.find(x => x.id === c.id);
            return found ? { ...c, unreadCount: found.unreadCount || 0 } : c;
          }),
        );
      }
    } catch (e) {
      console.error('syncUnreadOverview error:', e);
    }
  }, [onUnreadChange]);

  const retryFailedMessage = useCallback(
    async failedMsg => {
      if (!failedMsg || sending) return;

      setMsgs(prev => prev.filter(m => (m.id || m.tempId) !== (failedMsg.id || failedMsg.tempId)));

      if (failedMsg.messageType === 'voice') {
        const firstAttachment = failedMsg.attachments?.[0];
        const source = failedMsg.voiceUri || firstAttachment?.url;
        const duration = failedMsg.voiceDuration || firstAttachment?.duration || 0;

        // Already uploaded (server path) — only the emit failed, so re-emit as is.
        if (firstAttachment && source && !/^file:|^content:/i.test(source)) {
          const tempId = `tmp-${Date.now()}`;
          setMsgs(prev => [...prev, { ...failedMsg, id: tempId, tempId, failed: false }]);
          emit('send_message', {
            conversationId: activeId,
            content: null,
            messageType: 'voice',
            attachments: [firstAttachment],
            tempId,
          });
          return;
        }

        await handleVoiceSend({ uri: source, duration });
        return;
      }

      if (failedMsg.messageType === 'image' || failedMsg.messageType === 'file') {
        Alert.alert(t('chat.alerts.retryTitle'), t('chat.alerts.retryAttachment'));
        return;
      }

      await handleSend(failedMsg.content || '');
    },
    [handleSend, handleVoiceSend, sending, t, emit, activeId],
  );

  const loadConvos = useCallback(
    async () => {
      // Stale-while-revalidate: hydrate instantly from cache, then refresh.
      const cached = await CacheManager.get(CONVOS_CACHE_KEY);
      const hasCache = Array.isArray(cached?.data) && cached.data.length > 0;
      if (hasCache) {
        setConvos(cached.data);
        setLoadingConvos(false);
      } else {
        setLoadingConvos(true);
      }

      try {
        const list = await ChatAPI.listConversations();
        setConvos(list);
        await CacheManager.set(CONVOS_CACHE_KEY, list, 5 * 60 * 1000);
        const total = list.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
        onUnreadChange?.(total);
        await NotificationService.updateBadge(total);
      } catch {
        // Network failed — cached data (if any) is already displayed.
      } finally {
        setLoadingConvos(false);
      }
    },
    [onUnreadChange],
  );

  useEffect(() => {
    loadConvos();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        loadConvos();
        syncUnreadOverview();
        NotificationService.registerPushTokenWithBackend();
        if (activeIdRef.current) {
          NotificationService.dismissConversation(activeIdRef.current);
        }
      }
    });
    return () => sub.remove();
  }, [loadConvos, syncUnreadOverview]);

  const selectConvo = useCallback(
    async convoId => {
      const prevId = activeIdRef.current;
      if (prevId && prevId !== convoId) {
        emit('leave_conversation', prevId);
      }

      // Keep the thread behind a skeleton until page-1 messages are ready.
      // FlatList must not mount early — that caused repeated fetches and scroll jumps.
      setActiveId(convoId);
      setTyping(false);
      setMsgs([]);
      setLoadingMsgs(true);
      setMsgPage(1);
      setHasMoreMsgs(true);
      msgPageRef.current = 1;
      hasMoreMsgsRef.current = true;
      loadingMoreRef.current = false;
      paginationEnabledRef.current = false;
      setLoadingMoreMsgs(false);
      if (!isWide) {
        setMobileView('messages');
        onOpenFullScreen?.();
      }

      try {
        const data = await ChatAPI.getMessages(convoId, 1, MSG_LIMIT);
        if (activeIdRef.current !== convoId) return;

        setMsgs(Array.isArray(data) ? data : []);
        const more = Array.isArray(data) && data.length === MSG_LIMIT;
        setHasMoreMsgs(more);
        hasMoreMsgsRef.current = more;
        msgPageRef.current = 1;
        setMsgPage(1);
        await CacheManager.set(`${MSGS_CACHE_PREFIX}${convoId}`, data, 5 * 60 * 1000);
        emit('join_conversation', convoId);
        emit('mark_as_read', convoId);
        setConvos(prev => {
          const updated = prev.map(c => (c.id === convoId ? { ...c, unreadCount: 0 } : c));
          const total = updated.reduce((s, c) => s + (c.unreadCount || 0), 0);
          onUnreadChange?.(total);
          NotificationService.updateBadge(total);
          return updated;
        });
        await NotificationService.dismissConversation(convoId);
      } catch {
        // Network failed — fall back to cache only after the request fails.
        if (activeIdRef.current !== convoId) return;
        const cached = await CacheManager.get(`${MSGS_CACHE_PREFIX}${convoId}`);
        if (Array.isArray(cached?.data) && cached.data.length > 0) {
          setMsgs(cached.data);
        }
      } finally {
        if (activeIdRef.current === convoId) setLoadingMsgs(false);
      }
    },
    [emit, isWide, onUnreadChange, onOpenFullScreen],
  );

  useEffect(() => {
    selectConvoRef.current = selectConvo;
  }, [selectConvo]);

  const loadMoreMessages = useCallback(async () => {
    const convoId = activeIdRef.current;
    if (!convoId) return;
    if (!paginationEnabledRef.current) return;
    if (loadingMoreRef.current || !hasMoreMsgsRef.current) return;

    loadingMoreRef.current = true;
    setLoadingMoreMsgs(true);

    const nextPage = msgPageRef.current + 1;
    try {
      const data = await ChatAPI.getMessages(convoId, nextPage, MSG_LIMIT);
      if (activeIdRef.current !== convoId) return;
      if (data.length === 0) {
        hasMoreMsgsRef.current = false;
        setHasMoreMsgs(false);
        return;
      }
      msgPageRef.current = nextPage;
      setMsgPage(nextPage);
      const more = data.length === MSG_LIMIT;
      hasMoreMsgsRef.current = more;
      setHasMoreMsgs(more);
      // Prepend older messages
      setMsgs(prev => [...data, ...prev]);
    } catch {
    } finally {
      loadingMoreRef.current = false;
      setLoadingMoreMsgs(false);
    }
  }, []);

  // Inverted list: the oldest message sits at the far scroll end.
  // Driving pagination from real scroll metrics avoids the onEndReached
  // burst that fires on mount before the user has scrolled at all.
  const onMessagesScroll = useCallback(
    e => {
      if (!paginationEnabledRef.current) return;
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const scrollable = contentSize.height - layoutMeasurement.height;
      if (scrollable <= 0) return;
      if (scrollable - contentOffset.y <= 160) loadMoreMessages();
    },
    [loadMoreMessages],
  );

  const openDirect = useCallback(
    async userId => {
      try {
        const conv = await ChatAPI.getOrCreateDirect(userId);
        await loadConvos();
        setSearchResults([]);
        if (conv?.id) await selectConvo(conv.id);
      } catch {}
    },
    [loadConvos, selectConvo],
  );




  const handleTyping = useCallback(() => {
    if (!activeId) return;
    emit('typing_start', activeId);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => emit('typing_stop', activeId), 2000);
  }, [activeId, emit]);

  const convosHydratedRef = useRef(false);

  useEffect(() => {
    // Don't wipe the nav badge with 0 before the first conversations fetch completes.
    if (loadingConvos && !convosHydratedRef.current) return;
    convosHydratedRef.current = true;
    const total = convos.reduce((s, c) => s + (c.unreadCount || 0), 0);
    onUnreadChange?.(total);
  }, [convos, loadingConvos, onUnreadChange]);

  // Keep caches in sync with socket-driven updates so reopening is never stale.
  useEffect(() => {
    if (!loadingConvos && convos.length > 0) {
      CacheManager.set(CONVOS_CACHE_KEY, convos, 5 * 60 * 1000);
    }
  }, [convos, loadingConvos]);

  useEffect(() => {
    if (activeId && !loadingMsgs && msgs.length > 0) {
      const persistable = msgs.filter(m => !m.failed).slice(-MSG_LIMIT);
      if (persistable.length > 0) {
        CacheManager.set(`${MSGS_CACHE_PREFIX}${activeId}`, persistable, 5 * 60 * 1000);
      }
    }
  }, [msgs, activeId, loadingMsgs]);

  const filteredConvos = useMemo(() => {
    if (filterTab === 'unread') return convos.filter(c => (c.unreadCount || 0) > 0);
    if (filterTab === 'groups') return convos.filter(c => c.isGroup);
    return convos;
  }, [convos, filterTab]);

  const totalUnread = useMemo(() => convos.reduce((s, c) => s + (c.unreadCount || 0), 0), [convos]);
  const activeConvo = useMemo(() => convos.find(c => c.id === activeId) || null, [convos, activeId]);
  const otherUser = useMemo(() => {
    if (!activeConvo || !me) return null;
    return (activeConvo.chatParticipants || []).map(p => p.user).filter(u => u && u.id !== me.id)[0] || null;
  }, [activeConvo, me]);

  const submitReport = useCallback(
    async ({ reason, messageId, reportedUserId }) => {
      try {
        await apiClient.post(
          '/chat/report',
          {
            conversationId: activeId,
            messageId: messageId || undefined,
            reportedUserId: reportedUserId || otherUser?.id,
            reason,
          },
          { silentErrors: true },
        );
        Alert.alert(t('chatModeration.reportTitle'), t('chatModeration.reportSuccess'));
      } catch {
        Alert.alert(t('chatModeration.reportTitle'), t('chatModeration.reportFailed'));
      }
    },
    [activeId, otherUser?.id, t],
  );

  const openReportSheet = useCallback(
    msg => {
      const reportedUserId = msg?.sender?.id || msg?.senderId || otherUser?.id;
      Alert.alert(t('chatModeration.reportTitle'), t('chatModeration.reportBody'), [
        {
          text: t('chatModeration.reportSpam'),
          onPress: () => submitReport({ reason: 'spam', messageId: msg?.id, reportedUserId }),
        },
        {
          text: t('chatModeration.reportAbuse'),
          onPress: () => submitReport({ reason: 'abuse', messageId: msg?.id, reportedUserId }),
        },
        {
          text: t('chatModeration.reportInappropriate'),
          onPress: () => submitReport({ reason: 'inappropriate', messageId: msg?.id, reportedUserId }),
        },
        { text: t('chatModeration.cancel'), style: 'cancel' },
      ]);
    },
    [otherUser?.id, submitReport, t],
  );

  const openModerationMenu = useCallback(() => {
    if (!otherUser?.id) return;
    Alert.alert(otherUser.name || otherUser.email || t('chatModeration.report'), undefined, [
      { text: t('chatModeration.report'), onPress: () => openReportSheet(null) },
      {
        text: t('chatModeration.block'),
        style: 'destructive',
        onPress: () => {
          Alert.alert(t('chatModeration.blockTitle'), t('chatModeration.blockBody'), [
            { text: t('chatModeration.cancel'), style: 'cancel' },
            {
              text: t('chatModeration.blockConfirm'),
              style: 'destructive',
              onPress: async () => {
                try {
                  await apiClient.post(`/chat/block/${otherUser.id}`, null, { silentErrors: true });
                  setConvos(prev => prev.filter(c => c.id !== activeId));
                  setActiveId(null);
                  Alert.alert(t('chatModeration.block'), t('chatModeration.blockSuccess'));
                } catch {
                  Alert.alert(t('chatModeration.block'), t('chatModeration.blockFailed'));
                }
              },
            },
          ]);
        },
      },
      { text: t('chatModeration.cancel'), style: 'cancel' },
    ]);
  }, [activeId, openReportSheet, otherUser, t]);

  // Built ascending (oldest → newest), then reversed for the inverted FlatList:
  // index 0 renders at the bottom, so the thread opens at the newest message
  // with no scroll animation and date separators stay above their day.
  const messageRows = useMemo(() => {
    const rows = [];
    let lastDate = '';
    msgs.forEach((m, index) => {
      const d = new Date(m.created_at).toDateString();
      if (d !== lastDate) {
        rows.push({ type: 'sep', id: `sep-${m.created_at}-${d}`, label: dateLabel(m.created_at, t, locale) });
        lastDate = d;
      }
      rows.push({ type: 'msg', id: String(m.id || m.tempId || `msg-${index}`), data: m });
    });
    if (typing) rows.push({ type: 'typing', id: 'typing-indicator' });
    rows.reverse();
    return rows;
  }, [msgs, typing, t, locale]);

  useEffect(() => {
    syncUnreadOverview();

    unreadSyncTimer.current = setInterval(() => {
      syncUnreadOverview();
    }, 15000);

    return () => {
      if (unreadSyncTimer.current) {
        clearInterval(unreadSyncTimer.current);
        unreadSyncTimer.current = null;
      }
    };
  }, [syncUnreadOverview]);

  // ── Messages Panel ─────────────────────────────────────────────────────────
  // Full-screen: absolute position, sits above FloatingBar
  const MessagesPanel = (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <ChatViewHeader
        otherUser={otherUser}
        typing={typing}
        onBack={closeMessagesView}
        t={t}
        fontFamily={fontMedium}
        fontBold={fontBold}
        isRTL={isRTL}
        showBack={!isWide}
        onModeration={otherUser ? openModerationMenu : undefined}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 70 : 0}>
        {!activeId ? (
          <EmptyMessagesState fontFamily={fontMedium} fontBold={fontBold} t={t} />
        ) : loadingMsgs ? (
          // Full-height stable loading skeleton
          <MessagesLoadingSkeleton isRTL={isRTL} />
        ) : (
          <FlatList
            key={activeId}
            ref={flatRef}
            inverted
            style={{ flex: 1 }}
            data={messageRows}
            keyExtractor={item => item.id}
            contentContainerStyle={{ paddingTop: 12, paddingBottom: 12 }}
            showsVerticalScrollIndicator={false}
            decelerationRate='normal'
            keyboardShouldPersistTaps='handled'
            keyboardDismissMode='on-drag'
            onScrollBeginDrag={() => {
              paginationEnabledRef.current = true;
            }}
            onScroll={onMessagesScroll}
            scrollEventThrottle={64}
            ListFooterComponent={
              loadingMoreMsgs ? (
                <View style={{ alignItems: 'center', paddingVertical: 12 }}>
                  <ActivityIndicator size='small' color={T.brand} />
                </View>
              ) : null
            }
            renderItem={({ item }) => {
              if (item.type === 'sep') return <DateSeparator label={item.label} fontFamily={fontMedium} />;
              if (item.type === 'typing') return <TypingIndicator fontFamily={fontMedium} isRTL={isRTL} />;
              return (
                <TouchableOpacity activeOpacity={item.data?.failed ? 0.8 : 1} disabled={!item.data?.failed} onPress={() => retryFailedMessage(item.data)}>
                  <MessageBubble
                    msg={item.data}
                    me={me}
                    fontFamily={fontMedium}
                    fontBold={fontBold}
                    isRTL={isRTL}
                    t={t}
                    onLongPress={m => {
                      const mid = m?.sender?.id || m?.senderId;
                      if (mid && mid !== me?.id) openReportSheet(m);
                      else openModerationMenu();
                    }}
                  />
                </TouchableOpacity>
              );
            }}
          />
        )}
        <Composer onSend={handleSend} onVoiceSend={handleVoiceSend} sending={sending} disabled={!activeId} offline={!socketConnected} onTyping={handleTyping} fontFamily={fontMedium} fontBold={fontBold} isRTL={isRTL} t={t} bottomInset={insets.bottom} keyboardVisible={keyboardVisible} />
      </KeyboardAvoidingView>
    </View>
  );

  // ── Conversation List Panel ────────────────────────────────────────────────
  const ListPanel = (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <ConvoListHeader totalUnread={totalUnread} onOpenSettings={() => (onOpenSettings ? onOpenSettings() : null)} filterTab={filterTab} onFilterChange={setFilterTab} t={t} fontBold={fontBold} fontFamily={fontMedium} isRTL={isRTL} />

      {/* Search results (user search) */}
      {searchResults.length > 0 && (
        <View style={{ borderBottomWidth: 1, borderBottomColor: T.border }}>
          <Text
            style={{
              fontSize: 11,
              fontFamily: fontBold,
              color: T.brand,
              letterSpacing: 1.1,
              textTransform: 'uppercase',
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: 6,
              textAlign: isRTL ? 'right' : 'left',
            }}>
            {t('chat.search.results')}
          </Text>
          {searchResults.map(u => (
            <TouchableOpacity
              key={u.id}
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'center',
                paddingHorizontal: 16,
                paddingVertical: 12,
                gap: 12,
                borderBottomWidth: 1,
                borderBottomColor: T.borderLight,
              }}
              onPress={() => openDirect(u.id)}>
              <Avatar user={u} size={44} raised />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontFamily: fontBold, color: T.textPrimary, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                  {u.name || u.email}
                </Text>
                <Text style={{ fontSize: 12, fontFamily: fontMedium, color: T.textMuted, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
                  {u.email}
                </Text>
              </View>
              {isRTL ? <ChevronLeft size={16} color={T.textMuted} strokeWidth={2} /> : <ChevronRight size={16} color={T.textMuted} strokeWidth={2} />}
            </TouchableOpacity>
          ))}
        </View>
      )}

      {filteredConvos.length === 0 ? (
        <Reanimated.View
          entering={FadeIn.duration(350)}
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 40,
          }}>
          <View
            style={{
              width: 72,
              height: 72,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
              ...neuRaisedStyle(NEU_BG, 0.9, 36),
            }}>
            <MessageCircle size={30} color={T.brand} strokeWidth={1.5} />
          </View>
          <Text style={{ fontSize: 16, fontFamily: fontBold, color: T.textSecondary, textAlign: 'center' }}>{t('chat.list.empty')}</Text>
        </Reanimated.View>
      ) : (
        <FlatList
          data={filteredConvos}
          keyExtractor={c => c.id}
          showsVerticalScrollIndicator={false}
          decelerationRate='normal'
          contentContainerStyle={{ paddingTop: 4, paddingBottom: SPACING[4] }}
          renderItem={({ item: c, index }) => (
            <Reanimated.View entering={FadeInDown.delay(Math.min(index * 20, 160)).duration(200)}>
              <ConversationRow convo={c} me={me} isActive={activeId === c.id} onPress={() => selectConvo(c.id)} fontFamily={fontMedium} fontBold={fontBold} isRTL={isRTL} t={t} />
            </Reanimated.View>
          )}
        />
      )}
    </View>
  );

  // Top inset is applied once by AppNavigator — do not pad again here.
  // ── Loading skeleton — same early-return pattern as MyWorkoutsScreen ───────
  if (loadingConvos && convos.length === 0 && mobileView === 'list') {
    return (
      <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
        <FullScreenLoading isRTL={isRTL} />
      </View>
    );
  }

  // ── Wide layout (tablet / side-by-side) ───────────────────────────────────
  if (isWide) {
    return (
      <View style={{ flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row', backgroundColor: NEU_PAGE }}>
        <View style={{ width: 340, backgroundColor: NEU_PAGE, ...(isRTL ? { borderLeftWidth: 1, borderLeftColor: T.border } : { borderRightWidth: 1, borderRightColor: T.border }) }}>{ListPanel}</View>
        <View style={{ flex: 1 }}>{MessagesPanel}</View>
      </View>
    );
  }

  // ── Mobile layout ─────────────────────────────────────────────────────────
  // Render ONE surface at a time — stacking list under an absolute messages
  // overlay caused the list FlatList to steal composer touches.
  if (mobileView === 'messages') {
    return (
      <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
        <Reanimated.View
          entering={(isRTL ? SlideInLeft : SlideInRight).duration(280).springify()}
          style={{ flex: 1, backgroundColor: NEU_PAGE }}>
          {MessagesPanel}
        </Reanimated.View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      {ListPanel}
    </View>
  );
}
