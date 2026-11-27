import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StudentStackParamList } from '../../types';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { Chip } from '../../components/common/Chip';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { FormBanner } from '../../components/common/FormBanner';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { pick, isErrorWithCode, errorCodes, types } from '@react-native-documents/picker';
import { StudentApi, ApiError, resolveMediaUrl, type PickedFile, openExternalUrl } from '../../api';
import { groupLabel, daysMessage, groupOf, longDate } from './assignmentUtils';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';
import { CharCount } from '../../components/common/CharCount';

type Props = NativeStackScreenProps<StudentStackParamList, 'AssignmentDetail'>;

// Same limits the API enforces on `file` (storage/upload-rules.ts, 'doc').
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const ALLOWED_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'zip'];
const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  zip: 'application/zip',
};
const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

const VARIANT = { submitted: 'success', pending: 'warning', overdue: 'danger' } as const;

export const AssignmentDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const { assignmentId, title } = route.params;
  const { t, locale } = useT('student');
  const { data, loading, error, refetch, setData } = useApi(signal => StudentApi.assignment(assignmentId, signal), [assignmentId]);
  const submit = useAsyncAction();
  const [note, setNote] = useState('');
  const [filled, setFilled] = useState(false);
  const [file, setFile] = useState<(PickedFile & { size: number | null }) | null>(null);

  // Pre-fill the earlier note on resubmit (legacy assignment.blade.php:220).
  useEffect(() => {
    if (data && !filled) {
      setNote(data.submission?.note ?? '');
      setFilled(true);
    }
  }, [data, filled]);

  const a = data?.assignment;
  const sub = data?.submission ?? null;
  const g = groupOf(data?.status ?? 'pending');

  const chooseFile = async () => {
    try {
      const [picked] = await pick({
        type: [types.pdf, types.doc, types.docx, types.xls, types.xlsx, types.ppt, types.pptx, types.plainText, types.zip],
        mode: 'import',
      });
      const name = picked.name ?? 'submission';
      const ext = extOf(name);
      if (!ALLOWED_EXT.includes(ext)) {
        Alert.alert(t('Unsupported file'), t('Attach a {types} file.', { types: ALLOWED_EXT.join(', ') }));
        return;
      }
      if (picked.size != null && picked.size > MAX_FILE_BYTES) {
        Alert.alert(t('File too large'), t('The file may not be larger than 50 MB.'));
        return;
      }
      setFile({ uri: picked.uri, name, type: MIME_BY_EXT[ext] ?? picked.type ?? 'application/octet-stream', size: picked.size ?? null });
    } catch (err) {
      if (isErrorWithCode(err) && (err.code === errorCodes.OPERATION_CANCELED || err.code === errorCodes.IN_PROGRESS)) return;
      Alert.alert(t('Couldn’t open the file picker'), t('Please try again.'));
    }
  };

  const save = async () => {
    const upload = file ? { uri: file.uri, name: file.name, type: file.type } : undefined;
    const saved = await submit.run(() => StudentApi.submitAssignment(assignmentId, note.trim(), upload));
    if (saved) {
      setFile(null);
      setData(prev => (prev ? { ...prev, status: saved.status, submission: saved } : prev));
      Alert.alert(t('Saved'), t('Your submission was sent to your teacher.'));
    }
  };

  const noteError = submit.errorObject instanceof ApiError ? submit.errorObject.fieldError('note') : undefined;
  const fileError = submit.errorObject instanceof ApiError ? submit.errorObject.fieldError('file') : undefined;
  const attachment = resolveMediaUrl(a?.attachment_url);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />
      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle} numberOfLines={1}>{a?.title ?? title ?? t('Assignment')}</Text>
        <View style={styles.spacer} />
      </View>

      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : a ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.name}>{a.title}</Text>
              <Chip label={data?.status === 'graded' ? t('Graded', { ctx: 'assignment status, marks given' }) : groupLabel(g, t)} variant={VARIANT[g]} small />
            </View>
            <Text style={styles.meta}>
              {[a.subject, a.teacher && t('by {teacher}', { teacher: a.teacher }), t('{n} marks', { n: a.max_marks })].filter(Boolean).join(' · ')}
            </Text>
            <Text style={styles.meta}>{t('Due {date}', { date: longDate(a.due_date, locale) })}</Text>
            {!sub && daysMessage(a, t) ? <Text style={[styles.msg, g === 'overdue' && styles.late]}>{daysMessage(a, t)}</Text> : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.section}>{t('Instructions')}</Text>
            <Text style={styles.body}>{a.description || t('No instructions.')}</Text>
            {attachment ? (
              <TouchableOpacity onPress={() => openExternalUrl(attachment)}>
                <Text style={styles.link}>{t("Open teacher's attachment ↗")}</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {sub ? (
            <View style={styles.card}>
              <Text style={styles.section}>{t('Your submission')}</Text>
              <Text style={styles.meta}>{t('Submitted {date}', { date: longDate(sub.submitted_at, locale), ctx: 'when the work was handed in' })}</Text>
              {sub.note ? <Text style={styles.body}>{sub.note}</Text> : null}
              {sub.file_url ? (
                <TouchableOpacity onPress={() => openExternalUrl(resolveMediaUrl(sub.file_url))}>
                  <Text style={styles.link}>{t('📎 View your file ↗')}</Text>
                </TouchableOpacity>
              ) : null}
              {sub.status === 'graded' ? (
                <View style={styles.grade}>
                  <Text style={styles.gradeScore}>{sub.score}/{a.max_marks}</Text>
                  {sub.feedback ? <Text style={styles.body}>“{sub.feedback}”</Text> : null}
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.section}>{sub ? t('Resubmit') : t('Submit your work')}</Text>
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder={t('Note for your teacher (optional)')}
              placeholderTextColor={Colors.text3}
              multiline
              maxLength={LIMITS.assignmentNote}
              textAlignVertical="top"
            />
            <CharCount value={note} max={LIMITS.assignmentNote} />
            {noteError ? <Text style={styles.late}>{noteError}</Text> : null}
            {file ? (
              <View style={styles.fileRow}>
                <Text style={styles.fileName} numberOfLines={1}>📎 {file.name}</Text>
                <TouchableOpacity onPress={() => setFile(null)} disabled={submit.submitting} hitSlop={8}>
                  <Text style={styles.remove}>{t('Remove')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Button label={t('Attach a file')} variant="outline" onPress={chooseFile} disabled={submit.submitting} />
            )}
            {fileError ? <Text style={styles.late}>{fileError}</Text> : null}
            <Text style={styles.hint}>
              {t('PDF, Word, Excel, PowerPoint, text or zip, up to 50 MB. Resubmitting replaces your note and keeps your earlier file unless you attach a new one.')}
            </Text>
            <FormBanner message={submit.errorObject instanceof ApiError && submit.errorObject.kind === 'validation' ? null : submit.error} />
            <Button label={submit.submitting ? t('Sending…') : sub ? t('Resubmit') : t('Submit', { ctx: 'button: hand in assignment' })} loading={submit.submitting} onPress={save} />
          </View>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  topbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.text },
  topTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: Colors.text, textAlign: 'center', marginHorizontal: 8 },
  spacer: { width: 36 },
  scroll: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14, gap: 6, ...Shadow.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 16, fontWeight: '800', color: Colors.text },
  meta: { fontSize: 12, color: Colors.text2 },
  msg: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  late: { fontSize: 12, fontWeight: '700', color: Colors.danger },
  section: { fontSize: 12, fontWeight: '800', color: Colors.text3, letterSpacing: 0.5, textTransform: 'uppercase' },
  body: { fontSize: 13, color: Colors.text, lineHeight: 20 },
  link: { fontSize: 13, fontWeight: '700', color: Colors.primaryDark, marginTop: 4 },
  grade: { backgroundColor: Colors.successLight, borderRadius: Radius.md, padding: 10, gap: 4, marginTop: 4 },
  gradeScore: { fontSize: 18, fontWeight: '900', color: Colors.success },
  input: { minHeight: 90, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: 10, fontSize: 13, color: Colors.text, backgroundColor: Colors.white },
  fileRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: Colors.bg2, borderRadius: Radius.md, padding: 10 },
  fileName: { flex: 1, fontSize: 13, color: Colors.text },
  remove: { fontSize: 12, fontWeight: '800', color: Colors.danger },
  hint: { fontSize: 11, color: Colors.text3, lineHeight: 16, marginBottom: 6 },
});
