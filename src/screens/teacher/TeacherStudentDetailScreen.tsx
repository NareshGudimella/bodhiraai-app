/**
 * Teacher · Student detail — a student's stats, subject performance, recent
 * lessons and tests, AI tutor activity and parents (with chat / call / email).
 * Wired to GET /teacher/students/{id} via TeacherApi.student() and
 * POST /chat/with-parent/{id} via ChatApi.startWithParent().
 * Route params: { studentId: number; name?: string }.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Alert } from 'react-native';
import { Colors, Radius } from '../../theme';
import { Avatar } from '../../components/common/Avatar';
import { Button } from '../../components/common/Button';
import { Chip } from '../../components/common/Chip';
import { ProgressBar } from '../../components/common/ProgressBar';
import { PasswordField } from '../../components/common/AuthField';
import { PasswordChecklist } from '../../components/common/PasswordChecklist';
import { checkNewPassword } from '../../utils/inputLimits';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi, ChatApi, openExternalUrl, telUrl, mailtoUrl } from '../../api';
import { useT } from '../../i18n';
import { TeacherScreen, kit, dateTimeLoc, fieldErr } from './teacherKit';

/** Fallback for values the app has no wording for (API content). */
const cap = (v: string) => v.charAt(0).toUpperCase() + v.slice(1).replace(/_/g, ' ');
const RATING: Record<string, 'success' | 'warning' | 'danger'> = { strong: 'success', fair: 'warning', weak: 'danger' };

export const TeacherStudentDetailScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('teacher');
  const studentId: number = route.params.studentId;
  const { data, loading, error, refetch, refreshing } = useApi(signal => TeacherApi.student(studentId, signal), [studentId]);
  const chat = useAsyncAction();

  const openChat = async () => {
    const res = await chat.run(() => ChatApi.startWithParent(studentId));
    if (res) navigation.navigate('ChatThread', { conversationId: res.id, partnerName: res.partner?.name ?? t('Parent') });
    else Alert.alert(t('Could not open chat'), t('This student may have no parent linked yet.'));
  };

  const s = data?.student;
  const st = data?.stats;

  const genderLabel = (g: string): string =>
    g === 'male' ? t('Male', { ctx: 'gender' }) : g === 'female' ? t('Female', { ctx: 'gender' }) : g === 'other' ? t('Other', { ctx: 'gender' }) : cap(g);
  const statusLabel = (v: string): string =>
    v === 'active'
      ? t('Active', { ctx: 'student account status' })
      : v === 'on_hold'
        ? t('On hold', { ctx: 'student account status' })
        : v === 'blocked'
          ? t('Blocked', { ctx: 'student account status' })
          : cap(v);
  const ratingLabel = (v: string): string =>
    v === 'strong'
      ? t('Strong', { ctx: 'subject performance rating' })
      : v === 'fair'
        ? t('Fair', { ctx: 'subject performance rating' })
        : v === 'weak'
          ? t('Weak', { ctx: 'subject performance rating' })
          : cap(v);
  const modeLabel = (v: string): string =>
    v === 'chat' ? t('Chat', { ctx: 'AI tutor mode' }) : v === 'quiz' ? t('Quiz') : cap(v);
  const relationLabel = (v: string): string =>
    v === 'father' ? t('Father') : v === 'mother' ? t('Mother') : v === 'guardian' ? t('Guardian') : cap(v);

  return (
    <TeacherScreen
      title={s?.name ?? route.params.name ?? t('Student')}
      subtitle={s ? [s.grade ? t('Grade {grade}', { grade: s.grade, ctx: 'school year, e.g. Grade 10' }) : null, s.school, s.gender ? genderLabel(s.gender) : null].filter(Boolean).join(' · ') || undefined : undefined}
      onBack={() => navigation.goBack()}
    >
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data && s && st ? (
        <ScrollView
          contentContainerStyle={kit.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          {/* Identity */}
          <View style={[kit.card, styles.identity]}>
            <Avatar uri={s.avatar} name={s.name} style={styles.avatar} textStyle={styles.avatarTxt} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
              {s.email ? <Text style={kit.muted} numberOfLines={1}>{s.email}</Text> : null}
              {s.phone ? <Text style={kit.muted} numberOfLines={1}>{s.phone}</Text> : null}
              <Text style={styles.sub}>{s.lastLoginAt ? t('Last login: {when}', { when: dateTimeLoc(s.lastLoginAt, locale) }) : t('Last login: never')}</Text>
            </View>
            <Chip label={statusLabel(s.status)} variant={s.status === 'active' ? 'success' : s.status === 'on_hold' ? 'warning' : 'danger'} small />
          </View>
          {s.status !== 'invited' ? <View style={kit.card}><ResetPassword userId={s.id} name={s.name} /></View> : null}

          {/* Stats */}
          <View style={styles.tiles}>
            <Tile value={`${st.attendancePercent}%`} label={t('Attendance')} note={st.attendancePercent >= 75 ? t('Good standing') : t('Below 75%')} color={st.attendancePercent >= 75 ? Colors.success : Colors.danger} />
            <Tile value={`${st.avgQuizPercent}%`} label={t('Avg test')} note={st.quizzesAttempted === 1 ? t('{n} test', { n: st.quizzesAttempted }) : t('{n} tests', { n: st.quizzesAttempted })} />
            <Tile value={String(st.lessonsCompleted)} label={t('Lessons done')} note={t('{n} started', { n: st.lessonsStarted })} />
            <Tile value={String(st.pendingAssignments)} label={t('Pending work')} note={st.pendingAssignments > 0 ? t('Needs attention') : t('All caught up')} color={st.pendingAssignments > 0 ? Colors.warning : undefined} />
          </View>

          {/* Subject performance */}
          <View style={styles.headRow}>
            <Text style={kit.sectionTitle}>{t('Subject performance')}</Text>
            {data.overallAvg > 0 ? <Text style={kit.muted}>{t('Overall {n}%', { n: data.overallAvg })}</Text> : null}
          </View>
          {data.subjects.length === 0 ? (
            <Text style={kit.muted}>{t('No test attempts yet.')}</Text>
          ) : (
            data.subjects.map(r => (
              <View key={r.id} style={kit.card}>
                <View style={styles.rowTop}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{r.name}</Text>
                  <Chip label={ratingLabel(r.rating)} variant={RATING[r.rating] ?? 'gray'} small />
                </View>
                <Text style={kit.muted}>{r.attempts === 1 ? t('{n} attempt', { n: r.attempts }) : t('{n} attempts', { n: r.attempts })} · {t('highest {n}', { n: r.highest })}</Text>
                <View style={styles.barRow}>
                  <ProgressBar value={r.avgPercent} height={6} style={{ flex: 1 }} />
                  <Text style={styles.pct}>{r.avgPercent}%</Text>
                </View>
              </View>
            ))
          )}

          {/* Attendance month */}
          <Text style={kit.sectionTitle}>{t('Attendance · {month}', { month: data.attendance.monthLabel })}</Text>
          <View style={[kit.card, styles.tally]}>
            {([
              ['present', t('Present', { ctx: 'attendance mark' })],
              ['absent', t('Absent', { ctx: 'attendance mark' })],
              ['late', t('Late', { ctx: 'attendance mark' })],
              ['excused', t('Excused', { ctx: 'attendance mark' })],
            ] as const).map(([k, label]) => (
              <View key={k} style={styles.tallyCell}>
                <Text style={styles.tallyVal}>{data.attendance[k]}</Text>
                <Text style={styles.tallyLbl}>{label}</Text>
              </View>
            ))}
          </View>

          {/* Recent lessons */}
          <Text style={kit.sectionTitle}>{t('Recent lessons')}</Text>
          {data.recentLessons.length === 0 ? (
            <Text style={kit.muted}>{t('No lessons started yet.')}</Text>
          ) : (
            data.recentLessons.map((l, i) => (
              <View key={i} style={kit.card}>
                <View style={styles.rowTop}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{l.title}</Text>
                  <Chip label={`${l.progress}%`} variant={l.status === 'completed' ? 'success' : 'gray'} small />
                </View>
                <Text style={kit.muted}>{[l.subject, l.lastViewedAt].filter(Boolean).join(' · ')}</Text>
                <ProgressBar value={l.progress} height={5} variant={l.status === 'completed' ? 'success' : 'primary'} style={{ marginTop: 8 }} />
              </View>
            ))
          )}

          {/* Recent quizzes */}
          <Text style={kit.sectionTitle}>{t('Recent test scores')}</Text>
          {data.recentQuizzes.length === 0 ? (
            <Text style={kit.muted}>{t('No tests taken yet.')}</Text>
          ) : (
            data.recentQuizzes.map((q, i) => (
              <View key={i} style={[kit.card, styles.rowTop]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{q.title}</Text>
                  <Text style={kit.muted}>{[q.subject, q.submittedAt].filter(Boolean).join(' · ')}</Text>
                </View>
                <Chip label={`${q.score}/${q.total} · ${q.percent}%`} variant={q.percent >= 60 ? 'success' : 'warning'} small />
              </View>
            ))
          )}

          {/* AI activity */}
          <Text style={kit.sectionTitle}>{t('AI tutor activity')}</Text>
          {data.aiActivity.length === 0 ? (
            <Text style={kit.muted}>{t('Hasn’t used the AI tutor yet.')}</Text>
          ) : (
            data.aiActivity.map(a => (
              <View key={a.id} style={kit.card}>
                <View style={styles.rowTop}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{a.title}</Text>
                  <Chip label={modeLabel(a.mode)} variant="gray" small />
                </View>
                <Text style={kit.muted}>{a.messagesCount === 1 ? t('{n} message', { n: a.messagesCount }) : t('{n} messages', { n: a.messagesCount })}{a.lastAt ? ` · ${a.lastAt}` : ''}</Text>
              </View>
            ))
          )}

          {/* Parents */}
          <Text style={kit.sectionTitle}>{t('Parent / guardian')}</Text>
          {data.parents.length === 0 ? (
            <EmptyState icon="group" title={t('No parent linked')} sub={t('This student has no parent account linked yet.')} />
          ) : (
            data.parents.map(p => (
              <View key={p.id} style={kit.card}>
                <View style={styles.parentTop}>
                  <Avatar uri={p.avatar} name={p.name} style={styles.parentAvatar} textStyle={styles.avatarTxt} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                    <Text style={kit.muted}>{p.relation ? relationLabel(p.relation) : t('Guardian')}</Text>
                  </View>
                </View>
                <View style={styles.actions}>
                  <Button label={t('Chat', { ctx: 'button: message the parent' })} size="sm" variant="primary" loading={chat.submitting} onPress={openChat} style={styles.actionBtn} />
                  {p.phone ? <Button label={t('Call')} size="sm" variant="outline" onPress={() => openExternalUrl(telUrl(p.phone), { allowTel: true })} style={styles.actionBtn} /> : null}
                  {p.email ? <Button label={t('Email')} size="sm" variant="outline" onPress={() => openExternalUrl(mailtoUrl(p.email), { allowMailto: true })} style={styles.actionBtn} /> : null}
                </View>
                {p.phone || p.email ? <Text style={[kit.muted, { marginTop: 8 }]}>{[p.phone, p.email].filter(Boolean).join(' · ')}</Text> : null}
                {(p.status ?? 'active') === 'active' ? <View style={styles.resetWrap}><ResetPassword userId={p.id} name={p.name} /></View> : null}
              </View>
            ))
          )}
        </ScrollView>
      ) : null}
    </TeacherScreen>
  );
};

/**
 * not in legacy (2026-12-06): reset a student's or linked parent's password (POST /users/{id}/password-reset):
 * email them a reset link, or set a temporary password they must change when they sign in.
 */
const ResetPassword: React.FC<{ userId: number; name: string }> = ({ userId, name }) => {
  const { t } = useT('teacher');
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [local, setLocal] = useState<string | null>(null);
  const reset = useAsyncAction();
  if (!open) {
    return <Button label={t('Reset password')} size="sm" variant="outline" onPress={() => setOpen(true)} />;
  }
  const sendLink = () =>
    Alert.alert(t('Email a reset link?'), t('{name} gets an email to choose a new password and is signed out everywhere.', { name }), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Send link'),
        onPress: async () => {
          if (await reset.run(() => TeacherApi.resetPassword(userId, { method: 'link' }))) {
            setOpen(false);
            Alert.alert(t('Reset link sent.'));
          }
        },
      },
    ]);
  const setTemporary = async () => {
    const bad = checkNewPassword(password);
    setLocal(bad);
    if (bad) return;
    if (await reset.run(() => TeacherApi.resetPassword(userId, { method: 'set', password }))) {
      setOpen(false);
      setPassword('');
      Alert.alert(t('Password set'), t('{name} must change it when they sign in.', { name }));
    }
  };
  const pwError = local ?? fieldErr(reset.errorObject, 'password');
  return (
    <View style={styles.resetForm}>
      <Text style={kit.sectionTitle}>{t('Reset password for {name}', { name })}</Text>
      <Button label={t('Email a reset link')} size="sm" variant="outline" loading={reset.submitting} onPress={sendLink} />
      <PasswordField newPassword label={t('TEMPORARY PASSWORD')} value={password} onChangeText={setPassword} error={pwError} />
      <PasswordChecklist value={password} />
      {reset.error && !pwError ? <Text style={kit.errorText}>{reset.error}</Text> : null}
      <View style={styles.actions}>
        <Button label={t('Cancel')} size="sm" variant="outline" onPress={() => { setOpen(false); setLocal(null); }} style={styles.actionBtn} />
        <Button label={t('Set temporary password')} size="sm" variant="primary" loading={reset.submitting} onPress={setTemporary} style={styles.actionBtn} />
      </View>
    </View>
  );
};

const Tile: React.FC<{ value: string; label: string; note: string; color?: string }> = ({ value, label, note, color }) => (
  <View style={styles.tile}>
    <Text style={[styles.tileVal, color ? { color } : null]}>{value}</Text>
    <Text style={styles.tileLbl}>{label}</Text>
    <Text style={styles.tileNote}>{note}</Text>
  </View>
);

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 18, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarTxt: { fontSize: 20, fontWeight: '900', color: Colors.brand },
  name: { fontSize: 16, fontWeight: '900', color: Colors.text },
  sub: { fontSize: 11, color: Colors.text3 },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48%', flexGrow: 1, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, paddingVertical: 12, alignItems: 'center' },
  tileVal: { fontSize: 20, fontWeight: '900', color: Colors.text },
  tileLbl: { fontSize: 11, fontWeight: '700', color: Colors.text2, marginTop: 2 },
  tileNote: { fontSize: 10, color: Colors.text3, marginTop: 2 },

  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowTitle: { flex: 1, fontSize: 13.5, fontWeight: '800', color: Colors.text },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  pct: { width: 38, textAlign: 'right', fontSize: 12.5, fontWeight: '800', color: Colors.text2 },

  tally: { flexDirection: 'row' },
  tallyCell: { flex: 1, alignItems: 'center' },
  tallyVal: { fontSize: 18, fontWeight: '900', color: Colors.text },
  tallyLbl: { fontSize: 10, fontWeight: '700', color: Colors.text3, marginTop: 2 },

  parentTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  parentAvatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn: { flex: 1 },
  resetWrap: { marginTop: 10 },
  resetForm: { gap: 8 },
});
