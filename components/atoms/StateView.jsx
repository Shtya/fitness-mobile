import React from 'react';
import { Text } from 'react-native';
import Reanimated, { FadeIn } from 'react-native-reanimated';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { Soft, SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';

/** What a screen shows instead of its content: nothing here yet, or it could not be loaded. */
export default function StateView({ icon: Icon, title, hint, actionLabel, actionIcon: ActionIcon, onAction, children, style }) {
  const { isRTL } = useTranslation();
  return (
    <Reanimated.View
      entering={FadeIn.duration(300)}
      style={[{ alignItems: 'center', justifyContent: 'center', paddingVertical: 64, paddingHorizontal: SPACING[6] }, style]}>
      <Soft up={false} size='md' radius={RADIUS.full} style={{ width: 104, height: 104, alignItems: 'center', justifyContent: 'center', marginBottom: SPACING[5] }}>
        <Soft size='sm' radius={RADIUS.full} style={{ width: 72, height: 72, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={30} color={UI.primaryInk} strokeWidth={1.8} />
        </Soft>
      </Soft>
      <Text style={{ fontSize: 16, lineHeight: 26, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: 'center' }}>{title}</Text>
      {hint ? (
        <Text style={{ marginTop: 4, fontSize: 13, lineHeight: 21, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: 'center' }}>{hint}</Text>
      ) : null}
      {onAction ? (
        <SoftButton
          on='brand'
          bg={UI.buttonColors[0]}
          radius={RADIUS.button}
          onPress={onAction}
          style={{
            marginTop: SPACING[5],
            minHeight: 48,
            flexDirection: isRTL ? 'row-reverse' : 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: SPACING[6],
          }}>
          {ActionIcon ? <ActionIcon size={16} color={UI.onButton} strokeWidth={2.4} /> : null}
          <Text style={{ fontSize: 14, lineHeight: 22, fontFamily: getFont('bold', isRTL), color: UI.onButton }}>{actionLabel}</Text>
        </SoftButton>
      ) : null}
      {children}
    </Reanimated.View>
  );
}

/** The content could not be loaded: says so and offers another try. */
export function LoadErrorView({ onRetry, style }) {
  const { t } = useTranslation();
  return (
    <StateView
      icon={WifiOff}
      title={t('common.loadFailedTitle')}
      hint={t('common.loadFailedHint')}
      actionLabel={t('common.retry')}
      actionIcon={RefreshCw}
      onAction={onRetry}
      style={style}
    />
  );
}
