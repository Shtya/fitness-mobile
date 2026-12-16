import React, { useEffect, useState } from 'react';
import { BackHandler, Keyboard, Pressable, Text, View } from 'react-native';
import Reanimated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { SoftAction } from './SoftControls';

let show = null;

/** React Native's Alert in the app's own look: the same call. Two buttons sit side by side, more are stacked. */
export const Alert = {
  alert(title, message, buttons) {
    show?.({ title, message, buttons });
  },
};

/** Shows them. One in the app and one in the sign-in screens, over everything else there. */
export default function SoftAlertHost() {
  const { t, isRTL } = useTranslation();
  const [item, setItem] = useState(null);
  useEffect(() => {
    const mine = next => {
      Keyboard.dismiss();
      setItem(next);
    };
    show = mine;
    return () => {
      // On the way out of one screen, the next one's may already be in place.
      if (show === mine) show = null;
    };
  }, []);

  const buttons = item?.buttons?.length ? item.buttons : [{ text: t('common.ok') }];
  const press = button => {
    setItem(null);
    button?.onPress?.();
  };
  const cancel = item?.buttons?.find(b => b.style === 'cancel');
  const open = !!item;
  useEffect(() => {
    if (!open) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setItem(null);
      cancel?.onPress?.();
      return true;
    });
    return () => sub.remove();
  }, [open, cancel]);

  if (!item) return null;
  const align = isRTL ? 'right' : 'left';
  return (
    <Reanimated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(130)} accessibilityViewIsModal style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 11000, justifyContent: 'center', alignItems: 'center', padding: SPACING[5] }}>
      <Pressable accessibilityRole='button' accessibilityLabel={t('common.close')} onPress={() => press(cancel)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
      <Reanimated.View entering={ZoomIn.duration(190)} accessibilityRole='alert' style={{ width: '100%', maxWidth: 420 }}>
        <View style={{ backgroundColor: NEU_PAGE, borderRadius: RADIUS['2xl'], padding: SPACING[5], gap: 8 }}>
          <Text accessibilityRole='header' style={{ fontSize: 17, lineHeight: 28, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>{item.title}</Text>
          {item.message ? <Text style={{ fontSize: 14, lineHeight: 23, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>{item.message}</Text> : null}
          {/* Two side by side; three or more one under the other, so no label is cut. */}
          <View style={{ flexDirection: buttons.length > 2 ? 'column' : isRTL ? 'row-reverse' : 'row', gap: 12, marginTop: SPACING[3] }}>
            {buttons.map(b => (
              <View key={b.text} style={buttons.length > 2 ? null : { flex: 1 }}>
                <SoftAction label={b.text} quiet={b.style === 'cancel'} danger={b.style === 'destructive'} onPress={() => press(b)} />
              </View>
            ))}
          </View>
        </View>
      </Reanimated.View>
    </Reanimated.View>
  );
}
