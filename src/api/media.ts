import { Env } from '../config/env';
import { isTrustedForAuth } from './urls';

/**
 * Uploaded assets come back as **relative** URLs (e.g. `/media/lessons/41/
 * master.m3u8`, `/uploads/schools/1/logo.png`) so they are host-agnostic.
 * Prepend the API origin to anything that starts with `/`; leave absolute
 * `http(s)://` URLs (external Zoom/Meet links, etc.) untouched. Any other
 * scheme (`javascript:`, `intent:`, `file:`, custom app schemes, ...) is
 * rejected and resolves to null.
 */
export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  // A single leading slash is a path on our host; `//host/...` is protocol-relative.
  if (url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\')) {
    return `${Env.mediaOrigin}${url}`;
  }
  return null;
}

/**
 * Build a `react-native-video` source that carries the bearer token on every
 * Range request. `/media/...` endpoints are auth-protected and support HTTP 206
 * partial responses, so the token must ride along for scrubbing to work.
 */
export function authedVideoSource(
  url: string | null | undefined,
  token: string | null,
): { uri: string; headers?: Record<string, string> } | null {
  const uri = resolveMediaUrl(url);
  if (!uri) return null;
  // Only attach the header for our own host — never leak the token to a
  // third-party meeting/CDN domain.
  // Exact origin match (https, no userinfo) - not a string prefix check, which
  // `https://bodhiraai.com.evil.tld` and `https://bodhiraai.com@evil.tld` pass.
  if (token && isTrustedForAuth(uri)) {
    return { uri, headers: { Authorization: `Bearer ${token}` } };
  }
  return { uri };
}
