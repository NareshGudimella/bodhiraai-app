/**
 * Institution sign-in links (2026-12-05). AuthApi.loginBranding, Linking and the auth
 * state are stubbed, so nothing reaches the network.
 */
import React from 'react';
import { Linking } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ApiError, AuthApi, Storage } from '../src/api';
import { LanguageProvider } from '../src/context/LanguageContext';
import { LoginSchoolProvider, LOGIN_SCHOOL_KEY } from '../src/context/LoginSchoolContext';
import { LoginScreen } from '../src/screens/auth/LoginScreen';
import { parseLoginLink } from '../src/utils/loginLink';

let mockAuth: { status: string; login: jest.Mock };
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => mockAuth }));

const BRAND = {
  slug: 'bodhira-demo',
  name: 'Demo School',
  logo: 'https://bodhiraai.com/files/logo.png?exp=1&sig=x',
  theme: { primary: '#1E88E5', primary_dark: '#1565C0', primary_light: '#90CAF9', brand: '#0D47A1', brand_mid: '#1565C0', brand_lift: '#1976D2', accent: '#FFC107', on_brand: '#FFFFFF' },
};

describe('parseLoginLink', () => {
  test.each([
    ['https://bodhiraai.com/login/bodhira-demo', 'bodhira-demo'],
    ['https://bodhiraai.com/login/abc/', 'abc'],
    ['https://bodhiraai.com/login/abc?x=1#y', 'abc'],
    ['bodhira://login/bodhira-demo', 'bodhira-demo'],
    ['BODHIRA://login/a1', 'a1'],
  ])('accepts %s', (url, slug) => expect(parseLoginLink(url)).toBe(slug));

  test.each([
    null,
    '',
    'http://bodhiraai.com/login/abc',
    'https://www.bodhiraai.com/login/abc',
    'https://bodhiraai.com.evil.tld/login/abc',
    'https://bodhiraai.com@evil.tld/login/abc',
    'https://bodhiraai.com:8443/login/abc',
    'https://bodhiraai.com/login',
    'https://bodhiraai.com/login/',
    'https://bodhiraai.com/login/abc/def',
    'https://bodhiraai.com/dashboard/abc',
    'https://bodhiraai.com/abc',
    'bodhira://dashboard/abc',
    'bodhira://login/Abc',
    'bodhira://login/-abc',
    'bodhira://login/a_b',
    `bodhira://login/${'a'.repeat(81)}`,
    'bodhira://login/../x',
    'other://login/abc',
  ])('ignores %s', url => expect(parseLoginLink(url as string | null)).toBeNull());

  test('accepts an 80 character slug', () => expect(parseLoginLink(`bodhira://login/${'a'.repeat(80)}`)).toBe('a'.repeat(80)));
});

const nav = { navigation: { navigate: jest.fn() } } as unknown as React.ComponentProps<typeof LoginScreen>;
let renderer: ReactTestRenderer.ReactTestRenderer | null = null;
let onUrl: ((e: { url: string }) => void) | null = null;
let initialUrl: string | null = null;
const settle = () => ReactTestRenderer.act(async () => { await new Promise<void>(r => setTimeout(r, 0)); });

async function mount() {
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <LanguageProvider>
        <LoginSchoolProvider>
          <LoginScreen {...nav} />
        </LoginSchoolProvider>
      </LanguageProvider>,
    );
  });
  await settle();
  await settle();
}

const texts = () => JSON.stringify(renderer!.toJSON());
const logos = (uri: string) => renderer!.root.findAll(n => n.props.source?.uri === uri);
const press = (label: string) =>
  ReactTestRenderer.act(async () => {
    let n: ReactTestRenderer.ReactTestInstance | null = renderer!.root.find(
      x => (x.type as unknown) === 'Text' && x.children.join('').includes(label),
    );
    while (n && typeof n.props.onPress !== 'function') n = n.parent;
    n!.props.onPress();
  });

let stored: string | null;
beforeEach(() => {
  jest.restoreAllMocks();
  mockAuth = { status: 'unauthenticated', login: jest.fn().mockResolvedValue(undefined) };
  initialUrl = null;
  onUrl = null;
  stored = null;
  globalThis.fetch = jest.fn(async () => { throw new Error('network disabled in tests'); }) as unknown as typeof fetch;
  jest.spyOn(Linking, 'getInitialURL').mockImplementation(async () => initialUrl);
  jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, h: (e: { url: string }) => void) => {
    onUrl = h;
    return { remove: jest.fn() };
  }) as never);
  jest.spyOn(Storage, 'getItem').mockImplementation(async () => stored);
  jest.spyOn(Storage, 'setItem').mockImplementation(async (_k, v) => { stored = v; });
  jest.spyOn(Storage, 'removeItem').mockImplementation(async () => { stored = null; });
});

afterEach(async () => {
  await ReactTestRenderer.act(async () => { renderer?.unmount(); });
  renderer = null;
});

describe('login screen with an institution link', () => {
  test('cold-start link shows the school, remembers it, and login sends `school`', async () => {
    initialUrl = 'https://bodhiraai.com/login/bodhira-demo';
    const brand = jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue(BRAND);
    await mount();
    expect(brand).toHaveBeenCalledWith('bodhira-demo');
    expect(texts()).toContain('Demo School');
    expect(logos(BRAND.logo).length).toBeGreaterThan(0);
    expect(stored).toBe('bodhira-demo');

    const inputs = renderer!.root.findAll(n => typeof n.props.onChangeText === 'function' && (n.type as unknown) === 'TextInput');
    await ReactTestRenderer.act(async () => {
      inputs[0].props.onChangeText('asha@school.test');
      inputs[1].props.onChangeText('password1');
    });
    await press('Sign In');
    expect(mockAuth.login).toHaveBeenCalledWith({ identifier: 'asha@school.test', password: 'password1', school: 'bodhira-demo' });
  });

  test('a link while running sets the school; "standard sign-in" clears it', async () => {
    jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue(BRAND);
    await mount();
    expect(texts()).not.toContain('Demo School');
    await ReactTestRenderer.act(async () => { onUrl!({ url: 'bodhira://login/bodhira-demo' }); });
    await settle();
    expect(texts()).toContain('Demo School');
    await press('Use the standard sign-in');
    expect(texts()).not.toContain('Demo School');
    expect(stored).toBeNull();
  });

  test('a stored school is restored when the app reopens', async () => {
    stored = 'bodhira-demo';
    const brand = jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue(BRAND);
    await mount();
    expect(brand).toHaveBeenCalledWith('bodhira-demo');
    expect(texts()).toContain('Demo School');
  });

  test('a 404 falls back to the normal login and forgets the slug, silently', async () => {
    initialUrl = 'bodhira://login/gone';
    jest.spyOn(AuthApi, 'loginBranding').mockRejectedValue(new ApiError('Not found', { status: 404, kind: 'not_found' }));
    await mount();
    expect(texts()).toContain('Welcome back');
    expect(texts()).not.toContain('Not from');
    expect(stored).toBeNull();
  });

  test('a network error falls back to the normal login without a message', async () => {
    initialUrl = 'bodhira://login/bodhira-demo';
    jest.spyOn(AuthApi, 'loginBranding').mockRejectedValue(new ApiError('offline', { status: 0, kind: 'network' }));
    await mount();
    expect(texts()).toContain('Welcome back');
    expect(texts()).not.toContain('offline');
  });

  test('ignores a non-https logo and invalid links', async () => {
    initialUrl = 'https://evil.tld/login/bodhira-demo';
    const brand = jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue({ ...BRAND, logo: 'http://x.test/l.png' });
    await mount();
    expect(brand).not.toHaveBeenCalled();
    await ReactTestRenderer.act(async () => { onUrl!({ url: 'bodhira://login/bodhira-demo' }); });
    await settle();
    expect(texts()).toContain('Demo School');
    expect(logos('http://x.test/l.png')).toHaveLength(0);
  });

  test('signed-in users ignore links (cold start and running)', async () => {
    mockAuth.status = 'authenticated';
    initialUrl = 'bodhira://login/bodhira-demo';
    const brand = jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue(BRAND);
    await mount();
    await ReactTestRenderer.act(async () => { onUrl!({ url: 'bodhira://login/other' }); });
    await settle();
    expect(brand).not.toHaveBeenCalled();
    expect(stored).toBeNull();
  });

  test('a cold-start link waits for the session check', async () => {
    mockAuth.status = 'booting';
    initialUrl = 'bodhira://login/bodhira-demo';
    const brand = jest.spyOn(AuthApi, 'loginBranding').mockResolvedValue(BRAND);
    await mount();
    expect(brand).not.toHaveBeenCalled();
    mockAuth.status = 'unauthenticated';
    await ReactTestRenderer.act(async () => {
      renderer!.update(
        <LanguageProvider>
          <LoginSchoolProvider>
            <LoginScreen {...nav} />
          </LoginSchoolProvider>
        </LanguageProvider>,
      );
    });
    await settle();
    expect(brand).toHaveBeenCalledWith('bodhira-demo');
    expect(LOGIN_SCHOOL_KEY).toBe('@bodhira/login_school');
  });
});

// not in legacy (2026-12-06): the install link to share.
describe('appShareLink / shareApp', () => {
  const { appShareLink } = require('../src/utils/loginLink');
  const W = 'https://bodhiraai.com';
  test('institute link when the school has its own sign-in page', () => {
    expect(appShareLink('https://bodhiraai.com/login/sri-vidya', W)).toBe(`${W}/get-app/sri-vidya`);
    expect(appShareLink('http://localhost:3000/login/demo-school/', W)).toBe(`${W}/get-app/demo-school`);
  });
  test('the plain link otherwise, or for anything odd', () => {
    for (const v of [null, undefined, '', 'https://bodhiraai.com/pricing', 'https://x.test/login/Bad_Slug', 'https://x.test/login/a/b'])
      expect(appShareLink(v, W)).toBe(`${W}/get-app`);
  });
  test('shareApp opens the share sheet with the institute link and name', async () => {
    const { Share } = require('react-native');
    const share: jest.SpyInstance = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const { shareApp } = require('../src/utils/shareApp');
    await shareApp({ school: { branding: { name: 'Sri Vidya', login_url: 'https://bodhiraai.com/login/sri-vidya' } } });
    expect(share.mock.calls[0][0].message).toMatch(/Sri Vidya.*\/get-app\/sri-vidya$/);
    share.mockRejectedValueOnce(new Error('dismissed'));
    await expect(shareApp(null)).resolves.toBeUndefined();
    expect(share.mock.calls[1][0].message).toMatch(/BODHIRA AI.*\/get-app$/);
  });
});
