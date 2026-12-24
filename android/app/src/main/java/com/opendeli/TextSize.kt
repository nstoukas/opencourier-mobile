package com.opendeli

import android.view.ViewGroup
import com.facebook.react.ReactActivity
import com.facebook.react.ReactRootView
import com.facebook.react.modules.deviceinfo.DeviceInfoModule
import com.facebook.react.uimanager.DisplayMetricsHolder
import com.facebook.react.uimanager.ReactShadowNode
import com.facebook.react.uimanager.UIManagerModule
import com.facebook.react.views.text.ReactTextShadowNode

/**
 * Row 286: draws the text on this screen again at the phone's new font size.
 *
 * The manifest asks Android not to rebuild the screen when the font size changes, so the rider stays
 * where they were and keeps what they had typed. React Native 0.74 however works a text's size out
 * only when it measures that text, so the texts already on the screen would stay small until the app
 * was closed. This marks each of them to be measured again.
 *
 * "Shadow nodes" are React Native's own copy of the screen, used to work out the layout. They belong
 * to the native modules thread, so they are only touched there.
 */
fun ReactActivity.redrawTextAtPhoneFontSize() {
  val root = findViewById<ViewGroup>(android.R.id.content)?.getChildAt(0) as? ReactRootView ?: return
  // Nothing to do while JavaScript is still starting, or when no screen of the app is up: Android
  // updates the metrics React Native reads in place, so the first draw already uses the new size.
  val reactContext = root.currentReactContext ?: return
  DisplayMetricsHolder.initDisplayMetrics(applicationContext)
  // Row 379: React Native tells JavaScript the new size only when the app comes back to the front. With
  // the app in front (the font size tile in Android's quick settings) buttons that stack at large letters
  // stayed side by side, with cut words. This is the check it runs on coming back.
  reactContext.getNativeModule(DeviceInfoModule::class.java)?.onHostResume()
  reactContext.runOnNativeModulesQueueThread {
    val ui = reactContext.getNativeModule(UIManagerModule::class.java)?.uiImplementation
    val rootNode = ui?.resolveShadowNode(root.rootViewTag)
    if (ui != null && rootNode != null) {
      measureTextAgain(rootNode)
      // -1 is React Native's own "not part of a batch from JavaScript".
      ui.dispatchViewUpdates(-1)
    }
  }
}

// `ReactShadowNode<*>` means a shadow node of any kind.
private fun measureTextAgain(node: ReactShadowNode<*>) {
  if (node is ReactTextShadowNode) {
    node.markUpdated()
  }
  for (index in 0 until node.childCount) {
    measureTextAgain(node.getChildAt(index))
  }
}
