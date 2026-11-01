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
};
