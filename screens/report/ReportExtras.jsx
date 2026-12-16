import React from 'react';
import { View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, Images, Ruler, X } from 'lucide-react-native';
import apiClient from '../../helpers/apiClient';
import { RADIUS, SPACING, UI } from '../../helpers/theme';
import { SoftButton } from '../../helpers/NeuRaised';
import { spoken } from '../../helpers/i18n';
import { PHOTO_FIELDS, fieldOn, fieldRequired, isoDate, sectionOrder } from '../../helpers/weeklyReportForm';
import { Alert } from '../../components/atoms/SoftAlert';
import { Chips } from '../../components/atoms/SoftControls';
import { useChoiceSheet } from '../../components/atoms/ChoiceSheet';
import { useProfile } from '../../helpers/profileStore';
import { Row, Txt } from '../money/walletParts';
import { SidePhoto, photoUrl } from '../profile/PhotoSheets';
import { SavedSheet } from './ReportParts';

/** Shows its children in the order the coach chose. Children without a `sectionId` stay at the end. */
export function SectionStack({ config, children }) {
  return React.Children.toArray(children)
    .map((child, i) => [child.props?.sectionId ? sectionOrder(config, child.props.sectionId) : 1000, i, child])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([, , child]) => child);
}

/** One question the coach added. `parts` are the form's own inputs, so it looks like the rest. */
export function CustomQuestion({ field, value, onChange, parts }) {
  const { SwitchRow, FieldLabel, NiceInput, RatingStars } = parts;
  const label = field.label || '—';

  if (field.type === 'boolean') return <SwitchRow label={label} value={!!value} onChange={onChange} />;

  let input;
  if (field.type === 'rating') {
    input = <RatingStars value={Number(value) || 0} onChange={onChange} />;
  } else if (field.type === 'select' && field.options?.length) {
    input = <Chips value={value} onChange={v => onChange(v === value ? '' : v)} options={field.options.map(o => ({ id: o, label: o }))} />;
  } else {
    input = (
      <NiceInput
        label={label}
        value={value == null ? '' : String(value)}
        onChangeText={onChange}
        placeholder={field.placeholder || ''}
        keyboardType={field.type === 'number' ? 'decimal-pad' : 'default'}
        multiline={field.type === 'textarea'}
      />
    );
  }
  return (
    <View>
      <FieldLabel required={field.required}>{label}</FieldLabel>
      {input}
    </View>
  );
}

/** Measurements and photo sets already in the profile. Mounted only while it is wanted, so opening the report loads none of it. */
export function SavedPicker({ kind, userId, fields, onPick, onClose, t }) {
  const { rows, photos, known, error, refresh } = useProfile(userId);
  const isRows = kind === 'rows';
  const items = isRows ? rows.filter(r => fields.some(k => r[k] != null)).sort((a, b) => (a.date < b.date ? 1 : -1)) : photos.filter(p => fields.some(side => p.sides?.[side]));
  return (
    <SavedSheet
      open
      icon={isRows ? Ruler : Images}
      title={t(isRows ? 'weeklyReport.saved.rows' : 'weeklyReport.saved.photos')}
      items={items}
      known={known}
      error={error}
      onRetry={() => refresh({ force: true })}
      onClose={onClose}
      onPick={x => {
        onPick(x);
        onClose();
      }}
      describe={x =>
        isRows ? (
          <Txt size={12} color={UI.textSub}>{fields.filter(k => x[k] != null).map(k => `${t(`weeklyReport.measurements.${k}`)}: ${x[k]}`).join(' · ')}</Txt>
        ) : (
          <Row gap={8} style={{ marginTop: 8 }}>
            {fields.map(side => (
              <View key={side} style={{ flex: 1 }}>
                <SidePhoto uri={photoUrl(x.sides?.[side])} label={t(`weeklyReport.photos.${side}`)} height={90} />
              </View>
            ))}
          </Row>
        )
      }
    />
  );
}

/** Progress photos: one tile for each side the coach asks for. A side holds a picked file, or `{ url }` when it was already uploaded. */
export function ReportPhotos({ config, uris, onChange, common }) {
  const { t, isRTL } = common;
  const [choices, ask] = useChoiceSheet();

  const pick = async (side, camera) => {
    const { status } = await (camera ? ImagePicker.requestCameraPermissionsAsync() : ImagePicker.requestMediaLibraryPermissionsAsync());
    if (status !== 'granted') return Alert.alert(t('weeklyReport.photos.title'), t(camera ? 'profile.photos.cameraDenied' : 'weeklyReport.photos.permission'));
    const options = { mediaTypes: ['images'], quality: 0.8 };
    const result = await (camera ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
    const uri = result.canceled ? null : result.assets?.[0]?.uri;
    if (uri) onChange(prev => ({ ...prev, [side]: uri }));
    return undefined;
  };
  const choose = side =>
    ask({
      title: t(`weeklyReport.photos.${side}`),
      options: [
        { label: t('profile.photos.fromCamera'), icon: Camera, onPress: () => pick(side, true) },
        { label: t('profile.photos.fromLibrary'), icon: ImagePlus, onPress: () => pick(side, false) },
      ],
    });

  return (
    <>
      <Row gap={SPACING[3]} style={{ flexWrap: 'wrap' }}>
        {PHOTO_FIELDS.filter(side => fieldOn(config, 'photos', side)).map(side => {
          const label = t(`weeklyReport.photos.${side}`);
          const photo = uris[side];
          return (
            <View key={side} style={{ width: '46%', flexGrow: 1 }}>
              <SidePhoto uri={photo?.url ? photoUrl(photo.url) : photo} label={`${label}${fieldRequired(config, 'photos', side) ? ' *' : ''}`} height={150} onPress={() => choose(side)} />
              {photo ? (
                <SoftButton
                  size='sm'
                  radius={RADIUS.full}
                  hitSlop={8}
                  accessibilityLabel={`${spoken('delete', isRTL)}, ${label}`}
                  onPress={() => onChange(prev => ({ ...prev, [side]: null }))}
                  style={{ position: 'absolute', top: 6, right: 6, width: 32, height: 32 }}>
                  <X size={15} color={UI.dangerInk} strokeWidth={2.6} />
                </SoftButton>
              ) : null}
            </View>
          );
        })}
      </Row>
      {choices}
    </>
  );
}

let lastUpload = null;

/** Uploads the picked photos and returns them as the report stores them. A retry does not upload the same set twice. */
export async function uploadReportPhotos(uris, { takenAt, weight }) {
  const sides = PHOTO_FIELDS.filter(side => uris[side]);
  const picked = sides.filter(side => !uris[side].url);
  const saved = { front: null, back: null, left: null, right: null, extras: [] };
  for (const side of sides) if (uris[side].url) saved[side] = { url: uris[side].url };
  if (!picked.length) return saved;

  const key = JSON.stringify(picked.map(side => [side, uris[side]]));
  if (lastUpload?.key !== key) {
    const form = new FormData();
    form.append('data', JSON.stringify({ takenAt: takenAt || isoDate(new Date()), weight: weight ?? null, note: '' }));
    for (const side of picked) form.append(side, { uri: uris[side], name: `${side}-${Date.now()}.jpg`, type: 'image/jpeg' });
    const { data } = await apiClient.post('/profile/photos', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000, silentErrors: true });
    lastUpload = { key, sides: data?.sides || {} };
  }
  for (const side of picked) if (lastUpload.sides[side]) saved[side] = { url: lastUpload.sides[side] };
  return saved;
}
