import React from 'react';
import { View, Text, Linking } from 'react-native';
import { Mail, Phone, MessageCircle, Globe, Facebook, Instagram, Youtube, Send, Music2, Twitter } from 'lucide-react-native';
import { COLORS, RADIUS, UI, getFont } from '../../helpers/theme';
import { SoftButton } from '../../helpers/NeuRaised';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { useTranslation } from '../../helpers/i18n';

const SOCIAL = [
  ['facebook', Facebook, 'Facebook'],
  ['instagram', Instagram, 'Instagram'],
  ['x', Twitter, 'X'],
  ['tiktok', Music2, 'TikTok'],
  ['youtube', Youtube, 'YouTube'],
  ['telegram', Send, 'Telegram'],
];

const host = url => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** Every way to reach the organization that it filled in. */
export function useBrandContact() {
  const { branding } = useTenantTheme();
  const { t } = useTranslation();
  const { supportEmail, supportPhone, websiteUrl, contact } = branding;
  return {
    direct: [
      supportEmail && { key: 'email', Icon: Mail, label: t('brand.email'), value: supportEmail, url: `mailto:${supportEmail}` },
      supportPhone && { key: 'phone', Icon: Phone, label: t('brand.phone'), value: supportPhone, url: `tel:${supportPhone.replace(/[^\d+]/g, '')}` },
      contact.whatsapp && { key: 'whatsapp', Icon: MessageCircle, label: t('brand.whatsapp'), value: contact.whatsapp, url: `https://wa.me/${contact.whatsapp.replace(/\D/g, '')}` },
      websiteUrl && { key: 'website', Icon: Globe, label: t('brand.website'), value: host(websiteUrl), url: websiteUrl },
    ].filter(Boolean),
    social: SOCIAL.filter(([key]) => contact[key]).map(([key, Icon, label]) => ({ key, Icon, label, url: contact[key] })),
  };
}

const open = url => Linking.openURL(url).catch(() => {});

export function ContactIcons({ items, style }) {
  const { isRTL } = useTranslation();
  return (
    <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }, style]}>
      {items.map(({ key, Icon, label, url }) => (
        <SoftButton key={key} size="sm" radius={RADIUS.full} onPress={() => open(url)} accessibilityRole="link" accessibilityLabel={label} style={{ width: 44, height: 44 }}>
          <Icon size={18} color={COLORS.primary.ink} strokeWidth={2} />
        </SoftButton>
      ))}
    </View>
  );
}

export function ContactRows({ items }) {
  const { isRTL } = useTranslation();
  const align = isRTL ? 'right' : 'left';
  return items.map(({ key, Icon, label, value, url }) => (
    <SoftButton
      key={key}
      size="sm"
      radius={RADIUS.lg}
      onPress={() => open(url)}
      accessibilityRole="link"
      accessibilityLabel={`${label}: ${value}`}
      style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14 }}>
      <Icon size={16} color={COLORS.primary.ink} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: getFont('medium', isRTL), fontSize: 11, color: UI.textMuted, textAlign: align }}>{label}</Text>
        <Text style={{ fontFamily: getFont('semiBold', isRTL), fontSize: 13, color: UI.text, textAlign: align }} numberOfLines={1}>{value}</Text>
      </View>
    </SoftButton>
  ));
}
