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

/**
 * not in legacy (2026-12-06): the install link to share, <web>/get-app[/<slug>]. The institute's own
 * (its name and logo; Android gets the school through the Play referrer) when the user's school has a
 * branded sign-in page (`school.branding.login_url`, …/login/<slug>). Only the slug is taken from it.
 */
export function appShareLink(loginUrl: string | null | undefined, webOrigin: string): string {
  const m = loginUrl ? /\/login\/([^/?#]+)\/?$/.exec(loginUrl) : null;
  return m && SLUG_RE.test(m[1]) ? `${webOrigin}/get-app/${m[1]}` : `${webOrigin}/get-app`;
}
