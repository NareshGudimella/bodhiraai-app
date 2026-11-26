# Releasing the Bodhira mobile app

## Build environment (JDK 17)

The Android build needs a **JDK 17** toolchain. `android/gradle.properties` doesn't pin a JDK path (an earlier Windows-only `org.gradle.java.installations.paths=C:/Users/...` pin was removed because it broke builds on other machines). Gradle auto-detects installed JDKs (`JAVA_HOME`, the OS's standard JDK folders, SDKMAN/asdf, `~/.gradle/jdks`); toolchain auto-download stays off because the bundled Foojay resolver crashes on Gradle 9.

If Gradle can't find a JDK 17, point it at one per machine, never in the repo:

```sh
# one build
cd android && ./gradlew :app:assembleDebug -Dorg.gradle.java.home=/path/to/jdk-17
# or permanently, in ~/.gradle/gradle.properties
org.gradle.java.installations.paths=/path/to/jdk-17
```

## CI

`.github/workflows/ci.yml` runs on every push and pull request: `npm ci`, `npx tsc --noEmit`, `npx eslint .`, `npx jest`, `npm run i18n:check`. It doesn't build Android or iOS and uses no secrets.

## Android release signing

Release builds are signed with an **upload key** that is never stored in this repo. `android/app/build.gradle` reads four Gradle properties and **fails the build** (`verifyReleaseSigning`) if any is missing. There is no fallback to the debug keystore.

| Property | Meaning |
|---|---|
| `BODHIRA_UPLOAD_STORE_FILE` | Absolute path to the upload keystore (`.jks`) |
| `BODHIRA_UPLOAD_STORE_PASSWORD` | Keystore password |
| `BODHIRA_UPLOAD_KEY_ALIAS` | Key alias |
| `BODHIRA_UPLOAD_KEY_PASSWORD` | Key password |

### 1. Create the upload keystore (once, outside the repo)

```sh
keytool -genkeypair -v -storetype PKCS12 \
  -keystore ~/keys/bodhira-upload.jks \
  -alias bodhira-upload -keyalg RSA -keysize 2048 -validity 10000
```

Back the file and both passwords up in a password manager. Never commit them.

### 2. Provide the properties

Locally, in `~/.gradle/gradle.properties` (user level, not the repo):

```properties
BODHIRA_UPLOAD_STORE_FILE=/Users/you/keys/bodhira-upload.jks
BODHIRA_UPLOAD_STORE_PASSWORD=...
BODHIRA_UPLOAD_KEY_ALIAS=bodhira-upload
BODHIRA_UPLOAD_KEY_PASSWORD=...
```

In CI, set them as secret environment variables with the `ORG_GRADLE_PROJECT_` prefix (for example `ORG_GRADLE_PROJECT_BODHIRA_UPLOAD_STORE_PASSWORD`) and write the keystore file from a secret before the build.

### 3. Build

```sh
cd android && ./gradlew bundleRelease     # AAB for Google Play
cd android && ./gradlew assembleRelease   # APK for local testing
```

R8 (code shrinking) is on for release; keep rules for the native modules are in `android/app/proguard-rules.pro`. Smoke-test a release build on a real device (sign in as a student and as a School Admin, play an encrypted-HLS lesson video and a plain-URL one, download a report, pick an avatar, check that a screenshot comes out blank) before uploading.

### 4. Play App Signing

Enrol the app in **Play App Signing** (Play Console, Setup, App signing). Google holds the app signing key; the keystore above is only the **upload key**. For a new app, upload the first AAB signed with it and accept enrolment. If the upload key is lost or leaked, request an upload key reset in Play Console; the app signing key is unaffected.

## Roles allowed in the app

Students, teachers, parents and School Admins (`admin`) sign in. Super Admin, content managers and web admins are refused at sign-in with `web_only_role` (the token is revoked, nothing is stored) and work on the website. The School Admin area uses these API routes, all under `/api/v1`: `/admin/home`, `/admin/users` (+ `/seats`, `/:id`, `/:id/toggle`, `/:id/links`), `/admin/classes` (+ `/:id`, `/:id/options`, students and subjects), `GET /admin/subjects` (read-only: writes answer 403), `/admin/content`, `/admin/syllabi` (+ `/:id/toggle`), `/admin/analytics`, and `GET /lessons/:id/playback` for watching lessons. Release smoke test for this role: sign in as a School Admin, open Content and play an HLS lesson, toggle a curriculum, and check that a Super Admin login is refused.

## Release builds talk to production only

In a release build (`!__DEV__`), `src/config/env.ts` throws at startup unless every host is `https://bodhiraai.com`, and also if `USE_MOCK` (the in-memory mock backend) is on.

Phone OTP sign-in is hidden in release builds (`Env.phoneOtpLogin`, on in debug and mock builds) because production answers `POST /auth/otp/send` with 503 `otp_unavailable`. Turn it on in `src/config/env.ts` once SMS delivery works. `NSAllowsLocalNetworking` (iOS) is added to the built Info.plist for Debug only, by the "Debug-only local networking (ATS)" build phase.

## Protected media (security: not in legacy)

Shared contract: lesson videos play as self-hosted encrypted HLS with a moving watermark, private files come as short-lived signed links, and the screen is protected app-wide.

### HLS player (`react-native-video@6.19.x`)

- A lesson with `playback: "hls"` fetches `GET /api/v1/lessons/{id}/playback` (`{ type: "hls", url, watermark, expires_at }`) when the user presses play (not on screen open) and plays `url` in `react-native-video` (AVPlayer / ExoPlayer fetch the AES-128 key themselves; the token is in the URL, no Authorization header). One active stream per account: a playback/key 403 (`onError`) or playing past `expires_at` requests a new playback and resumes at the same position, giving up after 2 tries; 429 `playback_limit` shows a rate-limit message. The watermark (3 copies, moving every 3 s) floats over the video, also in our own fullscreen. While iOS reports the screen as captured the video is paused and covered, and resumes only by pressing play once capture stops. Picture-in-picture is not entered and external playback is off. 409 `video_processing` / `video_failed` get their own states. `playback: "url"` plays `content_url`. There is no offline download.
- No extra native setup: the library is autolinked (`bundle exec pod install` on iOS). Playback needs the API's HLS routes, so it can't be checked against production before they ship.

### Screen protection

- **Android:** `MainActivity` sets `FLAG_SECURE`, so screenshots, screen recordings, casting and the recents thumbnail are blank for the whole app, every role's screens included (RN modals inherit the flag). This applies to debug builds too: store-listing screenshots can't be captured from the app.
- **iOS** can't block capture. The local TurboModule in `modules/screen-shield` (linked through `react-native.config.js`, iOS only) reports `UIScreen.isCaptured` changes and screenshots; `<ScreenShield>` in `App.tsx` wraps `AppNavigator`, so it covers every role's screens (School Admin ones included) while the screen is recorded, mirrored or on AirPlay, and shows a short notice after a screenshot.

### Signed file links

Avatars, logos, thumbnails, lesson PDFs, attachments and submissions come back as absolute `https://bodhiraai.com/files/...?exp=...&sig=...` links that expire after about 30 minutes. The app uses the URL from the latest response, never stores it, and doesn't attach the bearer token to it. For a local API, set its `FILES_BASE_URL` to a host the emulator can reach (for example `http://10.0.2.2:4000`).
