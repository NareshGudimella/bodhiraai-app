/**
 * 2026-11-29: reading the access token (a JWT) on the device, without verifying it (the
 * API verifies every request). Used at start-up: the role refuses web-only accounts
 * before any request, and the expiry renews the token first instead of waiting for a 401.
 */
/** Global in React Native (Hermes) and Node; not in this project's TypeScript libs. */
declare const atob: (data: string) => string;

export interface AccessClaims {
  role?: string;
  exp?: number;
}

export function accessClaims(token: string | null | undefined): AccessClaims | null {
  const part = token?.split('.')[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))) as AccessClaims;
  } catch {
    return null;
  }
}

/** True when the token is missing, unreadable, or expires within `marginS` seconds. */
export function isExpiring(token: string | null | undefined, now = Date.now(), marginS = 60): boolean {
  const exp = accessClaims(token)?.exp;
  return typeof exp !== 'number' || exp - marginS <= now / 1000;
}
