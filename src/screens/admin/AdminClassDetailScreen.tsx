/**
 * School Admin · Class detail — enrolled students (enrol / unenrol) and linked subjects
 * (link with an optional teacher / unlink). Wired to GET /admin/classes/:id,
 * GET /admin/classes/:id/options and the POST/DELETE students + subjects routes.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { AuthField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi } from '../../api/endpoints/admin';
import { AdminShell, ChipPicker, fieldError } from './AdminShell';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';

const MAX_PICK = 30;

export const AdminClassDetailScreen: React.FC<NativeStackScreenProps<AdminStackParamList, 'AdminClassDetail'>> = ({ navigation, route }) => {
  const { classId } = route.params;
  const { t } = useT('admin');
  const detail = useApi(signal => AdminApi.class(classId, signal), [classId]);
  const options = useApi(signal => AdminApi.classOptions(classId, signal), [classId]);

  const [panel, setPanel] = useState<'student' | 'subject' | null>(null);
  const [studentId, setStudentId] = useState<number | null>(null);
  const [rollNo, setRollNo] = useState('');
  const [find, setFind] = useState('');
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [teacherId, setTeacherId] = useState('');

  const enrol = useAsyncAction();
  const link = useAsyncAction();
  const remove = useAsyncAction();

  const reload = () => {
    detail.refetch();
    options.refetch();
  };
  const closePanel = () => {
    setPanel(null);
    setStudentId(null);
    setRollNo('');
    setFind('');
    setSubjectId(null);
    setTeacherId('');
    enrol.reset();
    link.reset();
  };

  const doEnrol = async () => {
    if (studentId == null) return;
    const r = await enrol.run(() => AdminApi.enrollStudent(classId, { student_id: studentId, ...(rollNo.trim() ? { roll_no: rollNo.trim() } : {}) }));
    if (r) {
      closePanel();
      reload();
    }
  };
  const doLink = async () => {
    if (subjectId == null) return;
    const r = await link.run(() => AdminApi.linkSubject(classId, { subject_id: subjectId, ...(teacherId ? { teacher_id: Number(teacherId) } : {}) }));
    if (r) {
      closePanel();
      reload();
    }
  };
  const confirmRemove = (what: 'remove' | 'unlink', name: string, action: () => Promise<unknown>) =>
    Alert.alert(what === 'remove' ? t('Remove {name} from this class?', { name }) : t('Unlink {name} from this class?', { name }), undefined, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: what === 'remove' ? t('Remove') : t('Unlink'),
        style: 'destructive',
        onPress: async () => {
          const r = await remove.run(action);
          if (r) reload();
        },
      },
    ]);

  const d = detail.data;
  const opts = options.data;
  const teacherName = (id: number | null) => (id == null ? null : opts?.teachers.find(x => x.id === id)?.name ?? null);
  const students = (opts?.available_students ?? []).filter(s => s.name.toLowerCase().includes(find.trim().toLowerCase()));

  return (
    <AdminShell
      title={d?.class.label ?? t('Class', { ctx: 'a section of students, e.g. 10-A' })}
      subtitle={d ? [d.class.class_teacher ?? t('No class teacher'), d.class.academic_year].filter(Boolean).join(' · ') : undefined}
      onBack={() => navigation.goBack()}
      refreshing={detail.refreshing}
      onRefresh={reload}
    >
      {detail.loading && !d ? (
        <LoadingState />
      ) : detail.error && !d ? (
        <ErrorState message={detail.error} onRetry={detail.refetch} />
      ) : d ? (
        <>
          <FormBanner message={remove.error} />

          {/* Students */}
          <Entrance index={0}><Text style={styles.sectionTitle}>{t('Students · {n}', { n: d.students.length })}</Text></Entrance>
          {panel === 'student' ? (
            <View style={styles.panel}>
              <FormBanner message={enrol.error && !fieldError(enrol.errorObject, 'student_id') && !fieldError(enrol.errorObject, 'roll_no') ? enrol.error : null} />
              <AuthField label={t('FIND STUDENT')} icon="search" value={find} onChangeText={setFind} placeholder={t('Search by name')} maxLength={LIMITS.search} autoCapitalize="none" />
              {options.loading && !opts ? <LoadingState /> : options.error && !opts ? <ErrorState message={options.error} onRetry={options.refetch} /> : students.length === 0 ? (
                <Text style={styles.hint}>{t('No students available to enrol.')}</Text>
              ) : (
                students.slice(0, MAX_PICK).map(s => (
                  <PressableScale key={s.id} onPress={() => setStudentId(s.id)} style={[styles.pick, studentId === s.id && styles.pickActive]}>
                    <Text style={styles.pickName}>{s.name}</Text>
                    {s.grade ? <Text style={styles.pickMeta}>{t('Grade {grade}', { grade: s.grade })}</Text> : null}
                  </PressableScale>
                ))
              )}
              {students.length > MAX_PICK ? <Text style={styles.hint}>{t('Showing {shown} of {total}. Search to narrow down.', { shown: MAX_PICK, total: students.length })}</Text> : null}
              {fieldError(enrol.errorObject, 'student_id') ? <Text style={styles.err}>{fieldError(enrol.errorObject, 'student_id')}</Text> : null}
              <AuthField label={t('ROLL NO (OPTIONAL)')} icon="school" value={rollNo} onChangeText={setRollNo} placeholder={t('e.g. 12')} maxLength={LIMITS.rollNoAdmin} autoCapitalize="characters" error={fieldError(enrol.errorObject, 'roll_no')} />
              <Button label={t('Enrol student')} variant="primary" disabled={studentId == null} onPress={doEnrol} loading={enrol.submitting} />
              <Button label={t('Cancel')} variant="ghost" onPress={closePanel} />
            </View>
          ) : (
            <Button label={t('Enrol student')} variant="outline" onPress={() => setPanel('student')} />
          )}
          {d.students.length === 0 ? (
            <EmptyState icon="user" title={t('No students enrolled')} sub={t('Enrolled students will appear here.')} />
          ) : (
            d.students.map((s, i) => (
              <Entrance key={s.id} index={1 + i}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowName}>{s.name}</Text>
                    <Text style={styles.rowMeta}>{s.roll_no ? t('Roll no. {roll}', { roll: s.roll_no }) : t('No roll number')}</Text>
                  </View>
                  <PressableScale style={styles.removeBtn} onPress={() => confirmRemove('remove', s.name, () => AdminApi.unenrollStudent(classId, s.id))}>
                    <Text style={styles.removeTxt}>{t('Remove')}</Text>
                  </PressableScale>
                </View>
              </Entrance>
            ))
          )}

          {/* Subjects */}
          <Text style={[styles.sectionTitle, styles.mt12]}>{t('Subjects · {n}', { n: d.subjects.length })}</Text>
          {panel === 'subject' ? (
            <View style={styles.panel}>
              <FormBanner message={link.error && !fieldError(link.errorObject, 'subject_id') && !fieldError(link.errorObject, 'teacher_id') ? link.error : null} />
              {options.loading && !opts ? <LoadingState /> : options.error && !opts ? <ErrorState message={options.error} onRetry={options.refetch} /> : (opts?.available_subjects.length ?? 0) === 0 ? (
                <Text style={styles.hint}>{t('No more subjects to link. Subjects come from your school’s curricula.')}</Text>
              ) : (
                opts?.available_subjects.map(s => (
                  <PressableScale key={s.id} onPress={() => setSubjectId(s.id)} style={[styles.pick, subjectId === s.id && styles.pickActive]}>
                    <Text style={styles.pickName}>{s.name}</Text>
                    {s.grade ? <Text style={styles.pickMeta}>{t('Grade {grade}', { grade: s.grade })}</Text> : null}
                  </PressableScale>
                ))
              )}
              {fieldError(link.errorObject, 'subject_id') ? <Text style={styles.err}>{fieldError(link.errorObject, 'subject_id')}</Text> : null}
              <ChipPicker
                label={t('TEACHER (OPTIONAL)')}
                options={[{ value: '', label: t('None', { ctx: 'no teacher chosen' }) }, ...(opts?.teachers ?? []).map(x => ({ value: String(x.id), label: x.name }))]}
                value={teacherId}
                onChange={setTeacherId}
                error={fieldError(link.errorObject, 'teacher_id')}
              />
              <Button label={t('Link subject')} variant="primary" disabled={subjectId == null} onPress={doLink} loading={link.submitting} />
              <Button label={t('Cancel')} variant="ghost" onPress={closePanel} />
            </View>
          ) : (
            <Button label={t('Link subject')} variant="outline" onPress={() => setPanel('subject')} />
          )}
          {d.subjects.length === 0 ? (
            <EmptyState icon="book" title={t('No subjects linked')} sub={t('Linked subjects will appear here.')} />
          ) : (
            d.subjects.map(s => (
              <View key={s.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{s.name}</Text>
                  <Text style={styles.rowMeta}>{teacherName(s.teacher_id) ?? t('No teacher assigned')}</Text>
                </View>
                <PressableScale style={styles.removeBtn} onPress={() => confirmRemove('unlink', s.name, () => AdminApi.unlinkSubject(classId, s.id))}>
                  <Text style={styles.removeTxt}>{t('Unlink')}</Text>
                </PressableScale>
              </View>
            ))
          )}
        </>
      ) : null}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },
  mt12: { marginTop: 12 },
  panel: { gap: 10, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14, ...Shadow.sm },
  pick: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg, padding: 11 },
  pickActive: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  pickName: { fontSize: 13, fontWeight: '700', color: Colors.text },
  pickMeta: { fontSize: 11, color: Colors.text2 },
  hint: { fontSize: 12, color: Colors.text2 },
  err: { fontSize: 12, color: Colors.danger, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 11, ...Shadow.sm },
  rowName: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  rowMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  removeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full, backgroundColor: Colors.dangerLight },
  removeTxt: { fontSize: 11, fontWeight: '800', color: Colors.danger },
});
