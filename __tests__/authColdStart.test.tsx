/**
 * Cold start keeps a cached session unless the server says it's invalid
 * (not in legacy: offline-tolerant start). No network: AuthApi.me is stubbed
 * and fetch is replaced so nothing can reach the production API.
 */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { ApiError, AuthApi, Storage, type ApiUser } from '../src/api';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';

const USER = { id: 1, name: 'Asha', role: 'student', school: null, locale: 'en' } as unknown as ApiUser;

let seen: { status: string; user: ApiUser | null; token: string | null } = { status: '', user: null, token: null };
const Probe = () => {
  const { status, user, token } = useAuth();
  seen = { status, user, token };
  return null;
};

let renderer: ReactTestRenderer.ReactTestRenderer | null = null;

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
  // Let the cold-start effect finish.
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });
}

afterEach(async () => {
  // Unmount so the revalidation timer and AppState listener are removed.
  await ReactTestRenderer.act(async () => {
    renderer?.unmount();
  });
  renderer = null;
});

beforeEach(() => {
  jest.restoreAllMocks();
  globalThis.fetch = jest.fn(() => Promise.reject(new Error('network disabled in tests'))) as unknown as typeof fetch;
  jest.spyOn(Storage, 'getToken').mockResolvedValue('tok');
  jest.spyOn(Storage, 'getUser').mockResolvedValue(USER);
  jest.spyOn(Storage, 'setUser').mockResolvedValue();
  jest.spyOn(Storage, 'clear').mockResolvedValue();
});

describe('cold start', () => {
  test.each([
    ['offline', new ApiError('Unable to reach the server.', { status: 0, kind: 'network' })],
    ['a 5xx', new ApiError('Server error', { status: 503, kind: 'server' })],
    ['a 429', new ApiError('Slow down', { status: 429, kind: 'rate_limited' })],
  ])('%s keeps the cached user and token', async (_label, err) => {
    jest.spyOn(AuthApi, 'me').mockRejectedValue(err);
    await boot();
    expect(seen.status).toBe('authenticated');
    expect(seen.user?.name).toBe('Asha');
    expect(seen.token).toBe('tok');
    expect(Storage.clear).not.toHaveBeenCalled();
  });

  test('a 401 clears the session', async () => {
    jest.spyOn(AuthApi, 'me').mockRejectedValue(new ApiError('Unauthenticated', { status: 401, kind: 'auth' }));
    await boot();
    expect(seen.status).toBe('unauthenticated');
    expect(seen.user).toBeNull();
    expect(Storage.clear).toHaveBeenCalled();
  });

  test.each(['super_admin', 'content_manager', 'web_admin'])('a web-only role (%s) is signed out', async role => {
    jest.spyOn(AuthApi, 'me').mockResolvedValue({ ...USER, role } as unknown as ApiUser);
    await boot();
    expect(seen.status).toBe('unauthenticated');
    expect(Storage.clear).toHaveBeenCalled();
  });

  test('a School Admin keeps the session', async () => {
    jest.spyOn(Storage, 'getUser').mockResolvedValue({ ...USER, role: 'admin' });
    jest.spyOn(AuthApi, 'me').mockResolvedValue({ ...USER, role: 'admin' } as unknown as ApiUser);
    await boot();
    expect(seen.status).toBe('authenticated');
    expect(seen.user?.role).toBe('admin');
    expect(Storage.clear).not.toHaveBeenCalled();
  });
});
