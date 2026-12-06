import { api } from '../client';
import type { ApiStudyNote } from '../types';
import type { PickedFile } from './student';

/**
 * Teacher endpoints (`role:teacher`).
 *
 * The real Laravel backend's JSON shapes have drifted from what the teacher
 * screens were designed against (the screens were built on static mock arrays).
 * Each endpoint below therefore curls the REAL response and ADAPTS it, inside
 * this layer, into the exact shape the consuming screen reads — so screens can
 * be wired with no further mapping. Return types are declared locally here
 * (types.ts is intentionally left untouched).
 *
 * Screen ↔ endpoint map:
 *   TeacherHomeScreen     → home (hero stats + schedule + class cards)
 *   TeacherStudentsScreen → classes, klass, attendance (roster + per-student)
 *   TeacherContentScreen  → assignments, quizzes (library cards)
 *   TeacherReportsScreen  → home stats, quizAnalytics (class performance)
 *   TeacherProfile*       → use the auth user; no teacher endpoint of their own
 *   TeacherAttendance     → attendance, saveAttendance
 *   TeacherAssignment*    → assignment, createAssignment, gradeSubmission
 *   TeacherQuizAnalytics  → quizAnalytics
 *   TeacherLiveClass*     → liveClasses, liveClass, liveScopes, scheduleLiveClass, cancelLiveClass
 *                           (no longer registered in the navigator, 2026-11-29)
 * Not in legacy's API (2026-11-29):
 *   TeacherGrading            → submissions, gradeSubmission
 *   TeacherStudentsOverview   → students
 *   TeacherAttendanceOverview → overview
 *   TeacherReportsScreen      → overview (class list); TeacherClassReport → classInsights
 */

// ─────────────────────────────────────────────────────────────────────────────
// Local return types — the UI-friendly shapes the screens consume
// ─────────────────────────────────────────────────────────────────────────────

/** Class card as shown on Home / Students / Profile. */
export interface TeacherClassCard {
  id: number;
  /** Display label, e.g. "Class 9-A". */
  name: string;
  grade: string;
  section: string;
  students: number;
  academicYear?: string | null;
  /** Class teacher's name (not in legacy's API); null when unset. */
  classTeacher?: string | null;
}

/** Hero stat strip + alert + class cards for the dashboard. */
export interface TeacherHome {
  teacher: { id: number; name: string; school: string | null };
  /** Hero stat strip (Classes / Students / Pending). */
  stats: {
    classes: number;
    students: number;
    pending: number;
    assignmentsActive: number;
    quizzesPublished: number;
    /** Attendance records taken today (a count, as legacy's API sends it). */
    attendanceToday: number;
    /** Present records today ÷ students in the teacher's classes (not in legacy's API). */
    attendanceTodayPercent: number;
  };
  classes: TeacherClassCard[];
  /** Recent-submission alert feed (the "needs review" list). */
  recentSubmissions: {
    id: number;
    /** The assignment behind the submission (not in legacy's API); lets a row open its detail. */
    assignmentId: number | null;
    assignmentTitle: string;
    student: string;
    className: string;
    status: string;
    submittedAt: string;
    graded: boolean;
  }[];
}

/** A single roster row on the Students screen. */
export interface TeacherRosterStudent {
  id: number;
  name: string;
  roll: string;
  avatar: string | null;
  /** Today's mark: true only for `present`; null when not marked yet. */
  present: boolean | null;
  /** Today's raw attendance status ('present' | 'absent' | 'late' | 'excused'), null when not marked. */
  attendanceStatus: string | null;
  /** Account status: 'active' | 'on_hold' | 'blocked'. */
  status: string;
}

/** Class detail: roster + summary tiles, as the Students screen reads them. */
export interface TeacherClassDetail {
  klass: TeacherClassCard;
  students: TeacherRosterStudent[];
  subjects: { id: number; name: string; color: string | null }[];
  summary: {
    students: number;
    subjects: number;
    attendancePercent: number;
    assignmentsCount: number;
  };
  /** Latest assignments for the class (up to 5). */
  assignments: { id: number; title: string; dueDate: string | null; maxMarks: number }[];
  /** Latest submitted quiz attempts by the class's students. */
  recentScores: { student: string | null; score: number; total: number; percent: number; submittedAt: string | null }[];
}

/** GET /teacher/students/{id}: one student's profile as the teacher sees it. */
export interface TeacherStudentProfile {
  student: {
    id: number;
    name: string;
    avatar: string | null;
    email: string | null;
    phone: string | null;
    grade: string | null;
    gender: string | null;
    /** Date of birth, YYYY-MM-DD. */
    dob: string | null;
    status: string;
    school: string | null;
    lastLoginAt: string | null;
  };
  stats: {
    attendancePercent: number;
    attendancePresent: number;
    attendanceTotal: number;
    avgQuizPercent: number;
    quizzesAttempted: number;
    lessonsStarted: number;
    lessonsCompleted: number;
    pendingAssignments: number;
  };
  overallAvg: number;
  subjects: {
    id: number;
    name: string;
    icon: string | null;
    color: string | null;
    attempts: number;
    avgPercent: number;
    highest: number;
    /** 'strong' | 'fair' | 'weak' */
    rating: string;
  }[];
  recentLessons: { title: string | null; subject: string | null; status: string; progress: number; lastViewedAt: string | null }[];
  recentQuizzes: { title: string | null; subject: string | null; score: number; total: number; percent: number; submittedAt: string | null }[];
  attendance: { monthLabel: string; present: number; absent: number; late: number; excused: number; percent: number };
  aiActivity: { id: number; title: string; mode: string; messagesCount: number; lastAt: string | null }[];
  /** `status` (not in legacy, 2026-12-06): 'active', 'invited', 'inactive'… */
  parents: { id: number; name: string; avatar: string | null; relation: string | null; phone: string | null; email: string | null; status?: string }[];
}

/** not in legacy (2026-12-06): a study note as GET /notes returns it to its teacher. */
export type TeacherNote = ApiStudyNote & { is_published: boolean };
/** One class of GET /notes/options. */
export interface TeacherNoteOption {
  id: number;
  label: string;
  subjects: { id: number; name: string; chapters: { id: number; title: string }[] }[];
}

/** Statuses accepted by POST /teacher/classes/{id}/attendance (`in:present,absent,late,excused`). */
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

/** Attendance sheet for a class on a given date. */
export interface TeacherAttendance {
  classId: number;
  date: string;
  records: {
    studentId: number;
    name: string;
    roll: string;
    present: boolean | null;
    status: string | null;
  }[];
}

/** Content-library card for an assignment (TeacherContentScreen). */
export interface TeacherAssignmentCard {
  id: number;
  title: string;
  className: string;
  subject: string | null;
  dueDate: string | null;
  maxMarks: number;
  submissionsCount: number;
  published: boolean;
}

/** Content-library card for a quiz (TeacherContentScreen). */
export interface TeacherQuizCard {
  id: number;
  title: string;
  subject: string | null;
  chapter: string | null;
  durationMin: number;
  totalMarks: number;
  questionsCount: number;
  attemptsCount: number;
  published: boolean;
}

/** Live-class row, normalised for the schedule/list UIs. */
export interface TeacherLiveClassCard {
  id: number;
  title: string;
  description: string | null;
  scheduledAt: string | null;
  durationMin: number;
  provider: string;
  meetingUrl: string | null;
  status: string;
  liveStatus: string;
  classId: number | null;
  syllabusId: number | null;
  subjectId: number | null;
  // Names and counts below are not in legacy's API.
  className: string | null;
  subjectName: string | null;
  hostName: string | null;
  /** 'Grade 9 - A', 'CBSE · Grade 9' or 'School-wide'. */
  audienceLabel: string | null;
  attendeesCount: number;
}

/** Body of POST /teacher/live-classes (rules in the API's `validateSchedule`). */
export interface ScheduleLiveClassInput {
  title: string;
  description?: string | null;
  scope_type: 'class' | 'syllabus' | 'school';
  class_id?: number | null;
  syllabus_id?: number | null;
  subject_id?: number | null;
  /** ISO-8601; must be in the future. */
  scheduled_at: string;
  duration_min: number;
  provider: 'jitsi' | 'external';
  /** Required when provider is `external`. */
  meeting_url?: string | null;
}

/** What the schedule form can target (GET /teacher/live-classes/scopes). */
export interface TeacherLiveScopes {
  classes: { id: number; label: string; students_count: number }[];
  syllabi: { id: number; name: string; board: string | null; grade: string | null }[];
  /** Subjects taught in the teacher's classes (not in legacy's API); `class_id` says which class. */
  subjects?: { id: number; name: string; class_id: number }[];
}

/** Body of POST /teacher/assignments. */
export interface CreateAssignmentInput {
  class_id: number;
  subject_id?: number | null;
  title: string;
  description?: string | null;
  attachment_url?: string | null;
  /** Any date string Laravel's `date` rule accepts (ISO). */
  due_date?: string | null;
  max_marks: number;
}

/** One student row of an assignment: roster entry merged with their submission (if any). */
export interface TeacherAssignmentStudent {
  studentId: number;
  name: string;
  /** null until the student submits. */
  submissionId: number | null;
  /** 'pending' (no submission), 'submitted' or 'graded'. */
  status: string;
  score: number | null;
  feedback: string | null;
  note: string | null;
  fileUrl: string | null;
  /** Relative ("2 hours ago"), as the API sends it. */
  submittedAt: string | null;
  graded: boolean;
}

export interface TeacherAssignmentDetail {
  id: number;
  title: string;
  description: string | null;
  attachmentUrl: string | null;
  dueDate: string | null;
  maxMarks: number;
  published: boolean;
  className: string;
  subject: string | null;
  roster: TeacherAssignmentStudent[];
}

export interface TeacherQuizAnalytics {
  quiz: { id: number; title: string; subject: string | null; chapter: string | null; passMarks: number; totalMarks: number };
  stats: { attempts: number; avgPercent: number; passRate: number; highest: number; lowest: number };
  /** `passed` = score >= the quiz's pass marks. */
  attempts: { id: number; student: string | null; score: number; total: number; percent: number; passed: boolean; submittedAt: string }[];
}

/** GET /teacher/overview row (2026-11-29): a class with its 30-day attendance, today's register and coursework. */
export interface TeacherClassOverview {
  id: number;
  label: string;
  studentsCount: number;
  markedToday: boolean;
  attendance30dPercent: number | null;
  avgTestPercent: number | null;
  openAssignments: number;
  pendingGrading: number;
}

/** A student's standing in one class (GET /teacher/students and class insights, 2026-11-29). */
export interface TeacherStudentStanding {
  id: number;
  name: string;
  avatar: string | null;
  rollNo: string | null;
  lastLoginAt: string | null;
  attendance30dPercent: number | null;
  avgTestPercent: number | null;
  lessonsCompleted: number;
  parentsCount: number;
  assignmentsHandedIn: number;
  /** Only on GET /teacher/students. */
  class?: { id: number; slug: string | null; label: string };
}

/** GET /teacher/classes/{id}/insights (2026-11-29). */
export interface TeacherClassInsights {
  attendance14d: { date: string; marked: number; percent: number | null }[];
  attendance14dPercent: number | null;
  avgTestPercent: number | null;
  students: TeacherStudentStanding[];
  subjects: { id: number; name: string; color: string | null; teacher: string | null; testAttempts: number; avgTestPercent: number | null }[];
  assignments: {
    published: number;
    overdue: number;
    submissionPercent: number | null;
    recent: { id: number; title: string; subject: string | null; dueDate: string | null; published: boolean; submitted: number; graded: number }[];
  };
}

/** One hand-in in the grading queue (GET /teacher/submissions, 2026-11-29). */
export interface TeacherQueueItem {
  id: number;
  score: number | null;
  feedback: string | null;
  note: string | null;
  fileUrl: string | null;
  submittedAt: string | null;
  graded: boolean;
  late: boolean;
  assignment: { id: number; title: string; subject: string | null; maxMarks: number; className: string | null };
  student: { id: number; name: string; avatar: string | null };
}
export interface TeacherQueuePage {
  items: TeacherQueueItem[];
  page: number;
  lastPage: number;
  pending: number;
  graded: number;
}

export type StudentSort = 'name' | 'attention' | 'test' | 'attendance';

/** The weaker of attendance and test average; unknowns count as fine (same rule as the web). */
const worry = (s: TeacherStudentStanding) => Math.min(s.attendance30dPercent ?? 100, s.avgTestPercent ?? 100);
/** "Needs attention": under 60% attendance or test average (the web Students page's rule). */
export const needsAttention = (s: TeacherStudentStanding) => worry(s) < 60;
/** Sorted copy, as the web Students page sorts: name A–Z, most worrying first, or best first. */
export const sortStudents = (rows: TeacherStudentStanding[], by: StudentSort): TeacherStudentStanding[] =>
  [...rows].sort((a, b) =>
    by === 'attention' ? worry(a) - worry(b)
    : by === 'test' ? (b.avgTestPercent ?? -1) - (a.avgTestPercent ?? -1)
    : by === 'attendance' ? (b.attendance30dPercent ?? -1) - (a.attendance30dPercent ?? -1)
    : a.name.localeCompare(b.name),
  );

// ─────────────────────────────────────────────────────────────────────────────
// Raw wire shapes (what the backend actually returns) — kept local & minimal
// ─────────────────────────────────────────────────────────────────────────────

interface RawUser {
  id: number;
  name: string;
  avatar: string | null;
  status: string;
  pivot?: { roll_no?: string | null };
}
interface RawClassRow {
  id: number;
  label?: string;
  grade: string;
  section: string;
  students_count?: number;
  academic_year?: string | null;
  class_teacher?: string | null;
}
interface RawHome {
  teacher: { id: number; name: string; school: string | null };
  stats: {
    classes_count: number;
    students_count: number;
    pending_grading: number;
    assignments_active: number;
    quizzes_published: number;
    attendance_today: number;
    attendance_today_percent?: number;
  };
  classes: { id: number; label: string; students_count: number }[];
  recent_submissions: {
    id: number;
    assignment_id?: number | null;
    assignment_title: string;
    student: string;
    class: string;
    status: string;
    submitted_at: string;
    graded: boolean;
  }[];
}
interface RawClassDetail {
  class: {
    id: number;
    grade: string;
    section: string;
    academic_year?: string | null;
    students: RawUser[];
    subjects: { id: number; name: string; color: string | null }[];
  };
  stats: { students: number; subjects: number; attendance_percent: number; assignments_count: number };
  assignments?: { id: number; title: string; due_date: string | null; max_marks: number }[];
  recent_scores?: { student: string | null; score: number; total: number; percent: number; submitted_at: string | null }[];
}
interface RawStudentProfile {
  student: {
    id: number;
    name: string;
    avatar: string | null;
    email: string | null;
    phone: string | null;
    grade: string | null;
    gender: string | null;
    status: string;
    dob?: string | null;
    last_login_at: string | null;
    school?: { name: string } | null;
  };
  stats: {
    attendance_total: number;
    attendance_present: number;
    attendance_percent: number;
    quizzes_attempted: number;
    avg_quiz_percent: number;
    pending_assignments: number;
    lessons_started: number;
    lessons_completed: number;
  };
  recent_lessons: { title: string | null; subject: string | null; status: string; progress: number; last_viewed_at: string | null }[];
  recent_quizzes: { title: string | null; subject: string | null; score: number; total: number; percent: number; submitted_at: string | null }[];
  subjects: { subject_id: number; subject: string; icon: string | null; color: string | null; attempts: number; avg_percent: number; highest: number; rating: string }[];
  overall_avg: number;
  attendance: { month_label: string; totals: { present: number; absent: number; late: number; excused: number; percent: number } };
  ai_activity: { id: number; title: string; mode: string; messages_count: number; last_at: string | null }[];
  /** `status` (not in legacy, 2026-12-06): 'active', 'invited', 'inactive'… */
  parents: { id: number; name: string; avatar: string | null; relation: string | null; phone: string | null; email: string | null; status?: string }[];
}
interface RawAttendance {
  class: { id: number };
  date: string;
  records: { student_id: number; name: string; roll_no: string; status: string | null }[];
}
interface RawAssignment {
  id: number;
  title: string;
  class: string;
  subject: string | null;
  due_date: string | null;
  max_marks: number;
  submissions_count: number;
  is_published: boolean;
}
interface RawAssignmentDetail {
  assignment: {
    id: number;
    title: string;
    description: string | null;
    attachment_url: string | null;
    due_date: string | null;
    max_marks: number;
    is_published: boolean;
    klass: { grade: string; section: string };
    subject: { name: string } | null;
    submissions: {
      id: number;
      student_id: number;
      status: string;
      score: number | null;
      feedback: string | null;
      note: string | null;
      file_url: string | null;
    }[];
  };
  roster: {
    student_id: number;
    name: string;
    submission_id: number | null;
    status: string;
    score: number | null;
    submitted_at: string | null;
    graded: boolean;
  }[];
}
interface RawQuiz {
  id: number;
  title: string;
  subject: string | null;
  chapter: string | null;
  duration_min: number;
  total_marks: number;
  questions_count: number;
  attempts_count: number;
  is_published: boolean;
}
interface RawLiveClass {
  id: number;
  title: string;
  description: string | null;
  scheduled_at: string | null;
  duration_min: number;
  provider: string;
  meeting_url: string | null;
  status: string;
  live_status: string;
  class_id: number | null;
  syllabus_id: number | null;
  subject_id: number | null;
  class?: string | null;
  subject?: string | null;
  host_name?: string | null;
  audience?: { type: string; label: string } | null;
  attendees_count?: number;
  attendees?: { user_id: number; name: string | null; joined_at: string | null; left_at: string | null }[];
}
interface RawQuizAnalytics {
  quiz: {
    id: number;
    title: string;
    pass_marks?: number;
    total_marks?: number;
    subject?: { name?: string | null } | null;
    chapter?: { title?: string | null } | null;
  };
  stats: { attempts: number; avg_percent: number; pass_rate: number; highest: number; lowest: number };
  attempts: { id: number; student: string; score: number; total: number; percent: number; submitted_at: string }[];
}

interface RawStanding {
  id: number;
  name: string;
  avatar: string | null;
  roll_no: string | null;
  last_login_at: string | null;
  attendance_30d_percent: number | null;
  avg_quiz_percent: number | null;
  lessons_completed: number;
  parents_count: number;
  assignments_handed_in: number;
  class?: { id: number; slug: string | null; label: string };
}
interface RawOverview {
  id: number;
  label: string;
  students_count: number;
  marked_today?: boolean;
  attendance_30d_percent?: number | null;
  avg_quiz_percent?: number | null;
  open_assignments?: number;
  pending_grading?: number;
}
interface RawInsights {
  attendance_14d: { date: string; marked: number; percent: number | null }[];
  attendance_14d_percent: number | null;
  avg_quiz_percent: number | null;
  students: RawStanding[];
  subjects: { id: number; name: string; color: string | null; teacher: { name: string } | null; quiz_attempts: number; avg_quiz_percent: number | null }[];
  assignments: {
    published: number;
    overdue: number;
    submission_percent: number | null;
    recent: { id: number; title: string; subject: string | null; due_date: string | null; is_published: boolean; submitted: number; graded: number }[];
  };
}
interface RawQueueItem {
  id: number;
  score: number | null;
  feedback: string | null;
  note: string | null;
  file_url: string | null;
  submitted_at: string | null;
  graded_at: string | null;
  late: boolean;
  assignment: { id: number; title: string; subject: string | null; max_marks: number | null; class: string | null };
  student: { id: number; name: string; avatar: string | null };
}

// ─────────────────────────────────────────────────────────────────────────────
// Mappers
// ─────────────────────────────────────────────────────────────────────────────

/** "Class 9-A" style label from a raw class row (backend `label` is "Grade 9 - A"). */
const classLabel = (grade: string, section: string): string => `Class ${grade}-${section}`;

const mapClassCard = (c: RawClassRow): TeacherClassCard => ({
  id: c.id,
  name: classLabel(c.grade, c.section),
  grade: c.grade,
  section: c.section,
  students: c.students_count ?? 0,
  academicYear: c.academic_year ?? null,
  classTeacher: c.class_teacher ?? null,
});

const mapStanding = (s: RawStanding): TeacherStudentStanding => ({
  id: s.id,
  name: s.name,
  avatar: s.avatar,
  rollNo: s.roll_no,
  lastLoginAt: s.last_login_at,
  attendance30dPercent: s.attendance_30d_percent,
  avgTestPercent: s.avg_quiz_percent,
  lessonsCompleted: s.lessons_completed,
  parentsCount: s.parents_count,
  assignmentsHandedIn: s.assignments_handed_in,
  ...(s.class ? { class: s.class } : {}),
});

/** Fields of POST/PUT /teacher/classes/{class}/students[/{student}]. Empty values go as null. */
export interface StudentFormInput {
  name: string;
  roll_no: string | null;
  email: string | null;
  phone: string | null;
  gender: 'male' | 'female' | 'other' | null;
  /** YYYY-MM-DD, before today. */
  dob: string | null;
  /** Optional; at least 6 characters. On edit, null keeps the current password. */
  password: string | null;
}

export type StudentAccountStatus = 'active' | 'on_hold' | 'blocked';

/** The roster row the roster endpoints answer with. */
export interface RosterStudentRow {
  id: number;
  name: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  gender: string | null;
  dob: string | null;
  avatar: string | null;
  status: string;
  roll_no: string | null;
}

export const TeacherApi = {
  home: async (signal?: AbortSignal): Promise<TeacherHome> => {
    const d = await api.getData<RawHome>('/teacher/home', { signal });
    return {
      teacher: d.teacher,
      stats: {
        classes: d.stats.classes_count,
        students: d.stats.students_count,
        pending: d.stats.pending_grading,
        assignmentsActive: d.stats.assignments_active,
        quizzesPublished: d.stats.quizzes_published,
        attendanceToday: d.stats.attendance_today,
        attendanceTodayPercent: d.stats.attendance_today_percent ?? 0,
      },
      // home `classes` carry only `label` ("Grade 9 - A"); derive grade/section from it.
      classes: d.classes.map(c => {
        const m = /(\d+)\s*-\s*([A-Za-z0-9]+)/.exec(c.label);
        const grade = m?.[1] ?? '';
        const section = m?.[2] ?? '';
        return {
          id: c.id,
          name: grade && section ? classLabel(grade, section) : c.label,
          grade,
          section,
          students: c.students_count,
        };
      }),
      recentSubmissions: d.recent_submissions.map(r => ({
        id: r.id,
        assignmentId: r.assignment_id ?? null,
        assignmentTitle: r.assignment_title,
        student: r.student,
        className: r.class,
        status: r.status,
        submittedAt: r.submitted_at,
        graded: r.graded,
      })),
    };
  },

  classes: async (signal?: AbortSignal): Promise<TeacherClassCard[]> => {
    const rows = await api.getData<RawClassRow[]>('/teacher/classes', { signal });
    return rows.map(mapClassCard);
  },

  klass: async (id: number, signal?: AbortSignal): Promise<TeacherClassDetail> => {
    // Today's attendance sheet supplies each student's mark; if it can't be read
    // the roster still loads, with everyone "not marked".
    const [d, sheet] = await Promise.all([
      api.getData<RawClassDetail>(`/teacher/classes/${id}`, { signal }),
      api
        .getData<RawAttendance>(`/teacher/classes/${id}/attendance`, { query: { date: localToday() }, signal })
        .catch(() => null),
    ]);
    const marks = new Map((sheet?.records ?? []).map(r => [r.student_id, r.status]));
    const c = d.class;
    return {
      klass: {
        id: c.id,
        name: classLabel(c.grade, c.section),
        grade: c.grade,
        section: c.section,
        students: d.stats.students,
        academicYear: c.academic_year ?? null,
      },
      students: (c.students ?? []).map(s => {
        const mark = marks.get(s.id) ?? null;
        return {
          id: s.id,
          name: s.name,
          roll: s.pivot?.roll_no ?? '',
          avatar: s.avatar,
          present: mark === null ? null : mark === 'present',
          attendanceStatus: mark,
          status: s.status,
        };
      }),
      subjects: (c.subjects ?? []).map(s => ({ id: s.id, name: s.name, color: s.color })),
      summary: {
        students: d.stats.students,
        subjects: d.stats.subjects,
        attendancePercent: d.stats.attendance_percent,
        assignmentsCount: d.stats.assignments_count,
      },
      assignments: (d.assignments ?? []).map(a => ({ id: a.id, title: a.title, dueDate: a.due_date, maxMarks: a.max_marks })),
      recentScores: (d.recent_scores ?? []).map(r => ({
        student: r.student,
        score: r.score,
        total: r.total,
        percent: r.percent,
        submittedAt: r.submitted_at,
      })),
    };
  },

  // GET /teacher/students/{id} (not in legacy's API): the legacy web "student" page.
  student: async (id: number, signal?: AbortSignal): Promise<TeacherStudentProfile> => {
    const d = await api.getData<RawStudentProfile>(`/teacher/students/${id}`, { signal });
    const s = d.student;
    return {
      student: {
        id: s.id,
        name: s.name,
        avatar: s.avatar,
        email: s.email,
        phone: s.phone,
        grade: s.grade,
        gender: s.gender,
        dob: s.dob ? s.dob.slice(0, 10) : null,
        status: s.status,
        school: s.school?.name ?? null,
        lastLoginAt: s.last_login_at,
      },
      stats: {
        attendancePercent: d.stats.attendance_percent,
        attendancePresent: d.stats.attendance_present,
        attendanceTotal: d.stats.attendance_total,
        avgQuizPercent: d.stats.avg_quiz_percent,
        quizzesAttempted: d.stats.quizzes_attempted,
        lessonsStarted: d.stats.lessons_started,
        lessonsCompleted: d.stats.lessons_completed,
        pendingAssignments: d.stats.pending_assignments,
      },
      overallAvg: d.overall_avg,
      subjects: d.subjects.map(r => ({
        id: r.subject_id,
        name: r.subject,
        icon: r.icon,
        color: r.color,
        attempts: r.attempts,
        avgPercent: r.avg_percent,
        highest: r.highest,
        rating: r.rating,
      })),
      recentLessons: d.recent_lessons.map(l => ({
        title: l.title,
        subject: l.subject,
        status: l.status,
        progress: l.progress,
        lastViewedAt: l.last_viewed_at,
      })),
      recentQuizzes: d.recent_quizzes.map(q => ({
        title: q.title,
        subject: q.subject,
        score: q.score,
        total: q.total,
        percent: q.percent,
        submittedAt: q.submitted_at,
      })),
      attendance: {
        monthLabel: d.attendance.month_label,
        present: d.attendance.totals.present,
        absent: d.attendance.totals.absent,
        late: d.attendance.totals.late,
        excused: d.attendance.totals.excused,
        percent: d.attendance.totals.percent,
      },
      aiActivity: d.ai_activity.map(a => ({
        id: a.id,
        title: a.title,
        mode: a.mode,
        messagesCount: a.messages_count,
        lastAt: a.last_at,
      })),
      parents: d.parents,
    };
  },

  attendance: async (classId: number, date: string, signal?: AbortSignal): Promise<TeacherAttendance> => {
    const d = await api.getData<RawAttendance>(`/teacher/classes/${classId}/attendance`, {
      query: { date },
      signal,
    });
    return {
      classId: d.class.id,
      date: d.date,
      records: d.records.map(r => ({
        studentId: r.student_id,
        name: r.name,
        roll: r.roll_no,
        // backend `status` is null when unmarked, else 'present'|'absent'|'late'.
        present: r.status === null ? null : r.status === 'present',
        status: r.status,
      })),
    };
  },

  saveAttendance: (
    classId: number,
    date: string,
    records: Record<string, AttendanceStatus>,
  ): Promise<{ saved: number }> =>
    api.post<{ saved: number }>(`/teacher/classes/${classId}/attendance`, { date, records }).then(r => r.data),

  assignments: async (signal?: AbortSignal): Promise<TeacherAssignmentCard[]> => {
    const rows = await api.getData<RawAssignment[]>('/teacher/assignments', { signal });
    return rows.map(a => ({
      id: a.id,
      title: a.title,
      className: a.class,
      subject: a.subject,
      dueDate: a.due_date,
      maxMarks: a.max_marks,
      submissionsCount: a.submissions_count,
      published: a.is_published,
    }));
  },

  // GET /teacher/assignments/{id}: `{ assignment (with klass, subject, submissions), roster }`.
  // The roster covers every enrolled student (submission_id null = not submitted);
  // it is merged here with the submission rows for note / file / feedback.
  assignment: async (id: number, signal?: AbortSignal): Promise<TeacherAssignmentDetail> => {
    const d = await api.getData<RawAssignmentDetail>(`/teacher/assignments/${id}`, { signal });
    const a = d.assignment;
    const subs = new Map(a.submissions.map(s => [s.id, s]));
    return {
      id: a.id,
      title: a.title,
      description: a.description,
      attachmentUrl: a.attachment_url,
      dueDate: a.due_date,
      maxMarks: a.max_marks,
      published: a.is_published,
      className: classLabel(a.klass.grade, a.klass.section),
      subject: a.subject?.name ?? null,
      roster: d.roster.map(r => {
        const sub = r.submission_id != null ? subs.get(r.submission_id) : undefined;
        return {
          studentId: r.student_id,
          name: r.name,
          submissionId: r.submission_id,
          status: r.status,
          score: r.score,
          feedback: sub?.feedback ?? null,
          note: sub?.note ?? null,
          fileUrl: sub?.file_url ?? null,
          submittedAt: r.submitted_at,
          graded: r.graded,
        };
      }),
    };
  },

  // Backend returns just `{ id }` on create — surface it as `{ id }`.
  createAssignment: (body: CreateAssignmentInput): Promise<{ id: number }> =>
    api.post<{ id: number }>('/teacher/assignments', body).then(r => r.data),

  gradeSubmission: (
    submissionId: number,
    body: { score: number; feedback?: string },
  ): Promise<{ id: number; score: number; status: string; graded_at: string }> =>
    api
      .post<{ id: number; score: number; status: string; graded_at: string }>(
        `/teacher/submissions/${submissionId}/grade`,
        body,
      )
      .then(r => r.data),

  quizzes: async (signal?: AbortSignal): Promise<TeacherQuizCard[]> => {
    const rows = await api.getData<RawQuiz[]>('/teacher/tests', { signal });
    return rows.map(q => ({
      id: q.id,
      title: q.title,
      subject: q.subject,
      chapter: q.chapter,
      durationMin: q.duration_min,
      totalMarks: q.total_marks,
      questionsCount: q.questions_count,
      attemptsCount: q.attempts_count,
      published: q.is_published,
    }));
  },

  quizAnalytics: async (quizId: number, signal?: AbortSignal): Promise<TeacherQuizAnalytics> => {
    const d = await api.getData<RawQuizAnalytics>(`/teacher/tests/${quizId}/analytics`, { signal });
    return {
      quiz: {
        id: d.quiz.id,
        title: d.quiz.title,
        subject: d.quiz.subject?.name ?? null,
        chapter: d.quiz.chapter?.title ?? null,
        passMarks: d.quiz.pass_marks ?? 0,
        totalMarks: d.quiz.total_marks ?? 0,
      },
      stats: {
        attempts: d.stats.attempts,
        avgPercent: d.stats.avg_percent,
        passRate: d.stats.pass_rate,
        highest: d.stats.highest,
        lowest: d.stats.lowest,
      },
      attempts: d.attempts.map(a => ({
        id: a.id,
        student: a.student,
        score: a.score,
        total: a.total,
        percent: a.percent,
        // Same rule as the API's pass rate: score >= the quiz's pass marks.
        passed: a.score >= (d.quiz.pass_marks ?? 0),
        submittedAt: a.submitted_at,
      })),
    };
  },

  liveClasses: async (signal?: AbortSignal): Promise<TeacherLiveClassCard[]> => {
    const rows = await api.getData<RawLiveClass[]>('/teacher/live-classes', { signal });
    return rows.map(mapLiveClass);
  },

  liveClass: async (
    id: number,
    signal?: AbortSignal,
  ): Promise<TeacherLiveClassCard & { attendees: { userId: number; name: string | null; joinedAt: string | null; leftAt: string | null }[] }> => {
    const d = await api.getData<RawLiveClass>(`/teacher/live-classes/${id}`, { signal });
    return {
      ...mapLiveClass(d),
      attendees: (d.attendees ?? []).map(a => ({
        userId: a.user_id,
        name: a.name,
        joinedAt: a.joined_at,
        leftAt: a.left_at,
      })),
    };
  },

  liveScopes: (signal?: AbortSignal) =>
    api.getData<TeacherLiveScopes>('/teacher/live-classes/scopes', { signal }),

  scheduleLiveClass: async (body: ScheduleLiveClassInput): Promise<TeacherLiveClassCard> => {
    const d = (await api.post<RawLiveClass>('/teacher/live-classes', body)).data;
    return mapLiveClass(d);
  },

  cancelLiveClass: async (id: number): Promise<TeacherLiveClassCard> => {
    const d = (await api.post<RawLiveClass>(`/teacher/live-classes/${id}/cancel`)).data;
    return mapLiveClass(d);
  },

  // ── Teacher panel insights (not in legacy's API, 2026-11-29) ──

  overview: async (signal?: AbortSignal): Promise<TeacherClassOverview[]> => {
    const rows = await api.getData<RawOverview[]>('/teacher/overview', { signal });
    return rows.map(c => ({
      id: c.id,
      label: c.label,
      studentsCount: c.students_count,
      markedToday: c.marked_today ?? false,
      attendance30dPercent: c.attendance_30d_percent ?? null,
      avgTestPercent: c.avg_quiz_percent ?? null,
      openAssignments: c.open_assignments ?? 0,
      pendingGrading: c.pending_grading ?? 0,
    }));
  },

  students: async (signal?: AbortSignal): Promise<TeacherStudentStanding[]> =>
    (await api.getData<RawStanding[]>('/teacher/students', { signal })).map(mapStanding),

  classInsights: async (classId: number, signal?: AbortSignal): Promise<TeacherClassInsights> => {
    const d = await api.getData<RawInsights>(`/teacher/classes/${classId}/insights`, { signal });
    return {
      attendance14d: d.attendance_14d,
      attendance14dPercent: d.attendance_14d_percent,
      avgTestPercent: d.avg_quiz_percent,
      students: d.students.map(mapStanding),
      subjects: d.subjects.map(s => ({
        id: s.id,
        name: s.name,
        color: s.color,
        teacher: s.teacher?.name ?? null,
        testAttempts: s.quiz_attempts,
        avgTestPercent: s.avg_quiz_percent,
      })),
      assignments: {
        published: d.assignments.published,
        overdue: d.assignments.overdue,
        submissionPercent: d.assignments.submission_percent,
        recent: d.assignments.recent.map(a => ({
          id: a.id,
          title: a.title,
          subject: a.subject,
          dueDate: a.due_date,
          published: a.is_published,
          submitted: a.submitted,
          graded: a.graded,
        })),
      },
    };
  },

  /** GET /teacher/submissions: the grading queue, 20 a page (pending oldest first, graded newest first). */
  submissions: async (status: 'pending' | 'graded', page: number, signal?: AbortSignal): Promise<TeacherQueuePage> => {
    const { data, meta } = await api.get<RawQueueItem[]>('/teacher/submissions', { query: { status, page }, signal });
    return {
      items: data.map(r => ({
        id: r.id,
        score: r.score,
        feedback: r.feedback,
        note: r.note,
        fileUrl: r.file_url,
        submittedAt: r.submitted_at,
        graded: r.graded_at != null,
        late: r.late,
        assignment: {
          id: r.assignment.id,
          title: r.assignment.title,
          subject: r.assignment.subject,
          maxMarks: r.assignment.max_marks ?? 100,
          className: r.assignment.class,
        },
        student: r.student,
      })),
      page: meta?.current_page ?? page,
      lastPage: meta?.last_page ?? page,
      pending: Number(meta?.pending ?? 0),
      graded: Number(meta?.graded ?? 0),
    };
  },

  // ── Class roster management (not in legacy's API; ports of the web TeacherController) ──

  /** POST /teacher/classes/{class}/students: adds a new student account to the class. */
  addStudent: async (classId: number, input: StudentFormInput): Promise<RosterStudentRow> =>
    (await api.post<RosterStudentRow>(`/teacher/classes/${classId}/students`, input)).data,

  /** PUT /teacher/classes/{class}/students/{student}: edits the student's details and roll number. */
  updateStudent: async (classId: number, studentId: number, input: StudentFormInput): Promise<RosterStudentRow> =>
    (await api.put<RosterStudentRow>(`/teacher/classes/${classId}/students/${studentId}`, input)).data,

  /** PATCH .../status: 'active' | 'on_hold' (sign-in paused) | 'blocked' (access denied). */
  setStudentStatus: async (classId: number, studentId: number, status: StudentAccountStatus): Promise<RosterStudentRow> =>
    (await api.patch<RosterStudentRow>(`/teacher/classes/${classId}/students/${studentId}/status`, { status })).data,

  /**
   * not in legacy (2026-12-06): POST /users/{user}/password-reset for a student of the teacher's class or
   * their linked parent: `link` emails a reset link (422 when the account has no email); `set` gives a
   * temporary password they must change at sign-in. Either way they are signed out everywhere.
   */
  resetPassword: async (userId: number, body: { method: 'link' } | { method: 'set'; password: string }) =>
    (await api.post<{ method: 'link' | 'set'; must_change_password: boolean }>(`/users/${userId}/password-reset`, body)).data,

  // ── Study notes (not in legacy, 2026-12-06: the teacher's side of /notes in the app) ──

  /** GET /notes: the teacher's own notes, newest first (20 a page). */
  notes: async (signal?: AbortSignal): Promise<TeacherNote[]> => {
    const all: TeacherNote[] = [];
    // shortcut: at most 5 pages (100 notes) in one list, add paging if a teacher has more.
    for (let page = 1; page <= 5; page++) {
      const r = await api.get<TeacherNote[]>('/notes', { query: { page }, signal });
      all.push(...r.data);
      if (page >= Number(r.meta?.last_page ?? 1)) break;
    }
    return all;
  },
  /** GET /notes/options: the classes the teacher teaches, with their subjects and chapters. */
  noteOptions: (signal?: AbortSignal) => api.getData<TeacherNoteOption[]>('/notes/options', { signal }),
  /** POST /notes (multipart): class_id, title (max 160), optional subject_id and description (max 5000), and `file`. */
  createNote: (input: { class_id: number; subject_id?: number | null; title: string; description?: string }, file: PickedFile) => {
    const form = new FormData();
    form.append('class_id', String(input.class_id));
    if (input.subject_id != null) form.append('subject_id', String(input.subject_id));
    form.append('title', input.title);
    if (input.description) form.append('description', input.description);
    form.append('file', file as unknown as Blob);
    return api.post<TeacherNote>('/notes', form).then(r => r.data);
  },
  /** DELETE /notes/{id}. */
  deleteNote: async (id: number): Promise<true> => {
    await api.del<null>(`/notes/${id}`);
    return true;
  },

  /** DELETE .../{student}: permanently deletes the student's whole account (as the web app does). */
  removeStudent: async (classId: number, studentId: number): Promise<void> => {
    await api.del<null>(`/teacher/classes/${classId}/students/${studentId}`);
  },
};

const mapLiveClass = (lc: RawLiveClass): TeacherLiveClassCard => ({
  id: lc.id,
  title: lc.title,
  description: lc.description,
  scheduledAt: lc.scheduled_at,
  durationMin: lc.duration_min,
  provider: lc.provider,
  meetingUrl: lc.meeting_url,
  status: lc.status,
  liveStatus: lc.live_status,
  classId: lc.class_id,
  syllabusId: lc.syllabus_id,
  subjectId: lc.subject_id,
  className: lc.class ?? null,
  subjectName: lc.subject ?? null,
  hostName: lc.host_name ?? null,
  audienceLabel: lc.audience?.label ?? null,
  attendeesCount: lc.attendees_count ?? 0,
});

/** Local calendar date as YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
