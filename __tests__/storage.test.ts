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

  test('an existing install (cached user) keeps its token', async () => {
    await Storage.setUser({ id: 1 });
    await Storage.resetKeychainOnFirstLaunch();
    expect(Keychain.resetGenericPassword).not.toHaveBeenCalled();
  });
});

describe('cached user', () => {
  test('persists no PII', async () => {
    await Storage.setUser({ id: 1, name: 'A', role: 'student', locale: 'en', email: 'a@b.c', phone: '1', dob: 'x', gender: 'f', avatar: 'u' });
    expect(await Storage.getUser()).toEqual({ id: 1, name: 'A', role: 'student', locale: 'en' });
  });
});
