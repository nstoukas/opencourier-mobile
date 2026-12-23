package com.opendeli

import android.graphics.Rect
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import com.facebook.react.ReactActivity
import com.facebook.react.ReactRootView
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.PixelUtil

/**
 * Row 339: tells JavaScript when the open keyboard changes its height. The keyboard for a password
 * has one more row than the one for an email, and React Native says "the keyboard is here" only
 * when it opens (ReactRootView.checkForKeyboardEvents, Android 11 and later). Moving from the email
 * to the password then left the Log in button half under the keyboard.
 *
 * It sends React Native's own event again with the new size, so `KeyboardAvoidingView` moves by
 * itself and no screen needs to know.
 */
fun ReactActivity.reportKeyboardHeightChanges() {
  // Older Androids take React Native's other path, which does notice a new height.
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
  val decor: View = window.decorView
  // `null`: no keyboard. 0: one that floats over the screen and takes no room.
  var lastHeight: Int? = null
  decor.viewTreeObserver.addOnGlobalLayoutListener {
    val insets = decor.rootWindowInsets ?: return@addOnGlobalLayoutListener
    val height =
        if (insets.isVisible(WindowInsets.Type.ime()))
            maxOf(
                0,
                insets.getInsets(WindowInsets.Type.ime()).bottom -
                    insets.getInsets(WindowInsets.Type.systemBars()).bottom)
        else null
    val before = lastHeight
    lastHeight = height
    if (before != null && height != null && height != before) {
      val visible = Rect().also { decor.getWindowVisibleDisplayFrame(it) }
      sendKeyboardShown(visible, height)
    }
  }
}

/** The same contents React Native itself sends (ReactRootView.createKeyboardEventPayload). */
private fun ReactActivity.sendKeyboardShown(visible: Rect, height: Int) {
  fun dp(pixels: Int) = PixelUtil.toDIPFromPixel(pixels.toFloat()).toDouble()
  val end =
      Arguments.createMap().apply {
        putDouble("screenY", dp(visible.bottom))
        putDouble("screenX", dp(visible.left))
        putDouble("width", dp(visible.width()))
        putDouble("height", dp(height))
      }
  val event =
      Arguments.createMap().apply {
        putMap("endCoordinates", end)
        putString("easing", "keyboard")
        putDouble("duration", 0.0)
      }
  val root = findViewById<ViewGroup>(android.R.id.content)?.getChildAt(0) as? ReactRootView
  // Gone while the screen is being closed, and with no JavaScript yet while it starts.
  if (root == null || !root.hasActiveReactInstance()) return
  root.currentReactContext
      ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      ?.emit("keyboardDidShow", event)
}
