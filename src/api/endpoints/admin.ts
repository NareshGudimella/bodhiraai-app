import { api } from '../client';
import type { ApiResult } from '../client';
import type { ApiMeta, LessonPlayback } from '../types';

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
export type AdminUserRole = 'student' | 'teacher' | 'parent' | 'admin' | 'super_admin' | 'content_manager' | 'web_admin';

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
  q?: string;
  per_page?: number;
}

/** Roles an admin can create (`in:student,teacher,parent`). */
export type ManagedUserRole = 'student' | 'teacher' | 'parent';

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
  password: string;
}

/**
 * `PATCH /admin/users/:id`. Same rules, but `name` and `role` are still required
 * (the API validates the full set), the password is optional (blank keeps it),
 * and `username` is validated but never changed on update.
 */
export type UpdateUserInput = Omit<CreateUserInput, 'password' | 'username'> & { password?: string };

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
  students_count: number;
  subjects_count: number;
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
    api.post<{ id: number }>('/admin/users', body).then(r => r.data),
  updateUser: (id: number, body: UpdateUserInput) =>
    api.patch<{ id: number }>(`/admin/users/${id}`, body).then(r => r.data),
  toggleUser: (id: number) =>
    api.post<{ status: string }>(`/admin/users/${id}/toggle`).then(r => r.data),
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
  subjects: (signal?: AbortSignal) => api.getData<ApiAdminSubject[]>('/admin/subjects', { signal }),
  content: (signal?: AbortSignal) => api.getData<ApiAdminContent>('/admin/content', { signal }),

  // ── Curricula (syllabus opt-in) ──────────────────────────────────────────────
  syllabi: (signal?: AbortSignal) => api.getData<ApiAdminSyllabi>('/admin/syllabi', { signal }),
  /** Subscribe or unsubscribe; `message` is the API's confirmation text. */
  toggleSyllabus: (id: number) =>
    api.post<{ subscribed: boolean }>(`/admin/syllabi/${id}/toggle`).then(r => ({ subscribed: r.data.subscribed, message: r.message })),

  // ── Analytics ────────────────────────────────────────────────────────────────
  analytics: (signal?: AbortSignal) =>
    api.getData<ApiAdminAnalytics>('/admin/analytics', { signal }),
};
