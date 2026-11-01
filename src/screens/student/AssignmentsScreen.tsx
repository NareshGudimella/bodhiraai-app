import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Chip } from '../../components/common/Chip';
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { StudentApi } from '../../api';
import { groupLabel, daysMessage, groupOf, shortDate, type Group } from './assignmentUtils';
import { useT } from '../../i18n';

const TABS: Array<'all' | Group> = ['all', 'submitted', 'pending', 'overdue'];
const VARIANT = { submitted: 'success', pending: 'warning', overdue: 'danger' } as const;

export const AssignmentsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('student');
  const { data, loading, error, refetch, refreshing } = useApi(signal => StudentApi.assignments(signal), []);
  const [tab, setTab] = useState<'all' | Group>('all');
  const rows = data ?? [];
  const count = (g: Group) => rows.filter(a => groupOf(a.status) === g).length;
  const shown = rows.filter(a => tab === 'all' || groupOf(a.status) === tab);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />
      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>{t('Assignments')}</Text>
        <View style={styles.spacer} />
      </View>

      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : rows.length === 0 ? (
        <EmptyState icon="clipboard" title={t('No assignments yet')} sub={t("Your teacher hasn't posted any assignments.")} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          <Text style={styles.counts}>
            {t('{total} total · {submitted} submitted · {pending} pending · {overdue} overdue', {
              total: rows.length,
              submitted: count('submitted'),
              pending: count('pending'),
              overdue: count('overdue'),
            })}
          </Text>
          <View style={styles.tabs}>
            {TABS.map(k => (
              <TouchableOpacity key={k} style={[styles.tab, tab === k && styles.tabOn]} onPress={() => setTab(k)}>
                <Text style={[styles.tabTxt, tab === k && styles.tabTxtOn]}>{k === 'all' ? t('All', { ctx: 'filter tab: everything' }) : groupLabel(k, t)}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {shown.length === 0 ? (
            <Text style={styles.none}>{t('Nothing in this tab.')}</Text>
          ) : (
            shown.map((a, i) => {
              const g = groupOf(a.status);
              const msg = a.submission?.submitted_at ? t('Submitted {date}', { date: shortDate(a.submission.submitted_at, locale), ctx: 'when the work was handed in' }) : daysMessage(a, t);
              return (
                <Entrance key={a.id} index={i}>
                  <PressableScale
                    style={styles.card}
                    onPress={() => navigation.navigate('AssignmentDetail', { assignmentId: a.id, title: a.title })}
                  >
                    <View style={styles.icon}><Icon name="clipboard" size={20} color={Colors.primary} /></View>
                    <View style={styles.info}>
                      {a.subject ? <Text style={styles.eyebrow}>{a.subject}</Text> : null}
                      <Text style={styles.title} numberOfLines={2}>{a.title}</Text>
                      <Text style={styles.meta}>
                        {a.due_date ? `${t('Due {date}', { date: shortDate(a.due_date, locale) })} · ` : ''}{t('{n} marks', { n: a.max_marks })}
                      </Text>
                      {msg ? <Text style={[styles.msg, g === 'overdue' && styles.msgLate]}>{msg}</Text> : null}
                    </View>
                    <Chip
                      label={a.status === 'graded' && a.submission ? `${a.submission.score}/${a.max_marks}` : groupLabel(g, t)}
                      variant={VARIANT[g]}
                      small
                    />
                  </PressableScale>
                </Entrance>
              );
            })
          )}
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
  counts: { fontSize: 12, color: Colors.text2, fontWeight: '600' },
  tabs: { flexDirection: 'row', gap: 6, marginVertical: 4 },
  tab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: Radius.full, backgroundColor: Colors.bg2 },
  tabOn: { backgroundColor: Colors.primary },
  tabTxt: { fontSize: 12, fontWeight: '700', color: Colors.text2 },
  tabTxtOn: { color: Colors.brand },
  none: { textAlign: 'center', color: Colors.text3, marginTop: 24 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  icon: { width: 42, height: 42, borderRadius: 12, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: { fontSize: 10, fontWeight: '800', color: Colors.primaryDark, letterSpacing: 0.4 },
  title: { fontSize: 14, fontWeight: '800', color: Colors.text },
  meta: { fontSize: 11, color: Colors.text2 },
  msg: { fontSize: 11, fontWeight: '700', color: Colors.success },
  msgLate: { color: Colors.danger },
});
