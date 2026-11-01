/**
 * Teacher · Quiz analytics — headline stats and the submitted attempts for one
 * quiz. Wired to GET /teacher/quizzes/{id}/analytics via
 * TeacherApi.quizAnalytics(). Route params: { quizId: number; title?: string }.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors, Radius } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { CircularProgress } from '../../components/common/CircularProgress';
import { useApi } from '../../hooks/useApi';
import { TeacherApi } from '../../api';
import { useT } from '../../i18n';
import { TeacherScreen, kit } from './teacherKit';

export const TeacherQuizAnalyticsScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t } = useT('teacher');
  const quizId: number = route.params.quizId;
  const { data, loading, error, refetch, refreshing } = useApi(signal => TeacherApi.quizAnalytics(quizId, signal), [quizId]);

  const tiles = data
    ? [
        { label: t('Attempts'), value: String(data.stats.attempts) },
        { label: t('Pass rate'), value: `${data.stats.passRate}%` },
        { label: t('Highest', { ctx: 'highest quiz score' }), value: String(data.stats.highest) },
        { label: t('Lowest', { ctx: 'lowest quiz score' }), value: String(data.stats.lowest) },
      ]
    : [];

  return (
    <TeacherScreen
      title={data?.quiz.title ?? route.params.title ?? t('Quiz analytics')}
      subtitle={data ? [data.quiz.subject, data.quiz.chapter, t('pass mark {pass}/{total}', { pass: data.quiz.passMarks, total: data.quiz.totalMarks })].filter(Boolean).join(' · ') || undefined : undefined}
      onBack={() => navigation.goBack()}
    >
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data ? (
        <ScrollView
          contentContainerStyle={kit.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          <View style={[kit.card, styles.hero]}>
            <CircularProgress size={92} strokeWidth={9} progress={data.stats.avgPercent}>
              <View style={{ alignItems: 'center' }}>
                <Text style={styles.ringPct}>{data.stats.avgPercent}%</Text>
                <Text style={styles.ringLbl}>{t('Average')}</Text>
              </View>
            </CircularProgress>
            <View style={styles.tiles}>
              {tiles.map(tile => (
                <View key={tile.label} style={styles.tile}>
                  <Text style={styles.tileVal}>{tile.value}</Text>
                  <Text style={styles.tileLbl}>{tile.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <Text style={kit.sectionTitle}>{t('Attempts')}</Text>
          {data.attempts.length === 0 ? (
            <EmptyState icon="chart" title={t('No attempts yet')} sub={t('Submitted attempts will appear here.')} />
          ) : (
            data.attempts.map(a => (
              <View key={a.id} style={[kit.card, styles.attempt]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={1}>{a.student ?? t('Student')}</Text>
                  <Text style={kit.muted}>{a.submittedAt}</Text>
                </View>
                <Text style={styles.score}>{a.score}/{a.total}</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.pct, { color: a.passed ? Colors.success : Colors.danger }]}>{a.percent}%</Text>
                  <Text style={[styles.result, { color: a.passed ? Colors.success : Colors.danger }]}>{a.passed ? t('Pass', { ctx: 'quiz result' }) : t('Fail', { ctx: 'quiz result' })}</Text>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      ) : null}
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringPct: { fontSize: 19, fontWeight: '900', color: Colors.text },
  ringLbl: { fontSize: 9, fontWeight: '700', color: Colors.text3 },
  tiles: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '47%', backgroundColor: Colors.bg2, borderRadius: Radius.md, paddingVertical: 8, alignItems: 'center' },
  tileVal: { fontSize: 16, fontWeight: '900', color: Colors.text },
  tileLbl: { fontSize: 10, color: Colors.text2, fontWeight: '600', marginTop: 2 },
  attempt: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  score: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  pct: { fontSize: 13, fontWeight: '900', width: 44, textAlign: 'right' },
  result: { fontSize: 10, fontWeight: '800', marginTop: 1 },
});
