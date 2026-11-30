/**
 * School Admin · Subjects (read-only). Subjects come from the Super Admin's
 * curricula: the API answers 403 to POST/PATCH/DELETE /admin/subjects, so
 * there is no add, edit or delete here, only the list (GET /admin/subjects) and
 * a way to the school's curricula, which decide what students see.
 * (2026-11-29) With `?include=curricula`: the curricula's subjects too, by board
 * and grade, each with its content, classes, teachers and quiz average.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance } from '../../components/common/anim';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { AdminApi, type ApiAdminSubject } from '../../api/endpoints/admin';
import { AdminShell, FilterRow } from './AdminShell';
import { useT } from '../../i18n';
import { useAuth } from '../../context/AuthContext';

export const AdminSubjectsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t } = useT('admin');
  // A branch manager can't open curricula (the API refuses /admin/syllabi*).
  const isAdmin = useAuth().user?.role === 'admin';
  const subjects = useApi(signal => AdminApi.subjects(signal, true), []);
  const all = subjects.data ?? [];
  // (2026-11-29) '' = the school's own subjects (no board).
  const [board, setBoard] = useState<string>('*');
  const boardOf = (x: ApiAdminSubject) => x.board ?? '';
  const boards = Array.from(new Set(all.map(boardOf)));
  const list = all.filter(x => board === '*' || boardOf(x) === board);
  const groups = Array.from(new Set(list.map(x => `${boardOf(x)}|${x.grade ?? ''}`))).map(k => {
    const [b, g] = k.split('|');
    return { key: k, title: [b || t('School subjects'), g ? t('Grade {grade}', { grade: g }) : t('All grades')].join(' · '), items: list.filter(x => `${boardOf(x)}|${x.grade ?? ''}` === k) };
  });
  const details = (x: ApiAdminSubject) =>
    [
      x.lessons_count != null ? (x.lessons_count === 1 ? t('{n} lesson', { n: 1 }) : t('{n} lessons', { n: x.lessons_count })) : null,
      x.quizzes_count != null ? (x.quizzes_count === 1 ? t('{n} quiz', { n: 1 }) : t('{n} quizzes', { n: x.quizzes_count })) : null,
      x.classes_count != null ? (x.classes_count === 1 ? t('{n} class', { n: 1 }) : t('{n} classes', { n: x.classes_count })) : null,
      x.avg_quiz_percent != null ? t('Quiz avg {pct}%', { pct: x.avg_quiz_percent }) : null,
      x.teachers?.length ? x.teachers.join(', ') : null,
    ].filter(Boolean).join(' · ');

  return (
    <AdminShell title={t('Subjects')} onBack={() => navigation.goBack()} refreshing={subjects.refreshing} onRefresh={subjects.refetch}>
      <Entrance index={0} style={styles.note}>
        <FormBanner tone="info" message={t('Subjects come from the Super Admin’s curricula. Choose the curricula your school uses to change what students see.')} />
        {isAdmin ? <Button label={t('Curricula')} variant="outline" icon={<Icon name="library" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminCurricula')} /> : null}
      </Entrance>

      {subjects.loading && !subjects.data ? (
        <LoadingState />
      ) : subjects.error && !subjects.data ? (
        <ErrorState message={subjects.error} onRetry={subjects.refetch} />
      ) : all.length === 0 ? (
        <EmptyState icon="book" title={t('No subjects yet')} sub={t('Subjects from your school’s curricula will appear here.')} />
      ) : (
        <>
        {boards.length > 1 ? (
          <FilterRow options={[{ value: '*', label: t('All boards') }, ...boards.map(b => ({ value: b, label: b || t('School subjects') }))]} value={board} onChange={setBoard} />
        ) : null}
        {groups.map(gr => (
        <React.Fragment key={gr.key}>
        <Text style={styles.groupTitle}>{gr.title}</Text>
        {gr.items.map((s, i) => (
          <Entrance key={s.id} index={1 + Math.min(i, 10)}>
            <View style={styles.row}>
              <View style={[styles.icon, s.color ? { backgroundColor: s.color + '26' } : null]}><Text style={styles.iconTxt}>{s.icon ?? '📘'}</Text></View>
              <View style={styles.flex1}>
                <Text style={styles.name}>{s.name}</Text>
                <Text style={styles.meta}>
                  {[
                    s.grade ? t('Grade {grade}', { grade: s.grade }) : t('All grades'),
                    s.chapters_count === 1 ? t('{n} chapter', { n: s.chapters_count }) : t('{n} chapters', { n: s.chapters_count }),
                  ].join(' · ')}
                </Text>
                {details(s) ? <Text style={styles.meta}>{details(s)}</Text> : null}
              </View>
              <View style={[styles.pill, { backgroundColor: s.is_active ? Colors.successLight : Colors.bg2 }]}>
                <Text style={[styles.pillTxt, { color: s.is_active ? Colors.success : Colors.text2 }]}>
                  {s.is_active ? t('Active', { ctx: 'subject status' }) : t('Inactive', { ctx: 'subject status' })}
                </Text>
              </View>
            </View>
          </Entrance>
        ))}
        </React.Fragment>
        ))}
        </>
      )}
    </AdminShell>
  );
};

const styles = StyleSheet.create({
  note: { gap: 10 },
  groupTitle: { fontSize: 13, fontWeight: '800', color: Colors.text2, marginTop: 6 },
  flex1: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 11, ...Shadow.sm },
  icon: { width: 42, height: 42, borderRadius: 13, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  iconTxt: { fontSize: 20 },
  name: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  meta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  pillTxt: { fontSize: 10.5, fontWeight: '800' },
});
