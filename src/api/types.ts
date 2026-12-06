/**
 * Wire types for the Bodhira API (see api.md). These mirror the JSON the
 * backend returns — keep them faithful to the contract, not to the UI's
 * convenience shapes. UI-friendly models live in `src/types`.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Envelope
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  /** Present on the notifications list. */
  unread_count?: number;
  [key: string]: unknown;
}

export interface ApiSuccess<T> {
  success: true;
  message: string | null;
  data: T;
  meta?: ApiMeta;
}

export interface ApiFailure {
  success: false;
  message: string | null;
  /** Machine-readable hint, e.g. `otp_invalid`, `account_inactive`. */
  code?: string;
  /** Some endpoints (playback 409s) send the hint as `error` instead. */
  error?: string;
  /** Present on 422 — mirrors Laravel's validation bag. */
  errors?: Record<string, string[]>;
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

// ─────────────────────────────────────────────────────────────────────────────
// Identity
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Every role the API knows. `admin` is the Institution Admin and `branch_manager`
 * runs one branch of an institution; both use the app. `super_admin`,
 * `content_manager`, `cms_manager`, `sales`, `accounts` and `seo` are Bodhira staff: their tools
 * are the platform and the website, so the app refuses them (AuthContext).
 * (`web_admin` is retired: the API turned those users into content managers.)
 */
export type Role =
  | 'student' | 'teacher' | 'parent' | 'admin' | 'branch_manager'
  | 'super_admin' | 'content_manager' | 'cms_manager' | 'sales' | 'accounts' | 'seo';

/** A branch of an institution, as shown on a user or class. */
export interface BranchRef {
  id: number;
  public_id: string;
  name: string;
  code: string | null;
}

export interface School {
  id: number;
  name: string;
  code: string | null;
  logo: string | null;
  /** Hex brand colour the school's app theme is built from (e.g. "#2F4DA0"). */
  theme_color?: string | null;
  /** Branches the institution may have (> 1 means multi-branch). */
  max_branches?: number;
  /** not in legacy (2026-12-05): set while the institute's white-label branding is on. */
  branding?: {
    name?: string;
    /** Signed link to the school logo, or null. */
    logo?: string | null;
    /** not in legacy (2026-12-06): the institute's colours (bodhiraai-api src/common/branding.ts). */
    theme?: Record<'primary' | 'primary_dark' | 'primary_light' | 'brand' | 'brand_mid' | 'brand_lift' | 'accent' | 'on_brand', string> | null;
    login_url?: string | null;
  } | null;
}

/** Billing plan attached to a user (B2C students). */
export type PlanTier = 'free' | 'monthly' | 'yearly' | 'school';

export interface UserPlan {
  tier: PlanTier;
  /** ISO date the current cycle ends — drives the "days remaining" countdown. */
  expires_at: string | null;
}

/**
 * Whether this learner's performance is shared with school staff. School-mode
 * students are `school` (teachers see their progress); personal/B2C students who
 * opted to learn privately are `private` (hidden from teachers).
 */
export type Visibility = 'school' | 'private';

export interface ApiUser {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  role_label: string;
  avatar: string | null;
  grade: string | null;
  gender: string | null;
  dob: string | null;
  status: string;
  school: School | null;
  /** Set for a branch manager (and for users placed in a branch). */
  branch_id?: number | null;
  branch?: BranchRef | null;
  plan: UserPlan | null;
  visibility: Visibility;
  /** App language chosen on the account (`en`, `hi`, `te`). */
  locale?: string | null;
  email_verified: boolean;
  phone_verified: boolean;
  created_at: string;
  /** not in legacy (2026-12-05): a student added by the school who hasn't finished onboarding. */
  onboarding_required?: boolean;
  /** not in legacy (2026-12-05): staff set a temporary password; the app shows the change-password screen until it is changed. */
  must_change_password?: boolean;
  /** not in legacy (2026-12-06): the sign-up step still to do; null = finished (or any other account). */
  signup_step?: SignupStep | null;
}

/** not in legacy (2026-12-06): server-side steps of the stepped sign-up ('verify' never reaches a signed-in user). */
export type SignupStep = 'contact' | 'password' | 'profile' | 'details' | 'plan';

export interface AuthPayload {
  user: ApiUser;
  /** Null for a teacher/parent sign-up awaiting school approval. */
  token: string | null;
  token_type: 'Bearer';
  /** 2026-11-29: `token` is a 15-minute access token; this renews it (POST /auth/refresh). */
  refresh_token?: string;
  expires_in?: number;
  pending_approval?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Notifications
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiNotification {
  id: string; // UUID
  type: string;
  icon: string | null;
  title: string;
  body: string | null;
  meta: Record<string, unknown> | null;
  url: string | null;
  read_at: string | null;
  created_at: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Learning
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiSubject {
  id: number;
  name: string;
  icon: string | null;
  color: string | null;
  grade: string | null;
  chapters_count: number;
  /** From `GET /student/subjects` only: published lessons and how many are done. */
  completion?: ApiCompletion;
}

export interface ApiCompletion {
  lessons_total: number;
  lessons_completed: number;
  percent: number;
}

export interface ApiChapter {
  id: number;
  title: string;
  subject_id: number;
  sort_order?: number;
  lessons_count?: number;
  /** From `GET /student/subjects/:id`: this chapter's lessons the student completed. */
  completion?: ApiCompletion;
}

export interface ApiSubjectDetail {
  subject: ApiSubject;
  chapters: ApiChapter[];
}

export type LessonType = 'video' | 'text' | 'pdf' | 'quiz';

/**
 * How a lesson's video plays (security: not in legacy). `hls`: self-hosted
 * AES-128 HLS, fetch `GET /lessons/{id}/playback` for the URL; `url`:
 * `content_url` (a signed or external link) plays directly; `processing`: the
 * upload is still being transcoded (the playback request answers 409
 * `video_processing`, or `video_failed`); null: no video.
 */
export type LessonPlayback = 'hls' | 'url' | 'processing' | null;

/** `GET /lessons/{id}/playback` (security: not in legacy). `url` carries its own token. */
export type ApiLessonPlaybackInfo =
  | { type: 'hls'; url: string; watermark: string; expires_at: string }
  | { type: 'url'; url: string };

export interface ApiLessonProgress {
  status: string; // e.g. 'not_started' | 'in_progress' | 'completed'
  watched_seconds: number;
  progress_percent: number;
}

export interface ApiLesson {
  id: number;
  chapter_id: number;
  title: string;
  slug: string;
  type: LessonType;
  thumbnail: string | null;
  /** Signed link (~30 min) for private files, else external/legacy URL; null for HLS videos. */
  content_url: string | null;
  /** Additive (security: not in legacy); older API builds omit it. */
  playback?: LessonPlayback;
  duration_sec: number | null;
  duration_label: string | null;
  is_free: boolean;
  sort_order: number;
  /** Only on the single-lesson endpoint. */
  content_body?: string | null;
  progress?: ApiLessonProgress | null;
  siblings?: Array<Pick<ApiLesson, 'id' | 'title' | 'type' | 'playback'> & { sort_order?: number; duration_sec?: number }>;
  /** Quiz-type lessons may link a quiz to attempt. */
  quiz_id?: number | null;
}

/** Chapter completion and quiz unlock state (`GET /student/chapters/:id/lessons`). */
export interface ApiChapterQuizState {
  completed_ids: number[];
  all_completed: boolean;
  quiz: {
    id: number;
    title: string;
    duration_min: number;
    total_marks: number;
    pass_marks: number;
    questions_count: number;
  } | null;
  attempt: { id: number; score: number; total_marks: number; passed: boolean } | null;
}

export interface ApiChapterLessons {
  chapter: ApiChapter;
  lessons: ApiLesson[];
  quiz_state?: ApiChapterQuizState;
}

export interface ProgressInput {
  watched_seconds: number;
  completed: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Quizzes
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiQuizSummary {
  id: number;
  title: string;
  subject_id?: number | null;
  subject?: string | null;
  duration_min?: number | null;
  total_marks?: number | null;
  questions_count?: number | null;
  status?: string | null;
  starts_at?: string | null;
}

export interface ApiQuizOption {
  /** Screen-side id (position + 1). */
  id: number;
  /** The API's option key ("A", "B"…): what an answer sends. */
  key?: string;
  text: string;
}

export interface ApiQuizQuestion {
  id: number;
  text: string;
  /** The API's types: `mcq`, `tf`, `short`. */
  type: 'mcq' | 'tf' | 'short' | string;
  marks?: number | null;
  options?: ApiQuizOption[];
  /** An mcq with several correct letters (not in legacy). */
  multiple?: boolean;
}

export interface ApiQuizDetail extends ApiQuizSummary {
  description?: string | null;
  pass_marks?: number | null;
  questions: ApiQuizQuestion[];
}

export interface ApiAttempt {
  id: number;
  quiz_id: number;
  status: string;
  started_at?: string | null;
}

/** The answer shape varies by question type — kept generic on purpose. */
export interface AnswerValue {
  selected_option_ids?: number[];
  /** The chosen options' API keys, sent as the answer. */
  selected_keys?: string[];
  text?: string;
  boolean?: boolean;
}

export interface AnswerInput {
  question_id: number;
  answer: AnswerValue;
}

export interface ApiBadgeAward {
  key: string;
  title: string;
  icon: string;
  tier: string;
  xp: number;
  desc: string;
}

/** Badges and XP from passing a quiz (not in legacy); null when nothing new was earned. */
export interface ApiCelebration {
  headline: ApiBadgeAward;
  badges: ApiBadgeAward[];
  xp: number;
  score_percent: number;
  progress: { level: number; from: number; to: number };
}

export interface ApiAttemptResult {
  attempt_id: number;
  score: number;
  total_marks: number;
  percent: number;
  submitted_at: string;
  celebration?: ApiCelebration | null;
}

/** `GET /student/attempts/:id`: the result with its answer review. */
export interface ApiAttemptDetail {
  id: number;
  status: string;
  score: number;
  total_marks: number;
  percent: number;
  passed: boolean;
  quiz: { id: number; title: string; pass_marks: number; subject?: { id: number; name: string } | null };
  answers: Array<{
    question_id: number;
    body: string;
    type: string;
    marks: number;
    options: Array<{ key?: string; value?: string; text?: string }> | null;
    /** A list, or (old rows) `{ selected_option_ids: [...] }`. */
    answer: unknown;
    correct_answer: string[] | null;
    explanation: string | null;
    /** null while the attempt is in progress. */
    is_correct: boolean | null;
    marks_awarded: number | null;
  }>;
}

// ─────────────────────────────────────────────────────────────────────────────
// AI doubt solver
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiAiMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface ApiAiSessionSummary {
  id: number;
  title: string | null;
  messages_count?: number;
  last_message_at?: string | null;
  created_at: string;
}

export interface ApiAiSessionDetail extends ApiAiSessionSummary {
  messages: ApiAiMessage[];
}

export interface ApiAiTokens {
  limit: number;
  used: number;
  remaining: number;
  percent: number;
}

export interface ApiAiReply {
  user: ApiAiMessage;
  assistant: ApiAiMessage;
  tokens?: ApiAiTokens;
}

// ─────────────────────────────────────────────────────────────────────────────
// Live classes
// ─────────────────────────────────────────────────────────────────────────────

export type LiveStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';

export interface ApiLiveClass {
  id: number;
  title: string;
  description?: string | null;
  scheduled_at: string;
  duration_min: number;
  host_name: string;
  live_status: LiveStatus;
  subject_id: number | null;
}

export interface ApiLiveClassBuckets {
  live_now: ApiLiveClass[];
  upcoming: ApiLiveClass[];
  past: ApiLiveClass[];
}

export interface ApiLiveAttendee {
  user_id: number;
  name: string;
  joined_at: string | null;
  left_at: string | null;
}

export interface ApiLiveClassDetail extends ApiLiveClass {
  attendees?: ApiLiveAttendee[];
}

export interface ApiJoinResult {
  meeting_url: string;
  provider: string;
  live_status: LiveStatus;
}

// ─────────────────────────────────────────────────────────────────────────────
// Student dashboards (kept loose — the backend renders these as open shapes)
// ─────────────────────────────────────────────────────────────────────────────

export interface ApiStudentHome {
  greeting: string;
  streak_days: number;
  subjects: ApiSubject[];
  todays_classes: ApiLiveClass[];
  pending_assignments: number;
  next_quiz: ApiQuizSummary | null;
  [key: string]: unknown;
}

/** Profile aggregate stats, as `StudentApi.profile` maps them. */
export interface ApiStudentProfile {
  lessons_completed: number;
  quizzes_taken: number;
  day_streak: number;
  avg_score: number;
  xp_points: number;
  /** The API's level: 70 XP per level. */
  level: number;
  /** Percent of the way to the next level. */
  level_progress: number;
  xp_to_next?: number;
  [key: string]: unknown;
}

export interface ApiStudentAssignment {
  id: number;
  title: string;
  subject: string | null;
  class: string;
  due_date: string | null;
  max_marks: number;
  /** `pending`, `submitted`, `graded` or `missed`. */
  status: string;
  submission: ApiAssignmentSubmission | null;
}

export interface ApiAssignmentSubmission {
  id: number;
  status: string;
  note: string | null;
  file_url: string | null;
  score: number | null;
  feedback: string | null;
  submitted_at: string | null;
  graded_at: string | null;
}

export interface ApiAssignmentDetail {
  assignment: {
    id: number;
    title: string;
    description: string | null;
    attachment_url: string | null;
    subject: string | null;
    class: string;
    teacher: string | null;
    due_date: string | null;
    max_marks: number;
  };
  status: string;
  submission: ApiAssignmentSubmission | null;
}

/** `GET /auth/register/student`. */
export interface ApiSignupOptions {
  syllabi: Array<{ board: string; syllabi: Array<{ id: number; board: string; grade: string; name: string }> }>;
  plan: { key: string; name: string } | null;
  cycle: 'monthly' | 'yearly';
}

/** A single achievement badge (earned or locked) — mirrors the web "My Badges". */
export interface ApiBadge {
  key: string;
  title: string;
  icon: string; // emoji glyph
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  tier_label: string;
  colors: string[]; // gradient stops for the medal ring
  glow: string;
  xp: number;
  desc: string;
  earned: boolean;
  earned_at: string | null;
}

export interface ApiBadgeCollection {
  badges: ApiBadge[];
  earned_count: number;
  total: number;
  total_xp: number;
  completion_percent: number;
}

// ── Parent ↔ teacher chat ────────────────────────────────────────────────────
export interface ApiChatPartner {
  id: number;
  name: string;
  role: string | null;
  role_label: string | null;
  avatar: string | null;
}

export interface ApiChatPreview {
  body: string;
  mine: boolean;
  time: string;
}

export interface ApiConversation {
  id: number;
  partner: ApiChatPartner | null;
  last_message_at: string | null;
  unread_count: number;
  preview: ApiChatPreview | null;
}

export interface ApiChatMessage {
  id: number;
  body: string;
  mine: boolean;
  read: boolean;
  created_at: string | null;
  time: string;
}

export interface ApiChatThread {
  conversation: { id: number; partner: ApiChatPartner | null };
  messages: ApiChatMessage[];
}

export interface ApiChatContact {
  start: 'with-teacher' | 'with-parent';
  student: { id: number; name: string };
  partner: ApiChatPartner;
}

export interface ApiChatStartResult {
  id: number;
  partner: ApiChatPartner | null;
}

// ── Paywall ──────────────────────────────────────────────────────────────────
export interface ApiPaywallPlan {
  name: string;
  tagline: string;
  features: string[];
  monthly: number;
  yearly: number;
}

export interface ApiPaywall {
  subscription: {
    id: number;
    plan: string;
    status: string;
    in_trial: boolean;
    days_remaining: number | null;
    current_period_end: string | null;
  } | null;
  /** Keyed by plan key, e.g. `individual_basic`. */
  plans: Record<string, ApiPaywallPlan>;
}

export type ApiPaywallCheckout =
  | { kind: 'pay'; subscriptionId: number; message: string | null }
  | { kind: 'active'; message: string | null };

// ── Invoices ─────────────────────────────────────────────────────────────────
/** An invoice (`GET /billing/invoices/:id`); money is in paise. */
export interface ApiInvoice {
  id: number;
  number: string;
  plan_name: string;
  cycle: string;
  amount_paise: number;
  tax_rate_bps: number;
  tax_paise: number;
  total_paise: number;
  currency: string;
  /** `paid`, `pending`, ... */
  status: string;
  issued_at: string;
  paid_at: string | null;
  billing_name: string | null;
  billing_email: string | null;
  billing_address: string | null;
  billing_gstin: string | null;
}

/** not in legacy (2026-12-05): a published study note (`GET /student/notes`, `/parent/children/{id}/notes`). */
export interface ApiStudyNote {
  id: number;
  public_id: string;
  title: string;
  description: string | null;
  class: string;
  subject: string | null;
  chapter: string | null;
  /** Lower-case extension: pdf, doc, docx, ppt, pptx, xls, xlsx, jpg, png, webp. */
  file_type: string;
  file_name: string;
  /** Bytes. */
  size: number;
  /** Short-lived signed link to the private file. */
  file_url: string;
  created_by: string | null;
  created_at: string | null;
}
