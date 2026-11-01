/**
 * Admin · Add class — POST /admin/classes (grade, section, academic year, class
 * teacher). Teachers come from GET /admin/users?role=teacher. 422 errors inline.
 */
import React, { useState } from 'react';
import { Button } from '../../components/common/Button';
import { AuthField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { Entrance } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi } from '../../api/endpoints/admin';
import { AdminShell, ChipPicker, fieldError } from './AdminShell';

export const AdminClassFormScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [grade, setGrade] = useState('');
  const [section, setSection] = useState('');
  const [year, setYear] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const teachers = useApi(signal => AdminApi.users({ role: 'teacher', per_page: 100 }, signal), []);
  const save = useAsyncAction();
  const err = (f: string) => fieldError(save.errorObject, f);

  const submit = async () => {
    const created = await save.run(() =>
      AdminApi.createClass({
        grade: grade.trim(),
        section: section.trim(),
        ...(year.trim() ? { academic_year: year.trim() } : {}),
        ...(teacherId ? { class_teacher_id: Number(teacherId) } : {}),
      }),
    );
    if (created) navigation.replace('AdminClassDetail', { classId: created.id });
  };

  const options = [{ value: '', label: 'None' }, ...(teachers.data?.users ?? []).map(t => ({ value: String(t.id), label: t.name }))];

  return (
    <AdminShell title="Add class" onBack={() => navigation.goBack()}>
      <FormBanner message={save.error} />
      <Entrance index={0} style={{ gap: 12 }}>
        <AuthField label="GRADE" icon="school" value={grade} onChangeText={setGrade} placeholder="e.g. 8" autoCapitalize="characters" maxLength={10} error={err('grade')} />
        <AuthField label="SECTION" icon="school" value={section} onChangeText={setSection} placeholder="e.g. A" autoCapitalize="characters" maxLength={10} error={err('section')} />
        <AuthField label="ACADEMIC YEAR (OPTIONAL)" icon="school" value={year} onChangeText={setYear} placeholder="2026-27" maxLength={9} error={err('academic_year')} />
        <ChipPicker label="CLASS TEACHER (OPTIONAL)" options={options} value={teacherId} onChange={setTeacherId} error={err('class_teacher_id')} />
      </Entrance>
      <Button label="Create class" variant="primary" onPress={submit} loading={save.submitting} style={{ marginTop: 12 }} />
    </AdminShell>
  );
};
