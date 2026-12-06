/**
 * Not in legacy (2026-12-06): Teacher · Study notes. The teacher's own notes (GET /notes, shown with the
 * student NotesList), an upload form (classes and subjects from GET /notes/options, POST /notes multipart;
 * the file picker and limits follow the assignment submission) and delete (DELETE /notes/{id}).
 * New notes are published at once, so the class's students are notified.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, StyleSheet } from 'react-native';
import { pick, isErrorWithCode, errorCodes, types } from '@react-native-documents/picker';
import { Button } from '../../components/common/Button';
import { AuthField } from '../../components/common/AuthField';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi, type PickedFile } from '../../api';
import type { TeacherNote } from '../../api/endpoints/teacher';
import { NotesList } from '../student/NotesScreen';
import { useT } from '../../i18n';
import { maxLen, required } from '../../utils/inputLimits';
import { TeacherScreen, ChoiceRow, FieldLabel, kit, fieldErr } from './teacherKit';

// Same rules the API enforces (notes.service.ts NOTE_FILE_RULE): documents 50 MB, images 10 MB.
const DOC_EXT = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'];
const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp'];
const MB = 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

export const TeacherNotesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('teacher');
  const list = useApi(signal => TeacherApi.notes(signal), []);
  const remove = useAsyncAction();

  const confirmDelete = (n: TeacherNote) =>
    Alert.alert(t('Delete this note?'), t('Students will no longer see “{title}”.', { title: n.title }), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete', { ctx: 'button: delete a note' }),
        style: 'destructive',
        onPress: async () => {
          if (await remove.run(() => TeacherApi.deleteNote(n.id))) list.refetch();
        },
      },
    ]);

  const form = <UploadForm onUploaded={list.refetch} />;
  const rows = list.data ?? [];
  return (
    <TeacherScreen title={t('Study notes')} onBack={() => navigation.goBack()}>
      {remove.error ? <Text style={kit.errorText}>{remove.error}</Text> : null}
      {list.loading && !list.data ? (
        <LoadingState />
      ) : list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.refetch} />
      ) : rows.length === 0 ? (
        <ScrollView contentContainerStyle={kit.scroll} keyboardShouldPersistTaps="handled">
          {form}
          <EmptyState icon="book" title={t('No notes yet')} sub={t('Upload notes for your classes; students see them in the app.')} />
        </ScrollView>
      ) : (
        <NotesList rows={rows} refreshing={list.refreshing} onRefresh={list.refetch} onDelete={n => confirmDelete(n as TeacherNote)} header={form} />
      )}
    </TeacherScreen>
  );
};

/** "Upload a note": collapsed to a button until opened. */
const UploadForm: React.FC<{ onUploaded: () => void }> = ({ onUploaded }) => {
  const { t } = useT('teacher');
  const [open, setOpen] = useState(false);
  const options = useApi(signal => (open ? TeacherApi.noteOptions(signal) : Promise.resolve(null)), [open]);
  const classes = options.data ?? [];
  const [classId, setClassId] = useState<number | null>(null);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<PickedFile | null>(null);
  const [local, setLocal] = useState<Record<string, string>>({});
  const submit = useAsyncAction();
  const e = (f: string) => local[f] ?? fieldErr(submit.errorObject, f);

  useEffect(() => {
    const first = options.data?.[0];
    if (classId == null && first) setClassId(first.id);
  }, [classId, options.data]);
  useEffect(() => setSubjectId(null), [classId]);
  const subjects = classes.find(c => c.id === classId)?.subjects ?? [];

  if (!open) {
    return <Button label={t('Upload a note')} variant="primary" onPress={() => setOpen(true)} />;
  }

  const chooseFile = async () => {
    try {
      const [picked] = await pick({
        type: [types.pdf, types.doc, types.docx, types.ppt, types.pptx, types.xls, types.xlsx, types.images],
        mode: 'import',
      });
      const name = picked.name ?? 'note';
      const ext = extOf(name);
      if (![...DOC_EXT, ...IMAGE_EXT].includes(ext)) {
        Alert.alert(t('Unsupported file'), t('Attach a {types} file.', { types: [...DOC_EXT, ...IMAGE_EXT].join(', ') }));
        return;
      }
      const limit = IMAGE_EXT.includes(ext) ? 10 : 50;
      if (picked.size != null && picked.size > limit * MB) {
        Alert.alert(t('File too large'), t('The file may not be larger than {n} MB.', { n: limit }));
        return;
      }
      setFile({ uri: picked.uri, name, type: MIME_BY_EXT[ext] ?? picked.type ?? 'application/octet-stream' });
    } catch (err) {
      if (isErrorWithCode(err) && (err.code === errorCodes.OPERATION_CANCELED || err.code === errorCodes.IN_PROGRESS)) return;
      Alert.alert(t('Couldn’t open the file picker'), t('Please try again.'));
    }
  };

  const onSubmit = async () => {
    if (classId == null) return;
    const found: Record<string, string> = {};
    const checks: [string, string | null][] = [
      ['title', required(title) ?? maxLen(title.trim(), 160)],
      ['description', maxLen(description.trim(), 5000)],
      ['file', file ? null : t('Choose a file to upload.')],
    ];
    checks.forEach(([f, m]) => { if (m) found[f] = m; });
    setLocal(found);
    if (Object.keys(found).length || !file) return;
    const res = await submit.run(() =>
      TeacherApi.createNote({ class_id: classId, subject_id: subjectId, title: title.trim(), description: description.trim() }, file),
    );
    if (res) {
      setTitle('');
      setDescription('');
      setFile(null);
      setOpen(false);
      onUploaded();
      Alert.alert(t('Note uploaded'), t('Students in the class have been notified.'));
    }
  };

  const generic = submit.error && !['class_id', 'subject_id', 'title', 'description', 'file'].some(f => e(f)) ? submit.error : null;

  return (
    <View style={kit.card}>
      {options.loading && !options.data ? (
        <LoadingState />
      ) : options.error && !options.data ? (
        <ErrorState message={options.error} onRetry={options.refetch} />
      ) : classes.length === 0 ? (
        <EmptyState icon="library" title={t('No classes yet')} sub={t('You need a class to share notes with.')} />
      ) : (
        <View style={styles.form}>
          <FieldLabel error={e('class_id')}>{t('CLASS', { ctx: 'a section of students, e.g. 10-A' })}</FieldLabel>
          <ChoiceRow choices={classes.map(c => ({ value: c.id, label: c.label }))} value={classId} onChange={setClassId} />
          {subjects.length > 0 && (
            <>
              <FieldLabel error={e('subject_id')}>{t('SUBJECT (OPTIONAL)')}</FieldLabel>
              <ChoiceRow choices={subjects.map(s => ({ value: s.id, label: s.name }))} value={subjectId} onChange={v => setSubjectId(v === subjectId ? null : v)} />
            </>
          )}
          <AuthField label={t('TITLE')} icon="clipboard" value={title} onChangeText={setTitle} maxLength={160} autoCapitalize="sentences" autoCorrect error={e('title')} />
          <AuthField label={t('DESCRIPTION (OPTIONAL)')} icon="edit" value={description} onChangeText={setDescription} multiline maxLength={5000} autoCorrect error={e('description')} />
          <FieldLabel error={e('file')}>{t('FILE')}</FieldLabel>
          <Button label={file ? file.name : t('Choose a file')} variant="outline" onPress={chooseFile} />
          {generic ? <Text style={kit.errorText}>{generic}</Text> : null}
          <Button label={submit.submitting ? t('Uploading…') : t('Upload')} variant="primary" loading={submit.submitting} onPress={onSubmit} />
          <Button label={t('Cancel')} variant="outline" onPress={() => setOpen(false)} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  form: { gap: 12 },
});
