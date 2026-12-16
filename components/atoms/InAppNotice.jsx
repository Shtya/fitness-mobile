import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, PanResponder, Pressable, Text, View } from 'react-native';
import Reanimated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Bell, MessageCircle } from 'lucide-react-native';
import NotificationService from '../../helpers/NotificationService';
import { getPrefs } from '../../helpers/prefsStore';
import { messagePreview } from '../../helpers/chatText';
import { useTranslation } from '../../helpers/i18n';
import { Soft, softStyle } from '../../helpers/NeuRaised';
import { RADIUS, UI, getFont } from '../../helpers/theme';

const SHOW_MS = 4500;

/** A message or a notification that arrives while the app is open, over any screen. */
export default function InAppNotice({ onPress }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState(null);

  useEffect(
    () =>
      NotificationService.onNotice(next => {
        const { showPreview, vibration } = getPrefs();
        const body = next.body ?? (showPreview ? messagePreview(next.message, t) : t('chat.newMessage'));
        if (vibration) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        AccessibilityInfo.announceForAccessibility([next.title, body].filter(Boolean).join('. '));
        setItem({ ...next, body, key: `${Date.now()}` });
      }),
    [t],
  );
  useEffect(() => {
    if (!item) return undefined;
    const timer = setTimeout(() => setItem(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [item]);

  const pull = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy < -6,
      onPanResponderRelease: (_, g) => g.dy < -10 && setItem(null),
    }),
  ).current;

  if (!item) return null;
  const Icon = item.kind === 'chat' ? MessageCircle : Bell;
  const align = isRTL ? 'right' : 'left';
  return (
    <View pointerEvents='box-none' style={{ position: 'absolute', top: insets.top + 8, left: 12, right: 12, zIndex: 2000, alignItems: 'center' }}>
      <Reanimated.View key={item.key} entering={FadeInUp.duration(260)} exiting={FadeOutUp.duration(180)} {...pull.panHandlers} style={{ width: '100%', maxWidth: 480 }}>
        <Pressable
          accessibilityRole='button'
          onPress={() => {
            setItem(null);
            onPress(item.data);
          }}
          style={({ pressed }) => [softStyle(!pressed, { size: 'lg', radius: RADIUS.card }), { flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 12, padding: 12 }]}>
          <Soft on='brand' size='sm' radius={RADIUS.lg} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={19} color={UI.onPrimary} strokeWidth={2.2} />
          </Soft>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 22, fontFamily: getFont('bold', isRTL), color: UI.text, textAlign: align }}>
              {item.title || t('nav.notifications')}
            </Text>
            {item.body ? (
              <Text numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 20, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: align }}>
                {item.body}
              </Text>
            ) : null}
          </View>
        </Pressable>
      </Reanimated.View>
    </View>
  );
}
