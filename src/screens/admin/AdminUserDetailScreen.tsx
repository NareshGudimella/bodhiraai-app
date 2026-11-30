/**
 * (2026-11-29) School Admin · One person's page, like the web people/[id] page:
 * contact details and, by role, a summary from GET /admin/users/:id/insights.
 * Students: attendance, scores, classes and parents (GET /admin/users/:id/links).
 * Teachers: the classes they teach. Parents: their children. Links to the
 * existing actions: edit (AdminUserForm), enable/disable, parent links.
 */
import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AdminStackParamList } from '../../navigation/AdminNavigator';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { FormBanner } from '../../components/common/FormBanner';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { BoldIcon as Icon } from '../../components/common/BoldIcon';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { AdminApi, type ApiAdminUserInsights } from '../../api/endpoints/admin';
import { AdminShell, StatGrid, pctOrDash, useRoleLabel, useSince } from './AdminShell';
import { useT } from '../../i18n';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminUserDetail'>;
// The API lets the admin pages edit these roles only (institution admins are Bodhira's).
const EDITABLE = ['student', 'teacher', 'parent', 'branch_manager'] as const;
type Editable = (typeof EDITABLE)[number];

export const AdminUserDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const { userId, name, role } = route.params;
  const { t, locale } = useT('admin');
  const roleLabel = useRoleLabel();
  const since = useSince();
  const user = useApi(signal => AdminApi.user(userId, signal), [userId]);
  const insights = useApi(signal => AdminApi.userInsights(userId, signal), [userId]);
  const hasLinks = role === 'student';
  const links = useApi(signal => (hasLinks ? AdminApi.links(userId, signal) : Promise.resolve(null)), [userId, hasLinks]);
  const toggle = useAsyncAction();
  const { refetch: refetchUser } = user;
  const { refetch: refetchInsights } = insights;
  const { refetch: refetchLinks } = links;

  // Back from edit or links: show the changes.
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        refetchUser();
        refetchInsights();
        refetchLinks();
      }),
    [navigation, refetchUser, refetchInsights, refetchLinks],
  );

  const u = user.data;
  const ins = insights.data;
  const editable = (EDITABLE as readonly string[]).includes(role);
  const active = u?.status === 'active';
  const date = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

  const confirmToggle = () => {
    if (!u) return;
    Alert.alert(
      active ? t('Disable user') : t('Enable user'),
      active ? t('{name} will no longer be able to sign in.', { name: u.name }) : t('{name} will be able to sign in again.', { name: u.name }),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: active ? t('Disable') : t('Enable'),
          style: active ? 'destructive' : 'default',
          onPress: async () => {
            const r = await toggle.run(() => AdminApi.toggleUser(u.id));
            if (r) user.setData(prev => (prev ? { ...prev, status: r.status } : prev));
          },
        },
      ],
    );
  };

  const info: Array<[string, string]> = u
    ? [
        [t('Email'), u.email ?? '—'],
        [t('Phone'), u.phone ?? '—'],
        ...(u.username ? ([[t('Username'), u.username]] as Array<[string, string]>) : []),
        ...(u.role === 'student' && u.grade ? ([[t('Grade', { ctx: 'school year, e.g. Grade 10' }), u.grade]] as Array<[string, string]>) : []),
        ...(u.branch ? ([[t('Branch'), u.branch.name]] as Array<[string, string]>) : []),
        [t('Joined'), date(ins?.created_at)],
        [t('Last sign-in'), since(ins?.last_login_at)],
      ]
    : [];

  return (
    <AdminShell
      title={u?.name ?? name}
      subtitle={[roleLabel(role), u ? (active ? t('Active', { ctx: 'user account status' }) : t('Inactive', { ctx: 'user account status' })) : null].filter(Boolean).join(' · ')}
      onBack={() => navigation.goBack()}
      refreshing={insights.refreshing}
      onRefresh={() => {
        user.refetch();
        insights.refetch();
        links.refetch();
      }}
    >
      {user.loading && !u ? (
        <LoadingState />
      ) : user.error && !u ? (
        <ErrorState message={user.error} onRetry={user.refetch} />
      ) : u ? (
        <>
          <FormBanner message={toggle.error} />
          <Entrance index={0} style={styles.card}>
            {info.map(([k, v], i) => (
              <View key={k} style={[styles.infoRow, i < info.length - 1 && styles.divider]}>
                <Text style={styles.infoLabel}>{k}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>{v}</Text>
              </View>
            ))}
          </Entrance>

          {editable ? (
            <View style={styles.actions}>
              <Button label={t('Edit details')} variant="outline" icon={<Icon name="edit" size={15} color={Colors.brand} />} onPress={() => navigation.navigate('AdminUserForm', { role: role as Editable, userId })} />
              {role === 'student' || role === 'parent' ? (
                <Button
                  label={role === 'parent' ? t('Linked children') : t('Linked parents')}
                  variant="outline"
                  icon={<Icon name="group" size={15} color={Colors.brand} />}
                  onPress={() => navigation.navigate('AdminUserLinks', { userId, name: u.name, role })}
                />
              ) : null}
              <Button label={active ? t('Disable user') : t('Enable user')} variant={active ? 'danger' : 'success'} onPress={confirmToggle} loading={toggle.submitting} />
            </View>
          ) : null}

          {insights.loading && !ins ? (
            <LoadingState />
          ) : insights.error && !ins ? (
            <ErrorState message={insights.error} onRetry={insights.refetch} />
          ) : ins ? (
            <Insights ins={ins} parents={links.error ? undefined : links.data?.links ?? null} onClass={id => navigation.navigate('AdminClassDetail', { classId: id })} onChild={c => navigation.push('AdminUserDetail', { userId: c.id, name: c.name, role: 'student' })} />
          ) : null}
        </>
      ) : null}
    </AdminShell>
  );
};

const Insights: React.FC<{
  ins: ApiAdminUserInsights;
  /** null while loading; undefined (section hidden) when the links failed to load. */
  parents: Array<{ id: number; name: string; phone: string | null; pivot: { relation: string | null } }> | null | undefined;
  onClass: (id: number) => void;
  onChild: (c: { id: number; name: string }) => void;
}> = ({ ins, parents, onClass, onChild }) => {
  const { t, locale } = useT('admin');
  const since = useSince();
  const n = (v: number) => v.toLocaleString(locale);

  if (ins.student) {
    const s = ins.student;
    return (
      <>
        <Text style={styles.sectionTitle}>{t('Learning')}</Text>
        <StatGrid
          items={[
            { label: t('Attendance (30 days)'), value: s.attendance_30d.marked ? `${s.attendance_30d.percent}%` : '—', hint: t('{present} present · {absent} absent', { present: n(s.attendance_30d.present + s.attendance_30d.late), absent: n(s.attendance_30d.absent) }) },
            { label: t('Quiz average'), value: pctOrDash(s.quizzes.avg_percent), hint: t('{n} attempts', { n: n(s.quizzes.attempts) }) },
            { label: t('Best score'), value: pctOrDash(s.quizzes.best_percent), hint: s.quizzes.attempts ? t('{pct}% passed', { pct: s.quizzes.pass_percent }) : undefined },
            { label: t('Lessons completed'), value: n(s.lessons.completed), hint: t('{n} min watched', { n: n(s.lessons.watch_minutes) }) },
            { label: t('Assignments handed in'), value: `${n(s.assignments.submitted)} / ${n(s.assignments.assigned)}`, hint: s.assignments.missing ? t('{n} missing', { n: n(s.assignments.missing) }) : undefined },
            { label: t('Assignment average'), value: pctOrDash(s.assignments.avg_score_percent), hint: t('{n} graded', { n: n(s.assignments.graded) }) },
          ]}
        />

        <Text style={styles.sectionTitle}>{t('Classes')}</Text>
        {s.classes.length === 0 ? <Text style={styles.hint}>{t('Not in a class')}</Text> : s.classes.map(c => (
          <PressableScale key={c.id} style={styles.row} onPress={() => onClass(c.id)}>
            <View style={styles.flex1}>
              <Text style={styles.rowName}>{c.label}</Text>
              <Text style={styles.rowMeta}>{[c.class_teacher ?? t('No class teacher'), c.subjects === 1 ? t('{n} subject', { n: 1 }) : t('{n} subjects', { n: c.subjects })].join(' · ')}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </PressableScale>
        ))}

        {parents !== undefined ? <Text style={styles.sectionTitle}>{t('Parents')}</Text> : null}
        {parents === undefined ? null : parents === null ? <LoadingState /> : parents.length === 0 ? <Text style={styles.hint}>{t('No parent linked')}</Text> : parents.map(p => (
          <View key={p.id} style={styles.row}>
            <View style={styles.flex1}>
              <Text style={styles.rowName}>{p.name}</Text>
              <Text style={styles.rowMeta}>{[p.pivot.relation, p.phone].filter(Boolean).join(' · ') || '—'}</Text>
            </View>
          </View>
        ))}

        {s.recent_attempts.length ? <Text style={styles.sectionTitle}>{t('Recent quizzes')}</Text> : null}
        {s.recent_attempts.map(a => (
          <View key={a.id} style={styles.row}>
            <View style={styles.flex1}>
              <Text style={styles.rowName}>{a.quiz ?? '—'}</Text>
              <Text style={styles.rowMeta}>{a.subject ?? ''}</Text>
            </View>
            <Text style={[styles.score, { color: a.passed ? Colors.success : Colors.danger }]}>{a.percent}%</Text>
          </View>
        ))}
      </>
    );
  }

  if (ins.teacher) {
    const tc = ins.teacher;
    return (
      <>
        <Text style={styles.sectionTitle}>{t('Teaching')}</Text>
        <StatGrid
          items={[
            { label: t('Classes'), value: n(tc.classes.length) },
            { label: t('Students'), value: n(tc.students) },
            { label: t('Assignments published'), value: n(tc.assignments.published), hint: t('{n} created', { n: n(tc.assignments.created) }) },
            { label: t('Waiting to be graded'), value: n(tc.assignments.pending) },
            { label: t('Quizzes created'), value: n(tc.quizzes_created) },
            { label: t('Live classes'), value: n(tc.live_classes.held), hint: t('{n} upcoming', { n: n(tc.live_classes.upcoming) }) },
          ]}
        />
        <Text style={styles.sectionTitle}>{t('Classes taught')}</Text>
        {tc.classes.length === 0 ? <Text style={styles.hint}>{t('Not teaching a class yet.')}</Text> : tc.classes.map(c => (
          <PressableScale key={c.id} style={styles.row} onPress={() => onClass(c.id)}>
            <View style={styles.flex1}>
              <Text style={styles.rowName}>{c.label}</Text>
              <Text style={styles.rowMeta}>
                {[c.is_class_teacher ? t('Class teacher') : null, c.students === 1 ? t('{n} student', { n: 1 }) : t('{n} students', { n: c.students }), c.subjects === 1 ? t('{n} subject', { n: 1 }) : t('{n} subjects', { n: c.subjects })].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </PressableScale>
        ))}
      </>
    );
  }

  if (ins.parent) {
    const p = ins.parent;
    return (
      <>
        <Text style={styles.sectionTitle}>{t('Children')}</Text>
        {p.children.length === 0 ? <Text style={styles.hint}>{t('No child linked')}</Text> : p.children.map(c => (
          <PressableScale key={c.id} style={styles.row} onPress={() => onChild(c)}>
            <View style={styles.flex1}>
              <Text style={styles.rowName}>{c.name}</Text>
              <Text style={styles.rowMeta}>{[c.grade ? t('Grade {grade}', { grade: c.grade }) : null, c.relation, since(c.last_login_at)].filter(Boolean).join(' · ')}</Text>
              <Text style={styles.rowMeta}>
                {[t('Attendance {pct}%', { pct: c.attendance_30d_percent }), c.avg_quiz_percent != null ? t('Quiz avg {pct}%', { pct: c.avg_quiz_percent }) : null, t('{n} lessons done', { n: n(c.lessons_completed) })].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </PressableScale>
        ))}
        {p.recent_attempts.length ? <Text style={styles.sectionTitle}>{t('Recent quizzes')}</Text> : null}
        {p.recent_attempts.map(a => (
          <View key={a.id} style={styles.row}>
            <View style={styles.flex1}>
              <Text style={styles.rowName}>{a.quiz ?? '—'}</Text>
              <Text style={styles.rowMeta}>{a.child}</Text>
            </View>
            <Text style={[styles.score, { color: a.passed ? Colors.success : Colors.danger }]}>{a.percent}%</Text>
          </View>
        ))}
      </>
    );
  }
  return null;
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, paddingHorizontal: 14, ...Shadow.sm },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  infoLabel: { fontSize: 12.5, color: Colors.text2, fontWeight: '600' },
  infoValue: { flex: 1, fontSize: 12.5, fontWeight: '700', color: Colors.text, textAlign: 'right' },
  actions: { gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: Colors.text, marginTop: 8 },
  hint: { fontSize: 12, color: Colors.text2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 11, ...Shadow.sm },
  rowName: { fontSize: 13.5, fontWeight: '700', color: Colors.text },
  rowMeta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  score: { fontSize: 14, fontWeight: '900' },
  chevron: { fontSize: 20, color: Colors.text3 },
});
