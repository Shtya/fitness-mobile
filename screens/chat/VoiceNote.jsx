import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { Audio } from 'expo-av';
import { Pause, Play } from 'lucide-react-native';
import Logger from '../../helpers/logger';
import { useTranslation } from '../../helpers/i18n';
import { RADIUS, getFont, withAlpha } from '../../helpers/theme';

const BARS = 26;
/** Only one plays at a time. */
let playingNow = null;

/** Made up from the address, so a note always looks the same: the real wave is not stored. */
function wave(seed) {
  let h = 7;
  for (const c of String(seed || '')) h = (h * 31 + c.charCodeAt(0)) % 100000;
  return Array.from({ length: BARS }, () => {
    h = (h * 1103 + 12345) % 2147483647;
    return 5 + (h % 16);
  });
}

const two = n => String(Math.floor(n)).padStart(2, '0');
export const clock = (s = 0) => `${two(s / 60)}:${two(s % 60)}`;

export default memo(function VoiceNote({ url, seconds, ink }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const [state, setState] = useState('idle'); // idle · loading · playing · failed
  const [at, setAt] = useState({ part: 0, seconds: 0 });
  const [width, setWidth] = useState(0);
  const sound = useRef(null);
  const here = useRef(true);
  const length = Number(seconds) || 0;
  // Older messages hold milliseconds.
  const total = Math.round(length > 1000 ? length / 1000 : length);
  const bars = useMemo(() => wave(url), [url]);

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      if (playingNow === sound.current) playingNow = null;
      sound.current?.unloadAsync?.().catch(() => {});
      sound.current = null;
    };
  }, []);

  const onStatus = useCallback(s => {
    if (!here.current || !s?.isLoaded) return;
    if (s.didJustFinish) {
      setState('idle');
      setAt({ part: 0, seconds: 0 });
      sound.current?.stopAsync?.().catch(() => {});
      return;
    }
    setState(prev => (prev === 'loading' && !s.isPlaying ? prev : s.isPlaying ? 'playing' : 'idle'));
    setAt({ part: s.durationMillis ? s.positionMillis / s.durationMillis : 0, seconds: (s.positionMillis || 0) / 1000 });
  }, []);

  const toggle = async () => {
    if (!url || state === 'loading') return;
    if (state === 'failed') {
      Linking.openURL(url).catch(() => {});
      return;
    }
    try {
      if (state === 'playing') {
        await sound.current?.pauseAsync();
        return;
      }
      if (playingNow && playingNow !== sound.current) await playingNow.pauseAsync().catch(() => {});
      if (!sound.current) {
        setState('loading');
        // Recording leaves iOS in record mode, which plays through the earpiece.
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
        const { sound: made } = await Audio.Sound.createAsync({ uri: url }, { progressUpdateIntervalMillis: 250 }, onStatus);
        if (!here.current) {
          made.unloadAsync();
          return;
        }
        sound.current = made;
      }
      playingNow = sound.current;
      await sound.current.playAsync();
    } catch (e) {
      // Notes recorded on the web can be in a format iPhones do not play: they can still be opened.
      Logger.warn('Voice note', e?.message);
      if (here.current) setState('failed');
    }
  };

  const seek = async e => {
    const x = e.nativeEvent.locationX;
    const status = await sound.current?.getStatusAsync?.();
    if (!width || !status?.isLoaded || !status.durationMillis) return;
    const part = Math.min(1, Math.max(0, (isRTL ? width - x : x) / width));
    sound.current?.setPositionAsync(Math.round(status.durationMillis * part)).catch(() => {});
  };

  const playing = state === 'playing';
  const Icon = playing ? Pause : Play;
  return (
    <View style={{ flexDirection: row, alignItems: 'center', gap: 10, minHeight: 46 }}>
      <Pressable accessibilityRole='button' accessibilityLabel={t(playing ? 'chat.voicePause' : 'chat.voicePlay')} hitSlop={6} onPress={toggle} style={{ width: 40, height: 40, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(ink, 0.16) }}>
        {state === 'loading' ? <ActivityIndicator size='small' color={ink} /> : <Icon size={16} color={ink} strokeWidth={2.6} />}
      </Pressable>
      <View style={{ flex: 1 }}>
        {state === 'failed' ? (
          <Text accessibilityRole='link' onPress={toggle} style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('semiBold', isRTL), color: ink, textAlign: isRTL ? 'right' : 'left', textDecorationLine: 'underline' }}>{t('chat.voiceOpen')}</Text>
        ) : (
          <Pressable accessible={false} onLayout={e => setWidth(e.nativeEvent.layout.width)} onPress={seek} style={{ height: 24 }}>
            <View pointerEvents='none' style={{ flex: 1, flexDirection: row, alignItems: 'center', justifyContent: 'space-between' }}>
              {bars.map((h, i) => (
                <View key={i} style={{ width: 3, height: h, borderRadius: RADIUS.full, backgroundColor: ink, opacity: (i + 1) / BARS <= at.part ? 1 : 0.35 }} />
              ))}
            </View>
          </Pressable>
        )}
        <Text style={{ fontSize: 10.5, lineHeight: 17, fontFamily: getFont('medium', false), color: withAlpha(ink, 0.85), textAlign: isRTL ? 'right' : 'left' }}>{at.part ? clock(at.seconds) : total ? clock(total) : ' '}</Text>
      </View>
    </View>
  );
});
