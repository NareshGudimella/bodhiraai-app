/**
 * Admin · Add / edit user. Create (role from the Users tab) wired to
 * POST /admin/users; edit wired to GET + PATCH /admin/users/:id, with an
 * enable/disable action on POST /admin/users/:id/toggle. 422 field errors show
 * inline under each field.
 */
import React, { useState } from 'react';
import { View, Text, Alert } from 'react-native';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../../components/common/Button';
import { NameField, EmailField, PhoneField, PasswordField, AuthField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { Entrance } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi, type ApiAdminUserDetail, type ManagedUserRole } from '../../api/endpoints/admin';
import { AdminShell, ChipPicker, fieldError } from './AdminShell';
import { Colors } from '../../theme';

const ROLE_LABEL: Record<ManagedUserRole, string> = { student: 'student', teacher: 'teacher', parent: 'parent' };
const GENDERS = [
  { value: '', label: 'Not set' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

export const AdminUserFormScreen: React.FC<NativeStackScreenProps<AdminStackParamList, 'AdminUserForm'>> = ({ navigation, route }) => {
  const { role: createRole, userId } = route.params;
  const detail = useApi(signal => (userId ? AdminApi.user(userId, signal) : Promise.resolve(null)), [userId]);
  const goBack = () => navigation.goBack();

  if (userId && detail.loading && !detail.data) {
    return <AdminShell title="Edit user" onBack={goBack}><LoadingState /></AdminShell>;
  }
  if (userId && detail.error && !detail.data) {
    return <AdminShell title="Edit user" onBack={goBack}><ErrorState message={detail.error} onRetry={detail.refetch} /></AdminShell>;
  }
  return <UserForm initial={detail.data} role={createRole} onBack={goBack} />;
};

const UserForm: React.FC<{ initial: ApiAdminUserDetail | null; role: ManagedUserRole; onBack: () => void }> = ({ initial, role: createRole, onBack }) => {
  const editing = !!initial;
  const role = (initial?.role as ManagedUserRole | null) ?? createRole;

  const [name, setName] = useState(initial?.name ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [username, setUsername] = useState(initial?.username ?? '');
  const [gender, setGender] = useState(initial?.gender ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? '');
  const [dob, setDob] = useState(initial?.dob ?? '');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState(initial?.status ?? 'active');

  const save = useAsyncAction();
  const toggle = useAsyncAction();
  const err = (f: string) => fieldError(save.errorObject, f);

  const submit = async () => {
    const common = {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      role,
      gender,
      grade: role === 'student' ? grade.trim() : '',
      dob: dob.trim(),
    };
    const done = await save.run(() =>
      initial
        ? AdminApi.updateUser(initial.id, { ...common, ...(password ? { password } : {}) })
        : AdminApi.createUser({ ...common, username: username.trim(), password }),
    );
    if (done) onBack();
  };

  const confirmToggle = () => {
    if (!initial) return;
    const disabling = status === 'active';
    Alert.alert(
      disabling ? 'Disable user' : 'Enable user',
      disabling ? `${initial.name} will no longer be able to sign in.` : `${initial.name} will be able to sign in again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: disabling ? 'Disable' : 'Enable',
          style: disabling ? 'destructive' : 'default',
          onPress: async () => {
            const r = await toggle.run(() => AdminApi.toggleUser(initial.id));
            if (r) setStatus(r.status);
          },
        },
      ],
    );
  };


  return (
    <AdminShell
      title={editing ? 'Edit user' : `Add ${ROLE_LABEL[role]}`}
      subtitle={editing ? `${role.charAt(0).toUpperCase()}${role.slice(1)} · ${status === 'active' ? 'Active' : 'Inactive'}` : undefined}
      onBack={onBack}
    >
      <FormBanner message={save.error} />
      <FormBanner message={toggle.error} />

      <Entrance index={0} style={{ gap: 12 }}>
        <NameField label="FULL NAME" value={name} onChangeText={setName} placeholder="Full name" maxLength={120} error={err('name')} />
        <EmailField label="EMAIL ADDRESS" value={email} onChangeText={setEmail} placeholder="name@school.edu" maxLength={160} error={err('email')} />
        <PhoneField label="MOBILE NUMBER" value={phone} onChangeText={setPhone} placeholder="98765 43210" error={err('phone')} />
        {!editing && (
          <AuthField
            label={role === 'student' ? 'USERNAME (OPTIONAL, GENERATED IF BLANK)' : 'USERNAME (OPTIONAL)'}
            icon="user"
            value={username}
            onChangeText={setUsername}
            placeholder="username"
            autoCapitalize="none"
            maxLength={40}
            error={err('username')}
          />
        )}
        <ChipPicker label="GENDER" options={GENDERS} value={gender} onChange={setGender} error={err('gender')} />
        {role === 'student' && (
          <AuthField label="GRADE" icon="school" value={grade} onChangeText={setGrade} placeholder="e.g. 8" autoCapitalize="characters" maxLength={10} error={err('grade')} />
        )}
        <AuthField label="DATE OF BIRTH (YYYY-MM-DD)" icon="calendar" value={dob} onChangeText={setDob} placeholder="2012-04-30" keyboardType="numbers-and-punctuation" maxLength={10} error={err('dob')} />
        <PasswordField
          newPassword
          label={editing ? 'NEW PASSWORD (LEAVE BLANK TO KEEP)' : 'PASSWORD'}
          value={password}
          onChangeText={setPassword}
          placeholder="At least 6 characters"
          error={err('password')}
        />
        {fieldError(save.errorObject, 'role') ? <Text style={{ color: Colors.danger, fontSize: 12 }}>{fieldError(save.errorObject, 'role')}</Text> : null}
      </Entrance>

      <Button label={editing ? 'Save changes' : `Add ${ROLE_LABEL[role]}`} variant="primary" onPress={submit} loading={save.submitting} style={{ marginTop: 12 }} />
      {editing && (
        <View>
          <Button
            label={status === 'active' ? 'Disable user' : 'Enable user'}
            variant={status === 'active' ? 'danger' : 'success'}
            onPress={confirmToggle}
            loading={toggle.submitting}
          />
        </View>
      )}
    </AdminShell>
  );
};
