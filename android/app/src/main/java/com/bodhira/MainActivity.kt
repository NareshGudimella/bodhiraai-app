package com.bodhira

import android.os.Bundle
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  override fun getMainComponentName(): String = "bodhira"

  override fun onCreate(savedInstanceState: Bundle?) {
    // security: not in legacy. FLAG_SECURE on the whole app: screenshots, screen
    // recordings, casting and the recents thumbnail come out blank. Set before
    // super.onCreate so the first frame is already protected; RN modals copy the
    // flag from this window.
    window.setFlags(
        WindowManager.LayoutParams.FLAG_SECURE,
        WindowManager.LayoutParams.FLAG_SECURE,
    )
    super.onCreate(savedInstanceState)
  }

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  // RN 0.73+ new architecture (ReactHost / Fabric) forwards config changes
  // automatically via super.onConfigurationChanged — no manual bridge call needed.
  // The old reactInstanceManager?.onConfigurationChanged pattern was Bridge-only
  // and causes a crash on the new arch when an orientation change triggers it.
}
