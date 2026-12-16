import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Edit3, Plus, Save, Trash2 } from 'lucide-react-native';
import { dayKey } from '../../helpers/format';
import { useTranslation } from '../../helpers/i18n';
import { PROFILE_LIMITS, profileChanges, typedNumber } from '../../helpers/profileRules';
import { softStyle } from '../../helpers/NeuRaised';
import { RADIUS, SPACING, UI } from '../../helpers/theme';
import DateField from '../../components/atoms/DateField';
import SoftInput from '../../components/atoms/SoftInput';
import SoftSheet from '../../components/atoms/SoftSheet';
import { Chips, FieldLabel, SoftAction } from '../../components/atoms/SoftControls';
import { DayInput, Row, Txt } from '../money/walletParts';

const PAGE = { paddingHorizontal: SPACING[4], paddingTop: SPACING[2], paddingBottom: SPACING[8], gap: SPACING[4] };
const text = v => (v == null ? '' : String(v));
const plain = v => (v == null || v === '' ? '' : String(Number(v)));

export const ACTIVITY = { sedentary: 'sedentary', light: 'light', moderate: 'moderate', active: 'active', very_active: 'veryActive' };
const GOALS = [
  ['caloriesTarget', 'calories'],
  ['proteinPerDay', 'protein'],
  ['carbsPerDay', 'carbs'],
  ['fatsPerDay', 'fats'],
  ['FiberTarget', 'fiber'],
];

const Title = ({ children }) => <FieldLabel style={{ marginBottom: 0, marginTop: SPACING[2] }}>{children}</FieldLabel>;

function ProfileForm({ user, onSave }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => ({
    name: text(user.name),
    phone: text(user.phone),
    gender: text(user.gender),
    birthDate: text(user.birthDate).slice(0, 10),
    activityLevel: text(user.activityLevel),
    notes: text(user.notes),
    ...Object.fromEntries(Object.keys(PROFILE_LIMITS).map(key => [key, plain(user[key])])),
  }));
  const [tried, setTried] = useState(false);
  const set = patch => setForm(f => ({ ...f, ...patch }));
  const errorOf = key => {
    const [min, max] = PROFILE_LIMITS[key];
    return Number.isNaN(typedNumber(form[key], min, max)) ? t('profile.edit.range', { min, max }) : '';
  };
  const submit = () => {
    setTried(true);
    if (form.name.trim() && !Object.keys(PROFILE_LIMITS).some(errorOf)) onSave(profileChanges(user, form));
  };
  const number = (key, label, keyboardType = 'decimal-pad') => (
    <SoftInput key={key} label={t(`profile.edit.${label}`)} value={form[key]} onChangeText={v => set({ [key]: v })} keyboardType={keyboardType} maxLength={7} error={tried ? errorOf(key) : ''} style={{ flexGrow: 1, flexBasis: '45%' }} />
  );
  return (
    <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={PAGE}>
      <Title>{t('profile.edit.sections.personal')}</Title>
      <SoftInput label={t('profile.edit.name')} value={form.name} onChangeText={name => set({ name })} maxLength={120} error={tried && !form.name.trim() ? t('profile.edit.nameRequired') : ''} />
      <SoftInput label={t('profile.edit.phone')} value={form.phone} onChangeText={phone => set({ phone })} keyboardType='phone-pad' maxLength={30} />
      <Chips value={form.gender} onChange={gender => set({ gender })} options={['male', 'female'].map(id => ({ id, label: t(`profile.gender.${id}`) }))} />
      <View>
        <Txt size={12.5} weight='semiBold' color={UI.textSub} style={{ marginBottom: 6 }}>{t('profile.edit.birthDateLabel')}</Txt>
        <DateField value={form.birthDate} onChange={birthDate => set({ birthDate })} label={t('profile.edit.birthDateLabel')} placeholder={t('profile.edit.birthDateLabel')} maximumDate={new Date()} openAt={new Date(2000, 0, 1)} style={[softStyle(false, { size: 'sm', radius: RADIUS.field }), { minHeight: 50, paddingHorizontal: 14 }]} />
      </View>
      <SoftInput label={t('profile.info.notes')} value={form.notes} onChangeText={notes => set({ notes })} multiline maxLength={2000} />

      <Title>{t('profile.edit.sections.activity')}</Title>
      <Chips value={form.activityLevel} onChange={activityLevel => set({ activityLevel })} options={Object.entries(ACTIVITY).map(([id, key]) => ({ id, label: t(`profile.activity.${key}`) }))} />

      <Title>{t('profile.edit.sections.nutrition')}</Title>
      <Row gap={12} style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>{GOALS.map(([key, label]) => number(key, label))}</Row>

      <Title>{t('profile.edit.sections.training')}</Title>
      {number('defaultRestSeconds', 'defaultRest', 'number-pad')}
      <SoftAction icon={Save} label={t('common.save')} onPress={submit} />
    </ScrollView>
  );
}

export function EditProfileSheet({ open, user, onSave, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={Edit3} title={t('profile.edit.title')} height={0.9}>
      {open && user ? <ProfileForm user={user} onSave={onSave} /> : null}
    </SoftSheet>
  );
}

const RANGES = { weight: [20, 400], waist: [30, 250], chest: [30, 250] };

function MeasureForm({ row, onSave, onDelete }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ date: row?.date || dayKey(new Date()), weight: text(row?.weight), waist: text(row?.waist), chest: text(row?.chest) });
  const [tried, setTried] = useState(false);
  const set = patch => setForm(f => ({ ...f, ...patch }));
  const errorOf = key => {
    const [min, max] = RANGES[key];
    const value = typedNumber(form[key], min, max);
    // A body scan has no weight, so there it may stay empty.
    if (value === '') return key === 'weight' && (!row || row.weight != null) ? t('profile.measurements.weightRequired') : '';
    return Number.isNaN(value) ? t('profile.edit.range', { min, max }) : '';
  };
  const submit = () => {
    setTried(true);
    if (!Object.keys(RANGES).some(errorOf)) onSave(form);
  };
  return (
    <ScrollView keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false} contentContainerStyle={PAGE}>
      <DayInput label={t('profile.measurements.date')} value={form.date} onChange={date => set({ date })} />
      {['weight', 'waist', 'chest'].map(key => (
        <SoftInput key={key} label={t(`profile.measurements.${key}${key === 'weight' ? 'Kg' : 'Cm'}`)} value={form[key]} onChangeText={v => set({ [key]: v })} keyboardType='decimal-pad' maxLength={6} error={tried ? errorOf(key) : ''} />
      ))}
      <SoftAction icon={row ? Save : Plus} label={t('common.save')} onPress={submit} />
      {row ? <SoftAction danger icon={Trash2} label={t('common.delete')} onPress={() => onDelete(row)} /> : null}
    </ScrollView>
  );
}

/** Adds a measurement, or changes `row`. */
export function MeasureSheet({ open, row, onSave, onDelete, onClose }) {
  const { t } = useTranslation();
  return (
    <SoftSheet visible={open} onClose={onClose} icon={row ? Edit3 : Plus} title={t(row ? 'profile.measurements.editTitle' : 'profile.measurements.addTitle')} height={0.75}>
      {open ? <MeasureForm key={row?.id || 'new'} row={row} onSave={onSave} onDelete={onDelete} /> : null}
    </SoftSheet>
  );
}
