import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { CircleUserRound, MessageCircle, Bell, Settings as SettingsIcon, RefreshCcw } from 'lucide-react-native';
import { getFont } from '../../helpers/theme';
import { WA, waStyles } from './waTheme';

const TABS = [
  { key: 'statuses', icon: RefreshCcw, labelKey: 'tabUpdates' },
  { key: 'chats', icon: MessageCircle, labelKey: 'tabChats' },
  { key: 'accounts', icon: CircleUserRound, labelKey: 'tabAccounts' },
  { key: 'notifications', icon: Bell, labelKey: 'tabNotifications' },
  { key: 'settings', icon: SettingsIcon, labelKey: 'tabSettings' },
];

/**
 * Bottom navigation — 5 tabs matching WhatsApp Business web mobile shell:
 * Updates(statuses), Chats, Accounts, Notifications, Settings.
 */
export default function WaBottomNav({ tab, onChange, isRTL, t, unreadCount = 0, notificationsCount = 0 }) {
  const fontMedium = getFont('medium', isRTL);
  const orderedTabs = isRTL ? [...TABS].reverse() : TABS;

  return (
    <View style={[waStyles.bottomNav, { flexDirection: 'row' }]}>
      {orderedTabs.map(item => {
        const Icon = item.icon;
        const active = tab === item.key;
        const badge =
          item.key === 'chats' ? unreadCount : item.key === 'notifications' ? notificationsCount : 0;
        return (
          <TouchableOpacity
            key={item.key}
            style={waStyles.bottomNavItem}
            onPress={() => onChange(item.key)}
            activeOpacity={0.7}>
            <View>
              <Icon size={23} color={active ? WA.accent : WA.secondary} strokeWidth={active ? 2.4 : 2} />
              {badge > 0 && (
                <View style={waStyles.bottomNavBadge}>
                  <Text style={waStyles.bottomNavBadgeText}>{badge > 99 ? '99+' : badge}</Text>
                </View>
              )}
            </View>
            <Text
              style={[
                waStyles.bottomNavLabel,
                { fontFamily: fontMedium },
                active && waStyles.bottomNavLabelActive,
              ]}
              numberOfLines={1}>
              {t(item.labelKey)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
