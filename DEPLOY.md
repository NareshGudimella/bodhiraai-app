# Releasing the BODHIRA AI mobile app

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

Release builds are signed with an **upload key** that is never stored in this repo. `android/app/build.gradle` reads four settings (from `android/local.properties`, else Gradle properties) and **fails the build** (`verifyReleaseSigning`) if any is missing. There is no fallback to the debug keystore.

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

Locally, in `android/local.properties` (git-ignored, one per machine; it also holds `sdk.dir`). Values there win over Gradle properties:

```properties
BODHIRA_UPLOAD_STORE_FILE=/Users/you/keys/bodhira-upload.jks
BODHIRA_UPLOAD_STORE_PASSWORD=...
BODHIRA_UPLOAD_KEY_ALIAS=bodhira-upload
BODHIRA_UPLOAD_KEY_PASSWORD=...
```

In CI (no local.properties), set them as secret environment variables with the `ORG_GRADLE_PROJECT_` prefix (for example `ORG_GRADLE_PROJECT_BODHIRA_UPLOAD_STORE_PASSWORD`) and write the keystore file from a secret before the build.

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

Phone OTP sign-in is on in every build (`Env.phoneOtpLogin`, 2026-12-06): the code goes out on WhatsApp. Production answers `POST /auth/otp/send` with 503 `otp_unavailable` (the app shows a message) until the WhatsApp integration is enabled with a verification template in the admin panel. `NSAllowsLocalNetworking` (iOS) is added to the built Info.plist for Debug only, by the "Debug-only local networking (ATS)" build phase.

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

## Institution sign-in links (not in legacy, 2026-12-05)

`https://bodhiraai.com/login/<slug>` and `bodhira://login/<slug>` open the app's login screen with that institution's logo and name (`src/utils/loginLink.ts`, `src/context/LoginSchoolContext.tsx`). Only these two shapes are read, only while signed out. The app fetches `GET /api/v1/schools/<slug>/login-branding` (404 or no connection: normal login) and sends `school: <slug>` with `POST /auth/login`. The slug is remembered in AsyncStorage (`@bodhira/login_school`) until the user taps "Not from <name>? Use the standard sign-in".

The custom scheme works as soon as the app is installed. The https links open the app only after the verification files below are live on the website and the app is built with the matching ids:

- **Android** (`applicationId` `com.bodhiraai.app`): `AndroidManifest.xml` has the `autoVerify` filter for `https://bodhiraai.com/login/`. Publish `https://bodhiraai.com/.well-known/assetlinks.json` (served as `application/json`, no redirect). Use the **Play App Signing** SHA-256 (Play Console, Setup, App signing), and add the upload key's too if you test sideloaded release builds:
  ```json
  [{
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.bodhiraai.app",
      "sha256_cert_fingerprints": ["<SHA256_FINGERPRINT>"]
    }
  }]
  ```
- **iOS**: `Info.plist` registers the `bodhira` scheme and `ios/bodhira/bodhira.entitlements` holds `applinks:bodhiraai.com`, and the project uses it (`CODE_SIGN_ENTITLEMENTS = bodhira/bodhira.entitlements`, both configurations, 2026-12-06), but no Apple team or signing is set up yet (bundle id `com.bodhiraai.app`). In Xcode: target bodhira, Signing & Capabilities, pick the team; "Associated Domains" then shows `applinks:bodhiraai.com`. Publish `https://bodhiraai.com/.well-known/apple-app-site-association` (no extension, `application/json`, no redirect):
  ```json
  {
    "applinks": {
      "details": [{
        "appIDs": ["<TEAM_ID>.com.bodhiraai.app"],
        "components": [{ "/": "/login/*" }]
      }]
    }
  }
  ```
  The bundle id is `com.bodhiraai.app`. `SceneDelegate` forwards cold-start and running links to React Native (`Linking`).

Do not add these files to the website until the Team ID and the release fingerprint are known.

Test the custom scheme (use a slug whose sign-in page is enabled; an unknown slug just shows the normal login):

```sh
adb shell am start -a android.intent.action.VIEW -d "bodhira://login/bodhira-demo"
xcrun simctl openurl booted "bodhira://login/bodhira-demo"
```

Android https check once `assetlinks.json` is live: `adb shell pm verify-app-links --re-verify com.bodhiraai.app`, then `adb shell pm get-app-links com.bodhiraai.app` should show `bodhiraai.com: verified`, and `adb shell am start -a android.intent.action.VIEW -d "https://bodhiraai.com/login/bodhira-demo"` opens the app.

## Play Install Referrer: school and referral from /get-app (not in legacy, 2026-12-05)

The website's `/get-app[/<school>]?ref=<code>` sends Android visitors to the Play listing with `&referrer=utm_source%3Dbodhira%26...%26school%3D<slug>%26ref%3D<code>`. On the **first launch only**, the app reads it with Google's Install Referrer library (`com.android.installreferrer:installreferrer:2.2`, `InstallReferrerModule.kt`, JS side `src/native/installReferrer.ts`):

- `school` (`^[a-z0-9][a-z0-9-]{0,79}$`) is handled like an opened login link (branded login, only while signed out).
- `ref` (`^[A-Za-z0-9_-]{3,32}$`) is kept in AsyncStorage (`@bodhira/referral_code`) and sent as `referral_code` with step 1 of the student sign-up (`POST /auth/signup/start`, 2026-12-06). The API ignores invalid values.
- Everything else (`utm_*`) is ignored. Any error, no Play Store, not installed from Play, or an 8 s timeout means "no referrer": the app starts normally. iOS does nothing. The "checked" flag is `@bodhira/install_referrer_checked`.

### Testing

The referrer exists only for installs **from Google Play**, so sideloaded APKs and `adb install` give nothing.

1. Upload a build to the **internal testing** track and add your Google account as a tester.
2. Open the opt-in link on a phone, then open `https://<site>/get-app/<slug>?ref=TEST123` in the phone's browser (Android UA, so it redirects to the Play listing with the `referrer`). Install from Play (uninstall any earlier copy first, and clear the Play Store cache if the old listing shows), open the app: the branded login for `<slug>` shows, and `TEST123` goes out with the student sign-up.
3. Re-test: uninstall, then install again from the link. A reopened app does not re-read the referrer.
4. Without Play, simulate the referrer broadcast is not possible for this API; to check the website side, run `curl -sI -A "Mozilla/5.0 (Linux; Android 14)" "https://<site>/get-app/<slug>?ref=TEST123"` and read the `location` header.
5. Logs: `adb logcat -s ReactNativeJS:V InstallReferrer:V` (the library logs under `InstallReferrerClient`: `adb logcat | grep -i installreferrer`). To see what is stored, use a debug build and `adb shell run-as com.bodhiraai.app ls databases` (AsyncStorage keys are in `RKStorage`). To retest first launch on a debug build: `adb shell pm clear com.bodhiraai.app`.

## Push notifications (Firebase Cloud Messaging)

not in legacy (2026-12-06). Both config files must be present for a build: `android/app/google-services.json` and `ios/bodhira/GoogleService-Info.plist` (not secret; the Xcode project already bundles the plist). iOS needs `pod install` with dynamic frameworks (the Podfile sets it; Firebase comes through Swift Package Manager). `aps-environment` in `ios/bodhira/bodhira.entitlements` is `development`; Xcode switches it to production when archiving with a distribution profile, and the APNs key must be uploaded in the Firebase console. Android shows notification messages in FCM's default channel (react-native-firebase leaves the channel id empty; set `messaging_android_notification_channel_id` in firebase.json to change it).
