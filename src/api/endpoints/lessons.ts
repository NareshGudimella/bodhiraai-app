import { api } from '../client';
import type { ApiLessonPlaybackInfo } from '../types';

/**
 * Role-neutral lesson endpoints (security: not in legacy). Playback is allowed
 * for enrolled students (same paywall as `GET /student/lessons/{id}`), the
 * lesson's teachers and School Admins for curricula their school uses; anyone
 * else gets 403, a missing lesson or video 404.
 */
export const LessonsApi = {
  /**
   * `GET /lessons/{id}/playback`: the HLS URL (token inside, valid ~6 h, see
   * `expires_at`), the viewer's email as `watermark`, or a direct URL. Fetch it right before playing; never cache it.
   */
  playback: (lessonId: number, signal?: AbortSignal) =>
    api.getData<ApiLessonPlaybackInfo>(`/lessons/${lessonId}/playback`, { signal }),
};
