/**
 * not in legacy (2026-12-06): push notifications (Firebase Cloud Messaging). Every call is
 * best-effort: a push problem never blocks sign-in, sign-out or the rest of the app.
 */
import { PermissionsAndroid, Platform } from 'react-native';
import {
  AuthorizationStatus,
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
} from '@react-native-firebase/messaging';
import { DevicesApi } from '../api';

export type PushData = Record<string, string | object> | undefined;

let current: string | null = null;

async function allowed(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Android 13+ (API 33) asks at run time; older versions need no permission.
    if (Number(Platform.Version) < 33) return true;
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }
  const s = await requestPermission(getMessaging());
  return s === AuthorizationStatus.AUTHORIZED || s === AuthorizationStatus.PROVISIONAL;
}

async function send(token: string): Promise<void> {
  await DevicesApi.register(token, Platform.OS === 'ios' ? 'ios' : 'android');
  current = token;
}

/** Ask for permission, then register this phone's token. Returns a function that stops listening for token changes. */
export async function registerDevice(): Promise<() => void> {
  try {
    if (!(await allowed())) return () => {};
    await send(await getToken(getMessaging()));
    return onTokenRefresh(getMessaging(), t => {
      send(t).catch(() => {});
    });
  } catch {
    return () => {};
  }
}

/** Sign-out: must run BEFORE the auth token is cleared (the API removes the row for the signed-in user). */
export async function unregisterDevice(): Promise<void> {
  try {
    const token = current ?? (await getToken(getMessaging()));
    await DevicesApi.remove(token);
    current = null;
    await deleteToken(getMessaging());
  } catch {
    /* the server also drops a session's tokens when it is revoked */
  }
}

/** Taps (app in background, or opened from a quit state) and messages that arrive while the app is open. */
export function listenForPush(onOpen: (data: PushData) => void, onForeground: (title: string, body: string) => void): () => void {
  getInitialNotification(getMessaging()).then(m => m && onOpen(m.data)).catch(() => {});
  const a = onNotificationOpenedApp(getMessaging(), m => onOpen(m.data));
  const b = onMessage(getMessaging(), async m => {
    if (m.notification?.title) onForeground(m.notification.title, m.notification.body ?? '');
  });
  return () => {
    a();
    b();
  };
}
