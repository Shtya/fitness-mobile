import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, MapPin, Search } from 'lucide-react-native';
import { placeName, searchCities } from '../../helpers/cities';
import { useTranslation } from '../../helpers/i18n';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { softStyle } from '../../helpers/NeuRaised';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import { SoftAction } from '../../components/atoms/SoftControls';

/** The city the prayer times are for: from the list, or typed when it is not in it. */
export default function CitySheet({ visible, value, onPick, onClose }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState('');
  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setCountry('');
  }, [visible]);
  const list = searchCities(query);
  return (
    <SoftSheet visible={visible} onClose={onClose} icon={MapPin} title={t('notifSettings.reminder.city')} subtitle={t('notifSettings.reminder.cityHint')} height={0.85}>
      <View style={{ paddingHorizontal: SPACING[4], paddingTop: 6, paddingBottom: SPACING[3] }}>
        <SoftInput value={query} onChangeText={setQuery} placeholder={t('notifSettings.reminder.citySearch')} maxLength={60} before={<Search size={17} color={UI.textSub} strokeWidth={2.2} />} />
      </View>
      <FlatList
        data={list}
        keyExtractor={x => `${x.country}/${x.city}`}
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: 4, paddingBottom: insets.bottom + SPACING[5], gap: 10 }}
        renderItem={({ item }) => {
          const chosen = item.city === value.city && item.country === value.country;
          return (
            <Pressable
              accessibilityRole='radio'
              accessibilityState={{ checked: chosen }}
              onPress={() => onPick({ city: item.city, country: item.country })}
              style={({ pressed }) => [softStyle(!pressed && !chosen, { size: 'sm', radius: RADIUS.card }), { minHeight: 52, paddingHorizontal: 16, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }]}>
              <Text style={{ flex: 1, fontSize: 14, lineHeight: 23, fontFamily: getFont(chosen ? 'bold' : 'semiBold', isRTL), color: chosen ? UI.primaryInk : UI.text, textAlign: isRTL ? 'right' : 'left' }}>{placeName(item, isRTL)}</Text>
              {chosen ? <Check size={17} color={UI.primaryInk} strokeWidth={2.6} /> : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={{ gap: SPACING[4] }}>
            <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{t('notifSettings.reminder.cityMissing')}</Text>
            <SoftInput label={t('notifSettings.reminder.country')} value={country} onChangeText={setCountry} maxLength={60} placeholder='Spain' />
            <SoftAction label={t('common.save')} disabled={!country.trim()} onPress={() => onPick({ city: query.trim(), country: country.trim() })} />
          </View>
        }
      />
    </SoftSheet>
  );
}
