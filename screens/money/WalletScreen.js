// screens/money/WalletScreen.js
//
// My wallet: the website's wallet tab on the phone. One balance in three pockets, the money that
// came in or is expected, spends, loans and gold at today's price. Data and the changes waiting to
// be sent live in helpers/walletStore.js, so everything here also works without a connection.
import React, { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BarChart3, Calculator, CloudOff, AlertTriangle, Layers, Plus, Receipt, Repeat, SlidersHorizontal, Wallet } from 'lucide-react-native';

import { useTranslation } from '../../helpers/i18n';
import { useBarSpace } from '../../helpers/barSpace';
import { formatDate, fromDayKey } from '../../helpers/format';
import { RADIUS, SPACING, UI } from '../../helpers/theme';
import { NEU_PAGE, Soft, SoftButton } from '../../helpers/NeuRaised';
import { KARATS, round2, rowsOf } from '../../helpers/walletRules';
import { addEntry, editEntry, forgetRefused, idOf, moveBalance, removeEntry, setBalance, toggleReceived, useWallet, walletStore } from '../../helpers/walletStore';
import ScreenHeader, { HeaderButton } from '../../components/atoms/ScreenHeader';
import { HeaderTabs } from '../../components/atoms/HeaderTabs';
import StateView, { LoadErrorView } from '../../components/atoms/StateView';
import Pulse, { Bone } from '../../components/atoms/Pulse';
import SyncLine, { syncOf } from '../../components/atoms/SyncLine';
import { Alert } from '../../components/atoms/SoftAlert';
import { useUserId } from '../workouts/useUser';
import EntryFormSheet from './EntryForm';
import { BalanceSheet, CalcSheet, ChartSheet, EntrySheet, FilterSheet, NO_FILTERS, filterCount, filterRows } from './WalletSheets';
import { PocketPicker, Row, TYPES, TYPE_ICONS, Txt, TypeIcon, typeFill, typeInk, useWords } from './walletParts';

const PAGE = { paddingHorizontal: SPACING[4] };

/** Where an entry stands: [its words, their color]. */
function statusOf(row, t, today) {
  const x = row.source;
  if (row.type === 'money') {
    if (x.kind === 'received') return [t('wallet.status.received'), UI.successInk];
    return x.date < today ? [t('wallet.status.overdue'), UI.dangerInk] : [t('wallet.status.pending'), UI.warningInk];
  }
  if (row.type === 'gold') return [t('wallet.karatOf', { karat: x.karat }), UI.warningInk];
  const off = row.type === 'lent' ? x.affectsBalance !== true : x.affectsBalance === false;
  if (off) return [t('wallet.offBalance'), UI.textSub];
  if (row.type === 'lent') return [t('wallet.status.lent'), UI.infoInk];
  return x.date > today ? [t('wallet.status.scheduled'), UI.infoInk] : [t('wallet.status.spent'), UI.dangerInk];
}

const EntryRow = memo(function EntryRow({ row, today, onPress }) {
  const { t } = useTranslation();
  const words = useWords();
  const x = row.source;
  const [status, color] = statusOf(row, t, today);
  const where = row.type === 'gold' ? words.grams(x.grams) : words.day(row.date);
  return (
    <SoftButton radius={RADIUS.xl} onPress={() => onPress(row)} accessibilityLabel={[row.name, words.money(row.amount), status, where].join(', ')} style={{ alignItems: 'stretch', padding: 12, marginHorizontal: SPACING[4], marginBottom: 14 }}>
      <Row gap={12}>
        <TypeIcon type={row.type} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={14} weight='bold' numberOfLines={1}>{row.name}</Txt>
          <Row gap={6}>
            <Txt size={11.5} weight='bold' color={color}>{status}</Txt>
            <Txt size={11.5} color={UI.textSub} numberOfLines={1} style={{ flexShrink: 1 }}>{where}</Txt>
            {x.recurring ? <Repeat size={12} color={UI.successInk} strokeWidth={2.4} accessibilityLabel={t('wallet.monthly')} /> : null}
            {x._refused ? <AlertTriangle size={13} color={UI.dangerInk} strokeWidth={2.4} accessibilityLabel={t('wallet.refused')} /> : x._waiting ? <CloudOff size={13} color={UI.warningInk} strokeWidth={2.4} accessibilityLabel={t('wallet.waiting')} /> : null}
          </Row>
        </View>
        <View style={{ maxWidth: '42%' }}>
          <Txt end size={14.5} weight='bold' color={typeInk(row.type)} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{words.money(row.amount)}</Txt>
          {row.type === 'money' && x.currency === 'USD' ? <Txt end size={11.5} color={UI.textSub}>{words.usd(x.amount)}</Txt> : null}
        </View>
      </Row>
    </SoftButton>
  );
});

/** The balance, its pockets, and everything the person has: balance, gold, lent money and money on its way. */
function Overview({ view, parts, onPocket, onJump }) {
  const { t } = useTranslation();
  const words = useWords();
  const { balance } = view.summary;
  const total = round2(parts.reduce((sum, p) => sum + p.value, 0));
  const { nextMonthIn = 0, nextMonthOut = 0, projectedBalance } = view.forecast || {};
  const gram = view.gold?.quote?.perGram?.[21];
  return (
    <View style={[PAGE, { gap: SPACING[4] }]}>
      <Soft radius={RADIUS['2xl']} style={{ padding: SPACING[4], gap: SPACING[4] }}>
        <View>
          <Txt center color={UI.textSub}>{t('wallet.available')}</Txt>
          <Txt center size={32} weight='bold' color={balance < 0 ? UI.dangerInk : UI.text} numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion='polite'>{words.money(balance)}</Txt>
        </View>
        <PocketPicker pockets={view.pockets} onChange={onPocket} />
        <View style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt size={12.5} color={UI.textSub}>{t('wallet.everything')}</Txt>
            <Txt size={14} weight='bold'>{words.money(total)}</Txt>
          </Row>
          {total > 0 ? (
            <Soft up={false} size='sm' radius={RADIUS.full} style={{ height: 14, padding: 3 }}>
              <Row gap={2} style={{ flex: 1, borderRadius: RADIUS.full, overflow: 'hidden' }}>
                {parts.filter(p => p.value > 0).map(p => <View key={p.id} style={{ flex: p.value / total, minWidth: 4, alignSelf: 'stretch', backgroundColor: p.color }} />)}
              </Row>
            </Soft>
          ) : null}
          <Row style={{ flexWrap: 'wrap', rowGap: 8, columnGap: 14 }}>
            {parts.map(p => {
              const Box = p.jump ? SoftButton : View;
              return (
                <Box key={p.id} {...(p.jump ? { size: 'sm', radius: RADIUS.full, onPress: () => onJump(p.jump), accessibilityLabel: `${p.label}, ${words.money(p.value)}` } : null)} style={{ minHeight: 34, justifyContent: 'center', paddingHorizontal: p.jump ? 12 : 2 }}>
                  <Row gap={6}>
                    <View style={{ width: 9, height: 9, borderRadius: RADIUS.full, backgroundColor: p.color }} />
                    <Txt size={11.5} color={UI.textSub}>{p.label}</Txt>
                    <Txt size={11.5} weight='bold'>{words.num(p.value)}</Txt>
                  </Row>
                </Box>
              );
            })}
          </Row>
        </View>
      </Soft>

      {nextMonthIn || nextMonthOut ? (
        <Soft radius={RADIUS.xl} style={{ padding: 14, gap: 6 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt weight='bold'>{t('wallet.nextMonth')}</Txt>
            <Txt size={14} weight='bold' color={projectedBalance < 0 ? UI.dangerInk : UI.text}>{words.money(projectedBalance)}</Txt>
          </Row>
          <Row gap={14}>
            <Txt size={12} color={UI.successInk}>{t('wallet.nextIn', { value: words.num(nextMonthIn) })}</Txt>
            <Txt size={12} color={UI.dangerInk}>{t('wallet.nextOut', { value: words.num(nextMonthOut) })}</Txt>
          </Row>
        </Soft>
      ) : null}

      {view.fx?.usdToEgp || gram ? (
        <Txt center size={12} color={UI.textSub}>
          {[view.fx?.usdToEgp ? t(view.fx.stale ? 'wallet.rateUsdOld' : 'wallet.rateUsd', { value: words.num(view.fx.usdToEgp) }) : '', gram ? t('wallet.rateGold', { value: words.num(gram, 0) }) : ''].filter(Boolean).join('  ·  ')}
        </Txt>
      ) : null}
    </View>
  );
}

function Loading() {
  return (
    <Pulse style={[PAGE, { gap: 16 }]}>
      <Bone w='100%' h={250} radius={RADIUS['2xl']} />
      {[0, 1, 2, 3].map(i => <Bone key={i} w='100%' h={68} radius={RADIUS.xl} />)}
    </Pulse>
  );
}

export default function WalletScreen() {
  const { t, isRTL } = useTranslation();
  const words = useWords();
  const barSpace = useBarSpace();
  const wallet = useWallet(useUserId());
  const { view, today, online } = wallet;

  const [tab, setTab] = useState('all');
  const [filters, setFilters] = useState(NO_FILTERS);
  // One sheet at a time: { kind, id, type, pocket }.
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState(false);
  const close = () => setSheet(null);

  const rows = useMemo(() => rowsOf(view), [view]);
  const shown = useMemo(() => filterRows(rows, tab, filters, today), [rows, tab, filters, today]);
  const openRow = useCallback(row => {
    Haptics.selectionAsync();
    setSheet({ kind: 'entry', row });
  }, []);
  // The open entry as it is now: it may have changed, or got its id from the server, meanwhile.
  const openId = sheet?.row ? idOf(sheet.row.id) : null;
  const current = openId ? rows.find(r => r.id === openId) : null;

  const parts = useMemo(
    () =>
      view
        ? [
            { id: 'balance', label: t('wallet.parts.balance'), value: view.summary.balance, color: UI.primary },
            { id: 'gold', label: t('wallet.parts.gold'), value: view.gold?.totalValue || 0, color: typeFill('gold'), jump: 'gold' },
            { id: 'lent', label: t('wallet.parts.lent'), value: view.lent?.total || 0, color: typeFill('lent'), jump: 'lent' },
            { id: 'pending', label: t('wallet.parts.pending'), value: view.summary.pendingTotal || 0, color: typeFill('money'), jump: 'money' },
          ]
        : [],
    [view, t],
  );

  const jump = type => {
    setTab(type);
    setFilters(type === 'money' ? { ...NO_FILTERS, status: 'pending' } : NO_FILTERS);
  };

  const save = (type, body) => {
    if (sheet.row) editEntry(sheet.row, body);
    else addEntry(type, body);
    close();
  };

  const remove = row =>
    Alert.alert(t('common.deleteTitle', { name: row.name }), t(row.type === 'gold' ? 'common.cannotUndo' : 'wallet.deleteHint'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          removeEntry(row);
          close();
        },
      },
    ]);

  const changeBalance = async ({ mode, pocket, amount }) => {
    if (mode === 'set') {
      setBalance(pocket, amount);
      close();
      return;
    }
    setBusy(true);
    try {
      await moveBalance(mode, pocket, amount);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      close();
    } catch (error) {
      // No answer: it may have arrived. The fresh balance tells, and the person decides.
      walletStore.refresh({ force: true });
      Alert.alert(t('common.error'), t(error?.response ? 'wallet.balanceFailed' : 'wallet.balanceUnknown'));
    } finally {
      setBusy(false);
    }
  };

  const filterable = tab === 'money' || tab === 'expense';
  const active = filterCount(tab, filters);
  const section = view && (tab === 'gold' ? view.gold : tab === 'lent' ? view.lent : tab === 'expense' ? view.expenses : null);
  const perGram = view?.gold?.quote?.perGram;

  const top = (
    <View>
      <ScreenHeader
        icon={Wallet}
        title={t('nav.wallet')}
        subtitle={formatDate(fromDayKey(today), isRTL, { weekday: 'long', day: 'numeric', month: 'long' })}
        actions={
          <>
            <HeaderButton icon={Calculator} label={t('wallet.calc.title')} disabled={!view} onPress={() => setSheet({ kind: 'calc' })} />
            <HeaderButton icon={Plus} label={t('wallet.newEntry')} text={t('wallet.add')} disabled={!view} onPress={() => setSheet({ kind: 'form', type: tab === 'all' ? 'money' : tab })} />
          </>
        }>
        <HeaderTabs
          isRTL={isRTL}
          active={tab}
          onChange={key => {
            setTab(key);
            setFilters(NO_FILTERS);
          }}
          tabs={[{ key: 'all', label: t('wallet.filters.all'), Icon: Layers, count: rows.length }, ...TYPES.map(key => ({ key, label: t(`wallet.types.${key}`), Icon: TYPE_ICONS[key], count: rows.filter(r => r.type === key).length }))]}
        />
      </ScreenHeader>
      <SyncLine quiet {...syncOf(wallet)} onRetry={walletStore.retry} />
      {view ? (
        <View style={{ gap: SPACING[4], paddingBottom: SPACING[4] }}>
          {tab === 'all' ? <Overview view={view} parts={parts} onPocket={pocket => setSheet({ kind: 'balance', pocket })} onJump={jump} /> : null}
          {tab === 'gold' && perGram ? (
            <Row gap={12} style={PAGE}>
              {KARATS.map(k => (
                <Soft key={k} size='sm' radius={RADIUS.lg} style={{ flex: 1, paddingVertical: 10 }}>
                  <Txt center size={11.5} color={UI.textSub}>{words.karat(k)}</Txt>
                  <Txt center size={14} weight='bold' color={UI.warningInk}>{words.num(perGram[k], 0)}</Txt>
                  <Txt center size={10.5} color={UI.textSub}>{t('wallet.perGram')}</Txt>
                </Soft>
              ))}
            </Row>
          ) : null}
          <Row style={[PAGE, { justifyContent: 'space-between', minHeight: 44 }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt size={14.5} weight='bold'>{t(tab === 'all' ? 'wallet.allEntries' : `wallet.types.${tab}`)}</Txt>
              {tab !== 'all' && shown.length ? <Txt size={12.5} color={UI.textSub}>{t('wallet.totalOf', { value: words.money(round2(shown.reduce((sum, r) => sum + Number(r.amount || 0), 0))) })}</Txt> : null}
            </View>
            {tab === 'expense' ? (
              <SoftButton size='sm' radius={RADIUS.full} accessibilityLabel={t('wallet.chart.title')} onPress={() => setSheet({ kind: 'chart' })} style={{ width: 44, height: 44 }}>
                <BarChart3 size={18} color={UI.textSub} strokeWidth={2.2} />
              </SoftButton>
            ) : null}
            {filterable ? (
              <SoftButton size='sm' selected={active > 0} radius={RADIUS.full} accessibilityLabel={active ? `${t('wallet.filters.title')}, ${active}` : t('wallet.filters.title')} onPress={() => setSheet({ kind: 'filter' })} style={{ minWidth: 44, height: 44, paddingHorizontal: 13 }}>
                <Row gap={6}>
                  <SlidersHorizontal size={18} color={active ? UI.primaryInk : UI.textSub} strokeWidth={2.2} />
                  {active ? <Txt weight='bold' color={UI.primaryInk}>{active}</Txt> : null}
                </Row>
              </SoftButton>
            ) : null}
          </Row>
        </View>
      ) : null}
    </View>
  );

  const empty = !view ? (
    wallet.failed || (wallet.ready && !online) ? <LoadErrorView onRetry={walletStore.retry} /> : <Loading />
  ) : section?.available === false ? (
    <StateView icon={TYPE_ICONS[tab]} title={t('wallet.notReady')} style={{ paddingVertical: 32 }} />
  ) : active ? (
    <StateView icon={SlidersHorizontal} title={t('wallet.noMatch')} actionLabel={t('wallet.filters.clear')} onAction={() => setFilters(NO_FILTERS)} style={{ paddingVertical: 32 }} />
  ) : (
    <StateView icon={tab === 'all' ? Receipt : TYPE_ICONS[tab]} title={t('wallet.empty')} hint={t('wallet.emptyHint')} actionLabel={t('wallet.add')} actionIcon={Plus} onAction={() => setSheet({ kind: 'form', type: tab === 'all' ? 'money' : tab })} style={{ paddingVertical: 32 }} />
  );

  return (
    <View style={{ flex: 1, backgroundColor: NEU_PAGE }}>
      <FlatList
        data={shown}
        keyExtractor={r => r.key}
        renderItem={({ item }) => <EntryRow row={item} today={today} onPress={openRow} />}
        ListHeaderComponent={top}
        ListEmptyComponent={empty}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={7}
        contentContainerStyle={{ paddingBottom: barSpace }}
      />

      <EntrySheet
        open={sheet?.kind === 'entry' && !!current}
        row={current || sheet?.row}
        today={today}
        perGram={perGram}
        onClose={close}
        onToggle={() => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          toggleReceived(current);
          close();
        }}
        onRepeat={recurring => editEntry(current, { recurring })}
        onEdit={() => setSheet({ kind: 'form', row: current })}
        onDelete={() => remove(current)}
        onForget={() => {
          forgetRefused(current);
          close();
        }}
      />
      <EntryFormSheet open={sheet?.kind === 'form'} row={sheet?.kind === 'form' ? sheet.row : null} startType={sheet?.type} wallet={view} onSave={save} onClose={close} />
      <BalanceSheet open={sheet?.kind === 'balance'} pocket={sheet?.pocket || 'cash'} pockets={view?.pockets} online={online} busy={busy} onSubmit={changeBalance} onClose={close} />
      <CalcSheet open={sheet?.kind === 'calc'} sources={parts} onClose={close} />
      <FilterSheet open={sheet?.kind === 'filter'} type={filterable ? tab : 'money'} filters={filters} onChange={setFilters} onClose={close} />
      <ChartSheet open={sheet?.kind === 'chart'} rows={rows} today={today} onClose={close} />
    </View>
  );
}
