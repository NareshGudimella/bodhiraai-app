/**
 * The lesson video player shared by every role that watches lessons (students,
 * School Admins). Plays our self-hosted encrypted HLS (or a plain URL) through
 * react-native-video with our own controls, fullscreen, watermark and error
 * states. It reports time and the end of the video to its parent and never
 * talks to the progress API itself: the student screen saves progress, the
 * School Admin's preview doesn't.
 *
 * security: not in legacy. An HLS lesson plays the `url` from
 * `GET /lessons/{id}/playback`, requested when the user presses play (AES-128
 * segments, the token rides in the URL because native players can't add
 * headers). Strict mode: one active stream per account, so a playback/key 403
 * (or `expires_at` passing) requests a new playback and resumes in place, giving
 * up after 2 tries; one gliding watermark; on iOS the video is paused and
 * covered while the screen is captured. No offline download.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StatusBar,
  ActivityIndicator,
  Image,
  PanResponder,
  AppState,
  BackHandler,
  useWindowDimensions,
  Animated,
  Easing,
} from 'react-native';
import Video, { type VideoRef, type OnLoadData, type OnProgressData } from 'react-native-video';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Orientation from 'react-native-orientation-locker';
import { Colors } from '../../theme';
import { ApiError, LessonsApi, authedVideoSource, type ApiLessonPlaybackInfo } from '../../api';
import { Icon } from './Icon';
import { useScreenCaptured } from '../../hooks/useScreenCaptured';
import { useAuth } from '../../context/AuthContext';
import { useT } from '../../i18n';

export const formatVideoTime = (s: number): string => {
  if (!isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};

const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
const MAX_RECOVERIES = 2;

export interface LessonPlayerProps {
  lessonId: number;
  /** Fetch `GET /lessons/{id}/playback` (HLS URL + watermark) before playing. */
  fetchPlayback: boolean;
  /** A URL to play directly when `fetchPlayback` is false (e.g. the lesson's `content_url`). */
  directUrl?: string | null;
  /** The lesson's signed `thumbnail` link, shown before play (the web's video poster). not in legacy (2026-12-06) */
  poster?: string | null;
  /** The caller is still loading the lesson itself. */
  loading?: boolean;
  /** The caller's lesson request failed (402 / 403 / 404 get their own message). */
  loadError?: unknown;
  /** Retry the caller's lesson request. */
  onRetryLoad?: () => void;
  title?: string | null;
  subjectName?: string | null;
  /** Start here (seconds), e.g. where a student stopped. */
  resumeSeconds?: number | null;
  /** Shows a "Done" badge in the controls. */
  done?: boolean;
  onBack: () => void;
  /** A 402 offers "View plans" when given (students). */
  onOpenPlans?: () => void;
  /** Playback position, in seconds (both players). */
  onTime?: (seconds: number) => void;
  /** Video length once known, in seconds. */
  onDuration?: (seconds: number) => void;
  /** The video reached its end. */
  onEnded?: () => void;
}

export const LessonPlayer: React.FC<LessonPlayerProps> = ({
  lessonId,
  fetchPlayback,
  directUrl: directUrlProp,
  poster,
  loading = false,
  loadError,
  onRetryLoad,
  title,
  subjectName,
  resumeSeconds,
  done = false,
  onBack,
  onOpenPlans,
  onTime,
  onDuration,
  onEnded,
}) => {
  const { width: winW } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const playerH = Math.round(winW * (9 / 16));
  const { token } = useAuth();
  const { t } = useT('common');

  // Playback is requested on play (not on open) so sessions aren't wasted.
  const [playback, setPlayback] = useState<ApiLessonPlaybackInfo | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<ApiError | Error | null>(null);
  const hls = playback?.type === 'hls' ? playback : null;
  const captured = useScreenCaptured();

  // Our own `/media` files are auth-protected and support HTTP 206 Range
  // requests, so the bearer token rides along for scrubbing (signed `/files`
  // links carry their own signature instead).
  const directUrl = playback?.type === 'url' ? playback.url : fetchPlayback ? null : directUrlProp;
  // The HLS token is in the URL: no Authorization header (and no auth on the key request).
  const source = loading || (fetchPlayback && !playback) ? null : hls ? { uri: hls.url, type: 'm3u8' as const } : authedVideoSource(directUrl, token);

  const resumeAt = useRef<number | null>(null);
  useEffect(() => {
    resumeAt.current = resumeSeconds && resumeSeconds > 0 ? resumeSeconds : null;
  }, [resumeSeconds]);

  // 402 / 403 / 404 from the lesson or playback request get their own message
  // instead of the generic "no video" state; 409 `video_processing` (not in
  // legacy): the upload is still being prepared, Retry asks again.
  const failure = requestError ?? (loadError || null);
  const blocked = failure instanceof ApiError ? failure : null;
  const blockedMessage = !failure
    ? null
    : blocked?.status === 402
    ? t('Your subscription has ended. Renew it to keep watching.')
    : blocked?.status === 403
    ? t("You don't have access to this lesson's video.")
    : blocked?.status === 404
    ? t("This lesson's video isn't available.")
    : blocked?.status === 429
    ? t('Too many plays in a short time. Try again later.')
    : blocked?.status === 409 && blocked.code === 'video_failed'
    ? t('Could not play this video. Please try again.')
    : blocked?.status === 409
    ? t('Video is processing. Please try again in a few minutes.')
    : t('Could not load this video. Please try again.');
  const retryLoad = () => {
    if (loadError && onRetryLoad) onRetryLoad();
    else requestPlayback();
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
  const [reloadKey, setReloadKey] = useState(0);

  const currentRef = useRef(0);
  const durationRef = useRef(0);
  const recoveries = useRef(0);
  const recoveredFrom = useRef(0);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  /**
   * Ask for a playback (this revokes the account's other session) and play it,
   * resuming at the current position when there is one. Failure: the 403 / 429
   * state replaces the video.
   */
  const requestPlayback = useCallback(async () => {
    if (resumeAt.current == null && currentRef.current > 0) resumeAt.current = currentRef.current;
    setRequesting(true);
    setRequestError(null);
    setError(null);
    try {
      const p = await LessonsApi.playback(lessonId);
      if (!alive.current) return;
      setPlayback(p);
      setReady(false);
      setReloadKey(k => k + 1);
    } catch (e) {
      if (!alive.current) return;
      setPlayback(null);
      setRequestError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      if (alive.current) setRequesting(false);
    }
  }, [lessonId]);

  /** A playback/key 403 or an expired token: new playback in place, 2 tries then give up. */
  const recover = () => {
    if (!hls) return setError(t('Could not play this video. Please try again.'));
    if (recoveries.current >= MAX_RECOVERIES) return setError(t('Playback was stopped because this account started playing elsewhere.'));
    recoveries.current += 1;
    recoveredFrom.current = currentRef.current;
    resumeAt.current = currentRef.current;
    requestPlayback();
  };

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
        exitFullscreen();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [fullscreen, exitFullscreen]);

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

  const knowDuration = (seconds: number) => {
    durationRef.current = seconds;
    setDuration(seconds);
    onDuration?.(seconds);
  };

  const onLoad = (data: OnLoadData) => {
    knowDuration(data.duration);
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

  /** Shared by both players (`seconds` = playback position). */
  const trackTime = (seconds: number) => {
    setCurrent(seconds);
    currentRef.current = seconds;
    onTime?.(seconds);
  };

  const onProgress = (data: OnProgressData) => {
    if (seeking) return;
    if (buffering) setBuffering(false);
    // Playing steadily again: the recovery counts as done.
    if (recoveries.current && data.currentTime - recoveredFrom.current >= 10) recoveries.current = 0;
    trackTime(data.currentTime);
  };

  const onEnd = () => {
    setPaused(true);
    onEnded?.();
    showControls(false);
  };

  // Pause (and stay paused until the user presses play) while the screen is captured.
  useEffect(() => {
    if (captured) setPaused(true);
  }, [captured]);

  // Pause when the app leaves the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', st => {
      if (st !== 'active') setPaused(true);
    });
    return () => sub.remove();
  }, []);

  // A fresh token (new URL, new key request) and a fresh native player, resuming here.
  const retryVideo = () => {
    resumeAt.current = currentRef.current;
    recoveries.current = 0;
    setError(null);
    setReady(false);
    setReloadKey(k => k + 1);
    if (fetchPlayback) requestPlayback();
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

  // Resuming after the token's `expires_at` would only hit a 403: ask for a new playback first.
  const playPause = () => {
    showControls();
    if (paused && hls && Date.parse(hls.expires_at) <= Date.now()) {
      setPaused(false);
      return recover();
    }
    setPaused(p => !p);
  };

  const heading = title ?? t('Lesson');

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor="#000" hidden={fullscreen} />

      {/* Black under the status bar: its light icons were unreadable on the cream screen background. */}
      {fullscreen ? null : <View style={[styles.playerBox, { width: winW, height: insets.top }]} />}
      <View style={[styles.playerBox, fullscreen ? styles.playerFull : { width: winW, height: playerH }]}>
        {poster && !failure && (source || fetchPlayback || loading) ? <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} /> : null}
        {source ? (
          <Video
            key={reloadKey}
            ref={ref}
            source={source}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            poster={poster ? { source: { uri: poster }, resizeMode: 'cover' } : undefined}
            paused={paused || captured}
            enterPictureInPictureOnLeave={false}
            allowsExternalPlayback={false}
            playInBackground={false}
            playWhenInactive={false}
            muted={muted}
            rate={rate}
            onLoad={onLoad}
            onProgress={onProgress}
            onBuffer={({ isBuffering }) => setBuffering(isBuffering)}
            onEnd={onEnd}
            onError={recover}
            progressUpdateInterval={500}
          />
        ) : loading || requesting ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadTxt}>{t('Loading…')}</Text>
          </View>
        ) : fetchPlayback && !playback && !failure ? (
          <View style={styles.center}>
            <TouchableOpacity onPress={() => requestPlayback()} style={styles.playBtn} accessibilityLabel={t('Play')}>
              <Icon name="play" size={22} color={Colors.white} />
            </TouchableOpacity>
            <TouchableOpacity onPress={onBack} hitSlop={hit} style={[styles.iconBtn, styles.backAbs]}>
              <Text style={styles.iconTxt}>‹</Text>
            </TouchableOpacity>
          </View>
        ) : blockedMessage ? (
          <View style={styles.center}>
            <Icon name={blocked?.status === 402 || blocked?.status === 403 ? 'lock' : blocked?.status === 409 || blocked?.status === 429 ? 'clock' : 'warning'} size={28} color={Colors.white} />
            <Text style={styles.errTxt}>{blockedMessage}</Text>
            {blocked?.status === 402 && onOpenPlans ? (
              <TouchableOpacity style={styles.retryBtn} onPress={onOpenPlans}>
                <Text style={styles.retryTxt}>{t('View plans')}</Text>
              </TouchableOpacity>
            ) : blocked?.status === 402 || blocked?.status === 403 || blocked?.status === 404 ? (
              <TouchableOpacity style={styles.retryBtn} onPress={onBack}>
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
            <TouchableOpacity style={styles.retryBtn} onPress={onBack}>
              <Text style={styles.retryTxt}>{t('Go back')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {source && !ready && !error && (
          <View style={styles.center} pointerEvents="none">
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadTxt}>{t('Loading…')}</Text>
          </View>
        )}

        {error && (
          <View style={styles.center}>
            <Icon name="warning" size={28} color={Colors.white} />
            <Text style={styles.errTxt}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={retryVideo}>
              <Text style={styles.retryTxt}>{t('Retry')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {ready && buffering && (
          <View style={styles.bufferOverlay} pointerEvents="none"><ActivityIndicator size="small" color={Colors.primary} /></View>
        )}

        <TouchableWithoutFeedback onPress={() => (controls ? setControls(false) : showControls())}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>

        {controls && source && (
          <View style={styles.overlay} pointerEvents="box-none">
            <LinearGradient colors={['rgba(0,0,0,0.85)', 'transparent']} style={styles.topGrad} pointerEvents="box-none">
              <View style={styles.topRow}>
                <TouchableOpacity onPress={() => (fullscreen ? exitFullscreen() : onBack())} hitSlop={hit} style={styles.iconBtn}>
                  <Text style={styles.iconTxt}>‹</Text>
                </TouchableOpacity>
                <View style={styles.flex1}>
                  {subjectName ? <Text style={styles.topSub}>{subjectName}</Text> : null}
                  <Text style={styles.topTitle} numberOfLines={1}>{heading}</Text>
                </View>
              </View>
            </LinearGradient>

            <View style={styles.centerRow} pointerEvents="box-none">
              <TouchableOpacity onPress={() => seekBy(-10)} hitSlop={hit}><Icon name="rewind" size={26} color={Colors.white} /></TouchableOpacity>
              <TouchableOpacity onPress={playPause} style={styles.playBtn}>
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
                <Text style={styles.time}>{formatVideoTime(current)} / {formatVideoTime(duration)}</Text>
                {done && (
                  <View style={styles.donePill}><Icon name="checkmark" size={9} color={Colors.white} /><Text style={styles.donePillTxt}>{t('Done', { ctx: 'badge: video watched to the end' })}</Text></View>
                )}
                <View style={styles.flex1} />
                <TouchableOpacity onPress={cycleSpeed} hitSlop={hit} style={styles.speedBtn}><Text style={styles.speedTxt}>{rate}×</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => setMuted(m => !m)} hitSlop={hit} style={styles.botIconBtn}><Icon name={muted ? 'mute' : 'volume'} size={18} color={Colors.white} /></TouchableOpacity>
                <TouchableOpacity onPress={toggleFullscreen} hitSlop={hit} style={styles.botIconBtn}><Icon name="fullscreen" size={18} color={Colors.white} /></TouchableOpacity>
              </View>
            </LinearGradient>
          </View>
        )}

        {source && hls?.watermark ? <Watermark text={hls.watermark} /> : null}

        {captured ? (
          <View style={styles.capturedCover} accessibilityViewIsModal>
            <Icon name="lock" size={28} color={Colors.white} />
            <Text style={styles.errTxt}>{t('Screen recording is not allowed')}</Text>
          </View>
        ) : null}
      </View>
    </>
  );
};

const WATERMARK_MS = 4000;
const spot = () => ({ top: 5 + Math.random() * 80, left: 3 + Math.random() * 35 });

/**
 * The viewer's identity (security: not in legacy). 2026-12-22: one copy that keeps gliding
 * to a new spot (the glide almost as long as the pause), not three that jumped.
 */
export const Watermark: React.FC<{ text: string }> = ({ text }) => {
  const start = useRef(spot()).current;
  const top = useRef(new Animated.Value(start.top)).current;
  const left = useRef(new Animated.Value(start.left)).current;
  useEffect(() => {
    const move = () => {
      const next = spot();
      Animated.parallel([
        Animated.timing(top, { toValue: next.top, duration: WATERMARK_MS - 300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(left, { toValue: next.left, duration: WATERMARK_MS - 300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]).start();
    };
    const id = setInterval(move, WATERMARK_MS);
    return () => clearInterval(id);
  }, [top, left]);
  const pct = (v: Animated.Value) => v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  return (
    <View pointerEvents="none" style={styles.watermarkBox}>
      <Animated.Text style={[styles.watermark, { top: pct(top), left: pct(left) }]} numberOfLines={1}>
        © Bodhira.ai · {text}
      </Animated.Text>
    </View>
  );
};

const hit = { top: 10, bottom: 10, left: 10, right: 10 };

const styles = StyleSheet.create({
  playerBox: { backgroundColor: '#000', position: 'relative', overflow: 'hidden' },
  watermarkBox: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  watermark: { position: 'absolute', color: 'rgba(255,255,255,0.35)', fontSize: 12, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  capturedCover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 8 },
  backAbs: { position: 'absolute', top: 8, left: 12 },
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
});
