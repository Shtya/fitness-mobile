import React from 'react';
import { ScrollView, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Star } from 'lucide-react-native';
import { Soft, SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, readableOn } from '../../helpers/theme';
import { formatDate } from '../../helpers/format';
import { spoken, useTranslation } from '../../helpers/i18n';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import { SettingRow } from '../../components/atoms/SoftControls';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';

import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import { Row, Txt } from '../money/walletParts';

/** A raised card for one part of the report. */
export function SectionCard({ icon: Icon, title, action, children }) {
  return (
    <Soft radius={RADIUS['2xl']} style={{ padding: SPACING[4], gap: 14 }}>
      <Row gap={12}>
        <Soft on='brand' size='sm' radius={RADIUS.lg} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={18} color={readableOn(UI.primary)} strokeWidth={2.2} />
        </Soft>
        <Txt size={15} weight='bold' style={{ flex: 1 }} accessibilityRole='header'>{title}</Txt>
        {action}
      </Row>
      {children}
    </Soft>
  );
}

/** A yes or no question. */
export const SwitchRow = ({ label, description, value, onChange }) => (
  <SettingRow
    title={label}
    hint={description}
    value={!!value}
    onValueChange={v => {
      Haptics.selectionAsync();
      onChange(v);
    }}
  />
);

export const FieldLabel = ({ children, required }) => (
  <Txt weight='semiBold' color={UI.textSub} style={{ marginBottom: 6 }}>
    {children}
    {required ? <Text style={{ color: UI.dangerInk }}> *</Text> : null}
  </Txt>
);

export function NiceInput({ isRTL: _, fontRegular: __, label, multiline, ...rest }) {
  return <SoftInput accessibilityLabel={label} multiline={multiline} inputStyle={multiline ? { minHeight: 84 } : null} {...rest} />;
}

/** One to five stars; the meaning of the chosen one is written beside them. */
export function RatingStars({ value, onChange }) {
  const { t, isRTL } = useTranslation();
  return (
    <Soft up={false} size='sm' radius={RADIUS.field} style={{ padding: 10 }}>
      <Row gap={4} style={{ flexWrap: 'wrap' }}>
        {[1, 2, 3, 4, 5].map(n => (
          <SoftButton
            key={n}
            size='sm'
            radius={RADIUS.full}
            accessibilityLabel={`${spoken('rate', isRTL)} ${n}/5`}
            accessibilityState={{ selected: n === value }}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(n);
            }}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Star size={21} color={n <= value ? UI.warning : UI.textFaint} fill={n <= value ? UI.warning : 'transparent'} strokeWidth={1.8} />
          </SoftButton>
        ))}
        {value > 0 ? <Txt size={12.5} weight='bold' color={UI.primaryInk} style={{ marginHorizontal: 6 }}>{t(`weeklyReport.stars.${value}`)}</Txt> : null}
      </Row>
    </Soft>
  );
}

const TONES = { wait: 'warningInk', error: 'dangerInk', ok: 'successInk' };

/** What happened to the report: sent, waiting on the phone, or refused. */
export function Note({ tone, icon: Icon, children, action, onAction }) {
  const color = UI[TONES[tone]];
  return (
    <Soft up={false} size='sm' radius={RADIUS.lg} style={{ padding: 12 }}>
      <Row>
        <Icon size={17} color={color} />
        <Txt weight='semiBold' color={color} accessibilityRole={tone === 'error' ? 'alert' : undefined} style={{ flex: 1 }}>{children}</Txt>
        {action ? (
          <SoftButton size='sm' radius={RADIUS.full} onPress={onAction} style={{ minHeight: 44, paddingHorizontal: 14 }}>
            <Txt weight='bold' color={color}>{action}</Txt>
          </SoftButton>
        ) : null}
      </Row>
    </Soft>
  );
}

export function ReportSkeleton({ cards = 3, lines = 3 }) {
  return (
    <Pulse style={{ gap: SPACING[4] }}>
      {Array.from({ length: cards }, (_, i) => (
        <Soft key={i} radius={RADIUS['2xl']} style={{ padding: SPACING[4], gap: 14 }}>
          <Row gap={12}>
            <Bone w={40} h={40} radius={RADIUS.lg} />
            <Bone w='45%' h={14} />
          </Row>
          {Array.from({ length: lines }, (_unused, n) => <Bone key={n} w='100%' h={46} radius={RADIUS.field} />)}
        </Soft>
      ))}
    </Pulse>
  );
}

/** Something already saved in the profile, to use in this report instead of entering it again. */
export function SavedSheet({ open, icon, title, items, known, error, onRetry, describe, onPick, onClose }) {
  const { t, isRTL } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={icon} title={title} height={0.7}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[2], paddingBottom: SPACING[6], gap: 12 }}>
        {items.map(x => (
          <SoftButton
            key={x.id}
            size='sm'
            radius={RADIUS.xl}
            onPress={() => {
              Haptics.selectionAsync();
              onPick(x);
            }}
            style={{ minHeight: 58, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'stretch', justifyContent: 'center' }}>
            <Txt size={14} weight='bold'>{formatDate(x.date || x.takenAt, isRTL)}</Txt>
            {describe(x)}
          </SoftButton>
        ))}
        {items.length ? null : known ? (
          <StateView compact icon={icon} title={t('weeklyReport.saved.empty')} />
        ) : error ? (
          <LoadErrorView compact onRetry={onRetry} />
        ) : (
          <Pulse style={{ gap: 12 }}>{[0, 1, 2].map(i => <Bone key={i} w='100%' h={58} radius={RADIUS.xl} />)}</Pulse>
        )}
      </ScrollView>
    </SoftSheet>
  );
}

