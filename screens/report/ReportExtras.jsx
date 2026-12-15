import React from 'react';
import { Alert, Image, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Camera, X } from 'lucide-react-native';
import apiClient from '../../helpers/apiClient';
import { COLORS, RADIUS, SPACING } from '../../helpers/theme';
import { neuRaisedStyle, NEU_BG } from '../../helpers/NeuRaised';
import { PHOTO_FIELDS, fieldOn, fieldRequired, isoDate, sectionOrder } from '../../helpers/weeklyReportForm';

/** Shows its children in the order the coach chose. Children without a `sectionId` stay at the end. */
export function SectionStack({ config, children }) {
  return React.Children.toArray(children)
    .map((child, i) => [child.props?.sectionId ? sectionOrder(config, child.props.sectionId) : 1000, i, child])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([, , child]) => child);
}

/** One question the coach added. `parts` are the form's own inputs, so it looks like the rest. */
export function CustomQuestion({ field, value, onChange, parts, common }) {
  const { SwitchRow, FieldLabel, NiceInput, RatingStars } = parts;
  const { t, isRTL, fontMedium, fontRegular } = common;
  const label = field.label || '—';

  if (field.type === 'boolean') {
    return <SwitchRow label={label} value={!!value} onChange={onChange} isRTL={isRTL} fontMedium={fontMedium} fontRegular={fontRegular} />;
  }

  let input;
  if (field.type === 'rating') {
    input = <RatingStars value={Number(value) || 0} onChange={onChange} isRTL={isRTL} fontMedium={fontMedium} t={t} />;
  } else if (field.type === 'select' && field.options?.length) {
    input = (
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 8 }}>
        {field.options.map(option => {
          const on = value === option;
          return (
            <TouchableOpacity
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => {
                Haptics.selectionAsync();
                onChange(on ? '' : option);
              }}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 14,
                borderRadius: RADIUS.lg,
                borderWidth: on ? 2 : 1,
                borderColor: on ? COLORS.primary[600] : COLORS.border,
                backgroundColor: NEU_BG,
              }}>
              <Text style={{ fontSize: 13, fontFamily: fontMedium, color: COLORS.text }}>{option}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  } else {
    input = (
      <NiceInput
        value={value == null ? '' : String(value)}
        onChangeText={onChange}
        placeholder={field.placeholder || ''}
        keyboardType={field.type === 'number' ? 'decimal-pad' : 'default'}
        multiline={field.type === 'textarea'}
        isRTL={isRTL}
        fontRegular={fontRegular}
      />
    );
  }
  return (
    <View style={{ marginTop: SPACING[2] }}>
      <FieldLabel required={field.required} isRTL={isRTL} fontMedium={fontMedium}>
        {label}
      </FieldLabel>
      {input}
    </View>
  );
}

/** Progress photos: one tile for each side the coach asks for. `uris` is { front, back, right, left }. */
export function ReportPhotos({ config, uris, onChange, common }) {
  const { t, isRTL, fontMedium } = common;

  const pick = async side => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('weeklyReport.photos.title'), t('weeklyReport.photos.permission'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    const uri = result.canceled ? null : result.assets?.[0]?.uri;
    if (uri) onChange(prev => ({ ...prev, [side]: uri }));
  };

  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 10 }}>
      {PHOTO_FIELDS.filter(side => fieldOn(config, 'photos', side)).map(side => {
        const label = t(`weeklyReport.photos.${side}`);
        const uri = uris[side];
        return (
          <View key={side} style={{ width: '47%', flexGrow: 1 }}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => pick(side)}
              activeOpacity={0.8}
              style={[neuRaisedStyle(NEU_BG, 0.6, RADIUS.lg), { height: 150, alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' }]}>
              {uri ? (
                <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              ) : (
                <>
                  <Camera size={24} color={COLORS.primary[500]} />
                  <Text style={{ fontSize: 12, fontFamily: fontMedium, color: COLORS.text }}>
                    {label}
                    {fieldRequired(config, 'photos', side) ? <Text style={{ color: COLORS.destructive }}> *</Text> : null}
                  </Text>
                </>
              )}
            </TouchableOpacity>
            {uri ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t('weeklyReport.photos.remove')}
                hitSlop={8}
                onPress={() => onChange(prev => ({ ...prev, [side]: null }))}
                style={{ position: 'absolute', top: 6, right: 6, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)' }}>
                <X size={16} color="#ffffff" />
              </TouchableOpacity>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

let lastUpload = null;

/** Uploads the picked photos and returns them as the report stores them. A retry does not upload the same set twice. */
export async function uploadReportPhotos(uris, { takenAt, weight }) {
  const picked = PHOTO_FIELDS.filter(side => uris[side]);
  const none = { front: null, back: null, left: null, right: null, extras: [] };
  if (!picked.length) return none;

  const key = JSON.stringify(uris);
  if (lastUpload?.key !== key) {
    const form = new FormData();
    form.append('data', JSON.stringify({ takenAt: takenAt || isoDate(new Date()), weight: weight ?? null, note: '' }));
    for (const side of picked) form.append(side, { uri: uris[side], name: `${side}-${Date.now()}.jpg`, type: 'image/jpeg' });
    const { data } = await apiClient.post('/profile/photos', form, { headers: { 'Content-Type': 'multipart/form-data' }, silentErrors: true });
    lastUpload = { key, sides: data?.sides || {} };
  }
  const saved = Object.fromEntries(picked.map(side => [side, lastUpload.sides[side] ? { url: lastUpload.sides[side] } : null]));
  return { ...none, ...saved };
}
