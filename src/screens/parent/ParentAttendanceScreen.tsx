/**
 * Parent · Attendance — a premium attendance view: a hero ring for the month's
 * present-rate, present/absent/late summary tiles, a colour-coded month calendar
 * heatmap and a recent-days list.
 *
 * Live data: ParentApi.attendance(studentId, month). The student id comes from a
 * `childId` route param when present, else the child selected in the profile switcher
 * (ParentChildContext); the month defaults to the current calendar month.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl, TouchableOpacity } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { CircularProgress } from '../../components/common/CircularProgress';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, AnimatedCounter, Shimmer } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { Icon, IconName } from '../../components/common/Icon';
import { useApi } from '../../hooks/useApi';
import { ParentApi, type ParentDayStatus } from '../../api';
import { useParentChild } from './ParentChildContext';
import { useT } from '../../i18n';

const STATUS_COLOR: Record<ParentDayStatus, string> = {
  present: Colors.success,
  absent: Colors.danger,
  late: Colors.warning,
  excused: Colors.info,
};

const STATUS_META: Record<ParentDayStatus, { color: string; tint: string }> = {
  present: { color: Colors.success, tint: Colors.successLight },
  absent: { color: Colors.danger, tint: Colors.dangerLight },
  late: { color: Colors.warning, tint: Colors.warningLight },
  excused: { color: Colors.info, tint: '#F0F9FF' },
};

type TFn = ReturnType<typeof useT>['t'];
const statusLabel = (t: TFn, s: ParentDayStatus): string =>
  s === 'present' ? t('Present', { ctx: 'attendance mark' }) : s === 'absent' ? t('Absent', { ctx: 'attendance mark' }) : s === 'late' ? t('Late', { ctx: 'attendance mark' }) : t('Excused', { ctx: 'attendance mark' });

/** Current month as "YYYY-MM". */
const currentMonth = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * "Mon, 5 May" in the app language from "YYYY-MM-DD" (the API's `date_label` is
 * English). Null if the date can't be parsed, so the caller falls back to it.
 */
const dayLabel = (iso: string, locale: string): string | null => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
};

/** "YYYY-MM" shifted by whole months. */
const shiftMonth = (month: string, by: number): string => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export const ParentAttendanceScreen: React.FC<{ navigation: any; route?: any }> = ({ route }) => {
  const { t, locale } = useT('parent');
  const paramId: number | undefined = route?.params?.childId;
  const thisMonth = currentMonth();
  const [month, setMonth] = useState(thisMonth);

  const { home, childId } = useParentChild();
  const resolvedId = paramId ?? childId;

  const att = useApi(
    signal => {
      if (resolvedId == null) return Promise.reject(new Error(t('No child linked to this account.')));
      return ParentApi.attendance(resolvedId, month, signal);
    },
    [resolvedId, month],
  );

  // A real month grid: leading blanks up to the 1st's weekday, then every day.
  const cells = useMemo(() => {
    const d = att.data;
    if (!d) return [] as (number | null)[];
    const out: (number | null)[] = [
      ...Array.from({ length: d.firstWeekday }, () => null),
      ...Array.from({ length: d.daysInMonth }, (_, i) => i + 1),
    ];
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [att.data]);
  const byDay = useMemo(() => new Map((att.data?.days ?? []).map(x => [x.day, x])), [att.data]);
  // Days after today (current month) or every day (a later month) are in the future.
  const todayDay = month === thisMonth ? new Date().getDate() : month > thisMonth ? 0 : 99;

  const loading = (home.loading && !home.data) || (resolvedId != null && att.loading && !att.data);
  const error = home.error ?? (resolvedId != null ? att.error : null);
  const noChild = !home.loading && resolvedId == null;
  const data = att.data;

  const summaryTiles: { icon: IconName; value: number; label: string; color: string; tint: string }[] = data
    ? [
        { icon: 'checkmark', value: data.summary.present, label: statusLabel(t, 'present'), color: Colors.success, tint: Colors.successLight },
        { icon: 'close', value: data.summary.absent, label: statusLabel(t, 'absent'), color: Colors.danger, tint: Colors.dangerLight },
        { icon: 'clock', value: data.summary.late, label: statusLabel(t, 'late'), color: Colors.warning, tint: Colors.warningLight },
        { icon: 'calendar', value: data.summary.excused, label: statusLabel(t, 'excused'), color: Colors.text2, tint: Colors.bg2 },
      ]
    : [];

  const onRefresh = () => { home.refetch(); att.refetch(); };

  // Month title and weekday initials in the app language (the API's monthLabel is English).
  const [mY, mM] = month.split('-').map(Number);
  const monthTitle = new Date(mY, mM - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const dow = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(locale, { weekday: 'narrow' }));

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <Text style={styles.heading}>{t('Attendance')}</Text>
          <Entrance index={0} style={styles.heroCard}>
            <Shimmer />
            <CircularProgress size={104} strokeWidth={10} progress={data?.presentRate ?? 0} trackColor="rgba(245,232,208,0.14)">
              <View style={styles.ringCenter}>
                <AnimatedCounter value={`${data?.presentRate ?? 0}%`} style={styles.ringPct} />
                <Text style={styles.ringLbl}>{t('Present', { ctx: 'attendance mark' })}</Text>
              </View>
            </CircularProgress>
            <View style={styles.heroInfo}>
              <Text style={styles.heroInfoTitle}>{data ? monthTitle : t('This month')}</Text>
              <Text style={styles.heroInfoSub}>
                {data
                  ? t('Present on {present} of {total} school days.', { present: data.summary.present, total: data.summary.total })
                  : t('Loading attendance…')}
              </Text>
            </View>
          </Entrance>
        </SafeAreaView>
      </LinearGradient>

      {loading ? (
        <View style={styles.sheet}><LoadingState /></View>
      ) : noChild ? (
        <View style={styles.sheet}>
          <EmptyState icon="child" title={t('No child linked')} sub={t('Once your child is linked, their attendance appears here.')} />
        </View>
      ) : error ? (
        <View style={styles.sheet}><ErrorState message={error} onRetry={onRefresh} /></View>
      ) : data ? (
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={att.refreshing || home.refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {/* Summary tiles */}
          <Entrance index={0} style={styles.summaryGrid}>
            {summaryTiles.map(s => (
              <View key={s.label} style={styles.summaryTile}>
                <View style={[styles.summaryIcon, { backgroundColor: s.tint }]}><Icon name={s.icon} size={15} color={s.color} /></View>
                <AnimatedCounter value={s.value} style={[styles.summaryVal, { color: s.color }]} />
                <Text style={styles.summaryLbl}>{s.label}</Text>
              </View>
            ))}
          </Entrance>

          {/* Month calendar: navigable, aligned to the real weekdays */}
          <Entrance index={1} style={styles.card}>
            <View style={styles.monthNav}>
              <TouchableOpacity style={styles.navBtn} onPress={() => setMonth(m => shiftMonth(m, -1))} hitSlop={8} accessibilityLabel={t('Previous month')}>
                <Text style={styles.navTxt}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.cardTitle}>{monthTitle}</Text>
              <TouchableOpacity
                style={[styles.navBtn, month >= thisMonth && styles.navBtnOff]}
                onPress={() => setMonth(m => shiftMonth(m, 1))}
                disabled={month >= thisMonth}
                hitSlop={8}
                accessibilityLabel={t('Next month')}
              >
                <Text style={styles.navTxt}>›</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.dowRow}>
              {dow.map((d, i) => <Text key={i} style={styles.dowTxt}>{d}</Text>)}
            </View>
            <View style={styles.calGrid}>
              {cells.map((day, i) => {
                if (day == null) return <View key={`b${i}`} style={styles.calCell} />;
                const rec = byDay.get(day);
                const future = day > todayDay;
                return (
                  <View key={day} style={styles.calCell}>
                    <View style={[styles.calDot, rec ? { backgroundColor: STATUS_COLOR[rec.status] } : styles.calNone, future && styles.calFuture]}>
                      <Text style={[styles.calDay, rec && styles.calDayOn]}>{day}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <View style={styles.legend}>
              <Legend color={Colors.success} label={statusLabel(t, 'present')} />
              <Legend color={Colors.danger} label={statusLabel(t, 'absent')} />
              <Legend color={Colors.warning} label={statusLabel(t, 'late')} />
              <Legend color={Colors.info} label={statusLabel(t, 'excused')} />
            </View>
            {data.days.length === 0 && <Text style={styles.noRecords}>{t('No attendance recorded for {month}.', { month: monthTitle })}</Text>}
          </Entrance>

          {/* Recent days */}
          {data.recent.length > 0 && (
            <>
              <Entrance index={2}><Text style={[styles.sectionTitle, { marginTop: 4 }]}>{t('Recent days')}</Text></Entrance>
              <Entrance index={3} style={styles.listCard}>
                {data.recent.map((r, i) => {
                  const m = STATUS_META[r.status];
                  return (
                    <View key={i} style={[styles.recentRow, i < data.recent.length - 1 && styles.recentDivider]}>
                      <View style={[styles.recentDot, { backgroundColor: m.color }]} />
                      <Text style={styles.recentDate}>{dayLabel(r.isoDate, locale) ?? r.date}</Text>
                      <View style={[styles.recentBadge, { backgroundColor: m.tint }]}>
                        <Text style={[styles.recentBadgeTxt, { color: m.color }]}>{statusLabel(t, r.status)}</Text>
                      </View>
                    </View>
                  );
                })}
              </Entrance>
            </>
          )}
        </ScrollView>
      ) : null}
    </View>
  );
};

const Legend: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <View style={styles.legendItem}>
    <View style={[styles.legendDot, { backgroundColor: color }]} />
    <Text style={styles.legendTxt}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },

  hero: { paddingHorizontal: 16, paddingBottom: 30, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  heading: { fontSize: 22, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.4, paddingTop: 6 },
  heroCard: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, backgroundColor: 'rgba(245,232,208,0.07)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.22)', borderRadius: Radius.xl, padding: 16, overflow: 'hidden' },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 21, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.6 },
  ringLbl: { fontSize: 9, fontWeight: '700', color: 'rgba(245,232,208,0.6)', letterSpacing: 0.5, marginTop: 1 },
  heroInfo: { flex: 1 },
  heroInfoTitle: { fontSize: 13, fontWeight: '800', color: '#F5E8D0' },
  heroInfoSub: { fontSize: 11, color: 'rgba(245,232,208,0.7)', lineHeight: 16, marginTop: 4 },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -18, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 14, paddingBottom: 32 },

  summaryGrid: { flexDirection: 'row', gap: 8 },
  summaryTile: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 13, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  summaryIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  summaryVal: { fontSize: 18, fontWeight: '900' },
  summaryLbl: { fontSize: 9, color: Colors.text3, fontWeight: '700', letterSpacing: 0.3 },

  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 16, ...Shadow.md },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.text },
  dowRow: { flexDirection: 'row', marginBottom: 8 },
  dowTxt: { flex: 1, textAlign: 'center', fontSize: 10, fontWeight: '700', color: Colors.text3 },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 },
  calDot: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  calNone: { backgroundColor: Colors.bg2 },
  calFuture: { opacity: 0.45 },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  navBtn: { width: 34, height: 34, borderRadius: 11, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  navBtnOff: { opacity: 0.35 },
  navTxt: { fontSize: 22, color: Colors.text2, marginTop: -2 },
  noRecords: { fontSize: 11.5, color: Colors.text2, textAlign: 'center', marginTop: 12 },
  calDay: { fontSize: 11, fontWeight: '700', color: Colors.text2 },
  calDayOn: { color: Colors.white },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendTxt: { fontSize: 10.5, color: Colors.text2, fontWeight: '600' },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },
  listCard: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 14, ...Shadow.sm },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  recentDivider: { borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  recentDot: { width: 10, height: 10, borderRadius: 5 },
  recentDate: { flex: 1, fontSize: 13, fontWeight: '700', color: Colors.text },
  recentBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  recentBadgeTxt: { fontSize: 11, fontWeight: '800' },
});
