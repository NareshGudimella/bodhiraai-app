/**
 * School Admin · Add class — POST /admin/classes (grade, section, academic year, class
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
import { AdminShell, ChipPicker, fieldError, useBranches } from './AdminShell';
import { useT } from '../../i18n';
import { LIMITS, maxLen, required } from '../../utils/inputLimits';

export const AdminClassFormScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('admin');
  const [grade, setGrade] = useState('');
  const [section, setSection] = useState('');
  const [year, setYear] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const teachers = useApi(signal => AdminApi.users({ role: 'teacher', per_page: 100 }, signal), []);
  const [branchId, setBranchId] = useState('');
  const { branches } = useBranches();
  const save = useAsyncAction();
  const [local, setLocal] = useState<Record<string, string>>({});
  const err = (f: string) => local[f] ?? fieldError(save.errorObject, f);

  const submit = async () => {
    const found: Record<string, string> = {};
    const checks: [string, string | null][] = [
      ['grade', required(grade) ?? maxLen(grade.trim(), LIMITS.grade)],
      ['section', required(section) ?? maxLen(section.trim(), LIMITS.section)],
      ['academic_year', maxLen(year.trim(), LIMITS.academicYear)],
    ];
    checks.forEach(([f, m]) => { if (m) found[f] = m; });
    setLocal(found);
    if (Object.keys(found).length) return;
    const created = await save.run(() =>
      AdminApi.createClass({
        grade: grade.trim(),
        section: section.trim(),
        ...(year.trim() ? { academic_year: year.trim() } : {}),
        ...(teacherId ? { class_teacher_id: Number(teacherId) } : {}),
        ...(branchId ? { branch_id: Number(branchId) } : {}),
      }),
    );
    if (created) navigation.replace('AdminClassDetail', { classId: created.id });
  };

  const options = [{ value: '', label: t('None', { ctx: 'no teacher chosen' }) }, ...(teachers.data?.users ?? []).map(x => ({ value: String(x.id), label: x.name }))];

  return (
    <AdminShell title={t('Add class')} onBack={() => navigation.goBack()}>
      <FormBanner message={save.error} />
      {teachers.error ? <FormBanner message={teachers.error} /> : null}
      <Entrance index={0} style={{ gap: 12 }}>
        <AuthField label={t('GRADE', { ctx: 'school year, e.g. Grade 10' })} icon="school" value={grade} onChangeText={setGrade} placeholder={t('e.g. 8')} autoCapitalize="characters" maxLength={LIMITS.grade} error={err('grade')} />
        <AuthField label={t('SECTION')} icon="school" value={section} onChangeText={setSection} placeholder={t('e.g. A')} autoCapitalize="characters" maxLength={LIMITS.section} error={err('section')} />
        <AuthField label={t('ACADEMIC YEAR (OPTIONAL)')} icon="school" value={year} onChangeText={setYear} placeholder="2026-27" maxLength={LIMITS.academicYear} error={err('academic_year')} />
        <ChipPicker label={t('CLASS TEACHER (OPTIONAL)')} options={options} value={teacherId} onChange={setTeacherId} error={err('class_teacher_id')} />
        {branches.length > 0 && (
          <ChipPicker
            label={t('BRANCH (OPTIONAL)')}
            options={[{ value: '', label: t('None', { ctx: 'no branch chosen' }) }, ...branches.map(b => ({ value: String(b.id), label: b.name }))]}
            value={branchId}
            onChange={setBranchId}
            error={err('branch_id')}
          />
        )}
      </Entrance>
      <Button label={t('Create class')} variant="primary" onPress={submit} loading={save.submitting} style={{ marginTop: 12 }} />
    </AdminShell>
  );
};
