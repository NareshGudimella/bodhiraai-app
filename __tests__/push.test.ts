/** not in legacy (2026-12-06): push notifications. API calls are stubbed: nothing reaches the API. */
import { PermissionsAndroid, Platform } from 'react-native';
import * as firebaseMessaging from '@react-native-firebase/messaging';
import { DevicesApi } from '../src/api';
import { listenForPush, registerDevice, unregisterDevice } from '../src/notifications/push';
import { pushTarget } from '../src/notifications/routing';

const m = (firebaseMessaging as any).__mock;

beforeEach(() => {
  jest.spyOn(DevicesApi, 'register').mockResolvedValue();
  jest.spyOn(DevicesApi, 'remove').mockResolvedValue();
});
afterEach(() => jest.restoreAllMocks());

test('registers the token with its platform', async () => {
  Platform.OS = 'ios';
  await registerDevice();
  expect(DevicesApi.register).toHaveBeenCalledWith('fcm-token', 'ios');
});

test('a refreshed token is registered again', async () => {
  await registerDevice();
  m.onTokenRefresh.mock.calls.at(-1)[0]('fcm-token-2');
  expect(DevicesApi.register).toHaveBeenLastCalledWith('fcm-token-2', expect.any(String));
});

test('permission denied: nothing is registered and nothing throws', async () => {
  m.requestPermission.mockResolvedValueOnce(0);
  await expect(registerDevice()).resolves.toEqual(expect.any(Function));
  expect(DevicesApi.register).not.toHaveBeenCalled();
});

test('Android 13+ asks for POST_NOTIFICATIONS; a refusal registers nothing', async () => {
  Platform.OS = 'android';
  Object.defineProperty(Platform, 'Version', { value: 34, configurable: true });
  const ask = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied');
  await registerDevice();
  expect(ask).toHaveBeenCalledWith('android.permission.POST_NOTIFICATIONS');
  expect(DevicesApi.register).not.toHaveBeenCalled();
});

test('a failing API never throws out of registration or sign-out', async () => {
  Platform.OS = 'ios';
  (DevicesApi.register as jest.Mock).mockRejectedValue(new Error('down'));
  (DevicesApi.remove as jest.Mock).mockRejectedValue(new Error('down'));
  await expect(registerDevice()).resolves.toBeDefined();
  await expect(unregisterDevice()).resolves.toBeUndefined();
});

test('sign-out removes the token on the server before deleting it on the phone', async () => {
  const order: string[] = [];
  (DevicesApi.remove as jest.Mock).mockImplementation(async () => { order.push('api'); });
  m.deleteToken.mockImplementationOnce(async () => { order.push('fcm'); });
  await unregisterDevice();
  expect(DevicesApi.remove).toHaveBeenCalledWith(expect.any(String));
  expect(order).toEqual(['api', 'fcm']);
});

test('a tap opens the cold-start notification and background taps', async () => {
  m.getInitialNotification.mockResolvedValueOnce({ data: { type: 'a' } });
  const open = jest.fn();
  listenForPush(open, jest.fn());
  await Promise.resolve();
  await Promise.resolve();
  expect(open).toHaveBeenCalledWith({ type: 'a' });
  m.onNotificationOpenedApp.mock.calls.at(-1)[0]({ data: { type: 'b' } });
  expect(open).toHaveBeenLastCalledWith({ type: 'b' });
});

test('a payload routes like the notifications screen, per role', () => {
  expect(pushTarget('student', { type: 'assignment.published', assignment_id: '7' })).toEqual({ name: 'AssignmentDetail', params: { assignmentId: 7 } });
  expect(pushTarget('teacher', { type: 'submission.received', assignment_id: '7' })).toEqual({ name: 'TeacherAssignmentDetail', params: { assignmentId: 7 } });
  expect(pushTarget('student', { type: 'payment.received', invoice_id: '12' })).toEqual({ name: 'InvoiceDetail', params: { invoiceId: 12 } });
  expect(pushTarget('parent', { type: 'attendance.marked' })).toEqual({ name: 'PAttendance', params: {} });
  expect(pushTarget('student', { type: 'announcement' })).toBeNull();
});
