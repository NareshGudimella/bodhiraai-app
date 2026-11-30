/**
 * Teacher · Attendance overview (not in legacy, 2026-11-29) — each class with
 * today's register status and its 30-day attendance, as the web
 * /teacher/attendance page. A class opens TeacherAttendance for it. Wired to
 * GET /teacher/overview via TeacherApi.overview().
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors } from '../../theme';
import { Chip } from '../../components/common/Chip';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { TeacherApi } from '../../api';
import { useT } from '../../i18n';
import { TeacherScreen, kit } from './teacherKit';

export const TeacherAttendanceOverviewScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('teacher');
  const req = useApi(signal => TeacherApi.overview(signal), []);
  const rows = req.data ?? [];
  const marked = rows.filter(c => c.markedToday).length;

  // Back from taking a register: reload (skip the first focus, the screen just loaded).
  const firstFocus = useRef(true);
  const refetch = req.refetch;
  useEffect(() => navigation.addListener('focus', () => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    refetch();
  }), [navigation, refetch]);

  return (
    <TeacherScreen
      title={t('Attendance')}
      subtitle={rows.length ? t('{marked} of {n} registers taken today', { marked, n: rows.length }) : undefined}
      onBack={() => navigation.goBack()}
    >
      <ScrollView contentContainerStyle={kit.scroll} refreshControl={<RefreshControl refreshing={req.refreshing} onRefresh={refetch} tintColor={Colors.primary} />}>
        {req.loading && !req.data ? (
          <LoadingState />
        ) : req.error && !req.data ? (
          <ErrorState message={req.error} onRetry={refetch} />
        ) : rows.length === 0 ? (
          <EmptyState icon="library" title={t('No classes yet')} sub={t('Classes assigned to you will appear here.')} />
        ) : (
          rows.map(c => (
            <PressableScale key={c.id} style={[kit.card, styles.row]} onPress={() => navigation.navigate('TeacherAttendance', { classId: c.id })}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>{c.label}</Text>
                <Text style={kit.muted}>
                  {t('{n} students', { n: c.studentsCount })} · {t('{pct} over 30 days', { pct: c.attendance30dPercent == null ? '–' : `${c.attendance30dPercent}%` })}
                </Text>
              </View>
              {c.markedToday
                ? <Chip small label={t('Taken today')} variant="success" />
                : <Chip small label={t('Not taken today')} variant="warning" />}
              <Text style={styles.chevron}>›</Text>
            </PressableScale>
          ))
        )}
      </ScrollView>
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  chevron: { fontSize: 22, color: Colors.text3 },
});
