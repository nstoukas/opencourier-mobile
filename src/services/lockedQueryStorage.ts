import AsyncStorage from '@react-native-async-storage/async-storage';
import { lockText, phoneLock, unlockText } from './phoneLock';

// Where the app keeps what it last loaded, for reading with no signal (spec 0009). It holds customers' names, phones and
// addresses, so the phone locks it, as it locks the login (row 431, spec 0118).
//
// A phone that can't lock keeps it readable, as before. So does an iPhone, for now.

// What SessionLockModule.kt puts in front of a locked text. The readable text is JSON, which never starts like this.
const LOCKED_PREFIX = 'v1:';

// Locking failed once in this run of the app, so it is not tried again until the next start, as for the login.
let lockingFailed = false;
// Goes up each time the saved copy is removed (a log out).
let removals = 0;

// The three functions React Query's persister asks of a storage.
export const lockedQueryStorage = {
  // Null, so nothing is restored and the app loads it all again, when the phone can't unlock it.
  getItem: async (key: string): Promise<string | null> => {
    const saved = await AsyncStorage.getItem(key);
    if (!saved?.startsWith(LOCKED_PREFIX)) {
      // Nothing saved, or readable: from an older app or a phone that can't lock. The next save locks it.
      return saved;
    }
    const unlockSaved = phoneLock()?.unlockSaved;
    if (!unlockSaved) {
      return null;
    }
    return (await unlockText('saved deliveries', () => unlockSaved(saved)))
      .text;
  },

  setItem: async (key: string, text: string): Promise<void> => {
    const removalsBefore = removals;
    const lockSaved = phoneLock()?.lockSaved;
    let locked: string | null = null;
    if (lockSaved && !lockingFailed) {
      locked = await lockText('saved deliveries', () => lockSaved(text));
      lockingFailed = locked === null;
    }
    // The rider logged out while this was being locked: their deliveries must not come back.
    if (removals === removalsBefore) {
      await AsyncStorage.setItem(key, locked ?? text);
    }
  },

  removeItem: async (key: string): Promise<void> => {
    removals += 1;
    await AsyncStorage.removeItem(key);
  },
};

// Only tests call it, from jest.afterEnv.js.
export const resetLockedQueryStorageForTests = () => {
  lockingFailed = false;
};
