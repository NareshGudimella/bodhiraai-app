import { Env } from '../config/env';
import { resolveMock } from './mock';
import { translate } from '../i18n';
import { accessClaims, isExpiring } from './jwt';
import { isTrustedForAuth } from './urls';
import type { ApiEnvelope, ApiMeta } from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Error model
// ─────────────────────────────────────────────────────────────────────────────

export type ApiErrorKind =
  | 'network' // could not reach the server (DNS/TCP/timeout)
  | 'auth' // 401 — token missing/expired
  | 'subscription_inactive' // 402 + code subscription_inactive — trial/plan lapsed
  | 'forbidden' // 403
  | 'not_found' // 404
  | 'gone' // 410 — resource cancelled
  | 'validation' // 422
  | 'rate_limited' // 429
  | 'server' // 5xx
  | 'http'; // any other non-2xx

export class ApiError extends Error {
  readonly status: number;
  readonly kind: ApiErrorKind;
  /** Machine-readable hint from the body (`otp_invalid`, `account_inactive`, …). */
  readonly code?: string;
  /** 422 field errors, keyed by field name. */
  readonly errors?: Record<string, string[]>;
  /** Seconds to wait, parsed from the `Retry-After` header on 429. */
  readonly retryAfter?: number;

  constructor(
    message: string,
    opts: {
      status: number;
      kind: ApiErrorKind;
      code?: string;
      errors?: Record<string, string[]>;
      retryAfter?: number;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = opts.status;
    this.kind = opts.kind;
    this.code = opts.code;
    this.errors = opts.errors;
    this.retryAfter = opts.retryAfter;
  }

  /** First field error for `field`, if any — handy for inline form errors. */
  fieldError(field: string): string | undefined {
    return this.errors?.[field]?.[0];
  }
}

function kindForStatus(status: number): ApiErrorKind {
  switch (status) {
    case 401:
      return 'auth';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 410:
      return 'gone';
    case 422:
      return 'validation';
    case 429:
      return 'rate_limited';
    default:
      return status >= 500 ? 'server' : 'http';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Module state: bearer token + 401 handler, wired by the auth layer
// ─────────────────────────────────────────────────────────────────────────────

let authToken: string | null = null;
/** Opaque refresh token (2026-11-29): trades for a new access token at POST /auth/refresh. */
let refreshToken: string | null = null;
let onUnauthorized: (() => void) | null = null;
let onSubscriptionInactive: (() => void) | null = null;
let onPasswordChangeRequired: (() => void) | null = null;
let onTokensRefreshed: ((access: string, refresh: string) => void) | null = null;
/** The refresh in flight, shared by every request that hit an expired access token. */
let refreshing: Promise<boolean> | null = null;

/**
 * Set (or clear) the bearer token sent on every authenticated request, and the
 * refresh token that renews it (the access token lasts 15 minutes).
 */
export function setAuthToken(token: string | null, refresh?: string | null): void {
  authToken = token;
  if (refresh !== undefined) refreshToken = refresh;
  if (token === null) refreshToken = null;
}

/**
 * At start-up: renews an access token that has expired (or will within a minute) before it
 * is used, instead of waiting for a 401. True when a usable token is in place; false when
 * the session has ended. Network failures throw.
 */
export async function renewIfExpiring(): Promise<boolean> {
  if (!authToken) return false;
  if (!isExpiring(authToken)) return true;
  return refreshSession();
}

/** The role in the current access token (only to choose screens; the API checks access). */
export function tokenRole(): string | null {
  return accessClaims(authToken)?.role ?? null;
}

/** Called with the new pair after a refresh, so the auth layer can store it. */
export function setTokensRefreshedHandler(handler: ((access: string, refresh: string) => void) | null): void {
  onTokensRefreshed = handler;
}

/**
 * Trades the refresh token for a new access token (one refresh at a time; parallel
 * callers share it). True when a new pair is in place; false when the session has
 * ended (sign in again). Network failures throw, so a flaky connection never signs out.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshToken) return Promise.resolve(false);
  refreshing ??= (async () => {
    try {
      const res = await request<{ access_token: string; refresh_token: string }>('POST', '/auth/refresh', {
        body: { refresh_token: refreshToken },
        auth: false,
        internal: true,
      });
      authToken = res.data.access_token;
      refreshToken = res.data.refresh_token;
      onTokensRefreshed?.(authToken, refreshToken);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return false;
      throw e;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** The current bearer token, for native downloads that bypass `fetch`. */
export function getAuthToken(): string | null {
  return authToken;
}

/** Register a callback invoked when a gated route answers 402 `subscription_inactive`. */
export function setSubscriptionInactiveHandler(handler: (() => void) | null): void {
  onSubscriptionInactive = handler;
}

/** not in legacy (2026-12-06): register a callback invoked when the API answers 403 `password_change_required`. */
export function setPasswordChangeRequiredHandler(handler: (() => void) | null): void {
  onPasswordChangeRequired = handler;
}

/** Register a callback invoked once when a 401 is seen mid-session. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

// ─────────────────────────────────────────────────────────────────────────────
// Request
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiResult<T> {
  data: T;
  meta: ApiMeta | null;
  message: string | null;
}

type Query = Record<string, string | number | boolean | null | undefined>;

interface RequestOptions {
  body?: unknown;
  query?: Query;
  /** Send the Authorization header (default true). */
  auth?: boolean;
  /** Caller-supplied abort signal (e.g. screen unmount). */
  signal?: AbortSignal;
  /** Already retried after a refresh (internal). */
  retried?: boolean;
  /** The refresh call itself: a 401 is reported to refreshSession, not as a sign-out (internal). */
  internal?: boolean;
}

function buildUrl(path: string, query?: Query): string {
  const base = `${Env.apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return base;
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `${base}?${qs}` : base;
}

/**
 * Mock transport used when `Env.useMock` is on. Simulates a short latency and
 * honours caller cancellation so it behaves like `request()` to every consumer.
 */
async function mockFetch<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  ctx: { body?: unknown; query?: Query; token: string | null; signal?: AbortSignal },
): Promise<ApiResult<T>> {
  const { signal } = ctx;
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError(translate('common', 'Request cancelled.'), { status: 0, kind: 'network' }));
      return;
    }
    const timer = setTimeout(resolve, 260);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new ApiError(translate('common', 'Request cancelled.'), { status: 0, kind: 'network' }));
      },
      { once: true },
    );
  });

  const result = resolveMock(method, path, { body: ctx.body, query: ctx.query, token: ctx.token });
  if (!result) {
    if (Env.isLocal) {
      // eslint-disable-next-line no-console
      console.warn(`[mock] unhandled ${method} ${path} — returning empty payload`);
    }
    return { data: null as unknown as T, meta: null, message: null };
  }
  return { data: result.data as T, meta: result.meta, message: result.message };
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const { body, query, auth = true, signal, retried = false, internal = false } = options;

  // UI-design mode: serve from the in-memory mock backend, no network.
  if (Env.useMock) {
    return mockFetch<T>(method, path, { body, query, token: auth ? authToken : null, signal });
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Device': Env.device,
  };
  // FormData goes as multipart: fetch sets the Content-Type with its boundary.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  const requestUrl = buildUrl(path, query);
  // Defence in depth: the URL is always built on the API origin, but only ever
  // attach the token after an exact origin check.
  const sentToken = auth ? authToken : null;
  if (sentToken && isTrustedForAuth(requestUrl)) headers.Authorization = `Bearer ${sentToken}`;

  // Compose the caller's signal with an internal timeout.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Env.requestTimeoutMs);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort);
  }

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err: unknown) {
    // fetch rejects on network failure or abort.
    const aborted = (err as { name?: string })?.name === 'AbortError';
    if (aborted && signal?.aborted) {
      // Genuine caller cancellation — propagate so callers can ignore it.
      throw new ApiError(translate('common', 'Request cancelled.'), { status: 0, kind: 'network' });
    }
    throw new ApiError(
      aborted
        ? translate('common', 'The request timed out. Check your connection.')
        : translate('common', 'Unable to reach the server.'),
      { status: 0, kind: 'network' },
    );
  } finally {
    clearTimeout(timeout);
    if (signal) signal.removeEventListener('abort', onAbort);
  }

  // Parse the body (tolerate empty / non-JSON responses).
  const text = await response.text();
  let parsed: ApiEnvelope<T> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as ApiEnvelope<T>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok || (parsed && parsed.success === false)) {
    if (response.status === 401 && sentToken && !retried) {
      // The access token expired (15 minutes) or another request already renewed it:
      // renew once and try again. Only a refused refresh ends the session.
      const renewed = authToken !== sentToken ? !!authToken : await refreshSession();
      if (renewed) return request<T>(method, path, { ...options, retried: true });
    }
    if (response.status === 401 && !internal) {
      // Token rejected mid-session — let the auth layer tear down the session.
      onUnauthorized?.();
    }
    const failure = (parsed && parsed.success === false ? parsed : null) ?? null;
    if (response.status === 402 && failure?.code === 'subscription_inactive') {
      // Lapsed trial/plan: one translated message everywhere, and send the
      // student to the subscription screen (wired in AppNavigator).
      onSubscriptionInactive?.();
      throw new ApiError(
        translate('student', 'Your subscription has ended. Complete checkout to continue.'),
        { status: 402, kind: 'subscription_inactive', code: failure.code },
      );
    }
    // not in legacy (2026-12-06): staff set a temporary password: the app shows the change-password screen (AuthContext).
    if (response.status === 403 && failure?.code === 'password_change_required') onPasswordChangeRequired?.();
    const retryAfterHeader = response.headers.get('Retry-After');
    throw new ApiError(failure?.message || defaultMessage(response.status), {
      status: response.status,
      kind: kindForStatus(response.status),
      code: failure?.code ?? failure?.error,
      errors: failure?.errors,
      retryAfter: retryAfterHeader ? Number(retryAfterHeader) || undefined : undefined,
    });
  }

  if (!parsed || parsed.success !== true) {
    // 2xx but unparseable / unexpected envelope.
    throw new ApiError(translate('common', 'Received an unexpected response from the server.'), {
      status: response.status,
      kind: 'server',
    });
  }

  return {
    data: parsed.data,
    meta: parsed.meta ?? null,
    message: parsed.message ?? null,
  };
}

/** Fallback text when the error body has no `message` (generated here, so translated). */
function defaultMessage(status: number): string {
  switch (status) {
    case 401:
      return translate('common', 'Your session has expired. Please sign in again.');
    case 403:
      return translate('common', "You don't have access to this.");
    case 404:
      return translate('common', 'Not found.', { ctx: 'error: the requested item does not exist' });
    case 410:
      return translate('common', 'This is no longer available.');
    case 422:
      return translate('common', 'Please check the highlighted fields.');
    case 429:
      return translate('common', 'Too many requests — please slow down.');
    default:
      return status >= 500
        ? translate('common', 'Something went wrong on our end.')
        : translate('common', 'Request failed.');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Public verbs — each returns the full result; helpers unwrap as needed.
// ─────────────────────────────────────────────────────────────────────────────

export const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, 'body'>) => request<T>('GET', path, opts),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'body'>) =>
    request<T>('POST', path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'body'>) =>
    request<T>('PUT', path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'body'>) =>
    request<T>('PATCH', path, { ...opts, body }),
  // `body` is allowed on DELETE: `DELETE /me/devices` takes `{ token }`.
  del: <T>(path: string, opts?: RequestOptions) => request<T>('DELETE', path, opts),

  /** Convenience: GET and return just `data`. */
  getData: async <T>(path: string, opts?: Omit<RequestOptions, 'body'>) =>
    (await request<T>('GET', path, opts)).data,
};
