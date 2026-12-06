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
  renewIfExpiring,
  setAuthToken,
  setTokensRefreshedHandler,
  setUnauthorizedHandler,
  setPasswordChangeRequiredHandler,
  Storage,
  tokenRole,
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
import { unregisterDevice } from '../notifications/push';

/**
 * `offline` (2026-11-29): signed in, but the account couldn't be loaded (no connection,
 * server down). The session is kept; the app shows a retry screen and tries again.
 */
type AuthStatus = 'booting' | 'authenticated' | 'unauthenticated' | 'offline';

/**
 * Every role except Bodhira's own staff may sign in to the app: students,
 * teachers, parents, Institution Admins (`admin`) and Branch Managers
 * (`branch_manager`). Super Admin, content managers, sales, accounts and SEO
 * run the platform and the website on the web, so they are not allowed to hold
 * a session in the app.
 */
const MOBILE_ROLES: ReadonlyArray<Role> = ['student', 'teacher', 'parent', 'admin', 'branch_manager'];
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
  /** not in legacy (2026-12-06): sign-up step 2, confirm the code and sign in like a login. */
  signupVerify(input: ({ email: string } | { phone: string }) & { code: string }): Promise<void>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  /** Re-fetch `/auth/me` (e.g. after a 403 that suggests stale role state). */
  refresh(): Promise<void>;
  /** Patch the in-memory user (e.g. after editing the profile). */
  setUser(user: ApiUser): void;
  /** Try loading the account again (the offline screen's Retry). */
  retry(): Promise<void>;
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
    setAuthToken(payload.token, payload.refresh_token ?? null);
    await Storage.setToken(payload.token, payload.refresh_token ?? null);
    if (!mounted.current) return;
    setTokenState(payload.token);
    setUserState(payload.user);
    setStatus('authenticated');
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
          translate('auth', 'Super Admin and BODHIRA AI staff accounts can’t sign in to the app. Please use the website at {site}.', { site: 'bodhiraai.com' }),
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

  // not in legacy (2026-12-06): the API refuses everything (403 password_change_required) until a
  // temporary password is changed: flag the user, so AppNavigator shows the change-password screen.
  useEffect(() => {
    setPasswordChangeRequiredHandler(() => setUserState(u => (u && !u.must_change_password ? { ...u, must_change_password: true } : u)));
    return () => setPasswordChangeRequiredHandler(null);
  }, []);

  // 2026-11-29: the client renews the 15-minute access token itself; keep the new pair.
  useEffect(() => {
    setTokensRefreshedHandler((access, refresh) => {
      void Storage.setToken(access, refresh);
      if (mounted.current) setTokenState(access);
    });
    return () => setTokensRefreshedHandler(null);
  }, []);

  const loading = useRef(false);

  /**
   * Loads the signed-in account from the API (2026-11-29: nothing about the user is kept on
   * the device). Renews the access token first if it has expired, then reads /auth/me.
   * Only a refused session signs out; no connection or a server error keeps the session
   * and shows the offline screen (status `offline`), which retries.
   */
  const loadSession = useCallback(async (): Promise<void> => {
    if (loading.current) return;
    loading.current = true;
    try {
      // A web-only role (Super Admin / staff) never gets a mobile session: known from the token.
      const role = tokenRole();
      if (role && !isMobileRole(role as Role)) {
        await clearSession();
        return;
      }
      if (!(await renewIfExpiring())) {
        await clearSession();
        return;
      }
      const fresh = await AuthApi.me();
      if (!mounted.current) return;
      if (!isMobileRole(fresh.role)) {
        await clearSession();
        return;
      }
      setTokenState(getAuthToken());
      setUserState(fresh);
      setStatus('authenticated');
      // The language saved on the account wins over the device's last choice.
      applyAccountLocale(fresh.locale);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // The session was refused (the 401 handler has usually cleared it already).
        await clearSession();
        return;
      }
      if (mounted.current) setStatus('offline');
    } finally {
      loading.current = false;
    }
  }, [applyAccountLocale, clearSession]);

  // Cold start: restore the tokens from the Keychain, then load the account.
  useEffect(() => {
    (async () => {
      await Storage.resetKeychainOnFirstLaunch();
      await Storage.dropLegacyUserCache();
      const [stored, storedRefresh] = await Promise.all([Storage.getToken(), Storage.getRefreshToken()]);
      if (!stored) {
        if (mounted.current) setStatus('unauthenticated');
        return;
      }
      setAuthToken(stored, storedRefresh);
      await loadSession();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Offline: try again when the app comes back to the foreground and every 30 s.
  useEffect(() => {
    if (status !== 'offline') return;
    const retry = () => {
      if (getAuthToken()) void loadSession();
      else setStatus('unauthenticated');
    };
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') retry();
    });
    const timer = setInterval(retry, 30000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [status, loadSession]);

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

  const signupVerify = useCallback(
    async (input: ({ email: string } | { phone: string }) & { code: string }) => {
      const payload = await AuthApi.signupVerify({ device: Env.device, ...input });
      await commitIfAllowed(payload);
    },
    [commitIfAllowed],
  );

  const logout = useCallback(async () => {
    await unregisterDevice(); // before the token is revoked
    try {
      await AuthApi.logout();
    } catch {
      // Token may already be dead — clearing locally is enough.
    }
    await clearSession();
  }, [clearSession]);

  const logoutAll = useCallback(async () => {
    await unregisterDevice();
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
  }, []);

  const setUser = useCallback((next: ApiUser) => {
    setUserState(next);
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
      signupVerify,
      logout,
      logoutAll,
      refresh,
      setUser,
      retry: loadSession,
    }),
    [status, user, token, login, register, registerStudent, otpSend, otpVerify, signupVerify, logout, logoutAll, refresh, setUser, loadSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an <AuthProvider>.');
  return ctx;
}
