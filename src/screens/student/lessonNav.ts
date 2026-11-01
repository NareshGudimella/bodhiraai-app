import type { ApiLesson } from '../../api';

/** Any stack navigation prop (route names are checked at the screens, not here). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nav = { navigate: (...args: any[]) => void; replace: (...args: any[]) => void };

/** Where a lesson opens: a video with a file plays in the player, everything else in the reader. */
export function lessonTarget(
  lesson: Pick<ApiLesson, 'id' | 'title' | 'type' | 'content_url' | 'duration_sec' | 'quiz_id'>,
  subjectName?: string,
): { name: string; params: object } {
  if (lesson.type === 'video' && lesson.content_url) {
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
