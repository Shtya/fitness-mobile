import React, { forwardRef, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { softStyle } from '../../helpers/NeuRaised';
import { RADIUS, UI, getFont } from '../../helpers/theme';
import { useTranslation } from '../../helpers/i18n';

/** A text field pressed into the page. `before` and `after` are drawn inside it, `error` under it. */
export default forwardRef(function SoftInput({ label, error, before, after, style, inputStyle, multiline, onFocus, onBlur, radius = RADIUS.field, ...rest }, ref) {
  const { isRTL } = useTranslation();
  const [focused, setFocused] = useState(false);
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={style}>
      {label ? <Text style={{ fontSize: 12.5, lineHeight: 20, marginBottom: 6, fontFamily: getFont('semiBold', isRTL), color: UI.textSub, textAlign: align }}>{label}</Text> : null}
      <View
        style={[
          softStyle(false, { size: 'sm', radius }),
          { flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: multiline ? 'flex-end' : 'center', gap: 8, minHeight: 50, paddingHorizontal: 14, borderWidth: 1.5, borderColor: error ? UI.danger : focused ? UI.primary : 'transparent' },
        ]}>
        {before}
        <TextInput
          ref={ref}
          accessibilityLabel={label || rest.placeholder}
          placeholderTextColor={UI.textMuted}
          underlineColorAndroid='transparent'
          multiline={multiline}
          {...rest}
          onFocus={e => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            { flex: 1, fontSize: 15, lineHeight: 22, paddingVertical: 12, fontFamily: getFont('medium', isRTL), color: UI.text, textAlign: align, writingDirection: isRTL ? 'rtl' : 'ltr' },
            Platform.OS === 'android' ? { includeFontPadding: false, textAlignVertical: multiline ? 'top' : 'center' } : null,
            inputStyle,
          ]}
        />
        {after}
      </View>
      {error ? <Text accessibilityRole='alert' style={{ fontSize: 12, lineHeight: 19, marginTop: 4, fontFamily: getFont('medium', isRTL), color: UI.dangerInk, textAlign: align }}>{error}</Text> : null}
    </View>
  );
});
