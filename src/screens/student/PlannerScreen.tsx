import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { ProgressBar } from '../../components/common/ProgressBar';
import { Chip } from '../../components/common/Chip';
import { Icon, IconName } from '../../components/common/Icon';
import { PressableScale } from '../../components/common/anim';
import { TeacherScreen, kit, ymd } from '../teacher/teacherKit';
import { useApi } from '../../hooks/useApi';
import { StudentApi } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';

const DAY = 86_400_000;
/** "overdue" | "soon" (next 7 days) | "later" | "none", by the device's calendar day. */
export function dueState(at: string | null, now = new Date()): 'overdue' | 'soon' | 'later' | 'none' {
  if (!at) return 'none';
  const d = ymd(new Date(at));
  if (d < ymd(now)) return 'overdue';
  return d <= ymd(new Date(now.getTime() + 7 * DAY)) ? 'soon' : 'later';
}

/**
 * not in legacy (2026-11-29): what to do next. Lessons in progress, the next new lesson
 * in each subject, tests not taken yet and (school students) assignments to hand in.
 */
export const PlannerScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('student');
  const { isB2C } = useAuth();
  const res = useApi(
    async signal => {
      const [going, next, tests, assignments] = await Promise.all([
        StudentApi.inProgressLessons(signal),
        StudentApi.nextLessons(signal).catch(() => []),
        StudentApi.quizzes(signal).catch(() => []),
        isB2C ? Promise.resolve([]) : StudentApi.assignments(signal).catch(() => []),
      ]);
      const todo = assignments
        .filter(a => !a.submission)
        .sort((x, y) => (x.due_date ?? '9999').localeCompare(y.due_date ?? '9999'));
      return { going, next, tests, todo };
    },
    [isB2C],
  );

  const body = () => {
    if (res.loading && !res.data) return <LoadingState />;
    if (res.error || !res.data) return <ErrorState message={res.error} onRetry={res.refetch} />;
    const { going, next, tests, todo } = res.data;
    if (!going.length && !next.length && !tests.length && !todo.length) {
      return <EmptyState icon="trophy" title={t("You're all caught up")} sub={t('New lessons, tests and assignments will show up here.')} />;
    }
    const openLesson = (id: number, title: string) => navigation.navigate('LessonDetail', { lessonId: id, title });
    return (
      <ScrollView contentContainerStyle={kit.scroll} refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refetch} tintColor={Colors.primary} />}>
        {todo.length > 0 && (
          <>
            <Text style={kit.sectionTitle}>{t('Assignments to hand in')}</Text>
            {todo.map(a => {
              const d = dueState(a.due_date);
              return (
                <Row key={`a${a.id}`} icon="clipboard" title={a.title} sub={[a.subject, a.class].filter(Boolean).join(' · ')}
                  onPress={() => navigation.navigate('AssignmentDetail', { assignmentId: a.id, title: a.title })}
                  right={<Chip small
                    variant={d === 'overdue' ? 'danger' : d === 'soon' ? 'warning' : 'gray'}
                    label={d === 'overdue' ? t('Overdue') : a.due_date ? t('Due {date}', { date: new Date(a.due_date).toLocaleDateString(locale, { day: 'numeric', month: 'short' }) }) : t('No due date')} />} />
              );
            })}
          </>
        )}

        <Text style={kit.sectionTitle}>{t('Continue learning', { ctx: 'planner section' })}</Text>
        {going.length ? going.map(l => (
          <Row key={`g${l.lessonId}`} icon={l.type === 'pdf' ? 'pdf' : 'play'} title={l.title} sub={[l.subject, l.chapter].filter(Boolean).join(' · ')}
            onPress={() => openLesson(l.lessonId, l.title)}
            right={<View style={styles.pct}><Text style={styles.pctTxt}>{l.progressPercent}%</Text><ProgressBar value={l.progressPercent} height={5} /></View>} />
        )) : <Text style={kit.muted}>{t('Nothing in progress. Start one of the lessons below.')}</Text>}

        <Text style={kit.sectionTitle}>{t('Up next')}</Text>
        {next.length ? next.map(l => (
          <Row key={`n${l.lessonId}`} icon={l.type === 'pdf' ? 'pdf' : 'video'} title={l.title}
            sub={[l.subject, l.chapter, l.durationSec >= 60 ? t('{n} min', { n: Math.round(l.durationSec / 60) }) : null].filter(Boolean).join(' · ')}
            onPress={() => openLesson(l.lessonId, l.title)}
            right={<Chip small variant="primary" label={t('New', { ctx: 'lesson not opened yet' })} />} />
        )) : <Text style={kit.muted}>{t('You’ve opened every lesson. 🎉')}</Text>}

        <Text style={kit.sectionTitle}>{t('Tests to take')}</Text>
        {tests.length ? tests.map(q => (
          <Row key={`q${q.id}`} icon="edit" title={q.title}
            sub={[q.subject, q.questions_count != null ? t('{n} questions', { n: q.questions_count }) : null, q.duration_min ? t('{n} min', { n: q.duration_min }) : null].filter(Boolean).join(' · ')}
            onPress={() => navigation.navigate('QuizDetail', { quizId: q.id, title: q.title })}
            right={<Chip small variant="warning" label={t('Not taken')} />} />
        )) : <Text style={kit.muted}>{t('No tests waiting. Nice work!')}</Text>}
      </ScrollView>
    );
  };

  return (
    <TeacherScreen title={t('Planner')} subtitle={t('What to do next')} onBack={() => navigation.goBack()}>
      {body()}
    </TeacherScreen>
  );
};

const Row: React.FC<{ icon: IconName; title: string; sub: string; right?: React.ReactNode; onPress: () => void }> = ({ icon, title, sub, right, onPress }) => (
  <PressableScale style={[kit.card, styles.row]} onPress={onPress}>
    <View style={styles.icon}><Icon name={icon} size={18} color={Colors.primaryDark} /></View>
    <View style={styles.flex}>
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {sub ? <Text style={kit.muted} numberOfLines={1}>{sub}</Text> : null}
    </View>
    {right}
  </PressableScale>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 38, height: 38, borderRadius: 11, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  title: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  pct: { width: 64, gap: 4 },
  pctTxt: { fontSize: 11, fontWeight: '800', color: Colors.primaryDark, textAlign: 'right' },
});
