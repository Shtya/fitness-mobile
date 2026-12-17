import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Stack, usePathname, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { I18nProvider, useTranslation } from '../helpers/i18n';
import { TenantThemeProvider, useTenantTheme } from '../context/TenantThemeContext';
import SecureStore from '../helpers/secureStore';
import ErrorBoundary from '../components/atoms/ErrorBoundary';
import { PLATFORM_HEADER } from '../helpers/brandTheme';

import {
  Inter_300Light, Inter_400Regular, Inter_500Medium,
  Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black,
} from '@expo-google-fonts/inter';

import {
  Cairo_300Light, Cairo_400Regular, Cairo_500Medium,
  Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold, Cairo_900Black,
} from '@expo-google-fonts/cairo';

import LanguageLoader from '../components/ui/LanguageLoader';
import SplashHold from '../components/startup/LogoMark';
import UpdatePrompt from '../components/startup/UpdatePrompt';

// The opening screen takes the native splash down itself, once it has drawn the same picture.
SplashScreen.preventAutoHideAsync().catch(() => {});
/** A route that opens without the opening screen must not stay behind the splash. */
const SPLASH_LIMIT = 1500;

/** Routes that are intentional entry points. Feature UI lives under screens/ (not routed). */
const PUBLIC_PATHS = new Set(['/', '/index', '/AuthScreen', '/TenantDiscoveryScreen']);

function DeepLinkGuard() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || PUBLIC_PATHS.has(pathname)) return;

    let cancelled = false;
    (async () => {
      const { accessToken, refreshToken } = await SecureStore.getTokens();
      if (cancelled) return;
      if (accessToken && refreshToken) {
        router.replace('/');
      } else {
        router.replace('/TenantDiscoveryScreen');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}

function RootLayoutContent() {
  const { isChangingLanguage } = useTranslation();
  const { palette, isDark } = useTenantTheme();

  return (
    <ErrorBoundary>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: palette.background }}>
        <DeepLinkGuard />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: palette.background },
          }}>
          <Stack.Screen name="index" />
          {/* Both sign-in steps sit on the same gradient as the opening screen: a fade keeps it continuous. */}
          <Stack.Screen name="TenantDiscoveryScreen" options={{ animation: 'fade', animationDuration: 220, contentStyle: { backgroundColor: PLATFORM_HEADER[1] } }} />
          <Stack.Screen name="AuthScreen" options={{ animation: 'fade', animationDuration: 220 }} />
        </Stack>
        <LanguageLoader visible={isChangingLanguage} />
        <UpdatePrompt />
      </View>
    </ErrorBoundary>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    'Inter-Light': Inter_300Light,
    'Inter-Regular': Inter_400Regular,
    'Inter-Medium': Inter_500Medium,
    'Inter-SemiBold': Inter_600SemiBold,
    'Inter-Bold': Inter_700Bold,
    'Inter-ExtraBold': Inter_800ExtraBold,
    'Inter-Black': Inter_900Black,
    'Cairo-Light': Cairo_300Light,
    'Cairo-Regular': Cairo_400Regular,
    'Cairo-Medium': Cairo_500Medium,
    'Cairo-SemiBold': Cairo_600SemiBold,
    'Cairo-Bold': Cairo_700Bold,
    'Cairo-ExtraBold': Cairo_800ExtraBold,
    'Cairo-Black': Cairo_900Black,
  });

  useEffect(() => {
    if (!fontsLoaded) return undefined;
    const timer = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), SPLASH_LIMIT);
    return () => clearTimeout(timer);
  }, [fontsLoaded]);

  return (
    <View style={{ flex: 1, backgroundColor: PLATFORM_HEADER[1] }}>
      {/* Until the fonts and the remembered brand are in, the native splash's picture: never an empty frame. */}
      <SplashHold />
      {fontsLoaded ? (
        <SafeAreaProvider>
          <I18nProvider>
            <TenantThemeProvider>
              <RootLayoutContent />
            </TenantThemeProvider>
          </I18nProvider>
        </SafeAreaProvider>
      ) : null}
    </View>
  );
}
