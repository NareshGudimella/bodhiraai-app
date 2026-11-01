// security: not in legacy.
// Reports when the screen is being captured (recording, AirPlay, mirroring) and
// when the user takes a screenshot, so JS can cover the app (<ScreenShield>).
// iOS can't block screenshots; it can only tell us one was taken.
#import "RCTScreenShield.h"

#import <UIKit/UIKit.h>

// `UIScreen.mainScreen` / `isCaptured` are deprecated in newer SDKs in favour of
// per-scene APIs, but still work and match the notification we observe.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"

@implementation RCTScreenShield

RCT_EXPORT_MODULE(ScreenShield)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (instancetype)init
{
  if (self = [super init]) {
    NSNotificationCenter *center = [NSNotificationCenter defaultCenter];
    [center addObserver:self
               selector:@selector(captureDidChange:)
                   name:UIScreenCapturedDidChangeNotification
                 object:nil];
    [center addObserver:self
               selector:@selector(userDidTakeScreenshot:)
                   name:UIApplicationUserDidTakeScreenshotNotification
                 object:nil];
  }
  return self;
}

- (void)dealloc
{
  [[NSNotificationCenter defaultCenter] removeObserver:self];
}

- (void)captureDidChange:(NSNotification *)notification
{
  UIScreen *screen = [notification.object isKindOfClass:[UIScreen class]] ? notification.object : UIScreen.mainScreen;
  // The emitter callback is wired when JS first loads the module.
  if (_eventEmitterCallback) {
    [self emitOnCaptureChanged:screen.isCaptured];
  }
}

- (void)userDidTakeScreenshot:(NSNotification *)notification
{
  if (_eventEmitterCallback) {
    [self emitOnScreenshot:@([[NSDate date] timeIntervalSince1970] * 1000.0)];
  }
}

- (void)isCaptured:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  // UIKit state: read it on the main thread.
  dispatch_async(dispatch_get_main_queue(), ^{
    resolve(@(UIScreen.mainScreen.isCaptured));
  });
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeScreenShieldSpecJSI>(params);
}

@end

#pragma clang diagnostic pop
