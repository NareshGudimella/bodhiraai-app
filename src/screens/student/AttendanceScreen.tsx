import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors, Radius } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Chip } from '../../components/common/Chip';
import { PressableScale } from '../../components/common/anim';
import { TeacherScreen, kit, ymd } from '../teacher/teacherKit';
import { useApi } from '../../hooks/useApi';
import { StudentApi } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';
import { attendanceMonths, monthGrid } from './studentExtras';

const TONE: Record<string, { bg: string; fg: string; chip: 'success' | 'warning' | 'danger' | 'gray' }> = {
  present: { bg: Colors.success, fg: Colors.white, chip: 'success' },
  late: { bg: Colors.warning, fg: Colors.white, chip: 'warning' },
  absent: { bg: Colors.danger, fg: Colors.white, chip: 'danger' },
  excused: { bg: Colors.bg2, fg: Colors.text, chip: 'gray' },
};
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

/** not in legacy (2026-11-29): the student's own attendance, month by month (school students only). */
export const AttendanceScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('student');
  const { isB2C } = useAuth();
  const res = useApi(signal => (isB2C ? Promise.resolve(null) : StudentApi.attendance(180, signal)), [isB2C]);
  const [index, setIndex] = useState(0);
  const statusLabel: Record<string, string> = {
    present: t('Present', { ctx: 'attendance status' }),
    late: t('Late', { ctx: 'attendance status' }),
    absent: t('Absent', { ctx: 'attendance status' }),
    excused: t('Excused', { ctx: 'attendance status' }),
  };
  const weekLabel: Record<(typeof WEEK)[number], string> = {
    Mo: t('Mo', { ctx: 'short weekday: Monday' }),
    Tu: t('Tu', { ctx: 'short weekday: Tuesday' }),
    We: t('We', { ctx: 'short weekday: Wednesday' }),
    Th: t('Th', { ctx: 'short weekday: Thursday' }),
    Fr: t('Fr', { ctx: 'short weekday: Friday' }),
    Sa: t('Sa', { ctx: 'short weekday: Saturday' }),
    Su: t('Su', { ctx: 'short weekday: Sunday' }),
  };

  const body = () => {
    if (isB2C) return <EmptyState icon="attendance" title={t('Attendance is for school students')} />;
    if (res.loading && !res.data) return <LoadingState />;
    if (res.error || !res.data) return <ErrorState message={res.error} onRetry={res.refetch} />;
    const { since, summary: s, records } = res.data;
    const today = ymd(new Date());
    const months = attendanceMonths(since, today, records.map(r => r.date));
    const month = months[Math.min(index, months.length - 1)] ?? today.slice(0, 7);
    const { daysIn, offset } = monthGrid(month);
    const byDate = new Map(records.map(r => [r.date, r]));
    const inMonth = records.filter(r => r.date.startsWith(month));
    const [y, m] = month.split('-').map(Number);
    const monthName = new Date(y, m - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });

    return (
      <ScrollView contentContainerStyle={kit.scroll} refreshControl={<RefreshControl refreshing={res.refreshing} onRefresh={res.refetch} tintColor={Colors.primary} />}>
        <View style={[kit.card, styles.stats]}>
          <Stat value={s.percent == null ? '–' : `${s.percent}%`} label={t('Attendance')} />
          <Stat value={String(s.present)} label={t('Present', { ctx: 'attendance status' })} />
          <Stat value={String(s.late)} label={t('Late', { ctx: 'attendance status' })} />
          <Stat value={String(s.absent)} label={t('Absent', { ctx: 'attendance status' })} />
        </View>
        <Text style={kit.muted}>
          {s.marked ? t('{present} of {marked} days present in the last six months', { present: s.present + s.late, marked: s.marked }) : t('No register yet. Days appear here once your class teacher takes the register.')}
        </Text>

        <View style={kit.card}>
          <View style={styles.monthNav}>
            <PressableScale onPress={() => setIndex(i => Math.min(i + 1, months.length - 1))} disabled={index >= months.length - 1} style={styles.navBtn}>
              <Text style={[styles.navTxt, index >= months.length - 1 && styles.navOff]}>‹</Text>
            </PressableScale>
            <Text style={kit.sectionTitle}>{monthName}</Text>
            <PressableScale onPress={() => setIndex(i => Math.max(i - 1, 0))} disabled={index <= 0} style={styles.navBtn}>
              <Text style={[styles.navTxt, index <= 0 && styles.navOff]}>›</Text>
            </PressableScale>
          </View>
          <View style={styles.grid}>
            {WEEK.map(w => <Text key={w} style={styles.week}>{weekLabel[w]}</Text>)}
            {Array.from({ length: offset }, (_, i) => <View key={`e${i}`} style={styles.cell} />)}
            {Array.from({ length: daysIn }, (_, i) => {
              const date = `${month}-${String(i + 1).padStart(2, '0')}`;
              const tone = TONE[byDate.get(date)?.status ?? ''];
              return (
                <View key={date} style={styles.cell}>
                  <View style={[styles.day, tone && { backgroundColor: tone.bg }, date === today && styles.today]}>
                    <Text style={[styles.dayTxt, tone && { color: tone.fg }]}>{i + 1}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        <Text style={kit.sectionTitle}>{t('Days this month')}</Text>
        {inMonth.length === 0 ? (
          <Text style={kit.muted}>{t('No register taken this month.')}</Text>
        ) : (
          inMonth.map(r => (
            <View key={r.date} style={[kit.card, styles.row]}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{new Date(`${r.date}T00:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })}</Text>
                <Text style={kit.muted} numberOfLines={1}>{[r.className, r.remarks].filter(Boolean).join(' · ')}</Text>
              </View>
              <Chip small label={statusLabel[r.status] ?? r.status} variant={TONE[r.status]?.chip ?? 'gray'} />
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  return (
    <TeacherScreen title={t('My attendance')} subtitle={t('Last six months')} onBack={() => navigation.goBack()}>
      {body()}
    </TeacherScreen>
  );
};

const Stat: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <View style={styles.stat}>
    <Text style={styles.statVal}>{value}</Text>
    <Text style={styles.statLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  stats: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statVal: { fontSize: 18, fontWeight: '900', color: Colors.text },
  statLbl: { fontSize: 10.5, color: Colors.text2, fontWeight: '600' },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  navBtn: { width: 36, height: 36, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bg2 },
  navTxt: { fontSize: 22, color: Colors.text, fontWeight: '700' },
  navOff: { color: Colors.text3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 10.5, color: Colors.text3, marginBottom: 4 },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 2 },
  day: { flex: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1, borderColor: Colors.primary },
  dayTxt: { fontSize: 12, color: Colors.text3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  rowTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
});
