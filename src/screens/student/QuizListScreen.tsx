import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Radius, Shadow } from '../../theme';
import { Chip } from '../../components/common/Chip';
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { StudentApi, type ApiQuizSummary } from '../../api';
import { useT } from '../../i18n';
import { clockTime, type TFn } from './studentFormat';

function statusChip(status: string | null | undefined, t: TFn): { label: string; variant: 'primary' | 'success' | 'warning' } {
  switch ((status ?? '').toLowerCase()) {
    case 'completed':
    case 'attempted':
    case 'graded':
      return { label: t('Done', { ctx: 'quiz status: already taken' }), variant: 'success' };
    case 'in_progress':
      return { label: t('In progress', { ctx: 'quiz status: started, not submitted' }), variant: 'warning' };
    default:
      return { label: t('Available', { ctx: 'quiz status: can be taken' }), variant: 'primary' };
  }
}

export const QuizListScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { t, locale } = useT('student');
  const { data, loading, error, refetch, refreshing } = useApi(signal => StudentApi.quizzes(signal), []);
  const quizzes = data ?? [];

  const open = (q: ApiQuizSummary) => navigation.navigate('QuizDetail', { quizId: q.id, title: q.title });

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>{t('Quizzes', { ctx: 'screen title' })}</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading && !data ? (
        <LoadingState />
      ) : error && !data ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor={Colors.primary} />}
        >
          {quizzes.length === 0 ? (
            <EmptyState icon="edit" title={t('No quizzes yet')} sub={t('New quizzes from your teachers will show up here.')} />
          ) : (
            quizzes.map((q, i) => {
              const chip = statusChip(q.status, t);
              return (
                <Entrance key={q.id} index={i}>
                  <PressableScale style={styles.card} onPress={() => open(q)}>
                    <View style={styles.cardTop}>
                      <Text style={styles.title} numberOfLines={2}>
                        {q.title}
                      </Text>
                      <Chip label={chip.label} variant={chip.variant} small />
                    </View>
                    <View style={styles.metaRow}>
                      {q.subject ? (
                        <View style={styles.metaItem}>
                          <Icon name="book" size={13} color={Colors.text3} />
                          <Text style={styles.meta}>{q.subject}</Text>
                        </View>
                      ) : null}
                      {q.questions_count != null ? (
                        <View style={styles.metaItem}>
                          <Icon name="help" size={13} color={Colors.text3} />
                          <Text style={styles.meta}>{t('{n} Qs', { n: q.questions_count, ctx: 'short for questions' })}</Text>
                        </View>
                      ) : null}
                      {q.duration_min != null ? (
                        <View style={styles.metaItem}>
                          <Icon name="clock" size={13} color={Colors.text3} />
                          <Text style={styles.meta}>{t('{n}m', { n: q.duration_min, ctx: 'duration in minutes, short' })}</Text>
                        </View>
                      ) : null}
                      {q.total_marks != null ? (
                        <View style={styles.metaItem}>
                          <Icon name="star" size={13} color={Colors.warning} />
                          <Text style={styles.meta}>{t('{n} marks', { n: q.total_marks })}</Text>
                        </View>
                      ) : null}
                    </View>
                    {q.starts_at ? <Text style={styles.starts}>{t('Starts {time}', { time: clockTime(q.starts_at, locale) })}</Text> : null}
                  </PressableScale>
                </Entrance>
              );
            })
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border2,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.bg2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: { fontSize: 26, color: Colors.text },
  topTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: Colors.text, textAlign: 'center', marginHorizontal: 8 },
  scroll: { padding: 16, gap: 12, paddingBottom: 24 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border2,
    padding: 14,
    gap: 8,
    ...Shadow.sm,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, justifyContent: 'space-between' },
  title: { flex: 1, fontSize: 14, fontWeight: '700', color: Colors.text, lineHeight: 20 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 11, color: Colors.text2 },
  starts: { fontSize: 11, color: Colors.text3 },
});
