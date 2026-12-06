/**
 * School Admin · Content: the lessons the school's students can see, grouped by
 * curriculum (the school's own subjects come last, under the school's name).
 * Tap a subject to open its chapters, and a video lesson to watch it. Wired to
 * GET /admin/content; playback goes through GET /lessons/:id/playback in
 * AdminLessonScreen. Watching here saves no progress.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl, Image } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { BoldIcon as Icon, type BoldIconName } from '../../components/common/BoldIcon';
import { formatVideoTime } from '../../components/common/LessonPlayer';
import { subjectIconName } from '../../utils/ui';
import { lessonTypeLabel } from '../student/studentFormat';
import { useApi } from '../../hooks/useApi';
import { AdminApi, type ApiAdminContentLesson, type ApiAdminContentSubject } from '../../api/endpoints/admin';
import { useT } from '../../i18n';
import { useAuth } from '../../context/AuthContext';

const lessonIcon = (type: string): BoldIconName =>
  type === 'video' ? 'video' : type === 'pdf' ? 'pdf' : type === 'quiz' ? 'edit' : 'document';

export const AdminContentScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('admin');
  // A branch manager can't open curricula (the API refuses /admin/syllabi*).
  const isAdmin = useAuth().user?.role === 'admin';
  const content = useApi(signal => AdminApi.content(signal), []);
  const groups = useMemo(() => content.data?.syllabi ?? [], [content.data]);
  /** Selected curriculum (index into `groups`); null = all. */
  const [groupIx, setGroupIx] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const totals = useMemo(() => {
    let subjects = 0;
    let lessons = 0;
    for (const g of groups) {
      subjects += g.subjects.length;
      for (const s of g.subjects) for (const c of s.chapters) lessons += c.lessons.length;
    }
    return { subjects, lessons };
  }, [groups]);

  const shown = groupIx === null ? groups : groups.filter((_, i) => i === groupIx);

  const play = (lesson: ApiAdminContentLesson, subject: ApiAdminContentSubject) =>
    navigation.navigate('AdminLesson', { lessonId: lesson.id, title: lesson.title, subjectName: subject.name, playback: lesson.playback });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <Text style={styles.heading}>{t('Content', { ctx: 'lesson videos and chapters' })}</Text>
          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            <View style={styles.heroStat}><AnimatedCounter value={groups.filter(g => g.id !== null).length.toLocaleString(locale)} style={styles.heroStatVal} /><Text style={styles.heroStatLbl}>{t('Curricula')}</Text></View>
            <View style={styles.statSep} />
            <View style={styles.heroStat}><AnimatedCounter value={totals.subjects.toLocaleString(locale)} style={styles.heroStatVal} /><Text style={styles.heroStatLbl}>{t('Subjects')}</Text></View>
            <View style={styles.statSep} />
            <View style={styles.heroStat}><AnimatedCounter value={totals.lessons.toLocaleString(locale)} style={styles.heroStatVal} /><Text style={styles.heroStatLbl}>{t('Lessons')}</Text></View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView
        style={styles.sheet}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={content.refreshing} onRefresh={content.refetch} tintColor={Colors.primary} />}
      >
        {groups.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {[{ ix: null as number | null, label: t('All', { ctx: 'filter: every curriculum' }) }, ...groups.map((g, ix) => ({ ix: ix as number | null, label: g.name }))].map(c => {
              const active = c.ix === groupIx;
              return (
                <PressableScale key={c.ix ?? 'all'} onPress={() => setGroupIx(c.ix)} style={[styles.filterChip, active && styles.filterChipActive]} accessibilityRole="tab" accessibilityState={{ selected: active }}>
                  <Text style={[styles.filterTxt, active && styles.filterTxtActive]}>{c.label}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        )}

        {content.loading && !content.data ? (
          <LoadingState />
        ) : content.error && !content.data ? (
          <ErrorState message={content.error} onRetry={content.refetch} />
        ) : groups.length === 0 ? (
          <>
            <EmptyState icon="video" title={t('No content yet')} sub={t('Turn on a curriculum to see its lessons here.')} />
            {isAdmin ? <Button label={t('Curricula')} variant="outline" onPress={() => navigation.navigate('AdminCurricula')} /> : null}
          </>
        ) : (
          shown.map(g => (
            <View key={g.id ?? 'own'} style={styles.group}>
              <Text style={styles.groupTitle}>{g.name}</Text>
              {g.id === null ? <Text style={styles.groupSub}>{t('Your school’s own subjects')}</Text> : null}
              {g.subjects.length === 0 ? (
                <Text style={styles.groupSub}>{t('No published subjects yet.')}</Text>
              ) : (
                g.subjects.map(s => {
                  const expanded = open === s.id;
                  const lessonCount = s.chapters.reduce((n, c) => n + c.lessons.length, 0);
                  return (
                    <View key={s.id} style={styles.subjectCard}>
                      <PressableScale
                        style={styles.subjectHead}
                        onPress={() => setOpen(expanded ? null : s.id)}
                        accessibilityRole="button"
                        accessibilityState={{ expanded }}
                      >
                        <View style={styles.subjectIcon}><Icon name={subjectIconName(s.name)} size={18} color={Colors.primaryDark} /></View>
                        <View style={styles.flex1}>
                          <Text style={styles.subjectName}>{s.name}</Text>
                          <Text style={styles.subjectMeta}>
                            {[
                              s.grade ? t('Grade {grade}', { grade: s.grade }) : null,
                              s.chapters.length === 1 ? t('{n} chapter', { n: s.chapters.length }) : t('{n} chapters', { n: s.chapters.length }),
                              lessonCount === 1 ? t('{n} lesson', { n: lessonCount }) : t('{n} lessons', { n: lessonCount }),
                            ].filter(Boolean).join(' · ')}
                          </Text>
                        </View>
                        <Text style={styles.chevron}>{expanded ? '⌄' : '›'}</Text>
                      </PressableScale>

                      {expanded &&
                        (s.chapters.length === 0 ? (
                          <Text style={styles.empty}>{t('No published chapters yet.')}</Text>
                        ) : (
                          s.chapters.map((c, ci) => (
                            <View key={c.id} style={styles.chapter}>
                              <Text style={styles.chapterTitle}>{t('Chapter {n}: {title}', { n: ci + 1, title: c.title })}</Text>
                              {c.lessons.length === 0 ? (
                                <Text style={styles.empty}>{t('No published lessons yet.')}</Text>
                              ) : (
                                c.lessons.map(l => {
                                  const playable = l.playback !== null;
                                  return (
                                    <PressableScale
                                      key={l.id}
                                      style={[styles.lesson, !playable && styles.lessonOff]}
                                      onPress={() => play(l, s)}
                                      disabled={!playable}
                                      accessibilityRole="button"
                                      accessibilityLabel={l.title}
                                      testID={`lesson-${l.id}`}
                                    >
                                      {/* not in legacy (2026-12-06): the lesson thumbnail, as on the web */}
                                      {l.thumbnail ? (
                                        <Image source={{ uri: l.thumbnail }} style={styles.lessonThumb} accessible={false} />
                                      ) : (
                                        <View style={styles.lessonIcon}><Icon name={lessonIcon(l.type)} size={15} color={playable ? Colors.primaryDark : Colors.text3} /></View>
                                      )}
                                      <View style={styles.flex1}>
                                        <Text style={styles.lessonTitle} numberOfLines={2}>{l.title}</Text>
                                        <Text style={styles.lessonMeta}>
                                          {playable && l.type !== 'video'
                                            ? lessonTypeLabel(l.type, t)
                                            : playable
                                            ? l.duration_sec
                                              ? t('Video · {time}', { time: formatVideoTime(l.duration_sec) })
                                              : t('Video')
                                            : t('No video', { ctx: 'lesson without a video to play' })}
                                        </Text>
                                      </View>
                                      {playable ? <Icon name="play" size={14} color={Colors.primary} /> : null}
                                    </PressableScale>
                                  );
                                })
                              )}
                            </View>
                          ))
                        ))}
                    </View>
                  );
                })
              )}
            </View>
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
  flex1: { flex: 1 },
  filterRow: { gap: 8 },
  filterChip: { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 9 },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterTxt: { fontSize: 12.5, fontWeight: '700', color: Colors.text2 },
  filterTxtActive: { color: Colors.brand },

  group: { gap: 8 },
  groupTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, marginTop: 4 },
  groupSub: { fontSize: 11.5, color: Colors.text2 },
  subjectCard: { backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, overflow: 'hidden', ...Shadow.sm },
  subjectHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  subjectIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  subjectName: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  subjectMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  chevron: { fontSize: 20, color: Colors.text3 },
  chapter: { paddingHorizontal: 12, paddingBottom: 10, gap: 6 },
  chapterTitle: { fontSize: 12, fontWeight: '800', color: Colors.text2, marginTop: 4 },
  empty: { fontSize: 11.5, color: Colors.text3, paddingHorizontal: 12, paddingBottom: 10 },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg, padding: 10 },
  lessonOff: { opacity: 0.6 },
  lessonIcon: { width: 30, height: 30, borderRadius: 9, backgroundColor: Colors.card, alignItems: 'center', justifyContent: 'center' },
  lessonThumb: { width: 53, height: 30, borderRadius: 6, backgroundColor: Colors.card },
  lessonTitle: { fontSize: 12.5, fontWeight: '700', color: Colors.text },
  lessonMeta: { fontSize: 10.5, color: Colors.text2, marginTop: 2 },
});
