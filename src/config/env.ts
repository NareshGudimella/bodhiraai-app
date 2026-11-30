import { Platform } from 'react-native';

/**
 * Single source of truth for backend connectivity. Three hosts, which are all
 * the same in production (https://bodhiraai.com) and differ locally:
 *   - API_HOST:   the API (`/api/v1`). Locally the NestJS app in
 *                 `../bodhiraai-api` (`npm run start:dev`, port 4000).
 *   - WEB_HOST:   web pages the app links to (`/help`, `/terms`, `/privacy`).
 *                 Locally the Next.js app in `../bodhiraai-ui` (port 3000).
 *   - MEDIA_HOST: relative file paths on our host. Uploads come back as absolute
 *                 URLs (R2) or signed `/files/...` links; legacy-app files
 *                 (`/media/...`, `/cloud/...`) are not carried over (2026-11-30).
 * Because the emulator/simulator runs in its own VM, the host loopback is
 * reached differently per platform:
 *   - Android emulator → `http://10.0.2.2:<port>`
 *   - iOS simulator    → `http://127.0.0.1:<port>`
 *   - Physical device  → your machine's LAN IP, e.g. `http://192.168.1.20:<port>`
 *     (also allow it in android/app/src/main/res/xml/network_security_config.xml,
 *     which only permits cleartext HTTP to localhost, 127.0.0.1 and 10.0.2.2).
 *
 * For a local build, set API_HOST = devHost(4000) and WEB_HOST = devHost(3000).
 */
const PROD_HOST = 'https://bodhiraai.com';

/** The development machine as seen from the emulator/simulator. */
export const devHost = (port: number) =>
  Platform.select({
    android: `http://10.0.2.2:${port}`,
    ios: `http://127.0.0.1:${port}`,
    default: `http://127.0.0.1:${port}`,
  }) ?? `http://127.0.0.1:${port}`;

const API_HOST = PROD_HOST;
const WEB_HOST = PROD_HOST;
const MEDIA_HOST = PROD_HOST;

/**
 * UI-design mode (see `Env.useMock`). Set to `true` to run against the in-memory
 * mock backend. Debug builds only: the release guard below refuses it.
 */
const USE_MOCK = false;

/** `__DEV__` is the React Native global that is `true` in debug builds. */
const IS_DEV = typeof __DEV__ !== 'undefined' ? __DEV__ : false;

/**
 * Release builds (`!__DEV__`) may only talk to https://bodhiraai.com. If a dev
 * host or the mock backend is left in by mistake, fail at startup instead of
 * shipping an app that sends tokens over plain http or to another server.
 */
const RELEASE_HOST = /^https:\/\/(www\.)?bodhiraai\.com$/;
if (!IS_DEV) {
  if (USE_MOCK) {
    throw new Error('Release builds must not use the mock backend (USE_MOCK is true). Fix src/config/env.ts.');
  }
  for (const host of [API_HOST, WEB_HOST, MEDIA_HOST]) {
    if (!RELEASE_HOST.test(host)) {
      throw new Error(`Release builds must use https://bodhiraai.com (got "${host}"). Fix src/config/env.ts.`);
    }
  }
}

export const Env = {
  /**
   * UI-design mode. When true, the app runs against an in-memory mock backend
   * (see `src/api/mock`) and never touches the network — every screen renders
   * with realistic sample data and you can sign in as any role.
   *
   * Set with `USE_MOCK` above (`false` uses the real backend at `apiBaseUrl`
   * below). Release builds refuse to start with it on.
   *
   * Wired to the production backend at https://bodhiraai.com (see `API_HOST`
   * above; switch to `devHost(4000)` for the local API).
   */
  useMock: USE_MOCK,
  /** Fully-qualified API root, e.g. `http://10.0.2.2:4000/api/v1`. */
  apiBaseUrl: `${API_HOST}/api/v1`,
  /** The API's origin, without the `/api/v1` suffix. */
  apiOrigin: API_HOST,
  /** Origin of the web pages the app opens (help, terms, privacy). */
  webOrigin: WEB_HOST,
  /**
   * Origin that relative media URLs (`/media/...`, `/cloud/...`) are resolved
   * against, and the only host the API token is sent to for media.
   */
  mediaOrigin: MEDIA_HOST,
  /**
   * True for local/QA builds. The backend echoes the OTP in `local` env and we
   * surface dev-only banners (e.g. the OTP code) when this is on. `__DEV__` is
   * the React Native global that is `true` in debug builds.
   */
  isLocal: IS_DEV,
  /**
   * Show "Sign in with Phone OTP". Production answers `/auth/otp/send` with
   * 503 `otp_unavailable` (no SMS provider yet), so it's off in release builds
   * and on in debug / mock builds. Turn it on for release once SMS works.
   * (not in legacy)
   */
  phoneOtpLogin: IS_DEV || USE_MOCK,
  /** Sent as the `device` / `X-Device` value on auth + telemetry. */
  device: Platform.OS,
  /** Network timeout for a single request, in milliseconds. */
  requestTimeoutMs: 20000,
} as const;
