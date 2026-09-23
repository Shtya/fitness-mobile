import React, { useCallback, useEffect, useMemo, useRef, useState, memo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator, Image, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withSpring, withSequence, FadeInDown, SlideInUp, Easing } from 'react-native-reanimated';
import { Audio } from 'expo-av';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { X, Radio, Volume2, VolumeX, Play, Pause, RefreshCw, Headphones, Mic2, Minimize2, Maximize2, Wifi } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import YoutubePlayer from 'react-native-youtube-iframe';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider';
import { neuInsetStyle, neuRaisedStyle, NEU_BG, NEU_DARK, NEU_PAGE } from '../../helpers/NeuRaised';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

const LS_TAB = 'audio.tab';
const LS_STATION = 'audio.station';
const LS_MUTED = 'audio.muted';

function stationsCountLabel(n, isRTL) {
  if (!isRTL) return n + ' ' + (n === 1 ? 'station' : 'stations');
  if (n === 0) return 'لا محطات';
  if (n === 1) return 'محطة';
  if (n === 2) return 'محطتان';
  return n + ' محطات';
}

function NeuIconBtn({ onPress, children, style, size = 46 }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          direction: 'ltr',
          ...neuRaisedStyle('#fff', 0.85, size / 2),
        },
        style,
      ]}>
      <View style={{ ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', direction: 'ltr' }} pointerEvents='none'>
        {children}
      </View>
    </TouchableOpacity>
  );
}

// ── 5 Quran stations ─────────────────────────────────────────────────────────
const STATIONS = [
  {
    name: 'المعيقلي',
    nameEn: 'Al-Muaiqly',
    url: 'https://qurango.net/radio/maher_almuaiqly',
    color: [COLORS.primary[600], COLORS.secondary[500]],
  },
  {
    name: 'الأحمدي',
    nameEn: 'Al-Ajmy',
    url: 'https://qurango.net/radio/ahmad_alajmy',
    color: [COLORS.primary[700], COLORS.primary[500]],
  },
  {
    name: 'السديس',
    nameEn: 'Sudais',
    url: 'https://qurango.net/radio/abdulrahman_alsudaes',
    color: [COLORS.secondary[600], COLORS.primary[500]],
  },
  {
    name: 'ياسر الدوسري',
    nameEn: 'Yasser Al-Dosari',
    url: 'https://qurango.net/radio/yasser_aldosari',
    color: [COLORS.primary[800], COLORS.secondary[500]],
  },
  // ── 5th station ──
  {
    name: 'ماهر المعيقلي',
    nameEn: 'Maher - Full Recitation',
    url: 'https://qurango.net/radio/murattal',
    color: [COLORS.primary[600], COLORS.primary[800]],
  },
];

const PODCAST_SEED = [
  { id: 'kEEpRIMK6Y0', title: 'بودكاست 1' },
  { id: '_v05Yc7AdOQ', title: 'بودكاست 2' },
  { id: '-W6ijtUgXiU', title: 'بودكاست 3' },
  { id: 'agFMbV32JIc', title: 'بودكاست 4' },
  { id: '_85D3CqkoxA', title: 'بودكاست 5' },
  { id: 'DdxrQV_bkkY', title: 'بودكاست 6' },
  { id: 'f8croUJLd3Y', title: 'بودكاست 7' },
  { id: 'c6cJ9bbEQa0', title: 'بودكاست 8' },
  { id: '2faCQ0oQCG4', title: 'بودكاست 9' },
  { id: '63_AOCldyXo', title: 'بودكاست 10' },
  { id: 'nkil1U1GxdA', title: 'بودكاست 11' },
  { id: 'zaA_bsanOWw', title: 'بودكاست 12' },
].map(p => ({
  ...p,
  url: `https://www.youtube.com/watch?v=${p.id}`,
  thumb: `https://img.youtube.com/vi/${p.id}/hqdefault.jpg`,
}));

// ── AsyncStorage helper ───────────────────────────────────────────────────────
function useLS(key, defaultVal) {
  const [val, setVal] = useState(defaultVal);
  useEffect(() => {
    AsyncStorage.getItem(key)
      .then(raw => {
        if (raw !== null) {
          try {
            setVal(JSON.parse(raw));
          } catch {}
        }
      })
      .catch(() => {});
  }, [key]);
  const set = useCallback(
    v => {
      const next = typeof v === 'function' ? v(val) : v;
      setVal(next);
      AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
    },
    [key, val],
  );
  return [val, set];
}

// ── Animated waveform ─────────────────────────────────────────────────────────
function Waveform({ active, bars = 16, color, small }) {
  const heights = useMemo(() => Array.from({ length: bars }, (_, i) => 3 + ((i * 17 + 7) % 14)), [bars]);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setFrame(f => f + 1), 110);
    return () => clearInterval(id);
  }, [active]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: small ? 1 : 2, height: small ? 14 : 22 }}>
      {heights.map((h, i) => {
        const animH = active ? 2 + ((h + frame * 3 + i * 4) % (small ? 10 : 18)) : small ? 3 : h * 0.28 + 2;
        return (
          <View
            key={i}
            style={{
              flex: 1,
              height: Math.max(2, animH),
              borderRadius: 2,
              backgroundColor: color || (active ? COLORS.primary[400] : COLORS.primary[200]),
              minHeight: 2,
            }}
          />
        );
      })}
    </View>
  );
}

// ── Play/Pause button ─────────────────────────────────────────────────────────
function PlayBtn({ playing, loading, onPress, size = 'md' }) {
  const scale = useSharedValue(1);
  const scaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handlePress = () => {
    scale.value = withSequence(withSpring(0.85, { damping: 8, stiffness: 400 }), withSpring(1, { damping: 14, stiffness: 300 }));
    onPress();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const sizes = { sm: 36, md: 50, lg: 58 };
  const iconSizes = { sm: 13, md: 19, lg: 22 };
  const s = sizes[size],
    ic = iconSizes[size];

  return (
    <Animated.View style={scaleStyle}>
      <TouchableOpacity
        onPress={handlePress}
        disabled={loading}
        activeOpacity={0.9}
        style={{
          width: s,
          height: s,
          borderRadius: s / 2,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          direction: 'ltr',
          backgroundColor: playing ? NEU_BG : COLORS.primary[600],
          shadowColor: playing ? NEU_DARK : COLORS.primary[900],
          shadowOpacity: playing ? 0.35 : 0.45,
          shadowRadius: playing ? 8 : 10,
          shadowOffset: { width: 3, height: 4 },
          elevation: playing ? 6 : 8,
          borderWidth: 1.3,
          borderTopColor: playing ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.42)',
          borderStartColor: playing ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.32)',
          borderBottomColor: playing ? 'rgba(100,116,139,0.22)' : 'rgba(15,48,120,0.4)',
          borderEndColor: playing ? 'rgba(100,116,139,0.16)' : 'rgba(15,48,120,0.28)',
        }}>
        <View style={{ ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', direction: 'ltr' }} pointerEvents='none'>
          {loading ? <ActivityIndicator size='small' color={playing ? COLORS.primary[600] : '#fff'} /> : playing ? <Pause size={ic} color={COLORS.primary[600]} fill={COLORS.primary[600]} /> : <Play size={ic} color='#fff' fill='#fff' />}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ── Minimized floating bar ────────────────────────────────────────────────────
function MinimizedBar({ station, playing, loading, onToggle, onExpand, onClose, isRTL, bottomInset }) {
  return (
    <View
      entering={SlideInUp.duration(220)}
      style={{
        position: 'absolute',
        bottom: 0,
        start: 0,
        end: 0,
        zIndex: 9999,
        flexDirection: isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: NEU_PAGE,
        borderTopWidth: 0,
        paddingHorizontal: SPACING[3],
        paddingTop: 12,
        paddingBottom: 12,
        shadowColor: NEU_DARK,
        shadowOpacity: 0.35,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: -4 },
        elevation: 14,
      }}>
      {/* Progress strip at very top */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          start: 0,
          end: 0,
          height: 2,
          backgroundColor: COLORS.primary[100],
          overflow: 'hidden',
        }}>
        {playing && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              start: 0,
              width: '60%',
              backgroundColor: COLORS.primary[500],
              borderRadius: 1,
            }}
          />
        )}
      </View>

      {/* Avatar icon — smaller, pill-shaped */}
      <TouchableOpacity onPress={onExpand} activeOpacity={0.85}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            overflow: 'hidden',
            direction: 'ltr',
            backgroundColor: COLORS.primary[500],
            shadowColor: COLORS.primary[900],
            shadowOpacity: 0.4,
            shadowRadius: 6,
            shadowOffset: { width: 2, height: 3 },
            elevation: 6,
            borderWidth: 1.2,
            borderTopColor: 'rgba(255,255,255,0.4)',
            borderBottomColor: 'rgba(15,48,120,0.35)',
          }}>
          <Headphones size={15} color='#fff' strokeWidth={2.2} />
        </View>
      </TouchableOpacity>

      {/* Name + status — tappable to expand */}
      <TouchableOpacity onPress={onExpand} activeOpacity={0.8} style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 12, fontFamily: getFont('semiBold', isRTL), color: '#1e293b', lineHeight: 16, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
          {station?.name || (isRTL ? 'لا يوجد محطة' : 'No station')}
        </Text>
        {playing ? <Waveform active bars={10} color={COLORS.primary[400]} small /> : <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: '#94a3b8', lineHeight: 14, textAlign: isRTL ? 'right' : 'left' }}>{isRTL ? 'متوقف' : 'Paused'}</Text>}
      </TouchableOpacity>

      {/* Play / pause */}
      <PlayBtn playing={playing} loading={loading} onPress={onToggle} size='sm' />

      {/* Close — compact icon only */}
      <NeuIconBtn onPress={onClose} size={28}>
        <X size={13} color='#94a3b8' strokeWidth={2.5} />
      </NeuIconBtn>
    </View>
  );
}

// ── Station card ──────────────────────────────────────────────────────────────
function StationCard({ station, isActive, isPlaying, onSelect, isRTL }) {
  const scale = useSharedValue(1);
  const scaleStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const rowDir = isRTL ? 'row-reverse' : 'row';

  const handlePress = () => {
    scale.value = withSequence(withSpring(0.97, { damping: 8, stiffness: 400 }), withSpring(1, { damping: 14, stiffness: 300 }));
    Haptics.selectionAsync();
    onSelect(station);
  };

  return (
    <Animated.View style={scaleStyle}>
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={1}
        style={{
          borderRadius: RADIUS.lg,
          padding: SPACING[3],
          ...(isActive
            ? {
                backgroundColor: COLORS.primary[50],
                shadowColor: COLORS.primary[800],
                shadowOpacity: 0.35,
                shadowRadius: 10,
                shadowOffset: { width: 3, height: 4 },
                elevation: 7,
                borderWidth: 1.3,
                borderTopColor: 'rgba(255,255,255,0.95)',
                borderStartColor: 'rgba(255,255,255,0.85)',
                borderBottomColor: 'rgba(15,48,120,0.22)',
                borderEndColor: 'rgba(15,48,120,0.16)',
              }
            : neuRaisedStyle(NEU_BG, 0.85, RADIUS.lg)),
        }}>
        <View style={{ flexDirection: rowDir, alignItems: 'center', gap: SPACING[3] }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: RADIUS.md,
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              overflow: 'hidden',
              direction: 'ltr',
              backgroundColor: isActive ? COLORS.primary[500] : NEU_BG,
              shadowColor: isActive ? COLORS.primary[900] : NEU_DARK,
              shadowOpacity: 0.4,
              shadowRadius: 7,
              shadowOffset: { width: 3, height: 3 },
              elevation: 6,
              borderWidth: 1.2,
              borderTopColor: isActive ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.95)',
              borderStartColor: isActive ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.85)',
              borderBottomColor: isActive ? 'rgba(15,48,120,0.35)' : 'rgba(100,116,139,0.2)',
              borderEndColor: isActive ? 'rgba(15,48,120,0.25)' : 'rgba(100,116,139,0.15)',
            }}>
            <Radio size={17} color={isActive ? '#fff' : COLORS.primary[500]} />
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 14, fontFamily: getFont('semiBold', isRTL), color: isActive ? COLORS.primary[800] : '#1e293b', textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
              {station.name}
            </Text>
            <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8', marginTop: 1, textAlign: isRTL ? 'right' : 'left' }}>{station.nameEn}</Text>
          </View>

          {isActive && (
            <View style={{ flexShrink: 0 }}>
              {isPlaying ? (
                <Waveform active bars={8} color={COLORS.primary[500]} />
              ) : (
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: RADIUS.full,
                    backgroundColor: COLORS.primary[100],
                    shadowColor: COLORS.primary[700],
                    shadowOpacity: 0.25,
                    shadowRadius: 4,
                    shadowOffset: { width: 2, height: 2 },
                    elevation: 3,
                    borderWidth: 1,
                    borderTopColor: 'rgba(255,255,255,0.9)',
                    borderBottomColor: 'rgba(15,48,120,0.15)',
                  }}>
                  <Text style={{ fontSize: 10, fontFamily: getFont('semiBold', isRTL), color: COLORS.primary[600] }}>جاهز</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ── Now Playing panel ─────────────────────────────────────────────────────────
function NowPlayingPanel({ station, playing, loading, muted, onToggle, onMute, onRetry, isRTL }) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  return (
    <View
      style={{
        borderRadius: RADIUS.xl,
        overflow: 'hidden',
        ...neuRaisedStyle(NEU_BG, 1.15, RADIUS.xl),
      }}>
      <LinearGradient colors={station?.color || [COLORS.primary[600], COLORS.secondary[500]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 4 }} />

      <View style={{ alignItems: 'center', paddingTop: SPACING[5], paddingBottom: SPACING[4], paddingHorizontal: SPACING[4] }}>
        <View
          style={{
            width: 68,
            height: 68,
            borderRadius: RADIUS.xl,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: SPACING[3],
            overflow: 'hidden',
            direction: 'ltr',
            backgroundColor: COLORS.primary[500],
            shadowColor: COLORS.primary[900],
            shadowOpacity: 0.45,
            shadowRadius: 12,
            shadowOffset: { width: 4, height: 5 },
            elevation: 9,
            borderWidth: 1.4,
            borderTopColor: 'rgba(255,255,255,0.42)',
            borderStartColor: 'rgba(255,255,255,0.32)',
            borderBottomColor: 'rgba(15,48,120,0.4)',
            borderEndColor: 'rgba(15,48,120,0.28)',
          }}>
          <Headphones size={30} color='#fff' />
        </View>

        <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 6, marginBottom: 5 }}>
          {playing && <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#10b981' }} />}
          <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: playing ? '#10b981' : COLORS.primary[400], textTransform: 'uppercase', letterSpacing: 1.5 }}>{playing ? '● مباشر' : 'الآن يعزف'}</Text>
        </View>

        <Text style={{ fontSize: 18, fontFamily: getFont('black', isRTL), color: '#0f172a', textAlign: 'center' }} numberOfLines={1}>
          {station?.name || 'اختر محطة'}
        </Text>
        <Text style={{ fontSize: 12, fontFamily: getFont('medium', isRTL), color: '#94a3b8', marginTop: 3, textAlign: 'center' }}>{station?.nameEn || 'Quran Radio'}</Text>
      </View>

      <View style={{ paddingHorizontal: SPACING[5], paddingBottom: SPACING[4] }}>
        <View style={{ borderRadius: RADIUS.full, paddingVertical: 8, paddingHorizontal: 10, ...neuInsetStyle(NEU_BG, RADIUS.full) }}>
          <Waveform active={playing && !loading} bars={32} />
        </View>
      </View>

      <View style={{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'center', gap: SPACING[4], paddingBottom: SPACING[4] }}>
        <NeuIconBtn
          onPress={onMute}
          size={46}
          style={
            muted
              ? {
                  backgroundColor: '#fff1f2',
                  shadowColor: '#be123c',
                  borderTopColor: 'rgba(255,255,255,0.9)',
                  borderBottomColor: 'rgba(190,18,60,0.25)',
                }
              : undefined
          }>
          {muted ? <VolumeX size={18} color='#f43f5e' /> : <Volume2 size={18} color={COLORS.primary[600]} />}
        </NeuIconBtn>

        <PlayBtn playing={playing} loading={loading} onPress={onToggle} size='lg' />

        <NeuIconBtn onPress={onRetry} size={46}>
          <RefreshCw size={16} color={COLORS.primary[500]} />
        </NeuIconBtn>
      </View>
    </View>
  );
}

function YouTubeWebPlayer({ videoId, autoplay = false }) {
  const [playing, setPlaying] = useState(autoplay);
  const [playerReady, setPlayerReady] = useState(false);

  useEffect(() => {
    setPlaying(autoplay);
  }, [videoId, autoplay]);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <YoutubePlayer
        height={SCREEN_W * 0.52}
        width={'100%'}
        play={playing}
        videoId={videoId}
        webViewStyle={{ opacity: playerReady ? 1 : 0.99 }}
        initialPlayerParams={{
          controls: true,
          modestbranding: true,
          rel: false,
          iv_load_policy: 3,
          playsinline: true,
        }}
        onReady={() => {
          setPlayerReady(true);
          console.log('YouTube player ready:', videoId);
        }}
        onChangeState={state => {
          console.log('YouTube state:', state);

          if (state === 'ended') {
            setPlaying(false);
          }
        }}
        onError={e => {
          console.log('YouTube Player Error:', e);
        }}
      />
    </View>
  );
}

function PodcastsTab({ isRTL }) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showPlayer, setShowPlayer] = useState(false);
  const current = PODCAST_SEED[currentIdx];

  // Reset player when switching videos
  const handleSelect = idx => {
    if (idx !== currentIdx) {
      setShowPlayer(false);
      setCurrentIdx(idx);
      setTimeout(() => setShowPlayer(true), 80);
    }
  };

  const handlePlay = () => {
    setShowPlayer(false);
    setTimeout(() => setShowPlayer(true), 80);
  };

  return (
    <View style={{ gap: SPACING[4] }}>
      {/* Video area */}
      <View
        style={{
          aspectRatio: 16 / 9,
          borderRadius: RADIUS.xl,
          overflow: 'hidden',
          backgroundColor: '#000',
          shadowColor: '#000',
          shadowOpacity: 0.22,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}>
        {showPlayer ? (
          <YouTubeWebPlayer key={current.id} videoId={current.id} autoplay />
        ) : (
          <>
            {current?.thumb && <Image source={{ uri: current.thumb }} style={{ width: '100%', height: '100%', opacity: 0.75 }} resizeMode='cover' />}
            <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
              <TouchableOpacity
                onPress={handlePlay}
                activeOpacity={0.85}
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 32,
                  backgroundColor: 'rgba(255,255,255,0.92)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  shadowColor: '#000',
                  shadowOpacity: 0.3,
                  shadowRadius: 14,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 7,
                }}>
                <Play size={26} color={COLORS.primary[600]} fill={COLORS.primary[600]} style={{ marginStart: 3 }} />
              </TouchableOpacity>
              <View style={{ marginTop: 12, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.full, backgroundColor: 'rgba(0,0,0,0.65)' }}>
                <Text style={{ fontSize: 12, fontFamily: getFont('semiBold', isRTL), color: '#fff' }}>{current?.title}</Text>
              </View>
            </View>

            {/* YouTube badge */}
            <View
              style={{
                position: 'absolute',
                bottom: SPACING[2],
                end: SPACING[2],
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 5,
                borderRadius: RADIUS.md,
                backgroundColor: 'rgba(0,0,0,0.72)',
              }}>
              <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: '#ff0000', alignItems: 'center', justifyContent: 'center' }}>
                <Play size={6} color='#fff' fill='#fff' />
              </View>
              <Text style={{ fontSize: 10, fontFamily: getFont('medium', isRTL), color: '#fff' }}>YouTube</Text>
            </View>
          </>
        )}
      </View>

      {/* Thumbnail grid */}
      <View>
        <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: '#64748b', textTransform: 'uppercase', letterSpacing: 1, marginBottom: SPACING[2], textAlign: isRTL ? 'right' : 'left' }}>قائمة التشغيل</Text>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 8,
            justifyContent: 'flex-start',
          }}>
          {PODCAST_SEED.map((p, i) => (
            <TouchableOpacity
              key={p.id}
              onPress={() => handleSelect(i)}
              activeOpacity={0.8}
              style={{
                flexBasis: 100,
                flexGrow: 1,
                maxWidth: 120, // اختياري عشان الصندوق مايكبرش زيادة
                aspectRatio: 16 / 9,
                borderRadius: RADIUS.md,
                overflow: 'hidden',
                borderWidth: 2.5,
                borderColor: i === currentIdx ? COLORS.primary[500] : 'transparent',
              }}>
              <Image source={{ uri: p.thumb }} style={{ width: '100%', height: '100%' }} resizeMode='cover' />

              {i === currentIdx && (
                <View
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundColor: `${COLORS.primary[600]}55`,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Play size={14} color='#fff' fill='#fff' />
                </View>
              )}

              <View
                style={{
                  position: 'absolute',
                  bottom: 0,
                  start: 0,
                  end: 0,
                  paddingHorizontal: 4,
                  paddingVertical: 3,
                  backgroundColor: 'rgba(0,0,0,0.65)',
                }}>
                <Text
                  style={{
                    fontSize: 8,
                    fontFamily: getFont('medium', isRTL),
                    color: '#fff',
                  }}
                  numberOfLines={1}>
                  {p.title}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//   MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
export const AudioHubSheet = memo(function AudioHubSheet({ visible, onClose, isRTL, onMinimizedChange }) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useLS(LS_TAB, 'stations');
  const [currentStationUrl, setCurrentStationUrl] = useLS(LS_STATION, STATIONS[0]?.url || '');
  const [muted, setMuted] = useLS(LS_MUTED, false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [minimized, setMinimized] = useState(false);
  useHideFloatingBar(visible && !minimized);

  useEffect(() => {
    onMinimizedChange?.(minimized && visible);
  }, [minimized, visible, onMinimizedChange]);

  // expo-av sound object ref
  const soundRef = useRef(null);

  const activeStation = STATIONS.find(s => s.url === currentStationUrl) || STATIONS[0];

  // ── Audio setup: configure mode for silent-switch bypass on iOS ──────────
  useEffect(() => {
    (async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          staysActiveInBackground: true,
          interruptionModeIOS: 1, // DoNotMix
          playsInSilentModeIOS: true, // ← KEY: bypass silent/mute switch
          shouldDuckAndroid: true,
          interruptionModeAndroid: 1,
          playThroughEarpieceAndroid: false,
        });
      } catch (e) {
        console.warn('Audio.setAudioModeAsync error:', e);
      }
    })();
    return () => {
      // Cleanup sound on unmount
      soundRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  // ── Mute toggle: actually sets volume on active sound ────────────────────
  const handleMute = useCallback(async () => {
    const next = !muted;
    setMuted(next);
    try {
      if (soundRef.current) {
        await soundRef.current.setVolumeAsync(next ? 0 : 1);
      }
    } catch (e) {
      console.warn('setVolume error:', e);
    }
  }, [muted, setMuted]);

  // ── Load and play the stream URL via expo-av ─────────────────────────────
  const loadAndPlay = useCallback(
    async url => {
      try {
        // Unload previous
        if (soundRef.current) {
          await soundRef.current.stopAsync().catch(() => {});
          await soundRef.current.unloadAsync().catch(() => {});
          soundRef.current = null;
        }

        const { sound } = await Audio.Sound.createAsync(
          { uri: url },
          {
            shouldPlay: true,
            volume: muted ? 0 : 1,
            isLooping: false,
            // Important for streaming audio:
            progressUpdateIntervalMillis: 1000,
          },
          status => {
            if (status.isLoaded) {
              if (status.didJustFinish) {
                setPlaying(false);
              }
            } else if (status.error) {
              console.warn('Audio error:', status.error);
              setPlaying(false);
              setLoading(false);
            }
          },
        );
        soundRef.current = sound;
        setLoading(false);
        setPlaying(true);
      } catch (e) {
        console.warn('loadAndPlay error:', e);
        setLoading(false);
        setPlaying(false);
      }
    },
    [muted],
  );

  // ── Select station ────────────────────────────────────────────────────────
  const handleSelectStation = useCallback(
    async station => {
      setCurrentStationUrl(station.url);
      setPlaying(false);
      setLoading(true);

      // Small delay for UX feedback, then load
      setTimeout(() => {
        loadAndPlay(station.url);
      }, 300);
    },
    [setCurrentStationUrl, loadAndPlay],
  );

  // ── Toggle play/pause ─────────────────────────────────────────────────────
  const handleToggle = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (playing) {
      // Pause
      try {
        await soundRef.current?.pauseAsync();
      } catch {}
      setPlaying(false);
    } else {
      // Resume or start fresh
      if (soundRef.current) {
        try {
          const status = await soundRef.current.getStatusAsync();
          if (status.isLoaded) {
            await soundRef.current.playAsync();
            setPlaying(true);
            return;
          }
        } catch {}
      }
      // Start fresh
      setLoading(true);
      loadAndPlay(currentStationUrl);
    }
  }, [playing, currentStationUrl, loadAndPlay]);

  // ── Retry ─────────────────────────────────────────────────────────────────
  const handleRetry = useCallback(() => {
    setPlaying(false);
    setLoading(true);
    Haptics.selectionAsync();
    setTimeout(() => {
      loadAndPlay(currentStationUrl);
    }, 400);
  }, [currentStationUrl, loadAndPlay]);

  const handleMinimize = useCallback(() => {
    setMinimized(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handleExpand = useCallback(() => {
    setMinimized(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handleClose = useCallback(async () => {
    // Stop and unload audio
    try {
      await soundRef.current?.stopAsync();
      await soundRef.current?.unloadAsync();
      soundRef.current = null;
    } catch {}
    setPlaying(false);
    setLoading(false);
    setMinimized(false);
    onMinimizedChange?.(false);
    onClose?.();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [onClose]);

  // ── Bottom sheet animation ────────────────────────────────────────────────
  const ty = useSharedValue(SCREEN_H);
  const ov = useSharedValue(0);

  useEffect(() => {
    if (visible && !minimized) {
      ov.value = withTiming(1, { duration: 240 });
      ty.value = withSpring(0, { damping: 28, stiffness: 280, mass: 0.9 });
    } else {
      ov.value = withTiming(0, { duration: 200 });
      ty.value = withTiming(SCREEN_H, { duration: 260, easing: Easing.in(Easing.cubic) });
    }
  }, [visible, minimized]);

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const overlayStyle = useAnimatedStyle(() => ({ opacity: ov.value }));

  const tabOptions = [
    { key: 'stations', label: 'المحطات', Icon: Radio },
    { key: 'podcasts', label: 'البودكاست', Icon: Mic2 },
  ];

  if (!visible) return null;

  // ── Minimized bar ─────────────────────────────────────────────────────────
  if (minimized) {
    return <MinimizedBar station={activeStation} playing={playing} loading={loading} onToggle={handleToggle} onExpand={handleExpand} onClose={handleClose} isRTL={isRTL} bottomInset={insets.bottom} />;
  }

  // ── Full sheet ────────────────────────────────────────────────────────────
  return (
    <View style={[{ zIndex: 10000000000 }, StyleSheet.absoluteFill]} pointerEvents='box-none'>
      {/* Backdrop */}
      <Animated.View style={[StyleSheet.absoluteFill, overlayStyle, { backgroundColor: 'rgba(0,0,0,0.52)' }]} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View onPress={handleClose} style={{ flex: 1 }} />
      </Animated.View>

      <Animated.View style={[S.sheet, sheetStyle]}>
        {/* Drag handle */}
        <View style={S.handle} />

        {/* Header */}
        <View style={[S.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3], flex: 1 }}>
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: RADIUS.lg,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                direction: 'ltr',
                backgroundColor: COLORS.primary[500],
                shadowColor: COLORS.primary[900],
                shadowOpacity: 0.4,
                shadowRadius: 8,
                shadowOffset: { width: 3, height: 4 },
                elevation: 7,
                borderWidth: 1.3,
                borderTopColor: 'rgba(255,255,255,0.42)',
                borderStartColor: 'rgba(255,255,255,0.32)',
                borderBottomColor: 'rgba(15,48,120,0.4)',
                borderEndColor: 'rgba(15,48,120,0.28)',
              }}>
              <Headphones size={17} color='#fff' />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontFamily: getFont('bold', isRTL), color: '#1e293b', textAlign: isRTL ? 'right' : 'left' }}>الصوتيات</Text>
              {playing && (
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5, marginTop: 1 }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#10b981' }} />
                  <Text style={{ fontSize: 10, fontFamily: getFont('semiBold', isRTL), color: '#10b981' }}>مباشر</Text>
                </View>
              )}
            </View>
          </View>

          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, flexShrink: 0 }}>
            <NeuIconBtn onPress={handleMinimize} size={36}>
              <Minimize2 size={15} color={COLORS.primary[600]} />
            </NeuIconBtn>
            <NeuIconBtn onPress={handleClose} size={36}>
              <X size={17} color='#64748b' />
            </NeuIconBtn>
          </View>
        </View>

        {/* Tab switcher */}
        <View style={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[3] }}>
          <View
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              gap: 6,
              padding: 5,
              borderRadius: RADIUS.lg,
              ...neuInsetStyle(NEU_BG, RADIUS.lg),
            }}>
            {tabOptions.map(({ key, label, Icon }) => {
              const isActive = tab === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => {
                    setTab(key);
                    Haptics.selectionAsync();
                  }}
                  style={{
                    flex: 1,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 10,
                    borderRadius: RADIUS.md,
                    ...(isActive
                      ? {
                          backgroundColor: COLORS.primary[600],
                          shadowColor: COLORS.primary[900],
                          shadowOpacity: 0.4,
                          shadowRadius: 8,
                          shadowOffset: { width: 3, height: 4 },
                          elevation: 6,
                          borderWidth: 1.2,
                          borderTopColor: 'rgba(255,255,255,0.4)',
                          borderStartColor: 'rgba(255,255,255,0.3)',
                          borderBottomColor: 'rgba(15,48,120,0.35)',
                          borderEndColor: 'rgba(15,48,120,0.25)',
                        }
                      : {}),
                  }}>
                  <View style={{ direction: 'ltr' }}>
                    <Icon size={13} color={isActive ? '#fff' : '#64748b'} />
                  </View>
                  <Text style={{ fontSize: 12, fontFamily: getFont(isActive ? 'bold' : 'semiBold', isRTL), color: isActive ? '#fff' : '#64748b' }}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Scrollable content */}
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: SPACING[4], gap: SPACING[4] }} keyboardShouldPersistTaps='handled' nestedScrollEnabled>
          {tab === 'stations' ? (
            <>
              <NowPlayingPanel station={activeStation} playing={playing} loading={loading} muted={muted} onToggle={handleToggle} onMute={handleMute} onRetry={handleRetry} isRTL={isRTL} />

              <View>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING[3] }}>
                  <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: '#475569', textTransform: 'uppercase', letterSpacing: 1, textAlign: isRTL ? 'right' : 'left' }}>محطات القرآن الكريم</Text>
                  <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: '#94a3b8' }}>{stationsCountLabel(STATIONS.length, isRTL)}</Text>
                </View>
                <View style={{ gap: SPACING[2] }}>
                  {STATIONS.map(s => (
                    <StationCard key={s.url} station={s} isActive={currentStationUrl === s.url} isPlaying={currentStationUrl === s.url && playing} onSelect={handleSelectStation} isRTL={isRTL} />
                  ))}
                </View>
              </View>
            </>
          ) : (
            <PodcastsTab isRTL={isRTL} />
          )}

          <View style={{ height: SPACING[2] }} />
        </ScrollView>
      </Animated.View>
    </View>
  );
});

export default AudioHubSheet;

const S = StyleSheet.create({
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: NEU_PAGE,
    borderTopLeftRadius: RADIUS['2xl'],
    borderTopRightRadius: RADIUS['2xl'],
    maxHeight: SCREEN_H * 0.91,
    height: SCREEN_H * 0.91,
    shadowColor: NEU_DARK,
    shadowOpacity: 0.35,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: -8 },
    elevation: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderStartColor: 'rgba(255,255,255,0.88)',
    borderBottomColor: 'rgba(100,116,139,0.22)',
    borderEndColor: 'rgba(100,116,139,0.18)',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#c5d0e0',
    alignSelf: 'center',
    marginTop: SPACING[3],
    marginBottom: SPACING[3],
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING[5],
    paddingBottom: SPACING[3],
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(100,116,139,0.12)',
  },
});
