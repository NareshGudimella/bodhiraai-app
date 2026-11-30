/**
 * Parent · Reports — per-subject test results ("Tests" in the UI since 2026-11-29) and lesson progress. Premium hero
 * with the overall-average ring.
 *
 * Live data: ParentApi.performance(studentId). The student id comes from a
 * `childId` route param when present, else the child selected in the profile switcher
 * (ParentChildContext).
 *
 * Shows the API's own numbers: rating (strong / fair / weak), quiz attempts, highest
 * score and per-subject lesson progress. No letter grades: the backend has none.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { CircularProgress } from '../../components/common/CircularProgress';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { Icon } from '../../components/common/Icon';
import { useApi } from '../../hooks/useApi';
import { ParentApi, type ParentRating } from '../../api';
import { ProgressBar } from '../../components/common/ProgressBar';
import { useParentChild } from './ParentChildContext';
import { subjectIconName } from '../../utils/ui';
import { useT } from '../../i18n';

const RATING: Record<ParentRating, { color: string; tint: string; variant: 'success' | 'warning' | 'danger' }> = {
  strong: { color: Colors.success, tint: Colors.successLight, variant: 'success' },
  fair: { color: Colors.warning, tint: Colors.warningLight, variant: 'warning' },
  weak: { color: Colors.danger, tint: Colors.dangerLight, variant: 'danger' },
};

const ratingLabel = (t: ReturnType<typeof useT>['t'], r: ParentRating): string =>
  r === 'strong' ? t('Strong', { ctx: 'subject performance rating' }) : r === 'fair' ? t('Fair', { ctx: 'subject performance rating' }) : t('Weak', { ctx: 'subject performance rating' });

const heroSub = (t: ReturnType<typeof useT>['t'], s: number, q: number): string => {
  if (s === 1) return q === 1 ? t('Average test score across {s} subject and {q} test.', { s, q }) : t('Average test score across {s} subject and {q} tests.', { s, q });
  return q === 1 ? t('Average test score across {s} subjects and {q} test.', { s, q }) : t('Average test score across {s} subjects and {q} tests.', { s, q });
};

export const ParentReportsScreen: React.FC<{ navigation: any; route?: any }> = ({ route }) => {
  const { t } = useT('parent');
  const paramId: number | undefined = route?.params?.childId;
  const { home, childId } = useParentChild();
  const resolvedId = paramId ?? childId;

  const perf = useApi(
    signal => {
      if (resolvedId == null) return Promise.reject(new Error(t('No child linked to this account.')));
      return ParentApi.performance(resolvedId, signal);
    },
    [resolvedId],
  );

  const loading = (home.loading && !home.data) || (resolvedId != null && perf.loading && !perf.data);
  const error = home.error ?? (resolvedId != null ? perf.error : null);
  const noChild = !home.loading && resolvedId == null;
  const data = perf.data;
  const overall = data?.overallAvg ?? 0;

  const onRefresh = () => { home.refetch(); perf.refetch(); };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <Text style={styles.heading}>{t('Reports')}</Text>
          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            <CircularProgress size={104} strokeWidth={10} progress={overall} trackColor="rgba(245,232,208,0.14)">
              <View style={styles.ringCenter}>
                <AnimatedCounter value={`${overall}%`} style={styles.ringPct} />
                <Text style={styles.ringLbl}>{t('Average', { ctx: 'label under the average score ring' })}</Text>
              </View>
            </CircularProgress>
            <View style={styles.heroInfo}>
              <Text style={styles.heroInfoTitle}>{t('Overall average')}</Text>
              <Text style={styles.heroInfoSub}>{data ? heroSub(t, data.subjects.length, data.quizzesTotal) : t('Average test score across all subjects.')}</Text>
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      {loading ? (
        <View style={styles.sheet}><LoadingState /></View>
      ) : noChild ? (
        <View style={styles.sheet}>
          <EmptyState icon="child" title={t('No child linked')} sub={t('Once your child is linked, their reports appear here.')} />
        </View>
      ) : error ? (
        <View style={styles.sheet}><ErrorState message={error} onRetry={onRefresh} /></View>
      ) : data ? (
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={perf.refreshing || home.refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {/* Subjects: the API's rating, attempts and highest score */}
          <Entrance index={0}><Text style={styles.sectionTitle}>{t('Subjects')}</Text></Entrance>
          {data.subjects.length === 0 ? (
            <Entrance index={1}>
              <EmptyState icon="clipboard" title={t('No test results yet')} sub={t('Subject results appear once your child takes tests.')} />
            </Entrance>
          ) : (
            <Entrance index={1} style={styles.gradesCard}>
              {data.subjects.map((g, i) => {
                const r = RATING[g.rating];
                return (
                  <View key={g.subjectId} style={[styles.gradeRow, i < data.subjects.length - 1 && styles.gradeDivider]}>
                    <View style={styles.gradeIcon}><Icon name={subjectIconName(g.name)} size={18} color={Colors.primaryDark} /></View>
                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={styles.gradeTop}>
                        <Text style={styles.gradeName} numberOfLines={1}>{g.name}</Text>
                        <Text style={styles.gradePct}>{g.pct}%</Text>
                        <View style={[styles.gradeBadge, { backgroundColor: r.tint }]}>
                          <Text style={[styles.gradeBadgeTxt, { color: r.color }]}>{ratingLabel(t, g.rating)}</Text>
                        </View>
                      </View>
                      <ProgressBar value={g.pct} variant={r.variant} height={5} />
                      <Text style={styles.gradeMeta}>
                        {g.attempts === 1
                          ? t('{n} attempt · highest score {score}', { n: g.attempts, score: g.highest })
                          : t('{n} attempts · highest score {score}', { n: g.attempts, score: g.highest })}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </Entrance>
          )}

          {/* Lesson progress per subject */}
          {data.progress.length > 0 && (
            <>
              <Entrance index={2}><Text style={[styles.sectionTitle, { marginTop: 4 }]}>{t('Lesson progress')}</Text></Entrance>
              <Entrance index={3} style={styles.gradesCard}>
                {data.progress.map((p, i) => (
                  <View key={p.subject} style={[styles.progRow, i < data.progress.length - 1 && styles.gradeDivider]}>
                    <View style={styles.gradeTop}>
                      <Text style={styles.gradeName} numberOfLines={1}>{p.subject}</Text>
                      <Text style={styles.gradePct}>{t('{done}/{total} done', { done: p.completed, total: p.started })}</Text>
                    </View>
                    <ProgressBar
                      value={p.started > 0 ? Math.round((p.completed / p.started) * 100) : 0}
                      variant={p.started > 0 && p.completed === p.started ? 'success' : 'primary'}
                      height={5}
                    />
                  </View>
                ))}
              </Entrance>
            </>
          )}
        </ScrollView>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },

  hero: { paddingHorizontal: 16, paddingBottom: 30, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  heading: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, paddingTop: 6 },
  heroCard: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)', borderRadius: Radius.xl, padding: 16, overflow: 'hidden' },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 21, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.6 },
  ringLbl: { fontSize: 9, fontWeight: '700', color: 'rgba(245,232,208,0.6)', letterSpacing: 0.5, marginTop: 1 },
  heroInfo: { flex: 1 },
  heroInfoTitle: { fontSize: 13, fontWeight: '800', color: '#F5E8D0' },
  heroInfoSub: { fontSize: 11, color: 'rgba(245,232,208,0.7)', lineHeight: 16, marginTop: 4 },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -18, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 32 },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },

  gradesCard: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 14, ...Shadow.sm },
  gradeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  gradeTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gradeMeta: { fontSize: 11, color: Colors.text3 },
  progRow: { gap: 8, paddingVertical: 13 },
  gradeDivider: { borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  gradeIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  gradeName: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.text },
  gradePct: { fontSize: 13, fontWeight: '800', color: Colors.text2 },
  gradeBadge: { paddingHorizontal: 9, height: 22, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  gradeBadgeTxt: { fontSize: 10.5, fontWeight: '900' },
});
