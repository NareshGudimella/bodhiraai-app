/**
 * School Admin · Dashboard: gradient hero with the attendance ring + stat strip,
 * recent sign-ups, today's snapshot, management shortcuts (users, classes,
 * content, curricula, subjects, analytics), recent quiz attempts and a summary.
 * Wired to GET /admin/home.
 */
import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl, TouchableOpacity } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { ProgressBar } from '../../components/common/ProgressBar';
import { CircularProgress } from '../../components/common/CircularProgress';
import { AIBubble } from '../../components/common/AIBubble';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { BoldIcon as Icon, BoldIconName as IconName } from '../../components/common/BoldIcon';
import { Entrance, PressableScale, AnimatedCounter, Pulse, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { useApi } from '../../hooks/useApi';
import { AdminApi } from '../../api/endpoints/admin';
import { NotificationsApi } from '../../api';
import { initials } from '../../utils/ui';
import { untracked, useT } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { useBranchName, useRoleLabel } from './AdminShell';

const ACTION_TINTS = ['#FDF4E8', '#EAF2FF', '#F3E8FF'];

export const AdminHomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('admin');
  const roleLabel = useRoleLabel();
  const branchName = useBranchName();
  const { user } = useAuth();
  const isBranchManager = user?.role === 'branch_manager';
  const home = useApi(signal => AdminApi.home(signal), []);
  // not in legacy (2026-12-06): the notifications inbox; the bell dot = unread, refreshed on focus.
  const notifications = useApi(signal => NotificationsApi.list(1, signal), []);
  const refetchNotifications = notifications.refetch;
  useEffect(() => navigation.addListener('focus', () => refetchNotifications()), [navigation, refetchNotifications]);
  const unread = notifications.data?.meta?.unread_count ?? 0;
  const hd = home.data;

  const stats = hd?.stats;
  const avg = stats?.attendance_percent ?? 0;
  const schoolName = user?.school?.branding?.name || (hd?.admin?.school ?? t('My school'));
  const schoolCode = hd?.admin?.school_code ?? null;
  const signups = hd?.recent_signups ?? [];
  const attempts = hd?.recent_attempts ?? [];
  const num = (n?: number) => (n ?? 0).toLocaleString(locale);

  const actions: { icon: IconName; label: string; route: string }[] = [
    { icon: 'user', label: t('Users'), route: 'AUsers' },
    { icon: 'school', label: t('Classes'), route: 'AClasses' },
    { icon: 'video', label: t('Content', { ctx: 'lesson videos and chapters' }), route: 'AContent' },
    // A branch manager can't opt into curricula (the API refuses /admin/syllabi*).
    ...(isBranchManager ? [] : [{ icon: 'library' as IconName, label: t('Curricula'), route: 'AdminCurricula' }]),
    { icon: 'book', label: t('Subjects'), route: 'AdminSubjects' },
    { icon: 'chart', label: t('Analytics'), route: 'AAnalytics' },
  ];

  const today: { key: string; icon: IconName; value: string; label: string; color: string; tint: string }[] = [
    { key: 'att', icon: 'attendance', value: `${avg}%`, label: t('Attendance'), color: Colors.success, tint: '#EDFAF4' },
    { key: 'sub', icon: 'library', value: num(stats?.subjects), label: t('Subjects'), color: Colors.primaryDark, tint: '#FDF4E8' },
    { key: 'asg', icon: 'clipboard', value: num(stats?.active_assignments), label: t('Assignments'), color: '#2F4DA0', tint: '#EAF2FF' },
  ];
  const heroLabel = branchName
    ? t('BRANCH MANAGER · {branch}', { branch: branchName })
    : schoolCode ? t('INSTITUTION ADMIN · {code}', { code: schoolCode }) : t('INSTITUTION ADMIN');

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={240} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.topRow}>
            <View style={styles.userRow}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{initials(schoolName)}</Text></View>
              <View style={styles.flex1}>
                <Text style={[styles.helloLabel, untracked(heroLabel)]}>{heroLabel}</Text>
                <Text style={styles.helloName} numberOfLines={1}>{schoolName}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.bellBtn} activeOpacity={0.8} onPress={() => navigation.navigate('Notifications')} accessibilityRole="button" accessibilityLabel={t('Notifications')}>
              <Icon name="bell" size={18} color={Colors.primary} />
              {unread > 0 && <View style={styles.bellDot} />}
            </TouchableOpacity>
          </View>

          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            <CircularProgress size={92} strokeWidth={9} progress={avg} trackColor="rgba(245,232,208,0.14)">
              <View style={styles.ringCenter}>
                <AnimatedCounter value={`${avg}%`} style={styles.ringPct} />
                <Text style={styles.ringLbl}>{t('Attendance')}</Text>
              </View>
            </CircularProgress>
            <View style={styles.heroStats}>
              <HeroStat value={num(stats?.students)} label={t('Students')} />
              <View style={styles.statDivider} />
              <HeroStat value={num(stats?.teachers)} label={t('Teachers')} />
              <View style={styles.statDivider} />
              <HeroStat value={num(stats?.classes)} label={t('Classes')} />
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      {home.loading && !home.data ? (
        <View style={styles.sheet}><LoadingState /></View>
      ) : home.error && !home.data ? (
        <View style={styles.sheet}><ErrorState message={home.error} onRetry={home.refetch} /></View>
      ) : (
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={home.refreshing} onRefresh={home.refetch} tintColor={Colors.primary} />}
        >
          {/* Recent sign-ups */}
          {signups.length > 0 && (
            <Entrance index={0}>
              <PressableScale style={styles.alertCard} onPress={() => navigation.navigate('AUsers')}>
                <Pulse style={styles.alertIcon}><Icon name="user" size={18} color={Colors.primaryDark} /></Pulse>
                <View style={styles.flex1}>
                  <Text style={styles.alertTitle}>{signups.length === 1 ? t('{n} recent sign-up', { n: signups.length }) : t('{n} recent sign-ups', { n: signups.length })}</Text>
                  <Text style={styles.alertSub} numberOfLines={1}>{signups[0].name} ({roleLabel(signups[0].role)}) · {signups[0].created_at}</Text>
                </View>
                <View style={styles.alertBtn}><Text style={styles.alertBtnTxt}>{t('View')}</Text></View>
              </PressableScale>
            </Entrance>
          )}

          {/* Today snapshot */}
          <Entrance index={1} style={styles.todayGrid}>
            {today.map(item => (
              <View key={item.key} style={styles.todayTile}>
                <View style={[styles.todayIcon, { backgroundColor: item.tint }]}><Icon name={item.icon} size={15} color={item.color} /></View>
                <Text style={[styles.todayVal, { color: item.color }]}>{item.value}</Text>
                <Text style={styles.todayLbl}>{item.label}</Text>
              </View>
            ))}
          </Entrance>

          {/* Management */}
          <Entrance index={2}><Text style={styles.sectionTitle}>{t('Management')}</Text></Entrance>
          <Entrance index={3} style={styles.actionsGrid}>
            {actions.map((a, i) => (
              <PressableScale key={a.route} style={styles.actionTile} onPress={() => navigation.navigate(a.route)}>
                <View style={[styles.actionIcon, { backgroundColor: ACTION_TINTS[i % ACTION_TINTS.length] }]}><Icon name={a.icon} size={22} color={Colors.primaryDark} /></View>
                <Text style={styles.actionLabel}>{a.label}</Text>
              </PressableScale>
            ))}
          </Entrance>

          {/* Recent quiz attempts */}
          {attempts.length > 0 && (
            <>
              <Entrance index={4}><Text style={[styles.sectionTitle, styles.mt4]}>{t('Recent quiz attempts')}</Text></Entrance>
              {attempts.map((a, i) => (
                <Entrance key={`${a.student}-${i}`} index={5 + i}>
                  <View style={styles.classCard}>
                    <View style={styles.classIcon}><Icon name="library" size={20} color={Colors.primaryDark} /></View>
                    <View style={styles.attemptBody}>
                      <View style={styles.classTop}>
                        <Text style={styles.className} numberOfLines={1}>{a.student ?? t('Student', { ctx: 'user role' })}</Text>
                        <Text style={[styles.classPct, { color: a.percent >= 75 ? Colors.success : Colors.warning }]}>{a.percent}%</Text>
                      </View>
                      <ProgressBar value={a.percent} variant={a.percent >= 75 ? 'success' : 'warning'} height={6} />
                      <Text style={styles.classMeta} numberOfLines={1}>{a.subject ?? a.quiz ?? t('Quiz')}{a.submitted_at ? ` · ${a.submitted_at}` : ''}</Text>
                    </View>
                  </View>
                </Entrance>
              ))}
            </>
          )}

          {/* Summary */}
          <Entrance index={9}>
            <AIBubble
              title={t('BODHIRA AI · School summary')}
              message={t('Attendance today: {pct}%. Students: {students} · Classes: {classes} · Active assignments: {assignments}.', {
                pct: avg,
                students: num(stats?.students),
                classes: num(stats?.classes),
                assignments: num(stats?.active_assignments),
              })}
              actions={[{ label: t('View analytics'), variant: 'primary', onPress: () => navigation.navigate('AAnalytics') }]}
            />
          </Entrance>
        </ScrollView>
      )}
    </View>
  );
};

const HeroStat: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <View style={styles.heroStat}>
    <AnimatedCounter value={value} style={styles.heroStatVal} />
    <Text style={styles.heroStatLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },

  hero: { paddingHorizontal: 16, paddingBottom: 34, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -70, right: -50, opacity: 0.8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, marginBottom: 18 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar: { height: 46, paddingHorizontal: 12, borderRadius: 15, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 14, fontWeight: '900', color: Colors.brand },
  helloLabel: { fontSize: 10, fontWeight: '700', color: 'rgba(196,149,96,0.8)', letterSpacing: 1 },
  helloName: { fontSize: 18, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.3, marginTop: 1 },
  bellBtn: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(196,149,96,0.16)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.danger, borderWidth: 1.5, borderColor: '#2A0E13' },

  heroCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)', borderRadius: Radius.xl, padding: 16, overflow: 'hidden' },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 18, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5 },
  ringLbl: { fontSize: 8.5, fontWeight: '700', color: 'rgba(245,232,208,0.6)', letterSpacing: 0.5, marginTop: 1 },
  heroStats: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatVal: { fontSize: 17, fontWeight: '900', color: '#F5E8D0' },
  heroStatLbl: { fontSize: 9.5, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 2 },
  statDivider: { width: 1, height: 30, backgroundColor: 'rgba(196,149,96,0.2)' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 28 },

  alertCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.primaryLight, borderRadius: Radius.lg, borderWidth: 1, borderColor: 'rgba(196,149,96,0.3)', padding: 14 },
  alertIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center' },
  alertTitle: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  alertSub: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  alertBtn: { backgroundColor: Colors.primary, borderRadius: Radius.full, paddingHorizontal: 14, paddingVertical: 8 },
  alertBtnTxt: { fontSize: 11, fontWeight: '800', color: Colors.brand },

  todayGrid: { flexDirection: 'row', gap: 8 },
  todayTile: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 13, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  todayIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  todayVal: { fontSize: 17, fontWeight: '900' },
  todayLbl: { fontSize: 9.5, color: Colors.text3, fontWeight: '700' },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionTile: { width: '31.5%', alignItems: 'center', paddingVertical: 14, gap: 7, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  actionIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 10, fontWeight: '700', color: Colors.text, textAlign: 'center' },

  classCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  classIcon: { width: 46, height: 46, borderRadius: 13, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  classTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  className: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  classPct: { fontSize: 14, fontWeight: '900' },
  classMeta: { fontSize: 11, color: Colors.text2 },
  flex1: { flex: 1 },
  mt4: { marginTop: 4 },
  attemptBody: { flex: 1, gap: 6 },
});
