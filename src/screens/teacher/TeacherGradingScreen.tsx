/**
 * Teacher · Grading (not in legacy, 2026-11-29) — the grading queue across all the
 * teacher's assignments, as the web /teacher/grading page: "To grade" / "Graded"
 * tabs, 20 a page with "Load more", and inline grading. Wired to
 * GET /teacher/submissions and POST /teacher/submissions/{id}/grade.
 * Route params: { status?: 'pending' | 'graded' }.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors } from '../../theme';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { TeacherApi, resolveMediaUrl, openExternalUrl } from '../../api';
import type { TeacherQueueItem } from '../../api/endpoints/teacher';
import { useT } from '../../i18n';
import { TeacherScreen, ChoiceRow, kit, dateTimeLoc } from './teacherKit';
import { StudentRow } from './TeacherAssignmentDetailScreen';

type Status = 'pending' | 'graded';

export const TeacherGradingScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('teacher');
  const [status, setStatus] = useState<Status>(route?.params?.status === 'graded' ? 'graded' : 'pending');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<TeacherQueueItem[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const req = useApi(signal => TeacherApi.submissions(status, page, signal), [status, page]);
  const d = req.data;

  // Page 1 replaces the list; later pages append to it.
  useEffect(() => {
    if (!d) return;
    setItems(prev => (d.page === 1 ? d.items : [...prev, ...d.items.filter(i => !prev.some(p => p.id === i.id))]));
  }, [d]);

  const reload = () => (page === 1 ? req.refetch() : setPage(1));
  const switchTo = (s: Status) => {
    if (s === status) return;
    setItems([]);
    setOpenId(null);
    setPage(1);
    setStatus(s);
  };

  return (
    <TeacherScreen title={t('Grading')} subtitle={t('Hand-ins across your assignments')} onBack={() => navigation.goBack()}>
      <ScrollView
        contentContainerStyle={kit.scroll}
        refreshControl={<RefreshControl refreshing={req.refreshing} onRefresh={reload} tintColor={Colors.primary} />}
      >
        <ChoiceRow<Status>
          choices={[
            { value: 'pending', label: d ? t('To grade ({n})', { n: d.pending }) : t('To grade', { ctx: 'submission waiting for the teacher to mark it' }) },
            { value: 'graded', label: d ? t('Graded ({n})', { n: d.graded }) : t('Graded', { ctx: 'submission status: marks given' }) },
          ]}
          value={status}
          onChange={switchTo}
        />

        {req.loading && items.length === 0 ? (
          <LoadingState />
        ) : req.error && items.length === 0 ? (
          <ErrorState message={req.error} onRetry={req.refetch} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="clipboard"
            title={status === 'pending' ? t('Nothing to grade') : t('Nothing graded yet')}
            sub={status === 'pending' ? t('New hand-ins will appear here.') : t('Graded hand-ins will appear here.')}
          />
        ) : (
          items.map(s => (
            <StudentRow
              key={s.id}
              // Note and file go in `extra` so they show on every row, not only while grading.
              row={{
                studentId: s.student.id,
                name: s.student.name,
                submissionId: s.id,
                status: s.graded ? 'graded' : 'submitted',
                score: s.score,
                feedback: s.feedback,
                note: null,
                fileUrl: null,
                submittedAt: dateTimeLoc(s.submittedAt, locale) || null,
                graded: s.graded,
              }}
              maxMarks={s.assignment.maxMarks}
              open={openId === s.id}
              onToggle={() => setOpenId(openId === s.id ? null : s.id)}
              onGraded={() => { setOpenId(null); reload(); }}
              extra={
                <View style={styles.extra}>
                  <PressableScale onPress={() => navigation.navigate('TeacherAssignmentDetail', { assignmentId: s.assignment.id, title: s.assignment.title })}>
                    <Text style={styles.assignment} numberOfLines={1}>{s.assignment.title}</Text>
                  </PressableScale>
                  <Text style={kit.muted} numberOfLines={1}>
                    {[s.assignment.className, s.assignment.subject].filter(Boolean).join(' · ')}
                    {s.late ? <Text style={styles.late}>{'  '}{t('Late', { ctx: 'handed in after the due date' })}</Text> : null}
                  </Text>
                  {s.note ? <Text style={kit.muted} numberOfLines={3}>{t('Note: {note}', { note: s.note })}</Text> : null}
                  {s.fileUrl ? (
                    <PressableScale onPress={() => openExternalUrl(resolveMediaUrl(s.fileUrl))}>
                      <Text style={styles.link}>{t('Open submitted file')}</Text>
                    </PressableScale>
                  ) : null}
                </View>
              }
            />
          ))
        )}

        {d && d.page < d.lastPage && items.length > 0 ? (
          <Button label={t('Load more')} variant="outline" loading={req.loading} onPress={() => setPage(d.page + 1)} />
        ) : null}
      </ScrollView>
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  extra: { gap: 2, marginBottom: 2 },
  assignment: { fontSize: 12.5, fontWeight: '700', color: Colors.primaryDark },
  late: { fontWeight: '800', color: Colors.danger },
  link: { fontSize: 12.5, fontWeight: '800', color: Colors.primaryDark, marginTop: 4 },
});
