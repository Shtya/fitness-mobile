import React, { useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { CalendarDays, Clock } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, UI, getFont } from '../../helpers/theme';
import { dayKey, formatClock, formatDate, fromDayKey } from '../../helpers/format';

const pad = n => String(n).padStart(2, '0');

/**
 * A date ("YYYY-MM-DD") or time ("HH:mm") that opens the system picker instead of asking people
 * to type the format. Shows the value written for the current language.
 */
export default function DateField({ mode = 'date', value, onChange, placeholder, label, showLabel = false, compact = false, style, minimumDate, maximumDate, openAt }) {
  const { t, isRTL } = useTranslation();
  const [open, setOpen] = useState(false);
  const isTime = mode === 'time';

  const asDate = () => {
    if (!value) return openAt || new Date();
    if (!isTime) return fromDayKey(value) || new Date();
    const [h, m] = String(value).split(':').map(Number);
    const d = new Date();
    d.setHours(Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0, 0, 0);
    return d;
  };

  const shown = value ? (isTime ? formatClock(value, isRTL) : formatDate(value, isRTL, compact ? { day: 'numeric', month: 'short', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })) : '';
  const Icon = isTime ? Clock : CalendarDays;

  return (
    <View>
      {showLabel && label ? (
        <Text style={{ fontFamily: getFont('semiBold', isRTL), fontSize: 11.5, lineHeight: 18, color: UI.textSub, marginBottom: 4, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={[label, shown || placeholder].filter(Boolean).join(', ')}
        onPress={() => setOpen(true)}
        activeOpacity={0.85}
        style={[{ minHeight: 48, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }, style]}>
        <Icon size={16} color={UI.textMuted} strokeWidth={2} />
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: getFont('medium', isRTL), fontSize: 15, lineHeight: 24, color: shown ? UI.text : UI.textMuted, textAlign: isRTL ? 'right' : 'left' }}>
          {shown || placeholder}
        </Text>
      </TouchableOpacity>
      {open ? (
        <DateTimePicker
          value={asDate()}
          mode={mode}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          positiveButton={{ label: t('common.ok'), textColor: COLORS.primary[500] }}
          negativeButton={{ label: t('common.cancel'), textColor: COLORS.primary[500] }}
          locale={isRTL ? 'ar' : 'en'}
          themeVariant={UI.isDark ? 'dark' : 'light'}
          accentColor={COLORS.primary[500]}
          onChange={(event, picked) => {
            setOpen(Platform.OS === 'ios' && event.type !== 'dismissed');
            if (event.type === 'dismissed' || !picked) return;
            onChange(isTime ? `${pad(picked.getHours())}:${pad(picked.getMinutes())}` : dayKey(picked));
          }}
        />
      ) : null}
    </View>
  );
}
