/**
 * not in legacy (2026-12-05): the institution whose sign-in link opened the app.
 * Links are read at cold start (Linking.getInitialURL) and while running; they are
 * only acted on while signed out (no session switching). The slug is remembered
 * (non-sensitive) until the user picks "standard sign-in". A 404 or no connection
 * falls back to the normal login screen without any message.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { ApiError, AuthApi, Storage, resolveMediaUrl, type LoginBranding } from '../api';
import { consumeInstallReferrer } from '../native/installReferrer';
import { parseLoginLink } from '../utils/loginLink';
import { useAuth } from './AuthContext';

export const LOGIN_SCHOOL_KEY = '@bodhira/login_school';

export type LoginSchool = LoginBranding & { logoUrl: string | null };

interface Ctx {
  school: LoginSchool | null;
  /** "Use the standard sign-in". */
  clear(): void;
}

const LoginSchoolContext = createContext<Ctx>({ school: null, clear: () => undefined });
export const useLoginSchool = () => useContext(LoginSchoolContext);

export const LoginSchoolProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status } = useAuth();
  const [school, setSchool] = useState<LoginSchool | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const run = useRef(0);

  const select = useCallback(async (slug: string, remember: boolean) => {
    const id = ++run.current;
    try {
      const b = await AuthApi.loginBranding(slug);
      if (id !== run.current || b.slug !== slug) return;
      const logo = resolveMediaUrl(b.logo);
      setSchool({ ...b, logoUrl: logo && logo.startsWith('https://') ? logo : null });
      if (remember) await Storage.setItem(LOGIN_SCHOOL_KEY, slug);
    } catch (e) {
      if (id !== run.current) return;
      setSchool(null);
      if (e instanceof ApiError && e.status === 404) await Storage.removeItem(LOGIN_SCHOOL_KEY);
    }
  }, []);

  // Cold-start link and later ones: held until the session state is known.
  useEffect(() => {
    let alive = true;
    Linking.getInitialURL().then(u => {
      const slug = parseLoginLink(u);
      if (alive && slug) setPending(slug);
    }, () => undefined);
    // First launch only: the Play install referrer acts like an opened login link.
    void consumeInstallReferrer().then(slug => {
      if (alive && slug) setPending(slug);
    });
    const sub = Linking.addEventListener('url', ({ url }) => {
      const slug = parseLoginLink(url);
      if (slug) setPending(slug);
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!pending || status === 'booting') return;
    setPending(null);
    if (status === 'unauthenticated') void select(pending, true);
  }, [pending, status, select]);

  // Reopening the app keeps the branded login (a link that arrived first wins).
  useEffect(() => {
    if (status !== 'unauthenticated' || restored) return;
    setRestored(true);
    void Storage.getItem(LOGIN_SCHOOL_KEY).then(slug => {
      if (slug && parseLoginLink(`bodhira://login/${slug}`) && run.current === 0) void select(slug, false);
    });
  }, [status, restored, select]);

  const clear = useCallback(() => {
    run.current++;
    setSchool(null);
    void Storage.removeItem(LOGIN_SCHOOL_KEY);
  }, []);

  const value = useMemo(() => ({ school, clear }), [school, clear]);
  return <LoginSchoolContext.Provider value={value}>{children}</LoginSchoolContext.Provider>;
};
