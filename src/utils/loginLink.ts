/**
 * not in legacy (2026-12-05): institution sign-in links. Only these two shapes are
 * accepted, anything else (other hosts, schemes, paths, ports, userinfo) is ignored:
 *   https://bodhiraai.com/login/<slug>   (universal link / Android App Link)
 *   bodhira://login/<slug>
 */
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const LINK_RE = /^(?:https:\/\/bodhiraai\.com\/login|bodhira:\/\/login)\/([^/?#]+)\/?(?:[?#].*)?$/i;

export function parseLoginLink(url: string | null | undefined): string | null {
  const m = url ? LINK_RE.exec(url.trim()) : null;
  return m && SLUG_RE.test(m[1]) ? m[1] : null;
}
