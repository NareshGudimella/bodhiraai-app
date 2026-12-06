/* eslint-disable no-undef */
/**
 * Jest mocks for the native modules the app depends on. These let the smoke
 * test render the full app (navigation + providers) in a Node test environment.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest'),
);

// Full safe-area mock — the package's own mock omits SafeAreaView, which the
// app uses on nearly every screen.
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    SafeAreaProvider: ({ children }) => React.createElement(React.Fragment, null, children),
    SafeAreaView: ({ children, ...props }) => React.createElement(View, props, children),
    SafeAreaInsetsContext: React.createContext(insets),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { insets, frame },
  };
});

// Pure-JS stand-ins for view-only native components.
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('react-native-video', () => 'Video');

// Native file modules (assignment upload picker, authenticated report download).
jest.mock('react-native-blob-util', () => ({
  __esModule: true,
  default: { fs: { dirs: { CacheDir: '/cache', DocumentDir: '/docs' } }, config: jest.fn(), open: {} },
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  isErrorWithCode: jest.fn(() => false),
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED', IN_PROGRESS: 'ASYNC_OP_IN_PROGRESS' },
  types: {},
}));

// Screen-orientation lock (video player). The real module builds a NativeEventEmitter
// on import, which needs the native side.
jest.mock('react-native-orientation-locker', () => {
  const noop = jest.fn();
  return {
    __esModule: true,
    default: {
      lockToPortrait: noop,
      lockToLandscape: noop,
      lockToLandscapeLeft: noop,
      lockToLandscapeRight: noop,
      unlockAllOrientations: noop,
      getOrientation: jest.fn(cb => cb && cb('PORTRAIT')),
      addOrientationListener: noop,
      removeOrientationListener: noop,
      addDeviceOrientationListener: noop,
      removeDeviceOrientationListener: noop,
    },
  };
});

// Avatar picker / cropper (TurboModule, no JS fallback).
jest.mock('react-native-image-crop-picker', () => ({
  __esModule: true,
  default: { openPicker: jest.fn(), openCamera: jest.fn(), openCropper: jest.fn(), clean: jest.fn() },
}));

// Keychain / Keystore token storage: in-memory stand-in.
jest.mock('react-native-keychain', () => {
  const items = new Map();
  return {
    __esModule: true,
    ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly' },
    setGenericPassword: jest.fn(async (username, password, o) => {
      items.set((o && o.service) || '', { username, password });
      return { service: (o && o.service) || '', storage: 'mock' };
    }),
    getGenericPassword: jest.fn(async o => {
      const v = items.get((o && o.service) || '');
      return v ? { ...v, service: (o && o.service) || '', storage: 'mock' } : false;
    }),
    resetGenericPassword: jest.fn(async o => {
      items.delete((o && o.service) || '');
      return true;
    }),
  };
});

// iOS screen-shield TurboModule (security: not in legacy). Tests drive it with
// `__emitCapture(bool)` / `__emitScreenshot()`.
jest.mock('./modules/screen-shield/src/NativeScreenShield', () => {
  const capture = new Set();
  const screenshot = new Set();
  const add = (set, fn) => {
    set.add(fn);
    return { remove: () => set.delete(fn) };
  };
  return {
    __esModule: true,
    default: {
      isCaptured: jest.fn(async () => false),
      onCaptureChanged: fn => add(capture, fn),
      onScreenshot: fn => add(screenshot, fn),
      __emitCapture: captured => capture.forEach(fn => fn(captured)),
      __emitScreenshot: () => screenshot.forEach(fn => fn(Date.now())),
    },
  };
});

// Firebase Cloud Messaging (push notifications): tests drive it through the mock's jest.fn()s.
jest.mock('@react-native-firebase/messaging', () => {
  const m = {
    requestPermission: jest.fn(async () => 1),
    getToken: jest.fn(async () => 'fcm-token'),
    deleteToken: jest.fn(async () => {}),
    onTokenRefresh: jest.fn(() => () => {}),
    onMessage: jest.fn(() => () => {}),
    onNotificationOpenedApp: jest.fn(() => () => {}),
    getInitialNotification: jest.fn(async () => null),
  };
  return {
    __esModule: true,
    __mock: m,
    AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
    getMessaging: () => ({}),
    requestPermission: (_, ...a) => m.requestPermission(...a),
    getToken: (_, ...a) => m.getToken(...a),
    deleteToken: (_, ...a) => m.deleteToken(...a),
    onTokenRefresh: (_, ...a) => m.onTokenRefresh(...a),
    onMessage: (_, ...a) => m.onMessage(...a),
    onNotificationOpenedApp: (_, ...a) => m.onNotificationOpenedApp(...a),
    getInitialNotification: (_, ...a) => m.getInitialNotification(...a),
  };
});
