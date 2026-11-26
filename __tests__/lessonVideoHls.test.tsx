/**
 * LessonVideoScreen with an encrypted-HLS lesson (security: not in legacy).
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ApiError, LessonsApi, StudentApi, type ApiLesson } from '../src/api';
import { LanguageProvider } from '../src/context/LanguageContext';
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

test('plays the HLS url with a watermark and reports progress and completion', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  const playback = jest
    .spyOn(LessonsApi, 'playback')
    .mockResolvedValue({ type: 'hls', url: 'https://x.test/m.m3u8?t=1', watermark: 'me@x.test', expires_at: new Date(Date.now() + 6 * 3600_000).toISOString() });
  const post = jest.spyOn(StudentApi, 'postProgress').mockResolvedValue({} as never);

  const r = await render();
  expect(playback).toHaveBeenCalledWith(5, expect.anything());
  const player = r.root.find(n => (n.type as unknown) === 'Video');
  expect(player.props.source).toEqual({ uri: 'https://x.test/m.m3u8?t=1', type: 'm3u8' });
  expect(texts(r)).toContain('me@x.test');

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
  const r = await render();
  expect(texts(r)).toContain(message);
  expect(r.root.findAll(n => (n.type as unknown) === 'Video')).toHaveLength(0);
  await ReactTestRenderer.act(async () => r.unmount());
});

test('a plain URL lesson keeps the regular player', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue({ ...lesson, playback: 'url', content_url: '/media/lessons/5/master.m3u8' });
  const playback = jest.spyOn(LessonsApi, 'playback');
  const r = await render();
  expect(playback).not.toHaveBeenCalled();
  expect(r.root.findAll(n => (n.type as unknown) === 'Video')).not.toHaveLength(0);
  await ReactTestRenderer.act(async () => r.unmount());
});

test('409 video_failed shows the failure message', async () => {
  jest.spyOn(StudentApi, 'lesson').mockResolvedValue(lesson);
  jest.spyOn(LessonsApi, 'playback').mockRejectedValue(new ApiError('x', { status: 409, kind: 'conflict' as never, code: 'video_failed' }));
  const r = await render();
  expect(texts(r)).toContain('Could not play this video. Please try again.');
  await ReactTestRenderer.act(async () => r.unmount());
});
