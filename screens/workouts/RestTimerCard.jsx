import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, PanResponder, Easing, AppState } from 'react-native';
import Reanimated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { Minus, Plus, Play, Pause, X, Zap } from 'lucide-react-native';
import { COLORS, RADIUS, getFont } from '../../helpers/theme';
import { NEU_BG, neuRaisedStyle, neuInsetStyle } from '../../helpers/NeuRaised';
import NotificationService from '../../helpers/NotificationService';

const P = COLORS.primary;
const ALARM_URL = 'https://actions.google.com/sounds/v1/alarms/beep_short.ogg';
const MIN_SEC = 5;
const REST_NOTIF_ID = 'rest-timer-done';

const BAR_H = 64;
const CTRL_H = 48;
const SCALE_MAX = 300; // upper bound of the track scale (5 min)
const SCRUB_PER_SEC = 3.2; // px of horizontal drag per second of change

const withAlpha = (hex, a) => {
  if (typeof hex !== 'string' || hex[0] !== '#') return hex;
  const h = hex.length === 4 ? hex.replace(/#(.)(.)(.)/, '#$1$1$2$2$3$3') : hex;
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/**
 * Wall-clock countdown. setInterval freezes in background / other apps;
 * endsAt keeps remaining time correct after resume, and the OS DATE notification
 * still fires when JS is suspended.
 */
function useCountdown() {
  const [st, setSt] = useState({
    remaining: 0,
    running: false,
    paused: false,
    duration: 0,
    frozen: null,
  });
  const iv = useRef(null);
  const endsAtRef = useRef(null);
  const durationRef = useRef(0);
  const pausedLeftRef = useRef(0);

  const clr = () => {
    if (iv.current) {
      clearInterval(iv.current);
      iv.current = null;
    }
  };

  const syncFromWallClock = useCallback(() => {
    if (!endsAtRef.current) return 0;
    const left = Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000));
    if (left <= 0) {
      endsAtRef.current = null;
      clr();
      setSt(p => ({ ...p, remaining: 0, running: false, paused: false, frozen: null }));
      return 0;
    }
    setSt(p => ({ ...p, remaining: left, running: true, paused: false }));
    return left;
  }, []);

  const tick = useCallback(() => {
    syncFromWallClock();
  }, [syncFromWallClock]);

  const start = useCallback(
    secs => {
      clr();
      const s = Math.max(0, Math.round(Number(secs) || 0));
      durationRef.current = s;
      endsAtRef.current = Date.now() + s * 1000;
      pausedLeftRef.current = 0;
      setSt({ remaining: s, running: true, paused: false, duration: s, frozen: null });
      iv.current = setInterval(tick, 250);
    },
    [tick],
  );

  const pause = useCallback(() => {
    const left = endsAtRef.current
      ? Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000))
      : 0;
    clr();
    endsAtRef.current = null;
    pausedLeftRef.current = left;
    setSt(p => ({ ...p, remaining: left, running: false, paused: true }));
  }, []);

  const resume = useCallback(() => {
    const left = Math.max(0, Math.round(pausedLeftRef.current || 0));
    if (left <= 0) return;
    clr();
    endsAtRef.current = Date.now() + left * 1000;
    pausedLeftRef.current = 0;
    setSt(p => ({ ...p, remaining: left, running: true, paused: false }));
    iv.current = setInterval(tick, 250);
  }, [tick]);

  const stop = useCallback(() => {
    clr();
    endsAtRef.current = null;
    pausedLeftRef.current = 0;
    durationRef.current = 0;
    setSt({ remaining: 0, running: false, paused: false, duration: 0, frozen: null });
  }, []);

  // When returning from background / another app, resync from wall clock.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && endsAtRef.current) {
        syncFromWallClock();
      }
    });
    return () => {
      if (typeof sub?.remove === 'function') sub.remove();
    };
  }, [syncFromWallClock]);

  useEffect(() => () => clr(), []);

  return {
    ...st,
    start,
    pause,
    resume,
    stop,
    getEndsAt: () => endsAtRef.current,
    getPausedLeft: () => pausedLeftRef.current,
  };
}

function Tap({ onPress, style, children, disabled }) {
  const sc = useRef(new Animated.Value(1)).current;
  const press = () => {
    if (disabled) return;
    Animated.sequence([
      Animated.timing(sc, { toValue: 0.88, duration: 70, useNativeDriver: true }),
      Animated.spring(sc, { toValue: 1, speed: 40, bounciness: 8, useNativeDriver: true }),
    ]).start();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress?.();
  };
  return (
    <Animated.View style={[{ transform: [{ scale: sc }], flexShrink: 0 }, disabled && { opacity: 0.4 }]}>
      <TouchableOpacity onPress={press} activeOpacity={1} disabled={disabled} style={style}>
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function RestTimerCard({ initialSeconds = 90, isRTL, t }) {
  const { remaining, running, paused, start, pause, resume, stop, duration, getEndsAt, getPausedLeft } = useCountdown();

  const [seconds, setSeconds] = useState(initialSeconds || 90);
  const [alerting, setAlerting] = useState(false);

  const alertRef = useRef(null);
  const hasFiredRef = useRef(false);
  const alarmSoundRef = useRef(null);
  const fillPct = useRef(new Animated.Value(0)).current;
  const scrubBase = useRef(seconds);

  const DEFAULTS = isRTL
    ? {
        'actions.start': 'ابدأ',
        'actions.pause': 'إيقاف',
        'actions.resume': 'استمرار',
        seconds: 'ثانية',
        sec: 'ث',
        doneTitle: '💪 انتهى وقت الراحة!',
        doneBody: 'حان وقت التمرين مجدداً.',
      }
    : {
        'actions.start': 'Start',
        'actions.pause': 'Pause',
        'actions.resume': 'Resume',
        seconds: 'Seconds',
        sec: 'SEC',
        doneTitle: '💪 Rest time is over!',
        doneBody: 'Time to train again.',
      };
  const L = key => {
    if (typeof t !== 'function') return DEFAULTS[key] || key;
    const tries = [
      `restTimer.${key}`,
      key.startsWith('actions.') ? key.replace('actions.', 'actions.') : null,
      key === 'sec' ? 'timer.seconds' : null,
      key === 'seconds' ? 'timer.seconds' : null,
      key === 'doneTitle' ? 'timer.doneTitle' : null,
      key === 'doneBody' ? 'timer.doneBody' : null,
      key.startsWith('actions.') ? key : null,
    ].filter(Boolean);
    for (const path of tries) {
      const v = t(path);
      if (v && v !== path && !String(v).startsWith('MyWorkouts.') && v !== `MyWorkouts.${path}`) return v;
    }
    return DEFAULTS[key] || key;
  };

  const isRtlRef = useRef(!!isRTL);
  useEffect(() => {
    isRtlRef.current = !!isRTL;
  }, [isRTL]);

  useEffect(() => {
    setSeconds(Math.max(MIN_SEC, Math.min(SCALE_MAX, initialSeconds || 90)));
  }, [initialSeconds]);

  useEffect(() => {
    NotificationService.init().catch(() => {});
    NotificationService.requestPermissions().catch(() => {});
  }, []);

  const scheduleNotif = useCallback(
    async endsAt => {
      if (!endsAt) return;
      await NotificationService.scheduleRestTimerNotification({
        id: REST_NOTIF_ID,
        title: L('doneTitle'),
        body: L('doneBody'),
        endsAt,
      });
    },
    // L depends on t / isRTL; rebuild when language flips.
    [t, isRTL],
  );

  const cancelNotif = useCallback(async () => {
    await NotificationService.cancelRestTimerNotification(REST_NOTIF_ID);
  }, []);

  const stopAlert = () => {
    if (alertRef.current) clearTimeout(alertRef.current);
    setAlerting(false);
    hasFiredRef.current = false;
    try {
      alarmSoundRef.current?.stopAsync?.().catch(() => {});
      alarmSoundRef.current?.unloadAsync?.().catch(() => {});
      alarmSoundRef.current = null;
    } catch {}
  };

  const playAlarmSound = async () => {
    try {
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false });
      if (alarmSoundRef.current) {
        await alarmSoundRef.current.unloadAsync().catch(() => {});
        alarmSoundRef.current = null;
      }
      const { sound } = await Audio.Sound.createAsync({ uri: ALARM_URL }, { shouldPlay: true, volume: 1 });
      alarmSoundRef.current = sound;
    } catch {}
  };

  const reset = useCallback(() => {
    stop();
    stopAlert();
    setSeconds(initialSeconds || 90);
  }, [initialSeconds, stop]);

  // In-app completion (foreground / after resume). Cancel OS notif to avoid double alert.
  useEffect(() => {
    if (!running && duration > 0 && remaining === 0 && !hasFiredRef.current) {
      hasFiredRef.current = true;
      cancelNotif().catch(() => {});
      setAlerting(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playAlarmSound();
      alertRef.current = setTimeout(() => {
        setAlerting(false);
        hasFiredRef.current = false;
        setSeconds(initialSeconds || 90);
      }, 7000);
    }
    return () => {
      if (alertRef.current) clearTimeout(alertRef.current);
    };
  }, [running, remaining, duration, initialSeconds, cancelNotif]);

  const isActive = running || paused;
  const displaySecs = isActive ? remaining : seconds;
  const isWarn = running && remaining <= 10 && remaining > 0;
  const accentCol = isWarn ? COLORS.lightWarn : P[500];
  const trackCol = NEU_BG;

  useEffect(() => {
    const progress = isActive
      ? Math.max(0, Math.min(1, remaining / Math.max(duration, 1)))
      : Math.max(0, Math.min(1, seconds / SCALE_MAX));
    Animated.timing(fillPct, {
      toValue: progress * 100,
      duration: running ? 250 : 120,
      easing: running ? Easing.linear : Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [remaining, duration, seconds, running, paused, isActive, fillPct]);

  const fillWidth = fillPct.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });

  const decr = () => {
    if (isActive) return;
    setSeconds(n => Math.max(MIN_SEC, n - 5));
    Haptics.selectionAsync();
  };
  const incr = () => {
    if (isActive) return;
    setSeconds(n => Math.min(SCALE_MAX, n + 5));
    Haptics.selectionAsync();
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !running && !paused,
      onMoveShouldSetPanResponder: (_, g) => !running && !paused && Math.abs(g.dx) > 4,
      onPanResponderGrant: () => {},
      onPanResponderMove: (_, g) => {
        if (running || paused) return;
        const dir = isRtlRef.current ? -1 : 1;
        const delta = Math.round((dir * g.dx) / SCRUB_PER_SEC);
        const next = Math.max(MIN_SEC, Math.min(SCALE_MAX, scrubBase.current + delta));
        setSeconds(next);
      },
      onPanResponderRelease: () => {
        Haptics.selectionAsync();
      },
    }),
  ).current;

  useEffect(() => {
    scrubBase.current = seconds;
  }, [seconds]);

  const onToggle = async () => {
    if (running) {
      pause();
      await cancelNotif();
      return;
    }
    if (paused) {
      const left = Math.max(1, Math.round(remaining || getPausedLeft() || 0));
      resume();
      await scheduleNotif(getEndsAt() || Date.now() + left * 1000);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      return;
    }
    hasFiredRef.current = false;
    stopAlert();
    start(seconds);
    await scheduleNotif(getEndsAt() || Date.now() + seconds * 1000);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  // Keep OS notification alive if the card unmounts mid-rest (exercise switch).
  // Only cancel when user explicitly stops — handled in reset / pause paths.
  useEffect(() => {
    return () => {
      // Do not cancel REST_NOTIF_ID here: background / other-app delivery depends on it.
    };
  }, []);

  const rowDir = isRTL ? 'row-reverse' : 'row';
  const barDir = 'row';

  return (
    <View style={RT.wrap}>
      {alerting && (
        <Reanimated.View entering={FadeInDown.duration(200)} style={[RT.alertBanner, { flexDirection: rowDir }]}>
          <View style={RT.alertIconWrap}>
            <Zap size={12} color='#f43f5e' fill='#f43f5e' />
          </View>
          <Text style={{ flex: 1, fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: '#9f1239', textAlign: isRTL ? 'right' : 'left' }}>{L('doneTitle')}</Text>
          <Tap onPress={stopAlert} style={RT.alertDismiss}>
            <X size={11} color='#f43f5e' strokeWidth={2.5} />
          </Tap>
        </Reanimated.View>
      )}

      <View style={[RT.bar, { flexDirection: barDir }]}>
        {isActive ? (
          <Tap
            onPress={async () => {
              reset();
              await cancelNotif();
            }}
            style={RT.stopBtn}>
            <X size={16} color='#f43f5e' strokeWidth={2.5} />
          </Tap>
        ) : (
          <Tap onPress={decr} disabled={seconds <= MIN_SEC} style={RT.stepBtn}>
            <Minus size={18} color={P[700]} strokeWidth={2.6} />
          </Tap>
        )}

        <View {...(!isActive ? panResponder.panHandlers : {})} style={[RT.track, { backgroundColor: trackCol }]}>
          <Animated.View style={[RT.trackFill, { width: fillWidth, [isRTL ? 'right' : 'left']: 0 }]}>
            <LinearGradient
              colors={isRTL ? [withAlpha(accentCol, 0.05), withAlpha(accentCol, 0.3)] : [withAlpha(accentCol, 0.3), withAlpha(accentCol, 0.05)]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={RT.trackFillGradient}
            />
          </Animated.View>
          <View style={[RT.trackContent, { flexDirection: rowDir }]} pointerEvents='none'>
            <Text
              style={{
                fontSize: 19,
                fontFamily: getFont('black', isRTL),
                color: isWarn ? COLORS.lightWarn : P[700],
                letterSpacing: -0.4,
                fontVariant: ['tabular-nums'],
                minWidth: 34,
                textAlign: 'center',
              }}>
              {Math.max(0, Math.round(displaySecs))}
            </Text>
            <Text
              style={{
                fontSize: 10,
                fontFamily: getFont('bold', isRTL),
                color: '#94a3b8',
                letterSpacing: 0.8,
                textTransform: 'uppercase',
              }}>
              {L('sec')}
            </Text>
          </View>
        </View>

        {!isActive && (
          <Tap onPress={incr} disabled={seconds >= SCALE_MAX} style={RT.stepBtn}>
            <Plus size={18} color={P[600]} strokeWidth={2.6} />
          </Tap>
        )}

        <Tap
          onPress={onToggle}
          style={[
            RT.actionBtn,
            { flexDirection: rowDir },
            running
              ? { ...neuRaisedStyle(NEU_BG, 0.85, RADIUS.full), backgroundColor: NEU_BG }
              : { backgroundColor: accentCol, borderWidth: 1.3, borderTopColor: 'rgba(255,255,255,0.4)', borderStartColor: 'rgba(255,255,255,0.3)', borderBottomColor: 'rgba(15,48,120,0.3)', borderEndColor: 'rgba(15,48,120,0.22)' },
          ]}>
          {running ? (
            <>
              <Pause size={12} color={P[700]} fill={P[700]} />
              <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: P[700] }}>{L('actions.pause')}</Text>
            </>
          ) : (
            <>
              <Play size={12} color='#fff' fill='#fff' />
              <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: '#fff' }}>
                {paused ? L('actions.resume') : L('actions.start')}
              </Text>
            </>
          )}
        </Tap>
      </View>
    </View>
  );
}

const RT = StyleSheet.create({
  wrap: { gap: 6 },
  alertBanner: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.lg,
    ...neuRaisedStyle('#fff1f2', 0.7, RADIUS.lg),
    borderBottomColor: '#fecdd3',
    borderEndColor: '#fecdd3',
  },
  alertIconWrap: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.lg,
    backgroundColor: '#fecdd3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertDismiss: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...neuRaisedStyle('#fff', 0.6, RADIUS.lg),
  },
  bar: {
    height: BAR_H,
    alignItems: 'center',
    gap: 6,
    padding: 6,
    borderRadius: RADIUS.full,
    ...neuRaisedStyle(NEU_BG, 1.1, RADIUS.full),
  },
  stepBtn: {
    width: CTRL_H,
    height: CTRL_H,
    aspectRatio: 1,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...neuRaisedStyle(NEU_BG, 0.85, RADIUS.full),
  },
  track: {
    flex: 1,
    height: CTRL_H,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...neuInsetStyle(NEU_BG, RADIUS.full),
  },
  trackFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  trackFillGradient: { flex: 1 },
  trackContent: {
    alignItems: 'center',
    gap: 5,
  },
  actionBtn: {
    height: CTRL_H,
    paddingHorizontal: 18,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    flexShrink: 0,
    shadowColor: COLORS.primary[700],
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 3, height: 4 },
    elevation: 7,
  },
  stopBtn: {
    width: CTRL_H,
    height: CTRL_H,
    aspectRatio: 1,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...neuRaisedStyle('#fff1f2', 0.8, RADIUS.full),
    borderBottomColor: '#fecdd3',
    borderEndColor: '#fecdd3',
  },
});
