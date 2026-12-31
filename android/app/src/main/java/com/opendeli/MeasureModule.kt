package com.opendeli

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil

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
   */
  @ReactMethod
  fun reportReady() {
    val activity = reactContext.currentActivity ?: return
    UiThreadUtil.runOnUiThread { activity.reportFullyDrawn() }
  }
}
