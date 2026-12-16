import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Camera, ImagePlus, Minus, Plus, Save, ScanLine } from 'lucide-react-native';
import { dayKey, parseNumber } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { SCAN_FIELDS, typedNumber } from '../../helpers/profileRules';
import { analyzeBody } from '../../helpers/profileStore';
import { Soft, SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI } from '../../helpers/theme';
import { Alert } from '../../components/atoms/SoftAlert';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import { SoftAction } from '../../components/atoms/SoftControls';
import { Row, Txt } from '../money/walletParts';
import { SidePhoto } from './PhotoSheets';

const PAGE = { paddingHorizontal: SPACING[4], paddingTop: SPACING[2], paddingBottom: SPACING[8], gap: SPACING[4] };
const STEPS = ['height', 'front', 'side', 'results'];
const [MIN, MAX] = [5, 250];

function Scan({ userId, rows, online, onSave }) {
  const { t } = useTranslation();
  const [step, setStep] = useState('height');
  const [height, setHeight] = useState(() => String([...rows].reverse().find(r => r.height)?.height ?? ''));
  const [uris, setUris] = useState({});
  const [busy, setBusy] = useState(false);
  const [values, setValues] = useState({});
  const [confidence, setConfidence] = useState(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const at = STEPS.indexOf(step);
  const cm = typedNumber(height, 100, 230);
  const heightOk = cm !== '' && !Number.isNaN(cm);
  const nudge = by => {
    Haptics.selectionAsync();
    setHeight(String(Math.min(230, Math.max(100, Math.round((heightOk ? cm : 170) + by)))));
  };

  const take = async (side, camera) => {
    const { status } = await (camera ? ImagePicker.requestCameraPermissionsAsync() : ImagePicker.requestMediaLibraryPermissionsAsync());
    if (status !== 'granted') {
      Alert.alert(t('profile.scan.title'), t(camera ? 'profile.photos.cameraDenied' : 'profile.photos.permissionDenied'));
      return;
    }
    const options = { mediaTypes: ['images'], quality: 0.6 };
    const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
    const uri = result.assets?.[0]?.uri;
    if (!result.canceled && uri && alive.current) setUris(all => ({ ...all, [side]: uri }));
  };

  const analyze = async () => {
    setBusy(true);
    try {
      const found = await analyzeBody(userId, { height: cm, ...uris });
      if (!alive.current) return;
      setValues(Object.fromEntries(SCAN_FIELDS.map(({ key }) => [key, String((key === 'height' ? cm : found[key]) ?? '')])));
      setConfidence(found.confidence || null);
      setStep('results');
    } catch {
      if (alive.current) Alert.alert(t('profile.scan.title'), t('profile.scan.failed'));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const bad = ({ key, min = MIN, max = MAX }) => Number.isNaN(typedNumber(values[key], min, max));
  const save = () => {
    const date = dayKey(new Date());
    const today = rows.find(r => r.date === date);
    const body = { date, unit: 'cm', source: 'ai', ...(confidence ? { confidence } : null), ...Object.fromEntries(SCAN_FIELDS.map(({ key }) => [key, parseNumber(values[key], null)])) };
    // The server replaces the whole day: the weight saved today has to go along.
    if (today?.weight != null) body.weight = today.weight;
    onSave(body, !!today);
  };

  const photo = (side, label, next, ready = true) => (
    <>
      <Txt weight='bold' size={15}>{t(`profile.scan.${side}Title`)}</Txt>
      <Txt color={UI.textSub}>{t(`profile.scan.${side}Hint`)}</Txt>
      <SidePhoto uri={uris[side]} label={t(`profile.scan.${side}Title`)} height={300} />
      <Row gap={12}>
        <SoftAction quiet icon={Camera} label={t('profile.photos.fromCamera')} onPress={() => take(side, true)} style={{ flex: 1 }} disabled={busy} />
        <SoftAction quiet icon={ImagePlus} label={t('profile.photos.fromLibrary')} onPress={() => take(side, false)} style={{ flex: 1 }} disabled={busy} />
      </Row>
      <SoftAction label={label} disabled={!uris[side] || busy || !ready} onPress={next} />
    </>
  );

  return (
    <ScrollView key={step} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={PAGE}>
      <Row gap={8} accessible accessibilityLabel={t('profile.scan.stepOf', { n: at + 1, total: STEPS.length })}>
        {STEPS.map((id, i) => <View key={id} style={{ flex: 1, height: 5, borderRadius: RADIUS.full, backgroundColor: i <= at ? UI.primary : UI.border }} />)}
      </Row>
      {step === 'height' ? (
        <>
          <Txt color={UI.textSub}>{t('profile.scan.intro')}</Txt>
          <Txt center weight='semiBold'>{t('profile.scan.height')}</Txt>
          <Row gap={14} style={{ justifyContent: 'center' }}>
            <SoftButton radius={RADIUS.full} accessibilityLabel={t('profile.scan.less')} onPress={() => nudge(-1)} style={{ width: 52, height: 52 }}><Minus size={20} color={UI.text} /></SoftButton>
            <SoftInput value={height} onChangeText={setHeight} keyboardType='decimal-pad' maxLength={5} accessibilityLabel={t('profile.scan.height')} placeholder='170' style={{ width: 130 }} inputStyle={{ textAlign: 'center', fontSize: 22, lineHeight: 34 }} />
            <SoftButton radius={RADIUS.full} accessibilityLabel={t('profile.scan.more')} onPress={() => nudge(1)} style={{ width: 52, height: 52 }}><Plus size={20} color={UI.text} /></SoftButton>
          </Row>
          {height && !heightOk ? <Txt center size={12} color={UI.dangerInk}>{t('profile.edit.range', { min: 100, max: 230 })}</Txt> : null}
          <SoftAction label={t('profile.scan.next')} disabled={!heightOk} onPress={() => setStep('front')} />
          <Txt center size={12} color={UI.textSub}>{t('profile.scan.disclaimer')}</Txt>
        </>
      ) : null}
      {step === 'front' ? photo('front', t('profile.scan.next'), () => setStep('side')) : null}
      {step === 'side' ? photo('side', t(busy ? 'profile.scan.working' : 'profile.scan.analyze'), analyze, online) : null}
      {step === 'side' && !online ? <Txt center size={12} color={UI.warningInk}>{t('profile.scan.needsNetwork')}</Txt> : null}
      {busy ? <ActivityIndicator color={UI.primaryFg} /> : null}
      {step === 'results' ? (
        <>
          <Soft up={false} size='sm' radius={RADIUS.lg} style={{ padding: 12 }}>
            <Txt size={12.5} color={UI.warningInk}>{t('profile.scan.review')}</Txt>
          </Soft>
          <Row gap={12} style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
            {SCAN_FIELDS.map(f => (
              <SoftInput key={f.key} label={`${t(`profile.scan.fields.${f.key}`)} (${t('profile.units.cm')})`} value={values[f.key]} onChangeText={v => setValues(all => ({ ...all, [f.key]: v }))} keyboardType='decimal-pad' maxLength={6} placeholder='—' error={bad(f) ? t('profile.edit.range', { min: f.min ?? MIN, max: f.max ?? MAX }) : ''} style={{ flexGrow: 1, flexBasis: '45%' }} />
            ))}
          </Row>
          <SoftAction icon={Save} label={t('common.save')} onPress={save} disabled={SCAN_FIELDS.some(bad)} />
        </>
      ) : null}
      {at && !busy ? <SoftAction quiet label={t('common.back')} onPress={() => setStep(STEPS[at - 1])} /> : null}
    </ScrollView>
  );
}

/** Body measurements estimated from a front and a side photo, checked by the person before they are saved. */
export default function ScanSheet({ open, onClose, ...rest }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={ScanLine} title={t('profile.scan.title')} subtitle={t('profile.scan.subtitle')} height={0.9}>
      {open ? <Scan {...rest} /> : null}
    </SoftSheet>
  );
}
