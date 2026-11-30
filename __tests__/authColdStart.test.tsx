/**
 * Cold start (2026-11-29): the tokens come from the Keychain and the account from
 * /auth/me; nothing about the user is kept on the device. No connection keeps the
 * session and shows the offline screen; only a refused session signs out.
 * AuthApi.me is stubbed and fetch is replaced so nothing can reach the production API.
 */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { ApiError, AuthApi, Storage, type ApiUser } from '../src/api';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';

const USER = { id: 1, name: 'Asha', role: 'student', school: null, locale: 'en' } as unknown as ApiUser;

/** A JWT-shaped access token (the app reads role and expiry; the API verifies). */
const b64url = (v: string) =>
  (globalThis as unknown as { btoa(data: string): string }).btoa(v).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (role: string, expInS = 600) =>
  `eyJhbGciOiJIUzI1NiJ9.${b64url(JSON.stringify({ sub: '1', sid: '7', role, exp: Math.floor(Date.now() / 1000) + expInS }))}.sig`;

let seen: ReturnType<typeof useAuth> | null = null;
const Probe = () => {
  seen = useAuth();
  return null;
};

let renderer: ReactTestRenderer.ReactTestRenderer | null = null;
const settle = () =>
  ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });

async function boot() {
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <LanguageProvider>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </LanguageProvider>,
    );
  });
  await settle();
  await settle();
}

/** fetch: only /auth/refresh answers (with `refresh`); anything else is "no network". */
let refresh: () => Response;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(async () => {
  // Unmount so the retry timer and AppState listener are removed.
  await ReactTestRenderer.act(async () => {
    renderer?.unmount();
  });
  renderer = null;
});

beforeEach(() => {
  jest.restoreAllMocks();
  refresh = () => json(200, { success: true, data: { access_token: jwt('student'), refresh_token: '7.new' } });
  globalThis.fetch = jest.fn(async (url: string) => {
    if (String(url).endsWith('/auth/refresh')) return refresh();
    throw new Error('network disabled in tests');
  }) as unknown as typeof fetch;
  jest.spyOn(Storage, 'getToken').mockResolvedValue(jwt('student'));
  jest.spyOn(Storage, 'getRefreshToken').mockResolvedValue('7.old');
  jest.spyOn(Storage, 'setToken').mockResolvedValue();
  jest.spyOn(Storage, 'dropLegacyUserCache').mockResolvedValue();
  jest.spyOn(Storage, 'clear').mockResolvedValue();
});

describe('cold start', () => {
  test('loads the account from the API and drops the old on-device copy', async () => {
    const me = jest.spyOn(AuthApi, 'me').mockResolvedValue(USER);
    await boot();
    expect(me).toHaveBeenCalled();
    expect(seen?.status).toBe('authenticated');
    expect(seen?.user?.name).toBe('Asha');
    expect(Storage.dropLegacyUserCache).toHaveBeenCalled();
  });

  test.each([
    ['offline', new ApiError('Unable to reach the server.', { status: 0, kind: 'network' })],
    ['a 5xx', new ApiError('Server error', { status: 503, kind: 'server' })],
    ['a 429', new ApiError('Slow down', { status: 429, kind: 'rate_limited' })],
  ])('%s keeps the session and shows the offline screen; Retry recovers', async (_label, err) => {
    const me = jest.spyOn(AuthApi, 'me').mockRejectedValue(err);
    await boot();
    expect(seen?.status).toBe('offline');
    expect(seen?.user).toBeNull();
    expect(Storage.clear).not.toHaveBeenCalled();
    me.mockResolvedValue(USER);
    await ReactTestRenderer.act(async () => {
      await seen!.retry();
    });
    expect(seen?.status).toBe('authenticated');
    expect(seen?.user?.name).toBe('Asha');
  });

  test('a 401 clears the session', async () => {
    jest.spyOn(AuthApi, 'me').mockRejectedValue(new ApiError('Unauthenticated', { status: 401, kind: 'auth' }));
    await boot();
    expect(seen?.status).toBe('unauthenticated');
    expect(seen?.user).toBeNull();
    expect(Storage.clear).toHaveBeenCalled();
  });

  test('an expired access token is renewed before /auth/me', async () => {
    jest.spyOn(Storage, 'getToken').mockResolvedValue(jwt('student', -60));
    jest.spyOn(AuthApi, 'me').mockResolvedValue(USER);
    await boot();
    expect((globalThis.fetch as jest.Mock).mock.calls.map(c => String(c[0])).filter(u => u.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(Storage.setToken).toHaveBeenCalledWith(expect.any(String), '7.new');
    expect(seen?.status).toBe('authenticated');
  });

  test('a refused refresh signs out', async () => {
    jest.spyOn(Storage, 'getToken').mockResolvedValue(jwt('student', -60));
    refresh = () => json(401, { success: false, code: 'session_expired', message: 'Your session has ended.' });
    const me = jest.spyOn(AuthApi, 'me').mockResolvedValue(USER);
    await boot();
    expect(me).not.toHaveBeenCalled();
    expect(seen?.status).toBe('unauthenticated');
    expect(Storage.clear).toHaveBeenCalled();
  });

  test.each(['super_admin', 'content_manager', 'sales', 'accounts', 'seo'])('a web-only role (%s) is signed out', async role => {
    jest.spyOn(AuthApi, 'me').mockResolvedValue({ ...USER, role } as unknown as ApiUser);
    await boot();
    expect(seen?.status).toBe('unauthenticated');
    expect(Storage.clear).toHaveBeenCalled();
  });

  test('a web-only role in the token is signed out without asking the API', async () => {
    jest.spyOn(Storage, 'getToken').mockResolvedValue(jwt('super_admin'));
    const me = jest.spyOn(AuthApi, 'me').mockResolvedValue(USER);
    await boot();
    expect(me).not.toHaveBeenCalled();
    expect(seen?.status).toBe('unauthenticated');
  });

  test.each(['branch_manager', 'admin'])('a %s keeps the session', async role => {
    jest.spyOn(Storage, 'getToken').mockResolvedValue(jwt(role));
    jest.spyOn(AuthApi, 'me').mockResolvedValue({ ...USER, role } as unknown as ApiUser);
    await boot();
    expect(seen?.status).toBe('authenticated');
    expect(seen?.user?.role).toBe(role);
    expect(Storage.clear).not.toHaveBeenCalled();
  });
});
