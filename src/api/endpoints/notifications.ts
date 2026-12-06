import { api } from '../client';
import type { ApiMeta, ApiNotification } from '../types';

export interface NotificationPage {
  items: ApiNotification[];
  meta: ApiMeta | null;
  /** Per group: all and unread (null when the API didn't send them). */
  categories?: Record<string, { total: number; unread: number }> | null;
}

/** 2026-11-29: the web's notification groups. not in legacy (2026-12-06): `live` too, as the API offers it. */
export type NotificationCategory = 'assignments' | 'grades' | 'live' | 'other';

export interface NotificationFilter {
  /** Only unread ones. */
  unread?: boolean;
  category?: NotificationCategory | null;
}

export const NotificationsApi = {
  /**
   * Paginated, newest first, 25 per page. `meta.unread_count` drives the badge;
   * `categories` has each group's total and unread count (`?with=categories`).
   */
  async list(page = 1, signal?: AbortSignal, filter: NotificationFilter = {}): Promise<NotificationPage> {
    const res = await api.get<ApiNotification[]>('/me/notifications', {
      query: {
        page,
        with: 'categories',
        ...(filter.unread ? { filter: 'unread' } : {}),
        ...(filter.category ? { category: filter.category } : {}),
      },
      signal,
    });
    const categories = (res.meta?.categories ?? null) as NotificationPage['categories'];
    return { items: res.data, meta: res.meta, categories };
  },

  async markRead(id: string): Promise<void> {
    await api.post(`/me/notifications/${id}/read`);
  },

  async markAllRead(): Promise<number> {
    const res = await api.post<{ marked: number }>('/me/notifications/read-all');
    return res.data?.marked ?? 0;
  },
};

/** not in legacy (2026-12-06): push notifications. Registers this phone's FCM token for the signed-in session. */
export const DevicesApi = {
  async register(token: string, platform: 'android' | 'ios'): Promise<void> {
    await api.post('/me/devices', { token, platform });
  },

  /** Must run while the session's auth token is still set. */
  async remove(token: string): Promise<void> {
    await api.del('/me/devices', { body: { token } });
  },
};
