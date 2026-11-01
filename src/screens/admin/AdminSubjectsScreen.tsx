/**
 * Admin · Subjects — the school's subjects (and shared ones). Wired to
 * GET /admin/subjects; tap a row to edit or delete, "Add subject" to create.
 */
import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { AdminApi } from '../../api/endpoints/admin';
import { AdminShell } from './AdminShell';

export const AdminSubjectsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const subjects = useApi(signal => AdminApi.subjects(signal), []);
  const { refetch } = subjects;

  // Refresh after returning from the add / edit form.
  useEffect(() => navigation.addListener('focus', () => refetch()), [navigation, refetch]);

  const list = subjects.data ?? [];

  return (
    <AdminShell title="Subjects" onBack={() => navigation.goBack()} refreshing={subjects.refreshing} onRefresh={subjects.refetch}>
      <Entrance index={0}>
        <Button label="Add subject" variant="primary" icon={<Icon name="book" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminSubjectForm')} />
      </Entrance>

      {subjects.loading && !subjects.data ? (
        <LoadingState />
      ) : subjects.error && !subjects.data ? (
        <ErrorState message={subjects.error} onRetry={subjects.refetch} />
      ) : list.length === 0 ? (
        <EmptyState icon="book" title="No subjects yet" sub="Subjects you add will appear here." />
      ) : (
        list.map((s, i) => (
          <Entrance key={s.id} index={1 + i}>
            <PressableScale style={styles.row} onPress={() => navigation.navigate('AdminSubjectForm', { subject: s })}>
              <View style={[styles.icon, s.color ? { backgroundColor: s.color + '26' } : null]}><Text style={styles.iconTxt}>{s.icon ?? '📘'}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{s.name}</Text>
                <Text style={styles.meta}>{[s.grade ? `Grade ${s.grade}` : 'All grades', `${s.chapters_count} chapters`].join(' · ')}</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: s.is_active ? Colors.successLight : Colors.bg2 }]}>
                <Text style={[styles.pillTxt, { color: s.is_active ? Colors.success : Colors.text2 }]}>{s.is_active ? 'Active' : 'Inactive'}</Text>
              </View>
            </PressableScale>
          </Entrance>
        ))
      )}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 11, ...Shadow.sm },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  iconTxt: { fontSize: 20 },
  name: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  meta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  pillTxt: { fontSize: 10.5, fontWeight: '800' },
});
