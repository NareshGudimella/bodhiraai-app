This is a new [**React Native**](https://reactnative.dev) project, bootstrapped using [`@react-native-community/cli`](https://github.com/react-native-community/cli).

# Getting Started

> **Note**: Make sure you have completed the [Set Up Your Environment](https://reactnative.dev/docs/set-up-your-environment) guide before proceeding.

## Step 1: Start Metro

First, you will need to run **Metro**, the JavaScript build tool for React Native.

To start the Metro dev server, run the following command from the root of your React Native project:

```sh
# Using npm
npm start

# OR using Yarn
yarn start
```

## Step 2: Build and run your app

With Metro running, open a new terminal window/pane from the root of your React Native project, and use one of the following commands to build and run your Android or iOS app:

### Android

```sh
# Using npm
npm run android

# OR using Yarn
yarn android
```

### iOS

For iOS, remember to install CocoaPods dependencies (this only needs to be run on first clone or after updating native deps).

The first time you create a new project, run the Ruby bundler to install CocoaPods itself:

```sh
bundle install
```

Then, and every time you update your native dependencies, run:

```sh
bundle exec pod install
```

For more information, please visit [CocoaPods Getting Started guide](https://guides.cocoapods.org/using/getting-started.html).

```sh
# Using npm
npm run ios

# OR using Yarn
yarn ios
```

If everything is set up correctly, you should see your new app running in the Android Emulator, iOS Simulator, or your connected device.

This is one way to run your app — you can also build it directly from Android Studio or Xcode.

## Who can sign in

Every role except Bodhira's own staff: **students, teachers, parents and School Admins** (`admin`). `AuthContext` (`isMobileRole`) refuses **Super Admin** (`super_admin`), **content managers** (`content_manager`) and **web admins** (`web_admin`): their work is the platform and the website CMS, on [bodhiraai.com](https://bodhiraai.com). A refused login revokes the token the server just issued and stores nothing; a cached session for one of those roles is cleared on start.

School Admins get their own area (`src/navigation/AdminNavigator.tsx`, `src/screens/admin/`): dashboard, users (with seat limits and parent links), classes, content (watch lessons; no progress is saved), curricula (opt in or out), read-only subjects, analytics and profile. Its strings are in the `admin` translation namespace.

## Protected media (security: not in legacy)

- **Lesson videos** with `playback: "hls"` play self-hosted AES-128 HLS in `react-native-video` (`GET /lessons/{id}/playback` gives the URL, a watermark email and `expires_at`; requested when the user presses play; a playback/key 403 or an expired token requests a new playback and resumes, giving up after 2 tries; 3 moving watermark copies; on iOS the video pauses and is covered while the screen is captured). See `docs/video-hls-contract.md` in the workspace.
- **Screenshots and recordings:** Android sets `FLAG_SECURE` app-wide, for every role including School Admins (screenshots, recordings and the recents thumbnail are blank, in debug builds too). On iOS, `<ScreenShield>` (native side in `modules/screen-shield`, linked through `react-native.config.js`) hides the app while the screen is recorded or mirrored and shows a notice after a screenshot.
- **Private files** come as signed links that expire after about 30 minutes; always use the URL from the latest API response.

Release and setup details: [DEPLOY.md](DEPLOY.md).

## Step 3: Modify your app

Now that you have successfully run the app, let's make changes!

Open `App.tsx` in your text editor of choice and make some changes. When you save, your app will automatically update and reflect these changes — this is powered by [Fast Refresh](https://reactnative.dev/docs/fast-refresh).

When you want to forcefully reload, for example to reset the state of your app, you can perform a full reload:

- **Android**: Press the <kbd>R</kbd> key twice or select **"Reload"** from the **Dev Menu**, accessed via <kbd>Ctrl</kbd> + <kbd>M</kbd> (Windows/Linux) or <kbd>Cmd ⌘</kbd> + <kbd>M</kbd> (macOS).
- **iOS**: Press <kbd>R</kbd> in iOS Simulator.

## Congratulations! :tada:

You've successfully run and modified your React Native App. :partying_face:

### Now what?

- If you want to add this new React Native code to an existing application, check out the [Integration guide](https://reactnative.dev/docs/integration-with-existing-apps).
- If you're curious to learn more about React Native, check out the [docs](https://reactnative.dev/docs/getting-started).

# Troubleshooting

If you're having issues getting the above steps to work, see the [Troubleshooting](https://reactnative.dev/docs/troubleshooting) page.

# Learn More

To learn more about React Native, take a look at the following resources:

- [React Native Website](https://reactnative.dev) - learn more about React Native.
- [Getting Started](https://reactnative.dev/docs/environment-setup) - an **overview** of React Native and how setup your environment.
- [Learn the Basics](https://reactnative.dev/docs/getting-started) - a **guided tour** of the React Native **basics**.
- [Blog](https://reactnative.dev/blog) - read the latest official React Native **Blog** posts.
- [`@facebook/react-native`](https://github.com/facebook/react-native) - the Open Source; GitHub **repository** for React Native.
