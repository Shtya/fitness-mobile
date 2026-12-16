import React from 'react';
import { Switch } from 'react-native';
import { UI, withAlpha } from '../../helpers/theme';

/**
 * The app's on/off switch. Off: a grey track that stands out from any card in light or dark mode.
 * On: the brand colour. `onColor` overrides the on colour (e.g. success for notification toggles).
 */
export default function ToggleSwitch({ value, onValueChange, disabled, onColor, accessibilityLabel, style }) {
  const on = onColor || UI.primary;
  const offTrack = withAlpha(UI.text, UI.isDark ? 0.28 : 0.22);
  return (
    <Switch
      value={!!value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      trackColor={{ false: offTrack, true: on }}
      thumbColor={value ? '#ffffff' : UI.isDark ? '#cbd5e1' : '#ffffff'}
      ios_backgroundColor={offTrack}
      style={style}
    />
  );
}
