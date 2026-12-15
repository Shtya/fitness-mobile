import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Modal,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Reanimated, { FadeInDown, ZoomIn, useSharedValue, useAnimatedStyle, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import {
  ClipboardList,
  History,
  Plus,
  Star,
  Utensils,
  Dumbbell,
  Ruler,
  AlertCircle,
  CheckCircle2,
  Eye,
  RefreshCw,
  Bell,
  X,
  Camera,
} from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, RADIUS, SPACING, getFont } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider.jsx';
import CacheManager from '../../helpers/cacheManager';
import apiClient from '../../helpers/apiClient';
import {
  FIELD_TEXT,
  MEASURE_FIELDS,
  cleanAnswers,
  currentWeekStart,
  customFields,
  fieldOn,
  fieldRequired,
  isoDate,
  missingRequired,
  sectionOn,
  toNumber,
} from '../../helpers/weeklyReportForm';
import { CustomQuestion, ReportPhotos, SectionStack, uploadReportPhotos } from './ReportExtras';

const CACHE_TTL = 5 * 60 * 1000;
const CONFIG_CACHE_KEY = 'weekly_report_config_v1';
const HISTORY_CACHE_KEY = 'weekly_report_history_v1';

const L = {
  bg: NEU_PAGE,
  card: NEU_BG,
  border: 'rgba(100,116,139,0.16)',
  text: '#0f172a',
  textSub: '#475569',
  textMuted: '#94a3b8',
  muted: '#e2e8f0',
};

/** The server first; the saved copy only when it cannot be reached, so new questions and notes show at once. */
async function withCache(key, fetcher, ttl = CACHE_TTL) {
  try {
    const fresh = await fetcher();
    await CacheManager.set(key, fresh, ttl);
    return fresh;
  } catch (err) {
    const cached = await CacheManager.get(key);
    if (cached.data != null) return cached.data;
    throw err;
  }
}

function yn(v) {
  return v ? 'yes' : 'no';
}

function emptyDiet() {
  return {
    hungry: false,
    mentalComfort: false,
    wantSpecific: '',
    foodTooMuch: false,
    dietDeviation: { hasDeviation: false, times: '', details: '' },
  };
}

function emptyTraining() {
  return {
    intensityOk: false,
    daysDeviation: { hasDeviation: false, count: '', reason: '' },
    shapeChange: false,
    fitnessChange: false,
    sleep: { enough: false, hours: '' },
    programNotes: '',
    cardioAdherence: 0,
  };
}

function emptyMeasurements() {
  return { date: '', weight: '', waist: '', chest: '', hips: '', arms: '', thighs: '' };
}

async function getClientReportConfig() {
  return withCache(
    CONFIG_CACHE_KEY,
    async () => {
      const { data } = await apiClient.get('/weekly-reports/client/report-config');
      return data ?? {};
    },
    30 * 60 * 1000,
  );
}

async function fetchUnreadFeedbackCount() {
  try {
    const { data } = await apiClient.get('/weekly-reports/user/unread-feedback/count');
    return data?.count ?? 0;
  } catch {
    return 0;
  }
}

async function fetchMyReports({ page = 1, limit = 10 } = {}) {
  return withCache(
    `${HISTORY_CACHE_KEY}_p${page}_l${limit}`,
    async () => {
      const { data } = await apiClient.get('/weekly-reports', { params: { page, limit } });
      return {
        items: data?.items || [],
        total: data?.total || 0,
        page: data?.page || page,
        limit: data?.limit || limit,
        hasMore: data?.hasMore ?? false,
      };
    },
    CACHE_TTL,
  );
}

async function markReportAsRead(id) {
  await apiClient.put(`/weekly-reports/${id}/read`);
}

async function postWeeklyReport(payload) {
  const { data } = await apiClient.post('/weekly-reports', payload);
  // Invalidate history pages so next history load is fresh
  try {
    await CacheManager.invalidate(`${HISTORY_CACHE_KEY}_p1_l10`);
  } catch {}
  return data;
}

function SkeletonPulse({ width, height, radius = 10, style }) {
  const op = useSharedValue(0.35);
  useEffect(() => {
    op.value = withRepeat(withSequence(withTiming(0.75, { duration: 850 }), withTiming(0.35, { duration: 850 })), -1, false);
  }, []);
  const anim = useAnimatedStyle(() => ({ opacity: op.value }));
  return (
    <Reanimated.View
      style={[
        { borderRadius: radius, backgroundColor: COLORS.primary[200] },
        typeof width === 'number' ? { width, height } : { width: width || '100%', height },
        style,
        anim,
      ]}
    />
  );
}

function ReportSkeleton({ isRTL }) {
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE, paddingHorizontal: SPACING[3], paddingTop: SPACING[2] }}>
      <View style={{ marginBottom: SPACING[4], overflow: 'hidden', ...neuRaisedStyle(COLORS.primary[700], 1.1, RADIUS['2xl']) }}>
        <View style={{ backgroundColor: COLORS.primary[800], padding: SPACING[4] }}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: SPACING[3], marginBottom: SPACING[4] }}>
            <SkeletonPulse width={44} height={44} radius={RADIUS.xl} />
            <View style={{ flex: 1, gap: 8 }}>
              <SkeletonPulse width={160} height={18} radius={6} />
              <SkeletonPulse width={120} height={10} radius={5} />
            </View>
            <SkeletonPulse width={36} height={36} radius={RADIUS.lg} />
          </View>
          <View style={{ flexDirection: row, gap: 8 }}>
            <SkeletonPulse height={42} radius={RADIUS.lg} style={{ flex: 1 }} />
            <SkeletonPulse height={42} radius={RADIUS.lg} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
      {[0, 1, 2].map(i => (
        <View key={i} style={{ marginBottom: SPACING[3], padding: SPACING[4], gap: 12, ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']) }}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: 10 }}>
            <SkeletonPulse width={30} height={30} radius={RADIUS.md} />
            <SkeletonPulse width="40%" height={14} />
          </View>
          <SkeletonPulse height={44} radius={RADIUS.lg} />
          <SkeletonPulse height={44} radius={RADIUS.lg} />
          <SkeletonPulse height={44} radius={RADIUS.lg} />
        </View>
      ))}
    </View>
  );
}

function HistorySkeleton({ isRTL }) {
  const row = isRTL ? 'row-reverse' : 'row';
  return (
    <View style={{ gap: SPACING[3] }}>
      {[0, 1, 2, 3].map(i => (
        <View key={i} style={{ padding: SPACING[4], gap: 10, ...neuRaisedStyle(NEU_BG, 0.9, RADIUS['2xl']) }}>
          <View style={{ flexDirection: row, justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, gap: 8 }}>
              <SkeletonPulse width="55%" height={14} />
              <SkeletonPulse width="40%" height={10} />
              <SkeletonPulse width={88} height={22} radius={RADIUS.full} />
            </View>
            <SkeletonPulse width={84} height={34} radius={RADIUS.lg} />
          </View>
        </View>
      ))}
    </View>
  );
}

function SectionCard({ icon: Icon, title, children, isRTL, fontBold }) {
  return (
    <View style={[styles.section, neuRaisedStyle(NEU_BG, 0.95, RADIUS['2xl'])]}>
      <View style={[styles.sectionHeader, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={styles.sectionIcon}>
          <LinearGradient
            colors={[COLORS.gradient.from, COLORS.gradient.to]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFillObject}
          />
          <Icon size={14} color="#fff" strokeWidth={2.2} />
        </View>
        <Text style={[styles.sectionTitle, { fontFamily: fontBold, textAlign: isRTL ? 'right' : 'left' }]}>
          {title}
        </Text>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function SwitchRow({ label, value, onChange, description, isRTL, fontMedium, fontRegular }) {
  return (
    <View style={[styles.switchRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }, neuRaisedStyle(NEU_BG, 0.55, RADIUS.lg)]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.switchLabel, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }]}>
          {label}
        </Text>
        {description ? (
          <Text style={[styles.switchDesc, { fontFamily: fontRegular, textAlign: isRTL ? 'right' : 'left' }]}>
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        value={!!value}
        onValueChange={v => {
          Haptics.selectionAsync();
          onChange(v);
        }}
        trackColor={{ false: '#d1d5db', true: COLORS.primary[400] }}
        thumbColor={value ? COLORS.primary[600] : '#f4f4f5'}
        ios_backgroundColor="#d1d5db"
      />
    </View>
  );
}

function FieldLabel({ children, isRTL, fontMedium, required }) {
  return (
    <Text style={[styles.fieldLabel, { fontFamily: fontMedium, textAlign: isRTL ? 'right' : 'left' }]}>
      {children}
      {required ? <Text style={{ color: COLORS.destructive }}> *</Text> : null}
    </Text>
  );
}

function NiceInput({
  value,
  onChangeText,
  placeholder,
  isRTL,
  fontRegular,
  keyboardType = 'default',
  multiline = false,
  ...rest
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={L.textMuted}
      keyboardType={keyboardType}
      multiline={multiline}
      style={[
        styles.input,
        neuRaisedStyle(NEU_BG, 0.65, RADIUS.lg),
        multiline && { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 },
        {
          fontFamily: fontRegular,
          textAlign: isRTL ? 'right' : 'left',
          writingDirection: isRTL ? 'rtl' : 'ltr',
        },
      ]}
      {...rest}
    />
  );
}

function RatingStars({ value, onChange, isRTL, fontMedium, t }) {
  const labels = [
    '',
    t('weeklyReport.stars.1'),
    t('weeklyReport.stars.2'),
    t('weeklyReport.stars.3'),
    t('weeklyReport.stars.4'),
    t('weeklyReport.stars.5'),
  ];
  return (
    <View style={[styles.starsWrap, neuRaisedStyle(NEU_BG, 0.55, RADIUS.lg)]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {[1, 2, 3, 4, 5].map(n => (
          <TouchableOpacity
            key={n}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(n);
            }}
            hitSlop={8}>
            <Star
              size={28}
              color={n <= value ? '#fbbf24' : '#cbd5e1'}
              fill={n <= value ? '#fbbf24' : 'transparent'}
              strokeWidth={1.6}
            />
          </TouchableOpacity>
        ))}
        {value > 0 ? (
          <Text style={{ fontSize: 12, fontFamily: fontMedium, color: COLORS.primary[600], marginHorizontal: 4 }}>
            {labels[value]}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** `request` ({ tab, id }) comes from a tapped notification: the tab to show and the report whose note to open. */
export default function WeeklyReportScreen({ request }) {
  const { t, isRTL } = useTranslation();
  const fontBold = getFont('bold', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const fontRegular = getFont('regular', isRTL);
  const { width: SW } = useWindowDimensions();
  const isCompact = SW < 380;

  const [tab, setTab] = useState('new');
  const [reportConfig, setReportConfig] = useState(null);
  const [configLoading, setConfigLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const [weekOf, setWeekOf] = useState(currentWeekStart());
  const [diet, setDiet] = useState(emptyDiet);
  const [training, setTraining] = useState(emptyTraining);
  const [measurements, setMeasurements] = useState(emptyMeasurements);
  const [notifyCoach, setNotifyCoach] = useState(true);
  const [answers, setAnswers] = useState({});
  const [photoUris, setPhotoUris] = useState({});

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitOk, setSubmitOk] = useState(false);

  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState('');
  const [reportsPage, setReportsPage] = useState(1);
  const [reportsHasMore, setReportsHasMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [activeReport, setActiveReport] = useState(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  useHideFloatingBar(feedbackOpen);
  const [markingRead, setMarkingRead] = useState(false);

  const isSecEnabled = useCallback(
    sectionKey => sectionOn(reportConfig, sectionKey),
    [reportConfig],
  );

  const isFieldEnabled = useCallback(
    (sectionKey, fieldKey) => fieldOn(reportConfig, sectionKey, fieldKey),
    [reportConfig],
  );

  const loadBootstrap = useCallback(async () => {
    setConfigLoading(true);
    try {
      const [cfg, count] = await Promise.all([getClientReportConfig(), fetchUnreadFeedbackCount()]);
      if (cfg != null) setReportConfig(cfg);
      setUnreadCount(count);
    } catch {
      // keep previous config on failure
    } finally {
      setConfigLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async (page = 1) => {
    setReportsLoading(true);
    setReportsError('');
    try {
      const res = await fetchMyReports({ page, limit: 10 });
      setReports(res.items || []);
      setReportsPage(res.page);
      setReportsHasMore(!!res.hasMore);
    } catch (e) {
      // keep previous reports when offline / cache miss failed
      setReportsError(e?.message || t('weeklyReport.history.error'));
    } finally {
      setReportsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (tab === 'history') loadHistory(1);
  }, [tab, loadHistory]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadBootstrap();
      if (tab === 'history') await loadHistory(reportsPage);
    } finally {
      setRefreshing(false);
    }
  }, [loadBootstrap, loadHistory, tab, reportsPage]);

  const patchDiet = useCallback((key, value) => {
    setDiet(prev => ({ ...prev, [key]: value }));
  }, []);

  const patchTraining = useCallback((key, value) => {
    setTraining(prev => ({ ...prev, [key]: value }));
  }, []);

  const canSubmit = /^\d{4}-\d{2}-\d{2}$/.test(weekOf || '');

  const handleSubmit = useCallback(async () => {
    if (!canSubmit || submitting) return;
    const missing = missingRequired(reportConfig, {
      cardio: training.cardioAdherence,
      wantSpecific: diet.wantSpecific,
      sleepHours: training.sleep.hours,
      programNotes: training.programNotes,
      measurements,
      photos: photoUris,
      answers,
    });
    if (missing.length) {
      const list = missing.map(m => (m.key ? t(FIELD_TEXT[m.key]) : m.label || '—')).join(isRTL ? '، ' : ', ');
      setSubmitError(t('weeklyReport.errors.missing', { list }));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    setSubmitOk(false);
    try {
      const sizes = Object.fromEntries(
        MEASURE_FIELDS.map(k => [k, isFieldEnabled('measurements', k) ? toNumber(measurements[k]) : null]),
      );
      const measured = MEASURE_FIELDS.some(k => sizes[k] !== null)
        ? { date: measurements.date || isoDate(new Date()), ...sizes }
        : null;
      const photos = await uploadReportPhotos(isSecEnabled('photos') ? photoUris : {}, {
        takenAt: measured?.date,
        weight: measured?.weight,
      });

      const payload = {
        weekOf,
        diet: {
          hungry: yn(diet.hungry),
          mentalComfort: yn(diet.mentalComfort),
          wantSpecific: diet.wantSpecific || '',
          foodTooMuch: yn(diet.foodTooMuch),
          dietDeviation: {
            hasDeviation: yn(diet.dietDeviation.hasDeviation),
            times: diet.dietDeviation.times || null,
            details: diet.dietDeviation.details || null,
          },
        },
        training: {
          intensityOk: yn(training.intensityOk),
          daysDeviation: {
            hasDeviation: yn(training.daysDeviation.hasDeviation),
            count: training.daysDeviation.count || null,
            reason: training.daysDeviation.reason || null,
          },
          shapeChange: yn(training.shapeChange),
          fitnessChange: yn(training.fitnessChange),
          sleep: {
            enough: yn(training.sleep.enough),
            hours: training.sleep.hours || null,
          },
          programNotes: training.programNotes || '',
          cardioAdherence: Number(training.cardioAdherence) || 0,
        },
        measurements: measured,
        photos,
        notifyCoach: !!notifyCoach,
        customAnswers: cleanAnswers(reportConfig, answers),
        locale: isRTL ? 'ar' : 'en',
      };

      await postWeeklyReport(payload);
      // Also kept in the profile's measurement history, as on the web. The report already has them, so this never blocks it.
      if (measured) apiClient.post('/profile/measurements', measured, { silentErrors: true }).catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSubmitOk(true);
      setDiet(emptyDiet());
      setTraining(emptyTraining());
      setMeasurements(emptyMeasurements());
      setAnswers({});
      setPhotoUris({});
      setWeekOf(currentWeekStart());
      setTimeout(() => setSubmitOk(false), 3500);
    } catch (e) {
      const msg =
        e?.response?.data?.message ||
        e?.message ||
        t('weeklyReport.errors.unknown');
      setSubmitError(typeof msg === 'string' ? msg : t('weeklyReport.errors.unknown'));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSubmitting(false);
    }
  }, [canSubmit, submitting, weekOf, diet, training, measurements, notifyCoach, answers, photoUris, reportConfig, isFieldEnabled, isSecEnabled, isRTL, t]);

  const openFeedback = useCallback(
    async report => {
      if (!report?.coachFeedback) return;
      setActiveReport(report);
      setFeedbackOpen(true);
      if (!report.isRead) {
        setMarkingRead(true);
        try {
          await markReportAsRead(report.id);
          setReports(prev =>
            prev.map(r => (r.id === report.id ? { ...r, isRead: true } : r)),
          );
          setUnreadCount(c => Math.max(0, c - 1));
          setActiveReport(prev => (prev?.id === report.id ? { ...prev, isRead: true } : prev));
        } catch {
          Alert.alert(t('common.error'), t('weeklyReport.history.markReadError'));
        } finally {
          setMarkingRead(false);
        }
      }
    },
    [t],
  );

  const rowDir = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';

  useEffect(() => {
    if (!request) return;
    setTab(request.tab);
    if (!request.id) return;
    apiClient
      .get(`/weekly-reports/${request.id}`)
      .then(({ data }) => openFeedback(data))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const common = { t, isRTL, fontMedium, fontRegular };
  const asks = customFields(reportConfig);
  const customsOf = section =>
    asks
      .filter(q => q.section === section)
      .map(({ key, field }) => (
        <CustomQuestion
          key={key}
          field={field}
          value={answers[key]}
          onChange={v => setAnswers(prev => ({ ...prev, [key]: v }))}
          parts={QUESTION_PARTS}
          common={common}
        />
      ));

  return (
    <SafeAreaView style={styles.safe} edges={[]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ margin: 5, borderRadius: RADIUS['2xl'], shadowColor: COLORS.primary[900], shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 5, height: 7 }, elevation: 12 }}>
          <LinearGradient
            colors={[COLORS.gradient.from, COLORS.primary[700], '#1a3fbf']}
            style={{
              borderRadius: RADIUS['2xl'],
              overflow: 'hidden',
              borderWidth: 1.5,
              borderTopColor: 'rgba(255,255,255,0.38)',
              borderStartColor: 'rgba(255,255,255,0.28)',
              borderBottomColor: 'rgba(15,34,128,0.45)',
              borderEndColor: 'rgba(15,34,128,0.35)',
            }}>
            <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -140, start: -80, backgroundColor: 'rgba(255,255,255,0.05)' }} />
            <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -80, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />

            <View style={{ flexDirection: rowDir, alignItems: 'center', padding: 15, gap: SPACING[3] }}>
              <Reanimated.View
                entering={ZoomIn.delay(40).duration(320)}
                style={styles.headerIcon}>
                <ClipboardList size={20} color="#fff" strokeWidth={1.8} />
              </Reanimated.View>
              <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
                <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={[styles.headerTitle, { fontFamily: fontBold, textAlign, fontSize: isCompact ? 17 : 20 }]} numberOfLines={1}>
                    {t('weeklyReport.title')}
                  </Text>
                  {unreadCount > 0 ? (
                    <View style={[styles.badge, { flexDirection: rowDir }]}>
                      <Bell size={11} color="#92400e" strokeWidth={2.4} />
                      <Text style={{ fontSize: 11, fontFamily: fontMedium, color: '#92400e' }}>
                        {t('weeklyReport.unreadBadge', { count: unreadCount })}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.headerSub, { fontFamily: fontRegular, textAlign }]} numberOfLines={2}>
                  {t('weeklyReport.subtitle')}
                </Text>
              </Reanimated.View>
              <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn} hitSlop={10}>
                <RefreshCw size={18} color="#fff" strokeWidth={2.2} />
              </TouchableOpacity>
            </View>

            <View style={[styles.tabs, { flexDirection: rowDir, paddingHorizontal: SPACING[4], paddingBottom: SPACING[4] }]}>
              {[
                { key: 'new', label: t('weeklyReport.tabs.new'), Icon: Plus },
                { key: 'history', label: t('weeklyReport.tabs.history'), Icon: History },
              ].map(item => {
                const active = tab === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setTab(item.key);
                    }}
                    style={[
                      styles.tabBtn,
                      { flexDirection: rowDir },
                      active && styles.tabBtnActive,
                    ]}>
                    <item.Icon size={14} color={active ? COLORS.primary[700] : 'rgba(255,255,255,0.85)'} />
                    <Text
                      style={{
                        fontSize: isCompact ? 12 : 13,
                        fontFamily: fontBold,
                        color: active ? COLORS.primary[700] : 'rgba(255,255,255,0.9)',
                      }}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </LinearGradient>
        </View>

        {configLoading && tab === 'new' && !reportConfig ? (
          <ReportSkeleton isRTL={isRTL} />
        ) : (
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary[600]} />
            }>
            {tab === 'new' ? (
              <View style={{ gap: SPACING[4] }}>
                <SectionCard icon={ClipboardList} title={t('weeklyReport.basics')} isRTL={isRTL} fontBold={fontBold}>
                  <FieldLabel isRTL={isRTL} fontMedium={fontMedium} required>
                    {t('weeklyReport.weekOf')}
                  </FieldLabel>
                  <NiceInput
                    value={weekOf}
                    onChangeText={setWeekOf}
                    placeholder="YYYY-MM-DD"
                    isRTL={isRTL}
                    fontRegular={fontRegular}
                    autoCapitalize="none"
                  />
                  {isFieldEnabled('training', 'cardioAdherence') ? (
                    <View style={{ marginTop: SPACING[3] }}>
                      <FieldLabel isRTL={isRTL} fontMedium={fontMedium} required={fieldRequired(reportConfig, 'training', 'cardioAdherence')}>
                        {t('weeklyReport.cardioAdherence')}
                      </FieldLabel>
                      <RatingStars
                        value={training.cardioAdherence}
                        onChange={n => patchTraining('cardioAdherence', n)}
                        isRTL={isRTL}
                        fontMedium={fontMedium}
                        t={t}
                      />
                    </View>
                  ) : null}
                </SectionCard>

                <SectionStack config={reportConfig}>
                {isSecEnabled('diet') ? (
                  <SectionCard sectionId="diet" icon={Utensils} title={t('weeklyReport.diet.title')} isRTL={isRTL} fontBold={fontBold}>
                    {isFieldEnabled('diet', 'hungry') ? (
                      <SwitchRow
                        label={t('weeklyReport.diet.hungry')}
                        value={diet.hungry}
                        onChange={v => patchDiet('hungry', v)}
                        isRTL={isRTL}
                        fontMedium={fontMedium}
                        fontRegular={fontRegular}
                      />
                    ) : null}
                    {isFieldEnabled('diet', 'mentalComfort') ? (
                      <SwitchRow
                        label={t('weeklyReport.diet.mentalComfort')}
                        value={diet.mentalComfort}
                        onChange={v => patchDiet('mentalComfort', v)}
                        isRTL={isRTL}
                        fontMedium={fontMedium}
                        fontRegular={fontRegular}
                      />
                    ) : null}
                    {isFieldEnabled('diet', 'foodTooMuch') ? (
                      <SwitchRow
                        label={t('weeklyReport.diet.foodTooMuch')}
                        value={diet.foodTooMuch}
                        onChange={v => patchDiet('foodTooMuch', v)}
                        isRTL={isRTL}
                        fontMedium={fontMedium}
                        fontRegular={fontRegular}
                      />
                    ) : null}
                    {isFieldEnabled('diet', 'wantSpecific') ? (
                      <View style={{ marginTop: SPACING[2] }}>
                        <FieldLabel isRTL={isRTL} fontMedium={fontMedium} required={fieldRequired(reportConfig, 'diet', 'wantSpecific')}>
                          {t('weeklyReport.diet.wantSpecific')}
                        </FieldLabel>
                        <NiceInput
                          value={diet.wantSpecific}
                          onChangeText={v => patchDiet('wantSpecific', v)}
                          placeholder={t('weeklyReport.diet.wantSpecificPh')}
                          isRTL={isRTL}
                          fontRegular={fontRegular}
                        />
                      </View>
                    ) : null}
                    {isFieldEnabled('diet', 'dietDeviation') ? (
                      <>
                        <SwitchRow
                          label={t('weeklyReport.diet.deviation')}
                          value={diet.dietDeviation.hasDeviation}
                          onChange={v =>
                            setDiet(prev => ({
                              ...prev,
                              dietDeviation: { ...prev.dietDeviation, hasDeviation: v },
                            }))
                          }
                          isRTL={isRTL}
                          fontMedium={fontMedium}
                          fontRegular={fontRegular}
                        />
                        {diet.dietDeviation.hasDeviation ? (
                          <View style={{ gap: SPACING[2], marginTop: SPACING[2] }}>
                            <FieldLabel isRTL={isRTL} fontMedium={fontMedium}>
                              {t('weeklyReport.diet.deviationTimes')}
                            </FieldLabel>
                            <NiceInput
                              value={diet.dietDeviation.times}
                              onChangeText={v =>
                                setDiet(prev => ({
                                  ...prev,
                                  dietDeviation: { ...prev.dietDeviation, times: v },
                                }))
                              }
                              keyboardType="number-pad"
                              isRTL={isRTL}
                              fontRegular={fontRegular}
                            />
                            <FieldLabel isRTL={isRTL} fontMedium={fontMedium}>
                              {t('weeklyReport.diet.deviationDetails')}
                            </FieldLabel>
                            <NiceInput
                              value={diet.dietDeviation.details}
                              onChangeText={v =>
                                setDiet(prev => ({
                                  ...prev,
                                  dietDeviation: { ...prev.dietDeviation, details: v },
                                }))
                              }
                              placeholder={t('weeklyReport.diet.deviationPh')}
                              multiline
                              isRTL={isRTL}
                              fontRegular={fontRegular}
                            />
                          </View>
                        ) : null}
                      </>
                    ) : null}
                    {customsOf('diet')}
                  </SectionCard>
                ) : null}

                {isSecEnabled('training') ? (
                  <SectionCard sectionId="training" icon={Dumbbell} title={t('weeklyReport.training.title')} isRTL={isRTL} fontBold={fontBold}>
                    {isFieldEnabled('training', 'intensityOk') ? (
                      <SwitchRow
                        label={t('weeklyReport.training.intensityOk')}
                        value={training.intensityOk}
                        onChange={v => patchTraining('intensityOk', v)}
                        isRTL={isRTL}
                        fontMedium={fontMedium}
                        fontRegular={fontRegular}
                      />
                    ) : null}
                    {isFieldEnabled('training', 'shapeChange') ? (
                      <SwitchRow
                        label={t('weeklyReport.training.shapeChange')}
                        value={training.shapeChange}
                        onChange={v => patchTraining('shapeChange', v)}
                        isRTL={isRTL}
                        fontMedium={fontMedium}
                        fontRegular={fontRegular}
                      />
                    ) : null}
                    {isFieldEnabled('training', 'fitnessChange') ? (
                      <SwitchRow
                        label={t('weeklyReport.training.fitnessChange')}
                        value={training.fitnessChange}
                        onChange={v => patchTraining('fitnessChange', v)}
                        isRTL={isRTL}
                        fontMedium={fontMedium}
                        fontRegular={fontRegular}
                      />
                    ) : null}
                    {isFieldEnabled('training', 'sleepEnough') ? (
                        <SwitchRow
                          label={t('weeklyReport.training.sleepEnough')}
                          value={training.sleep.enough}
                          onChange={v =>
                            setTraining(prev => ({
                              ...prev,
                              sleep: { ...prev.sleep, enough: v },
                            }))
                          }
                          isRTL={isRTL}
                          fontMedium={fontMedium}
                          fontRegular={fontRegular}
                        />
                    ) : null}
                    {isFieldEnabled('training', 'sleepHours') ? (
                        <View style={{ marginTop: SPACING[2] }}>
                          <FieldLabel isRTL={isRTL} fontMedium={fontMedium} required={fieldRequired(reportConfig, 'training', 'sleepHours')}>
                            {t('weeklyReport.training.sleepHours')}
                          </FieldLabel>
                          <NiceInput
                            value={training.sleep.hours}
                            onChangeText={v =>
                              setTraining(prev => ({
                                ...prev,
                                sleep: { ...prev.sleep, hours: v },
                              }))
                            }
                            keyboardType="decimal-pad"
                            isRTL={isRTL}
                            fontRegular={fontRegular}
                          />
                        </View>
                    ) : null}
                    {isFieldEnabled('training', 'daysDeviation') ? (
                      <>
                        <SwitchRow
                          label={t('weeklyReport.training.daysDeviation')}
                          value={training.daysDeviation.hasDeviation}
                          onChange={v =>
                            setTraining(prev => ({
                              ...prev,
                              daysDeviation: { ...prev.daysDeviation, hasDeviation: v },
                            }))
                          }
                          isRTL={isRTL}
                          fontMedium={fontMedium}
                          fontRegular={fontRegular}
                        />
                        {training.daysDeviation.hasDeviation ? (
                          <View style={{ gap: SPACING[2], marginTop: SPACING[2] }}>
                            <FieldLabel isRTL={isRTL} fontMedium={fontMedium}>
                              {t('weeklyReport.training.deviationCount')}
                            </FieldLabel>
                            <NiceInput
                              value={training.daysDeviation.count}
                              onChangeText={v =>
                                setTraining(prev => ({
                                  ...prev,
                                  daysDeviation: { ...prev.daysDeviation, count: v },
                                }))
                              }
                              keyboardType="number-pad"
                              isRTL={isRTL}
                              fontRegular={fontRegular}
                            />
                            <FieldLabel isRTL={isRTL} fontMedium={fontMedium}>
                              {t('weeklyReport.training.deviationReason')}
                            </FieldLabel>
                            <NiceInput
                              value={training.daysDeviation.reason}
                              onChangeText={v =>
                                setTraining(prev => ({
                                  ...prev,
                                  daysDeviation: { ...prev.daysDeviation, reason: v },
                                }))
                              }
                              multiline
                              isRTL={isRTL}
                              fontRegular={fontRegular}
                            />
                          </View>
                        ) : null}
                      </>
                    ) : null}
                    {isFieldEnabled('training', 'programNotes') ? (
                      <View style={{ marginTop: SPACING[2] }}>
                        <FieldLabel isRTL={isRTL} fontMedium={fontMedium} required={fieldRequired(reportConfig, 'training', 'programNotes')}>
                          {t('weeklyReport.training.programNotes')}
                        </FieldLabel>
                        <NiceInput
                          value={training.programNotes}
                          onChangeText={v => patchTraining('programNotes', v)}
                          placeholder={t('weeklyReport.training.programNotesPh')}
                          multiline
                          isRTL={isRTL}
                          fontRegular={fontRegular}
                        />
                      </View>
                    ) : null}
                    {customsOf('training')}
                  </SectionCard>
                ) : null}

                {isSecEnabled('measurements') ? (
                  <SectionCard sectionId="measurements" icon={Ruler} title={t('weeklyReport.measurements.title')} isRTL={isRTL} fontBold={fontBold}>
                    <Text style={[styles.hint, { fontFamily: fontRegular, textAlign }]}>
                      {t('weeklyReport.measurements.optionalHint')}
                    </Text>
                    <FieldLabel isRTL={isRTL} fontMedium={fontMedium}>
                      {t('weeklyReport.measurements.date')}
                    </FieldLabel>
                    <NiceInput
                      value={measurements.date}
                      onChangeText={v => setMeasurements(prev => ({ ...prev, date: v }))}
                      placeholder="YYYY-MM-DD"
                      isRTL={isRTL}
                      fontRegular={fontRegular}
                      autoCapitalize="none"
                    />
                    {MEASURE_FIELDS.filter(k => isFieldEnabled('measurements', k)).map(k => (
                      <View key={k} style={{ marginTop: SPACING[2] }}>
                        <FieldLabel isRTL={isRTL} fontMedium={fontMedium} required={fieldRequired(reportConfig, 'measurements', k)}>
                          {t(`weeklyReport.measurements.${k}`)}
                        </FieldLabel>
                        <NiceInput
                          value={measurements[k]}
                          onChangeText={v => setMeasurements(prev => ({ ...prev, [k]: v }))}
                          keyboardType="decimal-pad"
                          isRTL={isRTL}
                          fontRegular={fontRegular}
                        />
                      </View>
                    ))}
                    {customsOf('measurements')}
                  </SectionCard>
                ) : null}

                {isSecEnabled('photos') ? (
                  <SectionCard sectionId="photos" icon={Camera} title={t('weeklyReport.photos.title')} isRTL={isRTL} fontBold={fontBold}>
                    <ReportPhotos config={reportConfig} uris={photoUris} onChange={setPhotoUris} common={common} />
                    {customsOf('photos')}
                  </SectionCard>
                ) : null}

                {(reportConfig?.customGroups || [])
                  .filter(g => asks.some(q => q.section === g.id))
                  .map(g => (
                    <SectionCard key={g.id} sectionId={g.id} icon={ClipboardList} title={g.label || '—'} isRTL={isRTL} fontBold={fontBold}>
                      {customsOf(g.id)}
                    </SectionCard>
                  ))}
                </SectionStack>

                <SectionCard icon={Bell} title={t('weeklyReport.notify.title')} isRTL={isRTL} fontBold={fontBold}>
                  <SwitchRow
                    label={t('weeklyReport.notify.coach')}
                    description={t('weeklyReport.notify.coachDesc')}
                    value={notifyCoach}
                    onChange={setNotifyCoach}
                    isRTL={isRTL}
                    fontMedium={fontMedium}
                    fontRegular={fontRegular}
                  />
                </SectionCard>

                {submitError ? (
                  <View style={[styles.alert, styles.alertError, { flexDirection: rowDir }]}>
                    <AlertCircle size={16} color={COLORS.destructive} />
                    <Text style={{ flex: 1, fontFamily: fontMedium, color: COLORS.destructive, textAlign, fontSize: 13 }}>
                      {submitError}
                    </Text>
                  </View>
                ) : null}
                {submitOk ? (
                  <View style={[styles.alert, styles.alertOk, { flexDirection: rowDir }]}>
                    <CheckCircle2 size={16} color={COLORS.lightSuccess} />
                    <Text style={{ flex: 1, fontFamily: fontMedium, color: COLORS.lightSuccess, textAlign, fontSize: 13 }}>
                      {t('weeklyReport.success')}
                    </Text>
                  </View>
                ) : null}

                <TouchableOpacity
                  disabled={!canSubmit || submitting}
                  onPress={handleSubmit}
                  activeOpacity={0.85}
                  style={[styles.submitBtn, (!canSubmit || submitting) && { opacity: 0.55 }]}>
                  <LinearGradient
                    colors={[COLORS.gradient.from, COLORS.gradient.via, COLORS.gradient.to]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.submitGrad, { flexDirection: rowDir }]}>
                    {submitting ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <ClipboardList size={18} color="#fff" strokeWidth={2.2} />
                    )}
                    <Text style={{ fontSize: 15, fontFamily: fontBold, color: '#fff' }}>
                      {submitting ? t('weeklyReport.submit.sending') : t('weeklyReport.submit.cta')}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ gap: SPACING[3] }}>
                {reportsLoading && reports.length === 0 ? (
                  <HistorySkeleton isRTL={isRTL} />
                ) : reportsError && reports.length === 0 ? (
                  <View style={styles.centerState}>
                    <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 4, ...neuRaisedStyle(NEU_BG, 0.85, 36) }}>
                      <AlertCircle size={28} color={COLORS.destructive} />
                    </View>
                    <Text style={{ marginTop: 10, fontFamily: fontMedium, color: COLORS.destructive, textAlign: 'center' }}>
                      {reportsError}
                    </Text>
                    <TouchableOpacity onPress={() => loadHistory(1)} style={[styles.retryBtn, neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg)]}>
                      <Text style={{ fontFamily: fontBold, color: COLORS.primary[700] }}>{t('common.retry')}</Text>
                    </TouchableOpacity>
                  </View>
                ) : reports.length === 0 ? (
                  <View style={styles.centerState}>
                    <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', ...neuRaisedStyle(NEU_BG, 0.85, 36) }}>
                      <History size={32} color={L.textMuted} />
                    </View>
                    <Text style={{ marginTop: 10, fontFamily: fontMedium, color: L.textMuted, textAlign: 'center' }}>
                      {t('weeklyReport.history.empty')}
                    </Text>
                  </View>
                ) : (
                  reports.map(r => (
                    <View key={r.id} style={[styles.historyCard, neuRaisedStyle(NEU_BG, 0.95, RADIUS['2xl'])]}>
                      <View style={{ flexDirection: rowDir, justifyContent: 'space-between', gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, fontFamily: fontBold, color: L.text, textAlign }}>
                            {t('weeklyReport.history.weekOf')}: {r.weekOf}
                          </Text>
                          <Text style={{ fontSize: 11, fontFamily: fontRegular, color: L.textMuted, marginTop: 4, textAlign }}>
                            {t('weeklyReport.history.createdAt')}:{' '}
                            {r.created_at || r.createdAt
                              ? new Date(r.created_at || r.createdAt).toLocaleString()
                              : '—'}
                          </Text>
                          <View style={{ marginTop: 8, flexDirection: rowDir }}>
                            {r.coachFeedback ? (
                              <View
                                style={[
                                  styles.notePill,
                                  r.isRead ? styles.noteRead : styles.noteUnread,
                                ]}>
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontFamily: fontMedium,
                                    color: r.isRead ? '#047857' : '#b45309',
                                  }}>
                                  {r.isRead
                                    ? t('weeklyReport.history.noteRead')
                                    : t('weeklyReport.history.noteUnread')}
                                </Text>
                              </View>
                            ) : (
                              <View style={[styles.notePill, styles.noteNone]}>
                                <Text style={{ fontSize: 11, fontFamily: fontMedium, color: L.textMuted }}>
                                  {t('weeklyReport.history.noNote')}
                                </Text>
                              </View>
                            )}
                          </View>
                        </View>
                        {r.coachFeedback ? (
                          <TouchableOpacity
                            onPress={() => openFeedback(r)}
                            style={[styles.viewNoteBtn, { flexDirection: rowDir }]}
                            activeOpacity={0.8}>
                            <Eye size={14} color="#fff" />
                            <Text style={{ fontSize: 12, fontFamily: fontBold, color: '#fff' }}>
                              {t('weeklyReport.history.viewNote')}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  ))
                )}

                {reports.length > 0 ? (
                  <View style={[styles.pager, { flexDirection: rowDir }]}>
                    <TouchableOpacity
                      disabled={reportsPage <= 1 || reportsLoading}
                      onPress={() => loadHistory(Math.max(1, reportsPage - 1))}
                      style={[styles.pagerBtn, neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg), (reportsPage <= 1 || reportsLoading) && { opacity: 0.4 }]}>
                      <Text style={{ fontFamily: fontMedium, color: COLORS.primary[700], fontSize: 13 }}>
                        {t('weeklyReport.history.prev')}
                      </Text>
                    </TouchableOpacity>
                    <Text style={{ fontFamily: fontRegular, color: L.textMuted, fontSize: 12 }}>
                      {t('weeklyReport.history.page', { page: reportsPage })}
                    </Text>
                    <TouchableOpacity
                      disabled={!reportsHasMore || reportsLoading}
                      onPress={() => loadHistory(reportsPage + 1)}
                      style={[styles.pagerBtn, neuRaisedStyle(NEU_BG, 0.7, RADIUS.lg), (!reportsHasMore || reportsLoading) && { opacity: 0.4 }]}>
                      <Text style={{ fontFamily: fontMedium, color: COLORS.primary[700], fontSize: 13 }}>
                        {t('weeklyReport.history.next')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            )}
            <View style={{ height: 40 }} />
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      <Modal visible={feedbackOpen} transparent animationType="fade" onRequestClose={() => setFeedbackOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, neuRaisedStyle(NEU_BG, 1.1, RADIUS['2xl'])]}>
            <LinearGradient
              colors={[COLORS.gradient.from, COLORS.gradient.to]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ height: 4 }}
            />
            <View style={[styles.modalHeader, { flexDirection: rowDir }]}>
              <Text style={{ flex: 1, fontSize: 15, fontFamily: fontBold, color: L.text, textAlign }}>
                {t('weeklyReport.history.noteTitle', { week: activeReport?.weekOf || '' })}
              </Text>
              <TouchableOpacity
                onPress={() => setFeedbackOpen(false)}
                hitSlop={10}
                style={{ width: 32, height: 32, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', ...neuRaisedStyle(NEU_BG, 0.6, RADIUS.md) }}>
                <X size={18} color={L.textSub} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320, paddingHorizontal: SPACING[4], paddingBottom: SPACING[4] }}>
              {markingRead ? (
                <Text style={{ fontFamily: fontRegular, color: L.textMuted, textAlign, marginBottom: 8 }}>
                  {t('weeklyReport.history.markingRead')}
                </Text>
              ) : null}
              <Text style={{ fontSize: 14, fontFamily: fontRegular, color: L.textSub, lineHeight: 22, textAlign }}>
                {activeReport?.coachFeedback || ''}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const QUESTION_PARTS = { SwitchRow, FieldLabel, NiceInput, RatingStars };

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: NEU_PAGE },
  headerTitle: { fontSize: 20, color: '#fff', lineHeight: 24, letterSpacing: -0.3 },
  headerSub: { fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.3,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
    flexShrink: 0,
  },
  refreshBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.3,
    borderTopColor: 'rgba(255,255,255,0.45)',
    borderStartColor: 'rgba(255,255,255,0.35)',
    borderBottomColor: 'rgba(15,48,120,0.35)',
    borderEndColor: 'rgba(15,48,120,0.25)',
    flexShrink: 0,
  },
  badge: {
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  tabs: { gap: 8 },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  tabBtnActive: {
    backgroundColor: '#fff',
    borderColor: '#fff',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
  },
  scroll: { paddingHorizontal: SPACING[3], paddingTop: SPACING[3], paddingBottom: SPACING[10] },
  section: { overflow: 'hidden' },
  sectionHeader: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SPACING[4],
    paddingVertical: SPACING[3],
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(100,116,139,0.12)',
    backgroundColor: 'rgba(37,99,235,0.06)',
  },
  sectionIcon: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sectionTitle: { flex: 1, fontSize: 14, color: L.text },
  sectionBody: { padding: SPACING[4], gap: SPACING[2] },
  switchRow: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  switchLabel: { fontSize: 13, color: L.text },
  switchDesc: { fontSize: 11, color: L.textMuted, marginTop: 2 },
  fieldLabel: { fontSize: 13, color: L.textSub, marginBottom: 6 },
  input: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: L.text,
  },
  starsWrap: { padding: 12 },
  hint: { fontSize: 12, color: L.textMuted, marginBottom: SPACING[2], marginTop: 2 },
  alert: {
    alignItems: 'center',
    gap: 8,
    padding: SPACING[3],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  alertError: { backgroundColor: COLORS.lightDangerBg, borderColor: COLORS.lightDangerBrd },
  alertOk: { backgroundColor: COLORS.lightSuccessBg, borderColor: COLORS.lightSuccessBrd },
  submitBtn: {
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 3, height: 5 },
    elevation: 8,
  },
  submitGrad: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  retryBtn: {
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  historyCard: { padding: SPACING[4] },
  notePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  noteRead: { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  noteUnread: { backgroundColor: '#fffbeb', borderColor: '#fde68a' },
  noteNone: { backgroundColor: 'rgba(148,163,184,0.15)', borderColor: 'rgba(148,163,184,0.25)' },
  viewNoteBtn: {
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary[600],
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.lg,
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 5,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
    borderWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.35)',
    borderBottomColor: 'rgba(15,48,120,0.3)',
  },
  pager: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING[2],
  },
  pagerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: SPACING[4],
  },
  modalCard: { overflow: 'hidden' },
  modalHeader: {
    alignItems: 'center',
    gap: 10,
    padding: SPACING[4],
  },
});
