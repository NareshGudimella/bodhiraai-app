/**
 * Teacher · Add / edit a student in a class roster.
 *   add:  POST   /teacher/classes/{class}/students
 *   edit: PUT    /teacher/classes/{class}/students/{student}
 *         PATCH  .../status   (active / on hold / blocked)
 *         DELETE .../{student} (permanently deletes the account)
 * 422 field errors show under their fields. Date of birth is typed (YYYY-MM-DD).
 * The Students tab refreshes the roster when this screen closes.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { Button } from '../../components/common/Button';
import { AuthField, NameField, EmailField, PhoneField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi } from '../../api';
import type { StudentAccountStatus, StudentFormInput } from '../../api/endpoints/teacher';
import { useT } from '../../i18n';
import { PasswordChecklist } from '../../components/common/PasswordChecklist';
import { LIMITS, checkDob, checkEmail, checkNewPassword, checkPhone, maxLen, required } from '../../utils/inputLimits';
import { TeacherScreen, ChoiceRow, FieldLabel, kit, fieldErr } from './teacherKit';

type Gender = NonNullable<StudentFormInput['gender']>;

interface Params {
  classId: number;
  className: string;
  /** Present when editing. */
  studentId?: number;
  name?: string;
  roll?: string;
  status?: string;
}

const FIELDS = ['name', 'roll_no', 'email', 'phone', 'gender', 'dob', 'password', 'status'];

export const TeacherStudentFormScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t } = useT('teacher');
  const { classId, className, studentId } = route.params as Params;
  const editing = studentId != null;

  const profile = useApi(
    signal => (studentId != null ? TeacherApi.student(studentId, signal) : Promise.resolve(null)),
    [studentId],
  );
  const save = useAsyncAction();
  const statusAction = useAsyncAction();
  const removeAction = useAsyncAction();

  const [name, setName] = useState((route.params as Params).name ?? '');
  const [roll, setRoll] = useState((route.params as Params).roll ?? '');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [dob, setDob] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<string>((route.params as Params).status ?? 'active');

  // Edit: fill in the details the roster list doesn't carry.
  useEffect(() => {
    const s = profile.data?.student;
    if (!s) return;
    setName(s.name);
    setEmail(s.email ?? '');
    setPhone(s.phone ?? '');
    setGender(s.gender === 'male' || s.gender === 'female' || s.gender === 'other' ? s.gender : null);
    setDob(s.dob ?? '');
    setStatus(s.status);
  }, [profile.data]);

  const [local, setLocal] = useState<Record<string, string>>({});
  const e = (f: string) => local[f] ?? fieldErr(save.errorObject, f) ?? fieldErr(statusAction.errorObject, f);

  const onSave = async () => {
    const found: Record<string, string> = {};
    const checks: [string, string | null][] = [
      ['name', required(name) ?? maxLen(name.trim(), LIMITS.nameProfile)],
      ['roll_no', maxLen(roll.trim(), LIMITS.rollNoTeacher)],
      ['email', checkEmail(email, LIMITS.emailRoster, { required: false })],
      ['phone', checkPhone(phone, { required: false })],
      ['dob', checkDob(dob)],
      ['password', password ? checkNewPassword(password) : null],
    ];
    checks.forEach(([f, m]) => { if (m) found[f] = m; });
    setLocal(found);
    if (Object.keys(found).length) return;
    const input: StudentFormInput = {
      name: name.trim(),
      roll_no: roll.trim() || null,
      email: email.trim() || null,
      phone: phone.trim() || null,
      gender,
      dob: dob.trim() || null,
      password: password || null,
    };
    const row = await save.run(() =>
      studentId != null ? TeacherApi.updateStudent(classId, studentId, input) : TeacherApi.addStudent(classId, input),
    );
    if (!row) return;
    if (editing) {
      Alert.alert(t('Saved'), t('{name}’s details have been updated.', { name: row.name }), [{ text: t('OK'), onPress: () => navigation.goBack() }]);
    } else {
      Alert.alert(t('Student added'), t('{name} was added to {class}.', { name: row.name, class: className }), [
        { text: t('OK'), onPress: () => navigation.goBack() },
      ]);
    }
  };

  const changeStatus = (next: StudentAccountStatus) => {
    if (studentId == null || next === status) return;
    const msg =
      next === 'blocked'
        ? t('Block this student? They will not be able to sign in until reactivated.')
        : next === 'on_hold'
          ? t('Put this student on hold? Sign-in will be paused.')
          : t('Re-activate this student?');
    const title =
      next === 'blocked'
        ? t('Block student')
        : next === 'on_hold'
          ? t('Put student on hold')
          : t('Activate student');
    Alert.alert(title, msg, [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Confirm'),
        style: next === 'active' ? 'default' : 'destructive',
        onPress: async () => {
          const row = await statusAction.run(() => TeacherApi.setStudentStatus(classId, studentId, next));
          if (row) setStatus(row.status);
        },
      },
    ]);
  };

  const confirmRemove = () => {
    if (studentId == null) return;
    Alert.alert(
      t('Remove student'),
      t('Permanently delete {name}’s account? This cannot be undone.', { name: name || (route.params as Params).name || '' }),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Remove'),
          style: 'destructive',
          onPress: async () => {
            const done = await removeAction.run(async () => {
              await TeacherApi.removeStudent(classId, studentId);
              return true;
            });
            if (done) navigation.goBack();
          },
        },
      ],
    );
  };

  const fieldFailed = FIELDS.some(f => e(f));
  const banner = (save.error && !fieldFailed ? save.error : null) ?? statusAction.error ?? removeAction.error;

  return (
    <TeacherScreen
      title={editing ? t('Edit student') : t('Add student')}
      subtitle={className}
      onBack={() => navigation.goBack()}
    >
      {editing && profile.loading && !profile.data ? (
        <LoadingState />
      ) : editing && profile.error && !profile.data ? (
        <ErrorState message={profile.error} onRetry={profile.refetch} />
      ) : (
        <ScrollView contentContainerStyle={kit.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {banner ? <FormBanner message={banner} /> : null}

          <NameField label={t('FULL NAME')} value={name} onChangeText={setName} placeholder={t('e.g. Aarav Sharma')} maxLength={LIMITS.nameProfile} error={e('name')} />
          <AuthField
            label={t('ROLL NO (OPTIONAL)')}
            icon="user"
            value={roll}
            onChangeText={setRoll}
            placeholder="09A44"
            autoCapitalize="characters"
            maxLength={LIMITS.rollNoTeacher}
            error={e('roll_no')}
          />
          <EmailField label={t('EMAIL (OPTIONAL)')} value={email} onChangeText={setEmail} placeholder="name@example.com" maxLength={LIMITS.emailRoster} error={e('email')} />
          <PhoneField label={t('PHONE (OPTIONAL)')} value={phone} onChangeText={setPhone} placeholder="98765 43210" error={e('phone')} />

          <FieldLabel error={e('gender')}>{t('GENDER')}</FieldLabel>
          <ChoiceRow<Gender>
            choices={[
              { value: 'male', label: t('Male', { ctx: 'gender' }) },
              { value: 'female', label: t('Female', { ctx: 'gender' }) },
              { value: 'other', label: t('Other', { ctx: 'gender' }) },
            ]}
            value={gender}
            onChange={g => setGender(g === gender ? null : g)}
          />

          <View style={{ height: 14 }} />
          <AuthField
            label={t('DATE OF BIRTH (YYYY-MM-DD)')}
            icon="calendar"
            value={dob}
            onChangeText={setDob}
            placeholder="2012-06-30"
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            maxLength={10}
            error={e('dob')}
          />
          <AuthField
            label={editing ? t('NEW PASSWORD (OPTIONAL)') : t('PASSWORD (OPTIONAL)')}
            icon="lock"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="off"
            textContentType="newPassword"
            maxLength={LIMITS.passwordNew}
            error={e('password')}
          />
          <PasswordChecklist value={password} />
          {!editing ? (
            <Text style={kit.muted}>{t('A school login username is generated automatically. The grade is set from this class.')}</Text>
          ) : null}

          <View style={{ marginTop: 8 }}>
            <Button
              label={save.submitting ? t('Saving…') : editing ? t('Save changes') : t('Add student')}
              variant="primary"
              loading={save.submitting}
              onPress={onSave}
            />
          </View>

          {editing ? (
            <View style={[kit.card, { gap: 10, marginTop: 12 }]}>
              <Text style={kit.sectionTitle}>{t('Account status')}</Text>
              <ChoiceRow<string>
                choices={[
                  { value: 'active', label: t('Active', { ctx: 'student account status' }) },
                  { value: 'on_hold', label: t('On hold', { ctx: 'student account status' }) },
                  { value: 'blocked', label: t('Blocked', { ctx: 'student account status' }) },
                ]}
                value={status}
                onChange={v => changeStatus(v as StudentAccountStatus)}
              />
              <Text style={kit.muted}>{t('On hold pauses sign-in temporarily. Blocked denies access. Both can be undone with Active.')}</Text>
              <Button
                label={removeAction.submitting ? t('Removing…') : t('Remove student')}
                variant="danger"
                loading={removeAction.submitting}
                onPress={confirmRemove}
              />
            </View>
          ) : null}
        </ScrollView>
      )}
    </TeacherScreen>
  );
};
