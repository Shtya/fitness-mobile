import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { Users } from 'lucide-react-native';
import { Soft } from '../../helpers/NeuRaised';
import { RADIUS, UI, getFont, readableOn } from '../../helpers/theme';

/** A person (or a group) as a raised disc with their initial. `online` adds a green dot. */
export default memo(function Avatar({ name, group = false, size = 46, online = false, on }) {
  const initial = (name || '').trim()[0]?.toUpperCase() || '?';
  const header = on === 'header';
  return (
    <View style={{ width: size, height: size }}>
      <Soft on={header ? 'header' : 'brand'} size='sm' radius={RADIUS.full} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {group ? (
          <Users size={size * 0.42} color={header ? UI.onHeader : UI.onPrimary} strokeWidth={2} />
        ) : (
          <Text allowFontScaling={false} style={{ fontSize: size * 0.4, lineHeight: size * 0.66, fontFamily: getFont('bold', /[؀-ۿ]/.test(initial)), color: header ? UI.onHeader : readableOn(UI.primary) }}>{initial}</Text>
        )}
      </Soft>
      {online ? <View style={{ position: 'absolute', bottom: 0, end: 0, width: size * 0.28, height: size * 0.28, borderRadius: RADIUS.full, backgroundColor: UI.success, borderWidth: 2, borderColor: header ? UI.onHeader : UI.card }} /> : null}
    </View>
  );
});
