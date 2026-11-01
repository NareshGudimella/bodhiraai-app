/**
 * Parent · Assignments — the child's assignments with their status (graded,
 * submitted, pending, missed), score and the teacher's feedback.
 *
 * Live data: ParentApi.assignments(studentId). The student id comes from a
 * `childId` route param when present, else the child selected in the profile switcher
 * (ParentChildContext).
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar, RefreshControl, TouchableOpacity } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, AnimatedCounter } from '../../components/common/anim';
import { GlowBlob } from '../../components/illustrations/OnboardingArt';
import { useApi } from '../../hooks/useApi';
import { ParentApi } from '../../api';
import { useParentChild } from './ParentChildContext';
import { useT } from '../../i18n';

const STATUS_META: Record<string, { color: string; tint: string }> = {
  graded: { color: Colors.success, tint: Colors.successLight },
  submitted: { color: Colors.primaryDark, tint: Colors.primaryLight },
  pending: { color: Colors.warning, tint: Colors.warningLight },
  missed: { color: Colors.danger, tint: Colors.dangerLight },
};
const metaFor = (status: string) => STATUS_META[status] ?? { color: Colors.text2, tint: Colors.bg2 };

type TFn = ReturnType<typeof useT>['t'];
const statusLabel = (t: TFn, status: string): string => {
  switch (status) {
    case 'graded': return t('Graded', { ctx: 'assignment status' });
    case 'submitted': return t('Submitted', { ctx: 'assignment status' });
    case 'pending': return t('Pending', { ctx: 'assignment status' });
    case 'missed': return t('Missed', { ctx: 'assignment status' });
    default: return status;
  }
};

export const ParentAssignmentsScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { t } = useT('parent');
  const paramId: number | undefined = route?.params?.childId;

  const { home, childId } = useParentChild();
  const resolvedId = paramId ?? childId;

  const list = useApi(
    signal => {
      if (resolvedId == null) return Promise.reject(new Error(t('No child linked to this account.')));
      return ParentApi.assignments(resolvedId, signal);
    },
    [resolvedId],
  );

  const loading = (home.loading && !home.data) || (resolvedId != null && list.loading && !list.data);
  const error = home.error ?? (resolvedId != null ? list.error : null);
  const noChild = !home.loading && resolvedId == null;
  const data = list.data;

  const totals = data
    ? [
        { value: data.totals.graded, label: statusLabel(t, 'graded'), ...STATUS_META.graded },
        { value: data.totals.submitted, label: statusLabel(t, 'submitted'), ...STATUS_META.submitted },
        { value: data.totals.pending, label: statusLabel(t, 'pending'), ...STATUS_META.pending },
        { value: data.totals.missed, label: statusLabel(t, 'missed'), ...STATUS_META.missed },
      ]
    : [];

  const onRefresh = () => { home.refetch(); list.refetch(); };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroGlow} pointerEvents="none"><GlowBlob size={220} /></View>
        <SafeAreaView edges={['top']}>
          <View style={styles.topbar}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Back')}><Text style={styles.backIcon}>‹</Text></TouchableOpacity>
            <Text style={styles.topTitle}>{t('Assignments')}</Text>
            <View style={styles.topSpacer} />
          </View>
          <Text style={styles.heroSub}>
            {data
              ? data.totals.total === 1
                ? t('{n} assignment from your child’s classes', { n: data.totals.total })
                : t('{n} assignments from your child’s classes', { n: data.totals.total })
              : t('Your child’s homework and grades')}
          </Text>
        </SafeAreaView>
      </LinearGradient>

      {loading ? (
        <View style={styles.sheet}><LoadingState /></View>
      ) : noChild ? (
        <View style={styles.sheet}>
          <EmptyState icon="child" title={t('No child linked')} sub={t('Once your child is linked, their assignments appear here.')} />
        </View>
      ) : error ? (
        <View style={styles.sheet}><ErrorState message={error} onRetry={onRefresh} /></View>
      ) : data ? (
        <ScrollView
          style={styles.sheet}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={list.refreshing || home.refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          <Entrance index={0} style={styles.summaryGrid}>
            {totals.map(tot => (
              <View key={tot.label} style={styles.summaryTile}>
                <AnimatedCounter value={tot.value} style={[styles.summaryVal, { color: tot.color }]} />
                <Text style={styles.summaryLbl}>{tot.label}</Text>
              </View>
            ))}
          </Entrance>

          {data.assignments.length === 0 ? (
            <Entrance index={1}>
              <EmptyState icon="clipboard" title={t('No assignments yet')} sub={t('Assignments from your child’s classes will appear here.')} />
            </Entrance>
          ) : (
            data.assignments.map((a, i) => {
              const meta = metaFor(a.status);
              return (
                <Entrance key={a.id} index={i + 1} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={styles.cardInfo}>
                      <Text style={styles.cardTitle} numberOfLines={2}>{a.title}</Text>
                      <Text style={styles.cardMeta} numberOfLines={1}>
                        {[a.subject, a.className, a.dueDate ? t('Due {date}', { date: a.dueDate }) : null].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: meta.tint }]}>
                      <Text style={[styles.statusTxt, { color: meta.color }]}>{statusLabel(t, a.status)}</Text>
                    </View>
                  </View>
                  {a.score != null && (
                    <Text style={styles.score}>{t('Score:')} <Text style={styles.scoreVal}>{a.score}/{a.maxMarks}</Text></Text>
                  )}
                  {!!a.feedback && <Text style={styles.feedback}>“{a.feedback}”</Text>}
                </Entrance>
              );
            })
          )}
        </ScrollView>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A0A0C' },

  hero: { paddingHorizontal: 16, paddingBottom: 30, overflow: 'hidden' },
  heroGlow: { position: 'absolute', top: -60, right: -40, opacity: 0.8 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingTop: 4 },
  backBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(196,149,96,0.15)', borderWidth: 1, borderColor: 'rgba(196,149,96,0.25)', alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 26, color: Colors.primary, fontWeight: '300', marginTop: -2 },
  topTitle: { fontSize: 16, fontWeight: '800', color: '#F5E8D0' },
  topSpacer: { width: 40 },
  heroSub: { fontSize: 12, color: 'rgba(245,232,208,0.7)', marginTop: 14, textAlign: 'center' },

  sheet: { flex: 1, backgroundColor: Colors.bg, marginTop: -18, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  content: { padding: 16, paddingTop: 22, gap: 12, paddingBottom: 32 },

  summaryGrid: { flexDirection: 'row', gap: 8 },
  summaryTile: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 13, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, ...Shadow.sm },
  summaryVal: { fontSize: 18, fontWeight: '900' },
  summaryLbl: { fontSize: 10, fontWeight: '700', color: Colors.text3 },

  card: { backgroundColor: Colors.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border2, padding: 14, gap: 8, ...Shadow.sm },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: Colors.text },
  cardMeta: { fontSize: 11, color: Colors.text3, marginTop: 3 },
  statusPill: { borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  statusTxt: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  score: { fontSize: 12, color: Colors.text2 },
  scoreVal: { fontWeight: '800', color: Colors.text },
  feedback: { fontSize: 12, color: Colors.text2, fontStyle: 'italic', lineHeight: 17 },
});
