/**
 * Teacher · All students (not in legacy, 2026-11-29) — every student across the
 * teacher's classes with their standing, as the web /teacher/students page: class
 * filter, search, sorting and a "Needs attention" filter. Rows open
 * TeacherStudentDetail. Wired to GET /teacher/students via TeacherApi.students().
 */
import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Colors, Radius } from '../../theme';
import { Avatar } from '../../components/common/Avatar';
import { Chip } from '../../components/common/Chip';
import { SearchBar } from '../../components/common/SearchBar';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { TeacherApi } from '../../api';
import { needsAttention, sortStudents, type StudentSort } from '../../api/endpoints/teacher';
import { useT } from '../../i18n';
import { TeacherScreen, ChoiceRow, kit, dateTimeLoc } from './teacherKit';

const pctTone = (v: number | null) => (v == null ? 'gray' : v >= 75 ? 'success' : v >= 60 ? 'warning' : 'danger');

export const TeacherStudentsOverviewScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('teacher');
  const req = useApi(signal => TeacherApi.students(signal), []);
  const all = useMemo(() => req.data ?? [], [req.data]);
  const [cls, setCls] = useState(0); // 0 = every class
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<StudentSort>('name');
  const [risk, setRisk] = useState(false);

  const classes = useMemo(() => {
    const m = new Map<number, string>();
    all.forEach(s => s.class && m.set(s.class.id, s.class.label));
    return [...m].map(([value, label]) => ({ value, label }));
  }, [all]);
  const inClass = cls ? all.filter(s => s.class?.id === cls) : all;
  const riskCount = inClass.filter(needsAttention).length;
  const needle = q.trim().toLowerCase();
  const rows = sortStudents(
    inClass
      .filter(s => !needle || s.name.toLowerCase().includes(needle) || (s.rollNo ?? '').toLowerCase() === needle)
      .filter(s => !risk || needsAttention(s)),
    sort,
  );
  const pct = (v: number | null) => (v == null ? '–' : `${v}%`);

  return (
    <TeacherScreen title={t('All students')} subtitle={t('{n} students across your classes', { n: new Set(all.map(s => s.id)).size })} onBack={() => navigation.goBack()}>
      <ScrollView
        contentContainerStyle={kit.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={req.refreshing} onRefresh={req.refetch} tintColor={Colors.primary} />}
      >
        <SearchBar placeholder={t('Search by name or roll no.')} value={q} onChangeText={setQ} />
        {classes.length > 1 && (
          <ChoiceRow<number> choices={[{ value: 0, label: t('All classes') }, ...classes]} value={cls} onChange={setCls} />
        )}
        <ChoiceRow<StudentSort>
          choices={[
            { value: 'name', label: t('Name', { ctx: 'sort by' }) },
            { value: 'attention', label: t('Needs attention') },
            { value: 'test', label: t('Test average') },
            { value: 'attendance', label: t('Attendance') },
          ]}
          value={sort}
          onChange={setSort}
        />
        <ChoiceRow<string>
          choices={[{ value: 'risk', label: t('Only needs attention ({n})', { n: riskCount }) }]}
          value={risk ? 'risk' : null}
          onChange={() => setRisk(!risk)}
        />
        <Text style={kit.muted}>{t('Needs attention: under 60% attendance or test average.')}</Text>

        {req.loading && !req.data ? (
          <LoadingState />
        ) : req.error && !req.data ? (
          <ErrorState message={req.error} onRetry={req.refetch} />
        ) : rows.length === 0 ? (
          <EmptyState icon="group" title={t('No students')} sub={all.length ? t('No students match these filters.') : t('Students in your classes will appear here.')} />
        ) : (
          rows.map(s => (
            <PressableScale
              key={`${s.class?.id}-${s.id}`}
              style={[kit.card, styles.row]}
              onPress={() => navigation.navigate('TeacherStudentDetail', { studentId: s.id, name: s.name })}
            >
              <Avatar uri={s.avatar} name={s.name} style={styles.avatar} textStyle={styles.initials} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
                <Text style={kit.muted} numberOfLines={1}>{[s.class?.label, s.rollNo && t('Roll {n}', { n: s.rollNo })].filter(Boolean).join(' · ')}</Text>
                <View style={styles.pills}>
                  <Chip small label={t('Att. {pct}', { pct: pct(s.attendance30dPercent) })} variant={pctTone(s.attendance30dPercent)} />
                  <Chip small label={t('Tests {pct}', { pct: pct(s.avgTestPercent) })} variant={pctTone(s.avgTestPercent)} />
                </View>
                <Text style={kit.muted} numberOfLines={2}>
                  {[
                    t('{n} handed in', { n: s.assignmentsHandedIn }),
                    t('{n} lessons done', { n: s.lessonsCompleted }),
                    s.parentsCount ? t('{n} parents', { n: s.parentsCount }) : t('No parent linked'),
                    s.lastLoginAt ? t('Last seen {when}', { when: dateTimeLoc(s.lastLoginAt, locale) }) : t('Never signed in'),
                  ].join(' · ')}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </PressableScale>
          ))
        )}
      </ScrollView>
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 42, height: 42, borderRadius: 13, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { fontSize: 14, fontWeight: '900', color: Colors.text2 },
  name: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  pills: { flexDirection: 'row', gap: 6, borderRadius: Radius.full },
  chevron: { fontSize: 22, color: Colors.text3 },
});
