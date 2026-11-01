import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert } from 'react-native';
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
 * The mobile app is built for students, teachers and parents only. School
 * admins and super-admins have their full tooling on the web, so they are not
 * allowed to hold a session in the app.
 */
const isMobileRole = (role?: Role | null): boolean =>
  role === 'student' || role === 'teacher' || role === 'parent';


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
    applyAccountLocale(payload.user.locale);
  }, [applyAccountLocale]);

  /** Commit a session only if the role is allowed on mobile; otherwise reject
   *  with a friendly message (and never persist an admin/super-admin session). */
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
          translate('auth', 'This app is for students, teachers and parents. School admins manage Bodhira.ai on the web at bodhira.ai/login.'),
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

  // Cold start: restore the token, then verify it against /auth/me.
  useEffect(() => {
    (async () => {
      const stored = await Storage.getToken();
      if (!stored) {
        if (mounted.current) setStatus('unauthenticated');
        return;
      }
      setAuthToken(stored);
      // Render instantly from the cached user while we revalidate (mobile roles only).
      const cached = await Storage.getUser<ApiUser>();
      if (cached && isMobileRole(cached.role) && mounted.current) {
        setTokenState(stored);
        setUserState(cached);
      }
      try {
        const fresh = await AuthApi.me();
        if (!mounted.current) return;
        // A web-only role (admin/super-admin) must not hold a mobile session.
        if (!isMobileRole(fresh.role)) {
          await clearSession();
          return;
        }
        setTokenState(stored);
        setUserState(fresh);
        await Storage.setUser(fresh);
        setStatus('authenticated');
        // The language saved on the account wins over the device's last choice.
        applyAccountLocale(fresh.locale);
      } catch {
        // Invalid/expired token (or the 401 handler already cleared it).
        await clearSession();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
