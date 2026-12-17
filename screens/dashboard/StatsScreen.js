import React, {
  useEffect, useState, useCallback, useRef, memo,
} from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  RefreshControl, StyleSheet, useWindowDimensions,
} from 'react-native';
import Reanimated, {
  useSharedValue, useAnimatedStyle,
  withTiming, withDelay, withSpring, withRepeat, withSequence,
  interpolate, FadeInDown, ZoomIn, Easing,
} from 'react-native-reanimated';
import Svg, {
  Path, Rect, Circle, Line, Defs,
  LinearGradient as SvgGradient,
  Stop, G, Text as SvgText, Polygon,
} from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import {
  Dumbbell, Utensils, TrendingUp, Trophy, Target, Flame,
  Star, Shield, Sparkles, RefreshCw, AlertCircle,
  Zap, User, CheckCircle2, Activity, BarChart3,
  ArrowUp, ArrowDown, BarChart2, ChevronRight,
  Award, Calendar, Crosshair, Gauge, Weight, CloudOff,
} from 'lucide-react-native';
import NetInfo from '@react-native-community/netinfo';
import { useTranslation } from '../../helpers/i18n';
import { useBarSpace } from '../../helpers/barSpace';
import { COLORS, RADIUS, SPACING, getFont, UI, withAlpha, themed, SHADOWS } from '../../helpers/theme';
import { NEU_BG, NEU_PAGE, raisedShadow, softStyle } from '../../helpers/NeuRaised';
import apiClient from '../../helpers/apiClient';
import CacheManager from '../../helpers/cacheManager';
import BrandHeaderSurface from '../../components/atoms/BrandHeaderSurface';
import { LoadErrorView } from '../../components/atoms/StateView';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import { dayKey, formatDate, formatDateTime, formatNumber } from '../../helpers/format';

const CACHE_KEY_OVERVIEW = 'stats_overview';
const CACHE_KEY_TIMELINE = 'stats_timeline';
const CACHE_TTL = 5 * 60 * 1000;


const L = themed(() => ({
  bg:        NEU_PAGE,
  card:      NEU_BG,
  cardAlt:   NEU_BG,
  border:    UI.border,
  borderSub: UI.border,
  text:      UI.text,
  textSub:   UI.textSub,
  textMuted: UI.textMuted,
  muted:     UI.textFaint,
  shadow: {
    ...raisedShadow(),
  },
}));

function polarToCartesian(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}
function circleArcPath(cx, cy, r, startDeg, endDeg) {
  const clamped = Math.min(endDeg, 359.99);
  const s = polarToCartesian(cx, cy, r, startDeg);
  const e = polarToCartesian(cx, cy, r, clamped);
  const large = clamped - startDeg > 180 ? 1 : 0;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}

const n = (v) => Number(v) || 0;

async function fetchOverview() {
  const { data } = await apiClient.get('/stats/my/overview');
  return data;
}
async function fetchTimeline() {
  const { data } = await apiClient.get('/stats/my/progress-timeline', { params: { months: 6 } });
  return data;
}

function useAnimatedCounter(target, duration = 900, active = false) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    if (target === 0) { setVal(0); return; }
    let startTime = null;
    let animId;
    const tick = (ts) => {
      if (!startTime) startTime = ts;
      const p = Math.min((ts - startTime) / duration, 1);
      const ease = p < 0.5 ? 2 * p * p : -1 + (4 - 2 * p) * p;
      setVal(Math.floor(ease * target));
      if (p < 1) animId = requestAnimationFrame(tick);
      else setVal(target);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [target, duration, active]);
  return val;
}

function useJsArc(targetDeg, delay = 0, duration = 1100) {
  const [arcDeg, setArcDeg] = useState(-30);
  useEffect(() => {
    let frame;
    const start = Date.now();
    const animate = () => {
      const elapsed = Date.now() - start - delay;
      if (elapsed < 0) { frame = requestAnimationFrame(animate); return; }
      const t = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      setArcDeg(-30 + ease * (targetDeg - (-30)));
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [targetDeg, delay, duration]);
  return arcDeg;
}

function SkeletonPulse({ style }) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(withTiming(1, { duration: 750 }), withTiming(0.5, { duration: 750 })),
      -1, false,
    );
  }, []);
  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Reanimated.View style={[{ backgroundColor: UI.border, borderRadius: RADIUS.md }, style, animStyle]} />;
}

function LoadingSkeleton() {
  const { isRTL } = useTranslation();
  return (
    <View style={{ flex: 1, padding: SPACING[4], gap: 14 }}>
      <SkeletonPulse style={{ height: 190, ...softStyle(true, { size: 'md', radius: RADIUS['2xl'] }) }} />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 10 }}>
        {[0,1,2,3].map(i => <SkeletonPulse key={i} style={{ flex: 1, height: 82, ...softStyle(true, { size: 'sm', radius: RADIUS.xl }) }} />)}
      </View>
      <SkeletonPulse style={{ height: 90, ...softStyle(true, { size: 'md', radius: RADIUS['2xl'] }) }} />
      <SkeletonPulse style={{ height: 210, ...softStyle(true, { size: 'md', radius: RADIUS['2xl'] }) }} />
    </View>
  );
}

const Card = memo(function Card({ children, style, delay = 0, noPad }) {
  return (
  <Reanimated.View
    entering={FadeInDown.delay(delay).duration(380).easing(Easing.out(Easing.cubic))}
    style={[styles.card, noPad && { padding: 0, overflow: 'hidden' }, style]}>
    {children}
  </Reanimated.View>
  );
});

function SectionLabel({ icon: Icon, title, subtitle, right, accent }) {
  const { isRTL } = useTranslation();
  const col = accent || COLORS.primary[500];
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SPACING[4] }}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, flex: 1 }}>
        <View style={{ width: 36, height: 36, backgroundColor: withAlpha(col, 0.12), borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={16} color={col} strokeWidth={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: L.text, lineHeight: 22, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
          {subtitle && <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textMuted, marginTop: 1, textAlign: isRTL ? 'right' : 'left' }}>{subtitle}</Text>}
        </View>
      </View>
      {right}
    </View>
  );
}

function Pill({ value, label, color }) {
  const { isRTL } = useTranslation();
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 6, ...softStyle(true, { size: 'sm', radius: RADIUS.lg }) }}>
      <Text style={{ fontSize: 15, fontFamily: getFont('black', isRTL), color: color || COLORS.primary[500], lineHeight: 24 }}>{String(value)}</Text>
      <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted, marginTop: 3, textAlign: 'center', letterSpacing: isRTL ? 0 : 0.3 }}>{label}</Text>
    </View>
  );
}

function SvgAreaChart({ data, color, height = 90, gradientId = 'aGrad', showDots = true }) {
  const { t, isRTL } = useTranslation();
  const { width } = useWindowDimensions();
  const CW = width - SPACING[4] * 2 - SPACING[5] * 2;
  const vals = data.map(d => n(d.value));
  if (!vals.some(v => v > 0)) return (
    <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{t('stats.charts.noData')}</Text>
    </View>
  );
  const max = Math.max(...vals) * 1.15 || 1;
  const min = Math.min(...vals.filter(v => v > 0)) * 0.85;
  const range = max - min || 1;
  const pad = 10;
  const pts = vals.map((v, i) => ({
    x: (isRTL ? 1 - i / Math.max(vals.length - 1, 1) : i / Math.max(vals.length - 1, 1)) * CW,
    y: v === 0 ? height - 2 : height - pad - ((v - min) / range) * (height - pad * 2),
  }));
  let linePath = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cpx = (prev.x + curr.x) / 2;
    linePath += ` C ${cpx} ${prev.y}, ${cpx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  const areaPath = linePath + ` L ${pts[pts.length - 1].x} ${height} L ${pts[0].x} ${height} Z`;
  return (
    <Svg width={CW} height={height} viewBox={`0 0 ${CW} ${height}`}>
      <Defs>
        <SvgGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="0.18" />
          <Stop offset="0.7" stopColor={color} stopOpacity="0.04" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </SvgGradient>
      </Defs>
      <Path d={areaPath} fill={`url(#${gradientId})`} />
      <Path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      {showDots && pts.map((p, i) => vals[i] > 0 && <Circle key={i} cx={p.x} cy={p.y} r={2.5} fill={color} />)}
      {vals[vals.length - 1] > 0 && (
        <SvgText x={pts[pts.length - 1].x + (isRTL ? 2 : -2)} y={pts[pts.length - 1].y - 8} fontSize={10} fill={color} textAnchor={isRTL ? 'start' : 'end'} fontFamily={getFont('bold', isRTL)}>
          {vals[vals.length - 1]}
        </SvgText>
      )}
    </Svg>
  );
}

function SvgBarChart({ data, color, secondaryData, secondaryColor, height = 80 }) {
  const { t, isRTL } = useTranslation();
  const { width } = useWindowDimensions();
  const CW = width - SPACING[4] * 2 - SPACING[5] * 2;
  const vals1 = data.map(d => n(d.value));
  const vals2 = secondaryData ? secondaryData.map(d => n(d.value)) : [];
  if (![...vals1, ...vals2].some(v => v > 0)) return (
    <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{t('stats.charts.noData')}</Text>
    </View>
  );
  const max = Math.max(...vals1, ...vals2, 1);
  const count = data.length;
  const hasSecondary = !!secondaryData;
  const totalBarW = Math.max(Math.floor((CW / count) * 0.72), hasSecondary ? 6 : 7);
  const singleW = hasSecondary ? Math.floor(totalBarW / 2) - 1 : totalBarW;
  const gap = CW / count;
  return (
    <Svg width={CW} height={height + 2} viewBox={`0 0 ${CW} ${height + 2}`}>
      <Defs>
        <SvgGradient id="bg1" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="1" />
          <Stop offset="1" stopColor={color} stopOpacity="0.6" />
        </SvgGradient>
        <SvgGradient id="bg2" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={secondaryColor || COLORS.secondary[500]} stopOpacity="1" />
          <Stop offset="1" stopColor={secondaryColor || COLORS.secondary[500]} stopOpacity="0.6" />
        </SvgGradient>
      </Defs>
      {vals1.map((v, i) => {
        const barH = Math.max((v / max) * height, v > 0 ? 3 : 1);
        const slot = isRTL ? count - 1 - i : i;
        const x = slot * gap + gap / 2 - totalBarW / 2;
        const y = height - barH;
        const v2 = vals2[i] ?? 0;
        const barH2 = Math.max((v2 / max) * height, v2 > 0 ? 3 : 1);
        const y2 = height - barH2;
        return (
          <G key={i}>
            <Rect x={x} y={y} width={singleW} height={barH} rx={3} fill={v > 0 ? 'url(#bg1)' : UI.border} />
            {hasSecondary && <Rect x={x + singleW + 2} y={y2} width={singleW} height={barH2} rx={3} fill={v2 > 0 ? 'url(#bg2)' : UI.border} />}
          </G>
        );
      })}
      <Line x1={0} y1={height} x2={CW} y2={height} stroke={UI.textFaint} strokeWidth={1} />
    </Svg>
  );
}

function RadialRingChart({ pct, size = 92, strokeWidth = 7, color, trackColor, subLabel }) {
  const { isRTL } = useTranslation();
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const arcDeg = useJsArc(-30 + (Math.min(pct, 100) / 100) * 300, 300, 1000);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Path d={circleArcPath(cx, cy, r, -30, 270)} fill="none" stroke={trackColor || UI.textFaint} strokeWidth={strokeWidth} strokeLinecap="round" />
        <Path d={circleArcPath(cx, cy, r, -30, arcDeg)} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ fontSize: 15, fontFamily: getFont('black', isRTL), color: color }}>{Math.round(pct)}%</Text>
        {subLabel && <Text style={{ fontSize: 10.5, lineHeight: 15, fontFamily: getFont('semiBold', isRTL), color: L.textMuted, textAlign: 'center', maxWidth: size - strokeWidth * 2 - 12 }} numberOfLines={2}>{subLabel}</Text>}
      </View>
    </View>
  );
}

function SpiderChart({ data, size = 170 }) {
  const { isRTL } = useTranslation();
  if (!data || data.length < 3) return null;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.36;
  const ns = data.length;
  const getPoint = (i, radius) => {
    const angle = (i / ns) * 2 * Math.PI - Math.PI / 2;
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  };
  const maxVal = Math.max(...data.map(d => d.value), 1);
  const levels = [0.25, 0.5, 0.75, 1];
  const outerPts = data.map((_, i) => getPoint(i, r));
  const dataPts  = data.map((d, i) => getPoint(i, r * (d.value / maxVal)));
  const outerPoly = outerPts.map(p => `${p.x},${p.y}`).join(' ');
  const dataPoly  = dataPts.map(p => `${p.x},${p.y}`).join(' ');
  return (
    <View style={{ width: size, height: size }}>
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Defs>
        <SvgGradient id="spiderFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={COLORS.primary[500]} stopOpacity="0.25" />
          <Stop offset="1" stopColor={COLORS.primary[400]} stopOpacity="0.10" />
        </SvgGradient>
      </Defs>
      {levels.map((lvl, li) => {
        const pts = data.map((_, i) => getPoint(i, r * lvl));
        return <Polygon key={li} points={pts.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke={UI.textFaint} strokeWidth={0.8} />;
      })}
      {outerPts.map((p, i) => <Line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={UI.textFaint} strokeWidth={0.8} />)}
      <Polygon points={dataPoly} fill="url(#spiderFill)" stroke={COLORS.primary[500]} strokeWidth={1.5} />
      {dataPts.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={3} fill={COLORS.primary[500]} />)}
    </Svg>
      {outerPts.map((p, i) => {
        const angle = (i / ns) * 2 * Math.PI - Math.PI / 2;
        const lx = cx + (r + 16) * Math.cos(angle);
        const ly = cy + (r + 16) * Math.sin(angle);
        return (
          <Text key={i} numberOfLines={1} style={{ position: 'absolute', left: lx - 40, top: ly - 9, width: 80, textAlign: 'center', fontSize: 10.5, lineHeight: 18, color: L.textSub, fontFamily: getFont('medium', isRTL) }}>
            {data[i].label}
          </Text>
        );
      })}
    </View>
  );
}

function DonutChart({ segments, size = 120, strokeWidth = 14, centerLabel, centerSub }) {
  const { isRTL } = useTranslation();
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = segments.reduce((s, seg) => s + seg.value, 0) || 1;
  let offset = 0;
  const arcs = segments.map(seg => {
    const pct = seg.value / total;
    const dash = pct * circumference;
    const gap = circumference - dash;
    const rotation = (offset / total) * 360 - 90;
    offset += seg.value;
    return { ...seg, dash, gap, rotation };
  });
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={cx} cy={cy} r={r} fill="none" stroke={UI.textFaint} strokeWidth={strokeWidth} />
        {arcs.map((arc, i) => (
          <Circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={arc.color} strokeWidth={strokeWidth}
            strokeDasharray={`${arc.dash} ${arc.gap}`} strokeDashoffset={0} strokeLinecap="butt"
            transform={`rotate(${arc.rotation}, ${cx}, ${cy})`} />
        ))}
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        {centerLabel && <Text style={{ fontSize: 15, fontFamily: getFont('black', isRTL), color: L.text }}>{centerLabel}</Text>}
        {centerSub && <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted, textAlign: 'center' }}>{centerSub}</Text>}
      </View>
    </View>
  );
}

function HeroBanner({ overview, live }) {
  const { t, isRTL } = useTranslation();
  const { user, workout, weeklySummary } = overview;
  const pct = Math.min(n(workout?.complianceRate), 100);
  const arcDeg = useJsArc(-30 + (pct / 100) * 300, 400, 1200);
  const RING_R = 34; const RING_CX = 44; const RING_CY = 44; const RING_SIZE = 88;

  const pulseScale = useSharedValue(1);
  useEffect(() => {
    pulseScale.value = withRepeat(withSequence(withTiming(1.8, { duration: 1100 }), withTiming(1, { duration: 1100 })), -1, true);
  }, []);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: interpolate(pulseScale.value, [1, 1.8], [0.5, 0]),
  }));

  const pills = [
    { icon: Dumbbell,     val: weeklySummary?.workouts ?? 0, label: t('stats.hero.weeklyWorkouts') },
    { icon: Utensils,     val: weeklySummary?.meals    ?? 0, label: t('stats.hero.weeklyMeals')    },
    { icon: Trophy,       val: workout?.personalRecords ?? 0, label: t('stats.hero.personalRecords')},
    { icon: CheckCircle2, val: weeklySummary?.weeklyReportSubmitted ? t('stats.hero.submitted') : t('stats.hero.notSubmitted'), label: t('stats.hero.weeklyReport') },
  ];

  return (
    <Reanimated.View entering={FadeInDown.duration(500)}>
      <BrandHeaderSurface
        style={{
          borderRadius: RADIUS['2xl'], overflow: 'hidden', padding: SPACING[5],
          borderWidth: 1.5,
          borderColor: withAlpha(UI.onHeader, 0.38),
          ...SHADOWS.tint(COLORS.primary[900]),
        }}>
        <View style={{ position: 'absolute', width: 220, height: 220, borderRadius: RADIUS.full, top: -90, end: -50, backgroundColor: withAlpha(UI.onHeader, 0.05) }} />
        <View style={{ position: 'absolute', width: 130, height: 130, borderRadius: RADIUS.full, bottom: -55, start: -35, backgroundColor: withAlpha(UI.onHeader, 0.03) }} />

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING[5] }}>
          <View style={{ flex: 1, paddingEnd: SPACING[3] }}>
            {/* Only while the numbers come from the server, not for a saved copy. */}
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 7, marginBottom: SPACING[2], opacity: live ? 1 : 0 }}>
              <View style={{ position: 'relative', width: 8, height: 8 }}>
                <Reanimated.View style={[pulseStyle, { position: 'absolute', width: 14, height: 14, borderRadius: RADIUS.full, backgroundColor: COLORS.success, top: -3, start: -3 }]} />
                <View style={{ width: 8, height: 8, borderRadius: RADIUS.full, backgroundColor: COLORS.success }} />
              </View>
              <Text style={{ fontSize: 10.5, fontFamily: getFont('semiBold', isRTL), color: withAlpha(UI.onHeader, 0.8), textTransform: 'uppercase', letterSpacing: isRTL ? 0 : 1.8 }}>
                {t('stats.liveLabel')}
              </Text>
            </View>

            <Text style={{ fontSize: 24, fontFamily: getFont('black', isRTL), color: UI.onHeader, lineHeight: 38, marginBottom: SPACING[2], textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
              {user?.name || t('stats.profile.user')}
            </Text>

            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, flexWrap: 'wrap', marginBottom: SPACING[2] }}>
              <View style={[styles.heroBadge, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Shield size={10} color={COLORS.primary[200]} strokeWidth={2} />
                <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: UI.onHeader }}>
                  {t(`membership.${user?.membership || 'basic'}`)}
                </Text>
              </View>
              <View style={[styles.heroBadge, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <Star size={10} color={UI.warning} strokeWidth={2} fill={UI.warning} />
                <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: UI.onHeader }}>
                  {user?.points} {t('stats.hero.points')}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5 }}>
              <User size={10} color={withAlpha(UI.onHeader, 0.4)} strokeWidth={2} />
              <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: withAlpha(UI.onHeader, 0.8), textAlign: isRTL ? 'right' : 'left' }}>
                {t('stats.hero.coachLabel')}: {user?.coach?.name}
              </Text>
            </View>
          </View>

          <View style={{ width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
              <Defs>
                <SvgGradient id="heroRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={COLORS.primary[100]} stopOpacity="1" />
                  <Stop offset="1" stopColor={COLORS.secondary[300]} stopOpacity="1" />
                </SvgGradient>
              </Defs>
              <Path d={circleArcPath(RING_CX, RING_CY, RING_R, -30, 270)} fill="none" stroke={withAlpha(UI.onHeader, 0.15)} strokeWidth={7} strokeLinecap="round" />
              <Path d={circleArcPath(RING_CX, RING_CY, RING_R, -30, arcDeg)} fill="none" stroke="url(#heroRingGrad)" strokeWidth={7} strokeLinecap="round" />
            </Svg>
            <View style={{ position: 'absolute', alignItems: 'center' }}>
              <Text style={{ fontSize: 17, fontFamily: getFont('black', isRTL), color: UI.onHeader }}>{pct}%</Text>
              <Text style={{ fontSize: 10, fontFamily: getFont('semiBold', isRTL), color: withAlpha(UI.onHeader, 0.8), textAlign: 'center' }}>
                {t('stats.hero.compliance')}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6 }}>
          {pills.map((p, i) => (
            <Reanimated.View key={i} entering={FadeInDown.delay(150 + i * 55).duration(320)} style={styles.heroPill}>
              <p.icon size={12} color={withAlpha(UI.onHeader, 0.65)} strokeWidth={2} />
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: UI.onHeader }}>{String(p.val)}</Text>
                <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: withAlpha(UI.onHeader, 0.8), textAlign: 'center' }}>{p.label}</Text>
              </View>
            </Reanimated.View>
          ))}
        </View>
      </BrandHeaderSurface>
    </Reanimated.View>
  );
}

function QuickStatRow({ overview }) {
  const { t, isRTL } = useTranslation();
  const stats = [
    { icon: Dumbbell, val: overview.workout?.totalSessions || 0,         label: t('stats.kpi.totalSessions'),   color: UI.primaryFg,           bg: COLORS.primary[50]   },
    { icon: Trophy,   val: overview.workout?.personalRecords || 0,        label: t('stats.kpi.personalRecords'), color: UI.warningInk,      bg: UI.warningSoft },
    { icon: Target,   val: `${overview.workout?.complianceRate || 0}%`,   label: t('stats.kpi.compliance'),      color: COLORS.success, bg: UI.successSoft },
    { icon: Zap,      val: `${formatNumber(n(overview.workout?.totalVolume))}`, label: t('common.kg'),              color: COLORS.secondary[500],           bg: COLORS.secondary[50]   },
  ];
  return (
    <Reanimated.View entering={FadeInDown.delay(120).duration(400)} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
      {stats.map((s, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, ...softStyle(true, { size: 'sm', radius: RADIUS.xl }) }}>
          <View style={{ width: 30, height: 30, backgroundColor: s.bg, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}>
            <s.icon size={14} color={s.color} strokeWidth={2} />
          </View>
          <Text style={{ fontSize: 14, fontFamily: getFont('black', isRTL), color: s.color, lineHeight: 22 }}>{String(s.val)}</Text>
          <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted, textAlign: 'center', marginTop: 2 }}>{s.label}</Text>
        </View>
      ))}
    </Reanimated.View>
  );
}

function StreakBanner({ overview, delay }) {
  const { t, isRTL } = useTranslation();
  const workouts = n(overview.weeklySummary?.workouts);
  const total    = n(overview.workout?.totalSessions);

  const flameScale = useSharedValue(1);
  useEffect(() => {
    flameScale.value = withRepeat(withSequence(withTiming(1.14, { duration: 850 }), withTiming(1, { duration: 850 })), -1, true);
  }, []);
  const flameStyle = useAnimatedStyle(() => ({ transform: [{ scale: flameScale.value }] }));

  return (
    <Reanimated.View entering={FadeInDown.delay(delay).duration(400)}>
      <LinearGradient
        colors={[COLORS.primary[50], UI.warningSoft, UI.warningSoft]}
        start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ padding: SPACING[4], ...softStyle(true, { bg: UI.warningSoft, size: 'md', radius: RADIUS['2xl'] }) }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3] }}>
            <Reanimated.View style={flameStyle}>
            <View style={{ width: 44, height: 44, backgroundColor: UI.warningSoft, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
                <Flame size={22} color={UI.warning} strokeWidth={2} />
              </View>
            </Reanimated.View>
            <View>
              <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: UI.warningInk }}>{t('stats.streak.thisWeek')}</Text>
              <Text style={{ fontSize: 26, fontFamily: getFont('black', isRTL), color: UI.warningInk, lineHeight: 41 }}>
                {workouts} <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: UI.warningInk }}>{t('stats.streak.sessions')}</Text>
              </Text>
            </View>
          </View>
          <View style={{ alignItems: isRTL ? 'flex-start' : 'flex-end' }}>
            <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: UI.warningInk }}>{t('stats.streak.allTime')}</Text>
            <Text style={{ fontSize: 30, fontFamily: getFont('black', isRTL), color: COLORS.primary.ink, lineHeight: 47 }}>{total}</Text>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
              <Award size={10} color={L.textMuted} strokeWidth={2} />
              <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{t('stats.streak.totalSessions')}</Text>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 4, marginTop: SPACING[3] }}>
          {[...Array(7)].map((_, i) => (
            <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < workouts ? UI.warning : UI.warningLine }} />
          ))}
        </View>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', marginTop: 4 }}>
          <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: UI.warningInk }}>{t('stats.streak.weekStart')}</Text>
          <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: UI.warningInk }}>{t('stats.streak.weekEnd')}</Text>
        </View>
      </LinearGradient>
    </Reanimated.View>
  );
}

function DualProgressCard({ overview, delay }) {
  const { t, isRTL } = useTranslation();
  const workoutPct   = Math.min(n(overview.workout?.complianceRate), 100);
  const nutritionPct = Math.round((n(overview.nutrition?.avgAdherence) / 5) * 100);
  const weeklyPct    = Math.min(n(overview.weeklySummary?.workouts) * 14.3, 100);

  const rings = [
    { pct: workoutPct,   color: UI.primaryFg,           trackColor: COLORS.primary[100],  label: t('stats.workout.title'),         icon: Dumbbell, sub: `${overview.workout?.totalSessions || 0} ${t('stats.kpi.totalSessions')}` },
    { pct: nutritionPct, color: COLORS.secondary[500],            trackColor: COLORS.secondary[100],  label: t('stats.nutrition.title'),        icon: Utensils, sub: `${overview.nutrition?.totalMeals || 0} ${t('stats.charts.mealLogs')}` },
    { pct: weeklyPct,    color: COLORS.success,  trackColor: UI.successLine, label: t('stats.hero.weeklyWorkouts'), icon: Calendar, sub: t('stats.kpi.thisWeek') },
  ];

  return (
    <Card delay={delay}>
      <SectionLabel icon={Gauge} title={t('stats.progressRings')} subtitle={t('stats.progressRingsSub')} accent={COLORS.primary[500]} />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-around', alignItems: 'center' }}>
        {rings.map((ring, i) => (
          <View key={i} style={{ alignItems: 'center', gap: 8 }}>
            <RadialRingChart pct={ring.pct} size={88} strokeWidth={7} color={ring.color} trackColor={ring.trackColor} subLabel={ring.label} />
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4 }}>
              <ring.icon size={10} color={ring.color} strokeWidth={2} />
              <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textSub }}>{ring.sub}</Text>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

function ActivityChartCard({ exerciseData, mealData, delay }) {
  const { t, isRTL } = useTranslation();
  const totalEx    = exerciseData.reduce((s, d) => s + n(d.value), 0);
  const totalMeals = mealData.reduce((s, d) => s + n(d.value), 0);
  const peakEx     = exerciseData.length ? Math.max(...exerciseData.map(d => n(d.value))) : 0;
  const [mode, setMode] = useState('bar');

  return (
    <Card delay={delay}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: SPACING[3] }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <View style={{ width: 36, height: 36, backgroundColor: COLORS.primary[50], borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' }}>
            <TrendingUp size={16} color={UI.primaryFg} strokeWidth={2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: L.text, textAlign: isRTL ? 'right' : 'left' }}>{t('stats.charts.activityTrends')}</Text>
            <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textMuted, textAlign: isRTL ? 'right' : 'left' }}>{t('stats.charts.activityTrendsSub')}</Text>
          </View>
        </View>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 4 }}>
          {['bar', 'area'].map(m => (
            <TouchableOpacity key={m} onPress={() => setMode(m)} accessibilityRole="button" accessibilityState={{ selected: mode === m }} hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }} style={{ paddingHorizontal: 12, paddingVertical: 6, ...(mode === m ? { borderRadius: RADIUS.full, backgroundColor: COLORS.primary[500], borderWidth: 1, borderColor: COLORS.primary[500] } : softStyle(true, { size: 'sm', radius: RADIUS.full })) }}>
              <Text style={{ fontSize: 10.5, fontFamily: getFont('semiBold', isRTL), color: mode === m ? UI.onPrimary : L.textMuted }}>{t(`stats.charts.mode_${m}`)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, marginBottom: SPACING[4] }}>
        <Pill value={totalEx}    label={t('stats.charts.exerciseVolume')} color={UI.primaryFg} />
        <Pill value={totalMeals} label={t('stats.charts.mealLogs')}       color={COLORS.secondary[500]} />
        <Pill value={peakEx}     label={t('stats.charts.peakDay')}         color={COLORS.success} />
      </View>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 14, marginBottom: 12 }}>
        {[{ c: COLORS.primary[500], l: t('stats.charts.exerciseVolume') }, { c: COLORS.secondary[500], l: t('stats.charts.mealLogs') }].map((leg, i) => (
          <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 16, height: 3, borderRadius: 2, backgroundColor: leg.c }} />
            <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{leg.l}</Text>
          </View>
        ))}
      </View>
      {mode === 'bar'
        ? <SvgBarChart data={exerciseData} color={UI.primaryFg} secondaryData={mealData} secondaryColor={COLORS.secondary[500]} height={90} />
        : <SvgAreaChart data={exerciseData} color={UI.primaryFg} height={90} gradientId="actArea" />
      }
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', marginTop: 8 }}>
        {[exerciseData[0], exerciseData[Math.floor(exerciseData.length / 2)], exerciseData[exerciseData.length - 1]].filter(Boolean).map((d, i) => (
          <Text key={i} style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{formatDate(d.date, isRTL, { day: 'numeric', month: 'short' }) || String(d.date || '').slice(5)}</Text>
        ))}
      </View>
    </Card>
  );
}

function SpiderCard({ overview, delay }) {
  const { t, isRTL } = useTranslation();
  const spiderData = [
    { label: t('stats.spider.strength'),   value: Math.min(n(overview.workout?.totalVolume) / 100, 100) },
    { label: t('stats.spider.frequency'),  value: Math.min(n(overview.workout?.totalSessions) * 10, 100) },
    { label: t('stats.spider.nutrition'),  value: Math.round((n(overview.nutrition?.avgAdherence) / 5) * 100) },
    { label: t('stats.spider.records'),    value: Math.min(n(overview.workout?.personalRecords) * 20, 100) },
    { label: t('stats.spider.compliance'), value: Math.min(n(overview.workout?.complianceRate), 100) },
  ];
  return (
    <Card delay={delay}>
      <SectionLabel icon={Crosshair} title={t('stats.spider.title')} subtitle={t('stats.spider.sub')} accent={COLORS.primary[500]} />
      <View style={{ alignItems: 'center' }}>
        <SpiderChart data={spiderData} size={170} />
      </View>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, marginTop: SPACING[3] }}>
        {spiderData.map((d, i) => (
          <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: COLORS.primary[50], borderRadius: RADIUS.full }}>
            <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: COLORS.primary[500] }} />
            <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textSub }}>{d.label}</Text>
            <Text style={{ fontSize: 10.5, fontFamily: getFont('bold', isRTL), color: COLORS.primary.ink }}>{Math.round(d.value)}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function WorkoutStatsCard({ workout, delay }) {
  const { t, isRTL } = useTranslation();
  const rows = [
    { label: t('stats.workout.totalSessions'),   val: workout.totalSessions,                           color: UI.primaryFg,           icon: Calendar },
    { label: t('stats.workout.totalVolume'),     val: `${formatNumber(n(workout.totalVolume))} ${t('common.kg')}`, color: COLORS.primary.ink,           icon: Weight },
    { label: t('stats.workout.avgVolume'),       val: `${workout.avgVolumePerSession} ${t('common.kg')}`,             color: COLORS.secondary[500],           icon: BarChart3 },
    { label: t('stats.workout.personalRecords'), val: workout.personalRecords,                          color: UI.warningInk,      icon: Trophy },
    { label: t('stats.workout.compliance'),      val: `${workout.complianceRate}%`,                    color: COLORS.success, icon: CheckCircle2 },
  ];
  return (
    <Card delay={delay}>
      <SectionLabel icon={Dumbbell} title={t('stats.workout.title')} subtitle={t('stats.workout.subtitle')} accent={COLORS.primary[500]} />
      {rows.map((row, i) => (
        <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, paddingVertical: SPACING[3], borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: L.borderSub }}>
          <View style={{ width: 28, height: 28, backgroundColor: withAlpha(row.color, 0.12), borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' }}>
            <row.icon size={13} color={row.color} strokeWidth={2} />
          </View>
          <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: L.textSub, flex: 1, textAlign: isRTL ? 'right' : 'left' }}>{row.label}</Text>
          <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: row.color }}>{String(row.val)}</Text>
        </View>
      ))}
    </Card>
  );
}

function DonutNutritionCard({ nutrition, delay }) {
  const { t, isRTL } = useTranslation();
  const total      = n(nutrition?.totalMeals) || 1;
  const perfect    = n(nutrition?.perfectDays);
  const adherence  = Math.round((n(nutrition?.avgAdherence) / 5) * 100);
  const starsFull  = Math.floor(n(nutrition?.avgAdherence));

  const segments = [
    { label: t('stats.nutrition.perfectDays'),            value: perfect,                  color: COLORS.success },
    { label: t('stats.nutrition.goodDays'),  value: Math.max(total - perfect, 0), color: UI.primaryFg },
  ];

  const barAnim = useSharedValue(0);
  useEffect(() => {
    barAnim.value = withDelay(350, withTiming(adherence / 100, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [adherence]);
  const barStyle = useAnimatedStyle(() => ({ width: `${barAnim.value * 100}%` }));

  return (
    <Card delay={delay}>
      <SectionLabel icon={Utensils} title={t('stats.nutrition.title')} subtitle={t('stats.nutrition.subtitle')} accent={COLORS.secondary[500]} />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[4] }}>
        <DonutChart segments={segments} size={118} strokeWidth={13} centerLabel={`${adherence}%`} centerSub={t('stats.nutrition.adherence')} />
        <View style={{ flex: 1, gap: 10 }}>
          {[
            { label: t('stats.nutrition.totalMeals'),   val: nutrition?.totalMeals,                     color: UI.primaryFg },
            { label: t('stats.nutrition.perfectDays'),  val: nutrition?.perfectDays,                    color: COLORS.success },
            { label: t('stats.nutrition.avgAdherence'), val: `${n(nutrition?.avgAdherence).toFixed(1)}/5`, color: COLORS.secondary[500] },
          ].map((row, i) => (
            <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textSub, textAlign: isRTL ? 'right' : 'left' }}>{row.label}</Text>
              <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: row.color }}>{String(row.val)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 3 }}>
            {[1,2,3,4,5].map(s => (
              <Star key={s} size={13} color={s <= starsFull ? UI.warning : UI.textFaint} fill={s <= starsFull ? UI.warning : 'transparent'} strokeWidth={1.5} />
            ))}
          </View>
        </View>
      </View>

      <View style={{ marginTop: SPACING[4], gap: 8 }}>
        {segments.map((seg, i) => (
          <View key={i}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', marginBottom: 5 }}>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: seg.color }} />
                <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textSub }}>{seg.label}</Text>
              </View>
              <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: seg.color }}>{seg.value}</Text>
            </View>
            <View style={{ height: 5, backgroundColor: L.muted, borderRadius: 3, overflow: 'hidden' }}>
              <View style={{ height: '100%', width: `${(seg.value / total) * 100}%`, backgroundColor: seg.color, borderRadius: 3 }} />
            </View>
          </View>
        ))}
      </View>

      <View style={{ marginTop: SPACING[3] }}>
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', marginBottom: 5 }}>
          <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{t('stats.nutrition.adherenceLabel')}</Text>
          <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: L.textMuted }}>{adherence}%</Text>
        </View>
        <View style={{ height: 6, backgroundColor: COLORS.secondary[100], borderRadius: 3, overflow: 'hidden' }}>
          <Reanimated.View style={[{ height: '100%', borderRadius: 3, backgroundColor: COLORS.secondary[500] }, barStyle]} />
        </View>
      </View>
    </Card>
  );
}

function WeightChartCard({ weightData, measurements, delay }) {
  const { t, isRTL } = useTranslation();
  const change = measurements?.changes?.weight;
  const vals   = weightData.map(d => n(d.value));
  const avg    = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : 0;
  const isLoss = (change ?? 0) <= 0;
  return (
    <Card delay={delay}>
      <SectionLabel
        icon={Activity}
        title={t('stats.weight.title')}
        subtitle={t('stats.weight.subtitle')}
        accent={COLORS.success}
        right={
          change != null && (
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: isLoss ? UI.successSoft : UI.dangerSoft, borderRadius: RADIUS.full }}>
              {isLoss ? <ArrowDown size={11} color={COLORS.success} strokeWidth={2.5} /> : <ArrowUp size={11} color={COLORS.destructive} strokeWidth={2.5} />}
              <Text style={{ fontSize: 11, fontFamily: getFont('bold', isRTL), color: isLoss ? COLORS.success : COLORS.destructive }}>{Math.abs(change)} {t('common.kg')}</Text>
            </View>
          )
        }
      />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, marginBottom: SPACING[4] }}>
        <Pill value={`${measurements?.latest?.weight ?? '-'} ${t('common.kg')}`} label={t('stats.weight.current')} color={COLORS.success} />
        <Pill value={`${avg} ${t('common.kg')}`}                                  label={t('stats.weight.avg')}     color={UI.primaryFg} />
        {change != null && <Pill value={`${change > 0 ? '+' : ''}${change} ${t('common.kg')}`} label={t('stats.weight.change')} color={isLoss ? COLORS.success : COLORS.destructive} />}
      </View>
      <SvgAreaChart data={weightData} color={COLORS.success} height={100} gradientId="wgtArea" />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', marginTop: 8 }}>
        {[weightData[0], weightData[weightData.length - 1]].filter(Boolean).map((d, i) => (
          <Text key={i} style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{formatDate(d.date, isRTL, { day: 'numeric', month: 'short' }) || String(d.date || '').slice(5)}</Text>
        ))}
      </View>
    </Card>
  );
}

function HeatmapCard({ data, delay }) {
  const { t, isRTL } = useTranslation();
  const { width } = useWindowDimensions();
  const total       = data.reduce((s, d) => s + n(d.value), 0);
  const peak        = data.length ? Math.max(...data.map(d => n(d.value))) : 0;
  const activeDays  = data.filter(d => n(d.value) > 0).length;
  const consistency = data.length ? Math.round((activeDays / data.length) * 100) : 0;
  const shades      = [UI.soft, COLORS.primary[100], COLORS.primary[200], COLORS.primary[400], COLORS.primary[600]];
  const textColors  = [L.textMuted, COLORS.primary.ink, COLORS.primary.ink, UI.onPrimary, UI.onPrimary];
  const cellSize    = Math.max(8, Math.floor((width - SPACING[4] * 2 - SPACING[5] * 2 - 12 * 4) / 13));

  return (
    <Card delay={delay}>
      <SectionLabel icon={BarChart2} title={t('stats.charts.exerciseVolume')} subtitle={t('stats.charts.exerciseVolumeSub')} accent={COLORS.primary[500]} />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, marginBottom: SPACING[4] }}>
        <Pill value={total}             label={t('stats.charts.totalSessions')} color={UI.primaryFg} />
        <Pill value={peak}              label={t('stats.charts.peakDay')}       color={COLORS.success} />
        <Pill value={`${consistency}%`} label={t('stats.charts.consistency')}  color={COLORS.secondary[500]} />
      </View>
      <Text style={{ fontSize: 10.5, fontFamily: getFont('semiBold', isRTL), color: L.textMuted, textTransform: 'uppercase', letterSpacing: isRTL ? 0 : 1.2, marginBottom: SPACING[2] }}>
        {t('stats.charts.last13Days')}
      </Text>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 4 }}>
        {data.map((d, i) => {
          const v   = n(d.value);
          const lvl = v === 0 ? 0 : v < 5 ? 1 : v < 10 ? 2 : v < 14 ? 3 : 4;
          return (
            <Reanimated.View key={i} entering={ZoomIn.delay(i * 30).duration(200)}>
              <View style={{ width: cellSize, height: cellSize, borderRadius: RADIUS.xs, backgroundColor: shades[lvl], alignItems: 'center', justifyContent: 'center', borderWidth: lvl > 0 ? 1 : 0, borderColor: `${COLORS.primary[300]}40` }}>
                {v > 0 && <Text style={{ fontSize: 10.5, fontFamily: getFont('bold', isRTL), color: textColors[lvl] }}>{v}</Text>}
              </View>
              <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted, textAlign: 'center', marginTop: 2 }}>
                {String(d.date || '').slice(8)}
              </Text>
            </Reanimated.View>
          );
        })}
      </View>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: isRTL ? 'flex-start' : 'flex-end', gap: 4, marginTop: SPACING[3] }}>
        <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted, marginEnd: 2 }}>{t('stats.charts.less')}</Text>
        {shades.map((c, i) => <View key={i} style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: c, borderWidth: i > 0 ? 1 : 0, borderColor: `${COLORS.primary[300]}30` }} />)}
        <Text style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted, marginStart: 2 }}>{t('stats.charts.more')}</Text>
      </View>
    </Card>
  );
}

function MealChartCard({ mealData, delay }) {
  const { t, isRTL } = useTranslation();
  const total = mealData.reduce((s, d) => s + n(d.value), 0);
  const avg   = mealData.length ? (total / mealData.length).toFixed(1) : '0.0';
  const peak  = mealData.length ? Math.max(...mealData.map(d => n(d.value))) : 0;
  return (
    <Card delay={delay}>
      <SectionLabel icon={Utensils} title={t('stats.charts.mealLogsTitle')} subtitle={t('stats.charts.mealLogsSub')} accent={COLORS.secondary[500]} />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, marginBottom: SPACING[4] }}>
        <Pill value={total} label={t('stats.charts.total')}    color={COLORS.secondary[500]} />
        <Pill value={avg}   label={t('stats.charts.dailyAvg')} color={UI.primaryFg} />
        <Pill value={peak}  label={t('stats.charts.peak')}     color={COLORS.success} />
      </View>
      <SvgAreaChart data={mealData} color={COLORS.secondary[500]} height={85} gradientId="mealArea" />
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', marginTop: 8 }}>
        {[mealData[0], mealData[mealData.length - 1]].filter(Boolean).map((d, i) => (
          <Text key={i} style={{ fontSize: 10.5, fontFamily: getFont('medium', isRTL), color: L.textMuted }}>{formatDate(d.date, isRTL, { day: 'numeric', month: 'short' }) || String(d.date || '').slice(5)}</Text>
        ))}
      </View>
    </Card>
  );
}

function RecentWorkoutsCard({ data, delay }) {
  const { t, isRTL } = useTranslation();
  const maxVol  = Math.max(...data.map(d => n(d.totalVolume)), 1);
  const palette = [COLORS.primary[500], UI.catPurple, COLORS.secondary[500], UI.catPink, COLORS.primary[400]];
  const prCount = data.filter(d => d.isPersonalRecord).length;

  const bw0 = useSharedValue(0); const bw1 = useSharedValue(0); const bw2 = useSharedValue(0);
  const bw3 = useSharedValue(0); const bw4 = useSharedValue(0);
  const barWidths = [bw0, bw1, bw2, bw3, bw4];
  const bs0 = useAnimatedStyle(() => ({ width: `${bw0.value}%` }));
  const bs1 = useAnimatedStyle(() => ({ width: `${bw1.value}%` }));
  const bs2 = useAnimatedStyle(() => ({ width: `${bw2.value}%` }));
  const bs3 = useAnimatedStyle(() => ({ width: `${bw3.value}%` }));
  const bs4 = useAnimatedStyle(() => ({ width: `${bw4.value}%` }));
  const barStyles = [bs0, bs1, bs2, bs3, bs4];

  useEffect(() => {
    data.slice(0, 5).forEach((d, i) => {
      barWidths[i].value = withDelay(200 + i * 90, withTiming((n(d.totalVolume) / maxVol) * 100, { duration: 700, easing: Easing.out(Easing.cubic) }));
    });
  }, []);

  const fmtDate = useCallback((d) => {
    try { return formatDate(d, isRTL, { month: 'short', day: 'numeric' }); }
    catch { return d; }
  }, [isRTL]);

  return (
    <Card delay={delay}>
      <SectionLabel
        icon={Trophy}
        title={t('stats.workout.recentTitle')}
        subtitle={t('stats.workout.recentSub')}
        accent={UI.warningInk}
        right={
          <View style={{ alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.lg, backgroundColor: UI.warningSoft, borderWidth: 1, borderColor: UI.warningLine }}>
            <Text style={{ fontSize: 18, fontFamily: getFont('black', isRTL), color: UI.warningInk }}>{prCount}</Text>
            <Text style={{ fontSize: 10.5, fontFamily: getFont('semiBold', isRTL), color: UI.warningInk, textTransform: 'uppercase', letterSpacing: isRTL ? 0 : 0.5 }}>PRs</Text>
          </View>
        }
      />
      <View style={{ gap: SPACING[4] }}>
        {data.slice(0, 5).map((d, i) => (
          <View key={i}>
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[2], flex: 1, minWidth: 0 }}>
                <View style={{ width: 24, height: 24, borderRadius: RADIUS.full, backgroundColor: palette[i] || COLORS.primary[500], alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Text style={{ fontSize: 10.5, fontFamily: getFont('black', isRTL), color: UI.onPrimary }}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: L.textSub, lineHeight: 21, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>{d.exerciseName}</Text>
                  <Text style={{ fontSize: 11, fontFamily: getFont('medium', isRTL), color: L.textMuted, textAlign: isRTL ? 'right' : 'left' }}>{fmtDate(d.date)}</Text>
                </View>
              </View>
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, flexShrink: 0, [isRTL ? 'marginRight' : 'marginLeft']: 8 }}>
                {d.isPersonalRecord && (
                  <View style={{ paddingHorizontal: 6, paddingVertical: 3, borderRadius: RADIUS.sm, backgroundColor: UI.warningSoft, borderWidth: 1, borderColor: UI.warningLine }}>
                    <Text style={{ fontSize: 10.5, fontFamily: getFont('black', isRTL), color: UI.warningInk, textTransform: 'uppercase', letterSpacing: isRTL ? 0 : 0.5 }}>PR</Text>
                  </View>
                )}
                <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: palette[i] || COLORS.primary[500] }}>{formatNumber(n(d.totalVolume))} {t('common.kg')}</Text>
              </View>
            </View>
            <View style={{ height: 5, backgroundColor: L.muted, borderRadius: 3, overflow: 'hidden' }}>
              <Reanimated.View style={[{ height: '100%', borderRadius: 3, backgroundColor: palette[i] || COLORS.primary[500] }, barStyles[i]]} />
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

function PlansCard({ user, measurements, delay }) {
  const { t, isRTL } = useTranslation();
  return (
    <Card delay={delay}>
      <SectionLabel icon={Target} title={t('stats.plans.title')} subtitle={t('stats.plans.subtitle')} accent={COLORS.secondary[500]} />
      <View style={{ gap: SPACING[2], marginBottom: SPACING[4] }}>
        {[
          { icon: Dumbbell, label: t('stats.plans.exercisePlan'), val: user?.activeExercisePlan?.name, color: UI.primaryFg, bg: COLORS.primary[50], border: COLORS.primary[100] },
          { icon: Utensils, label: t('stats.plans.mealPlan'),     val: user?.activeMealPlan?.name,     color: COLORS.secondary[500], bg: COLORS.secondary[50], border: COLORS.secondary[100] },
        ].map((item, i) => (
          <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACING[3], padding: SPACING[3], backgroundColor: item.bg, borderRadius: RADIUS.xl }}>
            <View style={{ width: 34, height: 34, ...softStyle(true, { size: 'sm', radius: RADIUS.lg }), alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <item.icon size={15} color={item.color} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 10.5, fontFamily: getFont('semiBold', isRTL), color: L.textMuted, textTransform: 'uppercase', letterSpacing: isRTL ? 0 : 0.8, textAlign: isRTL ? 'right' : 'left' }}>{item.label}</Text>
              <Text style={{ fontSize: 13, fontFamily: getFont('semiBold', isRTL), color: L.text, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>{item.val || '—'}</Text>
            </View>
            <ChevronRight size={14} color={L.textMuted} strokeWidth={2} style={{ transform: [{ scaleX: isRTL ? -1 : 1 }] }} />
          </View>
        ))}
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: L.border, paddingTop: SPACING[4], gap: SPACING[1] }}>
        <Text style={{ fontSize: 11, fontFamily: getFont('semiBold', isRTL), color: L.textMuted, textTransform: 'uppercase', letterSpacing: isRTL ? 0 : 1, marginBottom: SPACING[2] }}>
          {t('stats.measurements.title')}
        </Text>
        {[
          { label: t('stats.measurements.weight'), val: measurements?.latest?.weight ? `${measurements.latest.weight} ${t('common.kg')}` : '—', color: COLORS.success },
          {
            label: t('stats.measurements.change'),
            val: measurements?.changes?.weight != null ? `${measurements.changes.weight > 0 ? '+' : ''}${measurements.changes.weight} ${t('common.kg')}` : '—',
            color: (measurements?.changes?.weight ?? 0) <= 0 ? COLORS.success : COLORS.destructive,
          },
        ].map((row, i) => (
          <View key={i} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: SPACING[3], borderBottomWidth: i === 0 ? 1 : 0, borderBottomColor: L.borderSub }}>
            <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: L.textSub }}>{row.label}</Text>
            <Text style={{ fontSize: 13, fontFamily: getFont('bold', isRTL), color: row.color }}>{row.val}</Text>
          </View>
        ))}
        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: SPACING[3] }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 5 }}>
            <Star size={13} color={UI.warning} strokeWidth={2} fill={UI.warning} />
            <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: L.textSub }}>{t('stats.plans.points')}</Text>
          </View>
          <Text style={{ fontSize: 14, fontFamily: getFont('bold', isRTL), color: UI.warningInk }}>{user?.points}</Text>
        </View>
      </View>
    </Card>
  );
}

function StatsHeader({ onRefresh, refreshing, subtitle }) {
  const { t } = useTranslation();
  return (
    <ScreenHeader
      icon={BarChart3}
      title={t('stats.title')}
      subtitle={subtitle}
      actions={<HeaderButton icon={RefreshCw} label={t('a11y.refresh')} onPress={onRefresh} disabled={refreshing} />}
    />
  );
}

export default function StatsScreen() {
  const barSpace = useBarSpace();
  const { t, isRTL } = useTranslation();
  const [overview,   setOverview]   = useState(null);
  const [timeline,   setTimeline]   = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err,        setErr]        = useState('');
  // When the numbers on screen are the copy kept on the phone because the server did not answer.
  const [savedAt,    setSavedAt]    = useState(null);
  const shownAt = useRef(null); // when the numbers on screen came from the server or the phone

  const buildTimelineFromRaw = useCallback((raw) => {
    const exMap = {}, mealMap = {};
    // A timestamp belongs to the local day it happened on; a plain "YYYY-MM-DD" is already a day.
    const localDay = v => (String(v || '').length > 10 ? dayKey(new Date(v)) : String(v || ''));
    (raw.workouts  || []).forEach(w => { const d = localDay(w.date); exMap[d]  = (exMap[d]  || 0) + 1; });
    (raw.nutrition || []).forEach(m => { const d = localDay(m.date); mealMap[d] = (mealMap[d] || 0) + 1; });
    const days = Array.from({ length: 13 }, (_, i) => {
      const dt = new Date(); dt.setDate(dt.getDate() - (12 - i));
      return dayKey(dt);
    });
    return {
      exerciseVolumeByDay: days.map(d => ({ date: d, value: exMap[d]   || 0 })),
      mealLogsByDay:       days.map(d => ({ date: d, value: mealMap[d] || 0 })),
      // Only real readings, oldest first: an empty one would pull the line down to 0.
      weightByDay: (raw.measurements || [])
        .map(m => ({ date: m.date, value: parseFloat(m.data?.weight ?? m.weight) }))
        .filter(m => Number.isFinite(m.value) && m.value > 0)
        .sort((a, b) => String(a.date).localeCompare(String(b.date))),
      // Newest first, as on the website: the server does not promise an order.
      recentWorkouts: (raw.workouts || [])
        .slice()
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.data?.created_at || '').localeCompare(String(a.data?.created_at || '')))
        .slice(0, 5)
        .map(w => ({
        exerciseName:     w.data?.exerciseName || w.exerciseName || '',
        date:             w.date,
        totalVolume:      w.data?.totalVolume  || w.totalVolume  || 0,
        isPersonalRecord: w.data?.isPersonalRecord || w.isPersonalRecord || false,
      })),
    };
  }, []);

  const loadData = useCallback(async (isRefresh = false) => {
    setErr('');
    let hasCachedData = false;
    let cachedAt = null;
    try {
      if (!isRefresh) {
        const [cachedOv, cachedTl] = await Promise.all([CacheManager.get(CACHE_KEY_OVERVIEW), CacheManager.get(CACHE_KEY_TIMELINE)]);
        cachedAt = cachedOv.cachedAt;
        if (cachedOv.data) shownAt.current = cachedOv.cachedAt;
        if (cachedOv.data) setOverview(cachedOv.data);
        if (cachedTl.data) setTimeline(cachedTl.data);
        hasCachedData = Boolean(cachedOv.data && cachedTl.data);
        if (hasCachedData) setLoading(false);
      }
      const [ovRaw, tlRaw] = await Promise.all([fetchOverview(), fetchTimeline()]);
      const ovData = { user: ovRaw.user, workout: ovRaw.overview?.workout || ovRaw.workout, nutrition: ovRaw.overview?.nutrition || ovRaw.nutrition, measurements: ovRaw.overview?.measurements || ovRaw.measurements, weeklySummary: ovRaw.weeklySummary };
      const tlData = buildTimelineFromRaw(tlRaw);
      setOverview(ovData); setTimeline(tlData); setSavedAt(null);
      shownAt.current = Date.now();
      await CacheManager.set(CACHE_KEY_OVERVIEW, ovData, CACHE_TTL);
      await CacheManager.set(CACHE_KEY_TIMELINE, tlData, CACHE_TTL);
    } catch {
      // Numbers already on screen stay, with the time they are from.
      if (hasCachedData || shownAt.current) setSavedAt(cachedAt || shownAt.current);
      else setErr(t('stats.error.loadFailed'));
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [buildTimelineFromRaw, t]);

  useEffect(() => { loadData(); }, [loadData]);
  // Back online after showing the saved copy: ask again.
  const showingSaved = useRef(false);
  useEffect(() => {
    showingSaved.current = !!savedAt;
  }, [savedAt]);
  useEffect(() => NetInfo.addEventListener(state => {
    if (showingSaved.current && state.isConnected !== false && state.isInternetReachable !== false) loadData(true);
  }), [loadData]);
  const onRefresh = useCallback(() => { setRefreshing(true); loadData(true); }, [loadData]);

  const headerSubtitle = overview?.user?.name
    ? `${overview.user.name} · ${t('stats.subtitle')}`
    : t('stats.subtitle');

  return (
    <View style={{ flex: 1, backgroundColor: L.bg }}>
      <StatsHeader onRefresh={onRefresh} refreshing={refreshing} subtitle={headerSubtitle} />

      {loading ? (
        <LoadingSkeleton />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          decelerationRate='normal'
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} />}
          contentContainerStyle={{ paddingTop: SPACING[3], paddingBottom: barSpace }}>
          <View style={{ paddingHorizontal: SPACING[4], gap: SPACING[4] }}>
            {!!err && !overview && <LoadErrorView onRetry={() => { setLoading(true); loadData(true); }} />}
            {!!err && !!overview && (
              <Reanimated.View entering={FadeInDown.duration(300)} style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING[4], backgroundColor: UI.dangerSoft, borderRadius: RADIUS['2xl'] }}>
                <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <AlertCircle size={15} color={COLORS.destructive} strokeWidth={2} />
                  <Text style={{ fontSize: 13, fontFamily: getFont('medium', isRTL), color: COLORS.destructive, flex: 1, textAlign: isRTL ? 'right' : 'left' }}>{err}</Text>
                </View>
                <TouchableOpacity onPress={() => loadData(true)}>
                  <Text style={{ fontSize: 12, fontFamily: getFont('bold', isRTL), color: COLORS.destructive, textDecorationLine: 'underline' }}>{t('stats.error.retry')}</Text>
                </TouchableOpacity>
              </Reanimated.View>
            )}

            {savedAt && overview ? (
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
                <CloudOff size={15} color={UI.warningInk} strokeWidth={2.3} />
                <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 20, fontFamily: getFont('semiBold', isRTL), color: UI.warningInk, textAlign: isRTL ? 'right' : 'left' }}>{t('stats.savedCopy', { date: formatDateTime(savedAt, isRTL) })}</Text>
              </View>
            ) : null}
            {overview && <HeroBanner overview={overview} live={!savedAt} />}
            {overview && <QuickStatRow overview={overview} />}
            {overview && <StreakBanner overview={overview} delay={80} />}
            {overview && <DualProgressCard overview={overview} delay={100} />}
            {timeline && overview && <ActivityChartCard exerciseData={timeline.exerciseVolumeByDay} mealData={timeline.mealLogsByDay} delay={120} />}
            {overview && <SpiderCard overview={overview} delay={140} />}
            {overview && <WorkoutStatsCard workout={overview.workout} delay={160} />}
            {timeline && <MealChartCard mealData={timeline.mealLogsByDay} delay={180} />}
            {overview && <DonutNutritionCard nutrition={overview.nutrition} delay={200} />}
            {timeline?.weightByDay?.length > 0 && <WeightChartCard weightData={timeline.weightByDay} measurements={overview?.measurements} delay={220} />}
            {overview && <PlansCard user={overview.user} measurements={overview?.measurements} delay={240} />}
            {timeline && <HeatmapCard data={timeline.exerciseVolumeByDay} delay={260} />}
            {timeline?.recentWorkouts?.length > 0 && <RecentWorkoutsCard data={timeline.recentWorkouts} delay={280} />}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  headerShell: {
    margin: 5,
    borderRadius: RADIUS['2xl'],
    ...SHADOWS.tint(COLORS.primary[900]),
  },
  headerInner: {
    borderRadius: RADIUS['2xl'],
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: withAlpha(UI.onHeader, 0.38),
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(UI.onHeader, 0.18),
    borderWidth: 1.3,
    borderColor: withAlpha(UI.onHeader, 0.45),
    ...SHADOWS.tint(COLORS.primary[900]),
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(UI.onHeader, 0.16),
    borderWidth: 1.3,
    borderColor: withAlpha(UI.onHeader, 0.45),
    ...SHADOWS.tint(COLORS.primary[900]),
    flexShrink: 0,
  },
  card: {
    padding: SPACING[5],
    ...softStyle(true, { size: 'md', radius: RADIUS['2xl'] }),
  },
  heroBadge: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: withAlpha(UI.onPrimary, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(UI.onPrimary, 0.2),
  },
  heroPill: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
    paddingVertical: SPACING[3],
    paddingHorizontal: 4,
    borderRadius: RADIUS.lg,
    backgroundColor: withAlpha(UI.onPrimary, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(UI.onPrimary, 0.15),
  },
}));