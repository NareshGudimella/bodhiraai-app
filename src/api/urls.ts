import { Alert, Linking } from 'react-native';
import { Env } from '../config/env';
import { translate } from '../i18n';

/**
 * Strict URL helpers. React Native's `URL` is only partly implemented, so the
 * authority is parsed by hand: `scheme://host[:port]` with no userinfo, no
 * backslashes and no whitespace.
 */
export interface ParsedUrl {
  scheme: string;
  /** Lower-cased host (no port). */
  host: string;
  /** Lower-cased `host[:port]`. */
  authority: string;
}

const URL_RE = /^([a-z][a-z0-9+.-]*):\/\/([^/?#\\@\s]+)(?:[/?#][^\s]*)?$/i;

export function parseUrl(url: string | null | undefined): ParsedUrl | null {
  if (!url) return null;
  const m = URL_RE.exec(url.trim());
  if (!m) return null;
  const authority = m[2].toLowerCase();
  const host = authority.replace(/:\d*$/, '');
  if (!host) return null;
  return { scheme: m[1].toLowerCase(), host, authority };
}

/**
 * True when `url` is on exactly the same origin as `origin` (scheme, host and
 * port), is https, and carries no userinfo. Use this - never `startsWith` -
 * before attaching credentials to a request.
 */
export function isSameSecureOrigin(url: string | null | undefined, origin: string): boolean {
  const u = parseUrl(url);
  const o = parseUrl(origin);
  if (!u || !o) return false;
  if (u.scheme !== 'https' || o.scheme !== 'https') return false;
  return u.authority === o.authority;
}

/** Dev builds only: the same exact origin over plain http (local API server). */
function isSameLocalDevOrigin(url: string | null | undefined, origin: string): boolean {
  if (!Env.isLocal) return false;
  const u = parseUrl(url);
  const o = parseUrl(origin);
  return !!u && !!o && o.scheme === 'http' && u.scheme === 'http' && u.authority === o.authority;
}

/** True when `url` may receive the bearer token (our media/API host only). */
export const isTrustedForAuth = (url: string | null | undefined): boolean =>
  [Env.mediaOrigin, Env.apiOrigin].some(
    o => isSameSecureOrigin(url, o) || isSameLocalDevOrigin(url, o),
  );

const OWN_HOSTS = new Set(['bodhiraai.com', 'www.bodhiraai.com']);

function isOwnSite(u: ParsedUrl, raw: string): boolean {
  if (u.scheme === 'https' && OWN_HOSTS.has(u.authority)) return true;
  // Local development builds point the web origin at a dev server (http).
  return Env.isLocal && (raw.toLowerCase().startsWith(`${Env.webOrigin.toLowerCase()}/`) || raw.toLowerCase() === Env.webOrigin.toLowerCase());
}

export interface OpenExternalOptions {
  /** Also allow `tel:` (only for numbers the app built itself). */
  allowTel?: boolean;
  /** Also allow `mailto:` (only for addresses the app built itself). */
  allowMailto?: boolean;
}

/** Digits (and a leading +) only; null when nothing dialable is left. */
export function telUrl(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/[^\d+]/g, '');
  return /^\+?\d{3,20}$/.test(digits) ? `tel:${digits}` : null;
}

/** A plain `mailto:` link; null unless `email` looks like a bare address. */
export function mailtoUrl(email: string | null | undefined): string | null {
  const e = (email ?? '').trim();
  return /^[^\s@?&#:/\\,;]+@[^\s@?&#:/\\,;]+$/.test(e) ? `mailto:${e}` : null;
}

/**
 * Opens a link outside the app. Only `https:` is allowed (plus `tel:` /
 * `mailto:` when the caller built them and opts in). For hosts other than
 * bodhiraai.com the user is asked to confirm, naming the host, first.
 * Resolves true if the link was handed to the system.
 */
export async function openExternalUrl(
  url: string | null | undefined,
  options: OpenExternalOptions = {},
): Promise<boolean> {
  const raw = (url ?? '').trim();
  if (!raw) return false;

  const lower = raw.toLowerCase();
  if (lower.startsWith('tel:') || lower.startsWith('mailto:')) {
    const ok = lower.startsWith('tel:') ? options.allowTel : options.allowMailto;
    if (!ok) return false;
    await Linking.openURL(raw);
    return true;
  }

  const u = parseUrl(raw);
  if (!u) return false;
  const own = isOwnSite(u, raw);
  if (u.scheme !== 'https' && !own) return false;

  if (!own) {
    const confirmed = await new Promise<boolean>(resolve => {
      Alert.alert(
        translate('common', 'Leave BODHIRA AI?'),
        translate('common', 'This link opens {host} in your browser.', { host: u.host }),
        [
          { text: translate('common', 'Cancel'), style: 'cancel', onPress: () => resolve(false) },
          { text: translate('common', 'Open'), onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });
    if (!confirmed) return false;
  }
  await Linking.openURL(raw);
  return true;
}
