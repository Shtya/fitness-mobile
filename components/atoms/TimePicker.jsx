import React, { useState, useRef, useEffect, memo, useCallback } from 'react';
import {
  View, Text, PanResponder, Animated,
  TouchableOpacity, Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS, getFont } from '../../helpers/theme';

const ITEM_H   = 64;
const VISIBLE  = 3;   // only top + selected + bottom
const PICKER_H = ITEM_H * VISIBLE;

const hours   = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

// ─── Single drum column ────────────────────────────────────────────────────────
const DrumColumn = memo(({ items, selectedIndex, onSelect }) => {
  const translateY  = useRef(new Animated.Value(-selectedIndex * ITEM_H)).current;
  const rawY        = useRef(-selectedIndex * ITEM_H);
  const activeIdx   = useRef(selectedIndex);
  const lastIdx     = useRef(selectedIndex);

  // sync when parent changes prop externally
  useEffect(() => {
    const target = -selectedIndex * ITEM_H;
    rawY.current = target;
    activeIdx.current = selectedIndex;
    Animated.spring(translateY, {
      toValue: target,
      useNativeDriver: true,
      damping: 22,
      stiffness: 260,
      mass: 0.75,
    }).start();
  }, [selectedIndex]);

  const snapToIndex = useCallback((rawValue, velocityY = 0) => {
    // fling: carry momentum
    const flung   = rawValue + velocityY * 90;
    const clamped = Math.max(0, Math.min(items.length - 1, Math.round(-flung / ITEM_H)));
    const snapped = -clamped * ITEM_H;

    rawY.current      = snapped;
    activeIdx.current = clamped;

    Animated.spring(translateY, {
      toValue: snapped,
      useNativeDriver: true,
      damping: 24,
      stiffness: 280,
      mass: 0.7,
    }).start();

    if (clamped !== lastIdx.current) {
      lastIdx.current = clamped;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onSelect(clamped);
    }
  }, [items.length, onSelect]);

  const panResponder = useRef(
    PanResponder.create({
      // ─ critical: we capture the gesture immediately on vertical movement
      onStartShouldSetPanResponder:        () => false,
      onMoveShouldSetPanResponder:         (_, g) => Math.abs(g.dy) > Math.abs(g.dx) && Math.abs(g.dy) > 4,
      onMoveShouldSetPanResponderCapture:  (_, g) => Math.abs(g.dy) > Math.abs(g.dx) && Math.abs(g.dy) > 4,

      onPanResponderGrant: () => {
        translateY.stopAnimation((v) => {
          rawY.current = v;
          translateY.setOffset(v);
          translateY.setValue(0);
        });
      },

      onPanResponderMove: (_, g) => {
        translateY.setValue(g.dy);
        // live haptic tick every row boundary crossed
        const liveIdx = Math.max(0, Math.min(
          items.length - 1,
          Math.round(-(rawY.current + g.dy) / ITEM_H)
        ));
        if (liveIdx !== activeIdx.current) {
          activeIdx.current = liveIdx;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      },

      onPanResponderRelease: (_, g) => {
        translateY.flattenOffset();
        snapToIndex(rawY.current + g.dy, g.vy);
      },

      onPanResponderTerminate: (_, g) => {
        translateY.flattenOffset();
        snapToIndex(rawY.current + g.dy);
      },
    })
  ).current;

  return (
    <View style={{ width: 90, height: PICKER_H, overflow: 'hidden' }}>

      {/* ── scrollable list ── */}
      <Animated.View
        {...panResponder.panHandlers}
        style={{
          transform: [{ translateY }],
          paddingTop:    ITEM_H,   // 1 item padding so first item can center
          paddingBottom: ITEM_H,
        }}
      >
        {items.map((label, idx) => {
          const dist = Math.abs(idx - selectedIndex);
          // only 3 visual states: selected / adjacent / hidden
          const fontSize = dist === 0 ? 54 : dist === 1 ? 28 : 18;
          const opacity  = dist === 0 ? 1  : dist === 1 ? 0.28 : 0;
          const color    = dist === 0
            ? COLORS.primary[700]
            : COLORS.primary[300];
          const fontWeight = dist === 0 ? '800' : '400';

          return (
            <View
              key={label}
              style={{
                height: ITEM_H,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontSize,
                  fontWeight,
                  color,
                  opacity,
                  letterSpacing: dist === 0 ? -2 : -0.5,
                  lineHeight: fontSize + 6,
                  includeFontPadding: false,
                }}
              >
                {label}
              </Text>
            </View>
          );
        })}
      </Animated.View>

      {/* ── selection lines (top + bottom of center cell) ── */}
      <View pointerEvents="none" style={{
        position: 'absolute',
        top: ITEM_H,          // top of center row
        left: 8, right: 8,
        height: 2.5,
        borderRadius: 2,
        backgroundColor: COLORS.primary[500],
        zIndex: 20,
      }} />
      <View pointerEvents="none" style={{
        position: 'absolute',
        top: ITEM_H * 2 - 2,  // bottom of center row
        left: 8, right: 8,
        height: 2.5,
        borderRadius: 2,
        backgroundColor: COLORS.primary[500],
        zIndex: 20,
      }} />

      {/* ── top fade: hides the row above ── */}
      <View pointerEvents="none" style={{
        position: 'absolute',
        top: 0, left: 0, right: 0,
        height: ITEM_H,
        zIndex: 10,
        // layered opacity panels for fade effect
        backgroundColor: 'transparent',
      }}>
        {/* solid → transparent, split into thirds */}
        <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} />
        <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.7)' }} />
        <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
      </View>

      {/* ── bottom fade ── */}
      <View pointerEvents="none" style={{
        position: 'absolute',
        bottom: 0, left: 0, right: 0,
        height: ITEM_H,
        zIndex: 10,
      }}>
        <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
        <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.7)' }} />
        <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} />
      </View>
    </View>
  );
});

// ─── TimePicker ────────────────────────────────────────────────────────────────
const TimePicker = memo(({ value, onChange, isRTL }) => {
  const parts = (value || '09:00').split(':');
  const initH = Math.min(23, Math.max(0, parseInt(parts[0], 10) || 0));
  const initM = Math.min(59, Math.max(0, parseInt(parts[1], 10) || 0));

  const [hIdx, setHIdx] = useState(initH);
  const [mIdx, setMIdx] = useState(initM);

  useEffect(() => {
    const p = (value || '09:00').split(':');
    setHIdx(Math.min(23, Math.max(0, parseInt(p[0], 10) || 0)));
    setMIdx(Math.min(59, Math.max(0, parseInt(p[1], 10) || 0)));
  }, [value]);

  const handleHour = useCallback((idx) => {
    setHIdx(idx);
    onChange(`${hours[idx]}:${minutes[mIdx]}`);
  }, [mIdx, onChange]);

  const handleMin = useCallback((idx) => {
    setMIdx(idx);
    onChange(`${hours[hIdx]}:${minutes[idx]}`);
  }, [hIdx, onChange]);

  const isPM = hIdx >= 12;

  return (
    <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 16,
    }}>

      {/* ── AM / PM indicator ── */}
      <View style={{
        alignItems: 'flex-end',
        paddingRight: 14,
        gap: 14,
        alignSelf: 'center',
      }}>
        {/* AM */}
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{
            fontSize: 13,
            fontWeight: '700',
            letterSpacing: 0.6,
            color: !isPM ? COLORS.primary[700] : COLORS.primary[200],
          }}>
            AM.
          </Text>
          <View style={{
            height: 2.5,
            width: !isPM ? 26 : 0,
            borderRadius: 2,
            backgroundColor: COLORS.primary[500],
          }} />
        </View>

        {/* PM */}
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={{
            fontSize: 13,
            fontWeight: '700',
            letterSpacing: 0.6,
            color: isPM ? COLORS.primary[700] : COLORS.primary[200],
          }}>
            PM.
          </Text>
          <View style={{
            height: 2.5,
            width: isPM ? 26 : 0,
            borderRadius: 2,
            backgroundColor: COLORS.primary[500],
          }} />
        </View>
      </View>

      {/* ── Hours drum ── */}
      <DrumColumn
        items={hours}
        selectedIndex={hIdx}
        onSelect={handleHour}
      />

      {/* ── Colon separator ── */}
      <View style={{
        alignItems: 'center',
        justifyContent: 'center',
        width: 22,
        gap: 10,
        marginBottom: 4,
        alignSelf: 'center',
      }}>
        {[0, 1].map(i => (
          <View key={i} style={{
            width: 6, height: 6,
            borderRadius: 3,
            backgroundColor: COLORS.primary[300],
          }} />
        ))}
      </View>

      {/* ── Minutes drum ── */}
      <DrumColumn
        items={minutes}
        selectedIndex={mIdx}
        onSelect={handleMin}
      />

      {/* ── 24h badge ── */}
      <View style={{
        alignSelf: 'flex-end',
        paddingLeft: 12,
        paddingBottom: 12,
      }}>
        <View style={{
          backgroundColor: COLORS.primary[50],
          borderRadius: 8,
          borderWidth: 1,
          borderColor: COLORS.primary[100],
          paddingHorizontal: 6,
          paddingVertical: 4,
        }}>
          <Text style={{
            fontSize: 10,
            fontWeight: '700',
            letterSpacing: 0.5,
            color: COLORS.primary[500],
          }}>
            24h
          </Text>
        </View>
      </View>
    </View>
  );
});

export default TimePicker;