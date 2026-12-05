/**
 * Play Install Referrer (2026-12-05). The native module, Storage, Linking and the
 * network are stubbed.
 */
import React from 'react';
import { Linking, NativeModules, Platform, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { AuthApi, Storage } from '../src/api';
import { api } from '../src/api/client';
import { LoginSchoolProvider, useLoginSchool } from '../src/context/LoginSchoolContext';
import {
  INSTALL_REFERRER_CHECKED_KEY,
  REFERRAL_CODE_KEY,
  consumeInstallReferrer,
  getInstallReferrer,
  parseInstallReferrer,
} from '../src/native/installReferrer';

let mockAuth: { status: string };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const BRAND = {
  slug: 'bodhira-demo',
  name: 'Demo School',
  logo: null,
  theme: { primary: '#1', primary_dark: '#1', primary_light: '#1', brand: '#1', brand_mid: '#1', brand_lift: '#1', accent: '#1', on_brand: '#1' },
};

let mem: Map<string, string>;
let referrer: jest.Mock;
const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const originalOS = Platform.OS;

beforeEach(() => {
  jest.restoreAllMocks();
  mem = new Map();
  mockAuth = { status: 'unauthenticated' };
  referrer = jest.fn().mockResolvedValue('utm_source=bodhira&utm_medium=get_app&school=bodhira-demo&ref=ASHA25');
  (NativeModules as Record<string, unknown>).InstallReferrerModule = { getInstallReferrer: referrer };
  setOS('android');
  jest.spyOn(Storage, 'getItem').mockImplementation(async k => mem.get(k) ?? null);
  jest.spyOn(Storage, 'setItem').mockImplementation(async (k, v) => { mem.set(k, v); });
  jest.spyOn(Storage, 'removeItem').mockImplementation(async k => { mem.delete(k); });
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  jest.spyOn(Linking, 'addEventListener').mockImplementation((() => ({ remove: jest.fn() })) as never);
});
afterEach(() => {
  setOS(originalOS);
  delete (NativeModules as Record<string, unknown>).InstallReferrerModule;
});

describe('parseInstallReferrer', () => {
  test('valid school and ref, other keys ignored', () =>
    expect(parseInstallReferrer('utm_source=bodhira&school=bodhira-demo&ref=ASHA25')).toEqual({ school: 'bodhira-demo', ref: 'ASHA25' }));
  test('encoded values', () =>
    expect(parseInstallReferrer('school=a%2Db&ref=A%5Fb%2D1')).toEqual({ school: 'a-b', ref: 'A_b-1' }));
  test.each([
    [null], [''], ['garbage'], ['school=&ref='],
    ['school=Bad_Slug&ref=ab'], ['school=-x&ref=has space'], ['ref=%E0%A4%A'], [`school=${'a'.repeat(81)}&ref=${'a'.repeat(33)}`],
  ])('invalid or empty %s gives nothing', raw => expect(parseInstallReferrer(raw as string | null)).toEqual({ school: null, ref: null }));
});

describe('consumeInstallReferrer', () => {
  test('first launch only: reads once, stores ref, returns school', async () => {
    expect(await consumeInstallReferrer()).toBe('bodhira-demo');
    expect(mem.get(REFERRAL_CODE_KEY)).toBe('ASHA25');
    expect(mem.get(INSTALL_REFERRER_CHECKED_KEY)).toBe('1');
    expect(await consumeInstallReferrer()).toBeNull();
    expect(referrer).toHaveBeenCalledTimes(1);
  });

  test('iOS is a no-op', async () => {
    setOS('ios');
    expect(await consumeInstallReferrer()).toBeNull();
    expect(referrer).not.toHaveBeenCalled();
    expect(mem.size).toBe(0);
  });

  test('missing native module or a rejecting one does not crash', async () => {
    delete (NativeModules as Record<string, unknown>).InstallReferrerModule;
    expect(await getInstallReferrer()).toBeNull();
    (NativeModules as Record<string, unknown>).InstallReferrerModule = { getInstallReferrer: jest.fn().mockRejectedValue(new Error('x')) };
    expect(await getInstallReferrer()).toBeNull();
    expect(await consumeInstallReferrer()).toBeNull();
  });
});

describe('school from the referrer', () => {
  const Probe = () => <Text>{useLoginSchool().school?.name ?? 'none'}</Text>;
  const mount = async () => {
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(<LoginSchoolProvider><Probe /></LoginSchoolProvider>);
    });
    await ReactTestRenderer.act(async () => { await new Promise<void>(res => setTimeout(res, 0)); });
    return r;
  };

  test('applied when signed out', async () => {
    jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue(BRAND);
    const r = await mount();
    expect(JSON.stringify(r.toJSON())).toContain('Demo School');
    expect(mem.get('@bodhira/login_school')).toBe('bodhira-demo');
  });

  test('ignored when signed in', async () => {
    mockAuth = { status: 'authenticated' };
    const brand = jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue(BRAND);
    const r = await mount();
    expect(brand).not.toHaveBeenCalled();
    expect(JSON.stringify(r.toJSON())).toContain('none');
  });
});

describe('sign-up', () => {
  test('sends the stored ref as referral_code', async () => {
    mem.set(REFERRAL_CODE_KEY, 'ASHA25');
    const post = jest.spyOn(api, 'post').mockResolvedValue({ data: {} } as never);
    await AuthApi.registerStudent({ name: 'A', email: 'a@b.test', password: 'x', password_confirmation: 'x', syllabus_id: 1, accept: true });
    expect(post).toHaveBeenCalledWith('/auth/register/student', expect.objectContaining({ referral_code: 'ASHA25' }), { auth: false });
    // Counted once: cleared after the sign-up succeeds.
    expect(mem.has(REFERRAL_CODE_KEY)).toBe(false);
  });

  test('no stored ref: referral_code is undefined', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ data: {} } as never);
    await AuthApi.registerStudent({ name: 'A', email: 'a@b.test', password: 'x', password_confirmation: 'x', syllabus_id: 1, accept: true });
    expect((post.mock.calls[0][1] as Record<string, unknown>).referral_code).toBeUndefined();
  });
});
