import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity, ActivityIndicator } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, schoolName } from '../../theme';
import { Button } from '../../components/common/Button';
import { VerifyContactRow } from '../../components/common/VerifyContactRow';
import { AuthField } from '../../components/common/AuthField';
import { Entrance } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../../components/common/Avatar';
import { FormBanner } from '../../components/common/FormBanner';
import { useProfileSave } from '../../hooks/useProfileSave';
import { useAvatarPicker } from '../../hooks/useAvatarPicker';
import { useReportDownload } from './planGate';
import { useT } from '../../i18n';
import { LIMITS, phoneDigits } from '../../utils/inputLimits';

const GENDERS = ['male', 'female', 'other'] as const;
const DOB_RE = /^\d{4}-\d{2}-\d{2}$/;

export const AccountScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const { t } = useT('student');
  const { changePhoto, uploading } = useAvatarPicker();
  const { save: saveProfile, saving, fieldError, bannerError } = useProfileSave(() => navigation.goBack());

  // 2026-11-29: plans without PDF downloads get the upgrade sheet instead.
  const report = useReportDownload(navigation);

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [dob, setDob] = useState(user?.dob ?? '');
  const [gender, setGender] = useState<(typeof GENDERS)[number] | null>(
    GENDERS.find(g => g === user?.gender) ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [dobError, setDobError] = useState<string | null>(null);

  const dirty =
    name.trim() !== (user?.name ?? '') ||
    phone.trim() !== (user?.phone ?? '') ||
    dob.trim() !== (user?.dob ?? '') ||
    gender !== (GENDERS.find(g => g === user?.gender) ?? null);

  // Email and grade are shown but not editable: POST /me/profile doesn't change them.
  const save = () => {
    if (!name.trim()) {
      setError(t('Please enter your name.'));
      return;
    }
    if (dob.trim() && !DOB_RE.test(dob.trim())) {
      setDobError(t('Use the format YYYY-MM-DD, e.g. 2011-04-15.'));
      return;
    }
    setDobError(null);
    saveProfile({ name: name.trim(), phone: phone.trim() || null, dob: dob.trim() || null, gender });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520', '#52202E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={240} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.topbar}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}><Text style={styles.backIcon}>‹</Text></TouchableOpacity>
            <Text style={styles.headerTitle}>{t('Edit Account')}</Text>
            <View style={{ width: 40 }} />
          </View>

          <Entrance index={0} style={styles.avatarWrap}>
            <View>
              <Avatar uri={user?.avatar} name={name || user?.name} style={styles.avatar} textStyle={styles.avatarText} />
              {uploading && (
                <View style={styles.avatarBusy}><ActivityIndicator color={Colors.white} /></View>
              )}
            </View>
            <TouchableOpacity style={styles.editAvatar} activeOpacity={0.8} onPress={changePhoto} disabled={uploading}>
              <Text style={styles.editAvatarTxt}>{uploading ? t('Uploading…') : user?.avatar ? t('Change photo') : t('Add photo')}</Text>
            </TouchableOpacity>
          </Entrance>
          <Text style={styles.roleLine}>{user?.role_label ?? t('Student')}{user?.school?.name ? ` · ${schoolName(user.school)}` : ''}</Text>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        {bannerError ? <FormBanner message={bannerError} /> : null}
        <Entrance index={1}>
          <AuthField label={t('FULL NAME')} icon="user" value={name} onChangeText={v => { setName(v); if (error) setError(null); }} placeholder={t('Your name')} maxLength={LIMITS.nameProfile} error={error ?? fieldError('name')} />
        </Entrance>
        <Entrance index={2}>
          <AuthField label={t('EMAIL ADDRESS')} icon="user" value={user?.email ?? ''} editable={false} placeholder="you@email.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        </Entrance>
        <Entrance index={3}>
          <AuthField label={t('MOBILE NUMBER')} icon="phone" value={phone} onChangeText={v => setPhone(phoneDigits(v))} placeholder="98765 43210" hint={t('10-digit mobile number')} keyboardType="number-pad" inputMode="numeric" autoComplete="tel" textContentType="telephoneNumber" maxLength={LIMITS.phone} error={fieldError('phone')} />
        </Entrance>
        <Entrance index={4}>
          <VerifyContactRow channel="email" />
          <VerifyContactRow channel="phone" />
        </Entrance>
        <Entrance index={4}>
          <AuthField label={t('CLASS / GRADE')} icon="school" value={user?.grade ?? ''} editable={false} placeholder={t('e.g. 11')} />
        </Entrance>

        <Entrance index={4}>
          <AuthField label={t('DATE OF BIRTH (YYYY-MM-DD)')} icon="calendar" value={dob} onChangeText={v => { setDob(v); setDobError(null); }} placeholder="2011-04-15" keyboardType="numbers-and-punctuation" maxLength={10} error={dobError ?? fieldError('dob')} />
        </Entrance>
        <Entrance index={4}>
          <Text style={styles.genderLabel}>{t('GENDER')}</Text>
          <View style={styles.genderRow}>
            {GENDERS.map(g => (
              <TouchableOpacity key={g} style={[styles.genderPill, gender === g && styles.genderOn]} onPress={() => setGender(gender === g ? null : g)}>
                <Text style={[styles.genderTxt, gender === g && styles.genderTxtOn]}>{g === 'male' ? t('Male') : g === 'female' ? t('Female') : t('Other', { ctx: 'gender option' })}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {fieldError('gender') ? <Text style={styles.genderErr}>{fieldError('gender')}</Text> : null}
        </Entrance>

        <Entrance index={5}>
          <Button label={saving ? t('Saving…') : t('Save changes')} variant="primary" onPress={save} loading={saving} disabled={!dirty} style={styles.saveBtn} />
          <Text style={styles.hint}>{t('Your profile is visible to your teachers and school.')}</Text>
        </Entrance>

        <Entrance index={6}>
          <Button label={t('Change password')} variant="outline" onPress={() => navigation.navigate('ChangePassword')} style={styles.saveBtn} />
          <Button
            label={report.busy ? t('Preparing report…') : report.locked ? t('Download progress report (PDF) · Premium') : t('Download progress report (PDF)')}
            variant="outline"
            loading={report.busy}
            onPress={report.open}
            style={styles.saveBtn}
          />
        </Entrance>
      </ScrollView>
      {report.modal}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 26, alignItems: 'center', overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -70, alignSelf: 'center', opacity: 0.8 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingTop: 4 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(196,149,96,0.15)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 28, color: Colors.primary, fontWeight: '300', marginTop: -2 },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#F5E8D0' },

  avatarWrap: { alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  avatar: { width: 88, height: 88, borderRadius: 30, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(196,149,96,0.4)' },
  avatarText: { fontSize: 32, fontWeight: '900', color: Colors.brand },
  editAvatar: { marginTop: 10, backgroundColor: 'rgba(245,232,208,0.08)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  editAvatarTxt: { fontSize: 11, fontWeight: '700', color: Colors.primary },
  avatarBusy: { ...StyleSheet.absoluteFill, borderRadius: 30, backgroundColor: 'rgba(26,10,12,0.55)', alignItems: 'center', justifyContent: 'center' },
  roleLine: { fontSize: 12, color: 'rgba(245,232,208,0.65)', marginTop: 14, textTransform: 'capitalize' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -14, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 20, paddingTop: 24, paddingBottom: 36 },
  saveBtn: { marginTop: 8 },
  genderLabel: { fontSize: 11, color: Colors.text3, fontWeight: '700', letterSpacing: 0.6, marginBottom: 8 },
  genderRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  genderPill: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.white },
  genderOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  genderTxt: { fontSize: 13, fontWeight: '700', color: Colors.text2, textTransform: 'capitalize' },
  genderTxtOn: { color: Colors.brand },
  genderErr: { fontSize: 12, color: Colors.danger, marginTop: -8, marginBottom: 10 },
  hint: { fontSize: 11, color: Colors.text3, textAlign: 'center', marginTop: 14, lineHeight: 16 },
});
