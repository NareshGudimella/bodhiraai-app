/**
 * Teacher · New assignment — POST /teacher/assignments via
 * TeacherApi.createAssignment(). Class and subject choices come from
 * TeacherApi.classes() / TeacherApi.klass(). 422 field errors are shown inline.
 * Route params: { classId?: number }.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { Button } from '../../components/common/Button';
import { AuthField, NumberField } from '../../components/common/AuthField';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi } from '../../api';
import { useT } from '../../i18n';
import { LIMITS, checkDateRange, checkInt, checkUrl, maxLen, required } from '../../utils/inputLimits';
import { TeacherScreen, ChoiceRow, FieldLabel, kit, fieldErr } from './teacherKit';

export const TeacherCreateAssignmentScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t } = useT('teacher');
  const [classId, setClassId] = useState<number | null>(route.params?.classId ?? null);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [maxMarks, setMaxMarks] = useState('100');
  const [attachment, setAttachment] = useState('');
  const submit = useAsyncAction();

  const classesReq = useApi(signal => TeacherApi.classes(signal), []);
  const classes = classesReq.data ?? [];
  useEffect(() => {
    const first = classesReq.data?.[0];
    if (classId == null && first) setClassId(first.id);
  }, [classId, classesReq.data]);

  const detail = useApi(
    signal => (classId == null ? Promise.resolve(null) : TeacherApi.klass(classId, signal)),
    [classId],
  );
  const subjects = detail.data?.subjects ?? [];
  useEffect(() => setSubjectId(null), [classId]);

  const [local, setLocal] = useState<Record<string, string>>({});
  const e = (f: string) => local[f] ?? fieldErr(submit.errorObject, f);

  const onSubmit = async () => {
    if (classId == null) return;
    const found: Record<string, string> = {};
    const checks: [string, string | null][] = [
      ['title', required(title) ?? maxLen(title.trim(), LIMITS.assignmentTitle)],
      ['description', maxLen(description.trim(), LIMITS.assignmentDescription)],
      ['due_date', checkDateRange(dueDate)],
      ['max_marks', checkInt(maxMarks, 1, LIMITS.maxMarks)],
      ['attachment_url', checkUrl(attachment, LIMITS.url)],
    ];
    checks.forEach(([f, m]) => { if (m) found[f] = m; });
    setLocal(found);
    if (Object.keys(found).length) return;
    const res = await submit.run(() =>
      TeacherApi.createAssignment({
        class_id: classId,
        title: title.trim(),
        max_marks: Number(maxMarks),
        ...(subjectId != null ? { subject_id: subjectId } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(attachment.trim() ? { attachment_url: attachment.trim() } : {}),
        ...(dueDate.trim() ? { due_date: dueDate.trim() } : {}),
      }),
    );
    if (res) {
      Alert.alert(t('Assignment created'), t('Students in the class have been notified.'), [
        { text: t('View'), onPress: () => navigation.replace('TeacherAssignmentDetail', { assignmentId: res.id, title: title.trim() }) },
      ]);
    }
  };

  const generic =
    submit.error && !Object.keys(local).length && !['class_id', 'subject_id', 'title', 'description', 'attachment_url', 'due_date', 'max_marks'].some(f => e(f))
      ? submit.error
      : null;

  return (
    <TeacherScreen title={t('New assignment')} onBack={() => navigation.goBack()}>
      {classesReq.loading && !classesReq.data ? (
        <LoadingState />
      ) : classesReq.error && !classesReq.data ? (
        <ErrorState message={classesReq.error} onRetry={classesReq.refetch} />
      ) : classes.length === 0 ? (
        <EmptyState icon="library" title={t('No classes yet')} sub={t('You need a class to set an assignment.')} />
      ) : (
        <ScrollView contentContainerStyle={kit.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <FieldLabel error={e('class_id')}>{t('CLASS', { ctx: 'a section of students, e.g. 10-A' })}</FieldLabel>
          <ChoiceRow choices={classes.map(c => ({ value: c.id, label: c.name }))} value={classId} onChange={setClassId} />

          {subjects.length > 0 && (
            <>
              <FieldLabel error={e('subject_id')}>{t('SUBJECT (OPTIONAL)')}</FieldLabel>
              <ChoiceRow choices={subjects.map(s => ({ value: s.id, label: s.name }))} value={subjectId} onChange={setSubjectId} />
            </>
          )}

          <AuthField label={t('TITLE')} icon="clipboard" value={title} onChangeText={setTitle} placeholder={t('e.g. Chapter 4 worksheet')} maxLength={LIMITS.assignmentTitle} autoCapitalize="sentences" autoCorrect error={e('title')} />
          <AuthField label={t('DESCRIPTION (OPTIONAL)')} icon="edit" value={description} onChangeText={setDescription} multiline maxLength={LIMITS.assignmentDescription} autoCorrect error={e('description')} />
          <AuthField label={t('DUE DATE (OPTIONAL, YYYY-MM-DD)')} icon="calendar" value={dueDate} onChangeText={setDueDate} maxLength={LIMITS.date} placeholder="2026-11-15" keyboardType="numbers-and-punctuation" autoCapitalize="none" error={e('due_date')} />
          <NumberField label={t('MAX MARKS')} icon="star" value={maxMarks} onChangeText={setMaxMarks} maxLength={4} error={e('max_marks')} />
          <AuthField label={t('ATTACHMENT LINK (OPTIONAL)')} icon="document" value={attachment} onChangeText={setAttachment} maxLength={LIMITS.url} placeholder="https://" keyboardType="url" autoCapitalize="none" error={e('attachment_url')} />

          {generic ? <Text style={kit.errorText}>{generic}</Text> : null}
          <View style={{ marginTop: 8 }}>
            <Button label={submit.submitting ? t('Creating…') : t('Create assignment')} variant="primary" loading={submit.submitting} disabled={classId == null} onPress={onSubmit} />
          </View>
        </ScrollView>
      )}
    </TeacherScreen>
  );
};
