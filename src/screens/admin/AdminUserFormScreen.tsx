/**
 * School Admin · Add / edit user. Create (role from the Users tab) wired to
 * POST /admin/users, with the school's seat usage (GET /admin/users/seats) for
 * students and teachers; edit wired to GET + PATCH /admin/users/:id, with an
 * enable/disable action (POST /admin/users/:id/toggle) and, for parents and
 * students, their parent links. 422 field errors show inline under each field.
 */
import React, { useState } from 'react';
import { View, Alert, StyleSheet, Share } from 'react-native';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../../components/common/Button';
import { NameField, EmailField, PhoneField, PasswordField, AuthField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { Entrance } from '../../components/common/anim';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi, type ApiAdminInvite, type ApiAdminSeats, type ApiAdminUserDetail, type ManagedUserRole } from '../../api/endpoints/admin';
import { AdminShell, ChipPicker, fieldError, useBranches, useRoleLabel } from './AdminShell';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme';
import { useT } from '../../i18n';
import { PasswordChecklist } from '../../components/common/PasswordChecklist';
import { LIMITS, USERNAME_RE, checkDob, checkEmail, checkNewPassword, checkPhone, maxLen, required } from '../../utils/inputLimits';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminUserForm'>;

export const AdminUserFormScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useT('admin');
  const { role: createRole, userId } = route.params;
  const detail = useApi(signal => (userId ? AdminApi.user(userId, signal) : Promise.resolve(null)), [userId]);
  const goBack = () => navigation.goBack();

  if (userId && detail.loading && !detail.data) {
    return <AdminShell title={t('Edit user')} onBack={goBack}><LoadingState /></AdminShell>;
  }
  if (userId && detail.error && !detail.data) {
    return <AdminShell title={t('Edit user')} onBack={goBack}><ErrorState message={detail.error} onRetry={detail.refetch} /></AdminShell>;
  }
  return (
    <UserForm
      initial={detail.data}
      role={createRole}
      onBack={goBack}
      onLinks={u => navigation.navigate('AdminUserLinks', { userId: u.id, name: u.name, role: u.role as 'parent' | 'student' })}
    />
  );
};

/** Seats used vs the cap for the role being created (students and teachers only). */
const SeatNote: React.FC<{ role: ManagedUserRole; seats: ApiAdminSeats | null | undefined }> = ({ role, seats }) => {
  const { t, locale } = useT('admin');
  if (!seats || role === 'parent' || role === 'branch_manager') return null;
  const used = role === 'student' ? seats.students_used : seats.teachers_used;
  const max = role === 'student' ? seats.students_max : seats.teachers_max;
  const n = (v: number) => v.toLocaleString(locale);
  const full = used >= max;
  const message =
    role === 'student'
      ? full
        ? t('Student limit reached ({used} of {max}). Contact BODHIRA AI to raise it.', { used: n(used), max: n(max) })
        : t('Student seats: {used} of {max} used.', { used: n(used), max: n(max) })
      : full
      ? t('Teacher limit reached ({used} of {max}). Contact BODHIRA AI to raise it.', { used: n(used), max: n(max) })
      : t('Teacher seats: {used} of {max} used.', { used: n(used), max: n(max) });
  return <FormBanner tone={full ? 'danger' : 'info'} message={message} />;
};

const UserForm: React.FC<{
  initial: ApiAdminUserDetail | null;
  role: ManagedUserRole;
  onBack: () => void;
  onLinks: (u: ApiAdminUserDetail) => void;
}> = ({ initial, role: createRole, onBack, onLinks }) => {
  const { t } = useT('admin');
  const roleLabel = useRoleLabel();
  const editing = !!initial;
  const role = (initial?.role as ManagedUserRole | null) ?? createRole;
  const { user } = useAuth();
  const isBranchManager = role === 'branch_manager';
  // Only an institution admin picks a branch; a branch manager's users go to its own branch.
  const { branches } = useBranches(isBranchManager);
  const [branchId, setBranchId] = useState(initial?.branch_id != null ? String(initial.branch_id) : '');
  const showBranch = user?.role === 'admin' && branches.length > 0;
  const seats = useApi(signal => (editing ? Promise.resolve(null) : AdminApi.seats(signal)), [editing]);

  const [name, setName] = useState(initial?.name ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [username, setUsername] = useState(initial?.username ?? '');
  const [gender, setGender] = useState(initial?.gender ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? '');
  const [dob, setDob] = useState(initial?.dob ?? '');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState(initial?.status ?? 'active');
  // not in legacy (2026-12-06): students, teachers and parents can be invited to set their own password.
  const invitable = role === 'student' || role === 'teacher' || role === 'parent';
  const [access, setAccess] = useState<'password' | 'invite'>('password');
  const inviting = !editing && invitable && access === 'invite';
  const resend = useAsyncAction();

  const save = useAsyncAction();
  const toggle = useAsyncAction();
  const [local, setLocal] = useState<Record<string, string>>({});
  const err = (f: string) => local[f] ?? fieldError(save.errorObject, f);

  const genders = [
    { value: '', label: t('Not set', { ctx: 'gender not given' }) },
    { value: 'male', label: t('Male') },
    { value: 'female', label: t('Female') },
    { value: 'other', label: t('Other', { ctx: 'gender' }) },
  ];
  const addLabel =
    role === 'student' ? t('Add student') : role === 'teacher' ? t('Add teacher') : role === 'branch_manager' ? t('Add branch manager') : t('Add parent');
  const statusLabel =
    status === 'active' ? t('Active', { ctx: 'user account status' }) : status === 'invited' ? t('Invited', { ctx: 'user account status' }) : t('Inactive', { ctx: 'user account status' });

  /** How the invite went out; the link can be shared from here when no message was sent. */
  const announce = (i: ApiAdminInvite, after?: () => void) => {
    const how =
      i.sent.email && i.sent.whatsapp
        ? t('Invite sent by email and WhatsApp.')
        : i.sent.email
          ? t('Invite sent by email.')
          : i.sent.whatsapp
            ? t('Invite sent by WhatsApp.')
            : t('No message was sent (no email, or WhatsApp is not set up). Share the invite link yourself.');
    Alert.alert(t('Invite ready'), how, [
      { text: t('Share link'), onPress: () => { Share.share({ message: i.url }).catch(() => {}).finally(after); } },
      { text: t('Done'), onPress: after },
    ]);
  };

  const resendInvite = async () => {
    if (!initial) return;
    const i = await resend.run(() => AdminApi.resendInvite(initial.id));
    if (i) announce(i);
  };

  const submit = async () => {
    const found: Record<string, string> = {};
    const checks: [string, string | null][] = [
      ['name', required(name) ?? maxLen(name.trim(), LIMITS.nameRegister)],
      ['email', checkEmail(email, LIMITS.email, { required: false })],
      ['phone', checkPhone(phone, { required: false })],
      ['username', !editing && username.trim() && !USERNAME_RE.test(username.trim()) ? t('Use letters, numbers, dots, dashes and underscores only.') : null],
      ['grade', maxLen(grade.trim(), LIMITS.grade)],
      ['dob', checkDob(dob)],
      ['branch_id', isBranchManager && showBranch && !branchId ? t('Choose a branch for the Branch Manager.') : null],
      ['password', (!editing && !inviting) || password ? checkNewPassword(password) : null],
    ];
    checks.forEach(([f, m]) => { if (m) found[f] = m; });
    setLocal(found);
    if (Object.keys(found).length) return;
    const common = {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      role,
      gender,
      grade: role === 'student' ? grade.trim() : '',
      dob: dob.trim(),
      ...(showBranch ? { branch_id: branchId ? Number(branchId) : null } : {}),
    };
    const done = await save.run(() =>
      initial
        ? AdminApi.updateUser(initial.id, { ...common, ...(password ? { password } : {}) })
        : AdminApi.createUser({ ...common, username: username.trim(), ...(inviting ? { invite: true } : { password }) }),
    );
    const invite = (done as { invite?: ApiAdminInvite | null } | undefined)?.invite;
    if (invite) announce(invite, onBack);
    else if (done) onBack();
    else if (!initial) seats.refetch();
  };

  const confirmToggle = () => {
    if (!initial) return;
    const disabling = status === 'active';
    Alert.alert(
      disabling ? t('Disable user') : t('Enable user'),
      disabling ? t('{name} will no longer be able to sign in.', { name: initial.name }) : t('{name} will be able to sign in again.', { name: initial.name }),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: disabling ? t('Disable') : t('Enable'),
          style: disabling ? 'destructive' : 'default',
          onPress: async () => {
            const r = await toggle.run(() => AdminApi.toggleUser(initial.id));
            if (r) setStatus(r.status);
          },
        },
      ],
    );
  };

  const roleError = err('role');

  return (
    <AdminShell
      title={editing ? t('Edit user') : addLabel}
      subtitle={editing ? `${roleLabel(role)} · ${statusLabel}` : undefined}
      onBack={onBack}
    >
      {!editing ? <SeatNote role={role} seats={seats.data} /> : null}
      {/* A seat-limit 422 comes on `role`, which has no input of its own. */}
      <FormBanner message={roleError ?? save.error} />
      <FormBanner message={toggle.error} />

      <Entrance index={0} style={styles.fields}>
        <NameField label={t('FULL NAME')} value={name} onChangeText={setName} placeholder={t('Full name')} maxLength={LIMITS.nameRegister} error={err('name')} />
        <EmailField label={t('EMAIL ADDRESS')} value={email} onChangeText={setEmail} placeholder="name@school.edu" maxLength={LIMITS.email} error={err('email')} />
        <PhoneField label={t('MOBILE NUMBER')} value={phone} onChangeText={setPhone} placeholder="98765 43210" error={err('phone')} />
        {!editing && (
          <AuthField
            label={role === 'student' ? t('USERNAME (OPTIONAL, MADE FOR YOU IF BLANK)') : t('USERNAME (OPTIONAL)')}
            icon="user"
            value={username}
            onChangeText={setUsername}
            placeholder={t('username', { ctx: 'placeholder for a sign-in name' })}
            autoCapitalize="none"
            maxLength={LIMITS.username}
            error={err('username')}
          />
        )}
        {showBranch && (
          <ChipPicker
            label={isBranchManager ? t('BRANCH') : t('BRANCH (OPTIONAL)')}
            options={[...(isBranchManager ? [] : [{ value: '', label: t('None', { ctx: 'no branch chosen' }) }]), ...branches.map(b => ({ value: String(b.id), label: b.name }))]}
            value={branchId}
            onChange={setBranchId}
            error={err('branch_id')}
          />
        )}
        <ChipPicker label={t('GENDER')} options={genders} value={gender} onChange={setGender} error={err('gender')} />
        {role === 'student' && (
          <AuthField label={t('GRADE', { ctx: 'school year, e.g. Grade 10' })} icon="school" value={grade} onChangeText={setGrade} placeholder={t('e.g. 8')} autoCapitalize="characters" maxLength={LIMITS.grade} error={err('grade')} />
        )}
        <AuthField label={t('DATE OF BIRTH (YYYY-MM-DD)')} icon="calendar" value={dob} onChangeText={setDob} placeholder="2012-04-30" keyboardType="numbers-and-punctuation" maxLength={LIMITS.date} error={err('dob')} />
        {!editing && invitable ? (
          <ChipPicker
            label={t('HOW THEY SIGN IN')}
            options={[{ value: 'password', label: t('Set a password') }, { value: 'invite', label: t('Send invite instead') }]}
            value={access}
            onChange={v => setAccess(v as 'password' | 'invite')}
          />
        ) : null}
        {inviting ? (
          <FormBanner tone="info" message={t('They get a link by email or WhatsApp to set their own password.')} />
        ) : (
          <>
            <PasswordField
              newPassword
              label={editing ? t('NEW PASSWORD (LEAVE BLANK TO KEEP)') : t('PASSWORD')}
              value={password}
              onChangeText={setPassword}
              placeholder={t('At least 6 characters')}
              error={err('password')}
            />
            <PasswordChecklist value={password} />
          </>
        )}
      </Entrance>

      <Button label={editing ? t('Save changes') : addLabel} variant="primary" onPress={submit} loading={save.submitting} style={styles.mt12} />
      {editing && initial && (role === 'parent' || role === 'student') ? (
        <Button
          label={role === 'parent' ? t('Linked children') : t('Linked parents')}
          variant="outline"
          icon={<Icon name="group" size={15} color={Colors.brand} />}
          onPress={() => onLinks(initial)}
        />
      ) : null}
      {editing && initial && invitable && status === 'invited' ? (
        <>
          <FormBanner message={resend.error} />
          <Button label={t('Resend invite')} variant="outline" icon={<Icon name="send" size={15} color={Colors.brand} />} onPress={resendInvite} loading={resend.submitting} />
        </>
      ) : null}
      {editing && (
        <View>
          <Button
            label={status === 'active' ? t('Disable user') : t('Enable user')}
            variant={status === 'active' ? 'danger' : 'success'}
            onPress={confirmToggle}
            loading={toggle.submitting}
          />
        </View>
      )}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  fields: { gap: 12 },
  mt12: { marginTop: 12 },
});
