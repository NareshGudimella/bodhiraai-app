/**
 * Institution Admins (`admin`) and Branch Managers use the app; Super Admin and staff stay on the
 * web. No network: every API call is stubbed and fetch is replaced so nothing
 * can reach the production API.
 */
import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { ApiError, AuthApi, LessonsApi, Storage, StudentApi, type ApiUser, type AuthPayload } from '../src/api';
import { AdminApi, type ApiAdminContent, type ApiAdminHome } from '../src/api/endpoints/admin';
import * as AuthContext from '../src/context/AuthContext';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { AppNavigator } from '../src/navigation/AppNavigator';
import { AdminNavigator } from '../src/navigation/AdminNavigator';
import { AdminSubjectsScreen } from '../src/screens/admin/AdminSubjectsScreen';
import { AdminContentScreen } from '../src/screens/admin/AdminContentScreen';
import { AdminLessonScreen } from '../src/screens/admin/AdminLessonScreen';
import { LanguageProvider } from '../src/context/LanguageContext';

const ADMIN = { id: 7, name: 'Meera', role: 'admin', school: { id: 1, name: 'DPS', code: 'DPS1', logo: null }, locale: 'en' } as unknown as ApiUser;

const HOME: ApiAdminHome = {
  admin: { name: 'Meera', school: 'Delhi Public School', school_code: 'DPS1' },
  stats: { students: 120, teachers: 9, parents: 80, classes: 6, subjects: 12, attendance_percent: 91, active_assignments: 4 },
  recent_signups: [],
  recent_attempts: [],
};

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''));

let renderer: ReactTestRenderer.ReactTestRenderer | null = null;
async function mount(el: React.ReactElement) {
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<LanguageProvider>{el}</LanguageProvider>);
  });
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });
  return renderer!;
}

beforeEach(() => {
  jest.restoreAllMocks();
  // Admin screens read the signed-in user (branch header); sign-in tests use the real provider.
  jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ user: ADMIN } as never);
  globalThis.fetch = jest.fn(() => Promise.reject(new Error('network disabled in tests'))) as unknown as typeof fetch;
});

afterEach(async () => {
  await ReactTestRenderer.act(async () => {
    renderer?.unmount();
  });
  renderer = null;
});

describe('sign-in', () => {
  let auth: ReturnType<typeof useAuth>;
  const Probe = () => {
    auth = useAuth();
    return null;
  };

  beforeEach(() => {
    jest.spyOn(AuthContext, 'useAuth').mockRestore();
    jest.spyOn(Storage, 'getToken').mockResolvedValue(null);
    jest.spyOn(Storage, 'setToken').mockResolvedValue();
    jest.spyOn(Storage, 'clear').mockResolvedValue();
  });

  const payload = (role: string): AuthPayload => ({ user: { ...ADMIN, role } as unknown as ApiUser, token: 'tok', token_type: 'Bearer' });

  test.each(['admin', 'branch_manager'])('lets %s in', async role => {
    jest.spyOn(AuthApi, 'login').mockResolvedValue(payload(role));
    await mount(<AuthProvider><Probe /></AuthProvider>);
    await ReactTestRenderer.act(async () => {
      await auth.login({ login: 'meera@dps.edu', password: 'secret' } as never);
    });
    expect(auth.status).toBe('authenticated');
    expect(auth.role).toBe(role);
    expect(Storage.setToken).toHaveBeenCalledWith('tok', null); // no refresh token in this mocked sign-in
  });

  test.each(['super_admin', 'content_manager', 'sales', 'accounts', 'seo'])('still refuses %s (token revoked, nothing stored)', async role => {
    jest.spyOn(AuthApi, 'login').mockResolvedValue(payload(role));
    const logout = jest.spyOn(AuthApi, 'logout').mockResolvedValue();
    await mount(<AuthProvider><Probe /></AuthProvider>);
    let err: unknown;
    await ReactTestRenderer.act(async () => {
      await auth.login({ login: 'x', password: 'y' } as never).catch(e => {
        err = e;
      });
    });
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('web_only_role');
    expect((err as ApiError).message).toMatch(/Super Admin/);
    expect((err as ApiError).message).not.toMatch(/School admins/i);
    expect(logout).toHaveBeenCalled();
    expect(Storage.setToken).not.toHaveBeenCalled();
    expect(auth.status).toBe('unauthenticated');
  });
});

describe('admin area', () => {
  beforeEach(() => {
    jest.spyOn(AdminApi, 'home').mockResolvedValue(HOME);
  });

  test('AppNavigator routes a School Admin to the admin navigator', async () => {
    jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ status: 'authenticated', role: 'admin', user: ADMIN, token: 'tok' } as never);
    const r = await mount(<AppNavigator />);
    const all = texts(r);
    expect(all).toContain('Delhi Public School');
    expect(all).toContain('Management');
    expect(all).not.toContain('Super Admin tools are on web');
    expect(all).not.toContain('Staff tools are on web');
  });

  test('AppNavigator routes a Branch Manager to the admin navigator, with its branch in the header', async () => {
    const bm = { ...ADMIN, role: 'branch_manager', branch_id: 2, branch: { id: 2, public_id: 'br_2', name: 'North Campus', code: 'NC' } } as unknown as ApiUser;
    jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ status: 'authenticated', role: 'branch_manager', user: bm, token: 'tok' } as never);
    const r = await mount(<AppNavigator />);
    const all = texts(r);
    expect(all).toContain('BRANCH MANAGER · North Campus');
    expect(all).not.toContain('Curricula');
    expect(all).not.toContain('Staff tools are on web');
  });

  test('the admin navigator renders its tabs', async () => {
    const r = await mount(<NavigationContainer><AdminNavigator /></NavigationContainer>);
    const all = texts(r);
    for (const tab of ['Dashboard', 'Users', 'Classes', 'Content', 'Analytics', 'Profile']) expect(all).toContain(tab);
    expect(all).toContain('Delhi Public School');
  });
});

describe('subjects are read-only', () => {
  test('no create action, and the curricula note is shown', async () => {
    jest.spyOn(AdminApi, 'subjects').mockResolvedValue([
      { id: 1, name: 'Physics', slug: 'physics', grade: '10', icon: null, color: null, is_active: true, chapters_count: 3 },
    ]);
    const navigate = jest.fn();
    const r = await mount(<AdminSubjectsScreen navigation={{ goBack: jest.fn(), navigate }} />);
    const all = texts(r);
    expect(all).toContain('Physics');
    expect(all.some(s => /Super Admin’s curricula/.test(s))).toBe(true);
    expect(all.some(s => /Add subject|New subject|Create subject|Edit|Delete/i.test(s))).toBe(false);
    expect('createSubject' in AdminApi || 'updateSubject' in AdminApi || 'deleteSubject' in AdminApi).toBe(false);
  });
});

describe('content library', () => {
  const CONTENT: ApiAdminContent = {
    syllabi: [
      {
        id: 3,
        name: 'CBSE Grade 10',
        subjects: [
          {
            id: 11,
            name: 'Physics',
            grade: '10',
            chapters: [
              {
                id: 21,
                title: 'Light',
                lessons: [
                  { id: 5, title: 'Reflection', type: 'video', duration_sec: 600, playback: 'hls', thumbnail: null },
                  { id: 6, title: 'Notes', type: 'pdf', duration_sec: null, playback: null, thumbnail: null },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  test('opens a video lesson from the list', async () => {
    jest.spyOn(AdminApi, 'content').mockResolvedValue(CONTENT);
    const navigate = jest.fn();
    const r = await mount(<AdminContentScreen navigation={{ navigate }} />);
    expect(texts(r)).toContain('CBSE Grade 10');

    const subject = r.root.find(n => n.props.accessibilityRole === 'button' && n.props.accessibilityState?.expanded === false && typeof n.props.onPress === 'function');
    await ReactTestRenderer.act(async () => subject.props.onPress());
    const lesson = r.root.find(n => n.props.testID === 'lesson-5' && typeof n.props.onPress === 'function');
    await ReactTestRenderer.act(async () => lesson.props.onPress());
    expect(navigate).toHaveBeenCalledWith('AdminLesson', { lessonId: 5, title: 'Reflection', subjectName: 'Physics', playback: 'hls' });

    // A lesson without a video can't be opened.
    const notes = r.root.find(n => n.props.testID === 'lesson-6' && typeof n.props.onPress === 'function');
    expect(notes.props.disabled).toBe(true);
  });

  test('plays through the shared player and reports no progress', async () => {
    jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ token: 'tok' } as never);
    const playback = jest
      .spyOn(LessonsApi, 'playback')
      .mockResolvedValue({ type: 'hls', url: 'https://x.test/api/v1/lessons/5/hls/master.m3u8?t=tk', watermark: 'a@b.test', expires_at: new Date(Date.now() + 6 * 3600_000).toISOString() });
    const post = jest.spyOn(StudentApi, 'postProgress');
    const r = await mount(
      <AdminLessonScreen
        navigation={{ goBack: jest.fn() } as never}
        route={{ key: 'k', name: 'AdminLesson', params: { lessonId: 5, title: 'Reflection', subjectName: 'Physics', playback: 'hls' } } as never}
      />,
    );
    await ReactTestRenderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Play' }).props.onPress();
    });
    expect(playback).toHaveBeenCalledWith(5);
    const player = r.root.find(n => (n.type as unknown) === 'Video');
    expect(player.props.source).toEqual({ uri: 'https://x.test/api/v1/lessons/5/hls/master.m3u8?t=tk', type: 'm3u8' });
    expect(r.root.findAllByType(Text).map(t => [t.props.children].flat().join(''))).toContain('© Bodhira.ai · a@b.test');
    await ReactTestRenderer.act(async () => {
      player.props.onLoad({ duration: 600 });
      player.props.onProgress({ currentTime: 590 });
      player.props.onEnd();
    });
    expect(post).not.toHaveBeenCalled();
  });

  test('a 403 from playback shows the no-access state', async () => {
    jest.spyOn(LessonsApi, 'playback').mockRejectedValue(new ApiError("You can't play this lesson.", { status: 403, kind: 'forbidden' }));
    const post = jest.spyOn(StudentApi, 'postProgress');
    jest.spyOn(AuthContext, 'useAuth').mockReturnValue({ token: 'tok' } as never);
    const r = await mount(
      <AdminLessonScreen
        navigation={{ goBack: jest.fn() } as never}
        route={{ key: 'k', name: 'AdminLesson', params: { lessonId: 5, title: 'Reflection', playback: 'url' } } as never}
      />,
    );
    await ReactTestRenderer.act(async () => {
      r.root.findByProps({ accessibilityLabel: 'Play' }).props.onPress();
    });
    expect(texts(r)).toContain("You don't have access to this lesson's video.");
    expect(r.root.findAll(n => (n.type as unknown) === 'Video')).toHaveLength(0);
    expect(post).not.toHaveBeenCalled();
  });
});
