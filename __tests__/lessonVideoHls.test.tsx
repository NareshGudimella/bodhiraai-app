/**
 * LessonVideoScreen with an encrypted-HLS lesson (security: not in legacy).
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ApiError, LessonsApi, StudentApi, type ApiLesson } from '../src/api';
import { LanguageProvider } from '../src/context/LanguageContext';
import NativeScreenShield from '../modules/screen-shield/src/NativeScreenShield';
import { LessonVideoScreen } from '../src/screens/student/LessonVideoScreen';

jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ token: 'tok' }) }));

const lesson: ApiLesson = {
  id: 5,
  chapter_id: 1,
  title: 'Waves',
  slug: 'waves',
  type: 'video',
  thumbnail: null,
  content_url: null,
  playback: 'hls',
  duration_sec: 600,
  duration_label: '10m',
  is_free: false,
  sort_order: 1,
  progress: { status: 'in_progress', watched_seconds: 42, progress_percent: 7 },
  siblings: [],
};

const nav = { goBack: jest.fn(), navigate: jest.fn(), replace: jest.fn() };

async function render() {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <LanguageProvider>
        <LessonVideoScreen navigation={nav as any} route={{ key: 'k', name: 'LessonVideo', params: { lessonId: 5, title: 'Waves' } } as any} />
      </LanguageProvider>,
    );
  });
  return r;
}

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));

afterEach(() => jest.restoreAllMocks());

const hlsPlayback = (over = {}) => ({
  type: 'hls' as const,
  url: 'https://x.test/m.m3u8?t=1',
  watermark: 'me@x.test',
  expires_at: new Date(Date.now() + 6 * 3600_000).toISOString(),
  ...over,
});

/** Press the big play button (playback is requested only then). */
const press = async () => {
  const r = await render();
  await ReactTestRenderer.act(async () => {
    r.root.findByProps({ accessibilityLabel: 'Play' }).props.onPress();
  });
  return r;
};
const video = (r: ReactTestRenderer.ReactTestRenderer) => r.root.find(n => (n.type as unknown) === 'Video');

test('plays the HLS url with a watermark and reports progress and completion', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  const playback = jest.spyOn(LessonsApi, 'playback').mockResolvedValue(hlsPlayback());
  const post = jest.spyOn(StudentApi, 'postProgress').mockResolvedValue({} as never);

  const r = await render();
  expect(playback).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async () => {
    r.root.findByProps({ accessibilityLabel: 'Play' }).props.onPress();
  });
  expect(playback).toHaveBeenCalledTimes(1);
  const player = video(r);
  expect(player.props.source).toEqual({ uri: 'https://x.test/m.m3u8?t=1', type: 'm3u8' });
  expect(player.props.allowsExternalPlayback).toBe(false);
  // 2026-12-22: one gliding watermark naming the viewer.
  expect(r.root.findAllByType(Text).map(t => [t.props.children].flat().join('')).filter(x => x === '© Bodhira.ai · me@x.test')).toHaveLength(1);

  await ReactTestRenderer.act(async () => {
    player.props.onLoad({ duration: 600 });
    player.props.onProgress({ currentTime: 15 });
  });
  expect(post).toHaveBeenLastCalledWith(5, { watched_seconds: 15, completed: false });

  await ReactTestRenderer.act(async () => player.props.onEnd());
  expect(post).toHaveBeenLastCalledWith(5, { watched_seconds: 600, completed: true });
  await ReactTestRenderer.act(async () => r.unmount());
});

test.each([
  [403, "You don't have access to this lesson's video."],
  [404, "This lesson's video isn't available."],
])('shows a clear state for %i', async (status, message) => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  jest.spyOn(LessonsApi, 'playback').mockRejectedValue(new ApiError('x', { status, kind: status === 403 ? 'forbidden' : 'not_found' }));
  const r = await press();
  expect(texts(r)).toContain(message);
  expect(r.root.findAll(n => (n.type as unknown) === 'Video')).toHaveLength(0);
  await ReactTestRenderer.act(async () => r.unmount());
});

test('a plain URL lesson keeps the regular player', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue({ ...lesson, playback: 'url', content_url: 'https://media.bodhiraai.com/lessons/5/master.m3u8' });
  const playback = jest.spyOn(LessonsApi, 'playback');
  const r = await render();
  expect(playback).not.toHaveBeenCalled();
  expect(r.root.findAll(n => (n.type as unknown) === 'Video')).not.toHaveLength(0);
  await ReactTestRenderer.act(async () => r.unmount());
});

test('409 video_failed shows the failure message', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  jest.spyOn(LessonsApi, 'playback').mockRejectedValue(new ApiError('x', { status: 409, kind: 'conflict' as never, code: 'video_failed' }));
  const r = await press();
  expect(texts(r)).toContain('Could not play this video. Please try again.');
  await ReactTestRenderer.act(async () => r.unmount());
});

test('a 403 from the player gets a new playback and resumes; gives up after 2 tries', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  const playback = jest.spyOn(LessonsApi, 'playback').mockResolvedValue(hlsPlayback());
  const r = await press();
  await ReactTestRenderer.act(async () => {
    video(r).props.onLoad({ duration: 600 });
    video(r).props.onProgress({ currentTime: 100 });
  });
  for (let i = 0; i < 2; i++) {
    await ReactTestRenderer.act(async () => video(r).props.onError({}));
  }
  expect(playback).toHaveBeenCalledTimes(3);
  await ReactTestRenderer.act(async () => video(r).props.onError({}));
  expect(playback).toHaveBeenCalledTimes(3);
  expect(texts(r)).toContain('Playback was stopped because this account started playing elsewhere.');
  await ReactTestRenderer.act(async () => r.unmount());
});

test('429 playback_limit shows the rate-limit message', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  jest.spyOn(LessonsApi, 'playback').mockRejectedValue(new ApiError('x', { status: 429, kind: 'rate_limited' as never, code: 'playback_limit' }));
  const r = await press();
  expect(texts(r)).toContain('Too many plays in a short time. Try again later.');
  await ReactTestRenderer.act(async () => r.unmount());
});

test('iOS capture pauses and covers the video, and stays paused after capture stops', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  jest.spyOn(LessonsApi, 'playback').mockResolvedValue(hlsPlayback());
  const native = NativeScreenShield as unknown as { __emitCapture: (c: boolean) => void };
  const r = await press();
  expect(video(r).props.paused).toBe(false);
  await ReactTestRenderer.act(async () => native.__emitCapture(true));
  expect(video(r).props.paused).toBe(true);
  expect(texts(r)).toContain('Screen recording is not allowed');
  await ReactTestRenderer.act(async () => native.__emitCapture(false));
  expect(texts(r)).not.toContain('Screen recording is not allowed');
  expect(video(r).props.paused).toBe(true);
  await ReactTestRenderer.act(async () => r.unmount());
});
