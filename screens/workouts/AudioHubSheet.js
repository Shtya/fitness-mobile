import React, { useCallback, useEffect, useMemo, useRef, useState, memo } from 'react';
import { View, Text, ScrollView, ActivityIndicator, Image, Pressable, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import UserStorage from '../../helpers/userStorage';
import { X, Radio, Volume2, VolumeX, Play, Pause, RefreshCw, Headphones, Mic2, Minimize2 } from 'lucide-react-native';
import { RADIUS, SPACING, getFont, UI, withAlpha } from '../../helpers/theme';
import YoutubePlayer from 'react-native-youtube-iframe';
import SoftSheet, { SheetAction } from '../../components/atoms/SoftSheet';
import { Soft, SoftButton, WellShade, softStyle } from '../../helpers/NeuRaised';
import { useBarSpace } from '../../helpers/barSpace';
import { spoken, useTranslation } from '../../helpers/i18n';
import Logger from '../../helpers/logger';

/** Height of the small player that stays over the tab bar. */
export const MINI_PLAYER_H = 64;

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

/** The station in the reader's language, and the other name under it. */
const stationNames = (station, isRTL) => (isRTL ? [station?.name, station?.nameEn] : [station?.nameEn, station?.name]);

// ── 5 Quran stations ─────────────────────────────────────────────────────────
const STATIONS = [
  {
    name: 'المعيقلي',
    nameEn: 'Al-Muaiqly',
    url: 'https://qurango.net/radio/maher_almuaiqly',
  },
  {
    name: 'أحمد العجمي',
    nameEn: 'Al-Ajmy',
    url: 'https://qurango.net/radio/ahmad_alajmy',
  },
  {
    name: 'السديس',
    nameEn: 'Sudais',
    url: 'https://qurango.net/radio/abdulrahman_alsudaes',
  },
  {
    name: 'ياسر الدوسري',
    nameEn: 'Yasser Al-Dosari',
    url: 'https://qurango.net/radio/yasser_aldosari',
  },
  // ── 5th station ──
  {
    name: 'ماهر المعيقلي',
    nameEn: 'Maher - Full Recitation',
    url: 'https://qurango.net/radio/murattal',
  },
];

const PODCAST_SEED = [
  { id: 'kEEpRIMK6Y0' },
  { id: '_v05Yc7AdOQ' },
  { id: '-W6ijtUgXiU' },
  { id: 'agFMbV32JIc' },
  { id: '_85D3CqkoxA' },
  { id: 'DdxrQV_bkkY' },
  { id: 'f8croUJLd3Y' },
  { id: 'c6cJ9bbEQa0' },
  { id: '2faCQ0oQCG4' },
  { id: '63_AOCldyXo' },
  { id: 'nkil1U1GxdA' },
  { id: 'zaA_bsanOWw' },
].map((p, i) => ({
  ...p,
  number: i + 1,
  url: `https://www.youtube.com/watch?v=${p.id}`,
  thumb: `https://img.youtube.com/vi/${p.id}/hqdefault.jpg`,
}));

// ── Saved per user ───────────────────────────────────────────────────────
function useLS(key, defaultVal) {
  const [val, setVal] = useState(defaultVal);
  useEffect(() => {
    UserStorage.getItem(key)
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
      UserStorage.setItem(key, JSON.stringify(next)).catch(() => {});
    },
    [key, val],
  );
  return [val, set];
}

// ── Animated waveform ─────────────────────────────────────────────────────────
function Waveform({ active, bars = 16, height = 22, width }) {
  const heights = useMemo(() => Array.from({ length: bars }, (_, i) => 3 + ((i * 17 + 7) % 14)), [bars]);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setFrame(f => f + 1), 110);
    return () => clearInterval(id);
  }, [active]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height, width }}>
      {heights.map((h, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: active ? 3 + ((h + frame * 3 + i * 4) % (height - 4)) : 3,
            borderRadius: RADIUS.full,
            backgroundColor: active ? UI.primaryFg : withAlpha(UI.textMuted, 0.45),
          }}
        />
      ))}
    </View>
  );
}

// ── Play/Pause button ─────────────────────────────────────────────────────────
function PlayBtn({ playing, loading, onPress, size = 84, glyph = 30 }) {
  const { t } = useTranslation();
  return (
    <SoftButton
      on='brand'
      size={size > 60 ? 'md' : 'sm'}
      radius={RADIUS.full}
      accessibilityLabel={t(playing ? 'audioHub.actions.pause' : 'audioHub.actions.play')}
      accessibilityState={{ busy: loading }}
      hitSlop={4}
      onPress={() => {
        if (loading) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        onPress();
      }}
      style={{ width: size, height: size }}>
      {loading ? <ActivityIndicator size='small' color={UI.onPrimary} /> : playing ? <Pause size={glyph} color={UI.onPrimary} fill={UI.onPrimary} /> : <Play size={glyph} color={UI.onPrimary} fill={UI.onPrimary} style={{ marginLeft: glyph * 0.12 }} />}
    </SoftButton>
  );
}

// ── Small player over the tab bar ─────────────────────────────────────────────
function MinimizedBar({ station, playing, loading, onToggle, onExpand, onClose, isRTL }) {
  const { t } = useTranslation();
  const bottom = useBarSpace(10);
  const row = isRTL ? 'row-reverse' : 'row';
  const align = isRTL ? 'right' : 'left';
  const [name] = stationNames(station, isRTL);
  return (
    <Animated.View entering={FadeInDown.duration(240)} exiting={FadeOutDown.duration(160)} style={{ position: 'absolute', bottom, left: SPACING[4], right: SPACING[4], zIndex: 20 }}>
      <Soft size='lg' radius={RADIUS.full} style={{ height: MINI_PLAYER_H, flexDirection: row, alignItems: 'center', gap: 12, paddingHorizontal: 10 }}>
        <PlayBtn playing={playing} loading={loading} onPress={onToggle} size={44} glyph={17} />
        <Pressable accessibilityRole='button' accessibilityLabel={`${spoken('openPlayer', isRTL)}, ${name || ''}`} onPress={onExpand} style={{ flex: 1, minWidth: 0, height: MINI_PLAYER_H, justifyContent: 'center' }}>
          <Text numberOfLines={1} style={{ fontSize: 13.5, lineHeight: 22, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>
            {name || t('audioHub.stationFallback')}
          </Text>
          {playing ? (
            <View style={{ flexDirection: row }}>
              <Waveform active bars={14} height={14} width={84} />
            </View>
          ) : (
            <Text style={{ fontSize: 11, lineHeight: 17, fontFamily: getFont('medium', isRTL), color: UI.textMuted, textAlign: align }}>{t('audioHub.minimizedBar.stopped')}</Text>
          )}
        </Pressable>
        <SheetAction icon={X} label={t('audioHub.actions.close')} onPress={onClose} />
      </Soft>
    </Animated.View>
  );
}

// ── Station row ───────────────────────────────────────────────────────────────
function StationCard({ station, isActive, isPlaying, onSelect, isRTL }) {
  const { t } = useTranslation();
  const align = isRTL ? 'right' : 'left';
  const [name, other] = stationNames(station, isRTL);
  return (
    <SoftButton
      selected={isActive}
      size='sm'
      radius={RADIUS.xl}
      accessibilityLabel={`${name}, ${other}`}
      accessibilityState={{ selected: isActive }}
      onPress={() => {
        Haptics.selectionAsync();
        onSelect(station);
      }}
      style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'flex-start', gap: SPACING[3], minHeight: 66, paddingHorizontal: SPACING[3], paddingVertical: 10 }}>
      <Soft up={isActive} on={isActive ? 'brand' : 'surface'} size='sm' radius={RADIUS.full} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Radio size={18} color={isActive ? UI.onPrimary : UI.textSub} strokeWidth={2.2} />
      </Soft>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: isActive ? UI.primaryInk : UI.text, textAlign: align }}>
          {name}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 11.5, lineHeight: 18, fontFamily: getFont('medium', !isRTL), color: UI.textMuted, textAlign: align }}>
          {other}
        </Text>
      </View>
      {isActive ? (
        isPlaying ? (
          <Waveform active bars={7} height={20} width={34} />
        ) : (
          <Text style={{ fontSize: 11.5, lineHeight: 19, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{t('audioHub.ready')}</Text>
        )
      ) : null}
    </SoftButton>
  );
}

// ── The player ────────────────────────────────────────────────────────────────
function NowPlayingPanel({ station, playing, loading, muted, onToggle, onMute, onRetry, isRTL }) {
  const { t } = useTranslation();
  const [name, other] = stationNames(station, isRTL);
  return (
    <Soft size='lg' radius={RADIUS['2xl']} style={{ alignItems: 'center', paddingTop: SPACING[5], paddingBottom: SPACING[4], paddingHorizontal: SPACING[4] }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 7, height: 7, borderRadius: RADIUS.full, backgroundColor: playing ? UI.success : withAlpha(UI.textMuted, 0.6) }} />
        <Text style={{ fontSize: 12, lineHeight: 20, fontFamily: getFont('bold', isRTL), color: playing ? UI.successInk : UI.textSub }}>{playing ? t('audioHub.nowPlaying.live') : t('audioHub.ready')}</Text>
      </View>
      <Text numberOfLines={1} style={{ fontSize: 20, lineHeight: 32, fontFamily: getFont('extraBold', isRTL), color: UI.text, textAlign: 'center' }}>
        {name || t('audioHub.stationFallback')}
      </Text>
      <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', !isRTL), color: UI.textMuted, textAlign: 'center' }}>
        {other}
      </Text>

      {/* The play button sits in a dial, with the two small controls beside it. */}
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: SPACING[6], marginTop: SPACING[4] }}>
        <SoftButton
          selected={muted}
          selectedBg={UI.dangerSoft}
          size='sm'
          radius={RADIUS.full}
          accessibilityLabel={t(muted ? 'audioHub.actions.unmute' : 'audioHub.actions.mute')}
          accessibilityState={{ selected: muted }}
          onPress={onMute}
          style={{ width: 48, height: 48 }}>
          {muted ? <VolumeX size={19} color={UI.danger} /> : <Volume2 size={19} color={UI.textSub} />}
        </SoftButton>
        <Soft up={false} size='md' radius={RADIUS.full} style={{ width: 116, height: 116, alignItems: 'center', justifyContent: 'center' }}>
          <PlayBtn playing={playing} loading={loading} onPress={onToggle} />
        </Soft>
        <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('audioHub.actions.retry')} onPress={onRetry} style={{ width: 48, height: 48 }}>
          <RefreshCw size={18} color={UI.textSub} />
        </SoftButton>
      </View>

      <Soft up={false} size='sm' radius={RADIUS.full} style={{ alignSelf: 'stretch', marginTop: SPACING[5], height: 40, justifyContent: 'center', paddingHorizontal: SPACING[4] }}>
        <Waveform active={playing && !loading && !muted} bars={36} />
      </Soft>
    </Soft>
  );
}

function YouTubeWebPlayer({ videoId, autoplay = false }) {
  const { width } = useWindowDimensions();
  const [playing, setPlaying] = useState(autoplay);
  const [playerReady, setPlayerReady] = useState(false);

  useEffect(() => {
    setPlaying(autoplay);
  }, [videoId, autoplay]);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <YoutubePlayer
        height={((width - SPACING[4] * 4) * 9) / 16}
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
        }}
        onChangeState={state => {

          if (state === 'ended') {
            setPlaying(false);
          }
        }}
        onError={e => {
          Logger.warn('YouTube Player Error:', e);
        }}
      />
    </View>
  );
}

function PodcastsTab({ isRTL }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showPlayer, setShowPlayer] = useState(false);
  const current = PODCAST_SEED[currentIdx];
  const thumbW = Math.floor((width - SPACING[4] * 2 - 12 * 2) / 3);

  // Reset player when switching videos
  const handleSelect = idx => {
    if (idx !== currentIdx) {
      Haptics.selectionAsync();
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
    <View style={{ gap: SPACING[5] }}>
      {/* The video, set into its frame */}
      <Soft size='lg' radius={RADIUS['2xl']} style={{ padding: SPACING[2] }}>
        <View style={{ aspectRatio: 16 / 9, borderRadius: RADIUS.xl, overflow: 'hidden', backgroundColor: '#000' }}>
          {showPlayer ? (
            <YouTubeWebPlayer key={current.id} videoId={current.id} autoplay />
          ) : (
            <>
              <Image source={{ uri: current.thumb }} style={{ width: '100%', height: '100%' }} resizeMode='cover' />
              <WellShade on='photo' size='md' radius={RADIUS.xl} />
              <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
                <SoftButton on='photo' radius={RADIUS.full} accessibilityLabel={`${t('audioHub.actions.play')}, ${t('audioHub.podcasts.episode', { number: current.number })}`} onPress={handlePlay} style={{ width: 64, height: 64 }}>
                  <Play size={25} color={UI.primaryFg} fill={UI.primaryFg} style={{ marginLeft: 3 }} />
                </SoftButton>
              </View>
            </>
          )}
        </View>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING[3], paddingTop: SPACING[3], paddingBottom: SPACING[1] }}>
          <Text style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: UI.text }}>{t('audioHub.podcasts.episode', { number: current.number })}</Text>
          <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', false), color: UI.textMuted }}>YouTube</Text>
        </View>
      </Soft>

      <View>
        <Text style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: UI.text, marginBottom: SPACING[3], textAlign: isRTL ? 'right' : 'left' }}>{t('audioHub.podcasts.playlist')}</Text>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 14 }}>
          {PODCAST_SEED.map((p, i) => {
            const active = i === currentIdx;
            const title = t('audioHub.podcasts.episode', { number: p.number });
            return (
              <View key={p.id} style={{ width: thumbW, gap: 4 }}>
                <SoftButton size='sm' radius={RADIUS.lg} accessibilityLabel={title} accessibilityState={{ selected: active }} onPress={() => handleSelect(i)} style={{ padding: 5, alignItems: 'stretch' }}>
                  <View style={{ aspectRatio: 16 / 10, borderRadius: RADIUS.lg - 4, overflow: 'hidden' }}>
                    <Image source={{ uri: p.thumb }} style={{ width: '100%', height: '100%' }} resizeMode='cover' />
                    <WellShade on='photo' size='sm' radius={RADIUS.lg - 4} />
                  </View>
                  {active ? <View pointerEvents='none' style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: RADIUS.lg, borderWidth: 2, borderColor: UI.primaryFg }} /> : null}
                </SoftButton>
                <Text numberOfLines={1} style={{ fontSize: 11.5, lineHeight: 19, fontFamily: getFont(active ? 'bold' : 'medium', isRTL), color: active ? UI.primaryInk : UI.textSub, textAlign: 'center' }}>{title}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
//   MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
export const AudioHubSheet = memo(function AudioHubSheet({ visible, onClose, isRTL, onMinimizedChange }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useLS(LS_TAB, 'stations');
  const [currentStationUrl, setCurrentStationUrl] = useLS(LS_STATION, STATIONS[0]?.url || '');
  const [muted, setMuted] = useLS(LS_MUTED, false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [minimized, setMinimized] = useState(false);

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
        Logger.warn('Audio.setAudioModeAsync error:', e);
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
      Logger.warn('setVolume error:', e);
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
              Logger.warn('Audio error:', status.error);
              setPlaying(false);
              setLoading(false);
            }
          },
        );
        soundRef.current = sound;
        setLoading(false);
        setPlaying(true);
      } catch (e) {
        Logger.warn('loadAndPlay error:', e);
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

  const tabOptions = [
    { key: 'stations', label: t('audioHub.tabs.stations'), Icon: Radio },
    { key: 'podcasts', label: t('audioHub.tabs.podcasts'), Icon: Mic2 },
  ];

  // Back, a tap outside and a pull keep the sound going; only the X stops it.
  const handleDismiss = playing || loading ? handleMinimize : handleClose;

  return (
    <>
      {visible && minimized ? <MinimizedBar station={activeStation} playing={playing} loading={loading} onToggle={handleToggle} onExpand={handleExpand} onClose={handleClose} isRTL={isRTL} /> : null}

      <SoftSheet
        visible={visible && !minimized}
        onClose={handleClose}
        onDismiss={handleDismiss}
        height={0.9}
        icon={Headphones}
        title={t('audioHub.title')}
        subtitle={playing ? t('audioHub.live') : stationsCountLabel(STATIONS.length, isRTL)}
        actions={<SheetAction icon={Minimize2} label={t('audioHub.actions.minimize')} onPress={handleMinimize} />}>
        {/* One groove, and the chosen side is the raised key in it */}
        <Soft up={false} size='sm' radius={RADIUS.full} accessibilityRole='tablist' style={{ flexDirection: isRTL ? 'row-reverse' : 'row', marginHorizontal: SPACING[4], marginBottom: SPACING[2], padding: 5, gap: 4 }}>
          {tabOptions.map(({ key, label, Icon }) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                accessibilityRole='tab'
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setTab(key);
                  Haptics.selectionAsync();
                }}
                style={{ flex: 1 }}>
                <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 44 }, active ? softStyle(true, { size: 'sm', radius: RADIUS.full }) : null]}>
                  <Icon size={16} color={active ? UI.primaryFg : UI.textSub} strokeWidth={2.3} />
                  <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont(active ? 'bold' : 'semiBold', isRTL), color: active ? UI.primaryInk : UI.textSub }}>{label}</Text>
                </View>
              </Pressable>
            );
          })}
        </Soft>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: SPACING[4], paddingBottom: insets.bottom + SPACING[6], gap: SPACING[5] }}>
          {tab === 'stations' ? (
            <>
              <NowPlayingPanel station={activeStation} playing={playing} loading={loading} muted={muted} onToggle={handleToggle} onMute={handleMute} onRetry={handleRetry} isRTL={isRTL} />
              <View style={{ gap: SPACING[3] }}>
                <Text style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: isRTL ? 'right' : 'left' }}>{t('audioHub.stations.title')}</Text>
                {STATIONS.map(s => (
                  <StationCard key={s.url} station={s} isActive={currentStationUrl === s.url} isPlaying={currentStationUrl === s.url && playing} onSelect={handleSelectStation} isRTL={isRTL} />
                ))}
              </View>
            </>
          ) : (
            <PodcastsTab isRTL={isRTL} />
          )}
        </ScrollView>
      </SoftSheet>
    </>
  );
});

export default AudioHubSheet;
