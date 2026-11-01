/**
 * Teacher · Live class detail — schedule, attendees, open the meeting, cancel.
 * Wired to GET /teacher/live-classes/{id} and POST /teacher/live-classes/{id}/cancel
 * via TeacherApi.liveClass() / TeacherApi.cancelLiveClass().
 * Route params: { liveId: number; title?: string }.
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Alert } from 'react-native';
import { Colors } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { TeacherApi, resolveMediaUrl, openExternalUrl } from '../../api';
import { useT, type TOptions } from '../../i18n';
import { TeacherScreen, kit, dateTimeLoc } from './teacherKit';

type Translate = (text: string, opts?: TOptions) => string;

export const liveStatusLabel = (s: string | undefined, t: Translate): string =>
  s === 'live'
    ? t('Live now')
    : s === 'scheduled'
      ? t('Scheduled', { ctx: 'live class status' })
      : s === 'ended'
        ? t('Ended', { ctx: 'live class status' })
        : s === 'cancelled'
          ? t('Cancelled', { ctx: 'live class status' })
          : '—';

export const liveStatusColors = (s?: string): { bg: string; fg: string } =>
  s === 'live' ? { bg: Colors.dangerLight, fg: Colors.danger }
  : s === 'scheduled' ? { bg: Colors.primaryLight, fg: Colors.primaryDark }
  : s === 'cancelled' ? { bg: Colors.dangerLight, fg: Colors.danger }
  : { bg: Colors.bg2, fg: Colors.text2 };

export const TeacherLiveClassDetailScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { t, locale } = useT('teacher');
  const liveId: number = route.params.liveId;
  const { data, loading, error, refetch, refreshing } = useApi(signal => TeacherApi.liveClass(liveId, signal), [liveId]);
  const cancel = useAsyncAction();

  const status = data?.liveStatus;
  const canCancel = status === 'scheduled' || status === 'live';
  const canOpen = !!data?.meetingUrl && (status === 'scheduled' || status === 'live');

  const confirmCancel = () =>
    Alert.alert(t('Cancel this class?'), t('Students will no longer be able to join.'), [
      { text: t('Keep it'), style: 'cancel' },
      {
        text: t('Cancel class'),
        style: 'destructive',
        onPress: async () => {
          const res = await cancel.run(() => TeacherApi.cancelLiveClass(liveId));
          if (res) refetch();
        },
      },
    ]);

  const colors = liveStatusColors(status);

  return (
    <TeacherScreen title={data?.title ?? route.params.title ?? t('Live class')} subtitle={t('LIVE CLASS')} onBack={() => navigation.goBack()}>
      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data ? (
        <>
          <ScrollView
            contentContainerStyle={kit.scroll}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
          >
            <View style={kit.card}>
              <Row label={t('When')} value={dateTimeLoc(data.scheduledAt, locale)} />
              <Row label={t('Duration')} value={t('{n} minutes', { n: data.durationMin })} />
              {data.hostName ? <Row label={t('Host')} value={data.hostName} /> : null}
              {data.audienceLabel ? <Row label={t('Audience')} value={data.audienceLabel} /> : null}
              {data.subjectName ? <Row label={t('Subject')} value={data.subjectName} /> : null}
              <Row label={t('Provider')} value={data.provider === 'external' ? t('External link') : 'Jitsi'} />
              <Row label={t('Status')} value={liveStatusLabel(status, t)} color={colors.fg} />
            </View>

            {data.description ? (
              <View style={kit.card}>
                <Text style={styles.cardTitle}>{t('About', { ctx: 'description of the live class' })}</Text>
                <Text style={kit.muted}>{data.description}</Text>
              </View>
            ) : null}

            {data.attendees.length > 0 && (
              <View style={kit.card}>
                <Text style={styles.cardTitle}>{t('Attendees ({n})', { n: data.attendees.length })}</Text>
                {data.attendees.map(a => (
                  <View key={a.userId} style={styles.attRow}>
                    <Text style={styles.attName}>{a.name ?? t('Student')}</Text>
                    <Text style={styles.attTime}>{a.joinedAt ? t('joined {time}', { time: new Date(a.joinedAt).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) }) : '—'}</Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>

          {(canOpen || canCancel) && (
            <View style={kit.footer}>
              {cancel.error ? <Text style={kit.errorText}>{cancel.error}</Text> : null}
              {canOpen && (
                <Button label={t('Open meeting')} variant="primary" icon={<Icon name="video" size={16} color={Colors.brand} />} onPress={() => openExternalUrl(resolveMediaUrl(data.meetingUrl))} />
              )}
              {canCancel && (
                <Button label={cancel.submitting ? t('Cancelling…') : t('Cancel class')} variant="danger" loading={cancel.submitting} onPress={confirmCancel} />
              )}
            </View>
          )}
        </>
      ) : null}
    </TeacherScreen>
  );
};

const Row: React.FC<{ label: string; value: string; color?: string }> = ({ label, value, color }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={[styles.rowValue, color ? { color } : null]}>{value || '—'}</Text>
  </View>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  rowLabel: { fontSize: 12, color: Colors.text3, fontWeight: '600' },
  rowValue: { fontSize: 13, color: Colors.text, fontWeight: '700' },
  cardTitle: { fontSize: 13, fontWeight: '800', color: Colors.text, marginBottom: 8 },
  attRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  attName: { fontSize: 12, fontWeight: '600', color: Colors.text },
  attTime: { fontSize: 11, color: Colors.text3 },
});
