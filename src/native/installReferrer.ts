/**
 * not in legacy (2026-12-05): Android Play Install Referrer (set by /get-app links).
 * First launch only: reads the referrer once, keeps a valid `ref` for sign-up and
 * returns a valid `school` slug for the branded login. Never throws.
 */
import { NativeModules, Platform } from 'react-native';
import { Storage } from '../api';

export const INSTALL_REFERRER_CHECKED_KEY = '@bodhira/install_referrer_checked';
export const REFERRAL_CODE_KEY = '@bodhira/referral_code';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const REF_RE = /^[A-Za-z0-9_-]{3,32}$/;

/** Parses "utm_source=bodhira&school=x&ref=Y" (URL-encoded); other keys and invalid values are ignored. */
export function parseInstallReferrer(raw: string | null | undefined): { school: string | null; ref: string | null } {
  let school: string | null = null;
  let ref: string | null = null;
  for (const part of (raw ?? '').split('&')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    let v: string;
    try {
      v = decodeURIComponent(part.slice(i + 1).replace(/\+/g, ' '));
    } catch {
      continue;
    }
    const k = part.slice(0, i);
    if (k === 'school' && school === null && SLUG_RE.test(v)) school = v;
    if (k === 'ref' && ref === null && REF_RE.test(v)) ref = v;
  }
  return { school, ref };
}

export async function getInstallReferrer(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const mod = NativeModules.InstallReferrerModule as { getInstallReferrer?: () => Promise<string | null> } | undefined;
    return (await mod?.getInstallReferrer?.()) ?? null;
  } catch {
    return null;
  }
}

export async function getStoredReferralCode(): Promise<string | null> {
  try {
    const v = await Storage.getItem(REFERRAL_CODE_KEY);
    return v && REF_RE.test(v) ? v : null;
  } catch {
    return null;
  }
}

/** Runs once per install; returns the school slug to open the branded login with, if any. */
export async function consumeInstallReferrer(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    if (await Storage.getItem(INSTALL_REFERRER_CHECKED_KEY)) return null;
    await Storage.setItem(INSTALL_REFERRER_CHECKED_KEY, '1');
    const { school, ref } = parseInstallReferrer(await getInstallReferrer());
    if (ref) await Storage.setItem(REFERRAL_CODE_KEY, ref);
    return school;
  } catch {
    return null;
  }
}
