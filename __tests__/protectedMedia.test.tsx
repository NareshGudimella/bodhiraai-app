/**
 * Protected media (security: not in legacy): signed file links, HLS
 * lesson routing and the iOS screen shield.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { authedVideoSource, isSignedFileUrl, resolveMediaUrl } from '../src/api';
import { hasPlayableVideo, lessonTarget } from '../src/screens/student/lessonNav';
import { ScreenShield } from '../src/components/common/ScreenShield';
import { LanguageProvider } from '../src/context/LanguageContext';
import NativeScreenShield from '../modules/screen-shield/src/NativeScreenShield';

const SIGNED = 'https://bodhiraai.com/files/cloud/2026/11/01/a.jpg?exp=1793500000&sig=AbC-_d';

describe('signed file links', () => {
  test('are recognised only on our origin', () => {
    expect(isSignedFileUrl(SIGNED)).toBe(true);
    expect(isSignedFileUrl('https://bodhiraai.com/media/x.mp4')).toBe(false);
    expect(isSignedFileUrl('https://evil.example/files/a.jpg?exp=1&sig=x')).toBe(false);
    expect(isSignedFileUrl('https://bodhiraai.com.evil.tld/files/a.jpg?exp=1&sig=x')).toBe(false);
  });

  test('resolve unchanged and play without the bearer token', () => {
    expect(resolveMediaUrl(SIGNED)).toBe(SIGNED);
    // 2026-11-30: legacy-app files are not carried over.
    expect(resolveMediaUrl('/media/lessons/1/a.pdf')).toBeNull();
    expect(resolveMediaUrl('/cloud/2026/06/13/a.jpg')).toBeNull();
    expect(authedVideoSource(SIGNED, 'tok')).toEqual({ uri: SIGNED });
    expect(authedVideoSource('/uploads/lessons/1/master.m3u8', 'tok')).toEqual({
      uri: 'https://bodhiraai.com/uploads/lessons/1/master.m3u8',
      headers: { Authorization: 'Bearer tok' },
    });
  });
});

describe('lesson routing', () => {
  const base = { id: 7, title: 'L', type: 'video' as const, duration_sec: null, quiz_id: null };

  test('an HLS video opens the player without a content_url', () => {
    const lesson = { ...base, content_url: null, playback: 'hls' as const };
    expect(hasPlayableVideo(lesson)).toBe(true);
    expect(lessonTarget(lesson).name).toBe('LessonVideo');
  });

  test('a video with neither stays in the reader', () => {
    const lesson = { ...base, content_url: null, playback: null };
    expect(hasPlayableVideo(lesson)).toBe(false);
    expect(lessonTarget(lesson).name).toBe('LessonDetail');
  });
});

describe('ScreenShield (iOS)', () => {
  const native = NativeScreenShield as unknown as {
    __emitCapture: (c: boolean) => void;
    __emitScreenshot: () => void;
  };

  test('covers the app while captured and shows a notice after a screenshot', async () => {
    jest.useFakeTimers();
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(
        <LanguageProvider>
          <ScreenShield>
            <Text>app</Text>
          </ScreenShield>
        </LanguageProvider>,
      );
    });
    const texts = () => r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));

    expect(texts()).not.toContain('Screen recording is on');
    await ReactTestRenderer.act(async () => native.__emitCapture(true));
    expect(texts()).toContain('Screen recording is on');
    await ReactTestRenderer.act(async () => native.__emitCapture(false));
    expect(texts()).not.toContain('Screen recording is on');

    await ReactTestRenderer.act(async () => native.__emitScreenshot());
    expect(texts().some(s => s.startsWith('Screenshot taken.'))).toBe(true);
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(texts().some(s => s.startsWith('Screenshot taken.'))).toBe(false);

    await ReactTestRenderer.act(async () => r.unmount());
    jest.useRealTimers();
  });
});
