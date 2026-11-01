import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Chip } from '../../components/common/Chip';
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useT } from '../../i18n';
import { StudentApi } from '../../api';
import { invoiceDate, rupees, statusVariant } from './invoiceUtils';

export const InvoicesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('student');
  const { data, loading, error, refetch, refreshing } = useApi(signal => StudentApi.invoices(signal), []);
  const rows = data ?? [];

  const statusLabel = (s: string) =>
    s === 'paid'
      ? t('Paid', { ctx: 'invoice status' })
      : s === 'pending'
        ? t('Pending', { ctx: 'invoice status, payment not received yet' })
        : s;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />
      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel={t('Go back')}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>{t('Invoices', { ctx: 'screen title, payment receipts' })}</Text>
        <View style={styles.spacer} />
      </View>

      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : rows.length === 0 ? (
        <EmptyState icon="card" title={t('No invoices yet')} sub={t('Invoices appear here after you pay for a plan.')} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          {rows.map((inv, i) => (
            <Entrance key={inv.id} index={i}>
              <PressableScale
                style={styles.card}
                onPress={() => navigation.navigate('InvoiceDetail', { invoiceId: inv.id, number: inv.number })}
              >
                <View style={styles.icon}><Icon name="card" size={20} color={Colors.primary} /></View>
                <View style={styles.info}>
                  <Text style={styles.title} numberOfLines={1}>{inv.number}</Text>
                  <Text style={styles.meta}>{invoiceDate(inv.issued_at, locale)}</Text>
                  <Text style={styles.amount}>{rupees(inv.total_paise, locale)}</Text>
                </View>
                <Chip label={statusLabel(inv.status)} variant={statusVariant(inv.status)} small />
              </PressableScale>
            </Entrance>
          ))}
        </ScrollView>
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
  scroll: { padding: 16, gap: 10, paddingBottom: 32 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  icon: { width: 42, height: 42, borderRadius: 12, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 14, fontWeight: '800', color: Colors.text },
  meta: { fontSize: 11, color: Colors.text2 },
  amount: { fontSize: 14, fontWeight: '800', color: Colors.primaryDark },
});
