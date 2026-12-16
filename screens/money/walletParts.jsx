import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Banknote, Coins, HandCoins, Landmark, Receipt, Smartphone, Wallet } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { formatDate, fromDayKey } from '../../helpers/format';
import { Soft, SoftButton, softStyle } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, UI, getFont, readableOn } from '../../helpers/theme';
import { POCKETS } from '../../helpers/walletRules';
import DateField from '../../components/atoms/DateField';

export const TYPES = ['money', 'expense', 'lent', 'gold'];
export const TYPE_ICONS = { money: Wallet, gold: Coins, lent: HandCoins, expense: Receipt };
export const POCKET_ICONS = { cash: Banknote, wallet: Smartphone, bank: Landmark };
/** A color for each kind of entry, the same on every brand: they carry a meaning. */
export const typeInk = type => ({ money: UI.successInk, gold: UI.warningInk, lent: UI.infoInk, expense: UI.dangerInk })[type];
export const typeFill = type => ({ money: UI.success, gold: UI.warning, lent: UI.info, expense: UI.danger })[type];

/** How money, weights and days are written here. */
export function useWords() {
  const { t, isRTL } = useTranslation();
  return useMemo(() => {
    // Without the mark an Arabic line puts the minus on the wrong side of the number.
    const num = (v, digits = 2) => `${Number(v) < 0 ? '‎' : ''}${Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: digits })}`;
    return {
      num,
      money: v => (v == null ? '—' : `${num(v)} ${t('wallet.egp')}`),
      usd: v => `‎$${num(v)}`,
      grams: v => `${num(v, 3)} ${t('common.g')}`,
      karat: k => t('wallet.karatOf', { karat: k }),
      day: key => (key ? formatDate(fromDayKey(key), isRTL) : ''),
    };
  }, [t, isRTL]);
}

/** Text that follows the reading direction. */
export function Txt({ size = 13, weight = 'medium', color = UI.text, center, end, style, ...rest }) {
  const { isRTL } = useTranslation();
  const start = isRTL ? 'right' : 'left';
  const far = isRTL ? 'left' : 'right';
  return <Text {...rest} style={[{ fontSize: size, lineHeight: Math.round(size * 1.6), fontFamily: getFont(weight, isRTL), color, textAlign: center ? 'center' : end ? far : start }, style]} />;
}

export function Row({ gap = 10, style, ...rest }) {
  const { isRTL } = useTranslation();
  return <View {...rest} style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap }, style]} />;
}

/** Cash, mobile wallet or bank, each with what is in it. Without `value` each one is a button. */
export function PocketPicker({ value, onChange, pockets }) {
  const { t } = useTranslation();
  const { num } = useWords();
  const choosing = value !== undefined;
  return (
    <Row gap={12}>
      {POCKETS.map(key => {
        const Icon = POCKET_ICONS[key];
        const on = value === key;
        const ink = on ? readableOn(COLORS.primary[500]) : UI.text;
        return (
          <SoftButton
            key={key}
            size='sm'
            selected={on}
            selectedOn='brand'
            radius={RADIUS.lg}
            accessibilityRole={choosing ? 'radio' : 'button'}
            accessibilityState={choosing ? { selected: on } : undefined}
            accessibilityLabel={`${t(`wallet.pockets.${key}`)}, ${num(pockets?.[key])}`}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(key);
            }}
            style={{ flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 6, gap: 2 }}>
            <Icon size={18} color={on ? ink : UI.textSub} strokeWidth={2.2} />
            <Txt center size={11.5} color={on ? ink : UI.textSub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t(`wallet.pockets.${key}`)}</Txt>
            <Txt center weight='bold' size={13} color={Number(pockets?.[key]) < 0 && !on ? UI.dangerInk : ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{num(pockets?.[key])}</Txt>
          </SoftButton>
        );
      })}
    </Row>
  );
}

export function DayInput({ label, value, onChange, maximumDate }) {
  return (
    <View>
      <Txt size={12.5} weight='semiBold' color={UI.textSub} style={{ marginBottom: 6 }}>{label}</Txt>
      <DateField label={label} value={value} onChange={onChange} maximumDate={maximumDate} style={[softStyle(false, { size: 'sm', radius: RADIUS.field }), { minHeight: 50, paddingHorizontal: 14 }]} />
    </View>
  );
}

export function TypeIcon({ type, size = 44 }) {
  const Icon = TYPE_ICONS[type];
  return (
    <Soft size='sm' radius={RADIUS.lg} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Icon size={Math.round(size * 0.44)} color={typeInk(type)} strokeWidth={2.2} />
    </Soft>
  );
}
