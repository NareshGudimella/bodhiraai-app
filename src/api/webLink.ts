import { Env } from '../config/env';
import { openExternalUrl } from './urls';
import { AccountApi } from './endpoints/account';

/**
 * Opens a signed-in page of the website (`next`, e.g. `/checkout/12`) in the
 * browser without a second sign-in, using a one-time link from
 * `POST /auth/web-handoff`. If that fails, opens the plain URL (the site then
 * asks the user to sign in).
 */
export async function openWebPage(next: string): Promise<void> {
  let url = `${Env.webOrigin}${next}`;
  try {
    url = await AccountApi.webHandoff(next);
  } catch {
    // fall back to the plain URL
  }
  await openExternalUrl(url);
}
