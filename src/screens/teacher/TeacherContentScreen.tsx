/**
 * Teacher · Content — the teacher's library of assignments and quizzes. Hero with
 * library stats, filter chips, a "new content" CTA and content cards with
 * type/status. Assignment cards open the assignment (submissions + grading), quiz
 * cards open quiz analytics; the CTA creates an assignment (quiz authoring is
 * web-only). Live classes are not offered to teachers (2026-11-29). Wired to GET /teacher/assignments and GET /teacher/tests via
 * TeacherApi.assignments() / TeacherApi.quizzes().
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, Alert, RefreshControl } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { Icon, IconName } from '../../components/common/Icon';
import { useApi } from '../../hooks/useApi';
import { TeacherApi } from '../../api';
import { useT } from '../../i18n';

type Type = 'Assignment' | 'Quiz';
const FILTERS: ('All' | Type)[] = ['All', 'Assignment', 'Quiz'];

/** A normalised content-library row shared by assignments and quizzes. */
interface ContentItem {
  key: string;
  id: number;
  title0?: never;
  type: Type;
  icon: IconName;
  title: string;
  meta: string;
  published: boolean;
  tint: string;
  color: string;
}

export const TeacherContentScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('teacher');
  const [filter, setFilter] = useState<'All' | Type>('All');
  const typeLabel = (v: 'All' | Type): string =>
    v === 'All' ? t('All', { ctx: 'filter: show every kind of content' }) : v === 'Assignment' ? t('Assignment') : t('Test');
  const submissionsLabel = (n: number) => (n === 1 ? t('{n} submission', { n }) : t('{n} submissions', { n }));
  const questionsLabel = (n: number) => (n === 1 ? t('{n} question', { n }) : t('{n} questions', { n }));

  const assignmentsReq = useApi(signal => TeacherApi.assignments(signal), []);
  const quizzesReq = useApi(signal => TeacherApi.quizzes(signal), []);

  const assignments = assignmentsReq.data ?? [];
  const quizzes = quizzesReq.data ?? [];

  const loading = (assignmentsReq.loading && !assignmentsReq.data) || (quizzesReq.loading && !quizzesReq.data);
  const error = (assignmentsReq.error && !assignmentsReq.data) || (quizzesReq.error && !quizzesReq.data);
  const errorMsg = assignmentsReq.error ?? quizzesReq.error;

  const onRefresh = () => { assignmentsReq.refetch(); quizzesReq.refetch(); };
  const onRetry = () => { assignmentsReq.refetch(); quizzesReq.refetch(); };

  const assignmentItems: ContentItem[] = assignments.map(a => ({
    key: `a-${a.id}`,
    id: a.id,
    type: 'Assignment',
    icon: 'clipboard',
    title: a.title,
    meta: [a.className, a.subject, submissionsLabel(a.submissionsCount)].filter(Boolean).join(' · '),
    published: a.published,
    tint: '#EAF2FF',
    color: '#2F4DA0',
  }));
  const quizItems: ContentItem[] = quizzes.map(q => ({
    key: `q-${q.id}`,
    id: q.id,
    type: 'Quiz',
    icon: 'edit',
    title: q.title,
    meta: [q.subject, questionsLabel(q.questionsCount), t('{n} min', { n: q.durationMin })].filter(Boolean).join(' · '),
    published: q.published,
    tint: '#F3E8FF',
    color: '#7C3AED',
  }));

  const all = [...assignmentItems, ...quizItems];
  const list = all.filter(c => filter === 'All' || c.type === filter);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <Text style={styles.heading}>{t('Content library')}</Text>
          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            <View style={styles.heroStat}>
              <AnimatedCounter value={String(assignments.length)} style={styles.heroStatVal} />
              <Text style={styles.heroStatLbl}>{t('Assignments')}</Text>
            </View>
            <View style={styles.statSep} />
            <View style={styles.heroStat}>
              <AnimatedCounter value={String(quizzes.length)} style={styles.heroStatVal} />
              <Text style={styles.heroStatLbl}>{t('Tests')}</Text>
            </View>
            <View style={styles.statSep} />
            <View style={styles.heroStat}>
              <AnimatedCounter value={String(all.filter(c => c.published).length)} style={styles.heroStatVal} />
              <Text style={styles.heroStatLbl}>{t('Published')}</Text>
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={assignmentsReq.refreshing || quizzesReq.refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        <Entrance index={0}>
          <Button
            label={t('New content')}
            variant="primary"
            icon={<Icon name="upload" size={16} color={Colors.brand} />}
            onPress={() =>
              Alert.alert(t('New content'), t('What would you like to create?'), [
                { text: t('Assignment'), onPress: () => navigation.navigate('TeacherCreateAssignment') },
                {
                  text: t('Test (web only)'),
                  onPress: () => navigation.navigate('TeacherWebOnly', { feature: t('Create test'), detail: t('Tests are built on the web.') }),
                },
                { text: t('Cancel'), style: 'cancel' },
              ])
            }
          />
          {/* not in legacy (2026-12-06): study notes for the teacher's classes. */}
          <Button label={t('Study notes')} variant="outline" icon={<Icon name="book" size={16} color={Colors.brand} />} onPress={() => navigation.navigate('TeacherNotes')} style={styles.notesBtn} />
        </Entrance>

        <Entrance index={1}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {FILTERS.map(f => {
              const active = f === filter;
              return (
                <PressableScale key={f} onPress={() => setFilter(f)} style={[styles.filterChip, active && styles.filterChipActive]}>
                  <Text style={[styles.filterTxt, active && styles.filterTxtActive]}>{typeLabel(f)}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </Entrance>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={errorMsg} onRetry={onRetry} />
        ) : list.length === 0 ? (
          <EmptyState icon="folder" title={t('Nothing here yet')} sub={t('Assignments and tests you create will appear here.')} />
        ) : (
          list.map((c, i) => (
            <Entrance key={c.key} index={2 + i}>
              <PressableScale
                style={styles.contentCard}
                onPress={() =>
                  c.type === 'Assignment'
                    ? navigation.navigate('TeacherAssignmentDetail', { assignmentId: c.id, title: c.title })
                    : navigation.navigate('TeacherQuizAnalytics', { quizId: c.id, title: c.title })
                }
              >
                <View style={[styles.contentIcon, { backgroundColor: c.tint }]}><Icon name={c.icon} size={20} color={c.color} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.contentTitle} numberOfLines={1}>{c.title}</Text>
                  <Text style={styles.contentMeta} numberOfLines={1}>{typeLabel(c.type)} · {c.meta}</Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: c.published ? Colors.successLight : Colors.bg2 }]}>
                  <Text style={[styles.statusTxt, { color: c.published ? Colors.success : Colors.text2 }]}>{c.published ? t('Live', { ctx: 'content status: published and visible to students' }) : t('Draft')}</Text>
                </View>
              </PressableScale>
            </Entrance>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  notesBtn: { marginTop: 8 },
  container: { flex: 1, backgroundColor: '#1A0A0C' },
  hero: { paddingHorizontal: 16, paddingBottom: 28, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  heading: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, paddingTop: 6 },
  heroCard: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)', borderRadius: Radius.xl, paddingVertical: 18, overflow: 'hidden' },
  heroStat: { flex: 1, alignItems: 'center' },
  heroStatVal: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5 },
  heroStatLbl: { fontSize: 10, color: 'rgba(245,232,208,0.6)', fontWeight: '600', marginTop: 3 },
  statSep: { width: 1, height: 34, backgroundColor: 'rgba(196,149,96,0.2)' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -16, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 32 },
  filterRow: { gap: 8 },
  filterChip: { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 9 },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  filterTxtActive: { color: Colors.brand },

  contentCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  contentIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  contentTitle: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  contentMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  statusTxt: { fontSize: 10.5, fontWeight: '800' },
});
