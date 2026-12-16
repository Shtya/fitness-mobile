import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { PLATFORM_HEADER } from '../../helpers/brandTheme';

const MARK = require('../../assets/images/logo-mark.png');

/** The size the native splash draws it at: app.json's imageWidth, of which the mark is 70%. */
export const MARK_WIDTH = 140;
export const MARK_HEIGHT = 127;

export function LogoMark({ tintColor, onReady }) {
  return (
    <Image
      source={MARK}
      tintColor={tintColor}
      style={{ width: MARK_WIDTH, height: MARK_HEIGHT }}
      contentFit="contain"
      cachePolicy="memory-disk"
      transition={0}
      onLoad={onReady}
      onError={onReady}
      accessible={false}
    />
  );
}

/** The native splash, drawn by the app: holds the picture still until the opening screen takes over. */
export default function SplashHold() {
  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: PLATFORM_HEADER[1] }]}>
      <LogoMark />
    </View>
  );
}
