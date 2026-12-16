import React, { memo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { AlertTriangle, Check, CloudOff, CloudUpload, RefreshCw } from 'lucide-react-native';
import { SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';

/** What to say about a store (helpers/syncStore.js). */
export const syncOf = ({ online, waiting, refreshing, failed, known }) => {
  const refused = waiting.filter(x => x.refused).length;
  return { online, waiting: waiting.length - refused, refused, refreshing, failed: failed && known };
};

/**
 * One line that says where the changes are: on the phone, on their way, or saved.
 *   ns      where its texts are
 *   quiet   says nothing while everything is as it should be
 */
export default memo(function SyncLine({ online, syncing, waiting = 0, refused = 0, refreshing, failed, ns = 'sync', quiet, onRetry, style }) {
  const { t, isRTL } = useTranslation();
  const state = refused ? 'refused' : !online ? 'offline' : syncing && waiting ? 'syncing' : waiting ? 'waiting' : refreshing ? 'updating' : failed ? 'stale' : 'saved';
  if (quiet && (state === 'saved' || state === 'updating')) return null;
  const { Icon, color } = {
    refused: { Icon: AlertTriangle, color: UI.dangerInk },
    offline: { Icon: CloudOff, color: UI.warningInk },
    syncing: { color: UI.primaryInk },
    waiting: { Icon: CloudUpload, color: UI.warningInk },
    updating: { color: UI.textSub },
    stale: { Icon: RefreshCw, color: UI.warningInk },
    saved: { Icon: Check, color: UI.successInk },
  }[state];
  const text = t(`${ns}.${state === 'offline' && waiting ? 'offlineWaiting' : state}`, { count: refused || waiting });
  const retry = state === 'waiting' || state === 'stale' || (state === 'refused' && online);
  return (
    <View accessibilityLiveRegion='polite' style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, minHeight: 36, marginHorizontal: SPACING[5], marginBottom: SPACING[3] }, style]}>
      <View style={{ width: 20, alignItems: 'center' }}>{Icon ? <Icon size={16} color={color} strokeWidth={2.4} /> : <ActivityIndicator size={15} color={UI.primaryFg} />}</View>
      <Text numberOfLines={2} style={{ flex: 1, fontSize: 12.5, lineHeight: 20, fontFamily: getFont('semiBold', isRTL), color, textAlign: isRTL ? 'right' : 'left' }}>{text}</Text>
      {retry ? (
        <SoftButton size='sm' radius={RADIUS.full} hitSlop={6} onPress={onRetry} style={{ height: 34, paddingHorizontal: 14 }}>
          <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('bold', isRTL), color: UI.primaryInk }}>{t(state === 'stale' ? 'common.retry' : 'sync.now')}</Text>
        </SoftButton>
      ) : null}
    </View>
  );
});
