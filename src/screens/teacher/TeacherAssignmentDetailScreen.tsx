/**
 * Teacher · Assignment detail — the assignment, every student's submission state
 * and inline grading. Wired to GET /teacher/assignments/{id} and
 * POST /teacher/submissions/{id}/grade via TeacherApi.assignment() /
 * TeacherApi.gradeSubmission(). Route params: { assignmentId: number }.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors, Radius } from '../../theme';
import { Button } from '../../components/common/Button';
import { Chip } from '../../components/common/Chip';
import { AuthField, NumberField } from '../../components/common/AuthField';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi, resolveMediaUrl, openExternalUrl } from '../../api';
import type { TeacherAssignmentStudent } from '../../api/endpoints/teacher';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';
import { TeacherScreen, kit, fieldErr, dateTimeLoc } from './teacherKit';

export const TeacherAssignmentDetailScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('teacher');
  const assignmentId: number = route.params.assignmentId;
  const { data, loading, error, refetch, refreshing } = useApi(signal => TeacherApi.assignment(assignmentId, signal), [assignmentId]);
  const [openId, setOpenId] = useState<number | null>(null);

  const roster = data?.roster ?? [];
  const submitted = roster.filter(r => r.submissionId != null).length;
  const graded = roster.filter(r => r.graded).length;

  return (
    <TeacherScreen title={data?.title ?? route.params.title ?? t('Assignment')} subtitle={data ? [data.className, data.subject].filter(Boolean).join(' · ') : undefined} onBack={() => navigation.goBack()}>
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data ? (
        <ScrollView
          contentContainerStyle={kit.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          <View style={kit.card}>
            <Meta label={t('Due', { ctx: 'assignment due date label' })} value={data.dueDate ? dateTimeLoc(data.dueDate, locale) : t('No due date')} />
            <Meta label={t('Max marks')} value={String(data.maxMarks)} />
            <Meta label={t('Submitted', { ctx: 'number of submissions received' })} value={t('{n} of {total}', { n: submitted, total: roster.length })} />
            <Meta label={t('Graded', { ctx: 'number of submissions marked by the teacher' })} value={t('{n} of {total}', { n: graded, total: submitted })} />
            {data.description ? <Text style={[kit.muted, { marginTop: 8 }]}>{data.description}</Text> : null}
            {data.attachmentUrl ? (
              <PressableScale onPress={() => openExternalUrl(resolveMediaUrl(data.attachmentUrl))}><Text style={styles.link}>{t('Open attachment')}</Text></PressableScale>
            ) : null}
          </View>

          <Text style={kit.sectionTitle}>{t('Students', { ctx: 'list heading' })}</Text>
          {roster.length === 0 ? (
            <EmptyState icon="group" title={t('No students')} sub={t('This class has no enrolled students yet.')} />
          ) : (
            roster.map(r => (
              <StudentRow
                key={r.studentId}
                row={r}
                maxMarks={data.maxMarks}
                open={openId === r.studentId}
                onToggle={() => setOpenId(openId === r.studentId ? null : r.studentId)}
                onGraded={() => { setOpenId(null); refetch(); }}
              />
            ))
          )}
        </ScrollView>
      ) : null}
    </TeacherScreen>
  );
};

const Meta: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.metaRow}>
    <Text style={styles.metaLabel}>{label}</Text>
    <Text style={styles.metaValue}>{value}</Text>
  </View>
);

/** Also the grading-queue row (2026-11-29), which passes `extra` lines under the name. */
export const StudentRow: React.FC<{
  row: TeacherAssignmentStudent;
  maxMarks: number;
  open: boolean;
  onToggle: () => void;
  onGraded: () => void;
  extra?: React.ReactNode;
}> = ({ row, maxMarks, open, onToggle, onGraded, extra }) => {
  const { t } = useT('teacher');
  const [score, setScore] = useState(row.score != null ? String(row.score) : '');
  const [feedback, setFeedback] = useState(row.feedback ?? '');
  const [localError, setLocalError] = useState<string | null>(null);
  const grade = useAsyncAction();
  const canGrade = row.submissionId != null;

  const submit = async () => {
    setLocalError(null);
    if (score === '') { setLocalError(t('Enter a score.')); return; }
    // The API only enforces score >= 0; keep marks within the assignment's max here.
    if (Number(score) > maxMarks) { setLocalError(t('Score cannot exceed {max}.', { max: maxMarks })); return; }
    const res = await grade.run(() =>
      TeacherApi.gradeSubmission(row.submissionId!, { score: Number(score), ...(feedback.trim() ? { feedback: feedback.trim() } : {}) }),
    );
    if (res) onGraded();
  };

  const chip = row.graded
    ? <Chip label={`${row.score}/${maxMarks}`} variant="success" />
    : canGrade
      ? <Chip label={t('To grade', { ctx: 'submission waiting for the teacher to mark it' })} variant="warning" />
      : <Chip label={t('Not submitted')} variant="gray" />;

  return (
    <View style={kit.card}>
      <PressableScale onPress={canGrade ? onToggle : undefined} disabled={!canGrade} style={styles.rowTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.name} numberOfLines={1}>{row.name}</Text>
          {extra}
          {row.submittedAt ? <Text style={kit.muted}>{t('Submitted {when}', { when: row.submittedAt, ctx: 'submission time' })}</Text> : null}
        </View>
        {chip}
      </PressableScale>

      {open && canGrade && (
        <View style={styles.gradeBox}>
          {row.note ? <Text style={kit.muted}>{t('Note: {note}', { note: row.note })}</Text> : null}
          {row.fileUrl ? (
            <PressableScale onPress={() => openExternalUrl(resolveMediaUrl(row.fileUrl))}><Text style={styles.link}>{t('Open submitted file')}</Text></PressableScale>
          ) : null}
          <NumberField
            label={t('SCORE (OUT OF {max})', { max: maxMarks })}
            icon="star"
            value={score}
            onChangeText={setScore}
            maxLength={4}
            error={localError ?? fieldErr(grade.errorObject, 'score')}
          />
          <AuthField
            label={t('FEEDBACK (OPTIONAL)')}
            icon="edit"
            value={feedback}
            onChangeText={setFeedback}
            maxLength={LIMITS.feedback}
            multiline
            autoCorrect
            error={fieldErr(grade.errorObject, 'feedback')}
          />
          {grade.error && !fieldErr(grade.errorObject, 'score') && !fieldErr(grade.errorObject, 'feedback') ? (
            <Text style={kit.errorText}>{grade.error}</Text>
          ) : null}
          <Button label={row.graded ? t('Update grade', { ctx: 'verb: change the marks given' }) : t('Save grade', { ctx: 'verb: save the marks given' })} variant="primary" loading={grade.submitting} onPress={submit} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  metaLabel: { fontSize: 12, color: Colors.text3, fontWeight: '600' },
  metaValue: { fontSize: 13, color: Colors.text, fontWeight: '700' },
  link: { fontSize: 12.5, fontWeight: '800', color: Colors.primaryDark, marginTop: 8 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  gradeBox: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border2, gap: 10, borderRadius: Radius.md },
});
