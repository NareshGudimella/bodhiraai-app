/**
 * Teacher · Reports — class analytics, all from the API: the hero ring, headline
 * stats and recent submissions come from GET /teacher/home (TeacherApi.home());
 * the class list comes from GET /teacher/overview and opens a class report
 * (2026-11-29); the test results list comes from GET /teacher/tests
 * (TeacherApi.quizzes()) and opens per-test analytics. There is no endpoint for
 * submissions-by-day or topic mastery, so those sections are not shown.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { CircularProgress } from '../../components/common/CircularProgress';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { useApi } from '../../hooks/useApi';
import { TeacherApi } from '../../api';
import { useT } from '../../i18n';

export const TeacherReportsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('teacher');
  const home = useApi(signal => TeacherApi.home(signal), []);
  const quizzesReq = useApi(signal => TeacherApi.quizzes(signal), []);
  const overviewReq = useApi(signal => TeacherApi.overview(signal), []);
  const data = home.data;
  const quizzes = quizzesReq.data ?? [];
  const recent = data?.recentSubmissions ?? [];
  const onRefresh = () => { home.refetch(); quizzesReq.refetch(); overviewReq.refetch(); };

  const stats = data?.stats;
  // Real percentage: present records today ÷ students in the teacher's classes.
  const overall = stats?.attendanceTodayPercent ?? 0;
  const classes = overviewReq.data ?? [];
  const pct = (v: number | null) => (v == null ? '–' : `${v}%`);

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
                <Text style={styles.ringLbl}>{t('Attendance')}</Text>
              </View>
            </CircularProgress>
            <View style={styles.heroInfo}>
              <Text style={styles.heroInfoTitle}>{t('All classes · today')}</Text>
              <Text style={styles.heroInfoSub}>
                {stats
                  ? (stats.classes === 1
                      ? t('{students} students across {n} class.', { students: stats.students, n: stats.classes })
                      : t('{students} students across {n} classes.', { students: stats.students, n: stats.classes })) +
                    ' ' +
                    (stats.pending === 1
                      ? t('{n} submission pending review.', { n: stats.pending })
                      : t('{n} submissions pending review.', { n: stats.pending }))
                  : t('Loading class performance…')}
              </Text>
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
          refreshControl={<RefreshControl refreshing={home.refreshing || quizzesReq.refreshing || overviewReq.refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {/* Class reports (GET /teacher/overview, 2026-11-29): a row opens the class report. */}
          <Entrance index={1} style={styles.card}>
            <Text style={styles.cardTitle}>{t('Class reports')}</Text>
            {overviewReq.loading && !overviewReq.data ? (
              <LoadingState />
            ) : overviewReq.error && !overviewReq.data ? (
              <ErrorState message={overviewReq.error} onRetry={overviewReq.refetch} />
            ) : classes.length === 0 ? (
              <EmptyState icon="library" title={t('No classes')} sub={t('Classes assigned to you will appear here.')} />
            ) : (
              classes.map((c, i) => (
                <PressableScale
                  key={c.id}
                  style={[styles.classRow, i < classes.length - 1 && styles.divider]}
                  onPress={() => navigation.navigate('TeacherClassReport', { classId: c.id, title: c.label })}
                >
                  <View style={styles.classTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.className} numberOfLines={1}>{c.label}</Text>
                      <Text style={styles.subMeta} numberOfLines={2}>
                        {[
                          t('{n} students', { n: c.studentsCount }),
                          t('Attendance {pct}', { pct: pct(c.attendance30dPercent) }),
                          t('Tests {pct}', { pct: pct(c.avgTestPercent) }),
                          t('{n} open', { n: c.openAssignments }),
                        ].join(' · ')}
                      </Text>
                    </View>
                    <Text style={[styles.classPct, c.pendingGrading > 0 && { color: Colors.warning }]}>{t('{n} to grade', { n: c.pendingGrading })} ›</Text>
                  </View>
                </PressableScale>
              ))
            )}
          </Entrance>

          {/* Test results (live) */}
          <Entrance index={2} style={styles.card}>
            <Text style={styles.cardTitle}>{t('Test results')}</Text>
            {quizzesReq.loading && !quizzesReq.data ? (
              <LoadingState />
            ) : quizzesReq.error && !quizzesReq.data ? (
              <ErrorState message={quizzesReq.error} onRetry={quizzesReq.refetch} />
            ) : quizzes.length === 0 ? (
              <EmptyState icon="chart" title={t('No tests yet')} sub={t('Tests you create on the web appear here with their results.')} />
            ) : (
              quizzes.map((q, i) => (
                <PressableScale
                  key={q.id}
                  style={[styles.classRow, i < quizzes.length - 1 && styles.divider]}
                  onPress={() => navigation.navigate('TeacherQuizAnalytics', { quizId: q.id, title: q.title })}
                >
                  <View style={styles.classTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.className} numberOfLines={1}>{q.title}</Text>
                      <Text style={styles.subMeta} numberOfLines={1}>{[q.subject, q.questionsCount === 1 ? t('{n} question', { n: q.questionsCount }) : t('{n} questions', { n: q.questionsCount })].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <Text style={styles.classPct}>{q.attemptsCount === 1 ? t('{n} attempt', { n: q.attemptsCount }) : t('{n} attempts', { n: q.attemptsCount })} ›</Text>
                  </View>
                </PressableScale>
              ))
            )}
          </Entrance>

          {/* Recent submissions (live) */}
          {recent.length > 0 && (
            <Entrance index={3} style={styles.card}>
              <Text style={styles.cardTitle}>{t('Recent submissions')}</Text>
              {recent.map((r, i) => (
                <View key={r.id} style={[styles.classRow, i < recent.length - 1 && styles.divider]}>
                  <View style={styles.classTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.className} numberOfLines={1}>{r.assignmentTitle}</Text>
                      <Text style={styles.subMeta} numberOfLines={1}>{r.student} · {r.className}</Text>
                    </View>
                    <Text style={[styles.classPct, { color: r.graded ? Colors.success : Colors.warning }]}>{r.graded ? t('Graded', { ctx: 'submission status: marks given' }) : t('To grade', { ctx: 'submission waiting for the teacher to mark it' })}</Text>
                  </View>
                </View>
              ))}
            </Entrance>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 28, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  heading: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, paddingTop: 6 },
  heroCard: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)', borderRadius: Radius.xl, padding: 16, overflow: 'hidden' },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 21, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.6 },
  ringLbl: { fontSize: 9, fontWeight: '700', color: 'rgba(245,232,208,0.6)', marginTop: 1 },
  heroInfo: { flex: 1 },
  heroInfoTitle: { fontSize: 13, fontWeight: '800', color: '#F5E8D0' },
  heroInfoSub: { fontSize: 11, color: 'rgba(245,232,208,0.7)', lineHeight: 16, marginTop: 4 },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -16, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 32 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 16, ...Shadow.sm },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.text, marginBottom: 12 },
  totalChip: { backgroundColor: Colors.primaryLight, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.full, marginBottom: 12 },
  totalChipTxt: { fontSize: 11, fontWeight: '800', color: Colors.primaryDark },

  classRow: { paddingVertical: 11 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  classTop: { flexDirection: 'row', justifyContent: 'space-between' },
  className: { fontSize: 13, fontWeight: '700', color: Colors.text },
  classPct: { fontSize: 13, fontWeight: '800', color: Colors.text2 },
  subMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
});
