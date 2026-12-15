import React, { useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Reanimated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Bell, Check, CheckCheck, MailOpen, RefreshCw, Sparkles, Settings, LayoutList, Mail } from 'lucide-react-native';
import { useNotificationsState } from '../../context/NotificationContext';
import { reportTarget } from '../../helpers/weeklyReportForm';
import { useTranslation } from '../../helpers/i18n';
import { COLORS, getFont, SPACING, RADIUS } from '../../helpers/theme';
import { neuRaisedStyle, neuInsetStyle, NEU_BG, NEU_PAGE } from '../../helpers/NeuRaised';
import { useBrandScales } from '../../helpers/brandTokens';
import HeaderTabs from '../../components/atoms/HeaderTabs';

const TYPE_COLORS = {
  system: { bg: '#dbeafe', tx: '#1d4ed8' },
  message: { bg: '#d1fae5', tx: '#047857' },
  alert: { bg: '#ffe4e6', tx: '#be123c' },
  info: { bg: '#e0f2fe', tx: '#0369a1' },
  warning: { bg: '#fef3c7', tx: '#b45309' },
};

function typeStyle(type) {
  return TYPE_COLORS[String(type || '').toLowerCase()] || { bg: '#f1f5f9', tx: '#64748b' };
}

function fmtAgo(dateStr, isRTL) {
  try {
    const d = new Date(dateStr);
    const diff = Date.now() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return isRTL ? 'الآن' : 'now';
    if (mins < 60) return isRTL ? `${mins} د` : `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return isRTL ? `${hrs} س` : `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return isRTL ? `${days} ي` : `${days}d`;
    return d.toLocaleDateString();
  } catch {
    return '';
  }
}

function NotificationRow({ item, index, onRead, onOpen, isRTL, fontMedium, fontBold, primary }) {
  const unread = !item.isRead;
  const style = typeStyle(item.type);
  const time = fmtAgo(item.created_at || item.createdAt, isRTL);

  return (
    <Reanimated.View entering={FadeInDown.delay(Math.min(index, 8) * 40).duration(260)}>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => {
          if (unread) onRead?.(item.id);
          onOpen?.(item);
        }}
        style={[
          styles.row,
          {
            flexDirection: isRTL ? 'row-reverse' : 'row',
            ...neuRaisedStyle(unread ? '#e7efff' : NEU_BG, 0.9, RADIUS.xl),
          },
        ]}>
        {unread && <View style={[styles.unreadStrip, { backgroundColor: primary[500] }, isRTL ? { right: 0 } : { left: 0 }]} />}

        <View style={[styles.typeIcon, { backgroundColor: style.bg }]}>
          <Sparkles size={14} color={style.tx} strokeWidth={2.2} />
        </View>

        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text
              style={{
                flex: 1,
                fontSize: 13.5,
                fontFamily: unread ? fontBold : fontMedium,
                color: unread ? '#0f172a' : '#475569',
                textAlign: isRTL ? 'right' : 'left',
              }}
              numberOfLines={2}>
              {item.title || (isRTL ? 'إشعار' : 'Notification')}
            </Text>
            <Text style={{ fontSize: 10, fontFamily: fontMedium, color: '#94a3b8' }}>{time}</Text>
          </View>

          {!!item.message && (
            <Text
              style={{
                marginTop: 2,
                fontSize: 12,
                fontFamily: fontMedium,
                color: '#64748b',
                textAlign: isRTL ? 'right' : 'left',
              }}
              numberOfLines={2}>
              {item.message}
            </Text>
          )}

          <View style={{ marginTop: 8, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
            {item.type ? (
              <View style={[styles.badge, { backgroundColor: style.bg, borderColor: 'rgba(100,116,139,0.24)' }]}>
                <Text style={{ fontSize: 9, fontFamily: fontBold, color: style.tx, textTransform: 'uppercase' }}>
                  {item.type}
                </Text>
              </View>
            ) : null}

            {unread ? (
              <TouchableOpacity
                onPress={e => {
                  e?.stopPropagation?.();
                  onRead?.(item.id);
                }}
                activeOpacity={0.85}
                style={[styles.markBtn, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                hitSlop={8}>
                <Check size={11} color={primary[700]} strokeWidth={3} />
                <Text style={{ fontSize: 10, fontFamily: fontBold, color: primary[700] }}>
                  {isRTL ? 'تحديد كمقروء' : 'Mark read'}
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={[styles.readChip, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <MailOpen size={11} color='#94a3b8' />
                <Text style={{ fontSize: 10, fontFamily: fontMedium, color: '#94a3b8' }}>
                  {isRTL ? 'مقروء' : 'Read'}
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    </Reanimated.View>
  );
}

function resolveNotificationTarget(item) {
  const data = item?.data || {};
  const type = String(item?.type || data?.type || '').toLowerCase();

  const weeklyReport = reportTarget(data);
  if (weeklyReport) return weeklyReport;
  if (data.conversationId || type.includes('chat') || type === 'message') {
    return { screen: 'Chat', conversationId: data.conversationId };
  }
  if (type.includes('reminder') || data.reminderId) {
    return { screen: 'MyReminders', reminderId: data.reminderId || item.id };
  }
  if (type.includes('calendar') || data.calendarId || data.eventId) {
    return { screen: 'Workspace', workspaceTab: 'calendar' };
  }
  if (type.includes('todo') || type.includes('task')) {
    return { screen: 'Workspace', workspaceTab: 'tasks' };
  }
  if (item?.url && /^https?:\/\//i.test(item.url)) {
    return { externalUrl: item.url };
  }
  return null;
}

function InboxSkeleton({ isRTL }) {
  const { primary, gradient } = useBrandScales();
  const dir = isRTL ? 'row-reverse' : 'row';
  const Bone = ({ w, h, r = 10, style }) => (
    <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: '#dbe3f0' }, style]} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <View style={styles.headerShell}>
        <LinearGradient
          colors={[gradient.from, primary[700], gradient.via || primary[700]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.headerInner}>
          <View style={{ flexDirection: dir, alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
            <View style={[styles.headerIcon, { backgroundColor: 'rgba(255,255,255,0.14)' }]} />
            <View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
              <View style={{ width: 120, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.22)' }} />
              <View style={{ width: 160, height: 10, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.14)' }} />
            </View>
            <View style={[styles.headerBtn, { backgroundColor: 'rgba(255,255,255,0.12)' }]} />
          </View>
          <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[3], backgroundColor: 'rgba(255,255,255,0.18)' }} />
          <View style={{ flexDirection: dir, gap: 8, paddingHorizontal: SPACING[4], paddingBottom: SPACING[3] }}>
            <View style={{ width: 70, height: 30, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.2)' }} />
            <View style={{ width: 90, height: 30, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)' }} />
          </View>
        </LinearGradient>
      </View>

      {[0, 1, 2, 3, 4].map(i => (
        <View key={i} style={{ marginHorizontal: SPACING[4], marginTop: 10, padding: 14, ...neuRaisedStyle(NEU_BG, 0.7, RADIUS.xl) }}>
          <View style={{ flexDirection: dir, gap: 12 }}>
            <Bone w={32} h={32} r={10} />
            <View style={{ flex: 1, gap: 8, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
              <Bone w='75%' h={13} />
              <Bone w='95%' h={11} />
              <Bone w={70} h={20} r={999} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

function InboxHeader({ isRTL, fontBlack, fontBold, fontMedium, total, unreadCount, tab, setTab, onRefresh, markAll, onOpenSettings }) {
  const { primary, gradient } = useBrandScales();

  return (
    <View style={styles.headerShell}>
      <LinearGradient
        colors={[gradient.from, primary[700], gradient.via || primary[700]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerInner}>
        <View style={{ position: 'absolute', width: 280, height: 280, borderRadius: 140, top: -40, start: -80, backgroundColor: 'rgba(255,255,255,0.06)' }} />
        <View style={{ position: 'absolute', width: 200, height: 200, borderRadius: 100, bottom: -40, end: -60, backgroundColor: 'rgba(255,255,255,0.04)' }} />
        <View style={{ position: 'absolute', top: 0, start: 0, end: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.28)' }} />

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', padding: SPACING[4], paddingBottom: SPACING[2], gap: SPACING[3] }}>
          <Reanimated.View entering={ZoomIn.delay(40).duration(320)} style={styles.headerIcon}>
            <Bell size={20} color='#fff' strokeWidth={2} />
          </Reanimated.View>

          <Reanimated.View entering={FadeInDown.delay(70).duration(320)} style={{ flex: 1 }}>
            <Text style={{ fontFamily: fontBlack, fontSize: 20, color: '#fff', lineHeight: 24, letterSpacing: -0.3, textAlign: isRTL ? 'right' : 'left' }} numberOfLines={1}>
              {isRTL ? 'الإشعارات' : 'Notifications'}
            </Text>
            <Text style={{ fontFamily: fontMedium, fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
              {isRTL ? `${total} إجمالي · ${unreadCount} غير مقروء` : `${total} total · ${unreadCount} unread`}
            </Text>
          </Reanimated.View>

          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8, flexShrink: 0, alignItems: 'center' }}>
            {unreadCount > 0 && (
              <View style={styles.unreadPill}>
                <Text style={{ color: '#fff', fontSize: 11, fontFamily: fontBold }}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
            <TouchableOpacity onPress={onRefresh} activeOpacity={0.85} style={styles.headerBtn}>
              <RefreshCw size={18} color='#fff' strokeWidth={2} />
            </TouchableOpacity>
            {!!onOpenSettings && (
              <TouchableOpacity onPress={onOpenSettings} activeOpacity={0.85} style={styles.headerBtn}>
                <Settings size={18} color='#fff' strokeWidth={2} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={{ height: 1, marginHorizontal: SPACING[4], marginBottom: SPACING[2], backgroundColor: 'rgba(255,255,255,0.18)' }} />

        <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', paddingBottom: SPACING[2] }}>
          <View style={{ flex: 1 }}>
            <HeaderTabs
              tabs={[
                { key: 'all', label: isRTL ? 'الكل' : 'All', Icon: LayoutList, count: total },
                { key: 'unread', label: isRTL ? 'غير مقروء' : 'Unread', Icon: Mail, count: unreadCount },
              ]}
              active={tab}
              onChange={setTab}
              isRTL={isRTL}
            />
          </View>

          <TouchableOpacity
            onPress={markAll}
            disabled={unreadCount === 0}
            activeOpacity={0.85}
            style={[
              styles.markAllBtn,
              { flexDirection: isRTL ? 'row-reverse' : 'row', opacity: unreadCount === 0 ? 0.45 : 1, marginEnd: SPACING[4] },
            ]}>
            <CheckCheck size={13} color={primary[700]} strokeWidth={2.5} />
            <Text style={{ fontSize: 11, fontFamily: fontBold, color: primary[700] }}>{isRTL ? 'قراءة الكل' : 'Mark all'}</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </View>
  );
}

export default function NotificationScreen({ onOpenSettings, onNavigate }) {
  const { isRTL } = useTranslation();
  const { primary } = useBrandScales();
  const fontBold = getFont('bold', isRTL);
  const fontBlack = getFont('black', isRTL);
  const fontMedium = getFont('medium', isRTL);
  const {
    notifications,
    unreadCount,
    loading,
    hasMore,
    markOneRead,
    markAll,
    refresh,
    loadMore,
  } = useNotificationsState();

  const [tab, setTab] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    if (tab === 'unread') return notifications.filter(n => !n.isRead);
    return notifications;
  }, [notifications, tab]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  const handleOpen = useCallback(
    async item => {
      const target = resolveNotificationTarget(item);
      if (!target) return;

      if (target.externalUrl) {
        Linking.openURL(target.externalUrl).catch(() => {});
        return;
      }

      onNavigate?.(target);
    },
    [onNavigate],
  );

  if (loading && !notifications.length) return <InboxSkeleton isRTL={isRTL} />;

  return (
    <View style={styles.root}>
      <InboxHeader
        isRTL={isRTL}
        fontBlack={fontBlack}
        fontBold={fontBold}
        fontMedium={fontMedium}
        total={notifications.length}
        unreadCount={unreadCount}
        tab={tab}
        setTab={setTab}
        onRefresh={onRefresh}
        markAll={markAll}
        onOpenSettings={onOpenSettings}
      />

      <FlatList
        data={filtered}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={{ paddingTop: SPACING[2], paddingBottom: 120, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={primary[500]} />}
        onEndReached={() => {
          if (tab === 'all') loadMore?.();
        }}
        onEndReachedThreshold={0.35}
        ListEmptyComponent={
          <View style={styles.center}>
            <View style={styles.emptyIcon}>
              <Bell size={30} color={primary[300]} strokeWidth={1.5} />
            </View>
            <Text style={{ marginTop: 12, fontSize: 14, fontFamily: fontMedium, color: '#94a3b8', textAlign: 'center' }}>
              {isRTL ? 'لا توجد إشعارات' : 'No notifications'}
            </Text>
          </View>
        }
        ListFooterComponent={
          hasMore && tab === 'all' && notifications.length > 0 ? (
            <View style={{ paddingVertical: 16 }}>
              <ActivityIndicator size='small' color={primary[400]} />
            </View>
          ) : null
        }
        renderItem={({ item, index }) => (
          <NotificationRow
            item={item}
            index={index}
            onRead={markOneRead}
            onOpen={handleOpen}
            isRTL={isRTL}
            fontMedium={fontMedium}
            fontBold={fontBold}
            primary={primary}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NEU_PAGE },
  headerShell: {
    margin: 5,
    borderRadius: RADIUS['2xl'],
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 5, height: 7 },
    elevation: 12,
  },
  headerInner: {
    borderRadius: RADIUS['2xl'],
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.32)',
    paddingBottom: SPACING[2],
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.3,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1.3,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.35,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 5,
  },
  unreadPill: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 7,
    backgroundColor: '#f43f5e',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: '#9f1239',
    shadowOpacity: 0.4,
    shadowRadius: 5,
    shadowOffset: { width: 1, height: 2 },
    elevation: 5,
  },
  markAllBtn: {
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    height: 36,
    borderRadius: RADIUS.lg,
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.6)',
    shadowColor: COLORS.primary[900],
    shadowOpacity: 0.32,
    shadowRadius: 6,
    shadowOffset: { width: 2, height: 3 },
    elevation: 6,
    flexShrink: 0,
  },
  row: {
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginHorizontal: SPACING[4],
    marginTop: 10,
    position: 'relative',
    overflow: 'hidden',
  },
  unreadStrip: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3,
  },
  typeIcon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    ...neuRaisedStyle(NEU_BG, 0.5, 12),
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  markBtn: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    ...neuRaisedStyle(NEU_BG, 0.5, RADIUS.full),
  },
  readChip: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    ...neuInsetStyle('#eef2f9', RADIUS.full),
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING[8] || 32,
    minHeight: 280,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    ...neuRaisedStyle(NEU_BG, 0.9, 32),
  },
});
