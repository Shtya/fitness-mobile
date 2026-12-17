import React, { useCallback, useEffect, useState } from 'react';
import { AppState, BackHandler, Linking, Modal, Platform, Text, View } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ENV from '../../helpers/env';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { SoftAction } from '../atoms/SoftControls';

const SKIPPED_KEY = 'so7bafit.update.skipped';
/** Ask the server again at most this often when the app comes back to the front. */
const RECHECK_MS = 6 * 60 * 60 * 1000;

/** -1, 0 or 1 for two "1.2.3" versions. */
export function compareVersions(a, b) {
  const pa = String(a || '').split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

const isVersion = v => typeof v === 'string' && /^\d+(\.\d+)*$/.test(v.trim());

/**
 * Tells the user when the store has a newer version.
 * Below `minimum` the popup cannot be closed; below `latest` it can be skipped for that version.
 */
export default function UpdatePrompt() {
  const { t, isRTL } = useTranslation();
  const [info, setInfo] = useState(null); // { latest, required, url, notes }

  const check = useCallback(async () => {
    const current = Constants.expoConfig?.version;
    // Expo Go reports the project's version but cannot install store builds: nothing to offer there.
    if (!isVersion(current) || Constants.appOwnership === 'expo' || Platform.OS === 'web') return;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${ENV.BASE_URL}/public/app-version`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) return;
      const data = await res.json();
      const latest = isVersion(data?.latest) ? data.latest.trim() : null;
      const minimum = isVersion(data?.minimum) ? data.minimum.trim() : null;
      const url = (Platform.OS === 'ios' ? data?.iosUrl : data?.androidUrl) || null;
      if (!url) return;

      const required = !!minimum && compareVersions(current, minimum) < 0;
      const newer = required ? minimum && latest && compareVersions(latest, minimum) > 0 ? latest : minimum : latest;
      if (!newer || compareVersions(current, newer) >= 0) return setInfo(null);
      if (!required && (await AsyncStorage.getItem(SKIPPED_KEY)) === newer) return;
      setInfo({ latest: newer, required, url, notes: data?.notes || '' });
    } catch {
      // Offline or the server is unreachable: ask again next time.
    }
  }, []);

  useEffect(() => {
    let last = Date.now();
    check();
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' || Date.now() - last < RECHECK_MS) return;
      last = Date.now();
      check();
    });
    return () => sub.remove();
  }, [check]);

  // A required update keeps the back button from closing the popup.
  useEffect(() => {
    if (!info?.required) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [info?.required]);

  if (!info) return null;

  const later = async () => {
    await AsyncStorage.setItem(SKIPPED_KEY, info.latest).catch(() => {});
    setInfo(null);
  };
  const update = () => Linking.openURL(info.url).catch(() => {});
  const align = isRTL ? 'right' : 'left';

  return (
    <Modal transparent visible animationType='fade' statusBarTranslucent onRequestClose={info.required ? () => {} : later}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: SPACING[5] }}>
        <View accessibilityRole='alert' style={{ width: '100%', maxWidth: 420, backgroundColor: NEU_PAGE, borderRadius: RADIUS['2xl'], padding: SPACING[5], gap: 8 }}>
          <Text accessibilityRole='header' style={{ fontSize: 17, lineHeight: 28, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>
            {t(info.required ? 'update.requiredTitle' : 'update.title')}
          </Text>
          <Text style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>
            {t(info.required ? 'update.requiredMessage' : 'update.message', { version: info.latest })}
          </Text>
          {info.notes ? (
            <Text style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont('regular', isRTL), color: UI.textSub, textAlign: align }}>{info.notes}</Text>
          ) : null}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12, marginTop: SPACING[3] }}>
            {info.required ? null : (
              <View style={{ flex: 1 }}>
                <SoftAction label={t('update.later')} quiet onPress={later} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <SoftAction label={t('update.now')} onPress={update} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
