/**
 * Teacher · Class report (not in legacy, 2026-11-29) — one class in depth, as the
 * web /teacher/reports/[id] page: 14-day attendance bars, students needing
 * attention, top performers, per-subject test averages and recent assignments.
 * Wired to GET /teacher/classes/{id}/insights via TeacherApi.classInsights().
 * Route params: { classId: number; title?: string }.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors } from '../../theme';
import { Chip } from '../../components/common/Chip';
import { ProgressBar } from '../../components/common/ProgressBar';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { TeacherApi } from '../../api';
import { useT } from '../../i18n';
import { TeacherScreen, kit, dateTimeLoc } from './teacherKit';

const pct = (v: number | null) => (v == null ? '–' : `${v}%`);

export const TeacherClassReportScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('teacher');
  const classId: number = route.params.classId;
  const { data, loading, error, refetch, refreshing } = useApi(signal => TeacherApi.classInsights(classId, signal), [classId]);

  const students = data?.students ?? [];
  // The web report's thresholds: under 75% attendance or a 50% test average.
  const low = (s: (typeof students)[number]) => Math.min(s.attendance30dPercent ?? 100, s.avgTestPercent ?? 100);
  const worry = students
    .filter(s => (s.attendance30dPercent ?? 100) < 75 || (s.avgTestPercent ?? 100) < 50)
    .sort((a, b) => low(a) - low(b))
    .slice(0, 8);
  const top = students
    .filter(s => s.avgTestPercent != null)
    .sort((a, b) => (b.avgTestPercent ?? 0) - (a.avgTestPercent ?? 0))
    .slice(0, 5);
  const open = (s: { id: number; name: string }) => navigation.navigate('TeacherStudentDetail', { studentId: s.id, name: s.name });

  return (
    <TeacherScreen title={route.params.title ?? t('Class report')} subtitle={t('Class report')} onBack={() => navigation.goBack()}>
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data ? (
        <ScrollView contentContainerStyle={kit.scroll} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}>
          <View style={styles.tiles}>
            <Tile value={String(students.length)} label={t('Students', { ctx: 'number of students tile' })} />
            <Tile value={pct(data.attendance14dPercent)} label={t('Attendance')} />
            <Tile value={pct(data.avgTestPercent)} label={t('Test average')} />
            <Tile value={pct(data.assignments.submissionPercent)} label={t('Hand-in rate')} />
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Attendance, last 14 days')}</Text>
            <View style={styles.bars}>
              {data.attendance14d.map(d => (
                <View key={d.date} style={styles.barCol} accessibilityLabel={`${d.date}: ${d.percent == null ? t('Not marked') : `${d.percent}%`}`}>
                  <Text style={styles.barVal}>{d.percent ?? ''}</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.bar, {
                      height: `${d.percent == null ? 4 : Math.max(4, d.percent)}%`,
                      backgroundColor: d.percent == null ? Colors.border2 : d.percent >= 75 ? Colors.primaryDark : Colors.warning,
                    }]} />
                  </View>
                  <Text style={styles.barDay}>{Number(d.date.slice(8, 10))}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Needs attention')}</Text>
            <Text style={kit.muted}>{t('Under 75% attendance or a 50% test average')}</Text>
            {worry.length === 0 ? (
              <Text style={[kit.muted, styles.gap]}>{t('No one needs attention.')}</Text>
            ) : worry.map(s => (
              <PressableScale key={s.id} style={styles.line} onPress={() => open(s)}>
                <Text style={styles.lineName} numberOfLines={1}>{s.name}</Text>
                <Chip small label={t('Att. {pct}', { pct: pct(s.attendance30dPercent) })} variant="gray" />
                <Chip small label={t('Tests {pct}', { pct: pct(s.avgTestPercent) })} variant="gray" />
              </PressableScale>
            ))}
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Top performers')}</Text>
            {top.length === 0 ? (
              <Text style={[kit.muted, styles.gap]}>{t('No test results yet.')}</Text>
            ) : top.map((s, i) => (
              <PressableScale key={s.id} style={styles.line} onPress={() => open(s)}>
                <Text style={styles.rank}>{i + 1}</Text>
                <Text style={styles.lineName} numberOfLines={1}>{s.name}</Text>
                <Text style={styles.lineVal}>{pct(s.avgTestPercent)}</Text>
              </PressableScale>
            ))}
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Subjects')}</Text>
            {data.subjects.length === 0 ? (
              <Text style={[kit.muted, styles.gap]}>{t('No subjects linked.')}</Text>
            ) : data.subjects.map(s => (
              <View key={s.id} style={styles.subject}>
                <View style={styles.subjectTop}>
                  <Text style={styles.lineName} numberOfLines={1}>{s.name}</Text>
                  <Text style={kit.muted}>{s.avgTestPercent == null ? t('No tests taken') : `${s.avgTestPercent}%`}</Text>
                </View>
                {s.avgTestPercent != null && <ProgressBar value={s.avgTestPercent} height={6} color={s.color ?? undefined} />}
                <Text style={kit.muted}>{[s.teacher ?? t('No teacher'), t('{n} attempts', { n: s.testAttempts })].join(' · ')}</Text>
              </View>
            ))}
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Recent assignments')}</Text>
            <Text style={kit.muted}>{t('{n} published · {overdue} past due', { n: data.assignments.published, overdue: data.assignments.overdue })}</Text>
            {data.assignments.recent.length === 0 ? (
              <Text style={[kit.muted, styles.gap]}>{t('No assignments yet.')}</Text>
            ) : data.assignments.recent.map(a => (
              <PressableScale key={a.id} style={styles.line} onPress={() => navigation.navigate('TeacherAssignmentDetail', { assignmentId: a.id, title: a.title })}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.lineName} numberOfLines={1}>{a.title}</Text>
                  <Text style={kit.muted} numberOfLines={1}>
                    {[a.subject, a.dueDate ? t('Due {date}', { date: dateTimeLoc(a.dueDate, locale) }) : t('No due date')].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text style={kit.muted}>{t('{n}/{total} in', { n: a.submitted, total: students.length })}</Text>
                <Chip
                  small
                  label={!a.published ? t('Draft') : !a.submitted ? t('No hand-ins') : a.submitted > a.graded ? t('{n} to grade', { n: a.submitted - a.graded }) : t('All graded')}
                  variant={!a.published || !a.submitted ? 'gray' : a.submitted > a.graded ? 'warning' : 'success'}
                />
              </PressableScale>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </TeacherScreen>
  );
};

const Tile: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <View style={[kit.card, styles.tile]}>
    <Text style={styles.tileVal}>{value}</Text>
    <Text style={styles.tileLbl} numberOfLines={1}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, flexBasis: '45%', alignItems: 'center', paddingVertical: 12 },
  tileVal: { fontSize: 18, fontWeight: '900', color: Colors.text },
  tileLbl: { fontSize: 10.5, fontWeight: '700', color: Colors.text3, marginTop: 2 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 130, marginTop: 12 },
  barCol: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barVal: { fontSize: 8.5, color: Colors.text3 },
  barDay: { fontSize: 9, color: Colors.text3 },
  gap: { marginTop: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border2, marginTop: 6 },
  lineName: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.text },
  lineVal: { fontSize: 13, fontWeight: '800', color: Colors.text2 },
  rank: { width: 18, textAlign: 'center', fontSize: 12.5, fontWeight: '800', color: Colors.text3 },
  subject: { gap: 5, marginTop: 12 },
  subjectTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
