import { NativeModules } from 'react-native';

// What the login (sessionStore.ts) and the saved deliveries (lockedQueryStorage.ts) share when they ask the phone to lock
// or unlock a text (SessionLockModule.kt, spec 0118).

export type PhoneLock = {
  lock: (text: string) => Promise<string>;
  unlock: (locked: string) => Promise<string>;
  // The same two with another key, for what the app saves to be read with no signal (row 431). A trouble with one key
  // never costs the other: a rider must not lose their login over a saved list.
  lockSaved?: (text: string) => Promise<string>;
  unlockSaved?: (locked: string) => Promise<string>;
};

// Missing on an iPhone, in Jest and in a build without the module.
export const phoneLock = (): PhoneLock | undefined => NativeModules.SessionLock;

// The time limits count from the call here, so a Keystore that never answers can't leave the app waiting (AC-11).
const UNLOCK_TIMEOUT_MS = 2000;
const LOCK_TIMEOUT_MS = 5000;
const UNLOCK_RETRY_AFTER_MS = 200;

const wait = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

// Refuses when `work` takes longer than `ms`. What it answers after that is ignored.
const withinTime = <T>(work: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const tooLate = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject({ code: 'NO_ANSWER', message: 'TooLate' }),
      ms,
    );
  });
  return Promise.race([work, tooLate]).finally(() => clearTimeout(timer));
};

// The module refuses with a code of its own, and its message is only the name of what went wrong: nothing that was locked
// is in either (AC-14).
const codeOf = (error: unknown): string | undefined =>
  (error as { code?: string } | null)?.code;

const logFailure = (what: string, error: unknown) =>
  console.log(
    what,
    codeOf(error),
    (error as { message?: string } | null)?.message,
  );

// The text, or why there is none. `broken`: it can never be unlocked. Otherwise the phone only gave no answer.
export type Unlocked = { text: string } | { text: null; broken: boolean };

// `name` is only for the log line, like "login". A phone that gives no answer is asked once more.
export const unlockText = async (
  name: string,
  unlock: () => Promise<string>,
): Promise<Unlocked> => {
  for (let tryNumber = 1; tryNumber <= 2; tryNumber += 1) {
    try {
      return { text: await withinTime(unlock(), UNLOCK_TIMEOUT_MS) };
    } catch (error) {
      logFailure(`The ${name} could not be unlocked`, error);
      if (codeOf(error) === 'BROKEN') {
        return { text: null, broken: true };
      }
      if (tryNumber === 1) {
        await wait(UNLOCK_RETRY_AFTER_MS);
      }
    }
  }
  return { text: null, broken: false };
};

// The locked text, or why there is none. `cannot`: the phone said it can't. Otherwise it gave no answer in time.
export type Locked = { text: string } | { text: null; cannot: boolean };

export const lockText = async (
  name: string,
  lock: () => Promise<string>,
): Promise<Locked> => {
  try {
    return { text: await withinTime(lock(), LOCK_TIMEOUT_MS) };
  } catch (error) {
    logFailure(`The ${name} could not be locked`, error);
    return { text: null, cannot: codeOf(error) !== 'NO_ANSWER' };
  }
};
