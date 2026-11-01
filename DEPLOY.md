# Releasing the Bodhira mobile app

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

R8 (code shrinking) is on for release; keep rules for the native modules are in `android/app/proguard-rules.pro`. Smoke-test a release build (sign in, play a lesson video, download a report, pick an avatar) before uploading.

### 4. Play App Signing

Enrol the app in **Play App Signing** (Play Console, Setup, App signing). Google holds the app signing key; the keystore above is only the **upload key**. For a new app, upload the first AAB signed with it and accept enrolment. If the upload key is lost or leaked, request an upload key reset in Play Console; the app signing key is unaffected.

## Release builds talk to production only

In a release build (`!__DEV__`), `src/config/env.ts` throws at startup unless every host is `https://bodhiraai.com`. `NSAllowsLocalNetworking` (iOS) is added to the built Info.plist for Debug only, by the "Debug-only local networking (ATS)" build phase.
