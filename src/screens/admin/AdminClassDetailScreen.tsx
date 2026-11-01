/**
 * Admin · Class detail — enrolled students (enrol / unenrol) and linked subjects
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

const MAX_PICK = 30;

export const AdminClassDetailScreen: React.FC<NativeStackScreenProps<AdminStackParamList, 'AdminClassDetail'>> = ({ navigation, route }) => {
  const { classId } = route.params;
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
  const confirmRemove = (what: 'Remove' | 'Unlink', name: string, action: () => Promise<unknown>) =>
    Alert.alert(`${what} ${name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: what,
        style: 'destructive',
        onPress: async () => {
          const r = await remove.run(action);
          if (r) reload();
        },
      },
    ]);

  const d = detail.data;
  const opts = options.data;
  const teacherName = (id: number | null) => (id == null ? null : opts?.teachers.find(t => t.id === id)?.name ?? null);
  const students = (opts?.available_students ?? []).filter(s => s.name.toLowerCase().includes(find.trim().toLowerCase()));

  return (
    <AdminShell
      title={d?.class.label ?? 'Class'}
      subtitle={d ? `${d.class.class_teacher ?? 'No class teacher'}${d.class.academic_year ? ` · ${d.class.academic_year}` : ''}` : undefined}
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
          <Entrance index={0}><Text style={styles.sectionTitle}>Students · {d.students.length}</Text></Entrance>
          {panel === 'student' ? (
            <View style={styles.panel}>
              <FormBanner message={enrol.error && !fieldError(enrol.errorObject, 'student_id') && !fieldError(enrol.errorObject, 'roll_no') ? enrol.error : null} />
              <AuthField label="FIND STUDENT" icon="search" value={find} onChangeText={setFind} placeholder="Search by name" autoCapitalize="none" />
              {options.loading && !opts ? <LoadingState /> : students.length === 0 ? (
                <Text style={styles.hint}>No students available to enrol.</Text>
              ) : (
                students.slice(0, MAX_PICK).map(s => (
                  <PressableScale key={s.id} onPress={() => setStudentId(s.id)} style={[styles.pick, studentId === s.id && styles.pickActive]}>
                    <Text style={styles.pickName}>{s.name}</Text>
                    {s.grade ? <Text style={styles.pickMeta}>Grade {s.grade}</Text> : null}
                  </PressableScale>
                ))
              )}
              {students.length > MAX_PICK ? <Text style={styles.hint}>Showing {MAX_PICK} of {students.length}. Search to narrow down.</Text> : null}
              {fieldError(enrol.errorObject, 'student_id') ? <Text style={styles.err}>{fieldError(enrol.errorObject, 'student_id')}</Text> : null}
              <AuthField label="ROLL NO (OPTIONAL)" icon="school" value={rollNo} onChangeText={setRollNo} placeholder="e.g. 12" maxLength={20} autoCapitalize="characters" error={fieldError(enrol.errorObject, 'roll_no')} />
              <Button label="Enrol student" variant="primary" disabled={studentId == null} onPress={doEnrol} loading={enrol.submitting} />
              <Button label="Cancel" variant="ghost" onPress={closePanel} />
            </View>
          ) : (
            <Button label="Enrol student" variant="outline" onPress={() => setPanel('student')} />
          )}
          {d.students.length === 0 ? (
            <EmptyState icon="user" title="No students enrolled" sub="Enrolled students will appear here." />
          ) : (
            d.students.map((s, i) => (
              <Entrance key={s.id} index={1 + i}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowName}>{s.name}</Text>
                    <Text style={styles.rowMeta}>{s.roll_no ? `Roll ${s.roll_no}` : 'No roll number'}</Text>
                  </View>
                  <PressableScale style={styles.removeBtn} onPress={() => confirmRemove('Remove', s.name, () => AdminApi.unenrollStudent(classId, s.id))}>
                    <Text style={styles.removeTxt}>Remove</Text>
                  </PressableScale>
                </View>
              </Entrance>
            ))
          )}

          {/* Subjects */}
          <Text style={[styles.sectionTitle, { marginTop: 12 }]}>Subjects · {d.subjects.length}</Text>
          {panel === 'subject' ? (
            <View style={styles.panel}>
              <FormBanner message={link.error && !fieldError(link.errorObject, 'subject_id') && !fieldError(link.errorObject, 'teacher_id') ? link.error : null} />
              {options.loading && !opts ? <LoadingState /> : (opts?.available_subjects.length ?? 0) === 0 ? (
                <Text style={styles.hint}>No more subjects to link. Add subjects first.</Text>
              ) : (
                opts?.available_subjects.map(s => (
                  <PressableScale key={s.id} onPress={() => setSubjectId(s.id)} style={[styles.pick, subjectId === s.id && styles.pickActive]}>
                    <Text style={styles.pickName}>{s.name}</Text>
                    {s.grade ? <Text style={styles.pickMeta}>Grade {s.grade}</Text> : null}
                  </PressableScale>
                ))
              )}
              {fieldError(link.errorObject, 'subject_id') ? <Text style={styles.err}>{fieldError(link.errorObject, 'subject_id')}</Text> : null}
              <ChipPicker
                label="TEACHER (OPTIONAL)"
                options={[{ value: '', label: 'None' }, ...(opts?.teachers ?? []).map(t => ({ value: String(t.id), label: t.name }))]}
                value={teacherId}
                onChange={setTeacherId}
                error={fieldError(link.errorObject, 'teacher_id')}
              />
              <Button label="Link subject" variant="primary" disabled={subjectId == null} onPress={doLink} loading={link.submitting} />
              <Button label="Cancel" variant="ghost" onPress={closePanel} />
            </View>
          ) : (
            <Button label="Link subject" variant="outline" onPress={() => setPanel('subject')} />
          )}
          {d.subjects.length === 0 ? (
            <EmptyState icon="book" title="No subjects linked" sub="Linked subjects will appear here." />
          ) : (
            d.subjects.map(s => (
              <View key={s.id} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{s.name}</Text>
                  <Text style={styles.rowMeta}>{teacherName(s.teacher_id) ?? 'No teacher assigned'}</Text>
                </View>
                <PressableScale style={styles.removeBtn} onPress={() => confirmRemove('Unlink', s.name, () => AdminApi.unlinkSubject(classId, s.id))}>
                  <Text style={styles.removeTxt}>Unlink</Text>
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
