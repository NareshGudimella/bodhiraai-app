import { api } from '../client';
import type {
  AnswerInput,
  ApiAiMessage,
  ApiAiReply,
  ApiAiSessionDetail,
  ApiAiSessionSummary,
  ApiAiTokens,
  ApiAssignmentDetail,
  ApiAssignmentSubmission,
  ApiAttempt,
  ApiAttemptDetail,
  ApiAttemptResult,
  ApiStudentAssignment,
  ApiStudyNote,
  ApiBadgeCollection,
  ApiChapterLessons,
  ApiPaywall,
  ApiPaywallCheckout,
  ApiInvoice,
  ApiJoinResult,
  ApiLesson,
  ApiLessonProgress,
  ApiLiveClassBuckets,
  ApiLiveClassDetail,
  ApiQuizDetail,
  ApiQuizOption,
  ApiQuizQuestion,
  ApiQuizSummary,
  ApiStudentHome,
  ApiStudentProfile,
  ApiSubject,
  ApiSubjectDetail,
  ProgressInput,
} from '../types';

// ─────────────────────────────────────────────────────────────────────────────
// ADAPTER NOTES
// ─────────────────────────────────────────────────────────────────────────────
// The real Laravel backend's JSON has drifted from the shapes the student
// screens read (they were built against src/api/mock). Each endpoint below maps
// the live response into exactly what the consuming screen expects, so screens
// need no edits. Endpoints that already match the wire types are passed through.
// ─────────────────────────────────────────────────────────────────────────────

// ── Real (wire) shapes the backend actually returns ──────────────────────────
// Kept local; we only model the fields we read while mapping.

interface RealHomeSubject {
  id: number;
  name: string;
  slug?: string;
  grade?: string | null;
  icon?: string | null;
  color?: string | null;
  description?: string | null;
  chapters_count?: number;
}

interface RealContinueLearning {
  lesson_id: number;
  title: string;
  subject: string;
  chapter: string;
  type?: string;
  progress_percent: number;
  last_viewed_at?: string;
}

interface RealStudentHome {
  student?: { id: number; name: string; grade: string | null; avatar: string | null; school: string | null };
  stats?: {
    streak_days?: number;
    xp?: number;
    lessons_completed?: number;
    lessons_total?: number;
    completion_percent?: number;
    subjects_count?: number;
    /** Lessons finished today (UTC day); not in the legacy API. */
    lessons_today?: number;
  };
  continue_learning?: RealContinueLearning[];
  subjects?: RealHomeSubject[];
  upcoming_quizzes?: Array<{ id: number; title: string; starts_at?: string | null }>;
}

interface RealProfile {
  xp_to_next?: number;
  lessons_completed?: number;
  quizzes_attempted?: number;
  avg_score_percent?: number;
  streak_days?: number;
  xp?: number;
  [key: string]: unknown;
}

interface RealQuizOption {
  key: string;
  text: string;
}

interface RealQuizQuestion {
  id: number;
  body: string;
  type: string;
  marks?: number | null;
  options?: RealQuizOption[];
  multiple?: boolean;
  sort_order?: number;
}

interface RealQuizDetail {
  id: number;
  title: string;
  description?: string | null;
  duration_min?: number | null;
  total_marks?: number | null;
  pass_marks?: number | null;
  starts_at?: string | null;
  subject?: { id: number; name: string; icon?: string | null } | null;
  questions?: RealQuizQuestion[];
}

interface RealAiSessionSummary {
  id: number;
  title: string | null;
  messages_count?: number;
  last_message_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

interface RealAiSessionDetail {
  session: { id: number; title: string | null; last_message_at?: string | null };
  messages: ApiAiMessage[];
}

interface RealAiRecommendations {
  weak_areas?: Array<{ subject?: string | null; suggestion?: string | null }>;
  next_lesson?: { title?: string | null } | null;
}

// ── Mapping helpers ──────────────────────────────────────────────────────────

/** Options carry a key ("A".."D", or anything the author typed); the screen
 *  selects by position + 1 and the key travels back in `selected_keys`. */
function mapQuizDetail(d: RealQuizDetail): ApiQuizDetail {
  const questions: ApiQuizQuestion[] = (d.questions ?? []).map(q => ({
    id: q.id,
    text: q.body, // screen reads `text`
    type: q.type,
    marks: q.marks ?? null,
    multiple: q.multiple === true,
    options: (q.options ?? []).map<ApiQuizOption>((o, i) => ({ id: i + 1, key: String(o.key), text: o.text })),
  }));
  return {
    id: d.id,
    title: d.title,
    description: d.description ?? null,
    duration_min: d.duration_min ?? null,
    total_marks: d.total_marks ?? null,
    pass_marks: d.pass_marks ?? null,
    questions_count: questions.length,
    starts_at: d.starts_at ?? null,
    subject: d.subject?.name ?? null, // screen reads subject as a string
    questions,
  };
}

/** A document from the picker, as React Native's FormData takes files. */
export interface PickedFile {
  uri: string;
  type: string;
  name: string;
}

// ── Student extras (not in legacy, 2026-11-29): plan features, attendance, class,
// planner, insights and subjects by grade. Mapped to camelCase here. ─────────

/** What the student's plan includes (`GET /student/features`). School students get everything. */
export interface StudentFeatures {
  source: 'school' | 'individual';
  /** individual_basic, individual_premium or trial; null for school students. */
  plan: string | null;
  aiTutor: boolean;
  aiUnlimited: boolean;
  pdfDownloads: boolean;
}

export interface AttendanceSummary {
  marked: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** Present + late out of marked days; null before the first register. */
  percent: number | null;
}

export interface StudentAttendance {
  /** First day covered, YYYY-MM-DD. */
  since: string;
  summary: AttendanceSummary;
  /** Newest first. */
  records: { date: string; status: string; remarks: string | null; className: string }[];
}

export interface StudentClass {
  id: number;
  label: string;
  academicYear: string | null;
  rollNo: string | null;
  classTeacher: { name: string; email: string | null } | null;
  students: number;
  subjects: { name: string; icon: string | null; teacher: string | null }[];
}

/** A lesson for the planner: one in progress (with a percent) or the next new one in a subject. */
export interface PlannerLesson {
  lessonId: number;
  title: string;
  type: string;
  subject: string;
  subjectIcon: string | null;
  chapter: string;
  durationSec: number;
  progressPercent: number;
}

export interface StudentInsights {
  lessons: { completed: number; inProgress: number; watchMinutes: number };
  tests: { attempts: number; avgPercent: number | null; bestPercent: number | null; passPercent: number | null };
  recentAttempts: { id: number; test: string; subject: string | null; percent: number; passed: boolean; submittedAt: string | null }[];
  attendance30d: AttendanceSummary;
  assignments: { assigned: number; submitted: number; graded: number; missing: number; late: number; avgScorePercent: number | null };
  aiTutor: { sessions: number; questions30d: number };
  /** Oldest day first, 30 entries. */
  activity30d: { date: string; lessons: number; tests: number }[];
}

/** A subject from `GET /student/subjects?grades=all`. */
export interface GradeSubject extends ApiSubject {
  /** False for another grade's subject: opening it is refused (403). */
  ownGrade: boolean;
  syllabusName: string | null;
  academicYear: string | null;
}

// Wire rows are untyped here; each mapper reads them field by field.
export const mapFeatures = (r: any): StudentFeatures => ({
  source: r.source === 'school' ? 'school' : 'individual',
  plan: r.plan ?? null,
  aiTutor: r.ai_tutor !== false,
  aiUnlimited: r.ai_unlimited === true,
  pdfDownloads: r.pdf_downloads !== false,
});

const mapSummary = (s: any = {}): AttendanceSummary => ({
  marked: s.marked ?? 0,
  present: s.present ?? 0,
  late: s.late ?? 0,
  absent: s.absent ?? 0,
  excused: s.excused ?? 0,
  percent: s.percent ?? null,
});

export const mapAttendance = (r: any): StudentAttendance => ({
  since: r.since,
  summary: mapSummary(r.summary),
  records: (r.records ?? []).map((x: any) => ({ date: x.date, status: x.status, remarks: x.remarks ?? null, className: x.class ?? '' })),
});

export const mapClass = (c: any): StudentClass => ({
  id: c.id,
  label: c.label,
  academicYear: c.academic_year ?? null,
  rollNo: c.roll_no ?? null,
  classTeacher: c.class_teacher ? { name: c.class_teacher.name, email: c.class_teacher.email ?? null } : null,
  students: c.students ?? 0,
  subjects: c.subjects ?? [],
});

export const mapNextLesson = (l: any): PlannerLesson => ({
  lessonId: l.lesson_id,
  title: l.title,
  type: l.type ?? 'video',
  subject: l.subject,
  subjectIcon: l.subject_icon ?? null,
  chapter: l.chapter,
  durationSec: l.duration_sec ?? 0,
  progressPercent: 0,
});

export const mapInsights = (r: any): StudentInsights | null =>
  r
    ? {
        lessons: { completed: r.lessons?.completed ?? 0, inProgress: r.lessons?.in_progress ?? 0, watchMinutes: r.lessons?.watch_minutes ?? 0 },
        tests: {
          attempts: r.quizzes?.attempts ?? 0,
          avgPercent: r.quizzes?.avg_percent ?? null,
          bestPercent: r.quizzes?.best_percent ?? null,
          passPercent: r.quizzes?.pass_percent ?? null,
        },
        recentAttempts: (r.recent_attempts ?? []).map((a: any) => ({
          id: a.id,
          test: a.quiz,
          subject: a.subject ?? null,
          percent: a.percent ?? 0,
          passed: !!a.passed,
          submittedAt: a.submitted_at ?? null,
        })),
        attendance30d: mapSummary(r.attendance_30d),
        assignments: {
          assigned: r.assignments?.assigned ?? 0,
          submitted: r.assignments?.submitted ?? 0,
          graded: r.assignments?.graded ?? 0,
          missing: r.assignments?.missing ?? 0,
          late: r.assignments?.late ?? 0,
          avgScorePercent: r.assignments?.avg_score_percent ?? null,
        },
        aiTutor: { sessions: r.ai_tutor?.sessions ?? 0, questions30d: r.ai_tutor?.questions_30d ?? 0 },
        activity30d: (r.activity_30d ?? []).map((d: any) => ({ date: d.date, lessons: d.lessons ?? 0, tests: d.quizzes ?? 0 })),
      }
    : null;

export const mapGradeSubject = (s: any): GradeSubject => ({
  ...s,
  ownGrade: s.own_grade !== false,
  syllabusName: s.syllabus?.name ?? null,
  academicYear: s.syllabus?.academic_year ?? null,
});

export const StudentApi = {
  // ── Home / profile ────────────────────────────────────────────────────────
  /**
   * Real backend returns { student, stats, continue_learning[], subjects[],
   * upcoming_quizzes[] }. HomeScreen reads a flat shape (daily_goal_percent,
   * streak_days, xp_points, lessons_today/goal, continue_lesson, subjects with
   * chapters_count, next_quiz). Flatten + reshape here.
   */
  home: async (signal?: AbortSignal): Promise<ApiStudentHome> => {
    // Live classes are no longer part of the student app (2026-11-29), so no live-class fetch.
    const r = await api.getData<RealStudentHome>('/student/home', { signal });
    const stats = r.stats ?? {};
    const subjects: ApiSubject[] = (r.subjects ?? []).map(s => ({
      id: s.id,
      name: s.name,
      icon: s.icon ?? null,
      color: s.color ?? null,
      grade: s.grade ?? null,
      chapters_count: s.chapters_count ?? 0,
    }));

    // First "continue learning" item → continue_lesson; look up its subject in
    // the subjects list to fill icon + colour (the item only carries a name).
    const first = (r.continue_learning ?? [])[0];
    const subjectOf = first ? subjects.find(s => s.name === first.subject) : undefined;
    const continue_lesson = first
      ? {
          lesson_id: first.lesson_id,
          title: first.title,
          subject_name: first.subject,
          chapter: first.chapter,
          type: first.type ?? 'video',
          progress_percent: first.progress_percent,
          icon: subjectOf?.icon ?? '',
          color: subjectOf?.color ?? '',
        }
      : undefined;

    const q = (r.upcoming_quizzes ?? [])[0];
    const next_quiz: ApiQuizSummary | null = q
      ? { id: q.id, title: q.title, starts_at: q.starts_at ?? null }
      : null;

    return {
      greeting: '',
      streak_days: stats.streak_days ?? 0,
      // Overall progress across every lesson (not a daily goal).
      overall_percent: stats.completion_percent ?? 0,
      xp_points: stats.xp ?? 0,
      lessons_completed: stats.lessons_completed ?? 0,
      lessons_total: stats.lessons_total ?? 0,
      lessons_today: stats.lessons_today ?? 0,
      continue_lesson,
      subjects,
      todays_classes: [],
      pending_assignments: 0,
      next_quiz,
    } as ApiStudentHome;
  },

  /**
   * Real profile returns { student, lessons_completed, quizzes_attempted,
   * avg_score_percent, streak_days, xp, level, … }. Profile/Progress screens
   * read lessons_completed, quizzes_taken, day_streak, avg_score, xp_points and
   * the level, which is the API's: 70 XP per level (student.service.ts).
   */
  profile: async (signal?: AbortSignal): Promise<ApiStudentProfile> => {
    const r = await api.getData<RealProfile>('/student/profile', { signal });
    const xp = r.xp ?? 0;
    const XP_PER_LEVEL = 70;
    return {
      lessons_completed: r.lessons_completed ?? 0,
      quizzes_taken: r.quizzes_attempted ?? 0,
      day_streak: r.streak_days ?? 0,
      avg_score: r.avg_score_percent ?? 0,
      xp_points: xp,
      level: typeof r.level === 'number' ? r.level : Math.floor(xp / XP_PER_LEVEL),
      level_progress: Math.round(((xp % XP_PER_LEVEL) / XP_PER_LEVEL) * 100),
      xp_to_next: XP_PER_LEVEL - (xp % XP_PER_LEVEL),
    };
  },

  /** Full achievement-badge collection (earned + locked) with tier visuals. */
  badges: (signal?: AbortSignal) =>
    api.getData<ApiBadgeCollection>('/student/badges', { signal }),

  // ── Paywall (individual plans) ──────────────────────────────────────────────
  /** `GET /billing/paywall`: the B2C plans (₹ per cycle) and the latest subscription. */
  paywall: (signal?: AbortSignal) => api.getData<ApiPaywall>('/billing/paywall', { signal }),

  /**
   * `POST /billing/paywall/checkout`. With live billing the API records the
   * choice and returns `checkout.subscription_id`, to pay on the web checkout
   * page; in demo mode (no gateway keys) it activates the plan at once and
   * returns the subscription.
   */
  paywallCheckout: async (plan: string, cycle: 'monthly' | 'yearly'): Promise<ApiPaywallCheckout> => {
    const res = await api.post<{ checkout?: { subscription_id: number; cycle: string } }>(
      '/billing/paywall/checkout',
      { plan, cycle },
    );
    const sub = res.data?.checkout?.subscription_id;
    return sub != null
      ? { kind: 'pay', subscriptionId: sub, message: res.message }
      : { kind: 'active', message: res.message };
  },

  // ── Subjects → chapters → lessons ───────────────────────────────────────────
  // subjects / subject already match the wire types — pass through.
  subjects: (signal?: AbortSignal) => api.getData<ApiSubject[]>('/student/subjects', { signal }),
  subject: (id: number, signal?: AbortSignal) =>
    api.getData<ApiSubjectDetail>(`/student/subjects/${id}`, { signal }),
  // chapterLessons already matches (progress / quiz_id are optional) — pass through.
  chapterLessons: (chapterId: number, signal?: AbortSignal) =>
    api.getData<ApiChapterLessons>(`/student/chapters/${chapterId}/lessons`, { signal }),

  /**
   * Real lesson endpoint nests the lesson under `lesson` and returns
   * { lesson, progress, siblings }. The screens read a flat ApiLesson with
   * `.progress` and `.siblings`. Flatten here.
   */
  lesson: async (id: number, signal?: AbortSignal): Promise<ApiLesson> => {
    const r = await api.getData<{ lesson: ApiLesson; progress?: ApiLessonProgress | null; siblings?: ApiLesson['siblings'] }>(
      `/student/lessons/${id}`,
      { signal },
    );
    return { ...r.lesson, progress: r.progress ?? null, siblings: r.siblings ?? [] };
  },

  /** Fire-and-forget every ~10s while playing; send `completed: true` at the end. */
  postProgress: (lessonId: number, body: ProgressInput) =>
    api.post<ApiLessonProgress>(`/student/lessons/${lessonId}/progress`, body).then(r => r.data),

  // ── Quizzes ─────────────────────────────────────────────────────────────────
  // quizzes (list) already matches the wire summary shape — pass through.
  quizzes: (signal?: AbortSignal) => api.getData<ApiQuizSummary[]>('/student/tests', { signal }),
  /** Real quiz: subject is an object, questions use `body`, options use letter
   *  `key`. Map to the screen's shape (subject string, `text`, numeric option ids). */
  quiz: async (id: number, signal?: AbortSignal): Promise<ApiQuizDetail> => {
    const r = await api.getData<RealQuizDetail>(`/student/tests/${id}`, { signal });
    return mapQuizDetail(r);
  },
  startQuiz: (id: number) =>
    api.post<{ attempt: ApiAttempt } | ApiAttempt>(`/student/tests/${id}/start`).then(r => {
      const d = r.data as { attempt?: ApiAttempt } & Partial<ApiAttempt>;
      return (d.attempt ?? (d as ApiAttempt));
    }),
  /**
   * The backend grades by comparing the submitted `answer` array with the
   * question's correct_answer (option keys such as ["B"], or ["A","C"] for a
   * multi-answer mcq; text for a short answer). Send the option keys, or the text.
   */
  answer: (attemptId: number, body: AnswerInput) => {
    const a = body.answer ?? {};
    let answer: unknown;
    if (a.selected_keys && a.selected_keys.length > 0) {
      answer = a.selected_keys;
    } else if (typeof a.text === 'string' && a.text.trim() !== '') {
      answer = [a.text.trim()];
    } else {
      answer = [];
    }
    return api.post(`/student/tests/attempts/${attemptId}/answer`, { question_id: body.question_id, answer });
  },
  submit: (attemptId: number) =>
    api.post<ApiAttemptResult>(`/student/tests/attempts/${attemptId}/submit`).then(r => r.data),
  /** The result with the answer review (`GET /student/attempts/:id`, not in legacy). */
  attempt: (attemptId: number, signal?: AbortSignal) =>
    api.getData<ApiAttemptDetail>(`/student/tests/attempts/${attemptId}`, { signal }),

  // ── AI doubt solver (throttle:ai — 30/min) ──────────────────────────────────
  /** Real session summaries carry `updated_at` instead of `created_at`; alias it
   *  so the wire summary type is satisfied (the screen only reads title + count). */
  aiSessions: async (signal?: AbortSignal): Promise<ApiAiSessionSummary[]> => {
    const r = await api.getData<RealAiSessionSummary[]>('/student/ai/sessions', { signal });
    return r.map(s => ({
      id: s.id,
      title: s.title,
      messages_count: s.messages_count,
      last_message_at: s.last_message_at ?? null,
      created_at: s.created_at ?? s.updated_at ?? '',
    }));
  },
  /** Real detail wraps the summary under `session`; flatten to ApiAiSessionDetail. */
  aiSession: async (id: number, signal?: AbortSignal): Promise<ApiAiSessionDetail> => {
    const r = await api.getData<RealAiSessionDetail>(`/student/ai/sessions/${id}`, { signal });
    return {
      id: r.session.id,
      title: r.session.title,
      last_message_at: r.session.last_message_at ?? null,
      created_at: '',
      messages: r.messages ?? [],
    };
  },
  /** Start a new session. Real returns { session, messages, tokens }; the screen
   *  reads `.id` and `.messages`, so flatten the session up a level. When a first
   *  message is sent the same shape comes back (with the assistant reply). */
  createAiSession: async (body?: string): Promise<ApiAiSessionDetail> => {
    const r = await api
      .post<RealAiSessionDetail>('/student/ai/sessions', body ? { body } : undefined)
      .then(res => res.data);
    return {
      id: r.session.id,
      title: r.session.title,
      last_message_at: r.session.last_message_at ?? null,
      created_at: '',
      messages: r.messages ?? [],
    };
  },
  aiSend: (sessionId: number, body: string) =>
    api.post<ApiAiReply>(`/student/ai/sessions/${sessionId}/messages`, { body }).then(r => r.data),
  /** Today's AI allowance (`GET /student/ai/tokens`, not in legacy). */
  aiTokens: (signal?: AbortSignal) => api.getData<ApiAiTokens>('/student/ai/tokens', { signal }),
  /** Real returns { weak_areas[], next_lesson }; the screen renders a list of
   *  string suggestion chips. Flatten to suggestion strings. */
  aiRecommendations: async (signal?: AbortSignal): Promise<string[]> => {
    const r = await api.getData<RealAiRecommendations>('/student/ai/recommendations', { signal });
    const out: string[] = [];
    for (const w of r.weak_areas ?? []) {
      if (w.suggestion) out.push(w.suggestion);
    }
    if (r.next_lesson?.title) out.push(`Continue with "${r.next_lesson.title}"`);
    return out;
  },

  // ── Live classes ────────────────────────────────────────────────────────────
  // Live-class buckets / detail / join already match the wire types — pass through.
  liveClasses: (signal?: AbortSignal) =>
    api.getData<ApiLiveClassBuckets>('/student/live-classes', { signal }),
  liveClass: (id: number, signal?: AbortSignal) =>
    api.getData<ApiLiveClassDetail>(`/student/live-classes/${id}`, { signal }),
  joinLiveClass: (id: number) =>
    api.post<ApiJoinResult>(`/student/live-classes/${id}/join`).then(r => r.data),

  // ── Study notes (not in legacy, 2026-12-05) ─────────────────────────────────
  /** Published notes of the student's classes, newest first; `subject_id` / `chapter_id` narrow them. */
  notes: (query: { subject_id?: number; chapter_id?: number } = {}, signal?: AbortSignal) =>
    api.getData<ApiStudyNote[]>('/student/notes', { query, signal }),

  // ── Assignments (not in the legacy API; same data as the web) ──────────────
  assignments: (signal?: AbortSignal) =>
    api.getData<ApiStudentAssignment[]>('/student/assignments', { signal }),
  assignment: (id: number, signal?: AbortSignal) =>
    api.getData<ApiAssignmentDetail>(`/student/assignments/${id}`, { signal }),
  /**
   * Multipart submit: `note` (max 2000) and an optional `file` (pdf, doc, docx,
   * xls, xlsx, ppt, pptx, txt, zip; max 50 MB). Resubmitting updates the same
   * row and keeps an earlier file when none is sent.
   */
  submitAssignment: (id: number, note: string, file?: PickedFile) => {
    const form = new FormData();
    form.append('note', note);
    if (file) form.append('file', file as unknown as Blob);
    return api.post<ApiAssignmentSubmission>(`/student/assignments/${id}/submit`, form).then(r => r.data);
  },

  /**
   * `GET /billing/invoices`: the student's invoices, newest first. Errors
   * (including a 404) surface like any other request.
   */
  invoices: (signal?: AbortSignal) => api.getData<ApiInvoice[]>('/billing/invoices', { signal }),

  /** `GET /billing/invoices/:id`. */
  invoice: (id: number, signal?: AbortSignal) => api.getData<ApiInvoice>(`/billing/invoices/${id}`, { signal }),
  // ── Student extras (not in legacy, 2026-11-29) ─────────────────────────────
  /** `GET /student/features`: what the plan includes (AI tutor, PDF downloads). */
  features: (signal?: AbortSignal) => api.getData<unknown>('/student/features', { signal }).then(mapFeatures),
  /** `GET /student/attendance`: own register for the last `days` days (7-400, default 180). */
  attendance: (days = 180, signal?: AbortSignal) =>
    api.getData<unknown>('/student/attendance', { query: { days }, signal }).then(mapAttendance),
  /** `GET /student/class`: the student's classes, newest academic year first. */
  myClass: (signal?: AbortSignal) =>
    api.getData<unknown[]>('/student/class', { signal }).then(r => (r ?? []).map(mapClass)),
  /** `GET /student/next-lessons`: the first unopened lesson in each subject. */
  nextLessons: (signal?: AbortSignal) =>
    api.getData<unknown[]>('/student/next-lessons', { signal }).then(r => (r ?? []).map(mapNextLesson)),
  /** Lessons started and not finished: the home page's `continue_learning`. */
  inProgressLessons: async (signal?: AbortSignal): Promise<PlannerLesson[]> => {
    const r = await api.getData<RealStudentHome>('/student/home', { signal });
    return (r.continue_learning ?? []).map(l => ({
      lessonId: l.lesson_id,
      title: l.title,
      type: l.type ?? 'video',
      subject: l.subject,
      subjectIcon: null,
      chapter: l.chapter,
      durationSec: 0,
      progressPercent: l.progress_percent,
    }));
  },
  /** `GET /student/insights`: tests, lessons, attendance, assignments and 30-day activity. */
  insights: (signal?: AbortSignal) => api.getData<unknown>('/student/insights', { signal }).then(mapInsights),
  /** `GET /student/subjects?grades=all`: every grade's subjects; other grades are locked. */
  subjectsAllGrades: (signal?: AbortSignal) =>
    api.getData<unknown[]>('/student/subjects', { query: { grades: 'all' }, signal }).then(r => (r ?? []).map(mapGradeSubject)),
};
