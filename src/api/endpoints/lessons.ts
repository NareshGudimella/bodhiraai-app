import { api } from '../client';
import type { ApiLessonPlaybackInfo } from '../types';

/**
 * Role-neutral lesson endpoints (security: not in legacy). Playback is allowed
 * for enrolled students (same paywall as `GET /student/lessons/{id}`) and the
 * lesson's teachers; anyone else gets 403, a missing lesson or video 404.
 */
export const LessonsApi = {
  /**
   * `GET /lessons/{id}/playback`: a short-lived VdoCipher OTP (`expires_in`
   * seconds, ~5 min) or a direct URL. Fetch it right before playing; never cache it.
   */
  playback: (lessonId: number, signal?: AbortSignal) =>
    api.getData<ApiLessonPlaybackInfo>(`/lessons/${lessonId}/playback`, { signal }),
};
