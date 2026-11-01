# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# ---- Native modules in use (R8 is enabled for release) ----
# React Native / Hermes / Fabric keep rules ship with the RN Gradle plugin and
# the react-android AAR; the rules below cover third-party libraries.

# react-native-keychain (Keystore-backed storage; classes are looked up by the
# bridge and by reflection in the cipher-storage code).
-keep class com.oblador.keychain.** { *; }

# react-native-blob-util (OkHttp-based fetch + fs; JS bridge reflection).
-keep class com.ReactNativeBlobUtil.** { *; }
-dontwarn com.ReactNativeBlobUtil.**
-dontwarn okhttp3.**
-dontwarn okio.**

# react-native-image-crop-picker and its uCrop dependency.
-keep class com.reactnative.ivpusic.imagepicker.** { *; }
-dontwarn com.yalantis.ucrop**
-keep class com.yalantis.ucrop** { *; }
-keep interface com.yalantis.ucrop.** { *; }

# react-native-video (AndroidX Media3 / ExoPlayer).
-keep class com.brentvatne.react.** { *; }
-keep class androidx.media3.** { *; }
-dontwarn androidx.media3.**

# vdocipher-rn-bridge + VdoCipher SDK (lesson video DRM; security: not in legacy).
# The SDK reads Media3's MediaLibraryInfo by reflection (already covered by the
# media3 rule above; kept explicitly as VdoCipher documents it).
-keep class androidx.media3.common.MediaLibraryInfo { *; }
-keep class com.vdocipher.** { *; }
-dontwarn com.vdocipher.**

# @react-native-documents/picker
-keep class com.reactnativedocumentpicker.** { *; }

# Other native modules (TurboModules are resolved by name at runtime).
-keep class org.wonday.orientation.** { *; }
-keep class com.airbnb.android.react.lottie.** { *; }
-keep class com.horcrux.svg.** { *; }
-keep class com.BV.LinearGradient.** { *; }
