/**
 * Teacher · Live classes — the classes the teacher hosts, with a schedule CTA.
 * Wired to GET /teacher/live-classes via TeacherApi.liveClasses().
 */
import React from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { TeacherApi } from '../../api';
import { useT } from '../../i18n';
import { TeacherScreen, kit, dateTimeLoc } from './teacherKit';
import { liveStatusLabel, liveStatusColors } from './TeacherLiveClassDetailScreen';

export const TeacherLiveClassesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('teacher');
  const { data, loading, error, refetch, refreshing } = useApi(signal => TeacherApi.liveClasses(signal), []);

  // Re-fetch when returning from schedule / cancel.
  const first = React.useRef(true);
  useFocusEffect(
    React.useCallback(() => {
      if (first.current) { first.current = false; return; }
      refetch();
    }, [refetch]),
  );

  const list = data ?? [];
  return (
    <TeacherScreen title={t('Live classes')} onBack={() => navigation.goBack()}>
      <ScrollView
        contentContainerStyle={kit.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
      >
        <Button label={t('Schedule a live class')} variant="primary" icon={<Icon name="video" size={16} color={Colors.brand} />} onPress={() => navigation.navigate('TeacherScheduleLiveClass')} />
        {loading && !data ? (
          <LoadingState />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : list.length === 0 ? (
          <EmptyState icon="video" title={t('No live classes yet')} sub={t('Classes you schedule will appear here.')} />
        ) : (
          list.map((lc, i) => {
            const c = liveStatusColors(lc.liveStatus);
            return (
              <Entrance key={lc.id} index={i}>
                <PressableScale style={styles.card} onPress={() => navigation.navigate('TeacherLiveClassDetail', { liveId: lc.id, title: lc.title })}>
                  <View style={styles.icon}><Icon name="video" size={20} color={Colors.primaryDark} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.title} numberOfLines={1}>{lc.title}</Text>
                    <Text style={styles.meta} numberOfLines={1}>{dateTimeLoc(lc.scheduledAt, locale)} · {t('{n} min', { n: lc.durationMin })}</Text>
                    <Text style={styles.meta} numberOfLines={1}>
                      {[lc.audienceLabel, lc.subjectName, lc.liveStatus === 'ended' ? t('{n} attended', { n: lc.attendeesCount }) : t('{n} joined', { n: lc.attendeesCount })].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: c.bg }]}><Text style={[styles.pillTxt, { color: c.fg }]}>{liveStatusLabel(lc.liveStatus, t)}</Text></View>
                </PressableScale>
              </Entrance>
            );
          })
        )}
      </ScrollView>
    </TeacherScreen>
  );
};

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  icon: { width: 46, height: 46, borderRadius: 13, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 13.5, fontWeight: '800', color: Colors.text },
  meta: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.full },
  pillTxt: { fontSize: 10.5, fontWeight: '800' },
});
