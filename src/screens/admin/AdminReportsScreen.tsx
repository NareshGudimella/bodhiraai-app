/**
 * Not in legacy (2026-12-06): School Admin · Reports. The reports catalogue (GET /admin/reports); each
 * report (filters, chart, table, CSV) opens on the signed-in website, as the app has no report viewer.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { PressableScale } from '../../components/common/anim';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { AdminApi } from '../../api/endpoints/admin';
import { openWebPage } from '../../api';
import { AdminShell } from './AdminShell';
import { useT } from '../../i18n';

export const AdminReportsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('admin');
  const reports = useApi(signal => AdminApi.reports(signal), []);
  return (
    <AdminShell title={t('Reports')} subtitle={t('Open on the website')} onBack={() => navigation.goBack()} refreshing={reports.refreshing} onRefresh={reports.refetch}>
      {reports.loading && !reports.data ? (
        <LoadingState />
      ) : reports.error && !reports.data ? (
        <ErrorState message={reports.error} onRetry={reports.refetch} />
      ) : (reports.data ?? []).length === 0 ? (
        <EmptyState icon="chart" title={t('No reports available')} />
      ) : (
        (reports.data ?? []).map(r => (
          <PressableScale key={r.key} style={styles.row} onPress={() => openWebPage(`/app/reports/${r.key}`).catch(() => {})} accessibilityRole="link" accessibilityLabel={r.title}>
            <View style={styles.flex1}>
              <Text style={styles.name}>{r.title}</Text>
              {r.description ? <Text style={styles.meta}>{r.description}</Text> : null}
            </View>
            <Icon name="forward" size={16} color={Colors.text3} />
          </PressableScale>
        ))
      )}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  name: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  meta: { fontSize: 11.5, color: Colors.text2, marginTop: 2 },
});
