/** not in legacy (2026-12-06): email/phone verification calls and error mapping. fetch is replaced: nothing reaches the API. */
import { AccountApi, ApiError, setAuthToken } from '../src/api';
import { RESEND_SECONDS, cooldownAfter, isUnavailable, verifyErrorMessage } from '../src/utils/verifyContact';

let calls: { url: string; method?: string; body?: unknown }[] = [];
let answer: Response;
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const fail = async (p: Promise<unknown>) => p.then(() => { throw new Error('should reject'); }, (e: unknown) => e);

beforeEach(() => {
  calls = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(String(init.body)) : undefined });
    return answer;
  }) as unknown as typeof fetch;
  setAuthToken('access-1', '7.r');
});
afterEach(() => setAuthToken(null));

const path = () => calls.map(c => [c.method, c.url.replace(/^.*\/api\/v1/, ''), c.body]);

test('send and confirm hit the per-channel routes with the code body', async () => {
  answer = json(200, { success: true, data: { sent_to: 'a***@x.com', expires_in: 600 } });
  await expect(AccountApi.sendVerifyCode('email')).resolves.toEqual({ sent_to: 'a***@x.com', expires_in: 600 });
  answer = json(200, { success: true, data: { sent_to: '******1234', expires_in: 600, channel: 'whatsapp' } });
  await AccountApi.sendVerifyCode('phone');
  answer = json(200, { success: true, message: 'Phone number verified.', data: { user: { id: 3, phone_verified: true } } });
  await expect(AccountApi.confirmVerifyCode('phone', '123456')).resolves.toMatchObject({ phone_verified: true });
  expect(path()).toEqual([
    ['POST', '/me/verify/email/send', undefined],
    ['POST', '/me/verify/phone/send', undefined],
    ['POST', '/me/verify/phone', { code: '123456' }],
  ]);
});

test('a wrong code shows the field error', async () => {
  answer = json(422, { success: false, code: 'code_invalid', message: 'Validation failed.', errors: { code: ['The code is incorrect.'] } });
  const e = await fail(AccountApi.confirmVerifyCode('email', '000000'));
  expect(verifyErrorMessage(e, 'email')).toBe('The code is incorrect.');
});

test('a missing phone shows the phone field error', async () => {
  answer = json(422, { success: false, message: 'Validation failed.', errors: { phone: ['Add a phone number to your profile first.'] } });
  const e = await fail(AccountApi.sendVerifyCode('phone'));
  expect(verifyErrorMessage(e, 'phone')).toBe('Add a phone number to your profile first.');
});

test('429 starts the cooldown from Retry-After, else 60 s', async () => {
  answer = json(429, { success: false, message: 'Too many requests.' }, { 'Retry-After': '42' });
  expect(cooldownAfter(await fail(AccountApi.sendVerifyCode('email')))).toBe(42);
  expect(cooldownAfter(new Error('x'))).toBe(RESEND_SECONDS);
});

test('503 whatsapp_unavailable keeps the API message and flags the phone row', async () => {
  answer = json(503, { success: false, code: 'whatsapp_unavailable', message: 'Phone verification is not available right now.' });
  const e = await fail(AccountApi.sendVerifyCode('phone'));
  expect(e).toBeInstanceOf(ApiError);
  expect(isUnavailable(e)).toBe(true);
  expect(verifyErrorMessage(e, 'phone')).toBe('Phone verification is not available right now.');
});
