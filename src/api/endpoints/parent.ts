import { api } from '../client';
import { translate } from '../../i18n';

/**
 * Parent endpoints (`role:parent`). All `{student}` calls 403 if the parent
 * isn't linked to that child.
 *
 * The real backend's JSON has drifted from the shapes the parent screens were
 * built against (the screens were prototyped on static consts / the mock). Each
 * function below curls the live response and ADAPTS it into the clean, UI-ready
 * shape a screen renders, so screens can consume `ParentApi.*` directly without
 * reshaping. Wire (raw) types are kept local to this file; UI-facing return
 * types are exported so screens can import them.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Raw wire shapes (what the Laravel backend actually returns) — local only.
// ─────────────────────────────────────────────────────────────────────────────

interface RawChildStats {
  attendance_total: number;
  attendance_present: number;
  attendance_percent: number;
  quizzes_attempted: number;
  avg_quiz_percent: number;
  pending_assignments: number;
  lessons_started: number;
  lessons_completed: number;
}

interface RawHome {
  parent: { id: number; name: string; children_count: number };
  children: Array<{
    id: number;
    name: string;
    grade: string | null;
    avatar_letter: string | null;
    /** Not in legacy: the child's photo. */
    avatar?: string | null;
    relation: string | null;
    school: string | null;
    stats: RawChildStats;
  }>;
  /** `child_id` is not in legacy. */
  alerts: Array<{ type: string; child: string; child_id?: number; message: string }>;
}

interface RawChildListItem {
  id: number;
  name: string;
  grade: string | null;
  relation: string | null;
  avatar?: string | null;
}

interface RawStudent {
  id: number;
  name: string;
  grade: string | null;
  avatar: string | null;
  gender: string | null;
  school?: { id: number; name: string; phone?: string | null } | null;
}

interface RawChildOverview {
  student: RawStudent;
  stats: RawChildStats;
  recent_lessons: Array<{
    title: string;
    subject: string;
    status: string;
    progress: number;
    last_viewed_at: string;
  }>;
  recent_quizzes: Array<{
    title: string;
    subject: string;
    score: number;
    total: number;
    percent: number;
    submitted_at: string;
  }>;
}

type RawAttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

interface RawAttendance {
  student: RawStudent;
  month: string;
  month_label: string;
  totals: { present: number; absent: number; late: number; excused: number; total: number; percent: number };
  records: Array<{ date: string; date_label: string; status: RawAttendanceStatus; remarks: string | null }>;
}

interface RawPerformance {
  student: RawStudent;
  by_subject: Array<{
    subject_id: number;
    subject: string;
    icon: string | null;
    color: string | null;
    attempts: number;
    avg_percent: number;
    highest: number;
    rating: string;
  }>;
  progress: Array<{ subject: string; started: number; completed: number }>;
  overall_avg: number;
}

interface RawAssignments {
  student: RawStudent;
  assignments: Array<{
    id: number;
    title: string;
    subject: string;
    class: string;
    due_date: string;
    max_marks: number;
    status: string;
    score: number | null;
    feedback: string | null;
    submitted_at: string | null;
  }>;
  totals: { total: number; graded: number; submitted: number; pending: number; missed: number };
}

// ─────────────────────────────────────────────────────────────────────────────
// UI-ready shapes (what the parent screens render) — exported for screens.
// ─────────────────────────────────────────────────────────────────────────────

/** One child summarised for the Home hero / child switcher. */
export interface ParentChildSummary {
  id: number;
  name: string;
  /** "Class 10 · Bodhira Demo School" — what screens show under the name. */
  meta: string;
  grade: string | null;
  relation: string | null;
  avatarLetter: string;
  /** Relative or absolute photo URL; null shows the initial. */
  avatar: string | null;
  avgScore: number;
  attendance: number;
  lessonsStarted: number;
  lessonsCompleted: number;
  quizzesAttempted: number;
  pendingAssignments: number;
}

export interface ParentAlert {
  type: string;
  child: string;
  /** Which child the alert is about (null from an API without `child_id`). */
  childId: number | null;
  message: string;
}

/** ParentHomeScreen aggregate. */
export interface ParentHome {
  parentName: string;
  childrenCount: number;
  /** First/active child, surfaced for the hero card. Null if no children. */
  child: ParentChildSummary | null;
  children: ParentChildSummary[];
  alerts: ParentAlert[];
}

/** ParentProfileScreen child switcher row. */
export interface ParentChildRow {
  id: number;
  name: string;
  meta: string;
  relation: string | null;
  avatar: string | null;
}

/** The API's rating bands: >= 75 strong, >= 50 fair, else weak. */
export type ParentRating = 'strong' | 'fair' | 'weak';

/** One subject's quiz results (`/performance` `by_subject`). */
export interface ParentSubjectMastery {
  subjectId: number;
  name: string;
  /** Average quiz percent. */
  pct: number;
  rating: ParentRating;
  attempts: number;
  /** Highest raw quiz score (marks, not a percent). */
  highest: number;
}

export interface ParentLessonProgress {
  subject: string;
  started: number;
  completed: number;
}

export interface ParentActivityItem {
  title: string;
  meta: string;
}

/** ParentChildScreen overview. */
export interface ParentChildDetail {
  id: number;
  name: string;
  meta: string;
  avatar: string | null;
  avg: number;
  attendance: number;
  pendingAssignments: number;
  /** The school's phone from `student.school.phone`, when it has one. */
  schoolPhone: string | null;
  /** Full `/performance` `by_subject` (weakest first, as the API sorts it). */
  subjects: ParentSubjectMastery[];
  activity: ParentActivityItem[];
}

export type ParentDayStatus = 'present' | 'absent' | 'late' | 'excused';

export interface ParentAttendanceDay {
  /** 1-indexed day of month. */
  day: number;
  date: string;
  dateLabel: string;
  status: ParentDayStatus;
  remarks: string | null;
}

export interface ParentRecentDay {
  /** The API's English label, e.g. "Mon, May 5". */
  date: string;
  /** "YYYY-MM-DD", for a label in the app language. */
  isoDate: string;
  status: ParentDayStatus;
}

/** ParentAttendanceScreen. */
export interface ParentAttendance {
  /** "YYYY-MM". */
  month: string;
  monthLabel: string;
  /** Weekday of the 1st, 0 = Sunday (the calendar's leading offset). */
  firstWeekday: number;
  daysInMonth: number;
  presentRate: number;
  summary: { present: number; absent: number; late: number; excused: number; total: number };
  /** Only the days that have a record. */
  days: ParentAttendanceDay[];
  recent: ParentRecentDay[];
}

/** ParentReportsScreen. */
export interface ParentPerformance {
  overallAvg: number;
  /** Quizzes taken, summed over the subjects. */
  quizzesTotal: number;
  subjects: ParentSubjectMastery[];
  progress: ParentLessonProgress[];
}

export interface ParentAssignment {
  id: number;
  title: string;
  subject: string;
  className: string;
  dueDate: string;
  maxMarks: number;
  status: string;
  score: number | null;
  feedback: string | null;
  submittedAt: string | null;
}

/** ParentChildScreen / assignments list. */
export interface ParentAssignments {
  assignments: ParentAssignment[];
  totals: { total: number; graded: number; submitted: number; pending: number; missed: number };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mapping helpers
// ─────────────────────────────────────────────────────────────────────────────

/** "Class 10 · Bodhira Demo School" from the parts the screen header shows. */
function childMeta(grade: string | null, school: string | null): string {
  const parts: string[] = [];
  if (grade) parts.push(translate('parent', 'Class {grade}', { grade, ctx: 'school year of a child, e.g. Class 10' }));
  if (school) parts.push(school);
  return parts.join(' · ');
}

function summariseChild(c: RawHome['children'][number]): ParentChildSummary {
  return {
    id: c.id,
    name: c.name,
    meta: childMeta(c.grade, c.school),
    grade: c.grade,
    relation: c.relation,
    // Backend gives `avatar_letter`; fall back to the first letter of the name.
    avatarLetter: c.avatar_letter || c.name.charAt(0).toUpperCase(),
    avatar: c.avatar ?? null,
    avgScore: c.stats.avg_quiz_percent,
    attendance: c.stats.attendance_percent,
    lessonsStarted: c.stats.lessons_started,
    lessonsCompleted: c.stats.lessons_completed,
    quizzesAttempted: c.stats.quizzes_attempted,
    pendingAssignments: c.stats.pending_assignments,
  };
}

function mapSubjects(by: RawPerformance['by_subject']): ParentSubjectMastery[] {
  return (by ?? []).map((s) => ({
    subjectId: s.subject_id,
    name: s.subject,
    pct: s.avg_percent,
    rating: s.rating === 'strong' || s.rating === 'fair' ? s.rating : 'weak',
    attempts: s.attempts,
    highest: s.highest,
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Endpoints
// ─────────────────────────────────────────────────────────────────────────────

export const ParentApi = {
  /** Parent dashboard. Real shape: { parent, children:[{…,stats}], alerts }. */
  home: async (signal?: AbortSignal): Promise<ParentHome> => {
    const raw = await api.getData<RawHome>('/parent/home', { signal });
    const children = (raw.children ?? []).map(summariseChild);
    return {
      parentName: raw.parent?.name ?? '',
      childrenCount: raw.parent?.children_count ?? children.length,
      child: children[0] ?? null,
      children,
      alerts: (raw.alerts ?? []).map((a) => ({
        type: a.type,
        child: a.child,
        childId: a.child_id ?? null,
        message: a.message,
      })),
    };
  },

  /** Child switcher rows. Real shape: [{id,name,grade,relation}] (no school). */
  children: async (signal?: AbortSignal): Promise<ParentChildRow[]> => {
    const raw = await api.getData<RawChildListItem[]>('/parent/children', { signal });
    return (raw ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      // This list endpoint omits school; meta is just the class here.
      meta: childMeta(c.grade, null),
      relation: c.relation,
      avatar: c.avatar ?? null,
    }));
  },

  /** The school's phone for "Contact school" (`student.school.phone`). */
  schoolContact: async (
    studentId: number,
    signal?: AbortSignal,
  ): Promise<{ name: string | null; phone: string | null }> => {
    const raw = await api.getData<RawChildOverview>(`/parent/children/${studentId}`, { signal });
    return { name: raw.student.school?.name ?? null, phone: raw.student.school?.phone?.trim() || null };
  },

  /**
   * Single child overview. `/parent/children/:id` for the profile, stats and
   * recent activity, plus the full `/performance` `by_subject` for the subject
   * mastery (the overview only has the last 5 quizzes).
   */
  child: async (studentId: number, signal?: AbortSignal): Promise<ParentChildDetail> => {
    const [raw, perf] = await Promise.all([
      api.getData<RawChildOverview>(`/parent/children/${studentId}`, { signal }),
      api.getData<RawPerformance>(`/parent/children/${studentId}/performance`, { signal }),
    ]);

    // Recent activity timeline: merge lessons + quizzes into "title · meta" rows.
    const activity: ParentActivityItem[] = [
      ...(raw.recent_lessons ?? []).map((l) => ({
        title: l.title,
        meta: `${l.subject} · ${l.last_viewed_at}`,
      })),
      ...(raw.recent_quizzes ?? []).map((q) => ({
        title: translate('parent', 'Quiz: {title} — {score}/{total}', {
          title: q.title,
          score: q.score,
          total: q.total,
          ctx: 'recent activity row: quiz title and score',
        }),
        meta: `${q.subject} · ${q.submitted_at}`,
      })),
    ];

    return {
      id: raw.student.id,
      name: raw.student.name,
      meta: childMeta(raw.student.grade, raw.student.school?.name ?? null),
      avatar: raw.student.avatar,
      avg: raw.stats.avg_quiz_percent,
      attendance: raw.stats.attendance_percent,
      pendingAssignments: raw.stats.pending_assignments,
      schoolPhone: raw.student.school?.phone?.trim() || null,
      subjects: mapSubjects(perf.by_subject),
      activity,
    };
  },

  /**
   * Monthly attendance. Real shape: { student, month, month_label, totals,
   * records:[{date,date_label,status}] }. The calendar wants a day-indexed
   * array; `excused` folds into the screen's `off` bucket.
   */
  attendance: async (
    studentId: number,
    month: string,
    signal?: AbortSignal,
  ): Promise<ParentAttendance> => {
    const raw = await api.getData<RawAttendance>(`/parent/children/${studentId}/attendance`, {
      query: { month },
      signal,
    });

    const days: ParentAttendanceDay[] = (raw.records ?? []).map((r) => ({
      // date is "YYYY-MM-DD" — the day component drives the calendar cell.
      day: Number(r.date.slice(8, 10)),
      date: r.date,
      dateLabel: r.date_label,
      status: r.status,
      remarks: r.remarks,
    }));

    // Recent days = last 5 records, newest first.
    const recent: ParentRecentDay[] = [...(raw.records ?? [])]
      .slice(-5)
      .reverse()
      .map((r) => ({ date: r.date_label, isoDate: r.date, status: r.status }));

    const [y, m] = raw.month.split('-').map(Number);

    return {
      month: raw.month,
      monthLabel: raw.month_label,
      firstWeekday: new Date(Date.UTC(y, m - 1, 1)).getUTCDay(),
      daysInMonth: new Date(Date.UTC(y, m, 0)).getUTCDate(),
      presentRate: raw.totals?.percent ?? 0,
      summary: {
        present: raw.totals?.present ?? 0,
        absent: raw.totals?.absent ?? 0,
        late: raw.totals?.late ?? 0,
        excused: raw.totals?.excused ?? 0,
        total: raw.totals?.total ?? 0,
      },
      days,
      recent,
    };
  },

  /**
   * Subject performance. Real shape: { by_subject, progress, overall_avg }.
   * Ratings (strong / fair / weak) come from the API as sent.
   */
  performance: async (studentId: number, signal?: AbortSignal): Promise<ParentPerformance> => {
    const raw = await api.getData<RawPerformance>(`/parent/children/${studentId}/performance`, {
      signal,
    });
    const subjects = mapSubjects(raw.by_subject);
    return {
      overallAvg: raw.overall_avg ?? 0,
      quizzesTotal: subjects.reduce((n, s) => n + s.attempts, 0),
      subjects,
      progress: raw.progress ?? [],
    };
  },

  /**
   * Child assignments. Real shape is close already: { assignments:[…], totals }.
   * Just rename `class` (a JS reserved-ish key) → `className` and camelCase keys.
   */
  assignments: async (studentId: number, signal?: AbortSignal): Promise<ParentAssignments> => {
    const raw = await api.getData<RawAssignments>(`/parent/children/${studentId}/assignments`, {
      signal,
    });
    return {
      assignments: (raw.assignments ?? []).map((a) => ({
        id: a.id,
        title: a.title,
        subject: a.subject,
        className: a.class,
        dueDate: a.due_date,
        maxMarks: a.max_marks,
        status: a.status,
        score: a.score,
        feedback: a.feedback,
        submittedAt: a.submitted_at,
      })),
      totals: raw.totals ?? { total: 0, graded: 0, submitted: 0, pending: 0, missed: 0 },
    };
  },
};
