import * as Font from 'expo-font';
import { fontFace } from './theme';

/**
 * Font families an organization can choose, besides Inter and Cairo which load at startup.
 * The files ship with the app; a family is read into memory only when a brand uses it.
 * Where a family has no file for a weight, the nearest heavier or lighter one stands in.
 * Keep the names in sync with LATIN_FONTS / ARABIC_FONTS in brandTheme.js and the backend.
 */
const FAMILIES = {
  'Space Grotesk': {
    light: require('@expo-google-fonts/space-grotesk/300Light/SpaceGrotesk_300Light.ttf'),
    regular: require('@expo-google-fonts/space-grotesk/400Regular/SpaceGrotesk_400Regular.ttf'),
    medium: require('@expo-google-fonts/space-grotesk/500Medium/SpaceGrotesk_500Medium.ttf'),
    semiBold: require('@expo-google-fonts/space-grotesk/600SemiBold/SpaceGrotesk_600SemiBold.ttf'),
    bold: require('@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf'),
    extraBold: require('@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf'),
    black: require('@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf'),
  },
  'Tajawal': {
    light: require('@expo-google-fonts/tajawal/300Light/Tajawal_300Light.ttf'),
    regular: require('@expo-google-fonts/tajawal/400Regular/Tajawal_400Regular.ttf'),
    medium: require('@expo-google-fonts/tajawal/500Medium/Tajawal_500Medium.ttf'),
    semiBold: require('@expo-google-fonts/tajawal/700Bold/Tajawal_700Bold.ttf'),
    bold: require('@expo-google-fonts/tajawal/700Bold/Tajawal_700Bold.ttf'),
    extraBold: require('@expo-google-fonts/tajawal/800ExtraBold/Tajawal_800ExtraBold.ttf'),
    black: require('@expo-google-fonts/tajawal/900Black/Tajawal_900Black.ttf'),
  },
  'Almarai': {
    light: require('@expo-google-fonts/almarai/300Light/Almarai_300Light.ttf'),
    regular: require('@expo-google-fonts/almarai/400Regular/Almarai_400Regular.ttf'),
    medium: require('@expo-google-fonts/almarai/400Regular/Almarai_400Regular.ttf'),
    semiBold: require('@expo-google-fonts/almarai/700Bold/Almarai_700Bold.ttf'),
    bold: require('@expo-google-fonts/almarai/700Bold/Almarai_700Bold.ttf'),
    extraBold: require('@expo-google-fonts/almarai/800ExtraBold/Almarai_800ExtraBold.ttf'),
    black: require('@expo-google-fonts/almarai/800ExtraBold/Almarai_800ExtraBold.ttf'),
  },
  'Readex Pro': {
    light: require('@expo-google-fonts/readex-pro/300Light/ReadexPro_300Light.ttf'),
    regular: require('@expo-google-fonts/readex-pro/400Regular/ReadexPro_400Regular.ttf'),
    medium: require('@expo-google-fonts/readex-pro/500Medium/ReadexPro_500Medium.ttf'),
    semiBold: require('@expo-google-fonts/readex-pro/600SemiBold/ReadexPro_600SemiBold.ttf'),
    bold: require('@expo-google-fonts/readex-pro/700Bold/ReadexPro_700Bold.ttf'),
    extraBold: require('@expo-google-fonts/readex-pro/700Bold/ReadexPro_700Bold.ttf'),
    black: require('@expo-google-fonts/readex-pro/700Bold/ReadexPro_700Bold.ttf'),
  },
  'IBM Plex Sans Arabic': {
    light: require('@expo-google-fonts/ibm-plex-sans-arabic/300Light/IBMPlexSansArabic_300Light.ttf'),
    regular: require('@expo-google-fonts/ibm-plex-sans-arabic/400Regular/IBMPlexSansArabic_400Regular.ttf'),
    medium: require('@expo-google-fonts/ibm-plex-sans-arabic/500Medium/IBMPlexSansArabic_500Medium.ttf'),
    semiBold: require('@expo-google-fonts/ibm-plex-sans-arabic/600SemiBold/IBMPlexSansArabic_600SemiBold.ttf'),
    bold: require('@expo-google-fonts/ibm-plex-sans-arabic/700Bold/IBMPlexSansArabic_700Bold.ttf'),
    extraBold: require('@expo-google-fonts/ibm-plex-sans-arabic/700Bold/IBMPlexSansArabic_700Bold.ttf'),
    black: require('@expo-google-fonts/ibm-plex-sans-arabic/700Bold/IBMPlexSansArabic_700Bold.ttf'),
  },
};

export async function loadBrandFonts(typography) {
  const files = {};
  for (const family of [typography?.fontFamily, typography?.arabicFontFamily]) {
    for (const [weight, file] of Object.entries(FAMILIES[family] || {})) {
      const face = fontFace(family, weight);
      if (!Font.isLoaded(face)) files[face] = file;
    }
  }
  if (Object.keys(files).length) await Font.loadAsync(files);
}
