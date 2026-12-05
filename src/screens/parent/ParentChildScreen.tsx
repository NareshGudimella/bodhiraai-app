/**
 * Parent · My Child — a rich, premium snapshot of one child's learning life:
 * an avatar hero with a stats strip, a performance overview ring with
 * strength/focus chips, animated subject mastery and a recent-activity timeline.
 *
 * Live data: ParentApi.child(studentId). The student id comes from a `childId`
 * route param when present, else the child selected in the profile switcher
 * (ParentChildContext). Subject mastery uses the full /performance by_subject.
 * 2026-11-29: links to Progress and Class & teachers, and the Report card PDF.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, Alert, ActivityIndicator } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { CircularProgress } from '../../components/common/CircularProgress';
import { ProgressBar } from '../../components/common/ProgressBar';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { Icon } from '../../components/common/Icon';
import { Avatar } from '../../components/common/Avatar';
import { useApi } from '../../hooks/useApi';
import { ApiError, ParentApi, downloadChildReport, type ParentRating, type ParentSubjectMastery } from '../../api';
import { useParentChild } from './ParentChildContext';
import { subjectIconName } from '../../utils/ui';
import { useT } from '../../i18n';

const RATING_VARIANT: Record<ParentRating, 'success' | 'warning' | 'danger'> = {
  strong: 'success',
  fair: 'warning',
  weak: 'danger',
};
const RATING_COLOR: Record<ParentRating, string> = {
  strong: Colors.success,
  fair: Colors.warning,
  weak: Colors.danger,
};

const ratingLabel = (t: ReturnType<typeof useT>['t'], r: ParentRating): string =>
  r === 'strong'
    ? t('strong', { ctx: 'subject performance rating' })
    : r === 'fair'
      ? t('fair', { ctx: 'subject performance rating' })
      : t('weak', { ctx: 'subject performance rating' });

export const ParentChildScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  // Resolve a child id: explicit route param, else the first linked child.
  const { t } = useT('parent');
  const paramId: number | undefined = route?.params?.childId;
  const { home, childId } = useParentChild();
  const resolvedId = paramId ?? childId;

  const detail = useApi(
    signal => {
      if (resolvedId == null) return Promise.reject(new Error(t('No child linked to this account.')));
      return ParentApi.child(resolvedId, signal);
    },
    [resolvedId],
  );

  const loading = (home.loading && !home.data) || (resolvedId != null && detail.loading && !detail.data);
  const error = home.error ?? (resolvedId != null ? detail.error : null);
  const noChild = !home.loading && resolvedId == null;
  const child = detail.data;

  // Strongest / needs focus from the full by_subject list: the best average, and
  // the lowest average among subjects the API rates weak or fair.
  const sorted: ParentSubjectMastery[] = [...(child?.subjects ?? [])].sort((a, b) => b.pct - a.pct);
  const strongest = sorted[0] ?? null;
  const weakest = [...sorted].reverse().find(s => s.rating !== 'strong') ?? null;

  const onRefresh = () => { home.refetch(); detail.refetch(); };

  // 2026-11-29: the child's PDF report card, as the web's "Report card" button.
  const [reportBusy, setReportBusy] = useState(false);
  const openReport = async () => {
    if (reportBusy || !child) return;
    setReportBusy(true);
    try {
      await downloadChildReport(child.id, child.name);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'plan_upgrade_required') {
        Alert.alert(t('Upgrade needed'), t('PDF report cards are part of Individual Premium. Upgrade your child’s plan to download them.'));
      } else {
        Alert.alert(t('Couldn’t get the report card'), err instanceof ApiError ? err.message : t('Please try again.'));
      }
    } finally {
      setReportBusy(false);
    }
  };
  // 2026-11-29: the web's child tabs that have no bottom tab here.
  const links = [
    { icon: 'chart' as const, label: t('Progress', { ctx: 'button: child\'s learning progress' }), press: () => navigation.navigate('ParentProgress', { childId: child?.id }) },
    { icon: 'school' as const, label: t('Class & teachers'), press: () => navigation.navigate('ParentClass', { childId: child?.id }) },
    { icon: 'book' as const, label: t('Notes', { ctx: 'study notes from teachers' }), press: () => navigation.navigate('ParentNotes', { childId: child?.id }) },
    { icon: 'pdf' as const, label: t('Report card'), press: openReport, busy: reportBusy },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      {/* ── Hero ──────────────────────────────────────────────────── */}
      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520', '#52202E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={260} /></View>
        <SafeAreaView edges={['top']}>
          <Text style={styles.heading}>{t('My Child')}</Text>

          <Entrance index={0} style={styles.heroProfile}>
            <Avatar uri={child?.avatar} name={child?.name} style={styles.childAvatar} textStyle={styles.childAvatarTxt} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.childName} numberOfLines={1}>{child?.name ?? t('My Child')}</Text>
              <Text style={styles.childMeta} numberOfLines={1}>{child?.meta ?? '—'}</Text>
            </View>
          </Entrance>

          <Entrance index={1} style={styles.statStrip}>
            <Shimmer />
            <View style={styles.statItem}>
              <AnimatedCounter value={`${child?.avg ?? 0}%`} style={styles.statVal} />
              <Text style={styles.statLbl}>{t('Avg score', { ctx: 'short label under the score ring' })}</Text>
            </View>
            <View style={styles.statSep} />
            <View style={styles.statItem}>
              <AnimatedCounter value={`${child?.attendance ?? 0}%`} style={styles.statVal} />
              <Text style={styles.statLbl}>{t('Present', { ctx: 'attendance mark, percentage of days present' })}</Text>
            </View>
            <View style={styles.statSep} />
            <View style={styles.statItem}>
              <AnimatedCounter value={child?.pendingAssignments ?? 0} style={styles.statVal} />
              <Text style={styles.statLbl}>{t('Pending', { ctx: 'assignments waiting to be done' })}</Text>
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      {/* ── Body sheet ────────────────────────────────────────────── */}
      {loading ? (
        <View style={styles.sheet}><LoadingState /></View>
      ) : noChild ? (
        <View style={styles.sheet}>
          <EmptyState icon="child" title={t('No child linked')} sub={t('Once your child is linked, their snapshot appears here.')} />
        </View>
      ) : error ? (
        <View style={styles.sheet}><ErrorState message={error} onRetry={onRefresh} /></View>
      ) : child ? (
        <ScrollView style={styles.sheet} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Performance overview */}
          <Entrance index={0} style={styles.overviewCard}>
            <CircularProgress size={88} strokeWidth={9} progress={child.avg}>
              <View style={styles.ringCenter}>
                <AnimatedCounter value={`${child.avg}%`} style={styles.ringPct} />
                <Text style={styles.ringLbl}>{t('Overall', { ctx: 'label under the overall score ring' })}</Text>
              </View>
            </CircularProgress>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={styles.tagRow}>
                <View style={[styles.tagIcon, { backgroundColor: Colors.successLight }]}><Icon name="star" size={13} color={Colors.success} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tagLabel}>{t('Strongest', { ctx: 'the child\'s best subject' })}</Text>
                  <Text style={styles.tagValue}>{strongest ? `${strongest.name} · ${strongest.pct}%` : '—'}</Text>
                </View>
              </View>
              <View style={styles.tagRow}>
                <View style={[styles.tagIcon, { backgroundColor: Colors.warningLight }]}><Icon name="warning" size={13} color={Colors.warning} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tagLabel}>{t('Needs focus', { ctx: 'the subject the child should work on' })}</Text>
                  <Text style={styles.tagValue}>{weakest ? `${weakest.name} · ${weakest.pct}%` : '—'}</Text>
                </View>
              </View>
            </View>
          </Entrance>

          <Entrance index={1} style={styles.linkRow}>
            {links.map(l => (
              <PressableScale key={l.label} style={styles.linkTile} onPress={l.press} disabled={l.busy} accessibilityRole="button" accessibilityLabel={l.label}>
                <View style={styles.linkIcon}>
                  {l.busy ? <ActivityIndicator size="small" color={Colors.primaryDark} /> : <Icon name={l.icon} size={18} color={Colors.primaryDark} />}
                </View>
                <Text style={styles.linkLbl} numberOfLines={2}>{l.label}</Text>
              </PressableScale>
            ))}
          </Entrance>

          {/* Subjects */}
          <Entrance index={1}><Text style={styles.sectionTitle}>{t('Subject mastery')}</Text></Entrance>
          {child.subjects.length === 0 ? (
            <Entrance index={2}>
              <EmptyState icon="chart" title={t('No test data yet')} sub={t('Subject mastery appears once your child takes tests.')} />
            </Entrance>
          ) : (
            child.subjects.map((s, i) => (
              <Entrance key={s.subjectId} index={2 + i}>
                <PressableScale style={styles.subjectCard} onPress={() => navigation.navigate('PReports')}>
                  <View style={styles.subjectIcon}><Icon name={subjectIconName(s.name)} size={20} color={Colors.primaryDark} /></View>
                  <View style={styles.subjectBody}>
                    <View style={styles.subjectTop}>
                      <Text style={styles.subjectName}>{s.name}</Text>
                      <View style={[styles.trendChip, { backgroundColor: Colors.bg2 }]}>
                        <Text style={[styles.trendTxt, { color: RATING_COLOR[s.rating] }]}>{ratingLabel(t, s.rating)}</Text>
                      </View>
                    </View>
                    <View style={styles.subjectBarRow}>
                      <ProgressBar value={s.pct} variant={RATING_VARIANT[s.rating]} height={6} style={styles.subjectTrack} />
                      <Text style={styles.subjectPct}>{s.pct}%</Text>
                    </View>
                  </View>
                </PressableScale>
              </Entrance>
            ))
          )}

          {/* Recent activity */}
          <Entrance index={8}><Text style={[styles.sectionTitle, { marginTop: 4 }]}>{t('Recent activity')}</Text></Entrance>
          {child.activity.length === 0 ? (
            <Entrance index={9}>
              <EmptyState icon="clock" title={t('No recent activity')} sub={t('Lessons and tests will show up here.')} />
            </Entrance>
          ) : (
            <Entrance index={9} style={styles.timelineCard}>
              {child.activity.map((a, i) => (
                <View key={i} style={[styles.activityRow, i < child.activity.length - 1 && styles.activityDivider]}>
                  <View style={[styles.activityIcon, { backgroundColor: '#FDF4E8' }]}><Icon name="book" size={16} color={Colors.primaryDark} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.activityTitle} numberOfLines={1}>{a.title}</Text>
                    <Text style={styles.activityMeta}>{a.meta}</Text>
                  </View>
                </View>
              ))}
            </Entrance>
          )}
        </ScrollView>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },

  hero: { paddingHorizontal: 16, paddingBottom: 30, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -80, right: -50, opacity: 0.8 },
  heading: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, paddingTop: 6, marginBottom: 16 },

  heroProfile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  childAvatar: { width: 60, height: 60, borderRadius: 19, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  childAvatarTxt: { fontSize: 24, fontWeight: '900', color: Colors.brand },
  childName: { fontSize: 19, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.3 },
  childMeta: { fontSize: 12, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 3 },

  statStrip: { flexDirection: 'row', alignItems: 'center', marginTop: 18, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.2)', borderRadius: Radius.lg, paddingVertical: 14, overflow: 'hidden' },
  statItem: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 17, fontWeight: '900', color: '#F5E8D0' },
  statLbl: { fontSize: 9, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 3, letterSpacing: 0.3 },
  statSep: { width: 1, height: 28, backgroundColor: 'rgba(196,149,96,0.2)' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -18, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 32 },

  overviewCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 16, ...Shadow.md },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 18, fontWeight: '900', color: Colors.text, letterSpacing: -0.5 },
  ringLbl: { fontSize: 9, fontWeight: '700', color: Colors.text3, letterSpacing: 0.5, marginTop: 1 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tagIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tagLabel: { fontSize: 9.5, fontWeight: '700', color: Colors.text3, letterSpacing: 0.4 },
  tagValue: { fontSize: 13, fontWeight: '800', color: Colors.text, marginTop: 1 },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },

  linkRow: { flexDirection: 'row', gap: 10 },
  linkTile: { flex: 1, alignItems: 'center', gap: 7, paddingVertical: 14, paddingHorizontal: 6, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  linkIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  linkLbl: { fontSize: 11.5, fontWeight: '700', color: Colors.text, textAlign: 'center' },

  subjectCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  subjectIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  subjectBody: { flex: 1, gap: 8 },
  subjectTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  subjectName: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  trendChip: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: Radius.full },
  trendTxt: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  subjectBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subjectTrack: { flex: 1, height: 6, borderRadius: 3 },
  subjectPct: { fontSize: 12, fontWeight: '800', color: Colors.text2, width: 34, textAlign: 'right' },

  timelineCard: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 14, ...Shadow.sm },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  activityDivider: { borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  activityIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  activityTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  activityMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
});
