import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Reanimated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { X } from 'lucide-react-native';
import { useHideFloatingBar } from '../../components/atoms/GlobalProvider';
import { SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, UI, getFont } from '../../helpers/theme';
import { spoken, useTranslation } from '../../helpers/i18n';

// A picture is looked at on black in every theme.
const BLACK = '#000000';
const WHITE = '#ffffff';

function Video({ url }) {
  const player = useVideoPlayer(url, p => p.play());
  return <VideoView player={player} style={{ flex: 1 }} contentFit='contain' nativeControls />;
}

/** A picture or a video of the chat over the whole screen. */
export default function MediaViewer({ media, onClose }) {
  const { t, isRTL } = useTranslation();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState('loading');
  useHideFloatingBar(!!media, onClose);
  useEffect(() => setState('loading'), [media]);
  if (!media) return null;
  return (
    <Reanimated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} accessibilityViewIsModal style={{ position: 'absolute', top: -insets.top, left: 0, right: 0, bottom: 0, zIndex: 1000, elevation: 1000, backgroundColor: BLACK }}>
      {media.video ? (
        <View style={{ flex: 1, marginTop: insets.top + 64, marginBottom: insets.bottom }}>
          <Video url={media.url} />
        </View>
      ) : (
        <>
          <Image source={{ uri: media.url }} style={StyleSheet.absoluteFill} contentFit='contain' onLoad={() => setState('ready')} onError={() => setState('failed')} accessibilityLabel={t('chat.preview.photo')} />
          <View pointerEvents='none' style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            {state === 'loading' ? <ActivityIndicator size='large' color={WHITE} /> : null}
            {state === 'failed' ? <Text style={{ fontSize: 14, lineHeight: 22, fontFamily: getFont('medium', isRTL), color: WHITE }}>{t('chat.alerts.mediaFailed')}</Text> : null}
          </View>
        </>
      )}
      <View style={{ position: 'absolute', top: insets.top + 10, [isRTL ? 'left' : 'right']: 16 }}>
        <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={spoken('close', isRTL)} onPress={onClose} style={{ width: 44, height: 44 }}>
          <X size={20} color={UI.text} strokeWidth={2.4} />
        </SoftButton>
      </View>
    </Reanimated.View>
  );
}
