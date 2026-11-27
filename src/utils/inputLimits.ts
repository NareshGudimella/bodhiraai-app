/**
 * Input limits mirrored from the API (docs/input-limits.md,
 * bodhiraai-api/src/common/http/rules.ts). The API is the authority and answers
 * 422 for any breach; these only give the user the error before the request.
 */
import { translate } from '../i18n';

export const LIMITS = {
  identifier: 190,
  passwordCurrent: 255, // typing an existing password (login, current_password)
  passwordNew: 128,
  passwordMinRegister: 6,
  nameRegister: 120, // register, admin users, teacher-side names
  nameProfile: 255, // /me/profile and roster students
  email: 160,
  emailRoster: 255,
  phone: 10, // exactly 10 digits
  otpMin: 4,
  otpMax: 10,
  grade: 10,
  section: 10,
  academicYear: 9,
  rollNoAdmin: 20,
  rollNoTeacher: 30,
  relation: 20,
  username: 40,
  search: 120, // `q` on admin lists
  chatMessage: 5000,
  aiBody: 4000,
  assignmentNote: 2000,
  quizAnswer: 1000, // one answer string
  assignmentTitle: 160,
  assignmentDescription: 5000,
  url: 2048,
  meetingUrl: 500,
  liveTitle: 200,
  liveDescription: 1000,
  feedback: 2000,
  maxMarks: 1000,
  durationMin: { min: 5, max: 480 },
  date: 10, // YYYY-MM-DD
} as const;

export const PHONE_RE = /^[0-9]{10}$/;
/** New passwords: 6 to 128 characters with a lowercase, an uppercase, a digit and a symbol. */
export const PASSWORD_RE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,128}$/;

/** Keep digits only, at most 10 (phone fields while typing). */
export const phoneDigits = (v: string) => v.replace(/\D/g, '').slice(0, LIMITS.phone);
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const USERNAME_RE = /^[a-zA-Z0-9._-]+$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Characters as the API counts them (code points, not UTF-16 units). */
export const charCount = (v: string) => Array.from(v).length;

export const isEmail = (v: string) => EMAIL_RE.test(v.trim());
export const isPhone = (v: string) => PHONE_RE.test(v.trim());

/** True when `v` is a real calendar date written YYYY-MM-DD. */
export const isDate = (v: string) => {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

type Msg = string | undefined;
const tr = (text: string, opts?: Record<string, string | number>) => translate('common', text, opts);

/** Each validator returns an error message, or null when the value is fine. */
export const required = (v: string, msg?: Msg): string | null => (v.trim() ? null : msg ?? tr('This field is required.'));

export const maxLen = (v: string, max: number): string | null =>
  charCount(v) > max ? tr('Use at most {n} characters.', { n: max }) : null;

export const checkEmail = (v: string, max: number = LIMITS.email, opts: { required?: boolean } = {}): string | null => {
  const t = v.trim();
  if (!t) return opts.required === false ? null : tr('Please enter your email address.');
  return maxLen(t, max) ?? (isEmail(t) ? null : tr('That doesn’t look like a valid email.'));
};

export const checkPhone = (v: string, opts: { required?: boolean } = {}): string | null => {
  const t = v.trim();
  if (!t) return opts.required === false ? null : tr('Please enter your mobile number.');
  return isPhone(t) ? null : tr('Enter a valid 10-digit mobile number.');
};

export const checkOtp = (v: string, length: number): string | null =>
  new RegExp(`^\\d{${length}}$`).test(v) ? null : tr('Enter the {n}-digit code.', { n: length });

/** Whole number in [min, max]; empty is allowed only when `optional`. */
export const checkInt = (v: string, min: number, max: number, opts: { optional?: boolean } = {}): string | null => {
  const t = v.trim();
  if (!t) return opts.optional ? null : tr('This field is required.');
  if (!/^\d+$/.test(t) || Number(t) < min || Number(t) > max) return tr('Enter a number from {min} to {max}.', { min, max });
  return null;
};

export const checkDate = (v: string, opts: { optional?: boolean } = {}): string | null => {
  const t = v.trim();
  if (!t) return opts.optional ? null : tr('This field is required.');
  return isDate(t) ? null : tr('Use the format YYYY-MM-DD.');
};

/** Optional date of birth: real date, after 1900-01-01 and before today. */
export const checkDob = (v: string): string | null => {
  const t = v.trim();
  if (!t) return null;
  const bad = checkDate(t);
  if (bad) return bad;
  return t <= '1900-01-01' || t >= new Date().toISOString().slice(0, 10) ? tr('Enter a date of birth between 1900 and today.') : null;
};

/** Optional date that must fall after 2000-01-01 and before 2100-01-01 (the API's A/B bounds). */
export const checkDateRange = (v: string): string | null => {
  const t = v.trim();
  if (!t) return null;
  return checkDate(t) ?? (t <= '2000-01-01' || t >= '2100-01-01' ? tr('Enter a date between 2000 and 2100.') : null);
};

/** The five new-password rules, in the order the checklist shows them. */
export const passwordRules = (v: string) => [
  { key: 'len', ok: v.length >= LIMITS.passwordMinRegister && v.length <= LIMITS.passwordNew },
  { key: 'upper', ok: /[A-Z]/.test(v) },
  { key: 'lower', ok: /[a-z]/.test(v) },
  { key: 'digit', ok: /\d/.test(v) },
  { key: 'symbol', ok: /[^A-Za-z0-9]/.test(v) },
];

/** New-password rule (register, change, reset, and a teacher or admin setting one). Not for sign-in. */
export const checkNewPassword = (v: string): string | null => {
  if (!v) return tr('Please set a password.');
  if (charCount(v) > LIMITS.passwordNew) return tr('Use at most {n} characters.', { n: LIMITS.passwordNew });
  return PASSWORD_RE.test(v) ? null : tr('Password must meet all the requirements below.');
};

/** https only (live class meeting links). */
export const checkHttpsUrl = (v: string, max: number, opts: { optional?: boolean } = {}): string | null => {
  const t = v.trim();
  if (!t) return opts.optional ? null : tr('This field is required.');
  return maxLen(t, max) ?? (/^https:\/\/\S+$/i.test(t) ? null : tr('Enter a valid link starting with https://'));
};

export const checkUrl = (v: string, max: number): string | null => {
  const t = v.trim();
  if (!t) return null;
  return maxLen(t, max) ?? (/^https?:\/\/\S+$/i.test(t) ? null : tr('Enter a valid link starting with http:// or https://'));
};

/** Show a counter once the text is within 20% of its limit. */
export const nearLimit = (len: number, max: number) => len >= max * 0.8;
