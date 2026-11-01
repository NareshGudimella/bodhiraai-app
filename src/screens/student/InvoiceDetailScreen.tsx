import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Chip } from '../../components/common/Chip';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { Entrance } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useT } from '../../i18n';
import { ApiError, StudentApi, downloadInvoice } from '../../api';
import { invoiceDate, rupees, statusVariant } from './invoiceUtils';

export const InvoiceDetailScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('student');
  const invoiceId: number = route.params.invoiceId;
  const { data: inv, loading, error, refetch } = useApi(signal => StudentApi.invoice(invoiceId, signal), [invoiceId]);
  const [busy, setBusy] = useState(false);

  const download = async () => {
    if (busy || !inv) return;
    setBusy(true);
    try {
      await downloadInvoice(inv.id, inv.number);
    } catch (err) {
      Alert.alert(t('Couldn’t get the invoice'), err instanceof ApiError ? err.message : t('Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (s: string) =>
    s === 'paid'
      ? t('Paid', { ctx: 'invoice status' })
      : s === 'pending'
        ? t('Pending', { ctx: 'invoice status, payment not received yet' })
        : s;

  const Line: React.FC<{ label: string; value: string; bold?: boolean }> = ({ label, value, bold }) => (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.lineValue, bold && styles.bold]}>{value}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />
      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} accessibilityLabel={t('Go back')}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>{t('Invoice', { ctx: 'screen title, a payment receipt' })}</Text>
        <View style={styles.spacer} />
      </View>

      {loading && !inv ? (
        <LoadingState />
      ) : error || !inv ? (
        <ErrorState message={error ?? t('Invoice not found.')} onRetry={refetch} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <Entrance index={0} style={styles.card}>
            <View style={styles.head}>
              <Text style={styles.number}>{inv.number}</Text>
              <Chip label={statusLabel(inv.status)} variant={statusVariant(inv.status)} small />
            </View>
            <Line label={t('Plan')} value={inv.plan_name} />
            <Line label={t('Issued on')} value={invoiceDate(inv.issued_at, locale)} />
            {inv.paid_at ? <Line label={t('Paid on')} value={invoiceDate(inv.paid_at, locale)} /> : null}
            <View style={styles.divider} />
            <Line label={t('Amount')} value={rupees(inv.amount_paise, locale)} />
            {inv.tax_paise > 0 ? <Line label={t('Tax')} value={rupees(inv.tax_paise, locale)} /> : null}
            <Line label={t('Total')} value={rupees(inv.total_paise, locale)} bold />
          </Entrance>

          <Entrance index={1}>
            <Button label={t('Download PDF')} variant="primary" onPress={download} loading={busy} />
          </Entrance>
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
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 16, gap: 10, ...Shadow.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  number: { fontSize: 16, fontWeight: '800', color: Colors.text, flex: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineLabel: { fontSize: 13, color: Colors.text2 },
  lineValue: { fontSize: 13, color: Colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  bold: { fontWeight: '800', color: Colors.text, fontSize: 15 },
  divider: { height: 1, backgroundColor: Colors.border2 },
});
