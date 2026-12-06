/**
 * Parent · Progress (2026-11-29, not in legacy): the selected child's learning summary,
 * as the web's child Progress tab: lessons, tests, 30-day attendance, coursework,
 * a 30-day activity chart and the latest tests and lessons.
 *
 * Live data: ParentApi.progress(studentId) (GET /parent/children/{id}/progress).
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors, Radius } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { TeacherScreen, kit, dateTimeLoc } from '../teacher/teacherKit';
import { useApi } from '../../hooks/useApi';
import { ParentApi } from '../../api';
import { useParentChild } from './ParentChildContext';
import { useT } from '../../i18n';

const pctOr = (n: number | null) => (n == null ? '—' : `${n}%`);
const tone = (p: number) => (p >= 75 ? Colors.success : p >= 50 ? Colors.warning : Colors.danger);

export const ParentProgressScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('parent');
  const { child, childId } = useParentChild();
  const id: number | null = route?.params?.childId ?? childId;

  const q = useApi(
    signal => (id == null ? Promise.reject(new Error(t('No child linked to this account.'))) : ParentApi.progress(id, signal)),
    [id],
  );
  const p = q.data;
  const peak = Math.max(1, ...(p?.activity ?? []).map(d => d.lessons + d.tests));

  const tiles = p
    ? [
        { label: t('Lessons completed'), value: String(p.lessons.completed), sub: t('{n} in progress', { n: p.lessons.inProgress }) },
        { label: t('Test average'), value: pctOr(p.tests.avgPercent), sub: t('{n} tests taken', { n: p.tests.attempts }) },
        { label: t('Attendance (30 days)'), value: p.attendance.marked ? `${p.attendance.percent}%` : '—', sub: t('{n} days marked', { n: p.attendance.marked }) },
        { label: t('Assignments submitted'), value: `${p.assignments.submitted}/${p.assignments.assigned}`, sub: t('{n} missing', { n: p.assignments.missing }) },
      ]
    : [];

  return (
    <TeacherScreen title={t('Progress', { ctx: 'screen title: child\'s learning progress' })} subtitle={child?.name} onBack={() => navigation.goBack()}>
      {q.loading && !p ? (
        <LoadingState />
      ) : q.error && !p ? (
        <ErrorState message={q.error} onRetry={q.refetch} />
      ) : !p ? (
        <EmptyState icon="chart" title={t('Nothing to show yet')} sub={t('Progress appears once your child opens a lesson or takes a test.')} />
      ) : (
        <ScrollView
          contentContainerStyle={kit.scroll}
          refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refetch} tintColor={Colors.primary} />}
        >
          <View style={styles.grid}>
            {tiles.map(s => (
              <View key={s.label} style={[kit.card, styles.tile]}>
                <Text style={styles.tileLbl}>{s.label}</Text>
                <Text style={styles.tileVal}>{s.value}</Text>
                <Text style={kit.muted}>{s.sub}</Text>
              </View>
            ))}
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Last 30 days')}</Text>
            <Text style={kit.muted}>{t('Lessons completed and tests taken each day')}</Text>
            {/* not in legacy (2026-12-06): say so instead of an empty chart */}
            {p.activity.every(d => d.lessons + d.tests === 0) ? <Text style={kit.muted}>{t('No activity in the last 30 days.')}</Text> : null}
            <View style={styles.chart} accessible accessibilityLabel={t('Activity over the last 30 days')}>
              {p.activity.map(d => (
                <View key={d.date} style={styles.col}>
                  <View style={[styles.bar, { height: `${(d.tests / peak) * 100}%`, backgroundColor: Colors.warning }]} />
                  <View style={[styles.bar, { height: `${(d.lessons / peak) * 100}%`, backgroundColor: Colors.primary }]} />
                </View>
              ))}
            </View>
            <View style={styles.legend}>
              <View style={[styles.dot, { backgroundColor: Colors.primary }]} /><Text style={kit.muted}>{t('Lessons')}</Text>
              <View style={[styles.dot, { backgroundColor: Colors.warning }]} /><Text style={kit.muted}>{t('Tests')}</Text>
            </View>
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Latest test results')}</Text>
            {p.recentTests.length === 0 ? (
              <Text style={[kit.muted, styles.gap]}>{t('No tests taken yet.')}</Text>
            ) : p.recentTests.map(r => (
              <View key={r.id} style={styles.row}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{r.title}</Text>
                  <Text style={kit.muted} numberOfLines={1}>{[r.subject, dateTimeLoc(r.submittedAt, locale)].filter(Boolean).join(' · ')}</Text>
                </View>
                <Text style={[styles.pill, { color: tone(r.percent) }]}>{r.percent}%</Text>
              </View>
            ))}
          </View>

          <View style={kit.card}>
            <Text style={kit.sectionTitle}>{t('Recent lessons')}</Text>
            {p.recentLessons.length === 0 ? (
              <Text style={[kit.muted, styles.gap]}>{t('No lessons opened yet.')}</Text>
            ) : p.recentLessons.map(l => (
              <View key={l.id} style={styles.row}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{l.title}</Text>
                  <Text style={kit.muted} numberOfLines={1}>{dateTimeLoc(l.at, locale)}</Text>
                </View>
                <Text style={styles.pill}>{l.status === 'completed' ? t('Completed', { ctx: 'lesson status' }) : `${l.progress}%`}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', gap: 2 },
  tileLbl: { fontSize: 11, fontWeight: '700', color: Colors.text3 },
  tileVal: { fontSize: 22, fontWeight: '900', color: Colors.text },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 90, gap: 2, marginTop: 12 },
  col: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, marginLeft: 4 },
  gap: { marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  pill: { fontSize: 12, fontWeight: '800', color: Colors.text2, backgroundColor: Colors.bg2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radius.full, overflow: 'hidden' },
});
