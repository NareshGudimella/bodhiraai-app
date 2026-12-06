import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow, useTheme, schoolName } from '../../theme';
import { Button } from '../../components/common/Button';
import { CircularProgress } from '../../components/common/CircularProgress';
import { planDaysLeft } from '../../utils/plan';
import { Entrance, PressableScale, Pulse, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { useApi } from '../../hooks/useApi';
import { StudentApi, openExternalUrl } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { Icon, IconName } from '../../components/common/Icon';
import { Avatar } from '../../components/common/Avatar';
import { ConfirmDialog } from '../../components/common/PremiumModals';
import { Env } from '../../config/env';
import { useT } from '../../i18n';
import { usePlanFeatures } from './planGate';


export const ProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, role, isB2C, logout } = useAuth();
  const { t, locale } = useT('student');
  const theme = useTheme();
  const isStudent = role === 'student';
  const plan = user?.plan ?? null;
  const monthlyDaysLeft = plan?.tier === 'monthly' ? planDaysLeft(plan.expires_at) : null;
  const isPrivate = user?.visibility === 'private';
  const gate = usePlanFeatures();

  const profile = useApi(signal => (isStudent ? StudentApi.profile(signal) : Promise.resolve(null)), [isStudent]);
  const badges = useApi(signal => (isStudent ? StudentApi.badges(signal) : Promise.resolve(null)), [isStudent]);
  // Earned first, then the rest of the catalogue (GET /student/badges).
  const achievements = [...(badges.data?.badges ?? [])].sort((x, y) => Number(y.earned) - Number(x.earned));
  // Individual (no-school) students pay for access; school students get it through their school.
  const paywall = useApi(signal => (isB2C ? StudentApi.paywall(signal) : Promise.resolve(null)), [isB2C]);
  const pf = (profile.data ?? {}) as Record<string, number>;

  // The API's level: 70 XP per level.
  const level = Number(pf.level ?? 0);
  const levelProgress = Number(pf.level_progress ?? 0);
  const xp = Number(pf.xp_points ?? 0);
  const xpToNext = Number(pf.xp_to_next ?? 0);
  const plans = Object.values(paywall.data?.plans ?? {});
  const cheapest = plans.length ? Math.min(...plans.map(p => p.monthly)) : null;
  const sub = paywall.data?.subscription ?? null;
  const subPlan = sub ? paywall.data?.plans[sub.plan]?.name ?? sub.plan : null;

  const heroStats: { value: string; label: string }[] = [
    { value: String(pf.lessons_completed ?? 0), label: t('Lessons', { ctx: 'profile stat: lessons completed' }) },
    { value: String(pf.quizzes_taken ?? 0), label: t('Tests', { ctx: 'profile stat: quizzes taken' }) },
    { value: String(pf.day_streak ?? 0), label: t('Streak', { ctx: 'profile stat: days in a row' }) },
    { value: `${pf.avg_score ?? 0}%`, label: t('Avg score', { ctx: 'profile stat: average quiz score' }) },
  ];

  const [logoutOpen, setLogoutOpen] = useState(false);

  const daysLeft = (n: number) => (n <= 0 ? t('Expired') : n === 1 ? t('Last day') : t('{n} days left', { n }));
  const planLine = (name: string, trial: boolean, days: number | null) =>
    trial
      ? days != null ? t('{plan} (trial) · {days} days left', { plan: name, days }) : t('{plan} (trial)', { plan: name })
      : days != null ? t('{plan} · {days} days left', { plan: name, days }) : name;

  const subtitle = user?.school?.name
    ? `${user.role_label ?? role} · ${schoolName(user.school)}`
    : user?.grade
    ? `${user.role_label ?? role} · ${t('Grade {grade}', { grade: user.grade, ctx: 'school year, e.g. Grade 10' })}`
    : user?.role_label ?? role ?? '';

  return (
    <View style={[styles.container, { backgroundColor: theme.heroSolid }]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.heroSolid} />

      {/* ── Gradient hero (fixed) ─────────────────────────────────── */}
      <LinearGradient colors={theme.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={260} color={theme.accent} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.heroTop}>
            <View style={{ width: 40 }} />
            {isStudent ? (
              <View style={styles.heroBtns}>
                <TouchableOpacity style={styles.bellBtn} onPress={() => navigation.navigate('Notifications')}>
                  <Icon name="bell" size={16} color={Colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.bellBtn} onPress={() => navigation.navigate('Settings')}>
                  <Text style={styles.gearTxt}>⚙</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>

          {/* Avatar with level ring */}
          <Entrance index={0} style={styles.avatarWrap}>
            {isStudent ? (
              <CircularProgress size={108} strokeWidth={5} progress={levelProgress} trackColor="rgba(245,232,208,0.16)">
                <Avatar uri={user?.avatar} name={user?.name} style={[styles.avatar, { backgroundColor: theme.accent }]} textStyle={[styles.avatarText, { color: theme.onAccent }]} />
              </CircularProgress>
            ) : (
              <Avatar uri={user?.avatar} name={user?.name} style={[styles.avatar, styles.avatarPlain, { backgroundColor: theme.accent }]} textStyle={[styles.avatarText, { color: theme.onAccent }]} />
            )}
            {isStudent && (
              <View style={styles.levelBadge}>
                <Text style={styles.levelTxt}>{t('LV {level}', { level, ctx: 'level badge, short for Level' })}</Text>
              </View>
            )}
          </Entrance>

          <Text style={styles.name}>{user?.name ?? t('BODHIRA AI user')}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
          {isStudent && (
            <View style={styles.xpRow}>
              <Icon name="star" size={12} color={Colors.primary} />
              <Text style={styles.xpTxt}>{t('{xp} XP · {next} XP to Level {level}', { xp: xp.toLocaleString(locale), next: xpToNext, level: level + 1 })}</Text>
            </View>
          )}

          {/* Stats strip */}
          {isStudent && (
            <Entrance index={1} style={styles.statStrip}>
              <Shimmer />
              {heroStats.map((s, i) => (
                <React.Fragment key={s.label}>
                  {i > 0 && <View style={styles.statSep} />}
                  <View style={styles.statItem}>
                    {s.value.endsWith('%') ? (
                      <Text style={styles.statVal}>{s.value}</Text>
                    ) : (
                      <AnimatedCounter value={s.value} style={styles.statVal} />
                    )}
                    <Text style={styles.statLbl}>{s.label}</Text>
                  </View>
                </React.Fragment>
              ))}
            </Entrance>
          )}
        </SafeAreaView>
      </LinearGradient>

      {/* ── Body sheet ────────────────────────────────────────────── */}
      <ScrollView style={styles.sheet} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Achievements */}
        {isStudent && achievements.length > 0 && (
          <Entrance index={0}>
            <Text style={styles.sectionTitle}>{t('Achievements')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeRow}>
              {achievements.map(a => (
                <View key={a.key} style={styles.badge}>
                  {a.earned ? (
                    <Pulse style={styles.badgeIconWrap}>
                      <LinearGradient colors={a.colors.length >= 2 ? a.colors : ['#D9AD7A', '#A87840']} style={styles.badgeIcon}>
                        <Text style={styles.badgeEmoji}>{a.icon}</Text>
                      </LinearGradient>
                    </Pulse>
                  ) : (
                    <View style={[styles.badgeIcon, styles.badgeLocked]}>
                      <Text style={[styles.badgeEmoji, styles.badgeEmojiLocked]}>{a.icon}</Text>
                    </View>
                  )}
                  <Text style={[styles.badgeLabel, !a.earned && { color: Colors.text3 }]} numberOfLines={1}>{a.title}</Text>
                </View>
              ))}
            </ScrollView>
          </Entrance>
        )}

        {/* Quick actions */}
        {isStudent && (
          <Entrance index={1} style={styles.actionsGrid}>
            <ActionTile icon="robot" label={gate.locked('aiTutor') ? t('AI Tutor · Premium') : t('AI Tutor')} onPress={() => navigation.navigate('AITutor')} />
            <ActionTile icon="edit" label={t('Tests', { ctx: 'shortcut tile' })} onPress={() => navigation.navigate('QuizList')} />
            {/* 2026-11-29: live classes left the student app; the planner takes their place. */}
            <ActionTile icon="calendar" label={t('Planner')} onPress={() => navigation.navigate('Planner')} />
            <ActionTile icon="book" label={t('Notes', { ctx: 'study notes from teachers' })} onPress={() => navigation.navigate('Notes')} />
            <ActionTile icon="clipboard" label={t('Homework', { ctx: 'shortcut tile for assignments' })} onPress={() => navigation.navigate('Assignments')} />
          </Entrance>
        )}

        {/* Upgrade */}
        {isB2C && (
          <Entrance index={2}>
            <PressableScale style={styles.upgradeCard} onPress={() => navigation.navigate('Subscription')}>
              <LinearGradient colors={['#2A0E13', '#3D1520', '#52202E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Pulse style={styles.upgradeIcon}><Icon name="rocket" size={22} color={Colors.primary} /></Pulse>
              <View style={{ flex: 1 }}>
                <Text style={styles.upgradeTitle}>{t('Plans & upgrade')}</Text>
                <Text style={styles.upgradeSub}>
                  {cheapest != null
                    ? t('Basic from ₹{price}/month · Premium adds the AI tutor', { price: cheapest })
                    : t('Basic and Premium (with the AI tutor)')}
                </Text>
              </View>
              <View style={styles.upgradePill}><Text style={styles.upgradePillTxt}>{t('View plans →')}</Text></View>
            </PressableScale>
          </Entrance>
        )}

        {isB2C && (
          <PressableScale style={styles.billingCard} onPress={() => navigation.navigate('Subscription')}>
            <Icon name="card" size={26} color={Colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.billingTitle}>{t('Subscription & billing')}</Text>
              <Text style={styles.billingSub}>{t('Manage your plan and invoices')}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </PressableScale>
        )}

        {/* Plan & privacy */}
        {isStudent && (
          <Entrance index={2}>
            <Text style={styles.sectionTitle}>{t('Plan & privacy')}</Text>
            <View style={styles.planCard}>
              <View style={styles.planRow}>
                <View style={[styles.planIconBox, { backgroundColor: theme.accentLight }]}>
                  <Icon name="card" size={18} color={theme.accentDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planCardLabel}>{t('Current plan')}</Text>
                  <Text style={styles.planCardValue}>
                    {isB2C
                      ? sub
                        ? planLine(subPlan ?? '', sub.in_trial, sub.days_remaining)
                        : t('No plan yet')
                      : user?.school?.name
                        ? t('Included by {school}', { school: schoolName(user.school) })
                        : t('Included by your school')}
                    {monthlyDaysLeft != null ? ` · ${daysLeft(monthlyDaysLeft)}` : ''}
                  </Text>
                </View>
                {isB2C && (
                  <PressableScale style={[styles.planManage, { borderColor: theme.accent }]} onPress={() => navigation.navigate('Subscription')}>
                    <Text style={[styles.planManageTxt, { color: theme.accentDark }]}>{t('Manage', { ctx: 'button: manage subscription' })}</Text>
                  </PressableScale>
                )}
              </View>
              <View style={styles.planDivider} />
              <View style={styles.planRow}>
                <View style={[styles.planIconBox, { backgroundColor: isPrivate ? Colors.primaryLight : Colors.successLight }]}>
                  <Icon name={isPrivate ? 'lock' : 'group'} size={18} color={isPrivate ? Colors.primaryDark : Colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planCardLabel}>{t('Performance sharing')}</Text>
                  <Text style={styles.planCardValue}>{isPrivate ? t('Private — hidden from teachers') : t('Shared with your school')}</Text>
                </View>
              </View>
            </View>
          </Entrance>
        )}

        {/* Settings */}
        <Entrance index={3} style={styles.section}>
          <Text style={styles.sectionTitle}>{t('Settings')}</Text>
          <SettingRow icon="user" label={t('Account')} onPress={isStudent ? () => navigation.navigate('Account') : undefined} />
          <SettingRow icon="flag" label={t('Language')} onPress={isStudent ? () => navigation.navigate('Language') : undefined} />
          {isStudent && <SettingRow icon="desktop" label={t('All settings')} onPress={() => navigation.navigate('Settings')} />}
          {isStudent && <SettingRow icon="card" label={t('Invoices', { ctx: 'screen title, payment receipts' })} onPress={() => navigation.navigate('Invoices')} />}
          <SettingRow icon="help" label={t('Help & FAQ')} onPress={() => openExternalUrl(`${Env.webOrigin}/faq`)} />
          <SettingRow icon="chat" label={t('Contact us')} onPress={() => openExternalUrl(`${Env.webOrigin}/contact`)} />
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

const ActionTile: React.FC<{ icon: IconName; label: string; onPress: () => void }> = ({ icon, label, onPress }) => (
  <PressableScale style={styles.actionTile} onPress={onPress}>
    <View style={styles.actionIcon}><Icon name={icon} size={24} color={Colors.primary} /></View>
    <Text style={styles.actionLabel}>{label}</Text>
  </PressableScale>
);

const SettingRow: React.FC<{ icon: IconName; label: string; onPress?: () => void }> = ({ icon, label, onPress }) => (
  <PressableScale style={styles.settingRow} onPress={onPress} disabled={!onPress}>
    <View style={styles.settingIcon}><Icon name={icon} size={17} color={Colors.text2} /></View>
    <Text style={styles.settingLabel}>{label}</Text>
    <Text style={styles.chevron}>›</Text>
  </PressableScale>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },

  hero: { paddingHorizontal: 16, paddingBottom: 30, alignItems: 'center', overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -80, alignSelf: 'center', opacity: 0.8 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', paddingTop: 4 },
  bellBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(196,149,96,0.15)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  heroBtns: { flexDirection: 'row', gap: 8 },
  gearTxt: { fontSize: 18, color: Colors.primary, marginTop: -1 },

  avatarWrap: { alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  avatar: { width: 90, height: 90, borderRadius: 30, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarPlain: { borderWidth: 3, borderColor: 'rgba(196,149,96,0.4)' },
  avatarText: { fontSize: 32, fontWeight: '900', color: Colors.brand },
  levelBadge: { position: 'absolute', bottom: -6, backgroundColor: Colors.brand, borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 1.5, borderColor: Colors.primary },
  levelTxt: { fontSize: 10, fontWeight: '900', color: Colors.primary, letterSpacing: 0.5 },

  name: { fontSize: 23, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5, marginTop: 16 },
  subtitle: { fontSize: 12, color: 'rgba(245,232,208,0.65)', marginTop: 4, textTransform: 'capitalize' },
  xpRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, backgroundColor: 'rgba(245,232,208,0.08)', borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 6 },
  xpTxt: { fontSize: 11, color: '#F5E8D0', fontWeight: '600' },

  statStrip: { flexDirection: 'row', alignItems: 'center', marginTop: 18, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.2)', borderRadius: Radius.lg, paddingVertical: 14, width: '100%', overflow: 'hidden' },
  statItem: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 18, fontWeight: '900', color: '#F5E8D0' },
  statLbl: { fontSize: 9.5, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 3, letterSpacing: 0.3 },
  statSep: { width: 1, height: 30, backgroundColor: 'rgba(196,149,96,0.2)' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -18, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 18, paddingBottom: 32 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, marginBottom: 10 },

  badgeRow: { gap: 14, paddingRight: 8 },
  badge: { alignItems: 'center', width: 68, gap: 7 },
  badgeIconWrap: { borderRadius: 18 },
  badgeIcon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', ...Shadow.sm },
  badgeLocked: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2 },
  badgeEmoji: { fontSize: 22 },
  badgeEmojiLocked: { opacity: 0.4 },
  badgeLabel: { fontSize: 10, fontWeight: '700', color: Colors.text2, textAlign: 'center' },

  actionsGrid: { flexDirection: 'row', gap: 8 },
  actionTile: { flex: 1, alignItems: 'center', paddingVertical: 16, gap: 8, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  actionIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 11, fontWeight: '700', color: Colors.text },

  upgradeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: Radius.lg, padding: 16, overflow: 'hidden', ...Shadow.md },
  upgradeIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: 'rgba(196,149,96,0.18)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.35)', alignItems: 'center', justifyContent: 'center' },
  upgradeTitle: { fontSize: 15, fontWeight: '800', color: '#F5E8D0' },
  upgradeSub: { fontSize: 11, color: 'rgba(245,232,208,0.7)', marginTop: 2 },
  upgradePill: { backgroundColor: Colors.primary, borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 7 },
  upgradePillTxt: { fontSize: 11, fontWeight: '800', color: Colors.brand },

  billingCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.primaryLight, borderRadius: Radius.lg, borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', padding: 14 },
  billingTitle: { fontSize: 13, fontWeight: '800', color: Colors.text },
  billingSub: { fontSize: 11, color: Colors.text2, marginTop: 2 },

  section: { gap: 8 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, paddingVertical: 13, paddingHorizontal: 12, ...Shadow.sm },
  settingIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  settingLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: Colors.text },
  chevron: { fontSize: 20, color: Colors.text3 },
  version: { fontSize: 11, color: Colors.text3, textAlign: 'center', marginTop: 8 },

  planCard: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14, ...Shadow.sm },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  planIconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  planCardLabel: { fontSize: 11, color: Colors.text3, fontWeight: '700' },
  planCardValue: { fontSize: 13.5, color: Colors.text, fontWeight: '800', marginTop: 2 },
  planManage: { borderWidth: 1.5, borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 7 },
  planManageTxt: { fontSize: 11.5, fontWeight: '800' },
  planDivider: { height: 1, backgroundColor: Colors.border2, marginVertical: 12 },
});
