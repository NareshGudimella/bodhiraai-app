import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar, TextInput, Alert, Modal, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StudentStackParamList } from '../../types';
import { Colors, Radius, Shadow } from '../../theme';
import { ProgressBar } from '../../components/common/ProgressBar';
import { Button } from '../../components/common/Button';
import { Icon } from '../../components/common/Icon';
import { LoadingState, ErrorState, EmptyState } from '../../components/common/ScreenStates';
import { useApi } from '../../hooks/useApi';
import { useAsyncAction } from '../../hooks/useAsyncAction';
import { StudentApi, type AnswerValue, type ApiQuizQuestion } from '../../api';
import { useT } from '../../i18n';
import { LIMITS } from '../../utils/inputLimits';
import { CharCount } from '../../components/common/CharCount';

type Props = NativeStackScreenProps<StudentStackParamList, 'QuizActive'>;

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function isAnswered(value?: AnswerValue): boolean {
  if (!value) return false;
  if (value.selected_option_ids && value.selected_option_ids.length > 0) return true;
  if (typeof value.text === 'string' && value.text.trim() !== '') return true;
  if (typeof value.boolean === 'boolean') return true;
  return false;
}

/**
 * Per-question save state (not in legacy: the web quiz posts answers on submit).
 *   pending — changed locally, not sent yet (short answer still being typed)
 *   saving  — request in flight
 *   saved   — the server has the latest value
 *   failed  — the last request for the latest value failed
 */
type SaveStatus = 'pending' | 'saving' | 'saved' | 'failed';

export const QuizScreen: React.FC<Props> = ({ navigation, route }) => {
  const { attemptId, quizId, title, durationMin } = route.params;
  const { t } = useT('student');
  const { data, loading, error, refetch } = useApi(signal => StudentApi.quiz(quizId, signal), [quizId]);
  const submitAction = useAsyncAction();

  const questions = useMemo(() => data?.questions ?? [], [data]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [padOpen, setPadOpen] = useState(false);
  const [seconds, setSeconds] = useState<number | null>(durationMin ? durationMin * 60 : null);
  const [saveStatus, setSaveStatusState] = useState<Record<number, SaveStatus>>({});
  const [flushing, setFlushing] = useState(false);

  const submittedRef = useRef(false);
  const autoSubmittedRef = useRef(false);
  // Mirrors of `answers` / `saveStatus` so async code reads the latest values.
  const answersRef = useRef<Record<number, AnswerValue>>({});
  const statusRef = useRef<Record<number, SaveStatus>>({});
  // Per-question request counter: only the newest request may set the status.
  const seqRef = useRef<Record<number, number>>({});

  const setStatus = useCallback((qid: number, st: SaveStatus) => {
    statusRef.current = { ...statusRef.current, [qid]: st };
    setSaveStatusState(statusRef.current);
  }, []);

  const setAnswer = useCallback((qid: number, value: AnswerValue) => {
    answersRef.current = { ...answersRef.current, [qid]: value };
    setAnswers(answersRef.current);
  }, []);

  /** Send one answer; resolves true when the server stored it. Never throws. */
  const sendAnswer = useCallback(
    async (qid: number, value: AnswerValue): Promise<boolean> => {
      const seq = (seqRef.current[qid] ?? 0) + 1;
      seqRef.current[qid] = seq;
      setStatus(qid, 'saving');
      try {
        await StudentApi.answer(attemptId, { question_id: qid, answer: value });
        if (seqRef.current[qid] === seq) setStatus(qid, 'saved');
        return true;
      } catch {
        if (seqRef.current[qid] === seq) setStatus(qid, 'failed');
        return false;
      }
    },
    [attemptId, setStatus],
  );

  /**
   * Before submitting, re-send every answer whose last save didn't succeed
   * (failed, still in flight, or typed but not sent yet). Resolves true when
   * the server has every answer. (not in legacy)
   */
  const flushUnsaved = useCallback(async (): Promise<boolean> => {
    const toSend = questions.filter(x => {
      const v = answersRef.current[x.id];
      const st = statusRef.current[x.id];
      if (!v || st === undefined || st === 'saved') return false;
      // A short answer typed and then cleared before it was ever sent: nothing to save.
      return !(st === 'pending' && !isAnswered(v));
    });
    if (toSend.length === 0) return true;
    const results = await Promise.all(toSend.map(x => sendAnswer(x.id, answersRef.current[x.id])));
    return results.every(Boolean);
  }, [questions, sendAnswer]);

  const doSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setFlushing(true);
    const allSaved = await flushUnsaved();
    setFlushing(false);
    if (!allSaved) {
      // Don't hand in a quiz the server has only part of: let the student retry.
      submittedRef.current = false;
      Alert.alert(
        t('Some answers weren’t saved'),
        t('We couldn’t save all your answers. Check your connection, then try submitting again. Unsaved questions are marked in the question list.'),
        [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Try again'), onPress: () => void doSubmitRef.current() },
        ],
      );
      return;
    }
    const result = await submitAction.run(() => StudentApi.submit(attemptId));
    if (result) {
      navigation.replace('QuizResult', { result, quizTitle: data?.title ?? title });
    } else {
      submittedRef.current = false; // allow retry on failure
    }
  }, [attemptId, flushUnsaved, data?.title, navigation, submitAction, title, t]);
  const doSubmitRef = useRef(doSubmit);
  doSubmitRef.current = doSubmit;

  // Countdown timer → auto-submit once at zero (a failed attempt is retried by the student).
  useEffect(() => {
    if (seconds == null) return;
    if (seconds <= 0) {
      if (!autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void doSubmitRef.current();
      }
      return;
    }
    const id = setInterval(() => setSeconds(s => (s == null ? s : Math.max(0, s - 1))), 1000);
    return () => clearInterval(id);
  }, [seconds]);

  const saveAnswer = useCallback(
    (q: ApiQuizQuestion, value: AnswerValue) => {
      setAnswer(q.id, value);
      // Status is tracked per question; a failure shows a Retry on the question
      // and is re-sent before submit (not in legacy).
      void sendAnswer(q.id, value);
    },
    [setAnswer, sendAnswer],
  );

  const retrySave = (qid: number) => {
    const v = answersRef.current[qid];
    if (v) void sendAnswer(qid, v);
  };

  const toggleFlag = (qid: number) =>
    setFlagged(prev => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      return next;
    });

  const answeredCount = useMemo(
    () => questions.filter(q => isAnswered(answers[q.id])).length,
    [questions, answers],
  );

  const confirmSubmit = () => {
    const remaining = questions.length - answeredCount;
    if (remaining > 0) {
      Alert.alert(
        t('Submit quiz?'),
        remaining === 1
          ? t('You have 1 unanswered question. Submit anyway?')
          : t('You have {n} unanswered questions. Submit anyway?', { n: remaining }),
        [
          { text: t('Keep going'), style: 'cancel' },
          { text: t('Submit', { ctx: 'button: hand in the quiz' }), style: 'destructive', onPress: () => void doSubmit() },
        ],
      );
    } else {
      Alert.alert(t('Submit quiz?'), t('You can’t change answers after submitting.'), [
        { text: t('Review', { ctx: 'button: go back and check answers' }), style: 'cancel' },
        { text: t('Submit', { ctx: 'button: hand in the quiz' }), onPress: () => void doSubmit() },
      ]);
    }
  };

  const confirmExit = () => {
    Alert.alert(t('Leave quiz?'), t('Your answers are saved, but the attempt stays in progress.'), [
      { text: t('Stay'), style: 'cancel' },
      { text: t('Leave'), style: 'destructive', onPress: () => navigation.goBack() },
    ]);
  };

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  // ── Loading / error / empty ────────────────────────────────────────────────
  if (loading && !data) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <LoadingState label={t('Loading questions…')} />
      </SafeAreaView>
    );
  }
  if (error && !data) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ErrorState message={error} onRetry={refetch} />
      </SafeAreaView>
    );
  }
  if (questions.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <EmptyState icon="edit" title={t('No questions')} sub={t('This quiz has no questions to attempt.')} />
      </SafeAreaView>
    );
  }

  const q = questions[index];
  const value = answers[q.id];
  const status = saveStatus[q.id];
  const isLast = index === questions.length - 1;
  const lowTime = seconds != null && seconds <= 60;

  const renderOptions = () => {
    const options = q.options ?? [];

    // Short answer: free text, sent as the typed answer.
    if (q.type === 'short') {
      return (
        <>
        <TextInput
          style={styles.fillInput}
          placeholder={t('Type your answer…')}
          placeholderTextColor={Colors.text3}
          value={value?.text ?? ''}
          onChangeText={v => {
            setAnswer(q.id, { text: v });
            setStatus(q.id, 'pending');
          }}
          onEndEditing={e => saveAnswer(q, { text: e.nativeEvent.text })}
          maxLength={LIMITS.quizAnswer}
          multiline
        />
        <CharCount value={value?.text ?? ''} max={LIMITS.quizAnswer} />
        </>
      );
    }

    // True/false with no stored options: the two fixed choices.
    const choices = options.length
      ? options
      : [
          { id: 1, key: 'True', text: t('True') },
          { id: 2, key: 'False', text: t('False') },
        ];

    // An mcq with several correct letters takes several selections.
    const multi = q.multiple === true;
    const selectedIds = value?.selected_option_ids ?? [];
    return choices.map((opt, i) => {
      const selected = selectedIds.includes(opt.id);
      const onPress = () => {
        const ids = multi ? (selected ? selectedIds.filter(id => id !== opt.id) : [...selectedIds, opt.id]) : [opt.id];
        saveAnswer(q, {
          selected_option_ids: ids,
          selected_keys: choices.filter(c => ids.includes(c.id)).map(c => c.key ?? String(c.id)),
        });
      };
      return (
        <TouchableOpacity
          key={opt.id}
          style={[styles.option, selected && styles.optionSelected]}
          activeOpacity={0.85}
          onPress={onPress}
        >
          <View style={[styles.optCircle, selected && styles.optCircleSelected, multi && styles.optSquare]}>
            <Text style={[styles.optLetter, selected && { color: Colors.brand }]}>{opt.key && opt.key.length === 1 ? opt.key : LETTERS[i] ?? '•'}</Text>
          </View>
          <Text style={styles.optText}>{opt.text}</Text>
        </TouchableOpacity>
      );
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={Colors.bg} />

      {/* Topbar */}
      <View style={styles.topbar}>
        <TouchableOpacity onPress={confirmExit} style={styles.closeBtn}>
          <Icon name="close" size={14} color={Colors.text} />
        </TouchableOpacity>
        <View style={styles.topCenter}>
          <Text style={styles.quizLabel} numberOfLines={1}>
            {data?.title ?? title ?? t('Quiz')}
          </Text>
          <ProgressBar
            value={Math.round(((index + 1) / questions.length) * 100)}
            variant="primary"
            height={4}
            style={{ marginTop: 4, width: 140 }}
          />
        </View>
        {seconds != null ? (
          <Text style={[styles.timer, lowTime && styles.timerLow]}>{fmt(seconds)}</Text>
        ) : (
          <Text style={styles.qCounter}>
            {index + 1}/{questions.length}
          </Text>
        )}
      </View>

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        <View style={styles.questionCard}>
          <View style={styles.qHeader}>
            <Text style={styles.qBadge}>
              {t('Question {n} of {total}', { n: index + 1, total: questions.length })}
              {q.marks ? ` · ${q.marks === 1 ? t('1 mark') : t('{n} marks', { n: q.marks })}` : ''}
            </Text>
            <TouchableOpacity onPress={() => toggleFlag(q.id)} hitSlop={hit} style={styles.flagBtn}>
              <Icon name="flag" size={12} color={flagged.has(q.id) ? Colors.warning : Colors.text3} />
              <Text style={[styles.flag, flagged.has(q.id) && styles.flagOn]}>
                {flagged.has(q.id) ? t('Flagged') : t('Flag', { ctx: 'button: mark a question for review' })}
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.question}>{q.text}</Text>
          {q.multiple ? <Text style={styles.hint}>{t('Select all that apply.')}</Text> : null}
          {status === 'saving' ? (
            <Text style={styles.saveNote}>{t('Saving…')}</Text>
          ) : status === 'failed' ? (
            <View style={styles.saveFailedRow}>
              <Text style={styles.saveFailed}>{t('Your answer wasn’t saved.')}</Text>
              <TouchableOpacity onPress={() => retrySave(q.id)} hitSlop={hit}>
                <Text style={styles.saveRetry}>{t('Retry')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {renderOptions()}
        </ScrollView>

      {/* Bottom nav */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.navBtn, index === 0 && styles.navBtnDisabled]}
          disabled={index === 0}
          onPress={() => setIndex(i => Math.max(0, i - 1))}
        >
          <Text style={styles.navTxt}>{t('‹ Prev')}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.padBtn} onPress={() => setPadOpen(true)}>
          <Text style={styles.padTxt}>
            {answeredCount}/{questions.length}
          </Text>
        </TouchableOpacity>

        {isLast ? (
          <View style={styles.submitWrap}>
            <Button
              label={submitAction.submitting || flushing ? t('Submitting…') : t('Submit', { ctx: 'button: hand in the quiz' })}
              variant="primary"
              size="sm"
              fullWidth={false}
              loading={submitAction.submitting || flushing}
              disabled={submitAction.submitting || flushing}
              onPress={confirmSubmit}
            />
          </View>
        ) : (
          <TouchableOpacity style={styles.navBtn} onPress={() => setIndex(i => Math.min(questions.length - 1, i + 1))}>
            <Text style={styles.navTxt}>{t('Next ›')}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Question pad */}
      <Modal visible={padOpen} transparent animationType="fade" onRequestClose={() => setPadOpen(false)}>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setPadOpen(false)}>
          <View style={styles.padSheet}>
            <Text style={styles.padTitle}>{t('Questions')}</Text>
            <View style={styles.padGrid}>
              {questions.map((qq, i) => {
                const ans = isAnswered(answers[qq.id]);
                const flg = flagged.has(qq.id);
                const unsaved = saveStatus[qq.id] === 'failed';
                return (
                  <TouchableOpacity
                    key={qq.id}
                    style={[styles.padCell, ans && styles.padCellAns, flg && styles.padCellFlag, unsaved && styles.padCellUnsaved, i === index && styles.padCellCurrent]}
                    onPress={() => {
                      setIndex(i);
                      setPadOpen(false);
                    }}
                  >
                    <Text style={[styles.padCellTxt, ans && { color: Colors.white }]}>{i + 1}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: Colors.success }]} />
                <Text style={styles.legendTxt}>{t('Answered')}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: Colors.warning }]} />
                <Text style={styles.legendTxt}>{t('Flagged')}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: Colors.border }]} />
                <Text style={styles.legendTxt}>{t('Unanswered')}</Text>
              </View>
              {Object.values(saveStatus).includes('failed') ? (
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: Colors.danger }]} />
                  <Text style={styles.legendTxt}>{t('Not saved', { ctx: 'quiz answer save failed' })}</Text>
                </View>
              ) : null}
            </View>
            <Button label={t('Submit quiz')} variant="primary" onPress={() => { setPadOpen(false); confirmSubmit(); }} />
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
};

const hit = { top: 8, bottom: 8, left: 8, right: 8 };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  flex1: { flex: 1 },
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border2,
  },
  closeBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.bg2, alignItems: 'center', justifyContent: 'center' },
  topCenter: { alignItems: 'center', flex: 1 },
  quizLabel: { fontSize: 12, fontWeight: '700', color: Colors.text, maxWidth: 180 },
  qCounter: { fontSize: 14, fontWeight: '800', color: Colors.primary, minWidth: 44, textAlign: 'right' },
  timer: { fontSize: 14, fontWeight: '800', color: Colors.text, minWidth: 50, textAlign: 'right' },
  timerLow: { color: Colors.danger },
  scroll: { padding: 16, gap: 10, paddingBottom: 16 },
  questionCard: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border2,
    ...Shadow.sm,
    marginBottom: 4,
  },
  qHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  qBadge: { fontSize: 10, fontWeight: '700', color: Colors.primary, letterSpacing: 0.3, flex: 1 },
  flagBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flag: { fontSize: 11, fontWeight: '700', color: Colors.text3 },
  flagOn: { color: Colors.warning },
  question: { fontSize: 15, fontWeight: '700', color: Colors.text, lineHeight: 22 },
  hint: { fontSize: 11, color: Colors.text3, marginTop: 6 },
  saveNote: { fontSize: 11, color: Colors.text3, marginTop: 8 },
  saveFailedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  saveFailed: { fontSize: 12, color: Colors.danger, fontWeight: '600', flexShrink: 1 },
  saveRetry: { fontSize: 12, color: Colors.primary, fontWeight: '800' },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border2,
    padding: 14,
    ...Shadow.sm,
  },
  optionSelected: { borderColor: Colors.primary, backgroundColor: Colors.primaryLight },
  optCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optSquare: { borderRadius: 6 },
  optCircleSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  optLetter: { fontSize: 10, fontWeight: '700', color: Colors.text3 },
  optText: { fontSize: 13, color: Colors.text, flex: 1, lineHeight: 19 },
  fillInput: {
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: 14,
    fontSize: 14,
    color: Colors.text,
    minHeight: 90,
    textAlignVertical: 'top',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.border2,
  },
  navBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: Radius.md,
    backgroundColor: Colors.bg2,
  },
  navBtnDisabled: { opacity: 0.45 },
  navTxt: { fontSize: 13, fontWeight: '700', color: Colors.text },
  padBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Radius.md,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  padTxt: { fontSize: 13, fontWeight: '800', color: Colors.primaryDark },
  submitWrap: { flex: 1, alignItems: 'stretch' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  padSheet: { backgroundColor: Colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 14 },
  padTitle: { fontSize: 16, fontWeight: '800', color: Colors.text },
  padGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  padCell: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  padCellAns: { backgroundColor: Colors.success, borderColor: Colors.success },
  padCellFlag: { borderColor: Colors.warning, borderWidth: 2 },
  padCellUnsaved: { borderColor: Colors.danger, borderWidth: 2 },
  padCellCurrent: { borderColor: Colors.primary, borderWidth: 2 },
  padCellTxt: { fontSize: 13, fontWeight: '800', color: Colors.text },
  legendRow: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendTxt: { fontSize: 11, color: Colors.text2 },
});
