import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// The rider's login on this phone (row 430, spec 0118). The only file that reads or writes the two tokens that prove a
// rider is signed in. They are stored as one locked text, and the key to it is held by Android, never by the app
// (SessionLockModule.kt).
//
// A phone that can't lock keeps them readable, as every phone did before: a rider who can't sign in earns nothing.
// iPhone keeps them readable too, for now (AC-15).

const LOCKED_KEY = 'session';
const ACCESS_KEY = 'token';
const REFRESH_KEY = 'refreshToken';

// The time limits count from the call here, so a Keystore that never answers can't leave the app waiting (AC-11).
const UNLOCK_TIMEOUT_MS = 2000;
const LOCK_TIMEOUT_MS = 5000;
const UNLOCK_RETRY_AFTER_MS = 200;

type Tokens = { accessToken: string; refreshToken: string | null };

// One of three answers, told apart by `state`: TypeScript then knows the tokens exist only when it is 'signedIn'.
type SavedSession =
  | ({ state: 'signedIn' } & Tokens)
  | { state: 'none' }
  // `broken`: it can never be unlocked. Otherwise the phone only gave no answer, and may give one later.
  | { state: 'unreadable'; broken: boolean };

type SessionLock = {
  lock: (text: string) => Promise<string>;
  unlock: (locked: string) => Promise<string>;
};

// Missing on an iPhone, in Jest and in a build without the module.
const lockModule = (): SessionLock | undefined => NativeModules.SessionLock;

// The tokens stay in memory while the app runs, so the key is used about once per start.
let inMemory: Tokens | null = null;
// Locking failed once in this run of the app, so it is not tried again until the next start (AC-10).
let lockingFailed = false;
// The phone gave no answer the last time the login was read. The app then shows its first screen, where "Try again" is,
// even when the rider's saved details would open the map: it would look signed in and get no offers (AC-16).
let unanswered = false;
// How often the login was read after all, once it had gone unanswered. App.tsx starts its screens again each time.
let recoveries = 0;
const unansweredListeners = new Set<() => void>();
const setUnanswered = (now: boolean) => {
  if (unanswered !== now) {
    unanswered = now;
    unansweredListeners.forEach(listener => listener());
  }
};
export const isLoginUnanswered = (): boolean => unanswered;
export const getLoginRecoveries = (): number => recoveries;
// For the end of a session, once the rider's saved details are gone too: before that, the map would show for a moment.
export const forgetLoginUnanswered = () => setUnanswered(false);
export const subscribeLoginUnanswered = (
  listener: () => void,
): (() => void) => {
  unansweredListeners.add(listener);
  return () => {
    unansweredListeners.delete(listener);
  };
};

// Reads from storage, writes and clears run one after the other: each waits for the one before it.
let lastInQueue: Promise<unknown> = Promise.resolve();

// The read from storage that is waiting or under way. Everyone who asks meanwhile shares it: the app asks for the login
// several times as it opens, and one after the other each would wait out a phone that gives no answer. A write or a
// clear ends the sharing, so whoever asks after it reads what it left.
let sharedRead: Promise<SavedSession> | null = null;

const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const mine = lastInQueue.then(work);
  // One that fails must not stop the ones behind it. Whoever asked for it still hears about the failure.
  lastInQueue = mine.catch(() => undefined);
  return mine;
};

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

// The module refuses with a code of its own, and its message is only the name of what went wrong: no token is in either
// (AC-14).
const codeOf = (error: unknown): string | undefined =>
  (error as { code?: string } | null)?.code;

const logFailure = (what: string, error: unknown) =>
  console.log(
    `The login could not be ${what}`,
    codeOf(error),
    (error as { message?: string } | null)?.message,
  );

const tokensIn = (text: string): Tokens | null => {
  try {
    const saved = JSON.parse(text);
    if (typeof saved?.accessToken === 'string' && saved.accessToken) {
      return {
        accessToken: saved.accessToken,
        refreshToken: saved.refreshToken || null,
      };
    }
  } catch {
    // Said below, without the error: its message can quote the text.
  }
  return null;
};

const unlockSession = async (locked: string): Promise<SavedSession> => {
  const module = lockModule();
  if (!module) {
    return { state: 'unreadable', broken: false };
  }
  for (let tryNumber = 1; tryNumber <= 2; tryNumber += 1) {
    try {
      const text = await withinTime(module.unlock(locked), UNLOCK_TIMEOUT_MS);
      const tokens = tokensIn(text);
      if (tokens) {
        inMemory = tokens;
        return { state: 'signedIn', ...tokens };
      }
      console.log('The unlocked login held no access token');
      return { state: 'unreadable', broken: true };
    } catch (error) {
      logFailure('unlocked', error);
      if (codeOf(error) === 'BROKEN') {
        return { state: 'unreadable', broken: true };
      }
      if (tryNumber === 1) {
        await wait(UNLOCK_RETRY_AFTER_MS);
      }
    }
  }
  return { state: 'unreadable', broken: false };
};

// The locked text, or null on a phone that can't lock.
const lockTokens = async (tokens: Tokens): Promise<string | null> => {
  const module = lockModule();
  if (!module || lockingFailed) {
    return null;
  }
  try {
    return await withinTime(
      module.lock(JSON.stringify(tokens)),
      LOCK_TIMEOUT_MS,
    );
  } catch (error) {
    logFailure('locked', error);
    lockingFailed = true;
    return null;
  }
};

// One multiSet is one database write, all of it or none of it, so the locked and the readable form are never both in use
// and a crash can't leave the phone between the two. An empty text counts as nothing.
const store = (locked: string, accessToken: string, refreshToken: string) =>
  AsyncStorage.multiSet([
    [LOCKED_KEY, locked],
    [ACCESS_KEY, accessToken],
    [REFRESH_KEY, refreshToken],
  ]);

const stored = async () => {
  const pairs = await AsyncStorage.multiGet([
    LOCKED_KEY,
    ACCESS_KEY,
    REFRESH_KEY,
  ]);
  const valueOf = (key: string) =>
    pairs.find(([name]) => name === key)?.[1] || null;
  return {
    locked: valueOf(LOCKED_KEY),
    accessToken: valueOf(ACCESS_KEY),
    refreshToken: valueOf(REFRESH_KEY),
  };
};

// AC-4: an updated app finds the login readable. It is locked in a later turn, so nobody who asked for the login waits
// for it (an answer to an offer, for one).
const lockReadableLogin = () =>
  inTurn(async () => {
    const { locked, accessToken, refreshToken } = await stored();
    // It may be gone, or locked already, by the time this turn comes.
    if (locked || !accessToken) {
      return;
    }
    const nowLocked = await lockTokens({ accessToken, refreshToken });
    if (nowLocked) {
      await store(nowLocked, '', '');
    }
  }).catch(() => console.log('The locked login could not be stored'));

// Is somebody signed in? Never uses the key, so an offer rings even when the login can't be unlocked (AC-5).
export const hasSession = async (): Promise<boolean> => {
  const { locked, accessToken } = await stored();
  return !!(locked || accessToken);
};

export const readSession = async (): Promise<SavedSession> => {
  if (inMemory) {
    return { state: 'signedIn', ...inMemory };
  }
  if (sharedRead) {
    return sharedRead;
  }
  const read = inTurn(async (): Promise<SavedSession> => {
    // A write before it in the queue leaves the tokens in memory.
    if (inMemory) {
      return { state: 'signedIn', ...inMemory };
    }
    const { locked, accessToken, refreshToken } = await stored();
    if (locked) {
      const session = await unlockSession(locked);
      if (unanswered && session.state === 'signedIn') {
        recoveries += 1;
      }
      setUnanswered(session.state === 'unreadable' && !session.broken);
      return session;
    }
    if (!accessToken) {
      return { state: 'none' };
    }
    inMemory = { accessToken, refreshToken };
    if (lockModule() && !lockingFailed) {
      // Not awaited: it takes its own turn, after this one.
      lockReadableLogin();
    }
    return { state: 'signedIn', accessToken, refreshToken };
  }).finally(() => {
    if (sharedRead === read) {
      sharedRead = null;
    }
  });
  sharedRead = read;
  return read;
};

// For callers that go on without a login when there is none.
export const readAccessToken = async (): Promise<string | null> => {
  const session = await readSession();
  return session.state === 'signedIn' ? session.accessToken : null;
};

export const writeSession = (
  accessToken: string,
  refreshToken: string,
): Promise<void> => {
  sharedRead = null;
  return inTurn(async () => {
    const tokens = { accessToken, refreshToken };
    const locked = await lockTokens(tokens);
    if (locked) {
      await store(locked, '', '');
    } else {
      await store('', accessToken, refreshToken);
    }
    inMemory = tokens;
    setUnanswered(false);
  });
};

export const clearSession = (): Promise<void> => {
  // Now, so nobody reads the login while this waits for its turn, and again then: a write that was under way when the
  // rider logged out would otherwise bring it back (AC-12).
  inMemory = null;
  sharedRead = null;
  return inTurn(async () => {
    inMemory = null;
    await AsyncStorage.multiRemove([LOCKED_KEY, ACCESS_KEY, REFRESH_KEY]);
  });
};

// The copy in memory outlives AsyncStorage.clear(), so jest.afterEnv.js calls this before each test.
export const resetSessionStoreForTests = () => {
  inMemory = null;
  lockingFailed = false;
  unanswered = false;
  recoveries = 0;
  sharedRead = null;
  lastInQueue = Promise.resolve();
};
