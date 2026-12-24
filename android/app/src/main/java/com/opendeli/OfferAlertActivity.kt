package com.opendeli

import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * The screen an offer alert opens (row 58, spec 0003): over the lock screen when the
 * phone is locked (the full screen alert), or on top of the app when the rider taps the
 * alert. It draws only the React component "OfferAlert", which shows the offer card's
 * facts from the push message itself. It is a separate activity from MainActivity on
 * purpose: only this one may show over the lock screen, so nobody holding a locked
 * phone can reach the rest of the app (earnings, a customer's address on a job).
 */
class OfferAlertActivity : ReactActivity() {

  /** Row 353: before anything is drawn, so that bold text cuts no words. */
  override fun attachBaseContext(newBase: Context?) {
    super.attachBaseContext(newBase)
    ignoreBoldTextSetting()
  }

  override fun getMainComponentName(): String = "OfferAlert"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  /**
   * Android reuses this screen (it is `singleInstance`) when another alert opens it while
   * it is still alive: the rider pressed Home on it, or a second offer arrived. The new
   * alert comes as a new intent. Keeping it as the screen's intent lets notifee read the
   * right alert; OfferAlertModule then tells the screen to show it.
   */
  override fun onNewIntent(intent: Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    // Row 286: no saved state, for the same reason as in MainActivity.
    super.onCreate(null)
    // The manifest sets showWhenLocked and turnScreenOn, which Android reads from
    // version 8.1 (API 27). Older phones need the same as window flags.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1) {
      @Suppress("DEPRECATION")
      window.addFlags(
          WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
              WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
  }

  /** Row 286: the rider changed the font size with the alert up; keep it up, with bigger text. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    redrawTextAtPhoneFontSize()
  }
}
