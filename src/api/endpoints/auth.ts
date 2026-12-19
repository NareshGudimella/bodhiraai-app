import { api } from '../client';
import { getStoredReferralCode, REFERRAL_CODE_KEY } from '../../native/installReferrer';
import { Storage } from '../storage';
import type { ApiSignupOptions, ApiUser, AuthPayload, Role, SignupStep } from '../types';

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

/** not in legacy (2026-12-06): `GET /me/signup`, what the signed-in steps 3-7 need. */
export interface SignupInfo {
  step: SignupStep;
  contact_channel: 'email' | 'phone';
  email: string | null;
  phone: string | null;
  name: string | null;
  syllabus_id: number | null;
  syllabi: Array<{ board: string; board_name: string; syllabi: Array<{ id: number; board: string; grade: string; name: string }> }>;
  plans: PublicPlan[];
  /** The Super Admin's sign-up switch: `direct` offers no free trial. Absent from an older API = trial. */
  signup_mode?: 'trial' | 'direct';
}

export interface SignupSent {
  sent_to: string;
  expires_in: number;
  channel?: 'email' | 'whatsapp';
  /** Development API only. */
  code?: string;
}

/** Step results: the updated user (its `signup_step` is the next step; null = done). */
export interface SignupStepResult {
  user: ApiUser;
  checkout?: { subscription_id: number; subscription_public_id: string; cycle: string } | null;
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

  /** Whether a new student starts with a free trial or pays first (for the sign-up wording). */
  async signupMode(): Promise<'trial' | 'direct'> {
    const res = await api.get<{ signup_mode?: string }>('/pricing', { auth: false });
    return res.data.signup_mode === 'direct' ? 'direct' : 'trial';
  },

  /** Real B2C sign-up. Returns the session like login (plus `checkout` for a paid plan). */
  async registerStudent(input: RegisterStudentInput): Promise<AuthPayload> {
    const referral_code = input.referral_code ?? (await getStoredReferralCode()) ?? undefined;
    const res = (await api.post<AuthPayload>('/auth/register/student', { ...input, referral_code }, { auth: false })).data;
    // The referral counted once: a later sign-up on this phone doesn't reuse it.
    if (referral_code) await Storage.removeItem(REFERRAL_CODE_KEY);
    return res;
  },

  /** not in legacy (2026-12-06) sign-up step 1: creates (or resumes) the account and sends a code. */
  async signupStart(contact: { email: string } | { phone: string }): Promise<SignupSent> {
    const referral_code = (await getStoredReferralCode()) ?? undefined;
    const res = (await api.post<SignupSent>('/auth/signup/start', { ...contact, referral_code }, { auth: false })).data;
    if (referral_code) await Storage.removeItem(REFERRAL_CODE_KEY); // counted once, like registerStudent
    return res;
  },

  /** Step 2: confirm the code; returns the session like login. */
  async signupVerify(input: ({ email: string } | { phone: string }) & { code: string; device?: string }): Promise<AuthPayload> {
    return (await api.post<AuthPayload>('/auth/signup/verify', input, { auth: false })).data;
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

/** not in legacy (2026-12-06): the signed-in sign-up steps 3-7 (`/me/signup/*`). */
export const SignupApi = {
  async info(): Promise<SignupInfo> {
    return (await api.get<SignupInfo>('/me/signup')).data;
  },
  async sendContact(contact: { email: string } | { phone: string }): Promise<SignupSent> {
    return (await api.post<SignupSent>('/me/signup/contact', contact)).data;
  },
  async verifyContact(code: string): Promise<SignupStepResult> {
    return (await api.post<SignupStepResult>('/me/signup/contact/verify', { code })).data;
  },
  async skipContact(): Promise<SignupStepResult> {
    return (await api.post<SignupStepResult>('/me/signup/contact/skip')).data;
  },
  async setPassword(password: string, password_confirmation: string): Promise<SignupStepResult> {
    return (await api.post<SignupStepResult>('/me/signup/password', { password, password_confirmation })).data;
  },
  async setProfile(name: string, syllabus_id: number): Promise<SignupStepResult> {
    return (await api.post<SignupStepResult>('/me/signup/profile', { name, syllabus_id })).data;
  },
  async setDetails(details: { dob?: string; gender?: 'male' | 'female' | 'other' }): Promise<SignupStepResult> {
    return (await api.post<SignupStepResult>('/me/signup/details', details)).data;
  },
  async choosePlan(plan?: { plan_key: string; cycle: 'monthly' | 'yearly' }): Promise<SignupStepResult> {
    return (await api.post<SignupStepResult>('/me/signup/plan', plan ?? {})).data;
  },
};
