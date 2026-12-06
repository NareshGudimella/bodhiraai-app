import { Share } from 'react-native';
import { Env } from '../config/env';
import { translate } from '../i18n';
import type { ApiUser } from '../api/types';
import { appShareLink } from './loginLink';

/** not in legacy (2026-12-06): the system share sheet with the install link (the institute's when it has one). */
export async function shareApp(user: ApiUser | null | undefined) {
  const url = appShareLink(user?.school?.branding?.login_url, Env.webOrigin);
  const name = user?.school?.branding?.name ?? 'BODHIRA AI';
  try {
    await Share.share({ message: `${translate('common', 'Get the {name} app', { name })}: ${url}` });
  } catch {
    // The sheet was dismissed or isn't available: nothing to do.
  }
}
