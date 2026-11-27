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
import { EMAIL_RE, LIMITS, checkEmail, checkNewPassword, checkPhone, maxLen } from './inputLimits';

// Rules follow the API (docs/input-limits.md): anything the API accepts must pass here.
export { EMAIL_RE };

export const validateName = (v: string, max: number = LIMITS.nameRegister): string | null => {
  const t = v.trim();
  if (!t) return translate('auth', 'Please enter your full name.');
  return maxLen(t, max);
};

export const validateEmail = (v: string, max: number = LIMITS.email): string | null => checkEmail(v, max);

export const validatePhone = (v: string, opts: { required?: boolean } = {}): string | null =>
  checkPhone(v, { required: opts.required ?? true });

export const validatePassword = (v: string): string | null => checkNewPassword(v);

export const validateConfirm = (password: string, confirm: string): string | null => {
  if (!confirm) return translate('auth', 'Please re-enter your password.');
  if (password !== confirm) return translate('auth', 'Passwords don’t match.');
  return null;
};

/** Login id may be an email, a phone number, or a username. Only emails are checked: existing phones and usernames must still sign in. */
export const validateLoginIdentifier = (v: string): string | null => {
  const t = v.trim();
  if (!t) return translate('auth', 'Please enter your email, phone, or username.');
  const long = maxLen(t, LIMITS.identifier);
  if (long) return long;
  if (t.includes('@')) return EMAIL_RE.test(t) ? null : translate('auth', 'That doesn’t look like a valid email.');
  return null;
};

/** Plain "required" check for simple fields (e.g. login password). */
export const validateRequired = (v: string, message = translate('auth', 'This field is required.')): string | null =>
  v.trim() ? null : message;
