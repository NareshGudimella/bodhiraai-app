/**
 * Persistent key/value storage for the auth session.
 *
 * The bearer token is kept in the iOS Keychain / Android Keystore
 * (`react-native-keychain`, WHEN_UNLOCKED_THIS_DEVICE_ONLY). The cached user and
 * small preferences stay in AsyncStorage. Uses `@react-native-async-storage/async-storage` when it is installed
 * (the documented secure-storage swap-in point for production), and falls back
 * to an in-memory store if the native module isn't present yet — so the bundle
 * still builds and runs before `npm install` / `pod install` has been run. In
 * the fallback the token simply doesn't survive an app restart.
 */

import * as Keychain from 'react-native-keychain';

interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

let store: KeyValueStore;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  store = require('@react-native-async-storage/async-storage').default as KeyValueStore;
} catch {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    // eslint-disable-next-line no-console
    console.warn(
      '[bodhira] @react-native-async-storage/async-storage not installed — ' +
        'using an in-memory session store. Install it so logins persist across restarts.',
    );
  }
  const mem = new Map<string, string>();
  store = {
    getItem: async key => (mem.has(key) ? (mem.get(key) as string) : null),
    setItem: async (key, value) => {
      mem.set(key, value);
    },
    removeItem: async key => {
      mem.delete(key);
    },
  };
}

/** Legacy AsyncStorage key; the token now lives in the Keychain / Keystore. */
const TOKEN_KEY = '@bodhira/token';
const USER_KEY = '@bodhira/user';

const KEYCHAIN_SERVICE = 'com.bodhira.auth';
const KEYCHAIN_OPTIONS = { service: KEYCHAIN_SERVICE } as const;

/** In-memory copy for the (dev-only) case where the keychain module is missing. */
let memoryToken: string | null = null;

async function readKeychainToken(): Promise<string | null> {
  const creds = await Keychain.getGenericPassword(KEYCHAIN_OPTIONS);
  return creds ? creds.password : null;
}

async function writeKeychainToken(token: string): Promise<boolean> {
  try {
    const res = await Keychain.setGenericPassword('token', token, {
      ...KEYCHAIN_OPTIONS,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    return !!res;
  } catch {
    return false;
  }
}

export const Storage = {
  /**
   * The bearer token, from the Keychain (iOS) / Keystore-backed storage
   * (Android). A token left in AsyncStorage by an older version is moved into
   * the Keychain on first read and deleted from AsyncStorage.
   */
  async getToken(): Promise<string | null> {
    try {
      const secure = await readKeychainToken();
      if (secure) return secure;
    } catch {
      /* fall through to migration / memory */
    }
    try {
      const legacy = await store.getItem(TOKEN_KEY);
      if (legacy) {
        // Only drop the plaintext copy once the secure write succeeded.
        if (await writeKeychainToken(legacy)) await store.removeItem(TOKEN_KEY);
        return legacy;
      }
    } catch {
      /* ignore */
    }
    return memoryToken;
  },

  async setToken(token: string): Promise<void> {
    memoryToken = token;
    await writeKeychainToken(token);
    try {
      await store.removeItem(TOKEN_KEY); // never leave a plaintext copy behind
    } catch {
      /* best-effort */
    }
  },

  /** Cache the last-known user so the app can render instantly on cold start. */
  async getUser<T>(): Promise<T | null> {
    try {
      const raw = await store.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },

  async setUser(user: unknown): Promise<void> {
    try {
      await store.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      /* best-effort */
    }
  },

  async clear(): Promise<void> {
    memoryToken = null;
    try {
      await Keychain.resetGenericPassword(KEYCHAIN_OPTIONS);
    } catch {
      /* best-effort */
    }
    try {
      await store.removeItem(TOKEN_KEY);
      await store.removeItem(USER_KEY);
    } catch {
      /* best-effort */
    }
  },

  /** Generic string get/set for small preferences (language, flags, …). */
  async getItem(key: string): Promise<string | null> {
    try {
      return await store.getItem(key);
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      await store.setItem(key, value);
    } catch {
      /* best-effort */
    }
  },
};
