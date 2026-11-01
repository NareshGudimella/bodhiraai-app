/**
 * Codegen spec for the iOS screen-shield TurboModule (security: not in legacy).
 * iOS only: Android blanks screenshots, recordings and the recents thumbnail
 * with FLAG_SECURE in MainActivity, so the module isn't linked there and
 * `get()` returns null.
 */
import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** `UIScreen.isCaptured`: recording, AirPlay or mirroring is active. */
  isCaptured(): Promise<boolean>;
  /** `UIScreen.capturedDidChangeNotification`, with the new captured state. */
  readonly onCaptureChanged: CodegenTypes.EventEmitter<boolean>;
  /** `UIApplication.userDidTakeScreenshotNotification`, with the time in ms. */
  readonly onScreenshot: CodegenTypes.EventEmitter<number>;
}

export default TurboModuleRegistry.get<Spec>('ScreenShield');
