import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, Plus, Repeat, Save, Wallet } from 'lucide-react-native';
import { useTranslation } from '../../helpers/i18n';
import { dayKey, parseMoney } from '../../helpers/format';
import { SPACING, UI } from '../../helpers/theme';
import { KARATS, round2 } from '../../helpers/walletRules';
import { Chips, SettingRow, SoftAction } from '../../components/atoms/SoftControls';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import StateView from '../../components/atoms/StateView';
import { DayInput, PocketPicker, TYPES, TYPE_ICONS, Txt, typeInk, useWords } from './walletParts';

// The limits of the server (wallet-tracker.dto.ts).
const NAME_MAX = { money: 180, expense: 180, lent: 120, gold: 120 };
const AMOUNT_MAX = 100000000;
const GRAMS_MAX = 1000000;

const blank = type => ({ type, name: '', amount: '', currency: 'EGP', date: dayKey(new Date()), received: false, recurring: false, pocket: 'cash', affectsBalance: true, karat: 21 });

function fromRow(row) {
  const x = row.source;
  return {
    ...blank(row.type),
    name: row.name || '',
    amount: String(row.type === 'gold' ? x.grams : x.amount),
    currency: x.currency || 'EGP',
    date: x.date,
    received: x.kind === 'received',
    recurring: x.recurring === true,
    pocket: x.pocket || 'cash',
    affectsBalance: row.type === 'lent' ? x.affectsBalance === true : x.affectsBalance !== false,
    karat: x.karat || 21,
  };
}

/** What the server takes for this kind of entry. `received` is only told when the entry is new. */
function bodyOf(f, value, goldName, isNew) {
  const name = f.name.trim();
  if (f.type === 'gold') return { name: name || goldName, grams: value, karat: f.karat };
  if (f.type === 'lent') return { person: name, amount: value, date: f.date, affectsBalance: f.affectsBalance };
  if (f.type === 'expense') return { name, amount: value, date: f.date, affectsBalance: f.affectsBalance, recurring: f.recurring, pocket: f.pocket };
  return { name, amount: value, currency: f.currency, date: f.date, recurring: f.recurring, pocket: f.pocket, ...(isNew ? { received: f.received } : null) };
}

function Form({ row, startType, wallet, onSave }) {
  const { t } = useTranslation();
  const words = useWords();
  const [f, setF] = useState(() => (row ? fromRow(row) : blank(startType)));
  const [tried, setTried] = useState(false);
  const set = patch => setF(prev => ({ ...prev, ...patch }));
  const { type } = f;
  const isGold = type === 'gold';
  const isMoney = type === 'money';

  const typed = parseMoney(f.amount);
  const value = isGold ? Math.round(typed * 1000) / 1000 : round2(typed);
  const amountOk = Number.isFinite(typed) && value > 0 && value <= (isGold ? GRAMS_MAX : AMOUNT_MAX);
  const nameOk = isGold || !!f.name.trim();
  const rate = wallet.fx?.usdToEgp;
  const perGram = wallet.gold?.quote?.perGram;
  const section = isGold ? wallet.gold : type === 'lent' ? wallet.lent : type === 'expense' ? wallet.expenses : null;
  // What this spend already took out of the pocket is there for it again.
  const taken = row && type === 'expense' && row.source.balanceApplied && row.source.pocket === f.pocket ? Number(row.source.amount) : 0;
  const left = Number(wallet.pockets?.[f.pocket] || 0) + taken;
  const short = type === 'expense' && f.affectsBalance && amountOk && value > left;

  const submit = () => {
    if (!amountOk || !nameOk) {
      setTried(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSave(type, bodyOf(f, value, t('wallet.goldName', { karat: f.karat }), !row));
  };

  const dateLabel = isMoney ? (f.received ? 'receivedOn' : 'expectedOn') : type === 'lent' ? 'lentOn' : 'spentOn';
  return (
    <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: SPACING[4], paddingTop: SPACING[2], paddingBottom: SPACING[6], gap: SPACING[4] }}>
      {row ? null : (
        <Chips
          value={type}
          onChange={next => {
            set({ type: next });
            setTried(false);
          }}
          options={TYPES.map(id => ({ id, label: t(`wallet.types.${id}`), icon: TYPE_ICONS[id], color: typeInk(id) }))}
        />
      )}
      <Txt size={12.5} color={UI.textSub}>{t(`wallet.typeHint.${type}`)}</Txt>

      {section?.available === false ? (
        <StateView icon={TYPE_ICONS[type]} title={t('wallet.notReady')} style={{ paddingVertical: 24 }} />
      ) : (
        <>
          <SoftInput
            label={t(`wallet.nameLabel.${type}`)}
            placeholder={isGold ? t('wallet.goldName', { karat: f.karat }) : t(`wallet.namePlaceholder.${type}`)}
            value={f.name}
            onChangeText={name => set({ name })}
            maxLength={NAME_MAX[type]}
            error={tried && !nameOk ? t('wallet.nameMissing') : ''}
          />
          <SoftInput
            label={t(isGold ? 'wallet.weight' : 'wallet.amount')}
            placeholder='0'
            value={f.amount}
            keyboardType='decimal-pad'
            onChangeText={text => set(isMoney && text.includes('$') ? { amount: text.replace(/\$/g, ''), currency: 'USD' } : { amount: text })}
            maxLength={16}
            after={<Txt weight='bold' color={UI.textSub}>{isGold ? t('common.g') : t(f.currency === 'USD' && isMoney ? 'wallet.usd' : 'wallet.egp')}</Txt>}
            error={tried && !amountOk ? t(isGold ? 'wallet.weightBad' : 'wallet.amountBad') : ''}
          />
          {isMoney ? (
            <View style={{ gap: 8 }}>
              <Chips value={f.currency} onChange={currency => set({ currency })} options={['EGP', 'USD'].map(id => ({ id, label: t(id === 'USD' ? 'wallet.dollars' : 'wallet.pounds') }))} />
              {f.currency === 'USD' ? (
                <Txt size={12.5} weight='semiBold' color={UI.infoInk}>{rate ? t('wallet.usdHint', { rate: words.num(rate), value: words.money(amountOk ? round2(value * rate) : 0) }) : t('wallet.noRate')}</Txt>
              ) : null}
            </View>
          ) : null}

          {isGold ? (
            <View>
              <Txt size={12.5} weight='semiBold' color={UI.textSub} style={{ marginBottom: 8 }}>{t('wallet.karat')}</Txt>
              <Chips
                value={f.karat}
                onChange={karat => set({ karat })}
                options={(KARATS.includes(f.karat) ? KARATS : [...KARATS, f.karat]).map(id => ({ id, label: perGram?.[id] ? `${words.karat(id)} · ${words.num(perGram[id], 0)}` : words.karat(id) }))}
              />
              <Txt weight='bold' color={UI.warningInk} style={{ marginTop: 12 }}>
                {perGram?.[f.karat] ? t('wallet.worthNow', { value: words.money(amountOk ? round2(value * perGram[f.karat]) : 0) }) : t('wallet.noGoldPrice')}
              </Txt>
            </View>
          ) : (
            <>
              <DayInput label={t(`wallet.${dateLabel}`)} value={f.date} onChange={date => set({ date })} />
              {isMoney && !row ? <SettingRow icon={CheckCircle2} title={t('wallet.alreadyReceived')} hint={t('wallet.alreadyReceivedHint')} value={f.received} onValueChange={received => set({ received })} /> : null}
              {isMoney ? null : (
                <SettingRow icon={Wallet} title={t('wallet.fromBalance')} hint={t(type === 'lent' ? 'wallet.fromBalanceLent' : 'wallet.fromBalanceSpend')} value={f.affectsBalance} onValueChange={affectsBalance => set({ affectsBalance })} />
              )}
              {type === 'lent' || (type === 'expense' && !f.affectsBalance) ? null : (
                <View>
                  <Txt size={12.5} weight='semiBold' color={UI.textSub} style={{ marginBottom: 8 }}>{t(isMoney ? 'wallet.goesInto' : 'wallet.paidFrom')}</Txt>
                  <PocketPicker value={f.pocket} onChange={pocket => set({ pocket })} pockets={wallet.pockets} />
                  {short ? <Txt size={12} weight='semiBold' color={UI.warningInk} style={{ marginTop: 8 }}>{t('wallet.pocketShort', { left: words.money(left) })}</Txt> : null}
                </View>
              )}
              {type === 'lent' ? null : <SettingRow icon={Repeat} title={t('wallet.monthly')} hint={t(isMoney ? 'wallet.monthlyMoney' : 'wallet.monthlySpend')} value={f.recurring} onValueChange={recurring => set({ recurring })} />}
            </>
          )}
          <SoftAction icon={row ? Save : Plus} label={t(row ? 'common.save' : 'wallet.add')} onPress={submit} />
        </>
      )}
    </ScrollView>
  );
}

/** Adds an entry, or changes `row`. */
export default function EntryFormSheet({ open, row, startType = 'money', wallet, onSave, onClose }) {
  const { t } = useTranslation();
  const type = row?.type || startType;
  return (
    <SoftSheet visible={open} onClose={onClose} icon={row ? TYPE_ICONS[type] : Plus} title={t(row ? `wallet.editTitle.${type}` : 'wallet.newEntry')} height={0.9}>
      {open && wallet ? <Form key={row?.key || `new-${startType}`} row={row} startType={startType} wallet={wallet} onSave={onSave} /> : null}
    </SoftSheet>
  );
}
