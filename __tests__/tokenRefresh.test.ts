/**
 * 2026-11-29: the API's access token lasts 15 minutes; the client renews it with the
 * refresh token on a 401 and retries once. fetch is replaced: nothing reaches the API.
 */
import { api, refreshSession, setAuthToken, setTokensRefreshedHandler, setUnauthorizedHandler } from '../src/api';

type Call = { url: string; auth?: string; body?: unknown };
let calls: Call[] = [];
let refreshAnswer: () => Response;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  calls = [];
  refreshAnswer = () => json(200, { success: true, data: { access_token: 'access-2', refresh_token: '7.new' } });
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, auth: headers.Authorization, body });
    if (url.endsWith('/auth/refresh')) return refreshAnswer();
    // Only the renewed access token is accepted.
    return headers.Authorization === 'Bearer access-2'
      ? json(200, { success: true, data: { ok: true } })
      : json(401, { success: false, message: 'Unauthenticated.' });
  }) as unknown as typeof fetch;
  setAuthToken('access-1', '7.old');
});

afterEach(() => {
  setUnauthorizedHandler(null);
  setTokensRefreshedHandler(null);
  setAuthToken(null);
});

test('renews an expired access token once and retries the request', async () => {
  const saved: string[][] = [];
  setTokensRefreshedHandler((a, r) => saved.push([a, r]));
  const res = await api.get<{ ok: boolean }>('/auth/me');
  expect(res.data.ok).toBe(true);
  expect(calls.map((c) => c.url.replace(/^.*\/api\/v1/, ''))).toEqual(['/auth/me', '/auth/refresh', '/auth/me']);
  expect(calls[1]).toMatchObject({ auth: undefined, body: { refresh_token: '7.old' } });
  expect(saved).toEqual([['access-2', '7.new']]);
});

test('parallel 401s share one refresh', async () => {
  await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
  expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(1);
});

test('a refused refresh signs out once; a network failure does not', async () => {
  const signedOut = jest.fn();
  setUnauthorizedHandler(signedOut);
  refreshAnswer = () => json(401, { success: false, code: 'session_expired', message: 'Your session has ended.' });
  await expect(api.get('/auth/me')).rejects.toMatchObject({ status: 401 });
  expect(signedOut).toHaveBeenCalledTimes(1);

  signedOut.mockClear();
  setAuthToken('access-1', '7.old');
  refreshAnswer = () => {
    throw new TypeError('Network request failed');
  };
  await expect(refreshSession()).rejects.toMatchObject({ kind: 'network' });
  expect(signedOut).not.toHaveBeenCalled();
});
