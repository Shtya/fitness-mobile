import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Camera, Columns2, ImagePlus, Lightbulb, Upload, X } from 'lucide-react-native';
import ENV from '../../helpers/env';
import { absoluteUrl } from '../../helpers/brandTheme';
import { dayKey, formatDate, fromDayKey, parseNumber } from '../../helpers/format';
import { spoken, useTranslation } from '../../helpers/i18n';
import { Soft, SoftButton, softStyle } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, readableOn } from '../../helpers/theme';
import { Alert } from '../../components/atoms/SoftAlert';
import { useChoiceSheet } from '../../components/atoms/ChoiceSheet';
import { Chips, FieldLabel, SoftAction } from '../../components/atoms/SoftControls';
import DateField from '../../components/atoms/DateField';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import StateView from '../../components/atoms/StateView';
import { Row, Txt } from '../money/walletParts';

export const SIDES = ['front', 'back', 'left', 'right'];
const TIPS = ['lighting', 'distance', 'angles', 'cameraHeight', 'timer', 'clothes', 'background', 'frequency'];

/** Photos come back as "/uploads/...": a phone needs the full address. */
export const photoUrl = path => absoluteUrl(path, ENV.BASE_IMG_URL) || null;

const Body = ({ children }) => (
  <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[2], paddingBottom: SPACING[6], gap: SPACING[4] }}>
    {children}
  </ScrollView>
);

/** One photo of a side, pressed into the page; a dark label under it. */
export function SidePhoto({ uri, label, onPress, height }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={[softStyle(false, { size: 'sm', radius: RADIUS.lg }), { height, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }]}>
      {uri ? <Image source={{ uri }} resizeMode='cover' style={{ position: 'absolute', width: '100%', height: '100%' }} /> : <ImagePlus size={20} color={UI.textMuted} strokeWidth={2} />}
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, paddingVertical: 3, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Txt center size={11} weight='bold' color={readableOn('#000000')} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</Txt>
      </View>
    </Pressable>
  );
}

function UploadForm({ onSend, busy }) {
  const { t, isRTL } = useTranslation();
  const [uris, setUris] = useState({});
  const [date, setDate] = useState(dayKey(new Date()));
  const [weight, setWeight] = useState('');
  const [note, setNote] = useState('');
  const [tips, setTips] = useState(false);
  const [choices, ask] = useChoiceSheet();
  const typed = parseNumber(weight, NaN);
  const weightBad = weight.trim() !== '' && !(typed >= 20 && typed <= 400);

  const pick = async (side, camera) => {
    const { status } = await (camera ? ImagePicker.requestCameraPermissionsAsync() : ImagePicker.requestMediaLibraryPermissionsAsync());
    if (status !== 'granted') return Alert.alert(t('profile.photos.uploadTitle'), t(camera ? 'profile.photos.cameraDenied' : 'profile.photos.permissionDenied'));
    const options = { mediaTypes: ['images'], quality: 0.85 };
    const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
    const uri = result.assets?.[0]?.uri;
    if (!result.canceled && uri) setUris(all => ({ ...all, [side]: uri }));
    return undefined;
  };
  const choose = side =>
    ask({
      title: t(`profile.sides.${side}`),
      options: [
        { label: t('profile.photos.fromCamera'), icon: Camera, onPress: () => pick(side, true) },
        { label: t('profile.photos.fromLibrary'), icon: ImagePlus, onPress: () => pick(side, false) },
      ],
    });

  return (
    <>
      <Body>
        <Row gap={12}>
          {SIDES.map(side => (
            <View key={side} style={{ flex: 1 }}>
              <SidePhoto uri={uris[side]} label={t(`profile.sides.${side}`)} height={118} onPress={() => choose(side)} />
              {uris[side] ? (
                <SoftButton size='sm' radius={RADIUS.full} hitSlop={8} accessibilityLabel={`${spoken('delete', isRTL)}, ${t(`profile.sides.${side}`)}`} onPress={() => setUris(all => ({ ...all, [side]: undefined }))} style={{ position: 'absolute', top: -8, right: -6, width: 28, height: 28 }}>
                  <X size={14} color={UI.dangerInk} strokeWidth={2.6} />
                </SoftButton>
              ) : null}
            </View>
          ))}
        </Row>
        <View>
          <FieldLabel style={{ marginBottom: 6 }}>{t('profile.measurements.date')}</FieldLabel>
          <DateField value={date} onChange={setDate} maximumDate={new Date()} label={t('profile.measurements.date')} style={[softStyle(false, { size: 'sm', radius: RADIUS.field }), { minHeight: 50, paddingHorizontal: 14 }]} />
        </View>
        <SoftInput label={t('profile.photos.weight')} value={weight} onChangeText={setWeight} keyboardType='decimal-pad' maxLength={6} error={weightBad ? t('profile.photos.weightBad') : ''} />
        <SoftInput label={t('profile.photos.note')} value={note} onChangeText={setNote} maxLength={300} multiline />
        <SoftAction
          icon={Upload}
          label={busy ? t('profile.photos.uploading') : t('profile.photos.send')}
          disabled={busy || weightBad || !Object.values(uris).some(Boolean)}
          onPress={() => onSend({ uris, takenAt: date, weight: weight.trim() ? typed : null, note: note.trim() })}
        />
        {busy ? <ActivityIndicator color={UI.primaryFg} /> : null}
        <SoftAction quiet icon={Lightbulb} label={t('profile.photos.tips')} onPress={() => setTips(v => !v)} />
        {tips ? (
          <View style={{ gap: 10 }}>
            {TIPS.map(key => (
              <Row key={key} style={{ alignItems: 'flex-start' }}>
                <View style={{ width: 6, height: 6, borderRadius: RADIUS.full, marginTop: 8, backgroundColor: UI.primary }} />
                <Txt style={{ flex: 1 }}>{t(`profile.photos.tip.${key}`)}</Txt>
              </Row>
            ))}
          </View>
        ) : null}
      </Body>
      {choices}
    </>
  );
}

/** A set of progress photos: each side by itself, the day, and the weight and a note if wanted. */
export function UploadSheet({ open, busy, onSend, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={Camera} title={t('profile.photos.uploadTitle')} subtitle={t('profile.photos.uploadSubtitle')} height={0.88}>
      {open ? <UploadForm onSend={onSend} busy={busy} /> : null}
    </SoftSheet>
  );
}

/** One photo, large. `photo` is { uri, title }. */
export function PhotoSheet({ photo, open, onClose }) {
  return (
    <SoftSheet visible={open} onClose={onClose} icon={Camera} title={photo?.title || ''} height={0.88}>
      <View style={{ flex: 1, padding: SPACING[4], paddingTop: 0 }}>
        <Soft up={false} radius={RADIUS.xl} style={{ flex: 1, overflow: 'hidden' }}>
          {photo?.uri ? <Image source={{ uri: photo.uri }} resizeMode='contain' accessibilityLabel={photo.title} style={{ flex: 1 }} /> : null}
        </Soft>
      </View>
    </SoftSheet>
  );
}

function Compare({ sets }) {
  const { t, isRTL } = useTranslation();
  const { width } = useWindowDimensions();
  const [side, setSide] = useState('front');
  const [ids, setIds] = useState({ before: sets[sets.length - 1].id, after: sets[0].id });
  const [choices, ask] = useChoiceSheet();
  const nameOf = x => [formatDate(fromDayKey(x.takenAt), isRTL), x.weight != null ? `${Number(x.weight)} ${t('profile.units.kg')}` : ''].filter(Boolean).join(' · ');
  const [before, after] = [sets.find(x => x.id === ids.before), sets.find(x => x.id === ids.after)];
  const diff = before?.weight != null && after?.weight != null ? Math.round((after.weight - before.weight) * 10) / 10 : null;
  const choose = which => ask({ title: t(`profile.photos.${which}`), options: sets.map(x => ({ label: nameOf(x), selected: x.id === ids[which], onPress: () => setIds(all => ({ ...all, [which]: x.id })) })) });
  const column = (which, set) => (
    <View style={{ flex: 1, gap: 10 }}>
      <SoftButton
        size='sm'
        radius={RADIUS.lg}
        accessibilityLabel={`${t(`profile.photos.${which}`)}, ${set ? nameOf(set) : ''}`}
        onPress={() => {
          Haptics.selectionAsync();
          choose(which);
        }}
        style={{ paddingVertical: 8, paddingHorizontal: 8 }}>
        <Txt center size={12} color={UI.textSub}>{t(`profile.photos.${which}`)}</Txt>
        <Txt center size={12.5} weight='bold' numberOfLines={1} adjustsFontSizeToFit>{set ? nameOf(set) : '—'}</Txt>
      </SoftButton>
      <SidePhoto uri={photoUrl(set?.sides?.[side])} label={t(`profile.sides.${side}`)} height={Math.min(360, width * 0.85)} />
    </View>
  );
  return (
    <>
      <Body>
        <Chips value={side} onChange={setSide} options={SIDES.map(id => ({ id, label: t(`profile.sides.${id}`) }))} />
        <Row gap={12} style={{ alignItems: 'flex-start' }}>
          {column('before', before)}
          {column('after', after)}
        </Row>
        {diff != null ? <Txt center size={13.5} weight='bold' color={UI.primaryInk}>{t('profile.photos.change', { value: `\u2066${diff > 0 ? '+' : ''}${diff}\u2069` })}</Txt> : null}
      </Body>
      {choices}
    </>
  );
}

/** Two sets side by side, the oldest against the newest to begin with. `sets` are newest first. */
export function CompareSheet({ open, sets, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={Columns2} title={t('profile.photos.compare')} subtitle={t('profile.photos.compareHint')} height={0.88}>
      {open && sets.length > 1 ? <Compare sets={sets} /> : open ? <StateView icon={Columns2} title={t('profile.photos.compareNeeds')} /> : null}
    </SoftSheet>
  );
}
