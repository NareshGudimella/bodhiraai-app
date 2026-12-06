/**
 * Not in legacy (2026-12-05): Study notes. The student's published notes (pdf, documents, slides,
 * images) grouped by subject, with a search box. `NotesList` is shared with the parent's
 * child Notes screen. Open / Download hands the short-lived signed link to the system.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Icon } from '../../components/common/Icon';
import { SearchBar } from '../../components/common/SearchBar';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { StudentApi, openExternalUrl, type ApiStudyNote } from '../../api';
import { useT } from '../../i18n';

/** Case-insensitive match on title, description, subject, chapter and file name. */
export const matchNote = (n: ApiStudyNote, q: string) => {
  const needle = q.trim().toLowerCase();
  return !needle || [n.title, n.description, n.subject, n.chapter, n.file_name].some(x => (x ?? '').toLowerCase().includes(needle));
};

/** Notes grouped by subject (no subject last), keeping the newest-first order inside each group. */
export const groupNotes = (rows: ApiStudyNote[], general: string) => {
  const groups = new Map<string, ApiStudyNote[]>();
  for (const n of rows) groups.set(n.subject ?? general, [...(groups.get(n.subject ?? general) ?? []), n]);
  return [...groups].sort(([a], [b]) => (a === general ? 1 : b === general ? -1 : a.localeCompare(b)));
};

const PREVIEW = ['pdf', 'jpg', 'png', 'webp'];
const sizeLabel = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export const NotesList: React.FC<{
  rows: ApiStudyNote[];
  refreshing: boolean;
  onRefresh: () => void;
  /** not in legacy (2026-12-06): the teacher's own list adds a Delete button and a header (the upload form). */
  onDelete?: (n: ApiStudyNote) => void;
  header?: React.ReactNode;
}> = ({ rows, refreshing, onRefresh, onDelete, header }) => {
  const { t, locale } = useT('student');
  const [q, setQ] = useState('');
  const groups = groupNotes(rows.filter(n => matchNote(n, q)), t('General', { ctx: 'notes without a subject' }));
  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
    >
      {header}
      <SearchBar placeholder={t('Search notes')} value={q} onChangeText={setQ} />
      {groups.length === 0 ? (
        <Text style={styles.none}>{t('No notes match your search.')}</Text>
      ) : (
        groups.map(([subject, notes]) => (
          <View key={subject} style={styles.group}>
            <Text style={styles.groupTitle}>{subject}</Text>
            {notes.map(n => (
              <View key={n.id} style={styles.card}>
                <View style={styles.icon}><Icon name="book" size={20} color={Colors.primary} /></View>
                <View style={styles.info}>
                  <Text style={styles.title} numberOfLines={2}>{n.title}</Text>
                  {n.chapter ? <Text style={styles.meta} numberOfLines={1}>{n.chapter}</Text> : null}
                  {n.description ? <Text style={styles.desc} numberOfLines={3}>{n.description}</Text> : null}
                  <Text style={styles.meta}>
                    {[n.file_type.toUpperCase(), sizeLabel(n.size), n.created_at ? new Date(n.created_at).toLocaleDateString(locale) : null, n.created_by].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.open}
                  accessibilityRole="button"
                  accessibilityLabel={`${PREVIEW.includes(n.file_type) ? t('Open') : t('Download')}: ${n.title}`}
                  onPress={() => void openExternalUrl(n.file_url)}
                >
                  <Text style={styles.openTxt}>{PREVIEW.includes(n.file_type) ? t('Open') : t('Download')}</Text>
                </TouchableOpacity>
                {onDelete ? (
                  <TouchableOpacity style={styles.del} accessibilityRole="button" accessibilityLabel={`${t('Delete', { ctx: 'button: delete a note' })}: ${n.title}`} onPress={() => onDelete(n)}>
                    <Icon name="close" size={16} color={Colors.danger} />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
          </View>
        ))
      )}
    </ScrollView>
  );
};

export const NotesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('student');
  const { data, loading, error, refetch, refreshing } = useApi(signal => StudentApi.notes({}, signal), []);
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />
      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityRole="button" accessibilityLabel={t('Back')}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>{t('Notes', { ctx: 'study notes from teachers' })}</Text>
        <View style={styles.spacer} />
      </View>
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon="book" title={t('No notes yet')} sub={t('Notes your teachers share with the class appear here.')} />
      ) : (
        <NotesList rows={data ?? []} refreshing={refreshing} onRefresh={refetch} />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.text },
  topTitle: { fontSize: 18, fontWeight: '800', color: Colors.text },
  spacer: { width: 36 },
  scroll: { padding: 16, gap: 12, paddingBottom: 32 },
  none: { textAlign: 'center', color: Colors.text3, marginTop: 24 },
  group: { gap: 8 },
  groupTitle: { fontSize: 12, fontWeight: '800', color: Colors.primaryDark, letterSpacing: 0.4, textTransform: 'uppercase' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  icon: { width: 42, height: 42, borderRadius: 12, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 14, fontWeight: '800', color: Colors.text },
  desc: { fontSize: 12, color: Colors.text2 },
  meta: { fontSize: 11, color: Colors.text2 },
  open: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.full, backgroundColor: Colors.primary },
  openTxt: { fontSize: 12, fontWeight: '800', color: Colors.brand },
  del: { padding: 6 },
});
