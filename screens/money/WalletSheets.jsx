import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BarChart3, Calculator, Check, ChevronLeft, ChevronRight, Minus, Pencil, Plus, Receipt, Repeat, Save, SlidersHorizontal, Trash2, Undo2, X } from 'lucide-react-native';
import { spoken, useTranslation } from '../../helpers/i18n';
import { dayKey, formatDate, fromDayKey, parseMoney } from '../../helpers/format';
import { Soft, SoftButton } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI } from '../../helpers/theme';
import { round2 } from '../../helpers/walletRules';
import { Chip, Chips, FieldLabel, SettingRow, SoftAction } from '../../components/atoms/SoftControls';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import StateView from '../../components/atoms/StateView';
import { POCKET_ICONS, Row, TYPE_ICONS, Txt, typeFill, typeInk, useWords } from './walletParts';

const Body = ({ children }) => (
  <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[2], paddingBottom: SPACING[6], gap: SPACING[4] }}>
    {children}
  </ScrollView>
);

// ── One entry ───────────────────────────────────────────────────────────────

function detailsOf(row, { t, words, today, perGram }) {
  const x = row.source;
  const yesNo = v => t(v ? 'wallet.balanceYes' : 'wallet.balanceNo');
  if (row.type === 'gold')
    return [
      [t('wallet.weight'), words.grams(x.grams)],
      [t('wallet.karat'), words.karat(x.karat)],
      [t('wallet.gramToday'), perGram?.[x.karat] ? words.money(perGram[x.karat]) : null],
    ];
  if (row.type === 'lent') return [[t('wallet.lentOn'), words.day(x.date)], [t('wallet.fromBalance'), yesNo(x.affectsBalance === true)], [t('wallet.notes'), x.notes]];
  const pocket = [t(row.type === 'money' ? 'wallet.goesInto' : 'wallet.paidFrom'), t(`wallet.pockets.${x.pocket || 'cash'}`)];
  if (row.type === 'expense') {
    const counts = x.affectsBalance !== false;
    return [
      [t('wallet.spentOn'), words.day(x.date)],
      [t('wallet.fromBalance'), counts && x.date > today ? t('wallet.balanceLater') : yesNo(counts)],
      counts ? pocket : [],
      [t('wallet.notes'), x.notes],
    ];
  }
  return [
    [t(x.kind === 'received' ? 'wallet.receivedOn' : 'wallet.expectedOn'), words.day(x.date)],
    [t('wallet.inDollars'), x.currency === 'USD' ? words.usd(x.amount) : null],
    [t('wallet.usdRate'), x.currency === 'USD' && x.fxRate ? words.money(x.fxRate) : null],
    pocket,
    [t('wallet.notes'), x.notes],
  ];
}

export function EntrySheet({ row, open, today, perGram, onClose, onToggle, onRepeat, onEdit, onDelete, onForget }) {
  const { t } = useTranslation();
  const words = useWords();
  const x = row?.source;
  const received = x?.kind === 'received';
  return (
    <SoftSheet visible={open} onClose={onClose} icon={TYPE_ICONS[row?.type || 'money']} title={row?.name || ''} subtitle={row ? t(`wallet.types.${row.type}`) : ''} height={0.72}>
      {row ? (
        <Body>
          <Soft up={false} size='sm' radius={RADIUS.xl} style={{ paddingVertical: 14, paddingHorizontal: 16 }}>
            <Txt center size={12} color={UI.textSub}>{t(row.type === 'gold' ? 'wallet.worthToday' : 'wallet.amount')}</Txt>
            <Txt center size={26} weight='bold' color={typeInk(row.type)} numberOfLines={1} adjustsFontSizeToFit>{words.money(row.amount)}</Txt>
          </Soft>
          {x._waiting ? <Txt size={12.5} weight='semiBold' color={x._refused ? UI.dangerInk : UI.warningInk}>{t(x._refused ? 'wallet.refused' : 'wallet.waiting')}</Txt> : null}
          <View style={{ gap: 10 }}>
            {detailsOf(row, { t, words, today, perGram })
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <Row key={label} style={{ alignItems: 'flex-start' }}>
                  <Txt color={UI.textSub}>{label}</Txt>
                  <Txt end size={13.5} weight='semiBold' style={{ flex: 1 }}>{value}</Txt>
                </Row>
              ))}
          </View>
          {x._refused ? (
            <SoftAction danger icon={Trash2} label={t('wallet.forget')} onPress={onForget} />
          ) : (
            <>
              {row.type === 'money' || row.type === 'expense' ? (
                <SettingRow icon={Repeat} title={t('wallet.monthly')} hint={t(row.type === 'money' ? 'wallet.monthlyMoney' : 'wallet.monthlySpend')} value={x.recurring === true} onValueChange={onRepeat} />
              ) : null}
              {row.type === 'money' ? <SoftAction icon={received ? Undo2 : Check} quiet={received} label={t(received ? 'wallet.markWaiting' : 'wallet.markReceived')} onPress={onToggle} /> : null}
              <Row gap={14}>
                <SoftAction quiet icon={Pencil} label={t('common.edit')} onPress={onEdit} style={{ flex: 1 }} />
                <SoftAction danger icon={Trash2} label={t('common.delete')} onPress={onDelete} style={{ flex: 1 }} />
              </Row>
            </>
          )}
        </Body>
      ) : null}
    </SoftSheet>
  );
}

// ── The balance of one pocket ───────────────────────────────────────────────

function BalanceForm({ pocket, balance, online, busy, onSubmit }) {
  const { t } = useTranslation();
  const words = useWords();
  const [mode, setMode] = useState('set');
  const [amount, setAmount] = useState(String(balance));
  const typed = parseMoney(amount);
  const value = round2(typed);
  const ok = Number.isFinite(typed) && value >= 0 && value <= 1000000000 && (mode === 'set' || value > 0);
  const next = round2(mode === 'set' ? value : mode === 'add' ? balance + value : balance - value);
  const blocked = mode !== 'set' && !online;
  return (
    <Body>
      <Chips
        value={mode}
        onChange={id => {
          setMode(id);
          setAmount(id === 'set' ? String(balance) : '');
        }}
        options={['set', 'add', 'subtract'].map(id => ({ id, label: t(`wallet.balanceModes.${id}`) }))}
      />
      <SoftInput label={t('wallet.amount')} value={amount} onChangeText={setAmount} placeholder='0' keyboardType='decimal-pad' maxLength={16} selectTextOnFocus after={<Txt weight='bold' color={UI.textSub}>{t('wallet.egp')}</Txt>} inputStyle={{ fontSize: 20, lineHeight: 30 }} />
      {mode !== 'set' ? <Txt weight='semiBold' color={ok && next < 0 ? UI.dangerInk : UI.textSub}>{t('wallet.balanceAfter', { before: words.money(balance), after: ok ? words.money(next) : '—' })}</Txt> : null}
      {blocked ? <Txt size={12.5} weight='semiBold' color={UI.warningInk}>{t('wallet.needsOnline')}</Txt> : null}
      <SoftAction icon={Save} label={t('common.save')} disabled={!ok || blocked || busy} onPress={() => onSubmit({ mode, pocket, amount: value })} />
    </Body>
  );
}

export function BalanceSheet({ open, pocket, pockets, online, busy, onSubmit, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={POCKET_ICONS[pocket]} title={t(`wallet.pockets.${pocket}`)} subtitle={t('wallet.editBalance')} height={0.55}>
      {open ? <BalanceForm key={pocket} pocket={pocket} balance={round2(pockets?.[pocket])} online={online} busy={busy} onSubmit={onSubmit} /> : null}
    </SoftSheet>
  );
}

// ── Calculator: add up parts of the wallet and numbers of your own ──────────

export function CalcSheet({ open, sources, onClose }) {
  const { t, isRTL } = useTranslation();
  const words = useWords();
  const [picked, setPicked] = useState(['balance', 'gold']);
  const [extras, setExtras] = useState([]);
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const typed = parseMoney(amount);
  const value = round2(typed);
  const ok = Number.isFinite(typed) && value > 0;
  const total = round2([...sources.filter(s => picked.includes(s.id)), ...extras].reduce((sum, x) => sum + x.value, 0));
  const add = sign => {
    setExtras(list => [...list, { id: `x${Date.now()}`, label: label.trim() || t(sign > 0 ? 'wallet.calc.plus' : 'wallet.calc.minus'), value: sign * value }]);
    setLabel('');
    setAmount('');
  };
  return (
    <SoftSheet visible={open} onClose={onClose} icon={Calculator} title={t('wallet.calc.title')} subtitle={t('wallet.calc.hint')} height={0.86}>
      <Body>
        <Soft up={false} size='sm' radius={RADIUS.xl} style={{ padding: 16 }}>
          <Txt center size={12} color={UI.textSub}>{t('wallet.calc.result')}</Txt>
          <Txt center size={28} weight='bold' color={total < 0 ? UI.dangerInk : UI.primaryInk} numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion='polite'>{words.money(total)}</Txt>
        </Soft>
        <View>
          <FieldLabel>{t('wallet.calc.fromWallet')}</FieldLabel>
          <Chips value={picked} onChange={setPicked} options={sources.map(s => ({ id: s.id, label: `${s.label} · ${words.num(s.value)}` }))} />
        </View>
        <View style={{ gap: 12 }}>
          <FieldLabel style={{ marginBottom: 0 }}>{t('wallet.calc.own')}</FieldLabel>
          <SoftInput placeholder={t('wallet.calc.ownName')} value={label} onChangeText={setLabel} maxLength={60} />
          <SoftInput placeholder='0' accessibilityLabel={t('wallet.amount')} value={amount} onChangeText={setAmount} keyboardType='decimal-pad' maxLength={16} after={<Txt weight='bold' color={UI.textSub}>{t('wallet.egp')}</Txt>} />
          <Row gap={14}>
            <SoftAction quiet icon={Plus} label={t('wallet.calc.plus')} disabled={!ok} onPress={() => add(1)} style={{ flex: 1 }} />
            <SoftAction quiet icon={Minus} label={t('wallet.calc.minus')} disabled={!ok} onPress={() => add(-1)} style={{ flex: 1 }} />
          </Row>
          {extras.map(x => (
            <Row key={x.id}>
              <Txt numberOfLines={1} style={{ flex: 1 }}>{x.label}</Txt>
              <Txt weight='bold' color={x.value < 0 ? UI.dangerInk : UI.text}>{words.money(x.value)}</Txt>
              <SoftButton size='sm' radius={RADIUS.full} hitSlop={6} accessibilityLabel={`${spoken('delete', isRTL)}, ${x.label}`} onPress={() => setExtras(list => list.filter(y => y.id !== x.id))} style={{ width: 36, height: 36 }}>
                <X size={15} color={UI.textSub} strokeWidth={2.4} />
              </SoftButton>
            </Row>
          ))}
        </View>
      </Body>
    </SoftSheet>
  );
}

// ── Filters ─────────────────────────────────────────────────────────────────

export const NO_FILTERS = { status: 'all', repeat: 'all', min: '', days: '' };

/** The rows a tab shows, after its filters. */
export function filterRows(rows, type, f, today) {
  const days = Math.floor(parseMoney(f.days));
  let first = '';
  if (days > 0) {
    const from = fromDayKey(today);
    from.setDate(from.getDate() - days + 1);
    first = dayKey(from);
  }
  const min = parseMoney(f.min);
  return rows.filter(r => {
    if (type !== 'all' && r.type !== type) return false;
    if (type !== 'money' && type !== 'expense') return true;
    if (f.repeat !== 'all' && (r.source.recurring === true) !== (f.repeat === 'monthly')) return false;
    if (type === 'money') return f.status === 'all' || r.source.kind === f.status;
    return !(min > 0 && r.amount <= min) && !(first && r.date < first);
  });
}

export const filterCount = (type, f) => (type === 'money' ? [f.status !== 'all', f.repeat !== 'all'] : type === 'expense' ? [f.repeat !== 'all', f.min, f.days] : []).filter(Boolean).length;

export function FilterSheet({ open, type, filters, onChange, onClose }) {
  const { t } = useTranslation();
  const set = patch => onChange({ ...filters, ...patch });
  return (
    <SoftSheet visible={open} onClose={onClose} icon={SlidersHorizontal} title={t('wallet.filters.title')} subtitle={t(`wallet.types.${type}`)} height={0.62}>
      <Body>
        {type === 'money' ? (
          <View>
            <FieldLabel>{t('wallet.filters.status')}</FieldLabel>
            <Chips value={filters.status} onChange={status => set({ status })} options={['all', 'pending', 'received'].map(id => ({ id, label: t(`wallet.filters.${id}`) }))} />
          </View>
        ) : null}
        <View>
          <FieldLabel>{t('wallet.filters.repeat')}</FieldLabel>
          <Chips value={filters.repeat} onChange={repeat => set({ repeat })} options={['all', 'monthly', 'once'].map(id => ({ id, label: t(`wallet.filters.${id}`) }))} />
        </View>
        {type === 'expense' ? (
          <>
            <SoftInput label={t('wallet.filters.min')} placeholder='0' value={filters.min} onChangeText={min => set({ min })} keyboardType='decimal-pad' maxLength={12} />
            <SoftInput label={t('wallet.filters.days')} placeholder={t('wallet.filters.daysHint')} value={filters.days} onChangeText={days => set({ days })} keyboardType='number-pad' maxLength={4} />
          </>
        ) : null}
        <Row gap={14}>
          <SoftAction label={t('common.ok')} onPress={onClose} style={{ flex: 1 }} />
          <SoftAction quiet label={t('wallet.filters.clear')} onPress={() => onChange(NO_FILTERS)} style={{ flex: 1 }} />
        </Row>
      </Body>
    </SoftSheet>
  );
}

// ── Spending, day by day ────────────────────────────────────────────────────

const CHART_H = 130;

function SpendChart({ rows, today }) {
  const { t, isRTL } = useTranslation();
  const words = useWords();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(null);
  const inMonth = useMemo(() => rows.filter(r => r.type === 'expense' && String(r.date).startsWith(month)), [rows, month]);
  const [y, m] = month.split('-').map(Number);
  const days = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const totals = days.map(d => round2(inMonth.filter(r => r.date === d).reduce((sum, r) => sum + r.amount, 0)));
  const top = Math.max(...totals, 1);
  const total = round2(totals.reduce((a, b) => a + b, 0));
  const shown = day ? inMonth.filter(r => r.date === day) : inMonth;
  const arrow = (by, Icon, name) => (
    <SoftButton
      size='sm'
      radius={RADIUS.full}
      accessibilityLabel={spoken(name, isRTL)}
      onPress={() => {
        Haptics.selectionAsync();
        setMonth(dayKey(new Date(y, m - 1 + by, 1)).slice(0, 7));
        setDay(null);
      }}
      style={{ width: 44, height: 44 }}>
      <Icon size={18} color={UI.text} strokeWidth={2.3} />
    </SoftButton>
  );
  return (
    <Body>
      <Row>
        {arrow(-1, isRTL ? ChevronRight : ChevronLeft, 'previous')}
        <View style={{ flex: 1 }}>
          <Txt center size={15} weight='bold'>{formatDate(new Date(y, m - 1, 1), isRTL, { month: 'long', year: 'numeric' })}</Txt>
          <Txt center size={12.5} color={UI.textSub}>{t('wallet.chart.total', { value: words.money(total) })}</Txt>
        </View>
        {arrow(1, isRTL ? ChevronLeft : ChevronRight, 'next')}
      </Row>
      <Soft up={false} size='sm' radius={RADIUS.xl} style={{ padding: 12 }}>
        <Row gap={2} style={{ height: CHART_H, alignItems: 'flex-end' }}>
          {days.map((d, i) => (
            <Pressable
              key={d}
              disabled={!totals[i]}
              accessibilityRole='button'
              accessible={!!totals[i]}
              accessibilityLabel={`${words.day(d)}, ${words.money(totals[i])}`}
              accessibilityState={{ selected: day === d }}
              onPress={() => {
                Haptics.selectionAsync();
                setDay(day === d ? null : d);
              }}
              style={{ flex: 1, height: CHART_H, justifyContent: 'flex-end' }}>
              <View style={{ height: totals[i] ? Math.max(4, (totals[i] / top) * CHART_H) : 2, borderRadius: 3, backgroundColor: totals[i] ? typeFill('expense') : UI.border, opacity: !day || day === d ? 1 : 0.35 }} />
            </Pressable>
          ))}
        </Row>
        <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
          {[1, 10, 20, days.length].map(n => <Txt key={n} size={11} color={UI.textSub}>{n}</Txt>)}
        </Row>
      </Soft>
      {day ? <Chip icon={X} label={words.day(day)} selected onPress={() => setDay(null)} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} /> : null}
      {shown.length ? (
        shown.map(r => (
          <Row key={r.key}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt numberOfLines={1} size={13.5} weight='semiBold'>{r.name}</Txt>
              <Txt size={11.5} color={UI.textSub}>{[words.day(r.date), r.source.recurring ? t('wallet.monthly') : '', r.source.affectsBalance === false ? t('wallet.offBalance') : ''].filter(Boolean).join(' · ')}</Txt>
            </View>
            <Txt weight='bold' color={typeInk('expense')}>{words.money(r.amount)}</Txt>
          </Row>
        ))
      ) : (
        <StateView icon={Receipt} title={t('wallet.chart.empty')} style={{ paddingVertical: 24 }} />
      )}
    </Body>
  );
}

export function ChartSheet({ open, rows, today, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={BarChart3} title={t('wallet.chart.title')} height={0.86}>
      {open ? <SpendChart rows={rows} today={today} /> : null}
    </SoftSheet>
  );
}
