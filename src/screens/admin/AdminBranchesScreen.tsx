/**
 * (2026-11-29) School Admin · Branches (read-only), like the web branches page:
 * GET /admin/branches with each branch's people by role, classes and managers,
 * and what is in no branch. Institution admin only (403 for a branch manager).
 * Adding or editing branches stays on the website.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { AdminApi } from '../../api/endpoints/admin';
import { openWebPage } from '../../api';
import { AdminShell, useSince } from './AdminShell';
import { useT } from '../../i18n';

export const AdminBranchesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('admin');
  const since = useSince();
  const res = useApi(signal => AdminApi.branches(signal), []);
  const d = res.data;
  const n = (v?: number) => (v ?? 0).toLocaleString(locale);

  return (
    <AdminShell
      title={t('Branches')}
      subtitle={d ? t('{used} of {max} branches', { used: n(d.branches.length), max: n(d.max_branches) }) : undefined}
      onBack={() => navigation.goBack()}
      refreshing={res.refreshing}
      onRefresh={res.refetch}
    >
      {res.loading && !d ? (
        <LoadingState />
      ) : res.error && !d ? (
        <ErrorState message={res.error} onRetry={res.refetch} />
      ) : !d || d.branches.length === 0 ? (
        <EmptyState icon="school" title={t('No branches yet')} sub={t('Branches you add on the website will appear here.')} />
      ) : (
        <>
          {d.unassigned && (d.unassigned.users > 0 || d.unassigned.classes > 0) ? (
            <Text style={styles.hint}>{t('Not in a branch: {users} people, {classes} classes.', { users: n(d.unassigned.users), classes: n(d.unassigned.classes) })}</Text>
          ) : null}
          {d.branches.map((b, i) => (
            <Entrance key={b.id} index={Math.min(i, 10)} style={styles.card}>
              <View style={styles.top}>
                <Text style={styles.name}>{b.name}</Text>
                <View style={[styles.pill, { backgroundColor: b.status === 'active' ? Colors.successLight : Colors.bg2 }]}>
                  <Text style={[styles.pillTxt, { color: b.status === 'active' ? Colors.success : Colors.text2 }]}>
                    {b.status === 'active' ? t('Active', { ctx: 'branch status' }) : t('Inactive', { ctx: 'branch status' })}
                  </Text>
                </View>
              </View>
              <Text style={styles.meta}>{[b.code, b.city, b.state].filter(Boolean).join(' · ') || '—'}</Text>
              <Text style={styles.meta}>
                {[t('{n} students', { n: n(b.students_count) }), t('{n} teachers', { n: n(b.teachers_count) }), t('{n} parents', { n: n(b.parents_count) }), t('{n} classes', { n: n(b.classes_count) })].join(' · ')}
              </Text>
              {(b.managers ?? []).length === 0 ? (
                <Text style={styles.warn}>{t('No branch manager')}</Text>
              ) : (
                (b.managers ?? []).map(m => (
                  <Text key={m.id} style={styles.manager}>{[m.name, m.status === 'active' ? null : t('Inactive', { ctx: 'user account status' }), since(m.last_login_at)].filter(Boolean).join(' · ')}</Text>
                ))
              )}
            </Entrance>
          ))}
        </>
      )}
      <Button label={t('Manage branches on the website')} variant="outline" onPress={() => openWebPage('/app/branches')} />
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  hint: { fontSize: 12, color: Colors.text2, lineHeight: 18 },
  card: { gap: 4, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 14, fontWeight: '800', color: Colors.text },
  meta: { fontSize: 11.5, color: Colors.text2 },
  manager: { fontSize: 12, fontWeight: '600', color: Colors.text, marginTop: 2 },
  warn: { fontSize: 12, fontWeight: '700', color: Colors.warning, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  pillTxt: { fontSize: 10.5, fontWeight: '800' },
});
