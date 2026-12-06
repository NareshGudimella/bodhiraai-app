import { ApiError } from '../api';

/** not in legacy (2026-12-06): the API allows one code per 60 s. */
export const RESEND_SECONDS = 60;

/** The message to show for a failed send or confirm: the field error (422), else the API's own message. */
export function verifyErrorMessage(err: unknown, channel: 'email' | 'phone'): string {
  if (err instanceof ApiError) return err.fieldError('code') ?? err.fieldError(channel) ?? err.message;
  return err instanceof Error ? err.message : '';
}

/** Seconds before "Resend" works again: the server's Retry-After on a 429, else the full cooldown. */
export function cooldownAfter(err: unknown): number {
  return err instanceof ApiError && err.kind === 'rate_limited' && err.retryAfter ? err.retryAfter : RESEND_SECONDS;
}

/** A WhatsApp-unavailable 503: the phone row shows its message and no code input. */
export const isUnavailable = (err: unknown) => err instanceof ApiError && err.code === 'whatsapp_unavailable';
