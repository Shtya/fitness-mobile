import React, { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, SoftButton } from '../../helpers/NeuRaised';
import { UI, RADIUS, SPACING, getFont } from '../../helpers/theme';

/**
 * A list of choices from the bottom, with Cancel always shown. Use it instead of Alert when there
 * are more than two choices: Android shows at most three Alert buttons and drops the rest.
 * Back, a tap outside and Cancel all close it.
 *
 *   const [sheet, ask] = useChoiceSheet();
 *   ask({ title, message, options: [{ label, icon, onPress, destructive, selected }] });
 *   return <>{...}{sheet}</>;
 */
export function useChoiceSheet() {
  const [choice, setChoice] = useState(null);
  const close = useCallback(() => setChoice(null), []);
  const sheet = <ChoiceSheet choice={choice} onClose={close} />;
  return [sheet, setChoice];
}

function ChoiceSheet({ choice, onClose }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const align = isRTL ? 'right' : 'left';

  return (
    <Modal visible={!!choice} transparent animationType='fade' statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole='button' accessibilityLabel={t('common.cancel')} onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.5)' }} />
        {choice ? (
          <View style={{ maxHeight: '80%', backgroundColor: NEU_PAGE, borderTopLeftRadius: RADIUS['2xl'], borderTopRightRadius: RADIUS['2xl'], paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 6 }}>
            <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: RADIUS.full, backgroundColor: UI.border, marginBottom: 12 }} />
            <View style={{ paddingHorizontal: SPACING[5], gap: 4, paddingBottom: 8 }}>
              {choice.title ? <Text accessibilityRole='header' style={{ fontFamily: getFont('bold', isRTL), fontSize: 17, lineHeight: 28, color: UI.text, textAlign: align }}>{choice.title}</Text> : null}
              {choice.message ? <Text style={{ fontFamily: getFont('medium', isRTL), fontSize: 13, lineHeight: 21, color: UI.textSub, textAlign: align }}>{choice.message}</Text> : null}
            </View>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingVertical: 10, gap: 14 }} showsVerticalScrollIndicator={false}>
              {choice.options.map((o, i) => {
                const color = o.destructive ? UI.dangerInk : o.selected ? UI.primaryInk : UI.text;
                const Icon = o.icon;
                return (
                  <SoftButton
                    key={i}
                    selected={!!o.selected}
                    accessibilityState={{ selected: !!o.selected }}
                    radius={RADIUS.button}
                    onPress={() => {
                      onClose();
                      o.onPress?.();
                    }}
                    style={{ minHeight: 54, flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'flex-start', gap: 12, paddingHorizontal: 18, paddingVertical: 8 }}>
                    {Icon ? <Icon size={18} color={color} strokeWidth={2.2} /> : null}
                    <Text style={{ flex: 1, fontFamily: getFont('semiBold', isRTL), fontSize: 15, lineHeight: 24, color, textAlign: align }}>{o.label}</Text>
                    {o.selected ? <Check size={18} color={UI.primaryInk} strokeWidth={2.6} /> : null}
                  </SoftButton>
                );
              })}
            </ScrollView>
            <Pressable accessibilityRole='button' onPress={onClose} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: getFont('bold', isRTL), fontSize: 14, lineHeight: 23, color: UI.textSub }}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
