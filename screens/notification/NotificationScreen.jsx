import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, RefreshControl, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Bell, CalendarDays, CheckCheck, ClipboardList, CreditCard, Dumbbell, FileText, Gift, Inbox, Mail, MessageCircle, Salad, Settings } from 'lucide-react-native';

import { inboxStore, loadMore, markAllRead, markRead, useInbox } from '../../helpers/inboxStore';
import { targetOf } from '../../helpers/notificationTarget';
import { useBarSpace } from '../../helpers/barSpace';
import { contentAlign, dayLabel, formatAgo } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import { COLORS, RADIUS, SPACING, UI, getFont } from '../../helpers/theme';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import { useUser } from '../workouts/useUser';

/** The server files almost everything under one type; what it is about is in `data`. */
function kindOf({ type, data }) {
  const event = String(data?.event || data?.type || '');
  if (event.startsWith('weekly_report')) return ['report', ClipboardList];
  if (event === 'birthday') return ['birthday', Gift];
  if (event.startsWith('subscription') || type === 'SUBSCRIPTION_EXPIRED_LOGIN') return ['subscription', CreditCard];
  if (event.startsWith('form')) return ['form', FileText];
  if (/meal|nutrition/.test(event)) return ['nutrition', Salad];
  if (/workout|plan|exercise/.test(event)) return ['workout', Dumbbell];
  if (event.startsWith('calendar')) return ['calendar', CalendarDays];
  if (event.startsWith('reminder')) return ['reminder', Bell];
  if (event.startsWith('chat') || String(type).startsWith('WHATSAPP')) return ['message', MessageCircle];
  return ['other', Bell];
}

const linkOf = item => [item.data?.url, item.data?.link].find(x => /^https?:\/\//i.test(x || '')) || null;

const Row = memo(function Row({ item, open, onPress }) {
  const { t, isRTL } = useTranslation();
  const row = isRTL ? 'row-reverse' : 'row';
  const unread = !item.isRead;
  const [kind, Icon] = kindOf(item);
  const label = t(`notifications.kinds.${kind}`);
  const time = formatAgo(item.created_at, isRTL);
  const title = item.title || t('notifications.fallbackTitle');
  return (
    <SoftButton
      radius={RADIUS.card}
      onPress={() => onPress(item)}
      accessibilityLabel={[unread ? t('notifications.unreadOne') : null, title, item.message, label, time].filter(Boolean).join(', ')}
      style={{ flexDirection: row, alignItems: 'flex-start', justifyContent: 'flex-start', gap: 12, padding: 14, marginHorizontal: SPACING[4] }}>
      <Soft up={unread} on={unread ? 'brand' : 'surface'} size='sm' radius={RADIUS.lg} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={19} color={unread ? UI.onPrimary : UI.textSub} strokeWidth={2.2} />
      </Soft>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={open ? undefined : 2} style={{ flex: 1, fontSize: 14, lineHeight: 23, fontFamily: getFont(unread ? 'bold' : 'semiBold', isRTL), color: unread ? UI.text : UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
          {unread ? <View style={{ width: 9, height: 9, borderRadius: RADIUS.full, backgroundColor: UI.primary }} /> : null}
        </View>
        {item.message ? <Text numberOfLines={open ? undefined : 2} style={{ fontSize: 12.5, lineHeight: 21, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: open ? contentAlign(item.message, isRTL) : isRTL ? 'right' : 'left' }}>{item.message}</Text> : null}
        <Text style={{ marginTop: 2, fontSize: 11.5, lineHeight: 18, fontFamily: getFont('medium', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{`${label} · ${time}`}</Text>
      </View>
    </SoftButton>
  );
});

function DayTitle({ value }) {
  const { t, isRTL } = useTranslation();
  return <Text accessibilityRole='header' style={{ marginHorizontal: SPACING[6], marginTop: SPACING[2], fontSize: 13, lineHeight: 21, fontFamily: getFont('bold', isRTL), color: UI.textSub, textAlign: isRTL ? 'right' : 'left' }}>{dayLabel(value, t, isRTL)}</Text>;
}

function Loading() {
  const { isRTL } = useTranslation();
  return (
    <View style={{ gap: SPACING[4] }}>
      {[0, 1, 2, 3, 4].map(i => (
        <Soft key={i} radius={RADIUS.card} style={{ marginHorizontal: SPACING[4], padding: 14 }}>
          <Pulse style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 12 }}>
            <Bone w={44} h={44} radius={RADIUS.lg} />
            <View style={{ flex: 1, gap: 9, paddingTop: 4, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
              <Bone w='55%' h={13} />
              <Bone w='85%' h={10} />
              <Bone w='30%' h={9} />
            </View>
          </Pulse>
        </Soft>
      ))}
    </View>
  );
}

/** `request` ({ notificationId }) comes from a tapped notification that has no screen of its own. */
export default function NotificationScreen({ request, onOpenSettings, onNavigate }) {
  const { t, isRTL } = useTranslation();
  const barSpace = useBarSpace();
  const me = useUser();
  const inbox = useInbox(me?.id ?? null);
  const { list, unread, hasMore, ready, known, online, failed, refreshing } = inbox;
  const [tab, setTab] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [pulling, setPulling] = useState(false);
  const listRef = useRef(null);

  const rows = useMemo(() => {
    const out = [];
    let day = null;
    for (const item of list) {
      // One that was just opened here stays in view until the tab changes.
      if (tab === 'unread' && item.isRead && item.id !== openId) continue;
      const itsDay = new Date(item.created_at).toDateString();
      if (itsDay !== day) out.push({ key: `day:${itsDay}`, day: item.created_at });
      day = itsDay;
      out.push({ key: String(item.id), item });
    }
    return out;
  }, [list, tab, openId]);

  const press = useCallback(
    item => {
      Haptics.selectionAsync();
      if (!item.isRead) markRead(item.id);
      const target = targetOf(item.data);
      const url = linkOf(item);
      if (target) onNavigate?.(target);
      else if (url) Linking.openURL(url).catch(() => {});
      else setOpenId(id => (id === item.id ? null : item.id));
    },
    [onNavigate],
  );

  // ── Opened from a notification: show that one, whole, and read ──
  const wanted = request?.notificationId != null ? Number(request.notificationId) : null;
  const shownFor = useRef(null);
  useEffect(() => {
    if (wanted == null || shownFor.current === request) return;
    const index = rows.findIndex(r => r.item?.id === wanted);
    if (index < 0) return;
    shownFor.current = request;
    setOpenId(wanted);
    markRead(wanted);
    listRef.current?.scrollToIndex({ index, viewPosition: 0.3, animated: false });
  }, [wanted, request, rows]);
  useEffect(() => {
    if (!request) return;
    setTab('all');
    inboxStore.refresh({ force: true });
  }, [request]);

  const pull = useCallback(async () => {
    setPulling(true);
    await inboxStore.refresh({ force: true, retry: true });
    setPulling(false);
  }, []);

  const loading = !ready || (!known && (refreshing || (online && !failed)));
  const renderItem = useCallback(({ item: r }) => (r.day ? <DayTitle value={r.day} /> : <Row item={r.item} open={r.item.id === openId} onPress={press} />), [openId, press]);
  // Unread ones can be further down than what is loaded.
  useEffect(() => {
    if (tab === 'unread' && online && hasMore && list.filter(n => !n.isRead).length < Math.min(unread, 12)) loadMore();
  }, [tab, online, hasMore, list, unread]);

  return (
    <FlatList
      ref={listRef}
      style={{ flex: 1, backgroundColor: NEU_PAGE }}
      data={loading ? [] : rows}
      keyExtractor={r => r.key}
      renderItem={renderItem}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={7}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: barSpace }}
      ItemSeparatorComponent={Gap}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
        setTimeout(() => listRef.current?.scrollToIndex({ index, viewPosition: 0.3, animated: false }), 120);
      }}
      onEndReached={loadMore}
      onEndReachedThreshold={0.6}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={COLORS.primary[500]} colors={[COLORS.primary[500]]} progressBackgroundColor={UI.card} />}
      ListHeaderComponent={
        <>
          <ScreenHeader
            icon={Bell}
            title={t('notifications.title')}
            subtitle={unread ? t('notifications.unread', { count: unread }) : t('notifications.allRead')}
            actions={
              <>
                {unread ? <HeaderButton icon={CheckCheck} label={t('notifications.markAll')} onPress={markAllRead} /> : null}
                <HeaderButton icon={Settings} label={t('a11y.notificationSettings')} onPress={onOpenSettings} />
              </>
            }>
            <HeaderTabs
              layout='fit'
              isRTL={isRTL}
              active={tab}
              onChange={key => {
                setTab(key);
                setOpenId(null);
              }}
              tabs={[
                { key: 'all', label: t('notifications.tabAll'), Icon: Inbox },
                { key: 'unread', label: t('notifications.tabUnread'), Icon: Mail, count: unread || null },
              ]}
            />
          </ScreenHeader>
          {known ? <SyncLine quiet {...syncOf({ online, waiting: inbox.waiting, refreshing, failed, known })} onRetry={inboxStore.retry} /> : null}
        </>
      }
      ListEmptyComponent={
        loading ? (
          <Loading />
        ) : !known ? (
          <LoadErrorView onRetry={pull} />
        ) : (
          <StateView icon={Bell} title={t(tab === 'unread' ? 'notifications.emptyUnread' : 'notifications.empty')} hint={tab === 'unread' ? undefined : t('notifications.emptyHint')} />
        )
      }
      ListFooterComponent={hasMore && online && list.length ? <ActivityIndicator style={{ paddingVertical: 20 }} color={UI.primaryFg} /> : null}
    />
  );
}

const Gap = () => <View style={{ height: SPACING[3] }} />;
