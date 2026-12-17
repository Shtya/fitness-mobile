import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, PanResponder, Easing, AppState } from 'react-native';
import Reanimated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { Minus, Plus, Play, Pause, X, Zap } from 'lucide-react-native';
import { COLORS, RADIUS, getFont, UI, withAlpha, themed } from '../../helpers/theme';
import { neuRaisedStyle, SoftButton, softStyle, WellShade } from '../../helpers/NeuRaised';
import { spoken } from '../../helpers/i18n';
import NotificationService from '../../helpers/NotificationService';

const P = themed(() => ({ ...COLORS.primary }));
// Bundled, so it rings offline and without a download delay.
const ALARM_SOUND = require('../../assets/sounds/reminder_drop.wav');
/** The in-app alarm rings only for a rest that has just ended, not for one found finished on return. */
const FRESH_END_MS = 3000;
const MIN_SEC = 5;
const REST_NOTIF_ID = 'rest-timer-done';

const BAR_H = 64;
const CTRL_H = 48;
const SCALE_MAX = 300; // upper bound of the track scale (5 min)
const SCRUB_PER_SEC = 3.2; // px of horizontal drag per second of change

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
  const endedAtRef = useRef(0);
  const getEndedAt = useCallback(() => endedAtRef.current, []);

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
      endedAtRef.current = endsAtRef.current;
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
    getEndedAt,
  };
}

function Tap({ onPress, style, children, disabled, ...soft }) {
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
    <Animated.View style={[{ transform: [{ scale: sc }], flexShrink: 0 }]}>
      <SoftButton {...soft} radius={RADIUS.full} onPress={press} disabled={disabled} style={style}>
        {children}
      </SoftButton>
    </Animated.View>
  );
}

export default function RestTimerCard({ initialSeconds = 90, isRTL, t }) {
  const { remaining, running, paused, start, pause, resume, stop, duration, getEndsAt, getPausedLeft, getEndedAt } = useCountdown();

  const [seconds, setSeconds] = useState(initialSeconds || 90);
  const [alerting, setAlerting] = useState(false);

  const alertRef = useRef(null);
  const hasFiredRef = useRef(false);
  const alarmSoundRef = useRef(null);
  const fillPct = useRef(new Animated.Value(0)).current;
  const scrubBase = useRef(seconds);

  const L = key => t(key.startsWith('actions.') ? key : `timer.${key}`);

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
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false, shouldDuckAndroid: true });
      if (alarmSoundRef.current) {
        await alarmSoundRef.current.unloadAsync().catch(() => {});
        alarmSoundRef.current = null;
      }
      const { sound } = await Audio.Sound.createAsync(ALARM_SOUND, { shouldPlay: true, volume: 1 });
      alarmSoundRef.current = sound;
    } catch {}
  };

  const reset = useCallback(() => {
    stop();
    stopAlert();
    setSeconds(initialSeconds || 90);
  }, [initialSeconds, stop]);

  // The rest is over. On screen the app rings it and takes the system notification back;
  // in the background (or found finished on return) the system notification rings it alone:
  // taking it back there, or starting the app's player, silenced it.
  useEffect(() => {
    if (!running && duration > 0 && remaining === 0 && !hasFiredRef.current) {
      hasFiredRef.current = true;
      setAlerting(true);
      const endedAt = getEndedAt();
      const fresh = AppState.currentState === 'active' && (!endedAt || Date.now() - endedAt < FRESH_END_MS);
      if (fresh) {
        cancelNotif().catch(() => {});
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        playAlarmSound();
      }
      alertRef.current = setTimeout(() => {
        setAlerting(false);
        hasFiredRef.current = false;
        setSeconds(initialSeconds || 90);
      }, 7000);
    }
    return () => {
      if (alertRef.current) clearTimeout(alertRef.current);
    };
  }, [running, remaining, duration, initialSeconds, cancelNotif, getEndedAt]);

  const isActive = running || paused;
  const displaySecs = isActive ? remaining : seconds;
  const isWarn = running && remaining <= 10 && remaining > 0;
  const accentCol = isWarn ? COLORS.lightWarn : P[500];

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
            <Zap size={12} color={UI.danger} fill={UI.danger} />
          </View>
          <Text style={{ flex: 1, fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: UI.dangerInk, textAlign: isRTL ? 'right' : 'left' }}>{L('doneTitle')}</Text>
          <Tap onPress={stopAlert} style={RT.alertDismiss}>
            <X size={11} color={UI.danger} strokeWidth={2.5} />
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
            accessibilityLabel={spoken('close', isRTL)}
            bg={UI.dangerSoft}
            style={RT.stepBtn}>
            <X size={16} color={UI.danger} strokeWidth={2.5} />
          </Tap>
        ) : (
          <Tap accessibilityLabel={spoken('decrease', isRTL)} onPress={decr} disabled={seconds <= MIN_SEC} style={RT.stepBtn}>
            <Minus size={18} color={P.ink} strokeWidth={2.6} />
          </Tap>
        )}

        <View {...(!isActive ? panResponder.panHandlers : {})} style={RT.track}>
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
                color: isWarn ? COLORS.lightWarn : P.ink,
                letterSpacing: -0.4,
                fontVariant: ['tabular-nums'],
                minWidth: 34,
                textAlign: 'center',
              }}>
              {Math.max(0, Math.round(displaySecs))}
            </Text>
            <Text
              style={{
                fontSize: 11,
                fontFamily: getFont('bold', isRTL),
                color: UI.textMuted,
                letterSpacing: isRTL ? 0 : 0.8,
                textTransform: 'uppercase',
              }}>
              {L('sec')}
            </Text>
          </View>
          <WellShade size='md' radius={RADIUS.full} />
        </View>

        {!isActive && (
          <Tap accessibilityLabel={spoken('increase', isRTL)} onPress={incr} disabled={seconds >= SCALE_MAX} style={RT.stepBtn}>
            <Plus size={18} color={P.ink} strokeWidth={2.6} />
          </Tap>
        )}

        <Tap
          onPress={onToggle}
          on={running ? 'surface' : 'brand'}
          bg={running ? undefined : accentCol}
          style={[RT.actionBtn, { flexDirection: rowDir }]}>
          {running ? (
            <>
              <Pause size={12} color={P.ink} fill={P[700]} />
              <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: P.ink }}>{L('actions.pause')}</Text>
            </>
          ) : (
            <>
              <Play size={12} color={UI.onPrimary} fill={UI.onPrimary} />
              <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: UI.onPrimary }}>
                {paused ? L('actions.resume') : L('actions.start')}
              </Text>
            </>
          )}
        </Tap>
      </View>
    </View>
  );
}

const RT = themed(() => StyleSheet.create({
  wrap: { gap: 6 },
  alertBanner: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.lg,
    ...neuRaisedStyle(UI.dangerSoft, 0.7, RADIUS.lg),
    borderColor: UI.dangerLine,
  },
  alertIconWrap: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.lg,
    backgroundColor: UI.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertDismiss: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...neuRaisedStyle(UI.card, 0.6, RADIUS.lg),
  },
  bar: {
    height: BAR_H,
    alignItems: 'center',
    gap: 8,
    padding: 8,
    ...softStyle(true, { size: 'lg', radius: RADIUS.full }),
  },
  stepBtn: { width: CTRL_H, height: CTRL_H, flexShrink: 0 },
  track: {
    flex: 1,
    height: CTRL_H,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...softStyle(false, { radius: RADIUS.full }),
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
    gap: 7,
    flexShrink: 0,
  },
}));
