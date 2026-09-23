import React, { memo } from 'react';
import { Image, View, Text } from 'react-native';
import { resolveBrandLogoSource } from '../../helpers/brandAssets';

/**
 * Brand mark used anywhere the UI needs a So7baFit / tenant logo.
 * Falls back to the bundled `assets/logo.png` when no remote tenant logo exists.
 */
function BrandLogo({
  uri = null,
  size = 48,
  borderRadius = null,
  style,
  showFallbackInitial = true,
  fallbackName = 'S',
}) {
  const source = resolveBrandLogoSource(uri);
  const radius = borderRadius == null ? Math.round(size * 0.22) : borderRadius;
  const isRemote = !!(source && source.uri);

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: '#000',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}>
      <Image
        source={source}
        style={{ width: size, height: size }}
        resizeMode={isRemote ? 'contain' : 'cover'}
        accessibilityLabel="So7baFit logo"
      />
      {showFallbackInitial && !source ? (
        <Text style={{ color: '#fff', fontSize: size * 0.38, fontWeight: '700' }}>
          {String(fallbackName || 'S')[0].toUpperCase()}
        </Text>
      ) : null}
    </View>
  );
}

export default memo(BrandLogo);
