/**
 * Parent · Profile — the parent's account hub. Premium gradient hero with an
 * editable avatar and a snapshot chip row, a working child switcher, and grouped
 * settings rows that all navigate to real screens. Sign-out confirms first.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow, schoolName } from '../../theme';
import { Button } from '../../components/common/Button';
import { Entrance, PressableScale } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { Icon, IconName } from '../../components/common/Icon';
import { ConfirmDialog } from '../../components/common/PremiumModals';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import { ParentApi, openExternalUrl, telUrl } from '../../api';
import { Avatar } from '../../components/common/Avatar';
import { useLanguage } from '../../context/LanguageContext';
import { useParentChild } from './ParentChildContext';
import { Env } from '../../config/env';
import { useT } from '../../i18n';
import { shareApp } from '../../utils/shareApp';

export const ParentProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();
  const { t } = useT('parent');
  const name = user?.name ?? t('Parent', { ctx: 'fallback name when the parent has no name' });
  // Linked children (from the shared provider) and which one is being viewed.
  const { home, children, child: activeChild, select } = useParentChild();
  const { label: languageLabel } = useLanguage();

  // The viewed child's school phone, for "Contact school" (hidden when it has none).
  const school = useApi(
    signal => (activeChild ? ParentApi.schoolContact(activeChild.id, signal) : Promise.resolve(null)),
    [activeChild?.id],
  );
  const schoolPhone = school.data?.phone ?? null;

  const [logoutOpen, setLogoutOpen] = useState(false);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      {/* ── Hero ──────────────────────────────────────────────────── */}
      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520', '#52202E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={260} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.heroTop}>
            <View style={{ width: 40 }} />
            <Text style={styles.heroTitle}>{t('Profile')}</Text>
            <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate('ParentNotifications')} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('Notifications')}>
              <Icon name="bell" size={16} color={Colors.primary} />
            </TouchableOpacity>
          </View>

          <Entrance index={0} style={styles.heroInner}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.navigate('ParentEditProfile')} style={styles.avatarWrap}>
              <Avatar uri={user?.avatar} name={name} style={styles.avatar} textStyle={styles.avatarText} />
              <View style={styles.editDot}><Icon name="edit" size={11} color={Colors.brand} /></View>
            </TouchableOpacity>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.subtitle}>{user?.school ? t('Parent · {school}', { school: schoolName(user.school) }) : t('Parent', { ctx: 'role label under the name' })}</Text>

            <View style={styles.chipRow}>
              <View style={styles.chip}><Icon name="child" size={11} color={Colors.primary} /><Text style={styles.chipTxt}>{children.length === 1 ? t('{n} child', { n: children.length }) : t('{n} children', { n: children.length })}</Text></View>
              {user?.email_verified ? (
                <View style={styles.chip}><Icon name="checkmark" size={11} color={Colors.success} /><Text style={styles.chipTxt}>{t('Verified', { ctx: 'email verified badge' })}</Text></View>
              ) : null}
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      {/* ── Body sheet ────────────────────────────────────────────── */}
      <ScrollView style={styles.sheet} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Edit profile CTA */}
        <Entrance index={0}>
          <Button
            label={t('Edit profile')}
            variant="outline"
            icon={<Icon name="user" size={15} color={Colors.brand} />}
            onPress={() => navigation.navigate('ParentEditProfile')}
          />
        </Entrance>

        {/* Children switcher */}
        <Entrance index={1}><Text style={styles.sectionTitle}>{t('Your children')}</Text></Entrance>
        <Entrance index={2} style={{ gap: 8 }}>
          {children.length === 0 && !home.loading ? (
            <Text style={styles.childMeta}>{t('No children linked yet.')}</Text>
          ) : null}
          {children.map(c => {
            const active = c.id === activeChild?.id;
            return (
              <PressableScale key={c.id} style={[styles.childCard, active && styles.childCardActive]} onPress={() => select(c.id)}>
                <Avatar
                  uri={c.avatar}
                  name={c.name}
                  style={[styles.childAvatar, active && styles.childAvatarActive]}
                  textStyle={[styles.childInitials, active && { color: Colors.brand }]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.childName}>{c.name}</Text>
                  <Text style={styles.childMeta}>{c.meta}</Text>
                </View>
                {active ? (
                  <View style={styles.activeTag}><Text style={styles.activeTagTxt}>{t('Viewing', { ctx: 'tag on the child currently selected' })}</Text></View>
                ) : (
                  <View style={styles.switchTag}><Text style={styles.switchTagTxt}>{t('Switch', { ctx: 'button: switch to this child' })}</Text></View>
                )}
              </PressableScale>
            );
          })}
          {/* Parents can't link children in the app: the school does it. */}
          <Text style={styles.linkNote}>
            {t('Children are linked to your account by your school. Contact the school to add another child.')}
          </Text>
        </Entrance>

        {/* Account */}
        <Entrance index={3} style={styles.section}>
          <Text style={styles.sectionTitle}>{t('Account')}</Text>
          <SettingRow icon="user" label={t('Personal details')} sub={t('Name, email, phone')} onPress={() => navigation.navigate('ParentEditProfile')} />
          <SettingRow icon="bell" label={t('Contact & notifications')} sub={t('What you get alerted about')} onPress={() => navigation.navigate('ParentNotifications')} />
          <SettingRow icon="book" label={t('Assignments')} sub={t('Homework, grades and feedback')} onPress={() => navigation.navigate('ParentAssignments')} />
          <SettingRow icon="flag" label={t('Language')} sub={languageLabel} onPress={() => navigation.navigate('Language')} />
          <SettingRow icon="lock" label={t('Security')} sub={t('Password and signed-in devices')} onPress={() => navigation.navigate('Security')} />
        </Entrance>

        {/* Support */}
        <Entrance index={4} style={styles.section}>
          <Text style={styles.sectionTitle}>{t('Support')}</Text>
          {/* not in legacy (2026-12-06) */}
          <SettingRow icon="send" label={t('Share the app')} onPress={() => shareApp(user)} />
          <SettingRow icon="help" label={t('Help & support')} onPress={() => openExternalUrl(`${Env.webOrigin}/faq`)} />
          <SettingRow icon="document" label={t('Terms & policies')} onPress={() => openExternalUrl(`${Env.webOrigin}/terms`)} />
          {schoolPhone ? (
            <SettingRow
              icon="chat"
              label={t('Contact school')}
              sub={school.data?.name ? `${school.data.name} · ${schoolPhone}` : schoolPhone}
              onPress={() => openExternalUrl(telUrl(schoolPhone), { allowTel: true })}
            />
          ) : null}
        </Entrance>

        <Button label={t('Sign out')} variant="outline" onPress={() => setLogoutOpen(true)} style={{ marginTop: 4 }} />
        <Text style={styles.version}>BODHIRA AI · {Env.isLocal ? 'Dev build' : 'v1'}</Text>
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
  iconBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(196,149,96,0.15)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },

  heroInner: { alignItems: 'center', marginTop: 8 },
  avatarWrap: { width: 88, height: 88 },
  avatar: { width: 88, height: 88, borderRadius: 28, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(196,149,96,0.4)', overflow: 'hidden' },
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

  childCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  childCardActive: { borderColor: 'rgba(196,149,96,0.45)', backgroundColor: Colors.primaryLight },
  childAvatar: { width: 46, height: 46, borderRadius: 14, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  childAvatarActive: { backgroundColor: Colors.primary },
  childInitials: { fontSize: 15, fontWeight: '900', color: Colors.text2 },
  childName: { fontSize: 14, fontWeight: '800', color: Colors.text },
  childMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  activeTag: { backgroundColor: Colors.primary, borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  activeTagTxt: { fontSize: 10, fontWeight: '800', color: Colors.brand },
  switchTag: { backgroundColor: Colors.bg2, borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  switchTagTxt: { fontSize: 10, fontWeight: '800', color: Colors.text2 },
  linkNote: { fontSize: 11.5, color: Colors.text2, lineHeight: 17, textAlign: 'center', paddingHorizontal: 8 },

  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, paddingVertical: 12, paddingHorizontal: 12, ...Shadow.sm },
  settingIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  settingLabel: { fontSize: 13, fontWeight: '700', color: Colors.text },
  settingSub: { fontSize: 11, color: Colors.text2, marginTop: 1 },
  chevron: { fontSize: 20, color: Colors.text3 },
  version: { fontSize: 11, color: Colors.text3, textAlign: 'center', marginTop: 8 },
});
