/**
 * Not in legacy (2026-12-05): Parent · Notes. The published study notes of the child's class.
 * The child comes from a `childId` route param, else the profile switcher (ParentChildContext).
 */
import React from 'react';
import { View, Text, StyleSheet, StatusBar, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { ParentApi } from '../../api';
import { NotesList } from '../student/NotesScreen';
import { useParentChild } from './ParentChildContext';
import { useT } from '../../i18n';

export const ParentNotesScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { t } = useT('parent');
  const { home, childId } = useParentChild();
  const resolvedId: number | null | undefined = route?.params?.childId ?? childId;
  const list = useApi(
    signal => (resolvedId == null ? Promise.reject(new Error(t('No child linked to this account.'))) : ParentApi.notes(resolvedId, signal)),
    [resolvedId],
  );
  const loading = (home.loading && !home.data) || (resolvedId != null && list.loading && !list.data);
  const error = home.error ?? (resolvedId != null ? list.error : null);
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
      {!home.loading && resolvedId == null ? (
        <EmptyState icon="child" title={t('No child linked to this account.')} />
      ) : loading ? (
        <LoadingState />
      ) : error && !list.data ? (
        <ErrorState message={error} onRetry={list.refetch} />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState icon="book" title={t('No notes yet', { ctx: 'study notes' })} sub={t('Notes the teachers share with the class appear here.')} />
      ) : (
        <NotesList rows={list.data ?? []} refreshing={list.refreshing} onRefresh={list.refetch} />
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
});
