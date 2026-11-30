import * as Keychain from 'react-native-keychain';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Storage } from '../src/api';

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('Storage.resetKeychainOnFirstLaunch', () => {
  test('fresh install clears a leftover Keychain token once', async () => {
    await Storage.resetKeychainOnFirstLaunch();
    expect(Keychain.resetGenericPassword).toHaveBeenCalledWith({ service: 'com.bodhira.auth' });
    await Storage.resetKeychainOnFirstLaunch();
    expect(Keychain.resetGenericPassword).toHaveBeenCalledTimes(1);
  });

  test('an existing install (user cached by an older version) keeps its token', async () => {
    await AsyncStorage.setItem('@bodhira/user', JSON.stringify({ id: 1 }));
    await Storage.resetKeychainOnFirstLaunch();
    expect(Keychain.resetGenericPassword).not.toHaveBeenCalled();
  });
});

// 2026-11-29: the user comes from /auth/me; the tokens are a pair in the Keychain.
describe('session storage', () => {
  test('drops the user an older version cached', async () => {
    await AsyncStorage.setItem('@bodhira/user', JSON.stringify({ id: 1, name: 'A' }));
    await Storage.dropLegacyUserCache();
    expect(await AsyncStorage.getItem('@bodhira/user')).toBeNull();
  });

  test('keeps the access and refresh tokens together in the Keychain, never in AsyncStorage', async () => {
    await Storage.setToken('access-1', '7.refresh');
    expect(await Storage.getToken()).toBe('access-1');
    expect(await Storage.getRefreshToken()).toBe('7.refresh');
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith('token', JSON.stringify({ a: 'access-1', r: '7.refresh' }), expect.objectContaining({ service: 'com.bodhira.auth', accessible: 'AccessibleWhenUnlockedThisDeviceOnly' }));
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
    await Storage.clear();
    expect(await Storage.getToken()).toBeNull();
    expect(await Storage.getRefreshToken()).toBeNull();
  });

  test('reads a token saved by an older version (no refresh token)', async () => {
    await Keychain.setGenericPassword('token', 'old-token', { service: 'com.bodhira.auth' });
    expect(await Storage.getToken()).toBe('old-token');
    expect(await Storage.getRefreshToken()).toBeNull();
  });
});
