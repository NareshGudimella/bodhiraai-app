import { api } from '../client';
import type { ApiUser } from '../types';

/** Fields `POST /me/profile` accepts (every role). Email and grade aren't editable. */
export interface ProfileInput {
  name: string;
  phone: string | null;
  gender?: 'male' | 'female' | 'other' | null;
  dob?: string | null;
}

/** A cropped image from the picker, as React Native's FormData takes files. */
export interface PickedImage {
  uri: string;
  type: string;
  name: string;
}

/** One place the account is signed in (2026-11-29: a sign-in session). */
export interface SignInSession {
  id: number;
  /** The device name sent at sign-in: `web`, `android`, `ios`, `impersonation`… */
  device: string;
  /** This app's own session. */
  current: boolean;
  lastUsedAt: string | null;
  createdAt: string | null;
}

interface RawSession {
  id: number;
  device: string;
  current: boolean;
  last_used_at: string | null;
  created_at: string | null;
}

/** not in legacy (2026-12-06): email and phone (WhatsApp) are verified separately. */
export type VerifyChannel = 'email' | 'phone';

export interface VerifySent {
  /** Masked address or number the code went to. */
  sent_to: string;
  expires_in: number;
}

export const AccountApi = {
  /** Saves the signed-in user's profile; resolves to the updated user. */
  async updateProfile(input: ProfileInput): Promise<ApiUser> {
    const res = await api.post<ApiUser>('/me/profile', input);
    return res.data;
  },

  /**
   * Uploads a new profile photo (multipart `avatar`, an image up to 4 MB). The
   * endpoint also requires `name`, and keeps any field not sent unchanged.
   */
  async uploadAvatar(name: string, image: PickedImage): Promise<ApiUser> {
    const form = new FormData();
    form.append('name', name);
    // React Native's FormData takes a { uri, type, name } object for a file.
    form.append('avatar', image as unknown as Blob);
    const res = await api.post<ApiUser>('/me/profile', form);
    return res.data;
  },

  /** Saves the chosen language on the account (en, hi or te). */
  async setLocale(locale: 'en' | 'hi' | 'te'): Promise<void> {
    await api.post('/me/locale', { locale });
  },

  /**
   * `POST /auth/web-handoff`: a one-time link (valid ~60 s) that signs the
   * browser in to the website and redirects to `next` (a site path such as
   * `/checkout/123`). Resolves to the URL to open.
   */
  async webHandoff(next: string): Promise<string> {
    const res = await api.post<{ url: string }>('/auth/web-handoff', { next });
    return res.data.url;
  },

  /** Where the account is signed in (GET /auth/sessions), newest use first. */
  async sessions(signal?: AbortSignal): Promise<SignInSession[]> {
    const res = await api.get<RawSession[]>('/auth/sessions', { signal });
    return res.data.map(s => ({
      id: s.id,
      device: s.device,
      current: s.current,
      lastUsedAt: s.last_used_at,
      createdAt: s.created_at,
    }));
  },

  /** Signs one of the account's sessions out (DELETE /auth/sessions/{id}). */
  async revokeSession(id: number): Promise<void> {
    await api.del(`/auth/sessions/${id}`);
  },

  /** Signs out everywhere except this device (POST /auth/logout-others). */
  async logoutOthers(): Promise<void> {
    await api.post('/auth/logout-others');
  },

  /** Sends a 6-digit code to the account's email or, on WhatsApp, its phone. */
  async sendVerifyCode(channel: VerifyChannel): Promise<VerifySent> {
    const res = await api.post<VerifySent>(`/me/verify/${channel}/send`);
    return res.data;
  },

  /** Confirms the code; resolves to the updated user (the verified flag is set). */
  async confirmVerifyCode(channel: VerifyChannel, code: string): Promise<ApiUser> {
    const res = await api.post<{ user: ApiUser }>(`/me/verify/${channel}`, { code });
    return res.data.user;
  },
};
