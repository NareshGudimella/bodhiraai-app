import React from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StudentStackParamList } from '../../types';
import { Colors, Radius, Shadow } from '../../theme';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { useApi } from '../../hooks/useApi';
import { StudentApi } from '../../api';
import { untracked, useT } from '../../i18n';

/** A stored answer is a list; older rows hold `{ selected_option_ids: [...] }` or a bare string. */
function givenKeys(answer: unknown): string[] {
  if (Array.isArray(answer)) return answer.map(String);
  if (answer && typeof answer === 'object') {
    const ids = (answer as { selected_option_ids?: unknown }).selected_option_ids;
    return Array.isArray(ids) ? ids.map(String) : [];
  }
  if (typeof answer === 'string' || typeof answer === 'number') return [String(answer)];
  return [];
}

type Props = NativeStackScreenProps<StudentStackParamList, 'QuizResult'>;

export const QuizResultScreen: React.FC<Props> = ({ navigation, route }) => {
  const { result, quizTitle } = route.params;
  const { t } = useT('student');
  const pct = Math.round(result.percent ?? (result.total_marks ? (result.score / result.total_marks) * 100 : 0));
  // The quiz's own pass mark comes with the attempt (GET /student/attempts/:id).
  const detail = useApi(signal => StudentApi.attempt(result.attempt_id, signal), [result.attempt_id]);
  const review = detail.data;
  const passed = review ? review.passed : null;
  const gradeColor = passed === null ? Colors.text3 : passed ? Colors.success : Colors.danger;
  const celebration = result.celebration ?? null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0A0C" />

      <LinearGradient colors={['#1A0A0C', '#2A0E13', '#3D1520']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <SafeAreaView edges={['top']} style={styles.header}>
          <Icon name={passed ? 'trophy' : 'book'} size={52} color="#F5E8D0" style={styles.trophy} />
          <Text style={styles.title}>{t('Quiz Complete!')}</Text>
          {quizTitle ? <Text style={styles.sub}>{quizTitle}</Text> : null}

          <View style={[styles.scoreCircle, { borderColor: gradeColor }]}>
            <Text style={[styles.scoreValue, { color: gradeColor }]}>{pct}%</Text>
            <Text style={[styles.scoreLabel, untracked(t('SCORE', { ctx: 'label under the percentage in a circle' }))]}>{t('SCORE', { ctx: 'label under the percentage in a circle' })}</Text>
          </View>

          <View style={styles.gradeRow}>
            {review ? (
              <View style={[styles.gradeBadge, { backgroundColor: gradeColor + '22', borderColor: gradeColor }]}>
                <Text style={[styles.gradeText, { color: gradeColor }]}>{passed ? t('Passed') : t('Keep practising')}</Text>
              </View>
            ) : null}
            {review ? (
              <View style={[styles.gradeBadge, { backgroundColor: 'rgba(196,149,96,0.18)', borderColor: Colors.primary }]}>
                <Text style={[styles.gradeText, { color: Colors.primary }]}>{t('Pass mark {pass}/{total}', { pass: review.quiz.pass_marks, total: review.total_marks })}</Text>
              </View>
            ) : null}
          </View>
        </SafeAreaView>
      </LinearGradient>

      <SafeAreaView style={styles.body} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <Icon name="star" size={20} color={Colors.warning} />
              <Text style={[styles.statValue, { color: Colors.primary }]}>{result.score}</Text>
              <Text style={styles.statLabel}>{t('Marks scored')}</Text>
            </View>
            <View style={styles.statCard}>
              <Icon name="target" size={20} color={Colors.text} />
              <Text style={[styles.statValue, { color: Colors.text }]}>{result.total_marks}</Text>
              <Text style={styles.statLabel}>{t('Total marks')}</Text>
            </View>
            <View style={styles.statCard}>
              <Icon name="chart" size={20} color={gradeColor} />
              <Text style={[styles.statValue, { color: gradeColor }]}>{pct}%</Text>
              <Text style={styles.statLabel}>{t('Percentage')}</Text>
            </View>
          </View>

          {celebration ? (
            <View style={styles.celebrate}>
              <Text style={styles.celebrateTitle}>🎉 {celebration.headline.icon} {celebration.headline.title}</Text>
              <Text style={styles.aiText}>{celebration.headline.desc}</Text>
              <Text style={styles.celebrateXp}>{t('+{xp} XP · Level {level}', { xp: celebration.xp, level: celebration.progress.level })}</Text>
              {celebration.badges.length > 1 ? (
                <Text style={styles.aiText}>
                  {t('New badges: {list}', { list: celebration.badges.map(b => `${b.icon} ${b.title}`).join(' · ') })}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.feedback}>
            <View style={styles.aiHeader}>
              <Icon name="robot" size={18} color={Colors.primary} />
              <Text style={styles.aiTitle}>{t('How you did')}</Text>
            </View>
            <Text style={styles.aiText}>
              {passed === null
                ? t('You scored {score}/{total} ({pct}%).', { score: result.score, total: result.total_marks, pct })
                : passed
                ? t('Nice work — you scored {score}/{total} ({pct}%). Keep the momentum going with another quiz or revisit any tricky topics.', { score: result.score, total: result.total_marks, pct })
                : t("You scored {score}/{total} ({pct}%). Review the chapter and try again — you've got this.", { score: result.score, total: result.total_marks, pct })}
            </Text>
          </View>

          {review && review.answers.length > 0 ? (
            <View style={styles.reviewWrap}>
              <Text style={styles.reviewTitle}>{t('Review your answers')}</Text>
              {review.answers.map((ans, i) => {
                const given = givenKeys(ans.answer);
                const correct = (ans.correct_answer ?? []).map(String);
                const opts = ans.options ?? [];
                return (
                  <View key={ans.question_id} style={styles.qCard}>
                    <Text style={[styles.qHead, { color: ans.is_correct ? Colors.success : Colors.danger }]}>
                      {ans.is_correct
                        ? t('QUESTION {n} · CORRECT · {got}/{marks}', { n: i + 1, got: ans.marks_awarded ?? 0, marks: ans.marks })
                        : t('QUESTION {n} · INCORRECT · {got}/{marks}', { n: i + 1, got: ans.marks_awarded ?? 0, marks: ans.marks })}
                    </Text>
                    <Text style={styles.qBody}>{ans.body}</Text>
                    {opts.length ? (
                      opts.map(o => {
                        const key = String(o.key ?? o.value ?? o.text ?? '');
                        const isCorrect = correct.includes(key);
                        const isGiven = given.includes(key);
                        return (
                          <View key={key} style={[styles.opt, isCorrect && styles.optRight, isGiven && !isCorrect && styles.optWrong]}>
                            <Text style={styles.optKey}>{key}.</Text>
                            <Text style={styles.optTxt}>{o.text ?? key}</Text>
                            {isCorrect ? <Text style={styles.optTagOk}>{t('✓ Correct')}</Text> : isGiven ? <Text style={styles.optTagBad}>{t('Your answer')}</Text> : null}
                          </View>
                        );
                      })
                    ) : (
                      <Text style={styles.qShort}>
                        {t('Your answer: {answer}', { answer: given.join(', ') || '—' })}
                        {!ans.is_correct && correct.length ? `  ·  ${t('Correct: {answer}', { answer: correct.join(', ') })}` : ''}
                      </Text>
                    )}
                    {ans.explanation ? <Text style={styles.explain}>💡 {ans.explanation}</Text> : null}
                  </View>
                );
              })}
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button
              label={t('More quizzes')}
              variant="outline"
              fullWidth={false}
              style={styles.actionBtn}
              onPress={() => navigation.replace('QuizList')}
            />
            <Button
              label={t('Done', { ctx: 'button: leave the result screen' })}
              variant="primary"
              fullWidth={false}
              style={styles.actionBtn}
              onPress={() => navigation.navigate('StudentTabs')}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: { alignItems: 'center', paddingBottom: 28, paddingHorizontal: 20, gap: 6 },
  body: { flex: 1 },
  trophy: { marginTop: 12, marginBottom: 4 },
  title: { fontSize: 24, fontWeight: '900', color: '#F5E8D0', letterSpacing: -0.5 },
  sub: { fontSize: 12, color: 'rgba(245,232,208,0.7)' },
  scoreCircle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 3,
    backgroundColor: 'rgba(196,149,96,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  scoreValue: { fontSize: 28, fontWeight: '900' },
  scoreLabel: { fontSize: 9, fontWeight: '700', color: 'rgba(245,232,208,0.7)', letterSpacing: 1 },
  gradeRow: { flexDirection: 'row', gap: 10 },
  gradeBadge: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: Radius.full, borderWidth: 1 },
  gradeText: { fontSize: 13, fontWeight: '700' },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  statsGrid: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border2,
    gap: 3,
    ...Shadow.sm,
  },
  statValue: { fontSize: 20, fontWeight: '900' },
  statLabel: { fontSize: 9, color: Colors.text3, fontWeight: '600', textAlign: 'center' },
  feedback: {
    backgroundColor: Colors.primaryLight,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(196,149,96,0.2)',
    padding: 14,
  },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  aiTitle: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  aiText: { fontSize: 12, color: Colors.text, lineHeight: 18 },
  celebrate: { backgroundColor: Colors.successLight, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.success, padding: 14, gap: 4 },
  celebrateTitle: { fontSize: 15, fontWeight: '900', color: Colors.text },
  celebrateXp: { fontSize: 12, fontWeight: '800', color: Colors.success },
  reviewWrap: { gap: 10 },
  reviewTitle: { fontSize: 15, fontWeight: '800', color: Colors.text },
  qCard: { backgroundColor: Colors.white, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, gap: 6 },
  qHead: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  qBody: { fontSize: 13.5, fontWeight: '700', color: Colors.text, lineHeight: 19 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: Colors.border2, borderRadius: Radius.sm, paddingHorizontal: 10, paddingVertical: 8 },
  optRight: { backgroundColor: Colors.successLight, borderColor: Colors.success },
  optWrong: { backgroundColor: Colors.dangerLight, borderColor: Colors.danger },
  optKey: { fontSize: 12, fontWeight: '800', color: Colors.text2 },
  optTxt: { flex: 1, fontSize: 12.5, color: Colors.text },
  optTagOk: { fontSize: 10, fontWeight: '800', color: Colors.success },
  optTagBad: { fontSize: 10, fontWeight: '800', color: Colors.danger },
  qShort: { fontSize: 12.5, color: Colors.text2 },
  explain: { fontSize: 12, color: Colors.text2, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1 },
});
