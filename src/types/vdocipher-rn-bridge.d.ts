/**
 * Types for the parts of vdocipher-rn-bridge@2.0.1 the app uses (security: not
 * in legacy). The package ships raw .ts/.tsx sources that don't type-check
 * under this project's settings, so tsconfig `paths` points the import here;
 * Metro still bundles the real package. Shapes copied from its `type.ts`.
 */
declare module 'vdocipher-rn-bridge' {
  import { Component } from 'react';
  import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

  export interface OtpEmbedInfo {
    otp: string;
    playbackInfo: string;
    enableAutoResume?: boolean | null;
    resumeTimeMs?: number | null;
    preferredCaptionsLanguage?: string | null;
    customPlayerId?: string | null;
    /** Android only; the SDK treats a missing value as true. */
    allowAdbDebugging?: boolean;
    maxVideoBitrateKbps?: number | null;
  }

  export interface ErrorDescription {
    errorCode: number;
    errorMsg: string;
    httpStatusCode: number;
  }

  export interface MediaInfo {
    mediaId: string;
    type: string;
    title: string;
    description: string;
    /** Milliseconds. */
    duration: number;
  }

  export interface VdoPlayerProps extends ViewProps {
    embedInfo: OtpEmbedInfo;
    showNativeControls?: boolean;
    autoPlay?: boolean;
    style?: StyleProp<ViewStyle & { resizeMode?: string }>;
    onInitializationSuccess?: (event: { restored: boolean }) => void;
    onInitializationFailure?: (event: { errorDescription: ErrorDescription }) => void;
    onLoading?: (event: { embedInfo: OtpEmbedInfo }) => void;
    onLoaded?: (event: { embedInfo: OtpEmbedInfo; mediaInfo: MediaInfo }) => void;
    onLoadError?: (event: { embedInfo: OtpEmbedInfo; errorDescription: ErrorDescription }) => void;
    onPlayerStateChanged?: (event: { playWhenReady: boolean; playerState: string }) => void;
    /** `currentTime` in milliseconds. */
    onProgress?: (event: { currentTime: number }) => void;
    onBufferUpdate?: (event: { bufferTime: number }) => void;
    onPlaybackSpeedChanged?: (playbackSpeed: number) => void;
    onMediaEnded?: (event: { embedInfo: OtpEmbedInfo }) => void;
    onError?: (event: { embedInfo: OtpEmbedInfo; errorDescription: ErrorDescription }) => void;
    onEnterFullscreen?: () => void;
    onExitFullscreen?: () => void;
  }

  export class VdoPlayerView extends Component<VdoPlayerProps> {
    seek(seekTargetMs: number): void;
    play(): void;
    pause(): void;
    setPlaybackSpeed(speed: number): void;
    /** Native-controls player only. */
    enterFullscreenV2(): void;
    /** Native-controls player only. */
    exitFullscreenV2(): void;
  }
}
