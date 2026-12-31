package com.opendeli

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.UIManagerModule

/**
 * What measuring the app needs from Android (row 433). JavaScript reaches it as NativeModules.Measure, through
 * src/utilities/config.ts and src/hooks/useReportReady.ts. It stores nothing and sends nothing anywhere.
 */
class MeasureModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "Measure"

  // Constants are handed over once, when JavaScript first reads the module. True only in the measuring build
  // (`measure` in app/build.gradle), fixed when the app is built, so nothing on the phone can change it.
  override fun getConstants(): Map<String, Any> = mapOf("isMeasureBuild" to BuildConfig.MEASURE_BUILD)

  /**
   * Tells Android the first real screen is up. Android writes how long that took since the start in the phone's own
   * log, and nowhere else. Without it Android only knows the first frame, which here is still an empty screen.
   *
   * JavaScript calls this when it has decided what the screen holds; Android has not made it yet. `addUIBlock` waits
   * in the same line as the screen's views, so it runs once they exist, and `post` runs after the frame that draws them.
   */
  @ReactMethod
  fun reportReady() {
    val activity = reactContext.currentActivity ?: return
    val screens = reactContext.getNativeModule(UIManagerModule::class.java) ?: return
    screens.addUIBlock {
      activity.window.decorView.post { activity.reportFullyDrawn() }
    }
  }
}
