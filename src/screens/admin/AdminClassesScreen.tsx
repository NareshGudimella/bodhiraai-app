/**
 * School Admin · Classes: every class in the school with its class teacher,
 * headcount and subject count. Grade filter chips, add-class and subjects CTAs.
 * Wired to GET /admin/classes.
 * (2026-11-29) Grouped by grade, with each class's overview from the API
 * (30-day attendance, today's register, quiz average, open coursework).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { ProgressBar } from '../../components/common/ProgressBar';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { AdminApi, type ApiAdminClass } from '../../api/endpoints/admin';
import { useT } from '../../i18n';

export const AdminClassesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('admin');
  /** Selected grade; null = all grades. */
  const [grade, setGrade] = useState<string | null>(null);
  const classesApi = useApi(signal => AdminApi.classes(signal), []);
  const { refetch } = classesApi;

  // Refresh after returning from class detail / add class.
  useEffect(() => navigation.addListener('focus', () => refetch()), [navigation, refetch]);

  const all: ApiAdminClass[] = useMemo(() => classesApi.data ?? [], [classesApi.data]);

  const grades = useMemo(() => Array.from(new Set(all.map(c => c.grade))), [all]);
  const list = all.filter(c => grade === null || c.grade === grade);
  // (2026-11-29) One group per grade, in the API's order.
  const groups = Array.from(new Set(list.map(c => c.grade))).map(g => ({ grade: g, classes: list.filter(c => c.grade === g) }));
  const overview = (c: ApiAdminClass) =>
    [
      c.attendance_30d_percent != null ? t('Attendance {pct}%', { pct: c.attendance_30d_percent }) : null,
      c.marked_today === false ? t('Not marked today') : null,
      c.avg_quiz_percent != null ? t('Quiz avg {pct}%', { pct: c.avg_quiz_percent }) : null,
      c.open_assignments ? t('{n} open assignments', { n: c.open_assignments }) : null,
      c.pending_grading ? t('{n} to grade', { n: c.pending_grading }) : null,
      c.subjects_without_teacher ? t('{n} subjects without a teacher', { n: c.subjects_without_teacher }) : null,
    ].filter(Boolean).join(' · ');
  const chips: Array<{ value: string | null; label: string }> = [
    { value: null, label: t('All', { ctx: 'filter: every grade' }) },
    ...grades.map(g => ({ value: g, label: t('Grade {grade}', { grade: g }) })),
  ];

  const totalStudents = all.reduce((sum, c) => sum + (c.students_count ?? 0), 0);
  const totalSubjects = all.reduce((sum, c) => sum + (c.subjects_count ?? 0), 0);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <Text style={styles.heading}>{t('Classes')}</Text>
          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            <View style={styles.heroStat}><AnimatedCounter value={all.length.toLocaleString(locale)} style={styles.heroStatVal} /><Text style={styles.heroStatLbl}>{t('Classes')}</Text></View>
            <View style={styles.statSep} />
            <View style={styles.heroStat}><AnimatedCounter value={totalStudents.toLocaleString(locale)} style={styles.heroStatVal} /><Text style={styles.heroStatLbl}>{t('Students')}</Text></View>
            <View style={styles.statSep} />
            <View style={styles.heroStat}><AnimatedCounter value={totalSubjects.toLocaleString(locale)} style={styles.heroStatVal} /><Text style={styles.heroStatLbl}>{t('Subject links')}</Text></View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={classesApi.refreshing} onRefresh={classesApi.refetch} tintColor={Colors.primary} />}
      >
        <Entrance index={0}>
          <Button label={t('Add class')} variant="primary" icon={<Icon name="school" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminClassForm')} />
          <Button label={t('Subjects')} variant="outline" icon={<Icon name="book" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminSubjects')} style={styles.mt10} />
        </Entrance>

        {grades.length > 1 && (
          <Entrance index={1}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {chips.map(c => {
                const active = c.value === grade;
                return (
                  <PressableScale key={c.value ?? 'all'} onPress={() => setGrade(c.value)} style={[styles.filterChip, active && styles.filterChipActive]}>
                    <Text style={[styles.filterTxt, active && styles.filterTxtActive]}>{c.label}</Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </Entrance>
        )}

        {classesApi.loading && !classesApi.data ? (
          <LoadingState />
        ) : classesApi.error && !classesApi.data ? (
          <ErrorState message={classesApi.error} onRetry={classesApi.refetch} />
        ) : list.length === 0 ? (
          <EmptyState icon="school" title={t('No classes yet')} sub={t('Classes you create will appear here.')} />
        ) : (
          groups.map(gr => (
            <React.Fragment key={gr.grade}>
            <Text style={styles.groupTitle}>{t('Grade {grade}', { grade: gr.grade })} · {gr.classes.length === 1 ? t('{n} class', { n: 1 }) : t('{n} classes', { n: gr.classes.length })}</Text>
            {gr.classes.map((c, i) => (
            <Entrance key={c.id} index={2 + i}>
              <PressableScale style={styles.classCard} onPress={() => navigation.navigate('AdminClassDetail', { classId: c.id })}>
                <View style={styles.classIcon}><Icon name="library" size={20} color={Colors.primaryDark} /></View>
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={styles.classTop}>
                    <Text style={styles.className}>{c.label}</Text>
                    <Text style={styles.classCountTxt}>{c.students_count === 1 ? t('{n} student', { n: c.students_count }) : t('{n} students', { n: c.students_count })}</Text>
                  </View>
                  <ProgressBar value={c.attendance_30d_percent ?? (c.subjects_count > 0 ? Math.min(c.subjects_count * 20, 100) : 0)} color={c.attendance_30d_percent != null ? Colors.success : Colors.warning} height={6} />
                  <Text style={styles.classMeta}>{[c.class_teacher ?? t('No class teacher'), c.subjects_count === 1 ? t('{n} subject', { n: c.subjects_count }) : t('{n} subjects', { n: c.subjects_count }), c.academic_year].filter(Boolean).join(' · ')}</Text>
                  {overview(c) ? <Text style={styles.classMeta}>{overview(c)}</Text> : null}
                </View>
              </PressableScale>
            </Entrance>
            ))}
            </React.Fragment>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 28, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  heading: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, paddingTop: 6 },
  heroCard: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)', borderRadius: Radius.xl, paddingVertical: 18, overflow: 'hidden' },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatVal: { fontSize: 21, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5 },
  heroStatLbl: { fontSize: 10, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 3 },
  statSep: { width: 1, height: 34, backgroundColor: 'rgba(196,149,96,0.2)' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -16, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 32 },
  filterRow: { gap: 8 },
  filterChip: { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 9 },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  filterTxtActive: { color: Colors.brand },

  classCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  classIcon: { width: 46, height: 46, borderRadius: 13, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  classTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  className: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  classPct: { fontSize: 14, fontWeight: '900' },
  classCountTxt: { fontSize: 12, fontWeight: '800', color: Colors.text2 },
  classMeta: { fontSize: 11, color: Colors.text2 },
  mt10: { marginTop: 10 },
  groupTitle: { fontSize: 13, fontWeight: '800', color: Colors.text2, marginTop: 6 },
});
