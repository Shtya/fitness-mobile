import React, { memo } from 'react';
import { Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Soft, SoftButton } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont, readableOn } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';
import ToggleSwitch from './ToggleSwitch';

/** One choice out of a few: raised, and pressed in the brand color when it is the chosen one. */
export const Chip = memo(function Chip({ label, icon: Icon, selected, onPress, color, role = 'radio', style }) {
  const { isRTL } = useTranslation();
  const ink = selected ? readableOn(COLORS.primary[500]) : UI.textSub;
  return (
    <SoftButton
      accessibilityRole={role}
      accessibilityState={role === 'checkbox' ? { checked: !!selected } : { selected: !!selected }}
      selected={selected}
      selectedOn='brand'
      size='sm'
      radius={RADIUS.full}
      onPress={() => {
        Haptics.selectionAsync();
        onPress?.();
      }}
      style={[{ minHeight: 42, flexDirection: isRTL ? 'row-reverse' : 'row', gap: 7, paddingHorizontal: 16 }, style]}>
      {Icon ? <Icon size={15} color={selected ? ink : color || UI.textSub} strokeWidth={2.3} /> : null}
      <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 21, fontFamily: getFont(selected ? 'bold' : 'semiBold', isRTL), color: ink }}>{label}</Text>
    </SoftButton>
  );
});

/** Chips that wrap. `value` is an id, or a list of ids when several can be chosen. */
export function Chips({ options, value, onChange, style }) {
  const { isRTL } = useTranslation();
  const many = Array.isArray(value);
  return (
    <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 12 }, style]}>
      {options.map(o => (
        <Chip key={String(o.id)} role={many ? 'checkbox' : 'radio'} label={o.label} icon={o.icon} color={o.color} selected={many ? value.includes(o.id) : value === o.id} onPress={() => onChange(many ? (value.includes(o.id) ? value.filter(x => x !== o.id) : [...value, o.id]) : o.id)} />
      ))}
    </View>
  );
}

/** A title over a part of a form. */
export function FieldLabel({ children, hint, style }) {
  const { isRTL } = useTranslation();
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={[{ marginBottom: 10 }, style]}>
      <Text style={{ fontSize: 13.5, lineHeight: 22, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>{children}</Text>
      {hint ? <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>{hint}</Text> : null}
    </View>
  );
}

/** The main button (brand) or the quiet one beside it. */
export function SoftAction({ label, icon: Icon, onPress, quiet, danger, disabled, style }) {
  const { isRTL } = useTranslation();
  const ink = danger ? UI.dangerInk : quiet ? UI.text : UI.onButton;
  return (
    <SoftButton
      on={quiet || danger ? 'surface' : 'brand'}
      bg={quiet || danger ? undefined : UI.buttonColors[0]}
      radius={RADIUS.button}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      style={[{ minHeight: 52, flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, paddingHorizontal: 18 }, style]}>
      {Icon ? <Icon size={17} color={ink} strokeWidth={2.4} /> : null}
      <Text numberOfLines={1} style={{ fontSize: 14.5, lineHeight: 24, fontFamily: getFont('bold', isRTL), color: ink }}>{label}</Text>
    </SoftButton>
  );
}

/** An icon, what it is and a line about it, then its control. `onValueChange` draws a switch. */
export function SettingRow({ icon: Icon, title, hint, value, onValueChange, disabled, children, style }) {
  const { isRTL } = useTranslation();
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12, minHeight: 56, opacity: disabled ? 0.55 : 1 }, style]}>
      {Icon ? (
        <Soft size='sm' radius={RADIUS.lg} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={18} color={UI.primaryInk} strokeWidth={2.2} />
        </Soft>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('semiBold', isRTL), color: UI.text, textAlign: align }}>{title}</Text>
        {hint ? <Text style={{ fontSize: 12, lineHeight: 19, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>{hint}</Text> : null}
      </View>
      {onValueChange ? <ToggleSwitch value={value} onValueChange={onValueChange} disabled={disabled} accessibilityLabel={title} /> : children}
    </View>
  );
}

/** A raised card with an optional title. */
export function Card({ title, hint, children, style }) {
  return (
    <Soft radius={RADIUS['2xl']} style={[{ padding: SPACING[4] }, style]}>
      {title ? <FieldLabel hint={hint}>{title}</FieldLabel> : null}
      {children}
    </Soft>
  );
}
