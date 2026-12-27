import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearSession,
  forgetLoginUnanswered,
  getLoginRecoveries,
  hasSession,
  isLoginUnanswered,
  readAccessToken,
  readSession,
  resetSessionStoreForTests,
  subscribeLoginUnanswered,
  writeSession,
} from './sessionStore';

// Spec 0118: the rider's login is stored as one locked text. The lock itself is Kotlin, which Jest can't run, so
// these tests give the store a pretend lock module (`NativeModules.SessionLock`) and decide what it answers.

// Two tokens that look like real ones, so a test that searches storage or the log for them means something.
const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';
const NEW_ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjozfQ.renewed-access-RXZlRnJhbms';
const NEW_REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjo0fQ.renewed-refresh-R3JhY2VIZWlkaQ';

// What the pretend module does to a text: base64, so the token can't be found in the result by searching.
const lockedTextOf = (text: string) =>
  `v1:${Buffer.from(text, 'utf8').toString('base64')}`;
const unlockedTextOf = (locked: string) =>
  Buffer.from(locked.slice(3), 'base64').toString('utf8');
const lockedLogin = (accessToken: string, refreshToken: string | null) =>
  lockedTextOf(JSON.stringify({ accessToken, refreshToken }));

// The Kotlin module refuses with a code and the name of what went wrong, never with a message of its own.
const refusal = (code: 'BROKEN' | 'NO_ANSWER' | 'LOCK_FAILED', name: string) =>
  Object.assign(new Error(name), { code });

// A promise the test finishes by hand, to stop the lock half way.
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
const never = <T>() => new Promise<T>(() => {});

// Lets everything that is waiting on a finished promise run (real timers only).
const settle = () => new Promise(resolve => setImmediate(resolve));

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();

// A new run of the app: the copy in memory and what the store remembers about a failed lock are gone.
const startTheAppAgain = () => resetSessionStoreForTests();

// What the three keys hold now. An empty text counts as absent (spec 0118, "What is stored"), so it reads as null.
const storedLogin = async () => ({
  session: (await AsyncStorage.getItem('session')) || null,
  token: (await AsyncStorage.getItem('token')) || null,
  refreshToken: (await AsyncStorage.getItem('refreshToken')) || null,
});
// Every value in the phone's storage, as one text to search.
const everythingStored = async () => {
  const keys = await AsyncStorage.getAllKeys();
  const pairs = await AsyncStorage.multiGet(keys);
  return pairs.map(([, value]) => value ?? '').join('\n');
};
const expectNoReadableToken = async () => {
  const all = await everythingStored();
  for (const token of [ACCESS, REFRESH, NEW_ACCESS, NEW_REFRESH]) {
    expect(all).not.toContain(token);
  }
};
const expectNothingStored = async () => {
  expect(await storedLogin()).toEqual({
    session: null,
    token: null,
    refreshToken: null,
  });
};
const storeReadableLogin = (
  accessToken: string,
  refreshToken: string | null,
) => {
  const pairs: [string, string][] = [['token', accessToken]];
  if (refreshToken) {
    pairs.push(['refreshToken', refreshToken]);
  }
  return AsyncStorage.multiSet(pairs);
};
// The writes made to storage since the last `jest.clearAllMocks()`, whatever call made them.
const writesToStorage = () => ({
  multiSet: (AsyncStorage.multiSet as jest.Mock).mock.calls.map(
    call => call[0],
  ),
  others:
    (AsyncStorage.setItem as jest.Mock).mock.calls.length +
    (AsyncStorage.removeItem as jest.Mock).mock.calls.length +
    (AsyncStorage.multiRemove as jest.Mock).mock.calls.length +
    (AsyncStorage.mergeItem as jest.Mock).mock.calls.length +
    (AsyncStorage.multiMerge as jest.Mock).mock.calls.length,
});

describe('sessionStore (spec 0118)', () => {
  let logged: jest.SpyInstance;

  beforeEach(async () => {
    jest.useRealTimers();
    await AsyncStorage.clear();
    jest.clearAllMocks();
    // A lock that works, unless a test says otherwise.
    lock.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlock
      .mockReset()
      .mockImplementation(async locked => unlockedTextOf(locked));
    NativeModules.SessionLock = { lock, unlock };
    logged = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    delete NativeModules.SessionLock;
    logged.mockRestore();
  });

  describe('a sign in, a renewal and a new start (AC-1, AC-13)', () => {
    it('stores one locked text that holds both tokens, in one write, and no readable token', async () => {
      await writeSession(ACCESS, REFRESH);

      expect(lock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(lock.mock.calls[0][0])).toEqual({
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      // One multiSet is one database transaction: the locked text in, the two readable keys emptied.
      const writes = writesToStorage();
      expect(writes.others).toBe(0);
      expect(writes.multiSet).toHaveLength(1);
      expect(writes.multiSet[0]).toHaveLength(3);
      expect(writes.multiSet[0]).toEqual(
        expect.arrayContaining([
          ['session', lockedLogin(ACCESS, REFRESH)],
          ['token', ''],
          ['refreshToken', ''],
        ]),
      );
      await expectNoReadableToken();
      expect((await storedLogin()).session).toMatch(/^v1:/);
    });

    it('after a new start the login is unlocked once and then answered from memory', async () => {
      await writeSession(ACCESS, REFRESH);
      startTheAppAgain();

      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      expect(await readAccessToken()).toBe(ACCESS);
      expect(await readSession()).toMatchObject({ state: 'signedIn' });

      expect(unlock).toHaveBeenCalledTimes(1);
      expect(unlock).toHaveBeenCalledWith(lockedLogin(ACCESS, REFRESH));
      await expectNoReadableToken();
    });

    it('right after a sign in the login is answered from memory, with no unlock', async () => {
      await writeSession(ACCESS, REFRESH);

      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      expect(unlock).not.toHaveBeenCalled();
    });

    it('a renewal replaces the locked text; the old tokens are gone from memory and from storage', async () => {
      await writeSession(ACCESS, REFRESH);
      await writeSession(NEW_ACCESS, NEW_REFRESH);

      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: NEW_ACCESS,
        refreshToken: NEW_REFRESH,
      });
      expect((await storedLogin()).session).toBe(
        lockedLogin(NEW_ACCESS, NEW_REFRESH),
      );
      await expectNoReadableToken();

      startTheAppAgain();
      expect(await readAccessToken()).toBe(NEW_ACCESS);
      await expectNoReadableToken();
    });

    it('a write that storage refuses rejects, and the copy in memory does not change', async () => {
      await writeSession(ACCESS, REFRESH);
      (AsyncStorage.multiSet as jest.Mock).mockImplementationOnce(() =>
        Promise.reject(new Error('disk full')),
      );

      await expect(writeSession(NEW_ACCESS, NEW_REFRESH)).rejects.toThrow(
        'disk full',
      );

      expect(await readAccessToken()).toBe(ACCESS);
      expect((await storedLogin()).session).toBe(lockedLogin(ACCESS, REFRESH));
    });

    it('a locked text wins over readable tokens left beside it', async () => {
      await AsyncStorage.multiSet([
        ['session', lockedLogin(ACCESS, REFRESH)],
        ['token', 'left-over-token'],
        ['refreshToken', 'left-over-refresh'],
      ]);

      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
    });

    it('with nothing stored the answer is "none", and no token', async () => {
      expect(await readSession()).toEqual({ state: 'none' });
      expect(await readAccessToken()).toBeNull();
      expect(unlock).not.toHaveBeenCalled();
    });

    it('empty texts count as nothing stored', async () => {
      await AsyncStorage.multiSet([
        ['session', ''],
        ['token', ''],
        ['refreshToken', ''],
      ]);

      expect(await readSession()).toEqual({ state: 'none' });
      expect(await hasSession()).toBe(false);
    });
  });

  describe('"is somebody signed in?" never uses the key (AC-5)', () => {
    it('is true for a locked login, and neither unlocks nor locks, even when the phone could not unlock it', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));

      expect(await hasSession()).toBe(true);

      expect(unlock).not.toHaveBeenCalled();
      expect(lock).not.toHaveBeenCalled();
    });

    it('is true for a readable login and does not start locking it', async () => {
      await storeReadableLogin(ACCESS, REFRESH);

      expect(await hasSession()).toBe(true);
      await settle();

      expect(lock).not.toHaveBeenCalled();
      expect(unlock).not.toHaveBeenCalled();
    });

    it('is false with nothing stored, and with only a refresh token', async () => {
      expect(await hasSession()).toBe(false);

      await AsyncStorage.setItem('refreshToken', REFRESH);
      expect(await hasSession()).toBe(false);
    });

    it('rejects when storage itself fails, so nothing rings', async () => {
      (AsyncStorage.multiGet as jest.Mock).mockImplementationOnce(() =>
        Promise.reject(new Error('storage is down')),
      );

      await expect(hasSession()).rejects.toThrow('storage is down');
    });

    it('does not wait behind a read that is stuck on the lock', async () => {
      jest.useFakeTimers();
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      unlock.mockReturnValue(never());
      const stuck = readSession();
      await jest.advanceTimersByTimeAsync(0);
      expect(unlock).toHaveBeenCalledTimes(1);

      // No time has passed: the read is still waiting for the phone.
      expect(await hasSession()).toBe(true);

      // Let the stuck read give up, so nothing is left running after the test.
      await jest.advanceTimersByTimeAsync(2000 + 200 + 2000);
      await stuck;
    });
  });

  describe('an updated app finds the login readable (AC-4)', () => {
    it('hands the tokens over before the lock has answered, then locks them in ONE write', async () => {
      await storeReadableLogin(ACCESS, REFRESH);
      jest.clearAllMocks();
      const locking = deferred<string>();
      lock.mockReturnValue(locking.promise);

      // The lock has not answered and never needs to for this.
      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      await settle();
      expect(lock).toHaveBeenCalledTimes(1);
      expect(writesToStorage().multiSet).toHaveLength(0);

      locking.resolve(lockedLogin(ACCESS, REFRESH));
      await settle();

      // One transaction moves it: a crash can't leave the phone with both forms, or with neither.
      const writes = writesToStorage();
      expect(writes.others).toBe(0);
      expect(writes.multiSet).toHaveLength(1);
      expect(writes.multiSet[0]).toHaveLength(3);
      expect(writes.multiSet[0]).toEqual(
        expect.arrayContaining([
          ['session', lockedLogin(ACCESS, REFRESH)],
          ['token', ''],
          ['refreshToken', ''],
        ]),
      );
      await expectNoReadableToken();
    });

    it('the rider stays signed in, now and at the next start', async () => {
      await storeReadableLogin(ACCESS, REFRESH);

      expect(await readAccessToken()).toBe(ACCESS);
      await settle();
      expect(await readAccessToken()).toBe(ACCESS);

      startTheAppAgain();
      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      expect(unlock).toHaveBeenCalledTimes(1);
      await expectNoReadableToken();
    });

    it('several readers at once still lock it only once', async () => {
      await storeReadableLogin(ACCESS, REFRESH);

      await Promise.all([readSession(), readSession(), readAccessToken()]);
      await settle();
      await readSession();
      await settle();

      expect(lock).toHaveBeenCalledTimes(1);
    });

    it('half a login: no refresh token is signed in with null, no access token is nobody', async () => {
      await storeReadableLogin(ACCESS, null);
      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: null,
      });

      await clearSession();
      await AsyncStorage.setItem('refreshToken', REFRESH);
      expect(await readSession()).toEqual({ state: 'none' });
    });
  });

  describe('a locked login the phone can not unlock (AC-8, AC-16)', () => {
    beforeEach(async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      jest.clearAllMocks();
    });

    it('BROKEN answers at once as broken, with no second try, and deletes nothing', async () => {
      jest.useFakeTimers();
      unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));

      const reading = readSession();
      // No timer has to pass: a broken login is known at once.
      await jest.advanceTimersByTimeAsync(0);

      await expect(reading).resolves.toEqual({
        state: 'unreadable',
        broken: true,
      });
      expect(unlock).toHaveBeenCalledTimes(1);
      expect(await readAccessToken()).toBeNull();
      expect((await storedLogin()).session).toBe(lockedLogin(ACCESS, REFRESH));
      expect(writesToStorage()).toEqual({ multiSet: [], others: 0 });
      expect(isLoginUnanswered()).toBe(false);
    });

    it('NO_ANSWER gets one more try after 200 ms, and a good second answer signs the rider in', async () => {
      jest.useFakeTimers();
      unlock.mockRejectedValueOnce(refusal('NO_ANSWER', 'KeyStoreException'));

      const reading = readSession();
      await jest.advanceTimersByTimeAsync(199);
      expect(unlock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);

      await expect(reading).resolves.toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      expect(unlock).toHaveBeenCalledTimes(2);
      expect(isLoginUnanswered()).toBe(false);
    });

    it('NO_ANSWER twice is unreadable but not broken, deletes nothing and is not remembered', async () => {
      jest.useFakeTimers();
      unlock.mockRejectedValue(refusal('NO_ANSWER', 'KeyStoreException'));

      const reading = readSession();
      await jest.advanceTimersByTimeAsync(200);

      await expect(reading).resolves.toEqual({
        state: 'unreadable',
        broken: false,
      });
      expect(unlock).toHaveBeenCalledTimes(2);
      expect((await storedLogin()).session).toBe(lockedLogin(ACCESS, REFRESH));
      expect(writesToStorage()).toEqual({ multiSet: [], others: 0 });

      // The next read asks the phone again, and this time it answers.
      unlock.mockImplementation(async locked => unlockedTextOf(locked));
      expect(await readAccessToken()).toBe(ACCESS);
      expect(unlock).toHaveBeenCalledTimes(3);
    });

    it.each([
      ['a text that is not JSON', 'not a login at all'],
      ['JSON with no access token', JSON.stringify({ refreshToken: REFRESH })],
      ['an empty access token', JSON.stringify({ accessToken: '' })],
    ])('%s, once unlocked, counts as broken', async (_name, text) => {
      unlock.mockResolvedValue(text);

      expect(await readSession()).toEqual({
        state: 'unreadable',
        broken: true,
      });
      expect(unlock).toHaveBeenCalledTimes(1);
    });

    it('a new sign in after a broken login works, and the next start reads it (AC-9)', async () => {
      unlock.mockRejectedValueOnce(refusal('BROKEN', 'AEADBadTagException'));
      expect(await readSession()).toEqual({
        state: 'unreadable',
        broken: true,
      });

      await writeSession(NEW_ACCESS, NEW_REFRESH);
      startTheAppAgain();

      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: NEW_ACCESS,
        refreshToken: NEW_REFRESH,
      });
      await expectNoReadableToken();
    });
  });

  describe('a Keystore that never answers (AC-11)', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    it('unlocking: each try is given up after exactly 2 seconds, with 200 ms between the two', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      unlock.mockReturnValue(never());
      let answer: unknown;
      readSession().then(session => {
        answer = session;
      });

      await jest.advanceTimersByTimeAsync(1999);
      expect(unlock).toHaveBeenCalledTimes(1);
      // The first try ends at 2000 ms; the second starts 200 ms later.
      await jest.advanceTimersByTimeAsync(1 + 199);
      expect(unlock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(unlock).toHaveBeenCalledTimes(2);
      // The second try ends 2000 ms after it began.
      await jest.advanceTimersByTimeAsync(1999);
      expect(answer).toBeUndefined();
      await jest.advanceTimersByTimeAsync(1);

      expect(answer).toEqual({ state: 'unreadable', broken: false });
      expect(unlock).toHaveBeenCalledTimes(2);
      expect((await storedLogin()).session).toBe(lockedLogin(ACCESS, REFRESH));
    });

    it('unlocking: an answer that comes after its 2 seconds is ignored', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      const late = deferred<string>();
      unlock.mockReturnValueOnce(late.promise).mockReturnValue(never());
      let answer: unknown;
      readSession().then(session => {
        answer = session;
      });

      await jest.advanceTimersByTimeAsync(2000);
      late.resolve(
        JSON.stringify({ accessToken: ACCESS, refreshToken: REFRESH }),
      );
      await jest.advanceTimersByTimeAsync(200 + 2000);

      expect(answer).toEqual({ state: 'unreadable', broken: false });
      // Nothing of the late answer was kept: the next read has to ask the phone again.
      unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));
      await expect(readSession()).resolves.toEqual({
        state: 'unreadable',
        broken: true,
      });
    });

    it('unlocking: an answer just inside the 2 seconds counts', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      const slow = deferred<string>();
      unlock.mockReturnValueOnce(slow.promise);
      const reading = readSession();

      await jest.advanceTimersByTimeAsync(1999);
      slow.resolve(
        JSON.stringify({ accessToken: ACCESS, refreshToken: REFRESH }),
      );

      await expect(reading).resolves.toMatchObject({
        state: 'signedIn',
        accessToken: ACCESS,
      });
      expect(unlock).toHaveBeenCalledTimes(1);
    });

    it('locking: given up after exactly 5 seconds, and the sign in still works with readable text (AC-10)', async () => {
      lock.mockReturnValue(never());
      let done = false;
      writeSession(ACCESS, REFRESH).then(() => {
        done = true;
      });

      await jest.advanceTimersByTimeAsync(4999);
      expect(done).toBe(false);
      expect(writesToStorage().multiSet).toHaveLength(0);
      await jest.advanceTimersByTimeAsync(1);

      expect(done).toBe(true);
      // One try from JavaScript: the second try with a new key happens inside the module, within the same 5 seconds.
      expect(lock).toHaveBeenCalledTimes(1);
      expect(await storedLogin()).toEqual({
        session: null,
        token: ACCESS,
        refreshToken: REFRESH,
      });
      expect(await readAccessToken()).toBe(ACCESS);
    });

    it('locking: a result that comes after its 5 seconds is ignored', async () => {
      const late = deferred<string>();
      lock.mockReturnValue(late.promise);
      const writing = writeSession(ACCESS, REFRESH);
      await jest.advanceTimersByTimeAsync(5000);
      await writing;
      jest.clearAllMocks();

      late.resolve(lockedLogin(ACCESS, REFRESH));
      await jest.advanceTimersByTimeAsync(10000);

      // The late locked text is written nowhere: the readable form stays the one in use.
      expect(writesToStorage()).toEqual({ multiSet: [], others: 0 });
      expect(await storedLogin()).toEqual({
        session: null,
        token: ACCESS,
        refreshToken: REFRESH,
      });
      expect(await hasSession()).toBe(true);
    });

    it('locking: a result just inside the 5 seconds counts', async () => {
      const slow = deferred<string>();
      lock.mockReturnValue(slow.promise);
      const writing = writeSession(ACCESS, REFRESH);

      await jest.advanceTimersByTimeAsync(4999);
      slow.resolve(lockedLogin(ACCESS, REFRESH));
      await writing;

      expect((await storedLogin()).session).toBe(lockedLogin(ACCESS, REFRESH));
      await expectNoReadableToken();
    });
  });

  describe('a phone that can not lock (AC-10, AC-15)', () => {
    it('the sign in still works: both tokens readable in one write, and the locked key emptied', async () => {
      lock.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      await writeSession(ACCESS, REFRESH);

      const writes = writesToStorage();
      expect(writes.others).toBe(0);
      expect(writes.multiSet).toHaveLength(1);
      expect(writes.multiSet[0]).toHaveLength(3);
      expect(writes.multiSet[0]).toEqual(
        expect.arrayContaining([
          ['session', ''],
          ['token', ACCESS],
          ['refreshToken', REFRESH],
        ]),
      );
      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      expect(await hasSession()).toBe(true);
    });

    it('a locked text from before never stays beside the readable tokens', async () => {
      await writeSession(ACCESS, REFRESH);
      lock.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      await writeSession(NEW_ACCESS, NEW_REFRESH);

      expect(await storedLogin()).toEqual({
        session: null,
        token: NEW_ACCESS,
        refreshToken: NEW_REFRESH,
      });
      startTheAppAgain();
      delete NativeModules.SessionLock;
      expect(await readAccessToken()).toBe(NEW_ACCESS);
    });

    it('tries the lock once per run of the app: not at a renewal, and not when the readable login is read', async () => {
      lock.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));
      await writeSession(ACCESS, REFRESH);
      expect(lock).toHaveBeenCalledTimes(1);

      await writeSession(NEW_ACCESS, NEW_REFRESH);
      await readSession();
      await settle();

      expect(lock).toHaveBeenCalledTimes(1);
      expect(await storedLogin()).toEqual({
        session: null,
        token: NEW_ACCESS,
        refreshToken: NEW_REFRESH,
      });
    });

    it('the next start tries again, and locks the login if the phone now can', async () => {
      lock.mockRejectedValueOnce(refusal('LOCK_FAILED', 'KeyStoreException'));
      await writeSession(ACCESS, REFRESH);
      expect((await storedLogin()).token).toBe(ACCESS);

      startTheAppAgain();
      expect(await readAccessToken()).toBe(ACCESS);
      await settle();

      expect(lock).toHaveBeenCalledTimes(2);
      expect((await storedLogin()).session).toBe(lockedLogin(ACCESS, REFRESH));
      await expectNoReadableToken();
    });

    it('a failed locking of an updated login is tried once, and the rider stays signed in', async () => {
      await storeReadableLogin(ACCESS, REFRESH);
      lock.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      expect(await readAccessToken()).toBe(ACCESS);
      await settle();
      await writeSession(NEW_ACCESS, NEW_REFRESH);

      expect(lock).toHaveBeenCalledTimes(1);
      expect(await readAccessToken()).toBe(NEW_ACCESS);
      expect((await storedLogin()).token).toBe(NEW_ACCESS);
    });

    it('with no lock module at all (an iPhone, AC-15) the login is readable as before, and nothing is logged', async () => {
      delete NativeModules.SessionLock;

      await writeSession(ACCESS, REFRESH);
      startTheAppAgain();

      expect(await storedLogin()).toEqual({
        session: null,
        token: ACCESS,
        refreshToken: REFRESH,
      });
      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      await settle();
      expect(logged).not.toHaveBeenCalled();
    });
  });

  describe('log out wins over anything still running (AC-12)', () => {
    it('removes the login in both forms', async () => {
      await AsyncStorage.multiSet([
        ['session', lockedLogin(ACCESS, REFRESH)],
        ['token', ACCESS],
        ['refreshToken', REFRESH],
      ]);
      await readSession();

      await clearSession();

      expect(await storedLogin()).toEqual({
        session: null,
        token: null,
        refreshToken: null,
      });
      expect(await readSession()).toEqual({ state: 'none' });
      expect(await hasSession()).toBe(false);
    });

    it('a log out while a sign in is being written ends signed out', async () => {
      const locking = deferred<string>();
      lock.mockReturnValue(locking.promise);

      const writing = writeSession(ACCESS, REFRESH);
      const leaving = clearSession();
      locking.resolve(lockedLogin(ACCESS, REFRESH));
      await Promise.all([writing, leaving]);

      await expectNothingStored();
      expect(await readSession()).toEqual({ state: 'none' });
      expect(await readAccessToken()).toBeNull();
      expect(await hasSession()).toBe(false);
    });

    it('a log out while a renewal is being written ends signed out, and the old login does not answer meanwhile', async () => {
      await writeSession(ACCESS, REFRESH);
      const locking = deferred<string>();
      lock.mockReturnValue(locking.promise);

      const renewing = writeSession(NEW_ACCESS, NEW_REFRESH);
      const leaving = clearSession();
      // Asked while the log out waits for its turn: nobody is signed in any more.
      const meanwhile = readSession();
      locking.resolve(lockedLogin(NEW_ACCESS, NEW_REFRESH));
      await Promise.all([renewing, leaving]);

      expect(await meanwhile).toEqual({ state: 'none' });
      await expectNothingStored();
      expect(await readSession()).toEqual({ state: 'none' });
      expect(await hasSession()).toBe(false);
    });

    it('a log out while a renewal falls back to readable text ends signed out too', async () => {
      await writeSession(ACCESS, REFRESH);
      const locking = deferred<string>();
      lock.mockReturnValue(locking.promise);

      const renewing = writeSession(NEW_ACCESS, NEW_REFRESH);
      const leaving = clearSession();
      locking.reject(refusal('LOCK_FAILED', 'KeyStoreException'));
      await Promise.all([renewing, leaving]);

      await expectNothingStored();
      expect(await readSession()).toEqual({ state: 'none' });
    });

    it('a log out while an updated login is being locked ends signed out', async () => {
      await storeReadableLogin(ACCESS, REFRESH);
      const locking = deferred<string>();
      lock.mockReturnValue(locking.promise);
      expect(await readAccessToken()).toBe(ACCESS);
      await settle();
      expect(lock).toHaveBeenCalledTimes(1);

      const leaving = clearSession();
      locking.resolve(lockedLogin(ACCESS, REFRESH));
      await leaving;
      await settle();

      await expectNothingStored();
      expect(await readSession()).toEqual({ state: 'none' });
      expect(await hasSession()).toBe(false);
    });

    it('a log out before the locking of an updated login has its turn: nothing is locked or written', async () => {
      await storeReadableLogin(ACCESS, REFRESH);
      // The read hands the tokens over; its locking waits behind the log out asked for in the same moment.
      const reading = readSession();
      const leaving = clearSession();
      await Promise.all([reading, leaving]);
      await settle();

      await expectNothingStored();
      expect(await readSession()).toEqual({ state: 'none' });
    });

    it('a read that was waiting on the lock when the rider logged out does not sign them back in', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      const unlocking = deferred<string>();
      unlock.mockReturnValue(unlocking.promise);

      const reading = readSession();
      await settle();
      const leaving = clearSession();
      unlocking.resolve(
        JSON.stringify({ accessToken: ACCESS, refreshToken: REFRESH }),
      );
      await Promise.all([reading, leaving]);

      expect(await readSession()).toEqual({ state: 'none' });
      expect(await readAccessToken()).toBeNull();
      await expectNothingStored();
    });
  });

  describe('everyone who asks at the same moment shares one read (night run of 28 December, point 4)', () => {
    it('six readers of a locked login use the key once and all get the login', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));

      const answers = await Promise.all([
        readSession(),
        readSession(),
        readSession(),
        readAccessToken(),
        readAccessToken(),
        readAccessToken(),
      ]);

      expect(unlock).toHaveBeenCalledTimes(1);
      expect(answers.slice(3)).toEqual([ACCESS, ACCESS, ACCESS]);
      expect(answers[0]).toMatchObject({ state: 'signedIn' });
    });

    it('six readers of a phone that never answers all hear so after one wait, not six', async () => {
      jest.useFakeTimers();
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      unlock.mockReturnValue(never());
      const answers: unknown[] = [];
      for (let reader = 0; reader < 6; reader += 1) {
        readSession().then(session => answers.push(session));
      }

      // Two tries of 2 seconds and the 200 ms between them.
      await jest.advanceTimersByTimeAsync(2000 + 200 + 2000);

      expect(answers).toHaveLength(6);
      expect(answers[5]).toEqual({ state: 'unreadable', broken: false });
      expect(unlock).toHaveBeenCalledTimes(2);
    });

    it('whoever asks after a new sign in gets the new login, not the read that was under way', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      const unlocking = deferred<string>();
      unlock.mockReturnValueOnce(unlocking.promise);

      const before = readSession();
      const writing = writeSession(NEW_ACCESS, NEW_REFRESH);
      const after = readSession();
      unlocking.resolve(
        JSON.stringify({ accessToken: ACCESS, refreshToken: REFRESH }),
      );
      await writing;

      expect(await before).toMatchObject({ accessToken: ACCESS });
      expect(await after).toMatchObject({ accessToken: NEW_ACCESS });
      expect(await readAccessToken()).toBe(NEW_ACCESS);
    });

    it('a read that fails does not block the ones after it', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      (AsyncStorage.multiGet as jest.Mock).mockImplementationOnce(() =>
        Promise.reject(new Error('storage is down')),
      );

      await expect(readSession()).rejects.toThrow('storage is down');
      expect(await readAccessToken()).toBe(ACCESS);
    });
  });

  describe('the "no answer" mark the router listens to (AC-16, night run point 3)', () => {
    beforeEach(async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
    });
    const readWithNoAnswer = async () => {
      jest.useFakeTimers();
      unlock.mockRejectedValue(refusal('NO_ANSWER', 'KeyStoreException'));
      const reading = readSession();
      await jest.advanceTimersByTimeAsync(200);
      await reading;
      jest.useRealTimers();
      unlock.mockImplementation(async locked => unlockedTextOf(locked));
    };

    it('is off at the start, on after a read that got no answer, and tells its listeners once', async () => {
      const listener = jest.fn();
      const stopListening = subscribeLoginUnanswered(listener);
      expect(isLoginUnanswered()).toBe(false);

      await readWithNoAnswer();

      expect(isLoginUnanswered()).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
      stopListening();
    });

    it('goes off when the next read is answered', async () => {
      await readWithNoAnswer();
      const listener = jest.fn();
      const stopListening = subscribeLoginUnanswered(listener);

      await readSession();

      expect(isLoginUnanswered()).toBe(false);
      expect(listener).toHaveBeenCalledTimes(1);
      stopListening();
    });

    it('goes off when the login turns out broken (the app then moves on to Log in)', async () => {
      await readWithNoAnswer();
      unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));

      await readSession();

      expect(isLoginUnanswered()).toBe(false);
    });

    it('stays on while the login is removed, so the map is not drawn over a session that is ending (review, finding 4)', async () => {
      await readWithNoAnswer();
      const listener = jest.fn();
      const stopListening = subscribeLoginUnanswered(listener);

      await clearSession();

      expect(isLoginUnanswered()).toBe(true);
      expect(listener).not.toHaveBeenCalled();
      stopListening();
    });

    it('goes off when the end of the session says so, and tells its listeners', async () => {
      await readWithNoAnswer();
      const listener = jest.fn();
      const stopListening = subscribeLoginUnanswered(listener);

      forgetLoginUnanswered();

      expect(isLoginUnanswered()).toBe(false);
      expect(listener).toHaveBeenCalledTimes(1);
      stopListening();
    });

    it('goes off at a new sign in', async () => {
      await readWithNoAnswer();
      expect(isLoginUnanswered()).toBe(true);

      await writeSession(NEW_ACCESS, NEW_REFRESH);

      expect(isLoginUnanswered()).toBe(false);
    });

    describe('the count of logins read after all, which starts the app again (review, finding 1)', () => {
      it('is 0 at the start and stays 0 for a login that reads at the first try', async () => {
        expect(getLoginRecoveries()).toBe(0);

        await readSession();

        expect(getLoginRecoveries()).toBe(0);
      });

      it('goes up by one when an unanswered login is read after all, and is known when the listeners are told', async () => {
        await readWithNoAnswer();
        expect(getLoginRecoveries()).toBe(0);
        const seen: number[] = [];
        const stopListening = subscribeLoginUnanswered(() =>
          seen.push(getLoginRecoveries()),
        );

        await readSession();
        await readSession();

        expect(getLoginRecoveries()).toBe(1);
        expect(seen).toEqual([1]);
        stopListening();
      });

      it('does not go up when the login turns out broken, or when the session is ended', async () => {
        await readWithNoAnswer();
        unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));
        await readSession();
        expect(getLoginRecoveries()).toBe(0);

        unlock.mockImplementation(async locked => unlockedTextOf(locked));
        await readWithNoAnswer();
        forgetLoginUnanswered();
        await clearSession();
        expect(getLoginRecoveries()).toBe(0);
      });

      it('goes up again at each later recovery', async () => {
        await readWithNoAnswer();
        await readSession();
        // A log out and a new saved login, in the same run of the app.
        await clearSession();
        await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
        await readWithNoAnswer();
        await readSession();

        expect(getLoginRecoveries()).toBe(2);
      });
    });

    it('a listener that stopped listening is not told', async () => {
      const listener = jest.fn();
      subscribeLoginUnanswered(listener)();

      await readWithNoAnswer();

      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('no log line holds a token or the locked text (AC-14)', () => {
    let warned: jest.SpyInstance;
    let errored: jest.SpyInstance;

    beforeEach(() => {
      warned = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      errored = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
    });
    afterEach(() => {
      warned.mockRestore();
      errored.mockRestore();
    });

    // Everything this run wrote to the console, as one text.
    const logText = () =>
      [logged, warned, errored]
        .flatMap(spy => spy.mock.calls)
        .flat()
        .map(part => {
          const text = part instanceof Error ? part.stack : undefined;
          return `${String(part)} ${text ?? ''} ${JSON.stringify(part) ?? ''}`;
        })
        .join('\n');
    const expectNoSecretLogged = (...alsoSecret: string[]) => {
      const text = logText();
      const secrets = [
        ACCESS,
        REFRESH,
        NEW_ACCESS,
        NEW_REFRESH,
        lockedLogin(ACCESS, REFRESH),
        lockedLogin(NEW_ACCESS, NEW_REFRESH),
        ...alsoSecret,
      ];
      for (const secret of secrets) {
        expect(text).not.toContain(secret);
        // Not even a piece of one: its signature part, or its base64 start.
        expect(text).not.toContain(secret.slice(-20));
        expect(text).not.toContain(secret.slice(0, 20));
      }
    };

    it('a broken login logs one line with the code and the name of the failure', async () => {
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));

      await readSession();

      expect(logged).toHaveBeenCalledTimes(1);
      expect(logText()).toContain('BROKEN');
      expect(logText()).toContain('AEADBadTagException');
      expectNoSecretLogged();
    });

    it('no answer, twice', async () => {
      jest.useFakeTimers();
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      unlock.mockRejectedValue(refusal('NO_ANSWER', 'KeyStoreException'));

      const reading = readSession();
      await jest.advanceTimersByTimeAsync(200);
      await reading;

      expect(logged).toHaveBeenCalledTimes(2);
      expectNoSecretLogged();
    });

    it('a Keystore that never answers, for unlocking and for locking', async () => {
      jest.useFakeTimers();
      await AsyncStorage.setItem('session', lockedLogin(ACCESS, REFRESH));
      unlock.mockReturnValue(never());
      lock.mockReturnValue(never());

      const reading = readSession();
      await jest.advanceTimersByTimeAsync(4200);
      await reading;
      const writing = writeSession(NEW_ACCESS, NEW_REFRESH);
      await jest.advanceTimersByTimeAsync(5000);
      await writing;

      expect(logged).toHaveBeenCalled();
      expectNoSecretLogged();
    });

    it('a lock that fails at a sign in', async () => {
      lock.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      await writeSession(ACCESS, REFRESH);

      expect(logged).toHaveBeenCalledTimes(1);
      expect(logText()).toContain('LOCK_FAILED');
      expectNoSecretLogged();
    });

    it('an unlocked text that is not a login: the text itself is never logged, nor the error that quotes it', async () => {
      // A cut off login: JSON.parse refuses it, and its error message can quote the text.
      const cutOff = `{"accessToken":"${ACCESS}","refreshToken":"${REFRESH}`;
      await AsyncStorage.setItem('session', lockedTextOf(cutOff));
      await readSession();
      // And one that is only the token.
      startTheAppAgain();
      await AsyncStorage.setItem('session', lockedTextOf(ACCESS));
      await readSession();
      // And valid JSON with the tokens under other names.
      startTheAppAgain();
      const otherNames = JSON.stringify({ token: ACCESS, refresh: REFRESH });
      await AsyncStorage.setItem('session', lockedTextOf(otherNames));
      await readSession();

      expect(logged).toHaveBeenCalledTimes(3);
      expectNoSecretLogged(
        lockedTextOf(cutOff),
        lockedTextOf(ACCESS),
        lockedTextOf(otherNames),
        // The first letters of the text, which a JSON error likes to quote.
        cutOff.slice(0, 10),
        ACCESS.slice(0, 10),
      );
    });

    it('storage that refuses the locked text of an updated login, with an error that quotes what it was given', async () => {
      await storeReadableLogin(ACCESS, REFRESH);
      (AsyncStorage.multiSet as jest.Mock).mockImplementationOnce(pairs =>
        Promise.reject(new Error(`could not write ${JSON.stringify(pairs)}`)),
      );

      expect(await readAccessToken()).toBe(ACCESS);
      await settle();

      expect(logged).toHaveBeenCalledTimes(1);
      expectNoSecretLogged();
      // The rider is still signed in, with the readable login untouched.
      expect((await storedLogin()).token).toBe(ACCESS);
    });

    it('storage that refuses a sign in: the store itself logs nothing', async () => {
      (AsyncStorage.multiSet as jest.Mock).mockImplementationOnce(pairs =>
        Promise.reject(new Error(`could not write ${JSON.stringify(pairs)}`)),
      );

      await expect(writeSession(ACCESS, REFRESH)).rejects.toThrow();

      expectNoSecretLogged();
    });

    it('the search above would find a token if one were logged', () => {
      console.log('The login could not be unlocked', new Error(ACCESS));
      expect(() => expectNoSecretLogged()).toThrow();
    });
  });
});
