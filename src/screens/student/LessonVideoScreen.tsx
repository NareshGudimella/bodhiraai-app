import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StatusBar,
  ActivityIndicator,
  PanResponder,
  ScrollView,
  BackHandler,
  Modal,
  Platform,
  useWindowDimensions,
} from 'react-native';
import Video, { type VideoRef, type OnLoadData, type OnProgressData } from 'react-native-video';
import { VdoPlayerView } from 'vdocipher-rn-bridge';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Orientation from 'react-native-orientation-locker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StudentStackParamList } from '../../types';
import { Colors, Radius, Shadow } from '../../theme';
import { ApiError, LessonsApi, StudentApi, authedVideoSource } from '../../api';
import { Icon } from '../../components/common/Icon';
import { Entrance, PressableScale } from '../../components/common/anim';
import { useApi } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';

type Props = NativeStackScreenProps<StudentStackParamList, 'LessonVideo'>;

const fmt = (s: number): string => {
  if (!isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};

const PROGRESS_POST_INTERVAL = 10;
const COMPLETE_THRESHOLD = 0.9;
const SPEEDS = [1, 1.25, 1.5, 2, 0.75];

export const LessonVideoScreen: React.FC<Props> = ({ navigation, route }) => {
  const { lessonId, title, subjectName } = route.params;
  const { width: winW } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const playerH = Math.round(winW * (9 / 16));

  const { token } = useAuth();
  const { t } = useT('student');
  const lesson = useApi(signal => StudentApi.lesson(lessonId, signal), [lessonId]);
  // The next lesson in the chapter's order (siblings arrive sorted by sort_order).
  const sibs = lesson.data?.siblings ?? [];
  const here = sibs.findIndex(s => s.id === lessonId);
  const upNext = here >= 0 ? sibs[here + 1] ?? null : null;
  const [notesOpen, setNotesOpen] = useState(false);

  // security: not in legacy. A VdoCipher lesson (`playback: 'vdocipher'`) plays
  // through the DRM player with a short-lived OTP from `GET /lessons/{id}/playback`;
  // the player draws its own controls and watermark. No offline download.
  // When the API answers `provider: 'url'` (VdoCipher not configured outside
  // production) the URL plays in the regular player below.
  const wantsDrm = lesson.data?.playback === 'vdocipher';
  const playback = useApi(
    signal => (wantsDrm ? LessonsApi.playback(lessonId, signal) : Promise.resolve(null)),
    [lessonId, wantsDrm],
  );
  const drm = playback.data?.provider === 'vdocipher' ? playback.data : null;
  const playbackPending = wantsDrm && !playback.data && !playback.error;
  const vdoRef = useRef<VdoPlayerView>(null);

  // Stream the real lesson video served by the backend (`content_url`, or the
  // playback URL). Our own `/media` files are auth-protected and support HTTP
  // 206 Range requests, so the bearer token rides along for scrubbing (signed
  // `/files` links carry their own signature instead). A lesson with no video
  // file shows a "no video yet" state.
  const directUrl = playback.data?.provider === 'url' ? playback.data.url : wantsDrm ? null : lesson.data?.content_url;
  const source = lesson.loading || playbackPending || drm ? null : authedVideoSource(directUrl, token);
  const resumeAt = useRef<number | null>(null);

  // 402 / 403 / 404 from the lesson or playback request get their own message
  // instead of the generic "no video" state.
  const failure = playback.errorObject ?? lesson.errorObject;
  const blocked = failure instanceof ApiError ? failure : null;
  const blockedMessage = !failure
    ? null
    : blocked?.status === 402
    ? t('Your subscription has ended. Renew it to keep watching.')
    : blocked?.status === 403
    ? t("You don't have access to this lesson's video.")
    : blocked?.status === 404
    ? t("This lesson's video isn't available.")
    : t('Could not load this video. Please try again.');
  const retryLoad = () => {
    if (lesson.error) lesson.refetch();
    else playback.refetch();
  };

  const ref = useRef<VideoRef>(null);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controls, setControls] = useState(true);
  const [rate, setRate] = useState(1);
  const [done, setDone] = useState(false);

  // Completed lessons show as done; others resume where the student stopped.
  const progress = lesson.data?.progress;
  useEffect(() => {
    if (!progress) return;
    if (progress.status === 'completed') {
      completedPosted.current = true;
      setDone(true);
    } else if (progress.watched_seconds > 0) {
      resumeAt.current = progress.watched_seconds;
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

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showControls = useCallback((autoHide = true) => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (autoHide) hideTimer.current = setTimeout(() => setControls(false), 3500);
  }, []);

  useEffect(() => {
    showControls();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [showControls]);

  // ── Custom landscape fullscreen (keeps our own controls) ───────────────────
  const enterFullscreen = useCallback(() => {
    setFullscreen(true);
    Orientation.lockToLandscape();
    showControls();
  }, [showControls]);
  const exitFullscreen = useCallback(() => {
    setFullscreen(false);
    Orientation.lockToPortrait();
    showControls();
  }, [showControls]);
  const toggleFullscreen = () => (fullscreen ? exitFullscreen() : enterFullscreen());

  // Restore portrait when leaving the screen.
  useEffect(() => () => { Orientation.lockToPortrait(); }, []);

  // Hardware back exits fullscreen first.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (fullscreen) {
        if (drm) vdoRef.current?.exitFullscreenV2();
        else exitFullscreen();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [fullscreen, exitFullscreen, drm]);

  const trackW = useRef(1);
  const [seeking, setSeeking] = useState(false);
  const [seekPct, setSeekPct] = useState(0);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: e => {
        setSeeking(true);
        setSeekPct(Math.max(0, Math.min(1, e.nativeEvent.locationX / trackW.current)));
      },
      onPanResponderMove: e => {
        setSeekPct(Math.max(0, Math.min(1, e.nativeEvent.locationX / trackW.current)));
      },
      onPanResponderRelease: e => {
        const pct = Math.max(0, Math.min(1, e.nativeEvent.locationX / trackW.current));
        const target = pct * durationRef.current;
        ref.current?.seek(target);
        setCurrent(target);
        currentRef.current = target;
        setSeeking(false);
        showControls();
      },
      onPanResponderTerminate: () => setSeeking(false),
    }),
  ).current;

  const onLoad = (data: OnLoadData) => {
    durationRef.current = data.duration;
    setDuration(data.duration);
    const from = resumeAt.current;
    resumeAt.current = null;
    if (from && from < data.duration - 5) {
      ref.current?.seek(from);
      setCurrent(from);
      currentRef.current = from;
    }
    setReady(true);
    setError(null);
  };

  const markComplete = () => {
    completedPosted.current = true;
    setDone(true);
    postProgress(durationRef.current || currentRef.current, true);
  };

  /** Progress reporting shared by both players (`seconds` = playback position). */
  const trackTime = (seconds: number) => {
    setCurrent(seconds);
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

  const onProgress = (data: OnProgressData) => {
    if (seeking) return;
    if (buffering) setBuffering(false);
    trackTime(data.currentTime);
  };

  const onEnd = () => {
    setPaused(true);
    finish();
    showControls(false);
  };

  // ── VdoCipher player events (times in milliseconds) ────────────────────────
  const lessonProgress = lesson.data?.progress;
  const drmEmbedInfo = useMemo(() => {
    if (!drm) return null;
    const p = lessonProgress;
    const resumeMs = p && p.status !== 'completed' && p.watched_seconds > 0 ? Math.floor(p.watched_seconds * 1000) : undefined;
    return { otp: drm.otp, playbackInfo: drm.playback_info, resumeTimeMs: resumeMs };
  }, [drm, lessonProgress]);

  const onDrmLoaded = (e: { mediaInfo?: { duration?: number } }) => {
    const seconds = (e.mediaInfo?.duration ?? 0) / 1000;
    if (seconds > 0) {
      durationRef.current = seconds;
      setDuration(seconds);
    }
    setReady(true);
    setError(null);
  };
  const onDrmProgress = (e: { currentTime: number }) => trackTime(e.currentTime / 1000);
  const onDrmState = (e: { playerState: string }) => {
    if (e.playerState === 'ended') finish();
  };
  const onDrmError = () => setError(t('Could not play this video. Please try again.'));
  const retryDrm = () => {
    setError(null);
    setReady(false);
    // The OTP is single-use and short-lived: fetch a new one. The player is
    // keyed by OTP, so the new one mounts a fresh native player.
    playback.refetch();
  };
  const onDrmFullscreen = (on: boolean) => {
    setFullscreen(on);
    // Android's SDK view stays in our layout; turn the screen like our own player does.
    if (Platform.OS === 'android') {
      if (on) Orientation.lockToLandscape();
      else Orientation.lockToPortrait();
    }
  };

  const pct = seeking ? seekPct : duration > 0 ? Math.min(current / duration, 1) : 0;

  const seekBy = (delta: number) => {
    const target = Math.max(0, Math.min(durationRef.current, currentRef.current + delta));
    ref.current?.seek(target);
    setCurrent(target);
    currentRef.current = target;
    showControls();
  };

  const cycleSpeed = () => {
    setRate(r => SPEEDS[(SPEEDS.indexOf(r) + 1) % SPEEDS.length]);
    showControls();
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#000" hidden={fullscreen} />

      {/* The DRM player draws its own controls over the video, so the back button
          and title sit in a bar above it instead of on top. */}
      {drm && !fullscreen ? (
        <View style={[styles.drmHead, { paddingTop: insets.top + 6 }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={hit} style={styles.iconBtn}>
            <Text style={styles.iconTxt}>‹</Text>
          </TouchableOpacity>
          <View style={styles.flex1}>
            {subjectName ? <Text style={styles.topSub}>{subjectName}</Text> : null}
            <Text style={styles.topTitle} numberOfLines={1}>{title ?? t('Lesson')}</Text>
          </View>
        </View>
      ) : null}

      <View style={[styles.playerBox, fullscreen ? styles.playerFull : { width: winW, height: playerH, marginTop: drm ? 0 : insets.top }]}>
        {drm && drmEmbedInfo ? (
          <VdoPlayerView
            key={drm.otp}
            ref={vdoRef}
            style={StyleSheet.absoluteFill}
            embedInfo={drmEmbedInfo}
            onLoaded={onDrmLoaded}
            onProgress={onDrmProgress}
            onPlayerStateChanged={onDrmState}
            onMediaEnded={finish}
            onError={onDrmError}
            onLoadError={onDrmError}
            onInitializationFailure={onDrmError}
            onEnterFullscreen={() => onDrmFullscreen(true)}
            onExitFullscreen={() => onDrmFullscreen(false)}
          />
        ) : source ? (
          <Video
            ref={ref}
            source={source}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            paused={paused}
            muted={muted}
            rate={rate}
            onLoad={onLoad}
            onProgress={onProgress}
            onBuffer={({ isBuffering }) => setBuffering(isBuffering)}
            onEnd={onEnd}
            onError={() => setError(t('Could not play this video. Please try again.'))}
            progressUpdateInterval={500}
          />
        ) : lesson.loading || playbackPending ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadTxt}>{t('Loading…')}</Text>
          </View>
        ) : blockedMessage ? (
          <View style={styles.center}>
            <Icon name={blocked?.status === 402 || blocked?.status === 403 ? 'lock' : 'warning'} size={28} color={Colors.white} />
            <Text style={styles.errTxt}>{blockedMessage}</Text>
            {blocked?.status === 402 ? (
              <TouchableOpacity style={styles.retryBtn} onPress={() => navigation.navigate('Subscription')}>
                <Text style={styles.retryTxt}>{t('View plans')}</Text>
              </TouchableOpacity>
            ) : blocked?.status === 403 || blocked?.status === 404 ? (
              <TouchableOpacity style={styles.retryBtn} onPress={() => navigation.goBack()}>
                <Text style={styles.retryTxt}>{t('Go back')}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity style={styles.retryBtn} onPress={retryLoad}>
                <Text style={styles.retryTxt}>{t('Retry')}</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.center}>
            <Icon name="video" size={30} color={Colors.white} />
            <Text style={styles.errTxt}>{t("No video yet. This lesson's video hasn't been uploaded.")}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => navigation.goBack()}>
              <Text style={styles.retryTxt}>{t('Go back')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {(source || drm) && !ready && !error && (
          <View style={styles.center} pointerEvents="none">
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadTxt}>{t('Loading…')}</Text>
          </View>
        )}

        {error && (
          <View style={styles.center}>
            <Icon name="warning" size={28} color={Colors.white} />
            <Text style={styles.errTxt}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={drm ? retryDrm : () => { setError(null); setReady(false); ref.current?.seek(currentRef.current); }}>
              <Text style={styles.retryTxt}>{t('Retry')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {ready && buffering && (
          <View style={styles.bufferOverlay} pointerEvents="none"><ActivityIndicator size="small" color={Colors.primary} /></View>
        )}

        {!drm && (
          <TouchableWithoutFeedback onPress={() => (controls ? setControls(false) : showControls())}>
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>
        )}

        {controls && source && (
          <View style={styles.overlay} pointerEvents="box-none">
            <LinearGradient colors={['rgba(0,0,0,0.85)', 'transparent']} style={styles.topGrad} pointerEvents="box-none">
              <View style={styles.topRow}>
                <TouchableOpacity onPress={() => (fullscreen ? exitFullscreen() : navigation.goBack())} hitSlop={hit} style={styles.iconBtn}>
                  <Text style={styles.iconTxt}>‹</Text>
                </TouchableOpacity>
                <View style={{ flex: 1 }}>
                  {subjectName ? <Text style={styles.topSub}>{subjectName}</Text> : null}
                  <Text style={styles.topTitle} numberOfLines={1}>{title ?? t('Lesson')}</Text>
                </View>
              </View>
            </LinearGradient>

            <View style={styles.centerRow} pointerEvents="box-none">
              <TouchableOpacity onPress={() => seekBy(-10)} hitSlop={hit}><Icon name="rewind" size={26} color={Colors.white} /></TouchableOpacity>
              <TouchableOpacity onPress={() => { setPaused(p => !p); showControls(); }} style={styles.playBtn}>
                <Icon name={paused ? 'play' : 'pause'} size={22} color={Colors.white} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => seekBy(10)} hitSlop={hit}><Icon name="forward" size={26} color={Colors.white} /></TouchableOpacity>
            </View>

            <LinearGradient colors={['transparent', 'rgba(0,0,0,0.9)']} style={styles.botGrad} pointerEvents="box-none">
              <View style={styles.track} onLayout={e => { trackW.current = e.nativeEvent.layout.width || 1; }} {...pan.panHandlers}>
                <View style={styles.trackBg} />
                <View style={[styles.trackFill, { width: `${pct * 100}%` }]} />
                <View style={[styles.thumb, { left: `${pct * 100}%` }]} />
              </View>
              <View style={styles.botRow}>
                <Text style={styles.time}>{fmt(current)} / {fmt(duration)}</Text>
                {done && (
                  <View style={styles.donePill}><Icon name="checkmark" size={9} color={Colors.white} /><Text style={styles.donePillTxt}>{t('Done', { ctx: 'badge: video watched to the end' })}</Text></View>
                )}
                <View style={{ flex: 1 }} />
                <TouchableOpacity onPress={cycleSpeed} hitSlop={hit} style={styles.speedBtn}><Text style={styles.speedTxt}>{rate}×</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => setMuted(m => !m)} hitSlop={hit} style={styles.botIconBtn}><Icon name={muted ? 'mute' : 'volume'} size={18} color={Colors.white} /></TouchableOpacity>
                <TouchableOpacity onPress={toggleFullscreen} hitSlop={hit} style={styles.botIconBtn}><Icon name="fullscreen" size={18} color={Colors.white} /></TouchableOpacity>
              </View>
            </LinearGradient>
          </View>
        )}
      </View>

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
  playerBox: { backgroundColor: '#000', position: 'relative', overflow: 'hidden' },
  drmHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 8, backgroundColor: '#000' },
  flex1: { flex: 1 },
  playerFull: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, marginTop: 0 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 8 },
  loadTxt: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  errTxt: { color: '#fff', fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
  retryBtn: { marginTop: 6, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: Colors.primary, borderRadius: 999 },
  retryTxt: { color: Colors.brand, fontWeight: '700', fontSize: 12 },
  bufferOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'space-between' },
  topGrad: { paddingBottom: 24 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  iconTxt: { color: '#fff', fontSize: 24, lineHeight: 26 },
  topSub: { color: 'rgba(196,149,96,0.85)', fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  topTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  hdBadge: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  hdTxt: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  centerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 40 },
  playBtn: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(196,149,96,0.95)', alignItems: 'center', justifyContent: 'center' },
  botGrad: { paddingTop: 28, paddingHorizontal: 12, paddingBottom: 10 },
  track: { height: 28, justifyContent: 'center' },
  trackBg: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)' },
  trackFill: { position: 'absolute', height: 4, borderRadius: 2, backgroundColor: Colors.primary, left: 0 },
  thumb: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: Colors.primary, borderWidth: 2, borderColor: '#fff', marginLeft: -7 },
  botRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  time: { color: '#fff', fontSize: 11, fontWeight: '600' },
  donePill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: Colors.success, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  donePillTxt: { color: '#fff', fontSize: 9, fontWeight: '800' },
  speedBtn: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.15)' },
  speedTxt: { color: '#fff', fontSize: 12, fontWeight: '800' },
  botIconBtn: { padding: 4 },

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
