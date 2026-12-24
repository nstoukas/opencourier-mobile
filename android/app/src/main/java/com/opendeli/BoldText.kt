package com.opendeli

import android.app.Activity
import android.content.res.Configuration
import android.os.Build

/**
 * Row 353: this screen ignores the phone's "Bold text" setting.
 *
 * React Native 0.74 measures a text with thin letters. Where a style names no weight, Android then
 * draws it with thick ones: the text no longer fits the room measured for it, and its last word is
 * cut off, which can be part of an address. Texts whose style names a weight, nearly all of ours,
 * never followed the setting anyway. A whole word matters more than a thick one.
 *
 * Call it from `attachBaseContext`, the only moment Android lets a screen replace a phone setting.
 */
fun Activity.ignoreBoldTextSetting() {
  // The setting exists since Android 12.
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
    // Only what is set here is replaced; the font size, the language and the rest stay the phone's.
    applyOverrideConfiguration(Configuration().apply { fontWeightAdjustment = 0 })
  }
}
