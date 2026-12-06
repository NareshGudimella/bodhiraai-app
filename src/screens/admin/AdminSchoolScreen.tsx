/**
 * (2026-11-29) School Admin · Institution settings, like the web Settings →
 * Institution: GET /admin/school, and PATCH /admin/school for the contact details
 * and address only (name, code, plan and limits stay with Bodhira). Institution
 * admin only; the API answers 403 to a branch manager.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { AuthField, EmailField, PhoneField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { Entrance } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi, type ApiAdminSchool, type UpdateSchoolInput } from '../../api/endpoints/admin';
import { AdminShell, fieldError } from './AdminShell';
import { openWebPage } from '../../api';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useT } from '../../i18n';
import { LIMITS, checkEmail, checkPhone, maxLen } from '../../utils/inputLimits';

export const AdminSchoolScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('admin');
  const school = useApi(signal => AdminApi.school(signal), []);
  const goBack = () => navigation.goBack();
  return (
    <AdminShell title={t('Institution')} subtitle={school.data?.name} onBack={goBack}>
      {school.loading && !school.data ? (
        <LoadingState />
      ) : school.error && !school.data ? (
        <ErrorState message={school.error} onRetry={school.refetch} />
      ) : school.data ? (
        <>
          <SchoolForm s={school.data} onSaved={school.refetch} />
          <BrandingCard />
        </>
      ) : null}
    </AdminShell>
  );
};

const SchoolForm: React.FC<{ s: ApiAdminSchool; onSaved: () => void }> = ({ s, onSaved }) => {
  const { t } = useT('admin');
  const [email, setEmail] = useState(s.email ?? '');
  const [phone, setPhone] = useState(s.phone ?? '');
  const [address, setAddress] = useState(s.address ?? '');
  const [city, setCity] = useState(s.city ?? '');
  const [state, setState] = useState(s.state ?? '');
  const [country, setCountry] = useState(s.country ?? '');
  const [local, setLocal] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const save = useAsyncAction();
  const err = (f: string) => local[f] ?? fieldError(save.errorObject, f);

  const submit = async () => {
    setSaved(false);
    const found: Record<string, string> = {};
    const checks: [string, string | null][] = [
      ['email', checkEmail(email, LIMITS.email, { required: false })],
      ['phone', checkPhone(phone, { required: false })],
      ['address', maxLen(address.trim(), 255)],
      ['city', maxLen(city.trim(), 80)],
      ['state', maxLen(state.trim(), 80)],
      ['country', maxLen(country.trim(), 80)],
    ];
    checks.forEach(([f, m]) => { if (m) found[f] = m; });
    setLocal(found);
    if (Object.keys(found).length) return;
    // Blank clears a field (the API stores null).
    const body: UpdateSchoolInput = { email: email.trim(), phone: phone.trim(), address: address.trim(), city: city.trim(), state: state.trim(), country: country.trim() };
    const r = await save.run(() => AdminApi.updateSchool(body));
    if (r) {
      setSaved(true);
      onSaved();
    }
  };

  const fixed: Array<[string, string]> = [
    [t('Name'), s.name],
    [t('Code', { ctx: 'school code' }), s.code ?? '—'],
    [t('Plan'), s.plan ?? '—'],
  ];

  return (
    <>
      <Entrance index={0} style={styles.card}>
        {fixed.map(([k, v], i) => (
          <View key={k} style={[styles.row, i < fixed.length - 1 && styles.divider]}>
            <Text style={styles.label}>{k}</Text>
            <Text style={styles.value} numberOfLines={1}>{v}</Text>
          </View>
        ))}
      </Entrance>
      <Text style={styles.hint}>{t('The name, code, plan and limits are managed by BODHIRA AI. You can change the contact details shown on receipts.')}</Text>
      <FormBanner message={save.error && !Object.keys(local).length && !['email', 'phone', 'address', 'city', 'state', 'country'].some(f => fieldError(save.errorObject, f)) ? save.error : null} />
      <FormBanner tone="success" message={saved ? t('Institution details saved.') : null} />
      <Entrance index={1} style={styles.fields}>
        <EmailField label={t('EMAIL ADDRESS')} value={email} onChangeText={setEmail} placeholder="office@school.edu" maxLength={LIMITS.email} error={err('email')} />
        <PhoneField label={t('PHONE')} value={phone} onChangeText={setPhone} placeholder="98765 43210" error={err('phone')} />
        <AuthField label={t('ADDRESS')} icon="home" value={address} onChangeText={setAddress} maxLength={255} autoCapitalize="words" error={err('address')} />
        <AuthField label={t('CITY')} icon="flag" value={city} onChangeText={setCity} maxLength={80} autoCapitalize="words" error={err('city')} />
        <AuthField label={t('STATE')} icon="flag" value={state} onChangeText={setState} maxLength={80} autoCapitalize="words" error={err('state')} />
        <AuthField label={t('COUNTRY')} icon="flag" value={country} onChangeText={setCountry} maxLength={80} autoCapitalize="words" error={err('country')} />
      </Entrance>
      <Button label={t('Save changes')} variant="primary" onPress={submit} loading={save.submitting} style={styles.mt12} />
    </>
  );
};

/** not in legacy (2026-12-06): the white-label branding (GET /admin/branding), read only; it is edited on the website. */
const BrandingCard: React.FC = () => {
  const { t } = useT('admin');
  const branding = useApi(signal => AdminApi.branding(signal), []);
  const b = branding.data;
  if (!b) return branding.error ? <FormBanner message={branding.error} /> : null;
  const swatches = ['primary', 'brand', 'accent'].map(k => b.theme[k]).filter(Boolean);
  return (
    <>
      <Text style={styles.sectionTitle}>{t('Branding')}</Text>
      <View style={styles.card}>
        <View style={[styles.row, styles.divider]}>
          {b.logo ? <Image source={{ uri: b.logo }} style={styles.logo} accessibilityIgnoresInvertColors /> : null}
          <Text style={styles.label}>{t('Shown as')}</Text>
          <Text style={styles.value} numberOfLines={1}>{b.name}</Text>
        </View>
        <View style={[styles.row, styles.divider]}>
          <Text style={styles.label}>{t('Branding for members')}</Text>
          <Text style={styles.value}>{b.enabled ? t('On', { ctx: 'setting is enabled' }) : t('Off', { ctx: 'setting is disabled' })}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>{b.colours === 'custom' ? t('Custom colours') : t('Colours from the logo')}</Text>
          <View style={styles.swatches}>
            {swatches.map(c => <View key={c} style={[styles.swatch, { backgroundColor: c }]} />)}
          </View>
        </View>
      </View>
      <Button label={t('Edit on the web')} variant="outline" icon={<Icon name="edit" size={15} color={Colors.brand} />} onPress={() => openWebPage('/app/settings#branding').catch(() => {})} />
    </>
  );
};

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, marginTop: 8 },
  logo: { width: 28, height: 28, borderRadius: 6 },
  swatches: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 14, ...Shadow.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  label: { fontSize: 12.5, color: Colors.text2, fontWeight: '600' },
  value: { flex: 1, fontSize: 12.5, fontWeight: '700', color: Colors.text, textAlign: 'right' },
  hint: { fontSize: 12, color: Colors.text2, lineHeight: 18 },
  fields: { gap: 12 },
  mt12: { marginTop: 12 },
});
