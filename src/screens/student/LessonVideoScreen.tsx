import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StudentStackParamList } from '../../types';
import { Colors, Radius, Shadow } from '../../theme';
import { StudentApi } from '../../api';
import { Icon } from '../../components/common/Icon';
import { Entrance, PressableScale } from '../../components/common/anim';
import { LessonPlayer, formatVideoTime as fmt } from '../../components/common/LessonPlayer';
import { useApi } from '../../hooks/useApi';
import { useT } from '../../i18n';

type Props = NativeStackScreenProps<StudentStackParamList, 'LessonVideo'>;

const PROGRESS_POST_INTERVAL = 10;
const COMPLETE_THRESHOLD = 0.9;

/**
 * A student watching a lesson: the shared <LessonPlayer> (encrypted HLS or a
 * plain URL), plus progress reporting (every 10 s, completion at 90 % or the
 * end, and on leaving) and the lesson panel below the video.
 */
export const LessonVideoScreen: React.FC<Props> = ({ navigation, route }) => {
  const { lessonId, title, subjectName } = route.params;
  const insets = useSafeAreaInsets();

  const { t } = useT('student');
  const lesson = useApi(signal => StudentApi.lesson(lessonId, signal), [lessonId]);
  // The next lesson in the chapter's order (siblings arrive sorted by sort_order).
  const sibs = lesson.data?.siblings ?? [];
  const here = sibs.findIndex(s => s.id === lessonId);
  const upNext = here >= 0 ? sibs[here + 1] ?? null : null;
  const [notesOpen, setNotesOpen] = useState(false);

  // HLS lessons fetch their URL from `GET /lessons/{id}/playback`; others
  // stream `content_url` directly (see LessonPlayer). A `processing` video asks
  // too: the 409 shows "Video is processing", and Retry plays it once ready.
  const wantsPlayback = lesson.data?.playback === 'hls' || lesson.data?.playback === 'processing';

  const [duration, setDuration] = useState(0);
  const [done, setDone] = useState(false);

  // Completed lessons show as done; others resume where the student stopped.
  const progress = lesson.data?.progress;
  const resumeSeconds = progress && progress.status !== 'completed' && progress.watched_seconds > 0 ? progress.watched_seconds : null;
  useEffect(() => {
    if (progress?.status === 'completed') {
      completedPosted.current = true;
      setDone(true);
    }
  }, [progress]);

  const lastPostedAt = useRef(0);
  const completedPosted = useRef(false);
  const currentRef = useRef(0);
  const durationRef = useRef(0);

  const postProgress = useCallback(
    (seconds: number, completed: boolean) => {
      StudentApi.postProgress(lessonId, { watched_seconds: Math.max(0, Math.floor(seconds)), completed }).catch(() => {});
    },
    [lessonId],
  );

  useEffect(
    () => () => {
      if (!completedPosted.current && currentRef.current > lastPostedAt.current + 2) {
        postProgress(currentRef.current, false);
      }
    },
    [postProgress],
  );

  const markComplete = () => {
    completedPosted.current = true;
    setDone(true);
    postProgress(durationRef.current || currentRef.current, true);
  };

  /** Progress reporting (`seconds` = playback position). */
  const trackTime = (seconds: number) => {
    currentRef.current = seconds;

    if (seconds - lastPostedAt.current >= PROGRESS_POST_INTERVAL) {
      lastPostedAt.current = seconds;
      postProgress(seconds, false);
    }
    if (!completedPosted.current && durationRef.current > 0 && seconds / durationRef.current >= COMPLETE_THRESHOLD) {
      completedPosted.current = true;
      setDone(true);
      postProgress(seconds, true);
    }
  };

  const finish = () => {
    if (!completedPosted.current) {
      completedPosted.current = true;
      setDone(true);
      postProgress(durationRef.current || currentRef.current, true);
    }
  };

  const onDuration = (seconds: number) => {
    durationRef.current = seconds;
    setDuration(seconds);
  };

  return (
    <View style={styles.root}>
      <LessonPlayer
        lessonId={lessonId}
        fetchPlayback={wantsPlayback}
        directUrl={lesson.data?.content_url}
        poster={lesson.data?.thumbnail}
        loading={lesson.loading}
        loadError={lesson.errorObject}
        onRetryLoad={lesson.refetch}
        title={title}
        subjectName={subjectName}
        resumeSeconds={resumeSeconds}
        done={done}
        onBack={() => navigation.goBack()}
        onOpenPlans={() => navigation.navigate('Subscription')}
        onTime={trackTime}
        onDuration={onDuration}
        onEnded={finish}
      />

      {/* ── Professional lesson panel ─────────────────────────────── */}
      <ScrollView style={styles.panel} contentContainerStyle={[styles.panelContent, { paddingBottom: insets.bottom + 32 }]} showsVerticalScrollIndicator={false}>
        <Entrance index={0}>
          <View style={styles.chipRow}>
            {subjectName ? <View style={styles.chip}><Icon name="book" size={11} color={Colors.primaryDark} /><Text style={styles.chipTxt}>{subjectName}</Text></View> : null}
            {duration > 0 ? <View style={styles.chip}><Icon name="clock" size={11} color={Colors.primaryDark} /><Text style={styles.chipTxt}>{fmt(duration)}</Text></View> : null}
          </View>
          <Text style={styles.lessonTitle}>{title ?? t('Lesson')}</Text>
        </Entrance>

        <Entrance index={1}>
          <PressableScale style={[styles.markBtn, done && styles.markBtnDone]} onPress={markComplete} disabled={done}>
            <Icon name="checkmark" size={16} color={done ? Colors.white : Colors.brand} />
            <Text style={[styles.markTxt, done && { color: Colors.white }]}>{done ? t('Completed', { ctx: 'button state: lesson already marked complete' }) : t('Mark as complete')}</Text>
          </PressableScale>
        </Entrance>

        {lesson.data?.content_body ? (
          <>
            <Entrance index={2}>
              <Text style={styles.sectionTitle}>{t('About this lesson')}</Text>
              <Text style={styles.body} numberOfLines={6}>{lesson.data.content_body.trim()}</Text>
            </Entrance>

            <Entrance index={3}>
              <Text style={styles.sectionTitle}>{t('Resources')}</Text>
              <PressableScale style={styles.resourceRow} onPress={() => setNotesOpen(true)}>
                <View style={styles.resourceIcon}><Icon name="document" size={20} color={Colors.danger} /></View>
                <View style={styles.resourceFlex}>
                  <Text style={styles.resourceTitle}>{t('Lesson notes')}</Text>
                  <Text style={styles.resourceSub}>{t('Read the full notes')}</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </PressableScale>
            </Entrance>
          </>
        ) : null}

        {upNext && (
          <Entrance index={4}>
            <Text style={styles.sectionTitle}>{t('Up next')}</Text>
            <PressableScale style={styles.upNext} onPress={() => navigation.replace('LessonDetail', { lessonId: upNext.id, title: upNext.title })}>
              <View style={styles.upNextIcon}><Icon name={upNext.type === 'video' ? 'video' : upNext.type === 'pdf' ? 'pdf' : upNext.type === 'quiz' ? 'edit' : 'document'} size={20} color={Colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.upNextLabel}>{t('NEXT LESSON')}</Text>
                <Text style={styles.upNextTitle} numberOfLines={1}>{upNext.title}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </PressableScale>
          </Entrance>
        )}

        <Text style={styles.hint}>{t('Your progress saves automatically as you watch.')}</Text>
      </ScrollView>

      <Modal visible={notesOpen} animationType="slide" onRequestClose={() => setNotesOpen(false)}>
        <View style={[styles.notesRoot, { paddingTop: insets.top + 8 }]}>
          <View style={styles.notesHead}>
            <Text style={styles.notesTitle} numberOfLines={1}>{t('{title} · Notes', { title: title ?? t('Lesson') })}</Text>
            <TouchableOpacity onPress={() => setNotesOpen(false)} hitSlop={hit}>
              <Icon name="close" size={18} color={Colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.notesBody}>
            <Text style={styles.body}>{lesson.data?.content_body?.trim()}</Text>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const hit = { top: 10, bottom: 10, left: 10, right: 10 };

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.bg },
  panel: { flex: 1 },
  panelContent: { padding: 18, gap: 18, paddingBottom: 32 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: Colors.primaryLight, borderRadius: Radius.full, paddingHorizontal: 10, paddingVertical: 5 },
  chipTxt: { fontSize: 10.5, fontWeight: '800', color: Colors.primaryDark, letterSpacing: 0.2 },
  lessonTitle: { fontSize: 20, fontWeight: '900', color: Colors.text, letterSpacing: -0.5, lineHeight: 26 },
  markBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.primary, borderRadius: Radius.md, paddingVertical: 14, ...Shadow.sm },
  markBtnDone: { backgroundColor: Colors.success },
  markTxt: { fontSize: 14, fontWeight: '800', color: Colors.brand },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: Colors.text, marginBottom: 8 },
  body: { fontSize: 13, color: Colors.text2, lineHeight: 20 },
  resourceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  resourceIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: Colors.dangerLight, alignItems: 'center', justifyContent: 'center' },
  resourceTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  resourceSub: { fontSize: 11, color: Colors.text2, marginTop: 2 },
  upNext: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border2, padding: 12, ...Shadow.sm },
  upNextIcon: { width: 46, height: 46, borderRadius: 13, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  upNextLabel: { fontSize: 9, fontWeight: '800', color: Colors.primaryDark, letterSpacing: 0.6 },
  upNextTitle: { fontSize: 13.5, fontWeight: '700', color: Colors.text, marginTop: 2 },
  chevron: { fontSize: 22, color: Colors.text3 },
  resourceFlex: { flex: 1 },
  notesRoot: { flex: 1, backgroundColor: Colors.bg },
  notesHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  notesTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: Colors.text, marginRight: 12 },
  notesBody: { padding: 18, paddingBottom: 40 },
  hint: { fontSize: 11, color: Colors.text3, textAlign: 'center' },
});
