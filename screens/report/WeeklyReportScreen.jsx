import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { AlertCircle, Bell, Camera, CheckCircle2, ClipboardList, CloudOff, Dumbbell, Eye, History, MessageSquareText, Plus, RefreshCw, Ruler, Utensils } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { useBarSpace } from '../../helpers/barSpace';
import { COLORS, RADIUS, SPACING, UI, themed } from '../../helpers/theme';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import CacheManager from '../../helpers/cacheManager';
import apiClient from '../../helpers/apiClient';
import { formatDate, formatDateTime, fromDayKey } from '../../helpers/format';
import {
  FIELD_TEXT,
  MEASURE_FIELDS,
  PHOTO_FIELDS,
  cleanAnswers,
  currentWeekStart,
  customFields,
  fieldOn,
  fieldRequired,
  filledOnly,
  isoDate,
  missingRequired,
  sectionOn,
  toNumber,
} from '../../helpers/weeklyReportForm';
import { REPORT_HISTORY_KEY, dropWaitingReport, reportOutbox, sendReportLater, useReportOutbox } from '../../helpers/reportOutbox';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import { Card, SoftAction } from '../../components/atoms/SoftControls';
import SoftSheet from '../../components/atoms/SoftSheet';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import { DayInput, Row, Txt } from '../money/walletParts';
import { useUserId } from '../workouts/useUser';
import { CustomQuestion, ReportPhotos, SavedPicker, SectionStack, uploadReportPhotos } from './ReportExtras';
import { FieldLabel, NiceInput, Note, RatingStars, ReportSkeleton, SectionCard, SwitchRow } from './ReportParts';

const CACHE_TTL = 5 * 60 * 1000;
const CONFIG_CACHE_KEY = 'weekly_report_config_v1';
const HISTORY_CACHE_KEY = REPORT_HISTORY_KEY;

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

export default function WeeklyReportScreen({ request }) {
  const barSpace = useBarSpace();
  const { t, isRTL } = useTranslation();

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
  // Reports written offline, kept on the phone until the server has them.
  const userId = useUserId();
  const outbox = useReportOutbox(userId);
  const [picking, setPicking] = useState(null);
  const refusedReports = outbox.waiting.filter(x => x.refused);
  const waitingReports = outbox.waiting.length - refusedReports.length;

  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState('');
  const [reportsPage, setReportsPage] = useState(1);
  const [reportsHasMore, setReportsHasMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [activeReport, setActiveReport] = useState(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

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
  }, [tab, loadHistory, waitingReports]);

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
    let payload = null;
    let measured = null;
    const resetForm = () => {
      setDiet(emptyDiet());
      setTraining(emptyTraining());
      setMeasurements(emptyMeasurements());
      setAnswers({});
      setPhotoUris({});
      setWeekOf(currentWeekStart());
    };
    try {
      const sizes = Object.fromEntries(
        MEASURE_FIELDS.map(k => [k, isFieldEnabled('measurements', k) ? toNumber(measurements[k]) : null]),
      );
      measured = MEASURE_FIELDS.some(k => sizes[k] !== null)
        ? { date: measurements.date || isoDate(new Date()), ...sizes }
        : null;
      const photos = await uploadReportPhotos(isSecEnabled('photos') ? photoUris : {}, {
        takenAt: measured?.date,
        weight: measured?.weight,
      });

      payload = {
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
      await dropWaitingReport(payload.weekOf);
      // Also kept in the profile's measurement history, as on the web. The report already has them, so this never blocks it.
      if (measured) apiClient.post('/profile/measurements', filledOnly(measured), { silentErrors: true }).catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSubmitOk(true);
      resetForm();
      setTimeout(() => setSubmitOk(false), 3500);
    } catch (e) {
      if (!e?.response && payload) {
        // No connection: kept on the phone and sent in the background when the network is back.
        await sendReportLater(payload, measured);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setSubmitOk('queued');
        resetForm();
        setTimeout(() => setSubmitOk(false), 5000);
        return;
      }
      if (!e?.response && Object.values(photoUris).some(p => p && !p.url)) {
        // Photos are uploaded first and need the network; the form stays as it is.
        setSubmitError(t('weeklyReport.offline.photos'));
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
      // The server's text is English and technical; say it in the app's language.
      setSubmitError(e?.response ? t('weeklyReport.errors.unknown') : t('common.networkError'));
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
        try {
          await markReportAsRead(report.id);
          setReports(prev =>
            prev.map(r => (r.id === report.id ? { ...r, isRead: true } : r)),
          );
          setUnreadCount(c => Math.max(0, c - 1));
          setActiveReport(prev => (prev?.id === report.id ? { ...prev, isRead: true } : prev));
        } catch {
          // Reading the note is what matters; it stays marked unread and is tried again next time.
        }
      }
    },
    [],
  );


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

  const common = { t, isRTL };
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
        <ScreenHeader
          icon={ClipboardList}
          title={t('weeklyReport.title')}
          subtitle={unreadCount > 0 ? t('weeklyReport.unreadBadge', { count: unreadCount }) : t('weeklyReport.subtitle')}
          actions={<HeaderButton icon={RefreshCw} label={t('a11y.refresh')} onPress={onRefresh} />}>
          <HeaderTabs
            layout='fit'
            isRTL={isRTL}
            active={tab}
            onChange={setTab}
            tabs={[
              { key: 'new', Icon: Plus, label: t('weeklyReport.tabs.new') },
              { key: 'history', Icon: History, label: t('weeklyReport.tabs.history') },
            ]}
          />
        </ScreenHeader>

        {configLoading && tab === 'new' && !reportConfig ? (
          <View style={styles.scroll}><ReportSkeleton /></View>
        ) : (
          <ScrollView
            contentContainerStyle={[styles.scroll, { paddingBottom: barSpace }]}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary.ink} />
            }>
            {tab === 'new' ? (
              <View style={{ gap: SPACING[4] }}>
                <SectionCard icon={ClipboardList} title={t('weeklyReport.basics')}>
                  {/* Any day picked stands for its week: the report is filed under that week's Monday. */}
                  <DayInput label={`${t('weeklyReport.weekOf')} *`} value={weekOf} maximumDate={new Date()} onChange={v => setWeekOf(currentWeekStart(fromDayKey(v) || new Date()))} />
                  {isFieldEnabled('training', 'cardioAdherence') ? (
                    <View>
                      <FieldLabel required={fieldRequired(reportConfig, 'training', 'cardioAdherence')}>
                        {t('weeklyReport.cardioAdherence')}
                      </FieldLabel>
                      <RatingStars
                        value={training.cardioAdherence}
                        onChange={n => patchTraining('cardioAdherence', n)}
                        t={t}
                      />
                    </View>
                  ) : null}
                </SectionCard>

                <SectionStack config={reportConfig}>
                {isSecEnabled('diet') ? (
                  <SectionCard sectionId="diet" icon={Utensils} title={t('weeklyReport.diet.title')}>
                    {isFieldEnabled('diet', 'hungry') ? (
                      <SwitchRow
                        label={t('weeklyReport.diet.hungry')}
                        value={diet.hungry}
                        onChange={v => patchDiet('hungry', v)}
                      />
                    ) : null}
                    {isFieldEnabled('diet', 'mentalComfort') ? (
                      <SwitchRow
                        label={t('weeklyReport.diet.mentalComfort')}
                        value={diet.mentalComfort}
                        onChange={v => patchDiet('mentalComfort', v)}
                      />
                    ) : null}
                    {isFieldEnabled('diet', 'foodTooMuch') ? (
                      <SwitchRow
                        label={t('weeklyReport.diet.foodTooMuch')}
                        value={diet.foodTooMuch}
                        onChange={v => patchDiet('foodTooMuch', v)}
                      />
                    ) : null}
                    {isFieldEnabled('diet', 'wantSpecific') ? (
                      <View>
                        <FieldLabel required={fieldRequired(reportConfig, 'diet', 'wantSpecific')}>
                          {t('weeklyReport.diet.wantSpecific')}
                        </FieldLabel>
                        <NiceInput
                          value={diet.wantSpecific}
                          onChangeText={v => patchDiet('wantSpecific', v)}
                          placeholder={t('weeklyReport.diet.wantSpecificPh')}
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
                        />
                        {diet.dietDeviation.hasDeviation ? (
                          <View style={{ gap: 12 }}>
                            <FieldLabel>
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
                            />
                            <FieldLabel>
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
                            />
                          </View>
                        ) : null}
                      </>
                    ) : null}
                    {customsOf('diet')}
                  </SectionCard>
                ) : null}

                {isSecEnabled('training') ? (
                  <SectionCard sectionId="training" icon={Dumbbell} title={t('weeklyReport.training.title')}>
                    {isFieldEnabled('training', 'intensityOk') ? (
                      <SwitchRow
                        label={t('weeklyReport.training.intensityOk')}
                        value={training.intensityOk}
                        onChange={v => patchTraining('intensityOk', v)}
                      />
                    ) : null}
                    {isFieldEnabled('training', 'shapeChange') ? (
                      <SwitchRow
                        label={t('weeklyReport.training.shapeChange')}
                        value={training.shapeChange}
                        onChange={v => patchTraining('shapeChange', v)}
                      />
                    ) : null}
                    {isFieldEnabled('training', 'fitnessChange') ? (
                      <SwitchRow
                        label={t('weeklyReport.training.fitnessChange')}
                        value={training.fitnessChange}
                        onChange={v => patchTraining('fitnessChange', v)}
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
                        />
                    ) : null}
                    {isFieldEnabled('training', 'sleepHours') ? (
                        <View>
                          <FieldLabel required={fieldRequired(reportConfig, 'training', 'sleepHours')}>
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
                        />
                        {training.daysDeviation.hasDeviation ? (
                          <View style={{ gap: 12 }}>
                            <FieldLabel>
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
                            />
                            <FieldLabel>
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
                            />
                          </View>
                        ) : null}
                      </>
                    ) : null}
                    {isFieldEnabled('training', 'programNotes') ? (
                      <View>
                        <FieldLabel required={fieldRequired(reportConfig, 'training', 'programNotes')}>
                          {t('weeklyReport.training.programNotes')}
                        </FieldLabel>
                        <NiceInput
                          value={training.programNotes}
                          onChangeText={v => patchTraining('programNotes', v)}
                          placeholder={t('weeklyReport.training.programNotesPh')}
                          multiline
                        />
                      </View>
                    ) : null}
                    {customsOf('training')}
                  </SectionCard>
                ) : null}

                {isSecEnabled('measurements') ? (
                  <SectionCard sectionId="measurements" icon={Ruler} title={t('weeklyReport.measurements.title')} action={<PickSaved label={t('weeklyReport.saved.pick')} spoken={t('weeklyReport.saved.rows')} onPress={() => setPicking('rows')} />}>
                    <Txt size={12.5} color={UI.textSub}>{t('weeklyReport.measurements.optionalHint')}</Txt>
                    <DayInput label={t('weeklyReport.measurements.date')} value={measurements.date || isoDate(new Date())} maximumDate={new Date()} onChange={v => setMeasurements(prev => ({ ...prev, date: v }))} />
                    {MEASURE_FIELDS.filter(k => isFieldEnabled('measurements', k)).map(k => (
                      <View key={k}>
                        <FieldLabel required={fieldRequired(reportConfig, 'measurements', k)}>
                          {t(`weeklyReport.measurements.${k}`)}
                        </FieldLabel>
                        <NiceInput
                          value={measurements[k]}
                          onChangeText={v => setMeasurements(prev => ({ ...prev, [k]: v }))}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    ))}
                    {customsOf('measurements')}
                  </SectionCard>
                ) : null}

                {isSecEnabled('photos') ? (
                  <SectionCard sectionId="photos" icon={Camera} title={t('weeklyReport.photos.title')} action={<PickSaved label={t('weeklyReport.saved.pick')} spoken={t('weeklyReport.saved.photos')} onPress={() => setPicking('photos')} />}>
                    <ReportPhotos config={reportConfig} uris={photoUris} onChange={setPhotoUris} common={common} />
                    {customsOf('photos')}
                  </SectionCard>
                ) : null}

                {(reportConfig?.customGroups || [])
                  .filter(g => asks.some(q => q.section === g.id))
                  .map(g => (
                    <SectionCard key={g.id} sectionId={g.id} icon={ClipboardList} title={g.label || '—'}>
                      {customsOf(g.id)}
                    </SectionCard>
                  ))}
                </SectionStack>

                <SectionCard icon={Bell} title={t('weeklyReport.notify.title')}>
                  <SwitchRow
                    label={t('weeklyReport.notify.coach')}
                    description={t('weeklyReport.notify.coachDesc')}
                    value={notifyCoach}
                    onChange={setNotifyCoach}
                  />
                </SectionCard>

                {waitingReports > 0 && submitOk !== 'queued' ? <Note tone='wait' icon={CloudOff}>{t('weeklyReport.offline.waiting', { count: waitingReports })}</Note> : null}
                {refusedReports.map(x => (
                  <Note key={x._id} tone='error' icon={AlertCircle} action={t('common.delete')} onAction={() => reportOutbox.queue.drop(x.dedupeKey)}>
                    {t('weeklyReport.offline.refused', { week: formatDate(x.dedupeKey, isRTL) })}
                  </Note>
                ))}
                {submitError ? <Note tone='error' icon={AlertCircle}>{submitError}</Note> : null}
                {submitOk ? <Note tone='ok' icon={CheckCircle2}>{submitOk === 'queued' ? t('weeklyReport.offline.queued') : t('weeklyReport.success')}</Note> : null}
                <SoftAction icon={ClipboardList} label={submitting ? t('weeklyReport.submit.sending') : t('weeklyReport.submit.cta')} disabled={!canSubmit || submitting} onPress={handleSubmit} />
              </View>
            ) : (
              <View style={{ gap: SPACING[4] }}>
                {reportsLoading && reports.length === 0 ? (
                  <ReportSkeleton cards={4} lines={1} />
                ) : reportsError && reports.length === 0 ? (
                  <LoadErrorView onRetry={() => loadHistory(1)} />
                ) : reports.length === 0 ? (
                  <StateView icon={History} title={t('weeklyReport.history.empty')} />
                ) : (
                  reports.map(r => (
                    <Card key={r.id} style={{ gap: 12 }}>
                      <Row>
                        <View style={{ flex: 1 }}>
                          <Txt size={14.5} weight='bold'>{t('weeklyReport.history.weekOf')}: {formatDate(r.weekOf, isRTL) || r.weekOf}</Txt>
                          <Txt size={12} color={UI.textSub}>
                            {t('weeklyReport.history.createdAt')}: {r.created_at || r.createdAt ? formatDateTime(r.created_at || r.createdAt, isRTL) : '—'}
                          </Txt>
                        </View>
                        <Soft up={false} size='sm' radius={RADIUS.full} style={{ paddingHorizontal: 12, paddingVertical: 5 }}>
                          <Txt size={11.5} weight='bold' color={!r.coachFeedback ? UI.textSub : r.isRead ? UI.successInk : UI.warningInk}>
                            {t(`weeklyReport.history.${!r.coachFeedback ? 'noNote' : r.isRead ? 'noteRead' : 'noteUnread'}`)}
                          </Txt>
                        </Soft>
                      </Row>
                      {r.coachFeedback ? <SoftAction icon={Eye} quiet={r.isRead} label={t('weeklyReport.history.viewNote')} onPress={() => openFeedback(r)} style={{ minHeight: 46 }} /> : null}
                    </Card>
                  ))
                )}

                {reports.length > 0 && (reportsPage > 1 || reportsHasMore) ? (
                  <Row style={{ justifyContent: 'space-between' }}>
                    <SoftAction quiet label={t('weeklyReport.history.prev')} disabled={reportsPage <= 1 || reportsLoading} onPress={() => loadHistory(Math.max(1, reportsPage - 1))} style={{ opacity: reportsPage <= 1 ? 0.45 : 1 }} />
                    <Txt size={12.5} color={UI.textSub}>{t('weeklyReport.history.page', { page: reportsPage })}</Txt>
                    <SoftAction quiet label={t('weeklyReport.history.next')} disabled={!reportsHasMore || reportsLoading} onPress={() => loadHistory(reportsPage + 1)} style={{ opacity: reportsHasMore ? 1 : 0.45 }} />
                  </Row>
                ) : null}
              </View>
            )}
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      <SoftSheet
        visible={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        icon={MessageSquareText}
        title={t('weeklyReport.history.coachNote')}
        subtitle={`${t('weeklyReport.history.weekOf')}: ${formatDate(activeReport?.weekOf, isRTL) || activeReport?.weekOf || ''}`}
        height={0.6}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingBottom: SPACING[6] }}>
          <Txt selectable size={15} style={{ lineHeight: 26 }}>{activeReport?.coachFeedback || ''}</Txt>
        </ScrollView>
      </SoftSheet>
      {picking ? (
        <SavedPicker
          kind={picking}
          userId={userId}
          t={t}
          fields={picking === 'rows' ? MEASURE_FIELDS.filter(k => isFieldEnabled('measurements', k)) : PHOTO_FIELDS.filter(side => isFieldEnabled('photos', side))}
          onClose={() => setPicking(null)}
          onPick={x =>
            picking === 'rows'
              ? setMeasurements({ date: x.date, ...Object.fromEntries(MEASURE_FIELDS.map(k => [k, x[k] == null ? '' : String(x[k])])) })
              : setPhotoUris(Object.fromEntries(PHOTO_FIELDS.map(side => [side, x.sides?.[side] && isFieldEnabled('photos', side) ? { url: x.sides[side] } : null])))
          }
        />
      ) : null}
    </SafeAreaView>
  );
}

const PickSaved = ({ label, spoken, onPress }) => (
  <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={spoken} onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 14 }}>
    <Txt size={12.5} weight='bold' color={UI.primaryInk}>{label}</Txt>
  </SoftButton>
);

const QUESTION_PARTS = { SwitchRow, FieldLabel, NiceInput, RatingStars };

const styles = themed(() => StyleSheet.create({
  safe: { flex: 1, backgroundColor: NEU_PAGE },
  scroll: { paddingHorizontal: SPACING[3], paddingTop: SPACING[4] },
}));
