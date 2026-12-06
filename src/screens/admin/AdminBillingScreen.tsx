/**
 * (2026-11-29) School Admin · Plan & billing (view only), like the web billing page:
 * the plan, renewal, seats used against each limit and the payment history from
 * GET /admin/billing (+ /admin/users/seats and /admin/branches for the other
 * limits). Changing plan, paying and receipts open the signed-in website.
 * Institution admin only (the API answers 403 to a branch manager).
 */
import React from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { FormBanner } from '../../components/common/FormBanner';
import { ProgressBar } from '../../components/common/ProgressBar';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { AdminApi } from '../../api/endpoints/admin';
import { openWebPage, downloadInvoice } from '../../api';
import { AdminShell, StatGrid } from './AdminShell';
import { useT } from '../../i18n';

const ucfirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** ₹ from paise, whole rupees. */
const rupees = (paise: number, locale: string) => `₹${Math.round(Number(paise) / 100).toLocaleString(locale)}`;

export const AdminBillingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('admin');
  const billing = useApi(signal => AdminApi.billing(signal), []);
  const seats = useApi(signal => AdminApi.seats(signal).catch(() => null), []);
  const branches = useApi(signal => AdminApi.branches(signal).catch(() => null), []);
  // not in legacy (2026-12-06): the institution's invoices, each PDF downloaded in the app.
  const invoices = useApi(signal => AdminApi.invoices(signal), []);
  const download = (id: number, number: string) =>
    downloadInvoice(id, number, '/admin/billing/invoices').catch((e: Error) => Alert.alert(t('Couldn’t download the invoice.'), e.message));
  const b = billing.data;
  const school = b?.school ?? null;
  const plan = school?.plan ?? 'free';
  const price = b?.pricing[plan] ?? 0;
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const n = (v: number) => v.toLocaleString(locale);

  const expires = school?.plan_expires_at ?? null;
  const days = expires ? Math.ceil((new Date(expires).getTime() - Date.now()) / 86_400_000) : null;
  const renewal = days === null ? (plan === 'free' ? '—' : t('No expiry')) : days < 0 ? t('Expired on {date}', { date: date(expires!) }) : t('Renews {date}', { date: date(expires!) });
  const paid = (b?.payments ?? []).filter(p => p.status === 'paid');

  const limits = [
    // Same default as the web when the school has no cap set.
    { label: t('Student seats'), used: b?.students_used ?? 0, max: school?.max_students ?? 500 },
    ...(seats.data ? [{ label: t('Teacher seats'), used: seats.data.teachers_used, max: seats.data.teachers_max }] : []),
    ...(branches.data ? [{ label: t('Branches'), used: branches.data.branches.length, max: branches.data.max_branches }] : []),
  ];
  const statusLabel = (s: string) => (s === 'paid' ? t('Paid', { ctx: 'payment status' }) : s === 'pending' ? t('Pending', { ctx: 'payment status' }) : s === 'failed' ? t('Failed', { ctx: 'payment status' }) : ucfirst(s));

  return (
    <AdminShell title={t('Plan & billing')} subtitle={school?.name} onBack={() => navigation.goBack()} refreshing={billing.refreshing} onRefresh={billing.refetch}>
      {billing.loading && !b ? (
        <LoadingState />
      ) : billing.error && !b ? (
        <ErrorState message={billing.error} onRetry={billing.refetch} />
      ) : b ? (
        <>
          <Entrance index={0}>
            <StatGrid
              items={[
                { label: t('Plan'), value: ucfirst(plan), hint: school?.status ? ucfirst(school.status) : undefined },
                { label: t('Monthly'), value: price > 0 ? `₹${price.toLocaleString(locale)}` : t('Free', { ctx: 'price' }) },
                { label: t('Renewal'), value: days !== null && days >= 0 ? (days === 1 ? t('{n} day', { n: 1 }) : t('{n} days', { n: n(days) })) : '—', hint: renewal },
                { label: t('Paid to date'), value: rupees(paid.reduce((s, p) => s + Number(p.amount_paise), 0), locale), hint: paid.length === 1 ? t('{n} payment', { n: 1 }) : t('{n} payments', { n: n(paid.length) }) },
              ]}
            />
          </Entrance>
          {!b.configured ? <FormBanner tone="info" message={t('Payments are in demo mode.')} /> : null}
          <Button label={t('Change plan or pay on the website')} variant="primary" icon={<Icon name="card" size={15} color={Colors.brand} />} onPress={() => openWebPage('/app/billing')} />

          <Text style={styles.sectionTitle}>{t('Usage')}</Text>
          <View style={styles.card}>
            {limits.map(l => {
              const pct = l.max > 0 ? Math.round((l.used / l.max) * 100) : 0;
              return (
                <View key={l.label} style={styles.limit}>
                  <View style={styles.limitTop}>
                    <Text style={styles.limitLbl}>{l.label}</Text>
                    <Text style={styles.limitVal}>{t('{used} of {max}', { used: n(l.used), max: n(l.max) })}</Text>
                  </View>
                  <ProgressBar value={Math.min(pct, 100)} color={pct >= 90 ? Colors.danger : pct >= 80 ? Colors.warning : Colors.success} height={6} />
                  <Text style={styles.limitHint}>{l.max - l.used > 0 ? t('{n} left', { n: n(l.max - l.used) }) : t('Limit reached')}</Text>
                </View>
              );
            })}
            {school ? (
              <View style={styles.limitTop}>
                <Text style={styles.limitLbl}>{t('AI tutor allowance')}</Text>
                <Text style={styles.limitVal}>{school.ai_daily_token_limit ? t('{n} tokens / day', { n: n(school.ai_daily_token_limit) }) : t('Not limited')}</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.sectionTitle}>{t('Invoices')}</Text>
          {invoices.error && !invoices.data ? (
            <ErrorState message={invoices.error} onRetry={invoices.refetch} />
          ) : (invoices.data ?? []).length === 0 ? (
            <EmptyState icon="document" title={invoices.loading ? t('Loading…') : t('No invoices yet')} />
          ) : (
            (invoices.data ?? []).map(i => (
              <View key={i.id} style={styles.row}>
                <View style={styles.flex1}>
                  <Text style={styles.rowName}>{i.number} · {rupees(i.total_paise, locale)}</Text>
                  <Text style={styles.rowMeta}>{[i.issued_at ? date(i.issued_at) : null, i.plan_name, statusLabel(i.status)].filter(Boolean).join(' · ')}</Text>
                </View>
                <PressableScale style={styles.receiptBtn} onPress={() => download(i.id, i.number)} accessibilityRole="button" accessibilityLabel={`${t('Download')}: ${i.number}`}>
                  <Text style={styles.receiptTxt}>{t('Download')}</Text>
                </PressableScale>
              </View>
            ))
          )}

          <Text style={styles.sectionTitle}>{t('Payment history')}</Text>
          {b.payments.length === 0 ? (
            <EmptyState icon="card" title={t('No payments yet')} sub={t('Payments for your plan will appear here.')} />
          ) : (
            b.payments.map(p => (
              <View key={p.id} style={styles.row}>
                <View style={styles.flex1}>
                  <Text style={styles.rowName}>#INV-{String(p.id).padStart(6, '0')} · {rupees(p.amount_paise, locale)}</Text>
                  <Text style={styles.rowMeta}>{[p.created_at ? date(p.created_at) : null, ucfirst(p.plan), statusLabel(p.status)].filter(Boolean).join(' · ')}</Text>
                </View>
                {p.status === 'paid' ? (
                  <PressableScale style={styles.receiptBtn} onPress={() => openWebPage(`/app/billing/receipts/${p.id}`)} accessibilityRole="link">
                    <Text style={styles.receiptTxt}>{t('Receipt')}</Text>
                  </PressableScale>
                ) : null}
              </View>
            ))
          )}
        </>
      ) : null}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, marginTop: 8 },
  card: { gap: 14, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14, ...Shadow.sm },
  limit: { gap: 6 },
  limitTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  limitLbl: { fontSize: 12.5, fontWeight: '700', color: Colors.text },
  limitVal: { fontSize: 12, fontWeight: '700', color: Colors.text2 },
  limitHint: { fontSize: 11, color: Colors.text3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 11, ...Shadow.sm },
  rowName: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  rowMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  receiptBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: Radius.full, backgroundColor: Colors.primaryLight },
  receiptTxt: { fontSize: 11, fontWeight: '800', color: Colors.primaryDark },
});
