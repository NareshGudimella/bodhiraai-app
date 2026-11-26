import type { ApiLesson } from '../../api';

/** Any stack navigation prop (route names are checked at the screens, not here). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nav = { navigate: (...args: any[]) => void; replace: (...args: any[]) => void };

type NavLesson = Pick<ApiLesson, 'id' | 'title' | 'type' | 'content_url' | 'playback' | 'duration_sec' | 'quiz_id'>;

/**
 * True when a video lesson has something to play: an HLS video (no
 * `content_url`, security: not in legacy) or a file/link in `content_url`.
 */
export const hasPlayableVideo = (lesson: Pick<NavLesson, 'type' | 'content_url' | 'playback'>): boolean =>
  lesson.type === 'video' && (lesson.playback === 'hls' || lesson.playback === 'processing' || !!lesson.content_url);

/** Where a lesson opens: a video with a file plays in the player, everything else in the reader. */
export function lessonTarget(lesson: NavLesson, subjectName?: string): { name: string; params: object } {
  if (hasPlayableVideo(lesson)) {
    return {
      name: 'LessonVideo',
      params: { lessonId: lesson.id, url: lesson.content_url, title: lesson.title, subjectName, durationSec: lesson.duration_sec },
    };
  }
  if (lesson.type === 'quiz' && lesson.quiz_id) {
    return { name: 'QuizDetail', params: { quizId: lesson.quiz_id, title: lesson.title } };
  }
  if (lesson.type === 'quiz') return { name: 'QuizList', params: {} };
  return { name: 'LessonDetail', params: { lessonId: lesson.id, title: lesson.title } };
}

export const openLesson = (nav: Nav, lesson: Parameters<typeof lessonTarget>[0], subjectName?: string) => {
  const t = lessonTarget(lesson, subjectName);
  nav.navigate(t.name, t.params);
};
