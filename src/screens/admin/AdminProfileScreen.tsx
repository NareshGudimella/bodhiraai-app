/**
 * School Admin · Profile: account + school identity. Avatar (opens the editor),
 * school snapshot chips (GET /admin/home), a school info card from the auth
 * user, settings and support rows. Sign-out confirms first.
 */
import { openExternalUrl } from '../../api';
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow, schoolName } from '../../theme';
import { Button } from '../../components/common/Button';
import { Entrance, PressableScale } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { BoldIcon as Icon, BoldIconName as IconName } from '../../components/common/BoldIcon';
import { ConfirmDialog } from '../../components/common/PremiumModals';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import { AdminApi } from '../../api/endpoints/admin';
import { initials } from '../../utils/ui';
import { Env } from '../../config/env';
import { useLanguage } from '../../context/LanguageContext';
import { useT } from '../../i18n';
import { useRoleLabel } from './AdminShell';
import { shareApp } from '../../utils/shareApp';

export const AdminProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { t } = useT('admin');
  const { label: languageLabel } = useLanguage();
  const roleLabel = useRoleLabel();
  const name = user?.name ?? t('Institution Admin', { ctx: 'user role' });
  const home = useApi(signal => AdminApi.home(signal), []);
  const stats = home.data?.stats;

  const schoolInfo: { key: string; icon: IconName; label: string; value: string }[] = [
    { key: 'school', icon: 'school', label: t('School'), value: (user?.school ? schoolName(user.school) : null) ?? home.data?.admin?.school ?? '—' },
    { key: 'code', icon: 'flag', label: t('Code', { ctx: 'school code' }), value: user?.school?.code ?? home.data?.admin?.school_code ?? '—' },
    { key: 'email', icon: 'phone', label: t('Email'), value: user?.email ?? '—' },
  ];

  const [logoutOpen, setLogoutOpen] = useState(false);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520', '#52202E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={260} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.heroTop}>
            <View style={{ width: 40 }} />
            <Text style={styles.heroTitle}>{t('Profile')}</Text>
            <View style={{ width: 40 }} />
          </View>
          <Entrance index={0} style={styles.heroInner}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.navigate('AdminEditProfile')} style={styles.avatarWrap} accessibilityRole="button" accessibilityLabel={t('Edit profile')}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{initials(name)}</Text></View>
              <View style={styles.editDot}><Icon name="edit" size={11} color={Colors.brand} /></View>
            </TouchableOpacity>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.subtitle}>{roleLabel(user?.role ?? 'admin')}{user?.school?.code ? ` · ${user.school.code}` : ''}</Text>
            <View style={styles.chipRow}>
              <View style={styles.chip}><Icon name="school" size={11} color={Colors.primary} /><Text style={styles.chipTxt}>{(stats?.students ?? 0) === 1 ? t('{n} student', { n: 1 }) : t('{n} students', { n: stats?.students ?? 0 })}</Text></View>
              <View style={styles.chip}><Icon name="teacher" size={11} color={Colors.primary} /><Text style={styles.chipTxt}>{(stats?.teachers ?? 0) === 1 ? t('{n} teacher', { n: 1 }) : t('{n} teachers', { n: stats?.teachers ?? 0 })}</Text></View>
              <View style={styles.chip}><Icon name="library" size={11} color={Colors.primary} /><Text style={styles.chipTxt}>{(stats?.classes ?? 0) === 1 ? t('{n} class', { n: 1 }) : t('{n} classes', { n: stats?.classes ?? 0 })}</Text></View>
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView style={styles.sheet} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Entrance index={0}>
          <Button label={t('Edit profile')} variant="outline" icon={<Icon name="user" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminEditProfile')} />
        </Entrance>

        {/* School info */}
        <Entrance index={1}><Text style={styles.sectionTitle}>{t('School')}</Text></Entrance>
        <Entrance index={2} style={styles.infoCard}>
          {schoolInfo.map((s, i) => (
            <View key={s.key} style={[styles.infoRow, i < schoolInfo.length - 1 && styles.divider]}>
              <View style={styles.infoIcon}><Icon name={s.icon} size={16} color={Colors.primaryDark} /></View>
              <Text style={styles.infoLabel}>{s.label}</Text>
              <Text style={styles.infoValue} numberOfLines={1}>{s.value}</Text>
            </View>
          ))}
        </Entrance>

        {/* Account */}
        <Entrance index={3} style={styles.section}>
          <Text style={styles.sectionTitle}>{t('Account')}</Text>
          <SettingRow icon="user" label={t('Personal details')} sub={t('Name, phone and photo')} onPress={() => navigation.navigate('AdminEditProfile')} />
          <SettingRow icon="flag" label={t('Language', { ctx: 'app display language setting' })} sub={languageLabel} onPress={() => navigation.navigate('Language')} />
          <SettingRow icon="lock" label={t('Security')} sub={t('Password and signed-in devices')} onPress={() => navigation.navigate('Security')} />
        </Entrance>

        {/* School setup */}
        <Entrance index={4} style={styles.section}>
          <Text style={styles.sectionTitle}>{t('School setup')}</Text>
          <SettingRow icon="book" label={t('Subjects')} sub={t('From your school’s curricula')} onPress={() => navigation.navigate('AdminSubjects')} />
          {/* not in legacy (2026-12-06) */}
          <SettingRow icon="chart" label={t('Reports')} sub={t('Attendance, results and more, on the website')} onPress={() => navigation.navigate('AdminReports')} />
          <SettingRow icon="upload" label={t('Import students')} sub={t('Add many students from a CSV file')} onPress={() => navigation.navigate('AdminImport')} />
          {/* (2026-11-29) Institution admin only (the API refuses a branch manager). */}
          {isAdmin ? (
            <>
              <SettingRow icon="library" label={t('Curricula')} sub={t('Choose what your students learn')} onPress={() => navigation.navigate('AdminCurricula')} />
              <SettingRow icon="school" label={t('Institution')} sub={t('Contact details and address')} onPress={() => navigation.navigate('AdminSchool')} />
              <SettingRow icon="card" label={t('Plan & billing')} sub={t('Plan, seats and receipts')} onPress={() => navigation.navigate('AdminBilling')} />
              {(user?.school?.max_branches ?? 1) > 1 ? <SettingRow icon="group" label={t('Branches')} sub={t('People, classes and managers per branch')} onPress={() => navigation.navigate('AdminBranches')} /> : null}
            </>
          ) : null}
        </Entrance>

        {/* Support */}
        <Entrance index={5} style={styles.section}>
          <Text style={styles.sectionTitle}>{t('Support')}</Text>
          {/* not in legacy (2026-12-06) */}
          <SettingRow icon="send" label={t('Share the app')} onPress={() => shareApp(user)} />
          <SettingRow icon="help" label={t('Help & support')} onPress={() => openExternalUrl(`${Env.webOrigin}/faq`)} />
          <SettingRow icon="document" label={t('Terms & policies')} onPress={() => openExternalUrl(`${Env.webOrigin}/terms`)} />
        </Entrance>

        <Button label={t('Sign out')} variant="outline" onPress={() => setLogoutOpen(true)} style={{ marginTop: 4 }} />
        <Text style={styles.version}>BODHIRA AI · {Env.isLocal ? t('Dev build') : 'v1'}</Text>
      </ScrollView>

      <ConfirmDialog
        visible={logoutOpen}
        icon="logout"
        tone="danger"
        title={t('Sign out?')}
        message={t('You can sign back in any time.')}
        confirmLabel={t('Sign out')}
        cancelLabel={t('Cancel')}
        onConfirm={() => { setLogoutOpen(false); void logout(); }}
        onCancel={() => setLogoutOpen(false)}
      />
    </View>
  );
};

const SettingRow: React.FC<{ icon: IconName; label: string; sub?: string; onPress?: () => void }> = ({ icon, label, sub, onPress }) => (
  <PressableScale style={styles.settingRow} onPress={onPress} disabled={!onPress}>
    <View style={styles.settingIcon}><Icon name={icon} size={17} color={Colors.text2} /></View>
    <View style={{ flex: 1 }}>
      <Text style={styles.settingLabel}>{label}</Text>
      {sub ? <Text style={styles.settingSub}>{sub}</Text> : null}
    </View>
    <Text style={styles.chevron}>›</Text>
  </PressableScale>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 28, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -80, alignSelf: 'center', opacity: 0.8 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  heroTitle: { fontSize: 16, fontWeight: '800', color: '#F5E8D0' },
  heroInner: { alignItems: 'center', marginTop: 8 },
  avatarWrap: { width: 88, height: 88 },
  avatar: { width: 88, height: 88, borderRadius: 28, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(196,149,96,0.4)' },
  avatarText: { fontSize: 30, fontWeight: '900', color: Colors.brand },
  editDot: { position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: '#2A0E13' },
  name: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5, marginTop: 14 },
  subtitle: { fontSize: 12, color: 'rgba(245,232,208,0.65)', marginTop: 4 },
  chipRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(245,232,208,0.08)', borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 6 },
  chipTxt: { fontSize: 10.5, color: '#F5E8D0', fontWeight: '700' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -18, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 18, paddingBottom: 32 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, marginBottom: 10 },
  section: { gap: 8 },

  infoCard: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 14, ...Shadow.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  infoIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  infoLabel: { fontSize: 12.5, color: Colors.text2, fontWeight: '600' },
  infoValue: { flex: 1, fontSize: 12.5, fontWeight: '700', color: Colors.text, textAlign: 'right' },

  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, paddingVertical: 12, paddingHorizontal: 12, ...Shadow.sm },
  settingIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  settingLabel: { fontSize: 13, fontWeight: '700', color: Colors.text },
  settingSub: { fontSize: 11, color: Colors.text2, marginTop: 1 },
  chevron: { fontSize: 20, color: Colors.text3 },
  version: { fontSize: 11, color: Colors.text3, textAlign: 'center', marginTop: 8 },
});
