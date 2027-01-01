import AsyncStorage from '@react-native-async-storage/async-storage';
import { lockText, phoneLock, unlockText } from './phoneLock';

// Where the app keeps what it last loaded, for reading with no signal (spec 0009). It holds customers' names, phones and
// addresses, so the phone locks it, as it locks the login (row 431, spec 0118).
//
// A phone that can't lock keeps it readable, as before. So does an iPhone, for now.

// What SessionLockModule.kt puts in front of a locked text. The readable text is JSON, which never starts like this.
const LOCKED_PREFIX = 'v1:';

// The phone said it can't lock, so it is not asked again until the next start, as for the login.
let cannotLock = false;
// A lock the phone has not answered yet, even after we stopped waiting. No second one joins it.
let stillLocking = false;
// Goes up each time the saved copy is removed (a log out, the end of a session).
let removals = 0;

// The three functions React Query's persister asks of a storage.
export const lockedQueryStorage = {
  // Null, so nothing is restored and the app loads it all again, when the phone can't unlock it.
  getItem: async (key: string): Promise<string | null> => {
    const removalsBefore = removals;
    const saved = await AsyncStorage.getItem(key);
    if (!saved?.startsWith(LOCKED_PREFIX)) {
      // Nothing saved, or readable: from an older app or a phone that can't lock. The next save locks it.
      return saved;
    }
    const unlockSaved = phoneLock()?.unlockSaved;
    if (!unlockSaved) {
      return null;
    }
    const unlocked = await unlockText('saved deliveries', () =>
      unlockSaved(saved),
    );
    // The session ended while this was being unlocked: that rider must not come back on the screen.
    return removals === removalsBefore ? unlocked.text : null;
  },

  // True when the text was saved, false when this save was skipped (row 435).
  setItem: async (key: string, text: string): Promise<boolean> => {
    const removalsBefore = removals;
    const lockSaved = phoneLock()?.lockSaved;
    let toStore = text;
    if (lockSaved && !cannotLock) {
      if (stillLocking) {
        return false;
      }
      stillLocking = true;
      const answer = lockSaved(text).finally(() => {
        stillLocking = false;
      });
      const locked = await lockText('saved deliveries', () => answer);
      if (locked.text !== null) {
        toStore = locked.text;
      } else if (locked.cannot) {
        cannotLock = true;
      } else {
        // No answer in time. The phone may only be busy, so this save is skipped and what was saved before stays. A
        // later one tries again: customers' details are not written readable over one slow moment.
        return false;
      }
    }
    // The rider logged out while this was being locked: their deliveries must not come back.
    if (removals !== removalsBefore) {
      return false;
    }
    await AsyncStorage.setItem(key, toStore);
    return true;
  },

  removeItem: async (key: string): Promise<void> => {
    removals += 1;
    await AsyncStorage.removeItem(key);
  },
};

// Only tests call it, from jest.afterEnv.js.
export const resetLockedQueryStorageForTests = () => {
  cannotLock = false;
  stillLocking = false;
};
