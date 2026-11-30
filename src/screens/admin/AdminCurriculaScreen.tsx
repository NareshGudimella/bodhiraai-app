/**
 * School Admin · Curricula: the Super Admin's active curricula (syllabi) and
 * the ones this school uses. Turning one on makes its subjects visible to the
 * school's students and in the content library; turning it off hides them.
 * Wired to GET /admin/syllabi and POST /admin/syllabi/:id/toggle.
 * (2026-11-29) Grouped by board, with how many of each board's curricula are in use.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi, type ApiAdminSyllabus } from '../../api/endpoints/admin';
import { AdminShell } from './AdminShell';
import { useT } from '../../i18n';

export const AdminCurriculaScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('admin');
  const syllabi = useApi(signal => AdminApi.syllabi(signal), []);
  const toggle = useAsyncAction();
  const [busyId, setBusyId] = useState<number | null>(null);

  const data = syllabi.data;
  const opted = new Set((data?.opted_ids ?? []).map(Number));

  const run = async (s: ApiAdminSyllabus) => {
    setBusyId(s.id);
    const r = await toggle.run(() => AdminApi.toggleSyllabus(s.id));
    setBusyId(null);
    if (!r) return;
    syllabi.setData(prev =>
      prev
        ? { ...prev, opted_ids: r.subscribed ? [...prev.opted_ids.filter(id => Number(id) !== s.id), s.id] : prev.opted_ids.filter(id => Number(id) !== s.id) }
        : prev,
    );
  };

  const onToggle = (s: ApiAdminSyllabus) => {
    if (!opted.has(s.id)) {
      void run(s);
      return;
    }
    Alert.alert(t('Stop using {name}?', { name: s.name }), t('Its subjects will no longer be visible to your students.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Stop using'), style: 'destructive', onPress: () => void run(s) },
    ]);
  };

  return (
    <AdminShell title={t('Curricula')} subtitle={data?.school.name} onBack={() => navigation.goBack()} refreshing={syllabi.refreshing} onRefresh={syllabi.refetch}>
      {syllabi.loading && !data ? (
        <LoadingState />
      ) : syllabi.error && !data ? (
        <ErrorState message={syllabi.error} onRetry={syllabi.refetch} />
      ) : !data || data.syllabi.length === 0 ? (
        <EmptyState icon="library" title={t('No curricula yet')} sub={t('Curricula the Super Admin publishes will appear here.')} />
      ) : (
        <>
          <Text style={styles.hint}>{t('Turn on the curricula your school follows. Their subjects become visible to your students and appear under Content.')}</Text>
          <FormBanner message={toggle.error} />
          {Array.from(new Set(data.syllabi.map(s => s.board))).map(b => {
            const ofBoard = data.syllabi.filter(s => s.board === b);
            return (
          <React.Fragment key={b}>
          <Text style={styles.board}>{b} · {t('{on} of {n} in use', { on: ofBoard.filter(s => opted.has(s.id)).length, n: ofBoard.length })}</Text>
          {ofBoard.map((s, i) => {
            const on = opted.has(s.id);
            const busy = busyId === s.id;
            return (
              <Entrance key={s.id} index={Math.min(i, 10)}>
                <View style={[styles.row, on && styles.rowOn]}>
                  <View style={styles.flex1}>
                    <Text style={styles.name}>{s.name}</Text>
                    <Text style={styles.meta}>
                      {[
                        s.board,
                        t('Grade {grade}', { grade: s.grade }),
                        s.subjects_count === 1 ? t('{n} subject', { n: s.subjects_count }) : t('{n} subjects', { n: s.subjects_count }),
                      ].join(' · ')}
                    </Text>
                    {s.description ? <Text style={styles.desc} numberOfLines={2}>{s.description}</Text> : null}
                  </View>
                  <PressableScale
                    style={[styles.toggle, on ? styles.toggleOn : styles.toggleOff, busy && styles.busy]}
                    onPress={() => onToggle(s)}
                    disabled={busy || toggle.submitting}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: on, busy }}
                    accessibilityLabel={s.name}
                  >
                    <Text style={[styles.toggleTxt, on ? styles.toggleTxtOn : styles.toggleTxtOff]}>
                      {on ? t('In use', { ctx: 'curriculum switched on for the school' }) : t('Use', { ctx: 'button: switch a curriculum on' })}
                    </Text>
                  </PressableScale>
                </View>
              </Entrance>
            );
          })}
          </React.Fragment>
            );
          })}
        </>
      )}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  board: { fontSize: 13, fontWeight: '800', color: Colors.text2, marginTop: 6 },
  hint: { fontSize: 12, color: Colors.text2, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  rowOn: { borderColor: Colors.success },
  name: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  meta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  desc: { fontSize: 11, color: Colors.text3, marginTop: 4, lineHeight: 16 },
  toggle: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: Radius.full, borderWidth: 1 },
  toggleOn: { backgroundColor: Colors.successLight, borderColor: Colors.success },
  toggleOff: { backgroundColor: Colors.card, borderColor: Colors.primary },
  busy: { opacity: 0.5 },
  toggleTxt: { fontSize: 11.5, fontWeight: '800' },
  toggleTxtOn: { color: Colors.success },
  toggleTxtOff: { color: Colors.primaryDark },
});
