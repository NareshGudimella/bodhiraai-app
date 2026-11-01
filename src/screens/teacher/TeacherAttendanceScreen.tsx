/**
 * Teacher · Attendance — pick a class, pick a date, mark each student and save.
 * Wired to GET /teacher/classes (picker), GET /teacher/classes/{id}/attendance?date=
 * (sheet) and POST /teacher/classes/{id}/attendance (save) via TeacherApi.
 * Route params: { classId?: number }.
 */
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Alert } from 'react-native';
import { Colors, Radius } from '../../theme';
import { Button } from '../../components/common/Button';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi } from '../../api';
import type { AttendanceStatus } from '../../api/endpoints/teacher';
import { useT } from '../../i18n';
import { TeacherScreen, ChoiceRow, kit, ymd, shiftDay, dayLabel, fieldErr } from './teacherKit';

const STATUS_COLORS: { value: AttendanceStatus; color: string }[] = [
  { value: 'present', color: Colors.success },
  { value: 'absent', color: Colors.danger },
  { value: 'late', color: Colors.warning },
  { value: 'excused', color: '#2F4DA0' },
];

export const TeacherAttendanceScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('teacher');
  const [classId, setClassId] = useState<number | null>(route.params?.classId ?? null);

  const markName = (v: AttendanceStatus): string => {
    switch (v) {
      case 'present': return t('Present', { ctx: 'attendance mark' });
      case 'absent': return t('Absent', { ctx: 'attendance mark' });
      case 'late': return t('Late', { ctx: 'attendance mark' });
      default: return t('Excused', { ctx: 'attendance mark' });
    }
  };
  const markShort = (v: AttendanceStatus): string => {
    switch (v) {
      case 'present': return t('P', { ctx: 'one-letter button: Present (attendance mark)' });
      case 'absent': return t('A', { ctx: 'one-letter button: Absent (attendance mark)' });
      case 'late': return t('L', { ctx: 'one-letter button: Late (attendance mark)' });
      default: return t('E', { ctx: 'one-letter button: Excused (attendance mark)' });
    }
  };
  const [date, setDate] = useState(ymd(new Date()));
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const save = useAsyncAction();

  const classesReq = useApi(signal => TeacherApi.classes(signal), []);
  const classes = classesReq.data ?? [];

  // Default to the first class once the list loads.
  useEffect(() => {
    const first = classesReq.data?.[0];
    if (classId == null && first) setClassId(first.id);
  }, [classId, classesReq.data]);

  const sheet = useApi(
    signal => (classId == null ? Promise.resolve(null) : TeacherApi.attendance(classId, date, signal)),
    [classId, date],
  );
  const records = sheet.data?.records ?? [];

  // Seed the local marks from whatever is already saved for this class + date.
  useEffect(() => {
    const next: Record<string, AttendanceStatus> = {};
    for (const r of sheet.data?.records ?? []) {
      if (r.status) next[String(r.studentId)] = r.status as AttendanceStatus;
    }
    setMarks(next);
  }, [sheet.data]);

  const markedCount = Object.keys(marks).length;
  const today = ymd(new Date());

  const markAll = () => {
    const next: Record<string, AttendanceStatus> = {};
    for (const r of records) next[String(r.studentId)] = 'present';
    setMarks(next);
  };

  const onSave = async () => {
    if (classId == null) return;
    const res = await save.run(() => TeacherApi.saveAttendance(classId, date, marks));
    if (res) {
      Alert.alert(
        t('Attendance saved'),
        res.saved === 1 ? t('{n} student marked.', { n: res.saved }) : t('{n} students marked.', { n: res.saved }),
      );
      sheet.refetch();
    }
  };

  const err = save.error ? (fieldErr(save.errorObject, 'records') ?? fieldErr(save.errorObject, 'date') ?? save.error) : null;

  return (
    <TeacherScreen title={t('Take attendance')} subtitle={dayLabel(date, locale)} onBack={() => navigation.goBack()}>
      <ScrollView
        contentContainerStyle={kit.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={sheet.refreshing} onRefresh={sheet.refetch} tintColor={Colors.primary} />}
      >
        {classesReq.loading && !classesReq.data ? (
          <LoadingState />
        ) : classesReq.error && !classesReq.data ? (
          <ErrorState message={classesReq.error} onRetry={classesReq.refetch} />
        ) : classes.length === 0 ? (
          <EmptyState icon="library" title={t('No classes yet')} sub={t('Classes assigned to you will appear here.')} />
        ) : (
          <>
            <Text style={kit.sectionTitle}>{t('Class', { ctx: 'a section of students, e.g. 10-A' })}</Text>
            <ChoiceRow choices={classes.map(c => ({ value: c.id, label: c.name }))} value={classId} onChange={setClassId} />

            <Text style={kit.sectionTitle}>{t('Date')}</Text>
            <View style={styles.dateRow}>
              <PressableScale style={styles.dateBtn} onPress={() => setDate(shiftDay(date, -1))}><Text style={styles.dateArrow}>‹</Text></PressableScale>
              <Text style={styles.dateTxt}>{dayLabel(date, locale)}</Text>
              <PressableScale style={styles.dateBtn} onPress={() => setDate(shiftDay(date, 1))} disabled={date >= today}>
                <Text style={[styles.dateArrow, date >= today && { opacity: 0.3 }]}>›</Text>
              </PressableScale>
            </View>
            {date !== today && (
              <PressableScale onPress={() => setDate(today)}><Text style={styles.todayLink}>{t('Jump to today')}</Text></PressableScale>
            )}

            <View style={styles.listHead}>
              <Text style={kit.sectionTitle}>{t('Students', { ctx: 'list heading' })}</Text>
              {records.length > 0 && (
                <PressableScale onPress={markAll}><Text style={styles.todayLink}>{t('Mark all present')}</Text></PressableScale>
              )}
            </View>

            {sheet.loading && !sheet.data ? (
              <LoadingState />
            ) : sheet.error && !sheet.data ? (
              <ErrorState message={sheet.error} onRetry={sheet.refetch} />
            ) : records.length === 0 ? (
              <EmptyState icon="group" title={t('No students')} sub={t('This class has no enrolled students yet.')} />
            ) : (
              records.map(r => {
                const current = marks[String(r.studentId)];
                return (
                  <View key={r.studentId} style={styles.row}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.name} numberOfLines={1}>{r.name}</Text>
                      {r.roll ? <Text style={styles.roll}>{r.roll}</Text> : null}
                    </View>
                    <View style={styles.opts}>
                      {STATUS_COLORS.map(s => {
                        const active = current === s.value;
                        return (
                          <PressableScale
                            key={s.value}
                            onPress={() => setMarks(m => ({ ...m, [String(r.studentId)]: s.value }))}
                            style={[styles.opt, active && { backgroundColor: s.color, borderColor: s.color }]}
                            accessibilityLabel={t('{name}: {mark}', { name: r.name, mark: markName(s.value) })}
                          >
                            <Text style={[styles.optTxt, { color: active ? Colors.white : s.color }]}>{markShort(s.value)}</Text>
                          </PressableScale>
                        );
                      })}
                    </View>
                  </View>
                );
              })
            )}
            <Text style={kit.muted}>{t('P present · A absent · L late · E excused', { ctx: 'legend for the one-letter attendance buttons' })}</Text>
          </>
        )}
      </ScrollView>

      {records.length > 0 && (
        <View style={kit.footer}>
          {err ? <Text style={kit.errorText}>{err}</Text> : null}
          <Button
            label={save.submitting ? t('Saving…') : t('Save attendance ({marked}/{total})', { marked: markedCount, total: records.length })}
            variant="primary"
            loading={save.submitting}
            disabled={markedCount === 0}
            onPress={onSave}
          />
        </View>
      )}
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 6 },
  dateBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  dateArrow: { fontSize: 24, color: Colors.primaryDark, marginTop: -2 },
  dateTxt: { fontSize: 14, fontWeight: '800', color: Colors.text },
  todayLink: { fontSize: 12, fontWeight: '800', color: Colors.primaryDark },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12 },
  name: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  roll: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  opts: { flexDirection: 'row', gap: 6 },
  opt: { width: 34, height: 34, borderRadius: 10, borderWidth: 1.5, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  optTxt: { fontSize: 12.5, fontWeight: '900' },
});
