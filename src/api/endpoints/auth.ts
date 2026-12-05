import { api } from '../client';
import { getStoredReferralCode, REFERRAL_CODE_KEY } from '../../native/installReferrer';
import { Storage } from '../storage';
import type { ApiSignupOptions, ApiUser, AuthPayload, Role } from '../types';

export interface RegisterInput {
  name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
  role: Extract<Role, 'student' | 'teacher' | 'parent'>;
  grade?: string;
  school_code?: string;
}

/** `POST /auth/register/student`: the B2C sign-up (no school, starts a trial). */
export interface RegisterStudentInput {
  name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
  syllabus_id: number;
  plan_key?: string;
  cycle?: 'monthly' | 'yearly';
  accept: boolean;
  /** not in legacy (2026-12-05): set from the Play install referrer; invalid values are ignored by the API. */
  referral_code?: string;
}

/** An individual plan from the public `GET /pricing`. */
export interface PublicPlan {
  key: string;
  name: string;
  tagline: string | null;
  monthly_price: number;
  yearly_price: number;
  trial_days: number;
  is_featured: boolean;
}

export interface ChangePasswordInput {
  current_password: string;
  password: string;
  password_confirmation: string;
}

export interface LoginInput {
  identifier: string; // email | phone | username
  password: string;
  device?: string;
  /** Present when a student signs in *with their school* (vs a personal account). */
  school_code?: string;
  /** not in legacy (2026-12-05): school slug from an institution sign-in link; only that school's accounts can sign in. */
  school?: string;
  /**
   * UI-design/mock only — lets the mock backend return the selected role so you
   * can preview each role's app. The real backend ignores/validates this and
   * derives the role from the credentials.
   */
  role?: Extract<Role, 'student' | 'teacher' | 'parent' | 'admin'>;
}

export interface OtpVerifyInput {
  phone: string;
  otp: string;
  device?: string;
}

/** `GET /schools/:slug/login-branding` (public): what the institution's sign-in page shows. */
export interface LoginBranding {
  slug: string;
  name: string;
  logo: string | null;
  theme: Record<'primary' | 'primary_dark' | 'primary_light' | 'brand' | 'brand_mid' | 'brand_lift' | 'accent' | 'on_brand', string>;
}

export const AuthApi = {
  /** not in legacy (2026-12-05): 404 when the school has no sign-in page. */
  async loginBranding(slug: string): Promise<LoginBranding> {
    return (await api.get<LoginBranding>(`/schools/${slug}/login-branding`, { auth: false })).data;
  },

  /** Self-service B2C registration. Returns the same shape as login. */
  async register(input: RegisterInput): Promise<AuthPayload> {
    return (await api.post<AuthPayload>('/auth/register', input, { auth: false })).data;
  },

  /** Syllabus options (and the plan picked on /pricing, if `plan` is given) for sign-up. */
  async signupOptions(plan?: string, cycle?: string): Promise<ApiSignupOptions> {
    return (await api.get<ApiSignupOptions>('/auth/register/student', { auth: false, query: { plan, cycle } })).data;
  },

  /** The individual (B2C) plans, for the sign-up plan picker. */
  async individualPlans(): Promise<PublicPlan[]> {
    const res = await api.get<{ individual: PublicPlan[] }>('/pricing', { auth: false });
    return res.data.individual;
  },

  /** Real B2C sign-up. Returns the session like login (plus `checkout` for a paid plan). */
  async registerStudent(input: RegisterStudentInput): Promise<AuthPayload> {
    const referral_code = input.referral_code ?? (await getStoredReferralCode()) ?? undefined;
    const res = (await api.post<AuthPayload>('/auth/register/student', { ...input, referral_code }, { auth: false })).data;
    // The referral counted once: a later sign-up on this phone doesn't reuse it.
    if (referral_code) await Storage.removeItem(REFERRAL_CODE_KEY);
    return res;
  },

  /** `POST /me/password`: current password, then the new one twice (min 8, different). */
  async changePassword(input: ChangePasswordInput): Promise<void> {
    await api.post('/me/password', input);
  },

  async login(input: LoginInput): Promise<AuthPayload> {
    return (await api.post<AuthPayload>('/auth/login', input, { auth: false })).data;
  },

  /**
   * Request a password-reset link for the account's email. An unknown address
   * or a repeat request within a minute is a 422 with `errors.email`.
   */
  async forgotPassword(email: string): Promise<{ email: string }> {
    await api.post<null>('/auth/password/forgot', { email }, { auth: false });
    return { email };
  },

  /**
   * Sends a 6-digit OTP. In `local` env the backend echoes the code back as
   * `otp` for QA convenience.
   */
  async otpSend(phone: string): Promise<{ phone: string; otp?: string }> {
    return (await api.post<{ phone: string; otp?: string }>('/auth/otp/send', { phone }, { auth: false })).data;
  },

  async otpVerify(input: OtpVerifyInput): Promise<AuthPayload> {
    return (await api.post<AuthPayload>('/auth/otp/verify', input, { auth: false })).data;
  },

  /** Verify the stored token is still valid and refresh the user object. */
  async me(): Promise<ApiUser> {
    return (await api.get<ApiUser>('/auth/me')).data;
  },

  /** Revoke the current token only. */
  async logout(): Promise<void> {
    await api.post('/auth/logout');
  },

  /** Revoke every token for the user (sign out everywhere). */
  async logoutAll(): Promise<void> {
    await api.post('/auth/logout-all');
  },
};
