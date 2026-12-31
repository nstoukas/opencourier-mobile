package com.opendeli

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import io.invertase.firebase.messaging.ReactNativeFirebaseMessagingReceiver

/**
 * Takes an offer push from the cable instead of from Google (row 433), because push is off on dev until the co-op has
 * its own Firebase project. It hands the message to the same receiver a real push goes to, so everything after that
 * is what a rider's phone does. Exists only in the measuring build.
 */
class MeasurePushReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    ReactNativeFirebaseMessagingReceiver().onReceive(context, intent)
  }
}
