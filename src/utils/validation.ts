/**
 * Bodhira — form validation helpers.
 *
 * Small, composable validators that return a human, premium-sounding error
 * message string, or `null` when the value is valid. Screens call these on submit
 * (and optionally on blur) and feed the result straight into a field's `error`
 * prop. Keeping the rules here means Login / SignUp / Edit screens all validate
 * identically.
 */
import { translate } from '../i18n';

// Pragmatic email check: something@something.tld — not RFC-perfect on purpose.
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const validateName = (v: string): string | null => {
  const t = v.trim();
  if (!t) return translate('auth', 'Please enter your full name.');
  if (t.length < 2) return translate('auth', 'That name looks too short.');
  if (!/^[a-zA-Z][a-zA-Z .'-]*$/.test(t)) return translate('auth', 'Use letters only for your name.');
  return null;
};

export const validateEmail = (v: string): string | null => {
  const t = v.trim();
  if (!t) return translate('auth', 'Please enter your email address.');
  if (!EMAIL_RE.test(t)) return translate('auth', 'That doesn’t look like a valid email.');
  return null;
};

export const validatePhone = (v: string, opts: { required?: boolean } = {}): string | null => {
  const { required = true } = opts;
  const digits = v.replace(/\D/g, '');
  if (!digits) return required ? translate('auth', 'Please enter your mobile number.') : null;
  if (digits.length < 10) return translate('auth', 'Enter a valid 10-digit mobile number.');
  if (digits.length > 13) return translate('auth', 'That mobile number is too long.');
  return null;
};

export const validatePassword = (v: string): string | null => {
  if (!v) return translate('auth', 'Please set a password.');
  if (v.length < 6) return translate('auth', 'Use at least 6 characters.');
  if (!/[a-zA-Z]/.test(v) || !/\d/.test(v)) return translate('auth', 'Mix letters and numbers for a stronger password.');
  return null;
};

export const validateConfirm = (password: string, confirm: string): string | null => {
  if (!confirm) return translate('auth', 'Please re-enter your password.');
  if (password !== confirm) return translate('auth', 'Passwords don’t match.');
  return null;
};

export const validateGrade = (v: string): string | null => {
  const t = v.trim();
  if (!t) return null; // optional
  const n = Number(t);
  if (!Number.isFinite(n) || n < 1 || n > 12) return translate('auth', 'Enter a class between 1 and 12.');
  return null;
};

/** Login id may be an email, a phone number, or a username — validate by shape. */
export const validateLoginIdentifier = (v: string): string | null => {
  const t = v.trim();
  if (!t) return translate('auth', 'Please enter your email, phone, or username.');
  if (t.includes('@')) return EMAIL_RE.test(t) ? null : translate('auth', 'That doesn’t look like a valid email.');
  if (/^[+\d\s-]+$/.test(t)) {
    const digits = t.replace(/\D/g, '');
    return digits.length >= 10 ? null : translate('auth', 'Enter a valid 10-digit phone number.');
  }
  if (t.length < 3) return translate('auth', 'That username looks too short.');
  return null;
};

/** Plain "required" check for simple fields (e.g. login password). */
export const validateRequired = (v: string, message = translate('auth', 'This field is required.')): string | null =>
  v.trim() ? null : message;
