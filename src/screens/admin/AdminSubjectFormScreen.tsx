/**
 * Admin · Add / edit subject. POST /admin/subjects, PATCH /admin/subjects/:id
 * (name required, is_active boolean) and DELETE /admin/subjects/:id. 422 errors
 * show inline.
 */
import React, { useState } from 'react';
import { Alert } from 'react-native';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from '../../components/common/Button';
import { AuthField } from '../../components/common/AuthField';
import { FormBanner } from '../../components/common/FormBanner';
import { Entrance } from '../../components/common/anim';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi } from '../../api/endpoints/admin';
import { AdminShell, ChipPicker, fieldError } from './AdminShell';

const STATUS = [
  { value: '1', label: 'Active' },
  { value: '0', label: 'Inactive' },
];

export const AdminSubjectFormScreen: React.FC<NativeStackScreenProps<AdminStackParamList, 'AdminSubjectForm'>> = ({ navigation, route }) => {
  const subject = route.params?.subject;
  const editing = !!subject;

  const [name, setName] = useState(subject?.name ?? '');
  const [grade, setGrade] = useState(subject?.grade ?? '');
  const [icon, setIcon] = useState(subject?.icon ?? '');
  const [color, setColor] = useState(subject?.color ?? '');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(subject?.is_active === false ? '0' : '1');

  const save = useAsyncAction();
  const del = useAsyncAction();
  const err = (f: string) => fieldError(save.errorObject, f);

  const submit = async () => {
    const body = { name: name.trim(), grade: grade.trim(), icon: icon.trim(), color: color.trim(), ...(description.trim() ? { description: description.trim() } : {}) };
    const r = await save.run(() => (subject ? AdminApi.updateSubject(subject.id, { ...body, is_active: active === '1' }) : AdminApi.createSubject(body)));
    if (r) navigation.goBack();
  };

  const confirmDelete = () => {
    if (!subject) return;
    Alert.alert(`Delete ${subject.name}?`, 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const r = await del.run(() => AdminApi.deleteSubject(subject.id));
          if (r) navigation.goBack();
        },
      },
    ]);
  };

  return (
    <AdminShell title={editing ? 'Edit subject' : 'Add subject'} onBack={() => navigation.goBack()}>
      <FormBanner message={save.error} />
      <FormBanner message={del.error} />
      <Entrance index={0} style={{ gap: 12 }}>
        <AuthField label="NAME" icon="book" value={name} onChangeText={setName} placeholder="e.g. Mathematics" autoCapitalize="words" maxLength={120} error={err('name')} />
        <AuthField label="GRADE (OPTIONAL)" icon="school" value={grade} onChangeText={setGrade} placeholder="e.g. 8" autoCapitalize="characters" maxLength={10} error={err('grade')} />
        <AuthField label="ICON (EMOJI, OPTIONAL)" value={icon} onChangeText={setIcon} placeholder="📘" maxLength={8} error={err('icon')} />
        <AuthField label="COLOUR (OPTIONAL)" value={color} onChangeText={setColor} placeholder="#C49560" autoCapitalize="none" maxLength={20} error={err('color')} />
        {!editing && (
          <AuthField label="DESCRIPTION (OPTIONAL)" value={description} onChangeText={setDescription} placeholder="Short description" multiline error={err('description')} />
        )}
        {editing && <ChipPicker label="STATUS" options={STATUS} value={active} onChange={setActive} error={err('is_active')} />}
      </Entrance>
      <Button label={editing ? 'Save changes' : 'Add subject'} variant="primary" onPress={submit} loading={save.submitting} style={{ marginTop: 12 }} />
      {editing && <Button label="Delete subject" variant="danger" onPress={confirmDelete} loading={del.submitting} />}
    </AdminShell>
  );
};
