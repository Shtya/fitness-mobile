import React, { memo } from 'react';
import { View, Text } from 'react-native';
import { Image } from 'expo-image';
import { BRAND_LOGO } from '../../helpers/brandAssets';
import { UI, getFont } from '../../helpers/theme';
import { useTenantTheme } from '../../context/TenantThemeContext';

/**
 * The signed-in organization's logo, in the variant that reads on `on` (the color behind it).
 * Without an upload: the app name's initials, or the bundled mark for So7baFit itself.
 */
function BrandLogo({ uri, on, size = 48, borderRadius = Math.round(size * 0.22), style }) {
  const { assets, appName } = useTenantTheme();
  const remote = uri || assets.logoFor(on || UI.card);
  const initials = appName.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

  return (
    <View style={[{ width: size, height: size, borderRadius, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      {remote || assets.isPlatformBrand ? (
        <Image
          source={remote ? { uri: remote } : BRAND_LOGO}
          style={{ width: size, height: size }}
          contentFit={remote ? 'contain' : 'cover'}
          cachePolicy="memory-disk"
          accessibilityLabel={appName}
        />
      ) : (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.primarySoft }}>
          <Text style={{ color: UI.primaryInk, fontSize: size * 0.36, fontFamily: getFont('bold', /[\u0600-\u06ff]/.test(initials)) }}>{initials}</Text>
        </View>
      )}
    </View>
  );
}

export default memo(BrandLogo);
