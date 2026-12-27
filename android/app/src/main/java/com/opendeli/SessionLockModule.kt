package com.opendeli

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.security.KeyStore
import java.security.UnrecoverableKeyException
import java.util.concurrent.Executors
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Locks (encrypts) and unlocks the rider's login (row 430, spec 0118) and the deliveries saved for reading with no signal
 * (row 431), each with a key of its own. The key lives in Android's Keystore, the part of
 * Android that holds keys and never hands one to an app, so a copy of the phone's storage is useless anywhere else.
 *
 * The key asks for no fingerprint, no PIN and no unlocked screen: an offer is answered on a locked phone.
 *
 * Nothing here writes a log or puts an exception's own message in an answer, so no token can leave through either.
 *
 * JavaScript reaches it as NativeModules.SessionLock, only through src/services/phoneLock.ts.
 */
class SessionLockModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "SessionLock"

  /** Answers the locked text, "v1:" and then base64. Refuses with LOCK_FAILED when the phone can't. */
  @ReactMethod
  fun lock(text: String, promise: Promise) {
    worker.execute {
      try {
        promise.resolve(lockText(text, LOGIN_KEY_ALIAS))
      } catch (error: Throwable) {
        // Throwable, not Exception: anything that got away here would close the app, at every start.
        promise.reject(LOCK_FAILED, nameOf(error))
      }
    }
  }

  /** Answers the text. Refuses with BROKEN when it can never be unlocked, NO_ANSWER for anything else. */
  @ReactMethod
  fun unlock(locked: String, promise: Promise) {
    worker.execute {
      try {
        promise.resolve(unlockText(locked, LOGIN_KEY_ALIAS))
      } catch (error: Throwable) {
        // Throwable, not Exception: anything that got away here would close the app, at every start.
        promise.reject(if (isBroken(error)) BROKEN else NO_ANSWER, nameOf(error))
      }
    }
  }

  /** As lock, with the saved deliveries' key. */
  @ReactMethod
  fun lockSaved(text: String, promise: Promise) {
    savedWorker.execute {
      try {
        promise.resolve(lockText(text, SAVED_KEY_ALIAS))
      } catch (error: Throwable) {
        promise.reject(LOCK_FAILED, nameOf(error))
      }
    }
  }

  /** As unlock, with the saved deliveries' key. */
  @ReactMethod
  fun unlockSaved(locked: String, promise: Promise) {
    savedWorker.execute {
      try {
        promise.resolve(unlockText(locked, SAVED_KEY_ALIAS))
      } catch (error: Throwable) {
        promise.reject(if (isBroken(error)) BROKEN else NO_ANSWER, nameOf(error))
      }
    }
  }

  private fun lockText(text: String, alias: String): String {
    try {
      return lockAndCheck(text, alias, savedKey(alias) ?: newKey(alias))
    } catch (error: Exception) {
      // Only a broken key is replaced. After any other failure the key stays, because it may still open a text locked
      // earlier.
      if (!isBroken(error)) {
        throw error
      }
    }
    keyStore().deleteEntry(alias)
    return lockAndCheck(text, alias, newKey(alias))
  }

  // Locks, then unlocks again and compares, so a phone whose Keystore gives back rubbish is found now and not when the
  // rider next opens the app.
  private fun lockAndCheck(text: String, alias: String, key: SecretKey): String {
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.ENCRYPT_MODE, key)
    // The IV is a random start value the cipher makes new each time. It is no secret and is needed to unlock.
    val lockedBytes = cipher.iv + cipher.doFinal(text.toByteArray(Charsets.UTF_8))
    val locked = VERSION + Base64.encodeToString(lockedBytes, Base64.NO_WRAP)
    if (unlockText(locked, alias) != text) {
      throw BrokenTextException()
    }
    return locked
  }

  private fun unlockText(locked: String, alias: String): String {
    val bytes = bytesOf(locked)
    val key = savedKey(alias) ?: throw BrokenTextException()
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(TAG_BITS, bytes, 0, IV_BYTES))
    return String(cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES), Charsets.UTF_8)
  }

  private fun bytesOf(locked: String): ByteArray {
    if (!locked.startsWith(VERSION)) {
      throw BrokenTextException()
    }
    val bytes =
        try {
          Base64.decode(locked.substring(VERSION.length), Base64.NO_WRAP)
        } catch (error: IllegalArgumentException) {
          throw BrokenTextException()
        }
    if (bytes.size <= IV_BYTES) {
      throw BrokenTextException()
    }
    return bytes
  }

  private fun keyStore(): KeyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }

  private fun savedKey(alias: String): SecretKey? = keyStore().getKey(alias, null) as? SecretKey

  private fun newKey(alias: String): SecretKey {
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
    generator.init(
        KeyGenParameterSpec.Builder(
                alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build())
    return generator.generateKey()
  }

  // Android may wrap the real reason in another exception, so the causes are looked at too.
  private fun isBroken(error: Throwable): Boolean =
      generateSequence(error) { it.cause }
          .take(MAX_CAUSES)
          .any {
            it is BrokenTextException ||
                it is KeyPermanentlyInvalidatedException ||
                isInvalidated(it) ||
                it is AEADBadTagException
          }

  // Android throws this one both when the key was invalidated and when the Keystore had a passing error. Only the passing
  // error names a cause (AndroidKeyStoreSpi and AndroidKeyStoreProvider in Android's own source). It must not sign the
  // rider out, nor cost a good key.
  private fun isInvalidated(error: Throwable): Boolean =
      error is UnrecoverableKeyException && error.cause == null

  private fun nameOf(error: Throwable): String = error.javaClass.simpleName

  /** No key, a text that isn't ours, or one that comes back different. */
  private class BrokenTextException : Exception()

  companion object {
    private const val LOCK_FAILED = "LOCK_FAILED"
    private const val BROKEN = "BROKEN"
    private const val NO_ANSWER = "NO_ANSWER"

    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
    private const val LOGIN_KEY_ALIAS = "courier_session"
    private const val SAVED_KEY_ALIAS = "courier_saved"
    // GCM also notices when the locked text was changed.
    private const val CIPHER = "AES/GCM/NoPadding"
    private const val VERSION = "v1:"
    private const val IV_BYTES = 12
    private const val TAG_BITS = 128
    private const val MAX_CAUSES = 10

    // One thread for each key, one job at a time: a Keystore that hangs can't freeze the app's other native modules, and a
    // slow save never makes the login wait. The whole process shares them, so two starts of the JavaScript never work on a
    // key at once.
    private val worker = oneThread("SessionLock")
    private val savedWorker = oneThread("SavedLock")

    private fun oneThread(name: String) =
        Executors.newSingleThreadExecutor { job -> Thread(job, name).apply { isDaemon = true } }
  }
}
