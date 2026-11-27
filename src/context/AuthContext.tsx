import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, AppState } from 'react-native';
import {
  ApiError,
  AuthApi,
  clearDownloadedFiles,
  getAuthToken,
  setAuthToken,
  setUnauthorizedHandler,
  Storage,
  type ApiUser,
  type AuthPayload,
  type LoginInput,
  type OtpVerifyInput,
  type RegisterInput,
  type Role,
} from '../api';
import { Env } from '../config/env';
import { useLanguage } from './LanguageContext';
import type { RegisterStudentInput } from '../api/endpoints/auth';
import { translate } from '../i18n';

type AuthStatus = 'booting' | 'authenticated' | 'unauthenticated';

/**
 * Every role except Bodhira's own staff may sign in to the app: students,
 * teachers, parents and School Admins (`admin`). Super Admin, content managers
 * and web admins run the platform and the website CMS on the web, so they are
 * not allowed to hold a session in the app.
 */
const MOBILE_ROLES: ReadonlyArray<Role> = ['student', 'teacher', 'parent', 'admin'];
export const isMobileRole = (role?: Role | null): boolean => !!role && MOBILE_ROLES.includes(role);


interface AuthContextValue {
  status: AuthStatus;
  user: ApiUser | null;
  token: string | null;
  role: Role | null;
  /** True for B2C students (no school) — drives paywall/billing surfaces. */
  isB2C: boolean;

  login(input: LoginInput): Promise<void>;
  register(input: RegisterInput): Promise<void>;
  /** Real B2C student sign-up (starts a trial); signs the new student in. */
  registerStudent(input: RegisterStudentInput): Promise<void>;
  otpSend(phone: string): Promise<{ phone: string; otp?: string }>;
  otpVerify(input: OtpVerifyInput): Promise<void>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  /** Re-fetch `/auth/me` (e.g. after a 403 that suggests stale role state). */
  refresh(): Promise<void>;
  /** Patch the in-memory user (e.g. after editing the profile). */
  setUser(user: ApiUser): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<AuthStatus>('booting');
  const [user, setUserState] = useState<ApiUser | null>(null);
  const [token, setTokenState] = useState<string | null>(null);
  /**
   * True while the session comes from the device cache and `/auth/me` hasn't
   * confirmed it yet (offline, timeout, 5xx, 429 on cold start).
   */
  const [unverified, setUnverified] = useState(false);
  const mounted = useRef(true);
  const { applyAccountLocale } = useLanguage();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Commit a fresh auth payload to memory, the client, and persistent storage. */
  const applySession = useCallback(async (payload: AuthPayload & { token: string }) => {
    setAuthToken(payload.token);
    await Storage.setToken(payload.token);
    await Storage.setUser(payload.user);
    if (!mounted.current) return;
    setTokenState(payload.token);
    setUserState(payload.user);
    setStatus('authenticated');
    setUnverified(false);
    applyAccountLocale(payload.user.locale);
  }, [applyAccountLocale]);

  /** Commit a session only if the role is allowed on mobile; otherwise reject
   *  with a friendly message (and never persist a Super Admin / staff session). */
  const commitIfAllowed = useCallback(
    async (received: AuthPayload) => {
      // Teacher and parent sign-ups wait for school approval: no token yet.
      if (!received.token) {
        throw new ApiError(
          translate('auth', 'Account created. You can sign in once your school approves it.'),
          { status: 201, kind: 'http', code: 'pending_approval' },
        );
      }
      const payload = { ...received, token: received.token };
      if (!isMobileRole(payload.user?.role)) {
        // The server already issued a token for this login: revoke it before
        // refusing, so it isn't left valid. Never persisted, never kept in memory.
        setAuthToken(payload.token);
        try {
          await AuthApi.logout();
        } catch {
          /* best-effort: the token is still discarded locally */
        } finally {
          setAuthToken(null);
        }
        throw new ApiError(
          translate('auth', 'Super Admin and Bodhira staff accounts can’t sign in to the app. Please use the website at {site}.', { site: 'bodhiraai.com' }),
          { status: 403, kind: 'forbidden', code: 'web_only_role' },
        );
      }
      await applySession(payload);
    },
    [applySession],
  );

  /** Tear down the session everywhere. */
  const clearSession = useCallback(async () => {
    setAuthToken(null);
    await Storage.clear();
    await clearDownloadedFiles(); // saved reports / invoices must not outlive the session
    if (!mounted.current) return;
    setTokenState(null);
    setUserState(null);
    setStatus('unauthenticated');
    setUnverified(false);
  }, []);

  // A 401 mid-session means the token expired, was revoked, or the account was
  // blocked server-side: clear locally and tell the user why they're signed out.
  // (A 401 with no session, e.g. wrong password at login, shows nothing here.)
  useEffect(() => {
    setUnauthorizedHandler(() => {
      const hadSession = !!getAuthToken();
      void clearSession();
      if (hadSession) {
        Alert.alert(translate('auth', 'Your session has ended. Please sign in again.'));
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const verifying = useRef(false);

  /**
   * Verify the stored token against /auth/me. Only a 401 ends the session
   * (the 401 handler clears it); any other failure (offline, timeout, 5xx,
   * 429, ...) keeps the cached user and token and returns false so the caller
   * can try again later. (not in legacy: offline-tolerant start)
   */
  const verifySession = useCallback(
    async (storedToken: string): Promise<boolean> => {
      if (verifying.current) return false;
      verifying.current = true;
      try {
        const fresh = await AuthApi.me();
        if (!mounted.current) return true;
        // A web-only role (Super Admin / staff) must not hold a mobile session.
        if (!isMobileRole(fresh.role)) {
          await clearSession();
          return true;
        }
        setTokenState(storedToken);
        setUserState(fresh);
        await Storage.setUser(fresh);
        setStatus('authenticated');
        setUnverified(false);
        // The language saved on the account wins over the device's last choice.
        applyAccountLocale(fresh.locale);
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          // Invalid/expired token (the 401 handler has usually cleared it already).
          await clearSession();
          return true;
        }
        return false;
      } finally {
        verifying.current = false;
      }
    },
    [applyAccountLocale, clearSession],
  );

  // Cold start: restore the token, show the app from the cached user, then
  // verify it against /auth/me.
  useEffect(() => {
    (async () => {
      await Storage.resetKeychainOnFirstLaunch();
      const stored = await Storage.getToken();
      if (!stored) {
        if (mounted.current) setStatus('unauthenticated');
        return;
      }
      setAuthToken(stored);
      // Render instantly from the cached user while we revalidate (mobile roles only).
      const cached = await Storage.getUser<ApiUser>();
      const usableCache = !!cached && isMobileRole(cached.role);
      if (usableCache && mounted.current) {
        setTokenState(stored);
        setUserState(cached);
      }
      const settled = await verifySession(stored);
      if (settled || !mounted.current) return;
      // Couldn't reach the server (or it failed): keep the session. With a cached
      // user the app opens from cache; without one we stay on the boot screen.
      // Either way, retry on focus and on a timer (below).
      if (usableCache) setStatus('authenticated');
      setUnverified(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Revalidate an unverified session when the app comes back to the foreground
  // and every 30 s until it succeeds (covers reconnecting). (not in legacy)
  useEffect(() => {
    if (!unverified) return;
    const retry = () => {
      const stored = getAuthToken();
      if (stored) void verifySession(stored);
      else setUnverified(false);
    };
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') retry();
    });
    const timer = setInterval(retry, 30000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [unverified, verifySession]);

  const login = useCallback(
    async (input: LoginInput) => {
      const payload = await AuthApi.login({ device: Env.device, ...input });
      await commitIfAllowed(payload);
    },
    [commitIfAllowed],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const payload = await AuthApi.register(input);
      await commitIfAllowed(payload);
    },
    [commitIfAllowed],
  );

  const registerStudent = useCallback(
    async (input: RegisterStudentInput) => {
      const payload = await AuthApi.registerStudent(input);
      await commitIfAllowed(payload);
    },
    [commitIfAllowed],
  );

  const otpSend = useCallback((phone: string) => AuthApi.otpSend(phone), []);

  const otpVerify = useCallback(
    async (input: OtpVerifyInput) => {
      const payload = await AuthApi.otpVerify({ device: Env.device, ...input });
      await commitIfAllowed(payload);
    },
    [commitIfAllowed],
  );

  const logout = useCallback(async () => {
    try {
      await AuthApi.logout();
    } catch {
      // Token may already be dead — clearing locally is enough.
    }
    await clearSession();
  }, [clearSession]);

  const logoutAll = useCallback(async () => {
    try {
      await AuthApi.logoutAll();
    } catch {
      /* ignore */
    }
    await clearSession();
  }, [clearSession]);

  const refresh = useCallback(async () => {
    const fresh = await AuthApi.me();
    if (!mounted.current) return;
    setUserState(fresh);
    await Storage.setUser(fresh);
  }, []);

  const setUser = useCallback((next: ApiUser) => {
    setUserState(next);
    void Storage.setUser(next);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      token,
      role: user?.role ?? null,
      isB2C: !!user && user.school === null && user.role === 'student',
      login,
      register,
      registerStudent,
      otpSend,
      otpVerify,
      logout,
      logoutAll,
      refresh,
      setUser,
    }),
    [status, user, token, login, register, registerStudent, otpSend, otpVerify, logout, logoutAll, refresh, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an <AuthProvider>.');
  return ctx;
}
