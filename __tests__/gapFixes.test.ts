/**
 * not in legacy (2026-12-06): the institute's branding theme after sign-in (M1), the teacher's password
 * reset request (M5) and the 403 password_change_required hand-off (A2). fetch is replaced: nothing
 * reaches the API.
 */
import { api, setAuthToken, setPasswordChangeRequiredHandler, TeacherApi, type School } from '../src/api';
import { BODHIRA, resolveTheme, schoolName } from '../src/theme';

const THEME = {
  primary: '#9E2438', primary_dark: '#2347B0', primary_light: '#EAF1FF',
  brand: '#12224F', brand_mid: '#1B2F6B', brand_lift: '#26408C', accent: '#F59E0B', on_brand: '#FFFFFF',
};
const school = (over: Partial<School> = {}): School => ({ id: 9, name: 'Sri Vidya School', code: null, logo: null, ...over });

describe('school branding theme (M1)', () => {
  test('maps branding.theme like the branded sign-in screen', () => {
    const t = resolveTheme(school({ branding: { name: 'Sri Vidya', theme: THEME } }));
    expect(t).toMatchObject({
      name: 'Sri Vidya',
      accent: '#9E2438',
      accentDark: '#2347B0',
      accentLight: '#EAF1FF',
      onAccent: '#FFFFFF',
      glow: 'rgba(158,36,56,0.24)',
    });
    expect(t.hero.slice(1)).toEqual(['#12224F', '#1B2F6B', '#26408C']);
    expect(t.heroSolid).toBe(t.hero[0]);
  });

  test('a light primary gets dark text', () => {
    expect(resolveTheme(school({ branding: { theme: { ...THEME, primary: '#F5E8D0' } } })).onAccent).toBe('#1A0A0C');
  });

  test('falls back as before without (valid) branding colours', () => {
    expect(resolveTheme(null)).toBe(BODHIRA);
    expect(resolveTheme(school())).toBe(BODHIRA);
    expect(resolveTheme(school({ branding: { theme: { ...THEME, primary: 'blue' } } }))).toBe(BODHIRA);
    expect(resolveTheme(school({ theme_color: '#0E9E6E' })).accent).toBe('#0E9E6E');
  });

  test('the branding name replaces the school name', () => {
    expect(schoolName(school({ branding: { name: 'Sri Vidya' } }))).toBe('Sri Vidya');
    expect(schoolName(school({ branding: null }))).toBe('Sri Vidya School');
  });
});

describe('API calls', () => {
  let calls: { url: string; method?: string; body?: unknown }[] = [];
  let answer: Response;
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  beforeEach(() => {
    calls = [];
    globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined });
      return answer;
    }) as unknown as typeof fetch;
    setAuthToken('access-1', '7.r');
  });
  afterEach(() => {
    setAuthToken(null);
    setPasswordChangeRequiredHandler(null);
  });

  test('teacher password reset: link and temporary password bodies (M5)', async () => {
    answer = json(200, { success: true, data: { method: 'link', must_change_password: false } });
    await TeacherApi.resetPassword(41, { method: 'link' });
    answer = json(200, { success: true, data: { method: 'set', must_change_password: true } });
    await expect(TeacherApi.resetPassword(42, { method: 'set', password: 'Temp#Pass9' })).resolves.toMatchObject({ method: 'set' });
    expect(calls.map(c => [c.method, c.url.replace(/^.*\/api\/v1/, ''), c.body])).toEqual([
      ['POST', '/users/41/password-reset', { method: 'link' }],
      ['POST', '/users/42/password-reset', { method: 'set', password: 'Temp#Pass9' }],
    ]);
  });

  test('a 403 password_change_required calls the handler; other 403s do not (A2)', async () => {
    const handler = jest.fn();
    setPasswordChangeRequiredHandler(handler);
    answer = json(403, { success: false, code: 'forbidden', message: 'No.' });
    await expect(api.get('/teacher/home')).rejects.toMatchObject({ status: 403 });
    expect(handler).not.toHaveBeenCalled();
    answer = json(403, { success: false, code: 'password_change_required', message: 'Change your password to continue.' });
    await expect(api.get('/teacher/home')).rejects.toMatchObject({ status: 403, code: 'password_change_required' });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
