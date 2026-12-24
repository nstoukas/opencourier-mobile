package com.opendeli

import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /** Row 353: before anything is drawn, so that bold text cuts no words. */
  override fun attachBaseContext(newBase: Context?) {
    super.attachBaseContext(newBase)
    ignoreBoldTextSetting()
  }

  /**
   * Row 286: start with no saved state, always. When Android rebuilds this screen (a changed
   * display size, or coming back after Android ended the app to free memory) it hands over the old
   * screens it had saved, and react-native-screens refuses them by crashing ("Screen fragments
   * should never be restored"). JavaScript draws every screen again by itself, so nothing is lost
   * by dropping them: this is the fix that library asks for.
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
    reportKeyboardHeightChanges()
  }

  /** Row 286: a setting the manifest's `configChanges` names changed, and this screen stays up. */
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    redrawTextAtPhoneFontSize()
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "OpenCourier"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
