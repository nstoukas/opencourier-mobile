package com.opendeli

import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * The little the offer alert needs from Android that no installed library gives
 * (row 58, spec 0003): whether the phone will ring (ringer mode, Do Not Disturb),
 * whether full screen alerts are allowed and the setting that allows them, the sound
 * settings, the offer ring played once, and closing or leaving the alert screen.
 *
 * It only reads settings at the moment it is asked and opens Android's own settings
 * screens. It never changes a setting itself and never sends anything anywhere
 * (value 5): the rider decides.
 *
 * JavaScript reaches it as NativeModules.OfferAlert (src/services/offerPush/phone.ts).
 */
class OfferAlertModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "OfferAlert"

  // The ring playing now. Held here until it finishes: a player kept only in a local
  // variable can be garbage collected, which cuts the sound off after a moment.
  // Touched from more than one thread (JavaScript's calls, the player's own
  // callbacks), so only through the @Synchronized functions below.
  private var ringPlayer: MediaPlayer? = null

  // When an alert opens the offer screen while it is already up (OfferAlertActivity's
  // onNewIntent), tell JavaScript, with the alert's id, so the screen shows that offer.
  private val newIntentListener =
      object : BaseActivityEventListener() {
        override fun onNewIntent(intent: Intent) {
          if (intent.component?.className != OfferAlertActivity::class.java.name) {
            return
          }
          // notifee puts the alert it opened from in the intent as "notification".
          val notificationId = intent.getBundleExtra("notification")?.getString("id")
          reactContext
              .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
              .emit(ALERT_SCREEN_REOPENED, notificationId)
        }
      }

  init {
    reactContext.addActivityEventListener(newIntentListener)
  }

  // The app is closing its JavaScript: stop listening and let go of any ring.
  override fun invalidate() {
    reactContext.removeActivityEventListener(newIntentListener)
    releaseRing(null)
    super.invalidate()
  }

  /** { ringerMode: "normal" | "vibrate" | "silent", doNotDisturb: boolean }. */
  // @ReactMethod makes the function callable from JavaScript; its answer comes back
  // through the Promise argument, which JavaScript sees as an ordinary promise.
  @ReactMethod
  fun getRingerState(promise: Promise) {
    try {
      val audio = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
      val notifications =
          reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val ringerMode =
          when (audio.ringerMode) {
            AudioManager.RINGER_MODE_SILENT -> "silent"
            AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
            else -> "normal"
          }
      // Any filter other than "let everything through" means Do Not Disturb is on in
      // some form (priority only, alarms only, total silence).
      val filter = notifications.currentInterruptionFilter
      val doNotDisturb =
          filter != NotificationManager.INTERRUPTION_FILTER_ALL &&
              filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
      val result = Arguments.createMap()
      result.putString("ringerMode", ringerMode)
      result.putBoolean("doNotDisturb", doNotDisturb)
      promise.resolve(result)
    } catch (error: Exception) {
      promise.reject("ringer_state_failed", error)
    }
  }

  /**
   * True when an offer may take the whole screen of a locked phone. Android 14 and later
   * let the rider refuse it per app; before that, declaring the permission was enough.
   */
  @ReactMethod
  fun canUseFullScreenAlert(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val notifications =
          reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      promise.resolve(notifications.canUseFullScreenIntent())
    } else {
      promise.resolve(true)
    }
  }

  /** Opens the screen where the rider allows full screen alerts for this app. */
  @ReactMethod
  fun openFullScreenAlertSettings() {
    val intent =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
          Intent(
              Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
              Uri.parse("package:" + reactContext.packageName))
        } else {
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
              .putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
        }
    startSettings(intent)
  }

  /** Opens Android's sound settings, where the rider can turn the ringer back on. */
  @ReactMethod
  fun openSoundSettings() {
    startSettings(Intent(Settings.ACTION_SOUND_SETTINGS))
  }

  /**
   * Row 437: opens the first of `pages` ("package/page") this phone has, else the app's own
   * page. It tries each one instead of asking first whether it exists: Android 11 and later
   * hide other apps from that question, but still let a page be opened by its name.
   */
  // ReadableArray is how a JavaScript list arrives in Kotlin.
  @ReactMethod
  fun openFirstSettings(pages: ReadableArray) {
    for (index in 0 until pages.size()) {
      val page = ComponentName.unflattenFromString(pages.getString(index)) ?: continue
      try {
        reactContext.startActivity(
            Intent().setComponent(page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return
      } catch (error: Exception) {
        // Not on this phone, or closed to other apps. The log names it, for tests on real phones.
        Log.i("OfferAlert", "Settings page did not open: " + page.flattenToString(), error)
      }
    }
    openOwnPage()
  }

  /**
   * Plays the offer ring once, for an offer that arrives while the app is open on the
   * offers list (AC-12): the list shows it, so no system alert is posted. Plays only when
   * the ringer is on, as a notification sound would. The Play button on the Offer sound
   * screen calls it too.
   *
   * Row 84: the sound is the one the rider chose for the "New offers" alert kind in
   * Android's settings, so the ring with the app open, the Play button and an alert with
   * the app closed all sound the same. Answers JavaScript with what happened:
   * "played", "silenced" (ringer not on) or "no_sound" (the rider chose None).
   */
  @ReactMethod
  @Synchronized
  fun playOfferSound(promise: Promise) {
    val audio = reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    if (audio.ringerMode != AudioManager.RINGER_MODE_NORMAL) {
      promise.resolve("silenced")
      return
    }
    val chosen = chosenOfferSound()
    if (chosen === NO_SOUND_CHOSEN) {
      promise.resolve("no_sound")
      return
    }
    val attributes =
        AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
    val sessionId = audio.generateAudioSessionId()
    // The rider's sound first; when it cannot be played (deleted, or a file the app may
    // not read), the co-op's own ring, so an offer never goes unheard by mistake.
    val player =
        (chosen as? Uri)?.let { uri ->
          try {
            MediaPlayer.create(reactContext, uri, null, attributes, sessionId)
          } catch (error: Exception) {
            null
          }
        } ?: MediaPlayer.create(reactContext, R.raw.offer_ring, attributes, sessionId)
    if (player == null) {
      promise.resolve("silenced")
      return
    }
    // A new ring replaces one still playing.
    releaseRing(null)
    ringPlayer = player
    player.setOnCompletionListener { releaseRing(it) }
    // A player that fails is let go too, or it would hold on to the sound.
    player.setOnErrorListener { failed, _, _ ->
      releaseRing(failed)
      true
    }
    player.start()
    promise.resolve("played")
  }

  /**
   * The sound of the "New offers" alert kind: its Uri, NO_SOUND_CHOSEN when the rider
   * chose None there, or null when there is no such alert kind yet (before Android 8, or
   * before the first offer made it), which means the co-op's own ring.
   *
   * None is honoured, not overruled: it is what the rider picked, and an offer alert with
   * the app closed is silent too, so ringing here would make the two disagree (row 84).
   * The Play button tells the rider, so a None picked by mistake is found.
   */
  private fun chosenOfferSound(): Any? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return null
    }
    return try {
      val notifications =
          reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val channel = notifications.getNotificationChannel(OFFERS_CHANNEL_ID) ?: return null
      channel.sound ?: NO_SOUND_CHOSEN
    } catch (error: Exception) {
      null
    }
  }

  /** Lets go of `player`, or of whichever ring is playing when it is null. */
  @Synchronized
  private fun releaseRing(player: MediaPlayer?) {
    val toRelease = player ?: ringPlayer ?: return
    toRelease.release()
    if (ringPlayer === toRelease) {
      ringPlayer = null
    }
  }

  /**
   * True while the offer screen is the app's screen in front. React Native calls the app
   * "active" whichever of its screens is in front, so the offers list asks this before it
   * quiets an alert: the rider may be looking at that alert over the lock screen.
   */
  @ReactMethod
  fun isAlertScreenInFront(promise: Promise) {
    promise.resolve(currentActivity is OfferAlertActivity)
  }

  /** Closes the offer screen, if it is the screen in front. */
  @ReactMethod
  fun closeAlertScreen() {
    val activity = currentActivity
    if (activity is OfferAlertActivity) {
      activity.finish()
    }
  }

  /**
   * From the offer screen, opens the app itself. On a locked phone Android first asks the
   * rider to unlock: the rest of the app never shows over the lock screen.
   */
  @ReactMethod
  fun openApp() {
    val activity = currentActivity
    val launch =
        Intent(reactContext, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
    if (activity !is OfferAlertActivity) {
      reactContext.startActivity(launch)
      return
    }
    val keyguard = reactContext.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && keyguard.isKeyguardLocked) {
      keyguard.requestDismissKeyguard(
          activity,
          object : KeyguardManager.KeyguardDismissCallback() {
            override fun onDismissSucceeded() {
              activity.startActivity(launch)
              activity.finish()
            }
          })
    } else {
      activity.startActivity(launch)
      activity.finish()
    }
  }

  private fun startSettings(intent: Intent) {
    try {
      reactContext.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (error: Exception) {
      // Some phones lack a given settings screen: fall back to the app's own page.
      openOwnPage()
    }
  }

  /** This app's own page in the phone's settings. */
  private fun openOwnPage() {
    reactContext.startActivity(
        Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + reactContext.packageName))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  companion object {
    // The event JavaScript listens for (src/services/offerPush/phone.ts).
    const val ALERT_SCREEN_REOPENED = "OfferAlertScreenReopened"

    // The "New offers" alert kind's id; the same as OFFERS_CHANNEL_ID in
    // src/services/offerPush/offerAlert.ts.
    private const val OFFERS_CHANNEL_ID = "offers"

    // Stands for "the rider chose None" in chosenOfferSound (a channel with no sound).
    private val NO_SOUND_CHOSEN = Any()
  }
}
