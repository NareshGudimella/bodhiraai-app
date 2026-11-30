/**
 * Parent dashboard — a premium, at-a-glance view of one child's learning.
 *
 * Visual language matches the student Home: a dark gold-on-maroon gradient hero
 * with a soft glow and a glass summary card (animated performance ring + shimmer),
 * sitting under a rounded sheet of content. Everything animates in: the ring draws
 * on, numbers count up, progress bars and the weekly-activity chart grow from zero,
 * cards stagger in, and tappable tiles spring on press.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, TouchableOpacity, RefreshControl } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { ProgressBar } from '../../components/common/ProgressBar';
import { CircularProgress } from '../../components/common/CircularProgress';
import { Avatar } from '../../components/common/Avatar';
import { Icon, IconName } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { useParentChild } from './ParentChildContext';
import { useApi } from '../../hooks/useApi';
import { ParentApi } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { untracked, useT } from '../../i18n';

type TFn = ReturnType<typeof useT>['t'];

const greeting = (t: TFn): string => {
  const h = new Date().getHours();
  if (h < 12) return t('Good morning');
  if (h < 17) return t('Good afternoon');
  return t('Good evening');
};

const actions = (t: TFn): { icon: IconName; label: string; tint: string; route?: string }[] => [
  { icon: 'chart', label: t('Progress', { ctx: 'quick action: child\'s learning progress' }), tint: '#FDF4E8', route: 'PChild' },
  { icon: 'calendar', label: t('Attendance'), tint: '#EDFAF4', route: 'PAttendance' },
  { icon: 'clipboard', label: t('Reports', { ctx: 'quick action: child\'s progress reports' }), tint: '#F3E8FF', route: 'PReports' },
  { icon: 'chat', label: t('Teacher', { ctx: 'quick action: message the teacher' }), tint: '#EAF2FF', route: 'PMessages' },
  { icon: 'book', label: t('Assignments'), tint: '#FFF8ED', route: 'ParentAssignments' },
  { icon: 'megaphone', label: t('Notices', { ctx: 'quick action: school notices and alerts' }), tint: '#FEF2F2', route: 'ParentNotifications' },
];

export const ParentHomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const { t, locale } = useT('parent');
  const { home, children, child, select } = useParentChild();

  const parentName = home.data?.parentName || user?.name || t('Parent', { ctx: 'fallback name when the parent has no name' });
  const alerts = home.data?.alerts ?? [];
  // 2026-11-29: "Coming up" and "Latest test results" for the selected child, as the web dashboard.
  const childId = child?.id ?? null;
  const recent = useApi(
    signal => (childId == null ? Promise.resolve(null) : ParentApi.recent(childId, signal)),
    [childId],
  );
  const onRefresh = () => { home.refetch(); recent.refetch(); };

  // Where an alert leads, by type (as the legacy home's View buttons).
  const ALERT_ROUTE: Record<string, string> = { attendance: 'PAttendance', performance: 'PReports', assignment: 'ParentAssignments' };
  const openAlert = (a: { type: string; child: string; childId: number | null }) => {
    const target = a.childId ?? children.find(c => c.name === a.child)?.id;
    if (target != null) select(target);
    const route = ALERT_ROUTE[a.type];
    if (route) navigation.navigate(route);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      {/* ── Gradient hero ─────────────────────────────────────────── */}
      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={240} /></View>

        <SafeAreaView edges={['top']}>
          <View style={styles.topRow}>
            <View style={styles.userRow}>
              <Avatar uri={user?.avatar} name={parentName} style={styles.avatar} textStyle={styles.avatarText} />
              <View>
                <Text style={[styles.helloLabel, untracked(greeting(t).toUpperCase())]}>{greeting(t).toUpperCase()}</Text>
                <Text style={styles.helloName} numberOfLines={1}>{parentName}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.bellBtn} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={t('Notices', { ctx: 'quick action: school notices and alerts' })} onPress={() => navigation.navigate('ParentNotifications')}>
              <Icon name="bell" size={18} color={Colors.primary} />
              {alerts.length > 0 && <View style={styles.bellDot} />}
            </TouchableOpacity>
          </View>

          {/* Glass child-summary card with the performance ring */}
          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            <CircularProgress size={92} strokeWidth={9} progress={child?.avgScore ?? 0} trackColor="rgba(245,232,208,0.14)">
              <View style={styles.ringCenter}>
                <AnimatedCounter value={`${child?.avgScore ?? 0}%`} style={styles.ringPct} />
                <Text style={styles.ringLbl}>{t('Avg score', { ctx: 'short label under the score ring' })}</Text>
              </View>
            </CircularProgress>

            <View style={styles.heroInfo}>
              <Text style={styles.childName} numberOfLines={1}>{child?.name ?? t('No child linked')}</Text>
              <Text style={styles.childMeta} numberOfLines={1}>{child?.meta ?? '—'}</Text>
              <View style={styles.heroPills}>
                <View style={styles.pill}>
                  <Icon name="edit" size={12} color={Colors.warning} />
                  <AnimatedCounter value={child?.quizzesAttempted ?? 0} style={styles.pillVal} />
                  <Text style={styles.pillLbl}>{t('tests', { ctx: 'unit after a number, e.g. 5 tests' })}</Text>
                </View>
                <View style={styles.pill}>
                  <Icon name="calendar" size={12} color={Colors.success} />
                  <AnimatedCounter value={`${child?.attendance ?? 0}%`} style={styles.pillVal} />
                  <Text style={styles.pillLbl}>{t('present', { ctx: 'attendance mark, after a percentage e.g. 90% present' })}</Text>
                </View>
              </View>
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      {/* ── Body sheet ────────────────────────────────────────────── */}
      {home.loading && !home.data ? (
        <View style={styles.sheet}><LoadingState /></View>
      ) : home.error && !home.data ? (
        <View style={styles.sheet}><ErrorState message={home.error} onRetry={home.refetch} /></View>
      ) : (
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={home.refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {/* Alerts from the backend */}
          {alerts.length > 0 && alerts.map((a, i) => (
            <Entrance key={i} index={i}>
              <PressableScale style={styles.alertCard} onPress={() => openAlert(a)}>
                <View style={styles.alertIcon}><Icon name="warning" size={16} color={Colors.danger} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.alertTitle}>{a.child}</Text>
                  <Text style={styles.alertMsg}>{a.message}</Text>
                </View>
                <Text style={styles.alertGo}>{t('View ›', { ctx: 'link on an alert card' })}</Text>
              </PressableScale>
            </Entrance>
          ))}

          {/* Child switcher — only when more than one child is linked */}
          {children.length > 1 && (
            <Entrance index={0} style={styles.chipRow}>
              {children.map(c => {
                const on = c.id === child?.id;
                return (
                  <PressableScale key={c.id} style={[styles.childChip, on && styles.childChipOn]} onPress={() => select(c.id)}>
                    <Avatar uri={c.avatar} name={c.name} style={styles.chipAvatar} textStyle={styles.chipAvatarTxt} />
                    <Text style={[styles.childChipTxt, on && styles.childChipTxtOn]} numberOfLines={1}>{c.name}</Text>
                  </PressableScale>
                );
              })}
            </Entrance>
          )}

          {/* This-week stat row (from child stats) */}
          <Entrance index={1} style={styles.statRow}>
            <StatTile icon="book" value={child?.lessonsCompleted ?? 0} label={t('Lessons done')} tint="#FDF4E8" color={Colors.primaryDark} />
            <StatTile icon="edit" value={child?.quizzesAttempted ?? 0} label={t('Tests')} tint="#F3E8FF" color="#7C3AED" />
            <StatTile icon="clipboard" value={child?.pendingAssignments ?? 0} label={t('Pending', { ctx: 'assignments waiting to be done' })} tint="#EDFAF4" color={Colors.success} />
          </Entrance>

          {/* Lessons progress */}
          {child && (
            <Entrance index={2} style={styles.card}>
              <View style={styles.cardHead}>
                <View>
                  <Text style={styles.cardTitle}>{t('Lessons progress')}</Text>
                  <Text style={styles.cardSub}>{t('{done} of {total} started lessons completed', { done: child.lessonsCompleted, total: child.lessonsStarted })}</Text>
                </View>
              </View>
              <View style={styles.subjectBarRow}>
                <ProgressBar
                  value={child.lessonsStarted > 0 ? Math.round((child.lessonsCompleted / child.lessonsStarted) * 100) : 0}
                  variant="primary"
                  height={8}
                  style={styles.subjectTrack}
                />
                <Text style={styles.subjectPct}>
                  {child.lessonsStarted > 0 ? Math.round((child.lessonsCompleted / child.lessonsStarted) * 100) : 0}%
                </Text>
              </View>
            </Entrance>
          )}

          {child && recent.data && (
            <>
              <Entrance index={3} style={styles.card}>
                <Text style={styles.cardTitle}>{t('Coming up')}</Text>
                <Text style={styles.cardSub}>{t('Assignments still to hand in')}</Text>
                {recent.data.due.length === 0 ? (
                  <Text style={styles.listEmpty}>{t('Nothing to hand in.')}</Text>
                ) : recent.data.due.map(a => (
                  <TouchableOpacity key={a.id} style={styles.listRow} activeOpacity={0.7} onPress={() => navigation.navigate('ParentAssignments')}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.listTitle} numberOfLines={1}>{a.title}</Text>
                      <Text style={styles.cardSub} numberOfLines={1}>{a.subject}</Text>
                    </View>
                    <Text style={[styles.listPill, { color: a.status === 'missed' ? Colors.danger : Colors.warning }]}>
                      {a.status === 'missed'
                        ? t('Missed', { ctx: 'assignment status' })
                        : a.dueDate
                          ? t('Due {date}', { date: new Date(a.dueDate).toLocaleDateString(locale, { day: 'numeric', month: 'short' }) })
                          : t('To hand in')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </Entrance>
              <Entrance index={3} style={styles.card}>
                <Text style={styles.cardTitle}>{t('Latest test results')}</Text>
                <Text style={styles.cardSub}>{t('Most recent first')}</Text>
                {recent.data.tests.length === 0 ? (
                  <Text style={styles.listEmpty}>{t('No tests taken yet.')}</Text>
                ) : recent.data.tests.map((q, i) => (
                  <View key={i} style={styles.listRow}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.listTitle} numberOfLines={1}>{q.title}</Text>
                      <Text style={styles.cardSub} numberOfLines={1}>{[q.subject, q.submittedAt].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <Text style={[styles.listPill, { color: q.percent >= 75 ? Colors.success : q.percent >= 50 ? Colors.warning : Colors.danger }]}>{q.percent}%</Text>
                  </View>
                ))}
              </Entrance>
            </>
          )}

          {!child && (
            <EmptyState icon="child" title={t('No child linked')} sub={t('Once your child is linked, their dashboard appears here.')} />
          )}

          {/* Quick actions */}
          <Entrance index={3}>
            <Text style={[styles.sectionTitle, { marginTop: 4 }]}>{t('Quick actions')}</Text>
          </Entrance>
          <Entrance index={4} style={styles.actionsGrid}>
            {actions(t).map(a => (
              <PressableScale
                key={a.label}
                style={styles.actionTile}
                onPress={() => { if (a.route) navigation.navigate(a.route); }}
              >
                <View style={[styles.actionIcon, { backgroundColor: a.tint }]}>
                  <Icon name={a.icon} size={22} color={Colors.primaryDark} />
                </View>
                <Text style={styles.actionLabel}>{a.label}</Text>
              </PressableScale>
            ))}
          </Entrance>
        </ScrollView>
      )}
    </View>
  );
};

// ── Small pieces ───────────────────────────────────────────────────────────────

const StatTile: React.FC<{ icon: IconName; value: string | number; label: string; tint: string; color: string }> = ({
  icon, value, label, tint, color,
}) => (
  <View style={styles.statTile}>
    <View style={[styles.statIcon, { backgroundColor: tint }]}><Icon name={icon} size={16} color={color} /></View>
    <AnimatedCounter value={value} style={[styles.statVal, { color }]} />
    <Text style={styles.statLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },

  // Hero
  hero: { paddingHorizontal: 16, paddingBottom: 34, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -70, right: -50, opacity: 0.8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, marginBottom: 18 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar: { width: 46, height: 46, borderRadius: 15, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18, fontWeight: '900', color: Colors.brand },
  helloLabel: { fontSize: 10, fontWeight: '700', color: 'rgba(196,149,96,0.8)', letterSpacing: 1 },
  helloName: { fontSize: 18, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.3, marginTop: 1 },
  bellBtn: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(196,149,96,0.16)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.danger, borderWidth: 1.5, borderColor: '#2A0E13' },

  heroCard: {
    flexDirection: 'row', alignItems: 'center', gap: 16,
    backgroundColor: 'rgba(245,232,208,0.07)',
    borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)',
    borderRadius: Radius.xl, padding: 16, overflow: 'hidden',
  },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 19, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5 },
  ringLbl: { fontSize: 9, fontWeight: '700', color: 'rgba(245,232,208,0.6)', letterSpacing: 0.5, marginTop: 1 },
  heroInfo: { flex: 1, minWidth: 0 },
  childName: { fontSize: 17, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.3 },
  childMeta: { fontSize: 11, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 2, marginBottom: 10 },
  heroPills: { flexDirection: 'row', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(245,232,208,0.08)', paddingHorizontal: 9, paddingVertical: 5, borderRadius: Radius.full },
  pillVal: { fontSize: 12.5, fontWeight: '900', color: '#F5E8D0' },
  pillLbl: { fontSize: 10, color: 'rgba(245,232,208,0.6)', fontWeight: '600' },

  // Body sheet
  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 14, paddingBottom: 28 },

  // Stat row
  statRow: { flexDirection: 'row', gap: 10 },
  statTile: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 14, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  statIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statVal: { fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  statLbl: { fontSize: 9.5, color: Colors.text3, fontWeight: '700', letterSpacing: 0.4 },

  // Generic card
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 16, ...Shadow.md },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.text },
  cardSub: { fontSize: 11, color: Colors.text2, marginTop: 2 },

  // Coming up / latest tests (2026-11-29)
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border2, marginTop: 8 },
  listTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  listPill: { fontSize: 11, fontWeight: '800', backgroundColor: Colors.bg2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.full, overflow: 'hidden' },
  listEmpty: { fontSize: 12, color: Colors.text3, marginTop: 10 },

  // Sections
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },

  // Subject bar
  subjectBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subjectTrack: { flex: 1, height: 8, borderRadius: 4 },
  subjectPct: { fontSize: 12, fontWeight: '800', color: Colors.text2, width: 40, textAlign: 'right' },

  // Alerts
  alertCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.dangerLight, borderRadius: Radius.md, borderWidth: 1, borderColor: 'rgba(196,32,32,0.18)', padding: 12 },
  alertIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  alertTitle: { fontSize: 13, fontWeight: '800', color: Colors.text },
  alertMsg: { fontSize: 12, color: Colors.text2, marginTop: 1 },
  alertGo: { fontSize: 12, fontWeight: '800', color: Colors.danger },

  // Child switcher
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  childChip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 6, paddingLeft: 6, paddingRight: 12, borderRadius: Radius.full, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border2, maxWidth: '100%' },
  childChipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipAvatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  chipAvatarTxt: { fontSize: 11, fontWeight: '900', color: Colors.text2 },
  childChipTxt: { fontSize: 12, fontWeight: '700', color: Colors.text, flexShrink: 1 },
  childChipTxtOn: { color: Colors.brand },

  // Quick actions
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionTile: { width: '30.5%', alignItems: 'center', gap: 7, paddingVertical: 16, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  actionIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 11, fontWeight: '700', color: Colors.text },
});
