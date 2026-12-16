import React, { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { AlertTriangle, Award, Beef, Bike, Calendar, ChevronLeft, ChevronRight, CloudOff, Droplets, FileText, Flame, Info, PersonStanding, Phone, Shield, Star, Timer, Trash2, User, Wheat, Zap } from 'lucide-react-native';
import apiClient from '../../helpers/apiClient';
import { sessionTeardown } from '../../helpers/sessionTeardown';
import { privacyPolicyUrl, termsOfServiceUrl } from '../../helpers/legal';
import { spoken, useTranslation } from '../../helpers/i18n';
import { daysAgo, formatDate, fromDayKey } from '../../helpers/format';
import { SCAN_FIELDS, weightTrend } from '../../helpers/profileRules';
import { RADIUS, SPACING, UI } from '../../helpers/theme';
import { Soft, SoftButton } from '../../helpers/NeuRaised';
import { useTenantTheme } from '../../context/TenantThemeContext';
import { Alert } from '../../components/atoms/SoftAlert';
import BrandLogo from '../../components/atoms/BrandLogo';
import { ContactIcons, ContactRows, useBrandContact } from '../../components/atoms/BrandContact';
import HScroll from '../../components/atoms/HScroll';
import { Card, SoftAction } from '../../components/atoms/SoftControls';
import { Row, Txt } from '../money/walletParts';
import { ACTIVITY } from './ProfileSheets';
import { SIDES, SidePhoto, photoUrl } from './PhotoSheets';

// Isolated, so the sign and the number keep their order next to Arabic words.
const signed = n => `\u2066${n > 0 ? '+' : ''}${n}\u2069`;

/** A fact on the header: whose coach, which plan. */
export function HeaderFact({ icon: Icon, label, value }) {
  return (
    <Soft up={false} on='header' size='sm' radius={RADIUS.lg} style={{ flex: 1, minWidth: 0, paddingVertical: 7, paddingHorizontal: 10 }}>
      <Row gap={8}>
        <Icon size={16} color={UI.onHeader} strokeWidth={2.1} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={11} color={UI.onHeader} numberOfLines={1}>{label}</Txt>
          <Txt size={12.5} weight='bold' color={UI.onHeader} numberOfLines={1}>{value}</Txt>
        </View>
      </Row>
    </Soft>
  );
}

export function GoalsCard({ user }) {
  const { t } = useTranslation();
  const goals = [
    ['calories', user.caloriesTarget, 'kcal', Flame, UI.catOrange],
    ['protein', user.proteinPerDay, 'g', Beef, UI.primaryInk],
    ['carbs', user.carbsPerDay, 'g', Zap, UI.warningInk],
    ['fats', user.fatsPerDay, 'g', Droplets, UI.catPink],
    ['fiber', user.FiberTarget, 'g', Wheat, UI.successInk],
  ].filter(([key, value]) => key !== 'fiber' || value);
  return (
    <Card title={t('profile.nutrition.title')} hint={t('profile.nutrition.subtitle')}>
      <Row gap={10}>
        {goals.map(([key, value, unit, Icon, color]) => (
          <Soft key={key} up={false} size='sm' radius={RADIUS.lg} style={{ flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4 }}>
            <Icon size={17} color={color} strokeWidth={2.2} />
            <Txt center size={16} weight='bold' numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value == null || value === '' ? '—' : Number(value)}</Txt>
            <Txt center size={11} color={UI.textSub}>{t(`profile.units.${unit}`)}</Txt>
            <Txt center size={11} weight='semiBold' color={UI.textSub} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{t(`profile.nutrition.${key}`)}</Txt>
          </Soft>
        ))}
      </Row>
    </Card>
  );
}

function InfoRow({ icon: Icon, label, value, color = UI.primaryInk, first }) {
  return (
    <Row gap={12} style={{ paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: UI.divider }}>
      <Icon size={18} color={color} strokeWidth={2.1} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt size={11.5} color={UI.textSub}>{label}</Txt>
        <Txt size={14} weight='semiBold' selectable>{value}</Txt>
      </View>
    </Row>
  );
}

export function DetailsCard({ user }) {
  const { t, isRTL } = useTranslation();
  const end = user.subscriptionEnd ? fromDayKey(String(user.subscriptionEnd).slice(0, 10)) : null;
  const left = end ? -daysAgo(end) : null;
  const rows = [
    [User, 'name', user.name],
    [Info, 'email', user.email],
    [Phone, 'phone', user.phone],
    [PersonStanding, 'gender', user.gender && t(`profile.gender.${user.gender}`)],
    [Calendar, 'birthDate', user.birthDate && formatDate(String(user.birthDate).slice(0, 10), isRTL)],
    [Award, 'membership', user.membership],
    [Bike, 'activityLevel', user.activityLevel && (ACTIVITY[user.activityLevel] ? t(`profile.activity.${ACTIVITY[user.activityLevel]}`) : user.activityLevel)],
    [Timer, 'defaultRest', user.defaultRestSeconds && t('profile.info.seconds', { count: user.defaultRestSeconds })],
    [Star, 'points', user.points == null ? null : String(user.points)],
    [FileText, 'notes', user.notes],
  ].filter(([, , value]) => value);
  return (
    <Card title={t('profile.info.title')} hint={t('profile.info.subtitle')}>
      {rows.map(([icon, key, value], i) => <InfoRow key={key} icon={icon} label={t(`profile.info.${key}`)} value={value} first={!i} />)}
      {end ? <InfoRow icon={Calendar} color={left <= 7 ? UI.warningInk : UI.primaryInk} label={t('profile.subscription.end')} value={`${formatDate(end, isRTL)} · ${left < 0 ? t('profile.subscription.expired') : t('profile.subscription.daysLeft', { count: left })}`} /> : null}
    </Card>
  );
}

export function WeightCard({ rows }) {
  const { t, isRTL } = useTranslation();
  const trend = useMemo(() => weightTrend(rows), [rows]);
  const kg = t('profile.units.kg');
  if (!trend)
    return (
      <Card title={t('profile.weight.title')}>
        <Txt color={UI.textSub}>{t('profile.weight.noDataHint')}</Txt>
      </Card>
    );
  return (
    <Card title={t('profile.weight.title')} hint={t('profile.weight.subtitle')}>
      <Row gap={10}>
        {[['start', trend.first], ['current', trend.last], ['change', signed(trend.change)]].map(([key, value]) => (
          <Soft key={key} up={false} size='sm' radius={RADIUS.lg} style={{ flex: 1, alignItems: 'center', paddingVertical: 10 }}>
            <Txt center size={11.5} color={UI.textSub}>{t(`profile.weight.${key}`)}</Txt>
            <Txt center size={15} weight='bold' color={key === 'current' ? UI.primaryInk : UI.text}>{`${value} ${kg}`}</Txt>
          </Soft>
        ))}
      </Row>
      {/* The newest first: it is the one people look for. */}
      <HScroll key={trend.list[trend.list.length - 1].id} contentContainerStyle={{ gap: 12, paddingVertical: 14, paddingHorizontal: 4 }}>
        {trend.list.slice(-30).reverse().map(r => (
          <Soft key={r.id} size='sm' radius={RADIUS.lg} style={{ minWidth: 72, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 10 }}>
            <Txt center size={11} color={UI.textSub}>{formatDate(r.date, isRTL, { day: 'numeric', month: 'short' })}</Txt>
            <Txt center size={15} weight='bold'>{r.weight}</Txt>
            <Txt center size={11} weight='semiBold' color={UI.textSub}>{r.change == null ? kg : signed(r.change)}</Txt>
          </Soft>
        ))}
      </HScroll>
    </Card>
  );
}

const SHOWN = ['weight', 'waist', 'chest'];
const EXTRA = SCAN_FIELDS.filter(f => !SHOWN.includes(f.row));

/** One day of the history; what a body scan added is on a second line. */
export function MeasureRow({ row, first, onPress }) {
  const { t, isRTL } = useTranslation();
  const Arrow = isRTL ? ChevronLeft : ChevronRight;
  const day = formatDate(row.date, isRTL);
  const extra = EXTRA.filter(f => row[f.row] != null).map(f => `${t(`profile.scan.fields.${f.key}`)} ${row[f.row]}`).join(' · ');
  return (
    <SoftButton size='sm' radius={RADIUS.lg} accessibilityLabel={`${day}, ${row.weight ?? '—'} ${t('profile.units.kg')}`} onPress={onPress} style={{ marginTop: first ? 0 : 12, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'stretch' }}>
      <Row gap={8}>
        <View style={{ flex: 1.5, minWidth: 0 }}>
          <Txt size={13} weight='semiBold' numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{day}</Txt>
          {row.pending ? (
            <Row gap={5}>
              {row.refused ? <AlertTriangle size={12} color={UI.dangerInk} /> : <CloudOff size={12} color={UI.warningInk} />}
              <Txt size={11} color={row.refused ? UI.dangerInk : UI.warningInk}>{t(row.refused ? 'profile.sync.refusedShort' : 'profile.sync.pending')}</Txt>
            </Row>
          ) : null}
        </View>
        {SHOWN.map(key => (
          <View key={key} style={{ flex: 1 }}>
            <Txt center size={11} color={UI.textSub}>{t(`profile.table.${key}`)}</Txt>
            <Txt center size={14} weight='bold'>{row[key] ?? '—'}</Txt>
          </View>
        ))}
        <Arrow size={16} color={UI.textSub} />
      </Row>
      {extra ? <Txt size={11} color={UI.textSub} style={{ marginTop: 4 }}>{extra}</Txt> : null}
    </SoftButton>
  );
}

export function PhotoSet({ entry, refused, onOpen, onDelete }) {
  const { t, isRTL } = useTranslation();
  const day = formatDate(entry.takenAt, isRTL);
  const about = [entry.weight != null && `${Number(entry.weight)} ${t('profile.units.kg')}`, entry.note].filter(Boolean).join(' · ');
  return (
    <Soft radius={RADIUS.xl} style={{ padding: 12, gap: 12 }}>
      <Row>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt weight='bold' size={14}>{day}</Txt>
          {about ? <Txt size={12} color={UI.textSub} numberOfLines={2}>{about}</Txt> : null}
          {refused ? <Txt size={11} color={UI.dangerInk}>{t('profile.sync.refusedShort')}</Txt> : null}
        </View>
        <SoftButton size='sm' radius={RADIUS.full} hitSlop={4} accessibilityLabel={`${spoken('delete', isRTL)}, ${day}`} onPress={onDelete} style={{ width: 40, height: 40 }}>
          <Trash2 size={16} color={UI.dangerInk} strokeWidth={2.2} />
        </SoftButton>
      </Row>
      <Row gap={8}>
        {SIDES.map(side => {
          const uri = photoUrl(entry.sides?.[side]);
          return (
            <View key={side} style={{ flex: 1 }}>
              <SidePhoto uri={uri} label={t(`profile.sides.${side}`)} height={112} onPress={uri ? () => onOpen({ uri, title: `${day} · ${t(`profile.sides.${side}`)}` }) : undefined} />
            </View>
          );
        })}
      </Row>
    </Soft>
  );
}

/** The organization behind the app, and how to reach it. */
export function AboutCard() {
  const { t } = useTranslation();
  const { appName, branding } = useTenantTheme();
  const { direct, social } = useBrandContact();
  return (
    <Card title={t('brand.about')} hint={t('brand.aboutSub')}>
      <View style={{ gap: SPACING[3] }}>
        <Row gap={12}>
          <BrandLogo size={52} />
          <View style={{ flex: 1 }}>
            <Txt weight='bold' size={15}>{appName}</Txt>
            {branding.companyName !== appName ? <Txt size={12} color={UI.textSub}>{branding.companyName}</Txt> : null}
            {branding.tagline ? <Txt size={12} color={UI.textSub}>{branding.tagline}</Txt> : null}
          </View>
        </Row>
        <ContactRows items={direct} />
        {social.length ? <ContactIcons items={social} /> : null}
      </View>
    </Card>
  );
}

export function LegalCard() {
  const { t, isRTL } = useTranslation();
  const { clearTenant } = useTenantTheme();
  const [deleting, setDeleting] = useState(false);
  const lang = isRTL ? 'ar' : 'en';
  const open = url => Linking.openURL(url).catch(() => {});

  const remove = async () => {
    setDeleting(true);
    try {
      await apiClient.delete('/auth/me', { silentErrors: true });
      await sessionTeardown({ serverLogout: false, clearTenant: true, accountDeleted: true });
      await clearTenant();
      router.replace('/TenantDiscoveryScreen');
    } catch {
      Alert.alert(t('profile.legal.deleteAccount'), t('profile.legal.deleteFailed'));
    } finally {
      setDeleting(false);
    }
  };
  const ask = () =>
    Alert.alert(t('profile.legal.deleteConfirmTitle'), t('profile.legal.deleteConfirmBody'), [
      { text: t('profile.legal.deleteCancel'), style: 'cancel' },
      { text: t('profile.legal.deleteConfirmAction'), style: 'destructive', onPress: remove },
    ]);

  return (
    <Card title={t('profile.legal.title')} hint={t('profile.legal.subtitle')}>
      <View style={{ gap: 14 }}>
        <SoftAction quiet icon={Shield} label={t('profile.legal.privacy')} onPress={() => open(privacyPolicyUrl(lang))} />
        <SoftAction quiet icon={FileText} label={t('profile.legal.terms')} onPress={() => open(termsOfServiceUrl(lang))} />
        <SoftAction danger icon={Trash2} label={t(deleting ? 'profile.legal.deleting' : 'profile.legal.deleteAccount')} disabled={deleting} onPress={ask} />
      </View>
    </Card>
  );
}
