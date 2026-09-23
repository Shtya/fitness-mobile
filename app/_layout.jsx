import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Stack, usePathname, router } from 'expo-router';
import { I18nProvider, useTranslation } from '../helpers/i18n';
import { TenantThemeProvider } from '../context/TenantThemeContext';
import SecureStore from '../helpers/secureStore';
import ErrorBoundary from '../components/atoms/ErrorBoundary';

import {
  Inter_300Light, Inter_400Regular, Inter_500Medium,
  Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black,
} from '@expo-google-fonts/inter';

import {
  Cairo_300Light, Cairo_400Regular, Cairo_500Medium,
  Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold, Cairo_900Black,
} from '@expo-google-fonts/cairo';

import LanguageLoader from '../components/ui/LanguageLoader';
import { NEU_PAGE } from '../helpers/NeuRaised';

const THEME_PAGE = NEU_PAGE;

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
        router.replace('/AuthScreen');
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

  return (
    <ErrorBoundary>
      <View style={{ flex: 1, backgroundColor: THEME_PAGE }}>
        <DeepLinkGuard />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: THEME_PAGE },
          }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="TenantDiscoveryScreen" />
          <Stack.Screen name="AuthScreen" />
        </Stack>
        <LanguageLoader visible={isChangingLanguage} />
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

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <I18nProvider>
        <TenantThemeProvider>
          <RootLayoutContent />
        </TenantThemeProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
