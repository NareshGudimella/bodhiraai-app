import { api } from '../client';
import type { ApiResult } from '../client';
import type { ApiMeta, BranchRef, LessonPlayback } from '../types';

// ─────────────────────────────────────────────────────────────────────────────
// Response shapes of /api/v1/admin/* (School Admin), checked against the Node
// API: bodhiraai-api/src/admin/admin.controller.ts (port of the legacy
// AdminApiController), school-web.controller.ts (parent links, curricula) and
// admin-content.service.ts (content library).
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiAdminHome {
  admin: { name: string; school: string | null; school_code: string | null };
  stats: {
    students: number;
    teachers: number;
    parents: number;
    classes: number;
    subjects: number;
    attendance_percent: number;
    active_assignments: number;
  };
  recent_signups: Array<{
    id: number;
    name: string;
    role: string | null;
    role_label: string | null;
    created_at: string;
  }>;
  recent_attempts: Array<{
    student: string | null;
    quiz: string | null;
    subject: string | null;
    score: number;
    total: number;
    percent: number;
    submitted_at: string | null;
  }>;
}

/** `role` filter of `GET /admin/users` (`in:` every role the API knows). */
export type AdminUserRole = 'student' | 'teacher' | 'parent' | 'admin' | 'branch_manager' | 'super_admin' | 'content_manager' | 'cms_manager' | 'sales' | 'accounts' | 'seo';

export interface ApiAdminUser {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  grade: string | null;
  status: string;
  /** Signed file link (expires in ~30 min), or null. */
  avatar?: string | null;
  branch_id?: number | null;
  branch?: BranchRef | null;
  // (2026-11-29) sign-in, join date and the role's details (user-row-details.ts).
  last_login_at?: string | null;
  created_at?: string | null;
  /** Students: their classes. */
  classes?: Array<{ id: number; slug: string | null; label: string; academic_year: string | null }>;
  parents_count?: number;
  lessons_completed?: number;
  quiz_attempts?: number;
  avg_quiz_percent?: number | null;
  /** Teachers: classes and subjects taught. */
  classes_count?: number;
  subjects_count?: number;
  /** Parents: their children. */
  children?: Array<{ id: number; name: string }>;
}

/** One branch of `GET /admin/branches` (institution admin only). */
export interface ApiAdminBranch extends BranchRef {
  status: 'active' | 'inactive';
  // (2026-11-29) the list's counts and managers.
  address?: string | null;
  city?: string | null;
  state?: string | null;
  users_count?: number;
  classes_count?: number;
  students_count?: number;
  teachers_count?: number;
  parents_count?: number;
  managers?: Array<{ id: number; name: string; email: string | null; status: string; last_login_at: string | null; branch_id: number }>;
}

/** `GET /admin/branches`. */
export interface ApiAdminBranches {
  max_branches: number;
  branches: ApiAdminBranch[];
  /** (2026-11-29) people and classes in no branch. */
  unassigned?: { users: number; classes: number };
}

/** `GET /admin/users/seats`: seats used vs the caps the Super Admin set; null without a school. */
export interface ApiAdminSeats {
  teachers_used: number;
  teachers_max: number;
  students_used: number;
  students_max: number;
}

/** `GET /admin/users` is paginated — the rows live in `data`, paging in `meta`. */
export interface ApiAdminUsersPage {
  users: ApiAdminUser[];
  meta: ApiMeta | null;
}

export interface ApiAdminUsersQuery {
  role?: AdminUserRole;
  /** Institution admin only: filter by branch (numeric id). */
  branch_id?: number;
  q?: string;
  per_page?: number;
  page?: number;
  // (2026-11-29) list filters of the people pages.
  status?: 'active' | 'inactive';
  activity?: 'active_7d' | 'inactive_30d' | 'never';
  sort?: 'name' | 'newest' | 'last_active';
  /** A class id, or `none` (students in no class). */
  class_id?: number | 'none';
  /** `none`: students with no parent / parents with no child linked. */
  link?: 'none';
  /** Students in a class of this academic year, e.g. `2026-27`. */
  academic_year?: string;
}

/** (2026-11-29) `GET /admin/users/:id/insights` (user-insights.ts): one key per role. */
export interface ApiAdminUserInsights {
  last_login_at: string | null;
  created_at: string | null;
  student?: {
    classes: Array<{ id: number; slug: string | null; label: string; subjects: number; class_teacher: string | null }>;
    lessons: { completed: number; in_progress: number; watch_minutes: number };
    quizzes: { attempts: number; avg_percent: number | null; best_percent: number | null; pass_percent: number };
    recent_attempts: Array<{ id: number; quiz: string | null; subject: string | null; percent: number; passed: boolean; submitted_at: string | null }>;
    attendance_30d: { percent: number; present: number; late: number; absent: number; excused: number; marked: number };
    assignments: { assigned: number; submitted: number; graded: number; missing: number; late: number; avg_score_percent: number | null };
    ai_tutor: { sessions: number; questions_30d: number };
  };
  teacher?: {
    classes: Array<{ id: number; slug: string | null; label: string; is_class_teacher: boolean; students: number; subjects: number }>;
    students: number;
    assignments: { created: number; published: number; submissions: number; pending: number };
    quizzes_created: number;
    live_classes: { upcoming: number; held: number };
  };
  parent?: {
    children: Array<{
      id: number;
      name: string;
      grade: string | null;
      status: string;
      relation: string | null;
      last_login_at: string | null;
      avg_quiz_percent: number | null;
      lessons_completed: number;
      attendance_30d_percent: number;
    }>;
    recent_attempts: Array<{ id: number; child: string; quiz: string | null; percent: number; passed: boolean; submitted_at: string | null }>;
  };
}

/** Roles an admin can create. `branch_manager` is for the institution admin only and needs `branch_id`. */
export type ManagedUserRole = 'student' | 'teacher' | 'parent' | 'branch_manager';

/**
 * `POST /admin/users`. Rules: name required (max 120); email/phone/username
 * nullable + unique; role required; password required (min 6); grade max 10
 * (only stored for students); dob a date (YYYY-MM-DD). Students without a
 * username get one generated server-side.
 */
export interface CreateUserInput {
  name: string;
  email?: string;
  phone?: string;
  username?: string;
  role: ManagedUserRole;
  gender?: string;
  grade?: string;
  dob?: string;
  /** Blank with `invite: true` (students, teachers, parents): the API emails / WhatsApps an invite instead. */
  password?: string;
  /** not in legacy (2026-12-06): invite the user to set their own password. */
  invite?: boolean;
  /** Numeric branch id. Required for `branch_manager`; a branch manager's own users are placed in its branch by the API. */
  branch_id?: number | null;
}

/**
 * `PATCH /admin/users/:id`. Same rules, but `name` and `role` are still required
 * (the API validates the full set), the password is optional (blank keeps it),
 * and `username` is validated but never changed on update.
 */
export type UpdateUserInput = Omit<CreateUserInput, 'password' | 'username' | 'invite'> & { password?: string };

/** `GET /admin/users/:id` (one user for the edit form). */
export interface ApiAdminUserDetail {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  username: string | null;
  role: string | null;
  gender: string | null;
  grade: string | null;
  dob: string | null;
  status: string;
  branch_id?: number | null;
  branch?: BranchRef | null;
}

/** `GET /admin/classes/:id/options`: what can still be added to a class. */
export interface ApiAdminClassOptions {
  available_students: Array<{ id: number; name: string; grade: string | null }>;
  available_subjects: Array<{ id: number; name: string; grade: string | null }>;
  teachers: Array<{ id: number; name: string }>;
}

export interface ApiAdminClass {
  id: number;
  label: string;
  grade: string;
  section: string;
  academic_year: string | null;
  class_teacher: string | null;
  branch_id?: number | null;
  branch?: BranchRef | null;
  students_count: number;
  subjects_count: number;
  // (2026-11-29) the list's overview (academics-insights.ts classesOverview).
  attendance_30d_percent?: number | null;
  marked_today?: boolean;
  avg_quiz_percent?: number | null;
  open_assignments?: number;
  pending_grading?: number;
  subjects_without_teacher?: number;
}

/** (2026-11-29) `GET /admin/classes/:id/insights` (academics-insights.ts classInsights). */
export interface ApiAdminClassInsights {
  attendance_14d: Array<{ date: string; marked: number; percent: number | null }>;
  attendance_14d_percent: number | null;
  avg_quiz_percent: number | null;
  students: Array<{
    id: number;
    name: string;
    status: string;
    roll_no: string | null;
    last_login_at: string | null;
    attendance_30d_percent: number | null;
    avg_quiz_percent: number | null;
    quiz_attempts: number;
    lessons_completed: number;
    parents_count: number;
    assignments_handed_in: number;
  }>;
  subjects: Array<{
    id: number;
    name: string;
    icon: string | null;
    color: string | null;
    teacher: { id: number; name: string | null } | null;
    chapters: number;
    lessons: number;
    quizzes: number;
    avg_quiz_percent: number | null;
    quiz_attempts: number;
  }>;
  assignments: {
    published: number;
    overdue: number;
    submission_percent: number | null;
    recent: Array<{ id: number; title: string; subject: string | null; due_date: string | null; is_published: boolean; max_marks: number | null; submitted: number; graded: number }>;
  };
}

export interface ApiAdminClassDetail {
  class: {
    id: number;
    label: string;
    grade: string;
    section: string;
    academic_year: string | null;
    class_teacher: string | null;
  };
  students: Array<{ id: number; name: string; roll_no: string | null; grade?: string | null; avatar?: string | null }>;
  subjects: Array<{ id: number; name: string; teacher_id: number | null; icon?: string | null; grade?: string | null }>;
}

export interface CreateClassInput {
  grade: string;
  section: string;
  academic_year?: string;
  class_teacher_id?: number;
  /** Numeric branch id; a branch manager's classes are placed in its branch by the API. */
  branch_id?: number | null;
}

export interface ApiAdminSubject {
  id: number;
  name: string;
  slug: string;
  grade: string | null;
  icon: string | null;
  color: string | null;
  is_active: boolean;
  description?: string | null;
  chapters_count: number;
  // (2026-11-29) overview and origin, for the per-board view.
  lessons_count?: number;
  quizzes_count?: number;
  classes_count?: number;
  teachers?: string[];
  avg_quiz_percent?: number | null;
  source?: 'curriculum' | 'school';
  board?: string | null;
  syllabus?: { id: number; name: string } | null;
}

/** (2026-11-29) `GET /admin/school` (institution admin only). Only the contact fields can change. */
export interface ApiAdminSchool {
  id: number;
  name: string;
  code: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  plan: string | null;
  status: string | null;
  plan_expires_at: string | null;
  max_students: number | null;
  max_teachers: number | null;
  max_branches: number | null;
  ai_daily_token_limit: number | null;
}

/** `PATCH /admin/school`: each nullable; email max 160, phone max 20, address max 255, the rest max 80. */
export type UpdateSchoolInput = Partial<Record<'email' | 'phone' | 'address' | 'city' | 'state' | 'country', string | null>>;

/** (2026-11-29) one row of `payments` as `GET /admin/billing` returns it. */
export interface ApiAdminPayment {
  id: number;
  gateway: string;
  plan: string;
  amount_paise: number;
  currency: string;
  status: string;
  period_start: string | null;
  period_end: string | null;
  created_at: string | null;
}

/** (2026-11-29) `GET /admin/billing` (institution admin only): the plan, the last 20 payments and the monthly price per plan (₹). */
export interface ApiAdminBilling {
  school: Pick<ApiAdminSchool, 'name' | 'code' | 'plan' | 'status' | 'plan_expires_at' | 'max_students' | 'max_teachers' | 'ai_daily_token_limit'> | null;
  payments: ApiAdminPayment[];
  pricing: Record<string, number>;
  gateway: string;
  configured: boolean;
  students_used: number;
}

/**
 * Subjects are read-only for a School Admin: they come from the Super Admin's
 * curricula, and `POST/PATCH/DELETE /admin/subjects` answer 403
 * "Subjects come from the Super Admin's curricula." The app has no write calls.
 */

/** `GET /admin/content`: one lesson of the content library. */
export interface ApiAdminContentLesson {
  id: number;
  title: string;
  type: string;
  duration_sec: number | null;
  /** How to play it: fetch `GET /lessons/:id/playback` unless null (no video). */
  playback: LessonPlayback;
  /** Signed file link, or null. */
  thumbnail: string | null;
}

export interface ApiAdminContentSubject {
  id: number;
  name: string;
  grade: string | null;
  chapters: Array<{ id: number; title: string; lessons: ApiAdminContentLesson[] }>;
}

/**
 * `GET /admin/content`: published chapters and lessons the school may watch,
 * grouped by curriculum (syllabus). The group with `id: null` holds the
 * school's own subjects and is named after the school.
 */
export interface ApiAdminContent {
  syllabi: Array<{ id: number | null; name: string; subjects: ApiAdminContentSubject[] }>;
}

/** A linked parent (on a student) or child (on a parent): the user row plus the pivot. */
export interface ApiAdminLinkedUser {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  grade: string | null;
  role: string | null;
  pivot: { relation: string | null };
}

/**
 * `GET /admin/users/:id/links`. On a parent, `links` are their children and
 * `linkable` the school's other students (`grade`); on a student, `links` are
 * their parents and `linkable` the school's other parents (`phone`). Other
 * roles get two empty lists.
 */
export interface ApiAdminUserLinks {
  links: ApiAdminLinkedUser[];
  linkable: Array<{ id: number; name: string; grade?: string | null; phone?: string | null }>;
}

/** `POST /admin/users/:id/links`: `student_id` when the user is a parent, else `parent_id`. */
export type LinkUserInput =
  | { student_id: number; relation?: string }
  | { parent_id: number; relation?: string };

/** One curriculum of `GET /admin/syllabi` (a `syllabi` row). */
export interface ApiAdminSyllabus {
  id: number;
  board: string;
  grade: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  /** Platform subjects in it. */
  subjects_count: number;
}

/** `GET /admin/syllabi`: active curricula and the ones the school opted into. */
export interface ApiAdminSyllabi {
  school: { id: number; name: string };
  syllabi: ApiAdminSyllabus[];
  opted_ids: number[];
}

/** not in legacy (2026-12-06): one institution invoice of `GET /admin/billing/invoices` (newest first, at most 100). */
export interface ApiAdminInvoice {
  id: number;
  number: string;
  plan_name: string | null;
  cycle: string | null;
  total_paise: number;
  currency: string;
  status: string;
  issued_at: string | null;
  paid_at: string | null;
}

/** not in legacy (2026-12-06): one report of `GET /admin/reports` (it opens on the website). */
export interface ApiAdminReport {
  key: string;
  title: string;
  description: string | null;
}

/** not in legacy (2026-12-06): `GET /admin/branding` (institution admin only); edited on the website. */
export interface ApiAdminBranding {
  enabled: boolean;
  name: string;
  logo: string | null;
  colours: 'logo' | 'custom';
  theme: Record<string, string>;
}

/** not in legacy (2026-12-06): what `POST /admin/users` (with an invite) and `POST /admin/users/:id/invite` return. */
export interface ApiAdminInvite {
  url: string;
  expires_at: string;
  sent: { email: boolean; whatsapp: boolean };
}

export interface ApiAdminAnalytics {
  classes: Array<{
    id: number;
    label: string;
    students: number;
    attendance_percent: number;
    avg_quiz_percent: number;
  }>;
  attendance_trend: Array<{ date: string; percent: number }>;
  totals: {
    lessons_completed: number;
    quiz_attempts: number;
    avg_quiz_percent: number;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// API
// ─────────────────────────────────────────────────────────────────────────────

export const AdminApi = {
  // ── Dashboard ─────────────────────────────────────────────────────────────
  home: (signal?: AbortSignal) => api.getData<ApiAdminHome>('/admin/home', { signal }),

  // ── Users ───────────────────────────────────────────────────────────────────
  /** Paginated; returns rows + paging meta together. */
  users: (query: ApiAdminUsersQuery = {}, signal?: AbortSignal): Promise<ApiAdminUsersPage> =>
    api
      .get<ApiAdminUser[]>('/admin/users', { query: { ...query }, signal })
      .then((r: ApiResult<ApiAdminUser[]>) => ({ users: r.data, meta: r.meta })),
  /** New: one user for the edit form (the list rows lack gender, dob, username). */
  user: (id: number, signal?: AbortSignal) =>
    api.getData<ApiAdminUserDetail>(`/admin/users/${id}`, { signal }),
  createUser: (body: CreateUserInput) =>
    api.post<{ id: number; invite?: ApiAdminInvite | null }>('/admin/users', body).then(r => r.data),
  /** not in legacy (2026-12-06): a new invite for a user still `invited` (the old link stops working); 422 `not_invited` otherwise. */
  resendInvite: (id: number) => api.post<ApiAdminInvite>(`/admin/users/${id}/invite`).then(r => r.data),
  updateUser: (id: number, body: UpdateUserInput) =>
    api.patch<{ id: number }>(`/admin/users/${id}`, body).then(r => r.data),
  toggleUser: (id: number) =>
    api.post<{ status: string }>(`/admin/users/${id}/toggle`).then(r => r.data),
  /** (2026-11-29) one account's summary for its profile page. */
  userInsights: (id: number, signal?: AbortSignal) =>
    api.getData<ApiAdminUserInsights>(`/admin/users/${id}/insights`, { signal }),
  /** The institution's branches (institution admin only; a branch manager gets 403). */
  branches: (signal?: AbortSignal) => api.getData<ApiAdminBranches>('/admin/branches', { signal }),
  /** Seat usage for the create form (null when the admin has no school). */
  seats: (signal?: AbortSignal) => api.getData<ApiAdminSeats | null>('/admin/users/seats', { signal }),

  // ── Parent ↔ child links ────────────────────────────────────────────────────
  links: (userId: number, signal?: AbortSignal) =>
    api.getData<ApiAdminUserLinks>(`/admin/users/${userId}/links`, { signal }),
  link: (userId: number, body: LinkUserInput) => api.post<null>(`/admin/users/${userId}/links`, body),
  unlink: (userId: number, otherId: number) => api.del<null>(`/admin/users/${userId}/links/${otherId}`),

  // ── Classes ─────────────────────────────────────────────────────────────────
  classes: (signal?: AbortSignal) => api.getData<ApiAdminClass[]>('/admin/classes', { signal }),
  class: (id: number, signal?: AbortSignal) =>
    api.getData<ApiAdminClassDetail>(`/admin/classes/${id}`, { signal }),
  /** (2026-11-29) attendance, student standing, subjects and coursework. */
  classInsights: (id: number, signal?: AbortSignal) =>
    api.getData<ApiAdminClassInsights>(`/admin/classes/${id}/insights`, { signal }),
  classOptions: (id: number, signal?: AbortSignal) =>
    api.getData<ApiAdminClassOptions>(`/admin/classes/${id}/options`, { signal }),
  createClass: (body: CreateClassInput) =>
    api.post<{ id: number }>('/admin/classes', body).then(r => r.data),
  enrollStudent: (classId: number, body: { student_id: number; roll_no?: string }) =>
    api.post(`/admin/classes/${classId}/students`, body),
  unenrollStudent: (classId: number, studentId: number) =>
    api.del(`/admin/classes/${classId}/students/${studentId}`),
  linkSubject: (classId: number, body: { subject_id: number; teacher_id?: number }) =>
    api.post(`/admin/classes/${classId}/subjects`, body),
  unlinkSubject: (classId: number, subjectId: number) =>
    api.del(`/admin/classes/${classId}/subjects/${subjectId}`),

  // ── Subjects (read-only) and content ────────────────────────────────────────
  /** `withCurricula` (2026-11-29): also the subjects of the curricula the school uses. */
  subjects: (signal?: AbortSignal, withCurricula = false) =>
    api.getData<ApiAdminSubject[]>('/admin/subjects', { signal, ...(withCurricula ? { query: { include: 'curricula' } } : {}) }),
  content: (signal?: AbortSignal) => api.getData<ApiAdminContent>('/admin/content', { signal }),

  // ── Curricula (syllabus opt-in) ──────────────────────────────────────────────
  syllabi: (signal?: AbortSignal) => api.getData<ApiAdminSyllabi>('/admin/syllabi', { signal }),
  /** Subscribe or unsubscribe; `message` is the API's confirmation text. */
  toggleSyllabus: (id: number) =>
    api.post<{ subscribed: boolean }>(`/admin/syllabi/${id}/toggle`).then(r => ({ subscribed: r.data.subscribed, message: r.message })),

  // ── Institution, billing (2026-11-29; institution admin only) ────────────────
  school: (signal?: AbortSignal) => api.getData<ApiAdminSchool>('/admin/school', { signal }),
  updateSchool: (body: UpdateSchoolInput) => api.patch<null>('/admin/school', body),
  billing: (signal?: AbortSignal) => api.getData<ApiAdminBilling>('/admin/billing', { signal }),
  /** not in legacy (2026-12-06): the institution's invoices (PDF: downloadInvoice with the admin path). */
  invoices: (signal?: AbortSignal) => api.getData<ApiAdminInvoice[]>('/admin/billing/invoices', { signal }),
  /** not in legacy (2026-12-06): the white-label branding, read only in the app. */
  branding: (signal?: AbortSignal) => api.getData<ApiAdminBranding>('/admin/branding', { signal }),
  /** not in legacy (2026-12-06): the reports catalogue (institution admin and branch manager). */
  reports: (signal?: AbortSignal) => api.getData<ApiAdminReport[]>('/admin/reports', { signal }),

  // ── Analytics ────────────────────────────────────────────────────────────────
  analytics: (signal?: AbortSignal) =>
    api.getData<ApiAdminAnalytics>('/admin/analytics', { signal }),
};
