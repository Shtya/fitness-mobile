// screens/profile/ProfileScreen.js
//
// The signed-in person: their details and goals, body measurements and progress photos.
// Data, saved copy and waiting changes: helpers/profileStore.js.
import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Apple, Award, Camera, Columns2, Dumbbell, Edit3, Plus, Ruler, ScanLine, User, User2 } from 'lucide-react-native';
import CacheManager from '../../helpers/cacheManager';
import { useTranslation } from '../../helpers/i18n';
import { useBarSpace } from '../../helpers/barSpace';
import { rowsWithWaiting, userWithWaiting } from '../../helpers/profileRules';
import { addMeasurement, deleteMeasurement, deletePhotos, editMeasurement, forgetChange, moveOldDrafts, profileStore, saveProfile, saveScan, uploadPhotos, useProfile } from '../../helpers/profileStore';
import { COLORS, RADIUS, SPACING, UI } from '../../helpers/theme';
import { NEU_PAGE } from '../../helpers/NeuRaised';
import { Alert } from '../../components/atoms/SoftAlert';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import { Card, SoftAction } from '../../components/atoms/SoftControls';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import { Row, Txt } from '../money/walletParts';
import { useUserId } from '../workouts/useUser';
import { AboutCard, DetailsCard, GoalsCard, HeaderFact, LegalCard, MeasureRow, PhotoSet, WeightCard } from './ProfileCards';
import { EditProfileSheet, MeasureSheet } from './ProfileSheets';
import { CompareSheet, PhotoSheet, UploadSheet } from './PhotoSheets';
import ScanSheet from './ScanSheet';

const FEW = 10;
const TABS = [['overview', User], ['body', Ruler], ['photos', Camera]];

const Loading = () => (
  <Pulse style={{ padding: SPACING[4], gap: 16 }}>
    <Bone w='100%' h={150} radius={RADIUS['2xl']} />
    <Bone w='100%' h={260} radius={RADIUS['2xl']} />
  </Pulse>
);

export default function ProfileScreen() {
  const { t, isRTL } = useTranslation();
  const barSpace = useBarSpace();
  const userId = useUserId();
  const store = useProfile(userId);
  const { waiting, online, me, names, refreshing } = store;

  const rows = useMemo(() => rowsWithWaiting(store.rows, waiting), [store.rows, waiting]);
  const photoChanges = useMemo(() => new Map(waiting.filter(e => e.op === 'photo').map(e => [e.id, e])), [waiting]);
  const photos = useMemo(() => store.photos.filter(p => !photoChanges.has(p.id) || photoChanges.get(p.id).refused), [store.photos, photoChanges]);
  const user = useMemo(() => {
    const now = userWithWaiting(me, waiting);
    if (!now) return null;
    // Accounts made from an email have it as their name.
    const named = now.name && !String(now.name).includes('@');
    return named ? now : { ...now, name: String(now.email || '').split('@')[0] || t('profile.user') };
  }, [me, waiting, t]);
  const refusedProfile = waiting.some(e => e.op === 'profile' && e.refused);

  const [tab, setTab] = useState('overview');
  const [sheet, setSheet] = useState({});
  const [all, setAll] = useState(false);
  const [pulled, setPulled] = useState(false);
  const [uploading, setUploading] = useState(false);
  const show = (kind, rest) => setSheet({ ...rest, kind });
  const close = () => setSheet(s => ({ ...s, kind: null }));

  useEffect(() => {
    moveOldDrafts(CacheManager.getScope?.(), userId);
  }, [userId]);

  const ask = (title, message, label, onPress, style) =>
    Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: label, style, onPress },
    ]);
  const askDelete = (message, run) => ask(t('profile.confirm.deleteTitle'), message, t('common.delete'), run, 'destructive');

  const openRow = row => {
    // The server did not take it: it can only be given up, and typed again.
    if (row.refused) askDelete(t('profile.sync.refused'), () => forgetChange(row.entryKey));
    else show('measure', { row });
  };
  const saveRow = form => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (sheet.row) editMeasurement(sheet.row.id, form);
    else addMeasurement(form);
    close();
  };
  const keepScan = (body, replaces) => {
    const save = () => {
      saveScan(userId, body);
      close();
    };
    if (replaces) ask(t('profile.scan.replaceTitle'), t('profile.scan.replaceText'), t('profile.scan.replace'), save);
    else save();
  };
  const sendPhotos = async form => {
    setUploading(true);
    try {
      await uploadPhotos(form);
      close();
      Alert.alert(t('profile.photos.uploadTitle'), t('profile.photos.uploadSuccess'));
    } catch {
      Alert.alert(t('profile.photos.uploadTitle'), t('profile.photos.uploadFailed'));
    } finally {
      setUploading(false);
    }
  };
  const pull = async () => {
    setPulled(true);
    await profileStore.retry();
    setPulled(false);
  };

  const none = t('profile.stats.none');
  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: barSpace }} refreshControl={<RefreshControl refreshing={pulled && refreshing} onRefresh={pull} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} />}>
        <ScreenHeader icon={User} title={user?.name || t('profile.header.title')} subtitle={user?.email} actions={user ? <HeaderButton icon={Edit3} label={t('profile.actions.edit')} onPress={() => show('edit')} /> : null}>
          <HeaderTabs layout='fit' isRTL={isRTL} active={tab} onChange={setTab} tabs={TABS.map(([key, Icon]) => ({ key, Icon, label: t(`profile.tabs.${key}`) }))} />
          {user ? (
            <View style={{ paddingHorizontal: SPACING[4], paddingTop: 6, paddingBottom: 8, gap: 10 }}>
              <Row>
                <HeaderFact icon={Award} label={t('profile.stats.membership')} value={user.membership || t('profile.stats.basic')} />
                <HeaderFact icon={User2} label={t('profile.stats.coach')} value={names?.coach || none} />
              </Row>
              <Row>
                <HeaderFact icon={Dumbbell} label={t('profile.stats.workoutPlan')} value={names?.workout || none} />
                <HeaderFact icon={Apple} label={t('profile.stats.mealPlan')} value={names?.meal || none} />
              </Row>
            </View>
          ) : null}
        </ScreenHeader>

        {user ? <SyncLine quiet {...syncOf(store)} onRetry={profileStore.retry} /> : store.failed || !online ? <LoadErrorView onRetry={profileStore.retry} /> : <Loading />}

        {user ? (
          <View style={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[2], gap: SPACING[5] }}>
            {refusedProfile ? (
              <Card title={t('profile.edit.refusedTitle')} hint={t('profile.edit.refusedText')}>
                <SoftAction quiet label={t('profile.edit.refusedDrop')} onPress={() => forgetChange('profile')} />
              </Card>
            ) : null}

            {tab === 'overview' ? (
              <>
                <GoalsCard user={user} />
                <DetailsCard user={user} />
                <WeightCard rows={rows} />
                <AboutCard />
                <LegalCard />
              </>
            ) : null}

            {tab === 'body' ? (
              <>
                <Row gap={12}>
                  <SoftAction icon={Plus} label={t('profile.measurements.addTitle')} onPress={() => show('measure')} style={{ flex: 1 }} />
                  <SoftAction quiet icon={ScanLine} label={t('profile.scan.short')} onPress={() => show('scan')} style={{ flex: 1 }} />
                </Row>
                {rows.length ? (
                  <>
                    <WeightCard rows={rows} />
                    <Card title={t('profile.measurements.historyTitle')} hint={t('profile.measurements.historySubtitle')}>
                      {rows.slice(all ? 0 : -FEW).reverse().map((row, i) => <MeasureRow key={row.id} row={row} first={!i} onPress={() => openRow(row)} />)}
                      {rows.length > FEW ? <SoftAction quiet label={t(all ? 'profile.measurements.less' : 'profile.measurements.all', { count: rows.length })} onPress={() => setAll(v => !v)} style={{ marginTop: 14 }} /> : null}
                    </Card>
                  </>
                ) : (
                  <StateView icon={Ruler} title={t('profile.measurements.empty')} hint={t('profile.measurements.emptyHint')} />
                )}
              </>
            ) : null}

            {tab === 'photos' ? (
              <>
                <Row gap={12}>
                  <SoftAction icon={Camera} label={t('profile.photos.add')} disabled={!online || uploading} onPress={() => show('upload')} style={{ flex: 1 }} />
                  <SoftAction quiet icon={Columns2} label={t('profile.photos.compare')} disabled={photos.length < 2} onPress={() => show('compare')} style={{ flex: 1 }} />
                </Row>
                {online ? null : <Txt center size={12.5} color={UI.warningInk}>{t('profile.photos.needsNetwork')}</Txt>}
                {photos.length ? (
                  photos.map(entry => <PhotoSet key={entry.id} entry={entry} refused={photoChanges.has(entry.id)} onOpen={photo => show('photo', { photo })} onDelete={() => askDelete(t('profile.confirm.deletePhotoMessage'), () => deletePhotos(entry.id))} />)
                ) : (
                  <StateView icon={Camera} title={t('profile.photos.empty')} hint={t('profile.photos.uploadHint')} />
                )}
              </>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <EditProfileSheet
        open={sheet.kind === 'edit'}
        user={user}
        onClose={close}
        onSave={changes => {
          if (Object.keys(changes).length) saveProfile(user.id, changes);
          close();
        }}
      />
      <MeasureSheet
        open={sheet.kind === 'measure'}
        row={sheet.row}
        onClose={close}
        onSave={saveRow}
        onDelete={row =>
          askDelete(t('profile.confirm.deleteMeasurementMessage'), () => {
            deleteMeasurement(row.id);
            close();
          })
        }
      />
      <ScanSheet open={sheet.kind === 'scan'} userId={userId} rows={rows} online={online} onSave={keepScan} onClose={close} />
      <UploadSheet open={sheet.kind === 'upload'} busy={uploading} onSend={sendPhotos} onClose={close} />
      <CompareSheet open={sheet.kind === 'compare'} sets={photos} onClose={close} />
      <PhotoSheet open={sheet.kind === 'photo'} photo={sheet.photo} onClose={close} />
    </View>
  );
}
