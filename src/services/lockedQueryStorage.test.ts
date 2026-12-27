import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import {
  persistQueryClientRestore,
  persistQueryClientSave,
} from '@tanstack/react-query-persist-client';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  lockedQueryStorage,
  resetLockedQueryStorageForTests,
} from './lockedQueryStorage';
import { clearSavedQueries, persistOptions } from './queryPersistence';
import { endExpiredSession, saveSession } from './session';
import {
  readSession,
  resetSessionStoreForTests,
  writeSession,
} from './sessionStore';

jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Scope row 431: the deliveries the app keeps for 24 hours (spec 0009) hold customers' names, phones, addresses and
// notes. They are saved locked, the way row 430 locks the login, with a key of their own. The lock is Kotlin, which
// Jest can't run, so a pretend `NativeModules.SessionLock` stands in and the tests decide what it answers.
//
// The saves and restores here go through the app's real persister (`persistOptions` from queryPersistence.ts), so a
// persister that was handed the phone's plain storage again fails these tests.

// One delivery as the app holds it, with what must never be readable on the phone.
const CUSTOMER_NAME = 'Eleni Papadopoulou';
const CUSTOMER_PHONE = '+30 694 555 0199';
const CUSTOMER_ADDRESS = 'Dimitriados 112, Volos 382 21';
const CUSTOMER_NOTE = 'Ring twice, third floor, the dog is friendly';
const SECRETS = [
  CUSTOMER_NAME,
  CUSTOMER_PHONE,
  CUSTOMER_ADDRESS,
  CUSTOMER_NOTE,
];
const heldJob = {
  id: 'job-1',
  status: 'DISPATCHED',
  pickupName: 'Pizza Roma',
  dropoffName: CUSTOMER_NAME,
  dropoffPhoneNumber: CUSTOMER_PHONE,
  dropoffLocationFormattedAddress: CUSTOMER_ADDRESS,
  dropoffNotes: CUSTOMER_NOTE,
  customerNotes: [CUSTOMER_NOTE],
};

// A login that looks real, for the tests about the two keys.
const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';

// What the pretend module does to a text: base64, so nothing in it can be found by searching. The saved deliveries
// get a mark of their own inside, so a test can tell which of the two keys locked a text.
const lockedWith = (key: 'login' | 'saved', text: string) =>
  `v1:${Buffer.from(`${key}|${text}`, 'utf8').toString('base64')}`;
const unlockedWith = (key: 'login' | 'saved', locked: string) => {
  const inside = Buffer.from(locked.slice(3), 'base64').toString('utf8');
  if (!inside.startsWith(`${key}|`)) {
    // Another key locked it: the real module calls that broken.
    throw Object.assign(new Error('AEADBadTagException'), { code: 'BROKEN' });
  }
  return inside.slice(key.length + 1);
};
// The Kotlin module refuses with a code and the name of what went wrong, never with the text.
const refusal = (code: 'BROKEN' | 'NO_ANSWER' | 'LOCK_FAILED', name: string) =>
  Object.assign(new Error(name), { code });
const never = <T>() => new Promise<T>(() => {});
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();
const lockSaved = jest.fn<Promise<string>, [string]>();
const unlockSaved = jest.fn<Promise<string>, [string]>();

// Where the pretend clock of the next test starts.
let clock = Date.now();

const SAVED_KEY = 'queryCache';
const saved = () => AsyncStorage.getItem(SAVED_KEY);
// Every value in the phone's storage, as one text to search.
const everythingStored = async () => {
  const pairs = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
  return pairs.map(([name, value]) => `${name}=${value ?? ''}`).join('\n');
};
const expectNoCustomerReadable = async () => {
  const all = await everythingStored();
  for (const secret of SECRETS) {
    expect(all).not.toContain(secret);
  }
};
// The app's cache holding the rider's job, as after a load from the server.
const appWithTheJob = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
  client.setQueryData([QueryKeys.inProgressOrders], [heldJob]);
  client.setQueryData([QueryKeys.user], { id: 'courier-1' });
  return client;
};
// Lets the clock run, with everything that waits on it. The persister saves at most once a second.
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
// What the app does about a second after its data changes: saves the cache through its persister.
const save = async (client: QueryClient = appWithTheJob()) => {
  persistQueryClientSave({
    queryClient: client,
    persister: persistOptions.persister,
    dehydrateOptions: persistOptions.dehydrateOptions,
  });
  await pass(1500);
};
// What the app does when it starts: reads the saved copy into an empty cache. Gives back the jobs it found.
const restore = async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
  // The app's provider goes on when a restore fails (PersistQueryClientProvider catches it), and so does this.
  await persistQueryClientRestore({
    queryClient: client,
    persister: persistOptions.persister,
    maxAge: persistOptions.maxAge,
  }).catch(() => undefined);
  return client.getQueryData([QueryKeys.inProgressOrders]);
};
// A new run of the app: what it remembered about a failed lock is gone.
const startTheAppAgain = () => {
  resetLockedQueryStorageForTests();
  resetSessionStoreForTests();
};
// The readable copy an app from before row 431 left on the phone.
const leaveReadableCopy = async () => {
  delete NativeModules.SessionLock;
  await save();
  NativeModules.SessionLock = { lock, unlock, lockSaved, unlockSaved };
  startTheAppAgain();
  expect(await saved()).toContain(CUSTOMER_NAME);
};

describe('the deliveries saved on the phone are locked (row 431)', () => {
  let logged: jest.SpyInstance;
  let warned: jest.SpyInstance;
  let errored: jest.SpyInstance;

  const everythingLogged = () =>
    [logged, warned, errored]
      .flatMap(spy => spy.mock.calls)
      .flat()
      .map(part => {
        const stack = part instanceof Error ? part.stack : '';
        return `${String(part)} ${stack} ${JSON.stringify(part) ?? ''}`;
      })
      .join('\n');
  const expectNoSecretLogged = (...alsoSecret: string[]) => {
    const text = everythingLogged();
    for (const secret of [...SECRETS, ...alsoSecret]) {
      expect(text).not.toContain(secret);
      expect(text).not.toContain(secret.slice(0, 12));
    }
  };

  beforeEach(async () => {
    // The persister saves at most once a second and remembers when it last did, so the pretend clock of each test
    // starts after the one before it. Starting again at the real time would look like the past to it.
    jest.useFakeTimers({ now: clock });
    await AsyncStorage.clear();
    jest.clearAllMocks();
    lock
      .mockReset()
      .mockImplementation(async text => lockedWith('login', text));
    unlock
      .mockReset()
      .mockImplementation(async locked => unlockedWith('login', locked));
    lockSaved
      .mockReset()
      .mockImplementation(async text => lockedWith('saved', text));
    unlockSaved
      .mockReset()
      .mockImplementation(async locked => unlockedWith('saved', locked));
    NativeModules.SessionLock = { lock, unlock, lockSaved, unlockSaved };
    // A sign in, so an end of the session in one test is not silenced by the one before. Then an empty phone.
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await AsyncStorage.clear();
    resetSessionStoreForTests();
    jest.clearAllMocks();
    logged = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    warned = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    errored = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await pass(10000);
    clock = Date.now() + 60000;
    jest.useRealTimers();
    delete NativeModules.SessionLock;
    logged.mockRestore();
    warned.mockRestore();
    errored.mockRestore();
  });

  describe('saving and reading back', () => {
    it('a saved delivery leaves no customer name, phone, address or note readable anywhere in storage', async () => {
      await save();

      const text = await saved();
      expect(text).toMatch(/^v1:/);
      await expectNoCustomerReadable();
      // The whole saved text went to the lock, and the locked text is all that was written.
      expect(lockSaved).toHaveBeenCalledTimes(1);
      expect(lockSaved.mock.calls[0][0]).toContain(CUSTOMER_NAME);
      expect(text).toBe(lockedWith('saved', lockSaved.mock.calls[0][0]));
    });

    it('the test would see a readable copy: the same save on a phone with no lock holds all four', async () => {
      delete NativeModules.SessionLock;

      await save();

      const all = await everythingStored();
      for (const secret of SECRETS) {
        expect(all).toContain(secret);
      }
    });

    it('a restart gives the saved delivery back, so a rider with no signal still sees it', async () => {
      await save();
      startTheAppAgain();

      expect(await restore()).toEqual([heldJob]);
      expect(unlockSaved).toHaveBeenCalledTimes(1);
      await expectNoCustomerReadable();
    });

    it('every later save is locked too', async () => {
      await save();
      const client = appWithTheJob();
      client.setQueryData(
        [QueryKeys.inProgressOrders],
        [{ ...heldJob, dropoffNotes: 'Leave it with the kiosk next door' }],
      );
      await save(client);

      expect(await saved()).toMatch(/^v1:/);
      expect(await everythingStored()).not.toContain('kiosk next door');
      await expectNoCustomerReadable();
    });

    it('with nothing saved, a restore finds nothing and asks the phone for nothing', async () => {
      expect(await restore()).toBeUndefined();
      expect(unlockSaved).not.toHaveBeenCalled();
    });
  });

  describe('a rider who updates the app', () => {
    it('gets the older readable copy back, without the key', async () => {
      await leaveReadableCopy();

      expect(await restore()).toEqual([heldJob]);
      expect(unlockSaved).not.toHaveBeenCalled();
    });

    it('and the next save locks it: no readable copy is left in use', async () => {
      await leaveReadableCopy();
      await restore();

      await save();

      expect(await saved()).toMatch(/^v1:/);
      await expectNoCustomerReadable();
      startTheAppAgain();
      expect(await restore()).toEqual([heldJob]);
    });
  });

  describe('saved deliveries that can not be unlocked are dropped, never a crash', () => {
    beforeEach(async () => {
      await save();
      startTheAppAgain();
      jest.clearAllMocks();
    });

    it('BROKEN: nothing is restored, at once and with no second try, and nothing throws', async () => {
      unlockSaved.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));

      await expect(restore()).resolves.toBeUndefined();
      await expect(lockedQueryStorage.getItem(SAVED_KEY)).resolves.toBeNull();

      expect(unlockSaved).toHaveBeenCalledTimes(2);
      await expectNoCustomerReadable();
    });

    it('no answer: asked once more after 200 ms, then nothing is restored', async () => {
      unlockSaved.mockRejectedValue(refusal('NO_ANSWER', 'KeyStoreException'));
      let answer: unknown = 'not yet';
      lockedQueryStorage.getItem(SAVED_KEY).then(text => {
        answer = text;
      });

      await pass(199);
      expect(unlockSaved).toHaveBeenCalledTimes(1);
      await pass(1);

      expect(unlockSaved).toHaveBeenCalledTimes(2);
      expect(answer).toBeNull();
    });

    it('no answer the first time and a good second try: the delivery is restored', async () => {
      unlockSaved.mockRejectedValueOnce(
        refusal('NO_ANSWER', 'KeyStoreException'),
      );
      const restoring = restore();
      await pass(200);

      expect(await restoring).toEqual([heldJob]);
      expect(unlockSaved).toHaveBeenCalledTimes(2);
    });

    it('a Keystore that never answers: each try is given up after exactly 2 seconds, and the start is not held up longer', async () => {
      unlockSaved.mockReturnValue(never());
      let answer: unknown = 'not yet';
      lockedQueryStorage.getItem(SAVED_KEY).then(text => {
        answer = text;
      });

      await pass(1999);
      expect(unlockSaved).toHaveBeenCalledTimes(1);
      await pass(1 + 199);
      expect(unlockSaved).toHaveBeenCalledTimes(1);
      await pass(1);
      expect(unlockSaved).toHaveBeenCalledTimes(2);
      await pass(1999);
      expect(answer).toBe('not yet');
      await pass(1);

      expect(answer).toBeNull();
    });

    it('a Keystore that never answers, through the whole restore: nothing restored, nothing thrown', async () => {
      unlockSaved.mockReturnValue(never());
      const restoring = restore();
      await pass(4200);

      await expect(restoring).resolves.toBeUndefined();
    });

    it('a build with no lock module: nothing is restored and nothing throws', async () => {
      delete NativeModules.SessionLock;

      // Null, not the locked text: handed on as it is, it would fail later as text that is not JSON.
      await expect(lockedQueryStorage.getItem(SAVED_KEY)).resolves.toBeNull();
      await expect(restore()).resolves.toBeUndefined();
    });

    it('an older module that only knows the login: nothing is restored, and the login key is not tried on it', async () => {
      NativeModules.SessionLock = { lock, unlock };

      await expect(lockedQueryStorage.getItem(SAVED_KEY)).resolves.toBeNull();
      await expect(restore()).resolves.toBeUndefined();
      expect(unlock).not.toHaveBeenCalled();
    });

    it('an unlocked text that is not the saved cache (rubbish from the phone): nothing restored, nothing thrown', async () => {
      unlockSaved.mockResolvedValue(`{"clientState": ${CUSTOMER_NAME}`);

      await expect(restore()).resolves.toBeUndefined();
      // The library throws such a copy away, so the next start does not meet it again.
      expect(await saved()).toBeNull();
    });

    it('after a copy was dropped, the next save works and is restored at the next start', async () => {
      unlockSaved.mockRejectedValueOnce(
        refusal('BROKEN', 'AEADBadTagException'),
      );
      expect(await restore()).toBeUndefined();

      await save();
      startTheAppAgain();

      expect(await restore()).toEqual([heldJob]);
      await expectNoCustomerReadable();
    });
  });

  describe('a phone that can not lock keeps the copy readable, as before', () => {
    it('the save still happens, and a restart restores it', async () => {
      lockSaved.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      await save();

      expect(await saved()).toContain(CUSTOMER_NAME);
      startTheAppAgain();
      expect(await restore()).toEqual([heldJob]);
    });

    it('tries the lock once in a run of the app, not at every save', async () => {
      lockSaved.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      await save();
      await save();
      await save();

      expect(lockSaved).toHaveBeenCalledTimes(1);
      expect(await saved()).toContain(CUSTOMER_NAME);
    });

    it('tries again after a restart, and locks the copy if the phone now can', async () => {
      lockSaved.mockRejectedValueOnce(
        refusal('LOCK_FAILED', 'KeyStoreException'),
      );
      await save();
      expect(await saved()).toContain(CUSTOMER_NAME);

      startTheAppAgain();
      expect(await restore()).toEqual([heldJob]);
      await save();

      expect(lockSaved).toHaveBeenCalledTimes(2);
      expect(await saved()).toMatch(/^v1:/);
      await expectNoCustomerReadable();
    });

    it('with no lock module (an iPhone) nothing is logged', async () => {
      delete NativeModules.SessionLock;

      await save();
      await restore();

      expect(logged).not.toHaveBeenCalled();
    });
  });

  // Review of row 431: one slow moment of the phone must not write customers' details readable. Only a phone
  // that says it can't lock keeps the readable copy.
  describe('a lock that gets no answer in time skips that save', () => {
    const NEW_NOTE = 'Leave it with the kiosk next door';
    const appWithANewNote = () => {
      const client = appWithTheJob();
      client.setQueryData(
        [QueryKeys.inProgressOrders],
        [{ ...heldJob, dropoffNotes: NEW_NOTE }],
      );
      return client;
    };
    const expectNothingReadable = async () => {
      await expectNoCustomerReadable();
      expect(await everythingStored()).not.toContain(NEW_NOTE);
    };

    it('is given up after exactly 5 seconds, and nothing is written: not locked, not readable', async () => {
      lockSaved.mockReturnValue(never());
      let done = false;
      lockedQueryStorage.setItem(SAVED_KEY, CUSTOMER_NAME).then(() => {
        done = true;
      });

      await pass(4999);
      expect(done).toBe(false);
      await pass(1);

      expect(done).toBe(true);
      expect(await saved()).toBeNull();
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      await expectNothingReadable();
    });

    it('the copy saved before stays exactly as it was', async () => {
      await save();
      const before = await saved();
      expect(before).toMatch(/^v1:/);
      lockSaved.mockReturnValue(never());

      await save(appWithANewNote());
      await pass(6000);

      expect(await saved()).toBe(before);
      await expectNothingReadable();
      // A restart still gives the rider the delivery as it was last saved.
      startTheAppAgain();
      expect(await restore()).toEqual([heldJob]);
    });

    it('an answer that comes after the 5 seconds is ignored', async () => {
      const late = deferred<string>();
      lockSaved.mockReturnValue(late.promise);
      const saving = lockedQueryStorage.setItem(SAVED_KEY, CUSTOMER_NAME);
      await pass(5000);
      await saving;

      late.resolve(lockedWith('saved', CUSTOMER_NAME));
      await pass(10000);

      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      expect(await saved()).toBeNull();
    });

    it('while one lock is unanswered no second one starts, during the wait and after it', async () => {
      lockSaved.mockReturnValue(never());
      const first = lockedQueryStorage.setItem(SAVED_KEY, CUSTOMER_NAME);
      await pass(1000);

      // During the wait: the second save ends at once, with nothing asked and nothing written.
      await lockedQueryStorage.setItem(SAVED_KEY, CUSTOMER_PHONE);
      expect(lockSaved).toHaveBeenCalledTimes(1);
      await pass(4000);
      await first;
      // After the wait was given up, the phone still has not answered.
      await lockedQueryStorage.setItem(SAVED_KEY, CUSTOMER_ADDRESS);
      await save();

      expect(lockSaved).toHaveBeenCalledTimes(1);
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      await expectNothingReadable();
    });

    it.each([
      [
        'with a locked text',
        (late: ReturnType<typeof deferred<string>>) =>
          late.resolve(lockedWith('saved', 'late')),
      ],
      [
        'with a refusal',
        (late: ReturnType<typeof deferred<string>>) =>
          late.reject(refusal('LOCK_FAILED', 'KeyStoreException')),
      ],
    ])(
      'once the phone has answered late %s, the next save is locked again',
      async (_name, answer) => {
        const late = deferred<string>();
        lockSaved.mockReturnValueOnce(late.promise);
        await save();
        await pass(6000);
        expect(await saved()).toBeNull();

        answer(late);
        await pass(0);
        await save(appWithANewNote());

        expect(lockSaved).toHaveBeenCalledTimes(2);
        expect(await saved()).toMatch(/^v1:/);
        await expectNothingReadable();
        startTheAppAgain();
        expect(await restore()).toEqual([
          { ...heldJob, dropoffNotes: NEW_NOTE },
        ]);
      },
    );

    it('a module that itself says NO_ANSWER is treated the same: skipped, and tried again at the next save', async () => {
      lockSaved.mockRejectedValueOnce(
        refusal('NO_ANSWER', 'KeyStoreException'),
      );

      await save();
      expect(await saved()).toBeNull();
      await save();

      expect(lockSaved).toHaveBeenCalledTimes(2);
      expect(await saved()).toMatch(/^v1:/);
      await expectNothingReadable();
    });

    it('only a refusal keeps the readable copy, and is not tried again in that run', async () => {
      lockSaved.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      await save();
      await save();

      expect(lockSaved).toHaveBeenCalledTimes(1);
      expect(await saved()).toContain(CUSTOMER_NAME);
    });

    it('for the login nothing changed: no answer still falls back to readable text, and is not tried again in that run', async () => {
      lock.mockReturnValue(never());
      const writing = writeSession(ACCESS, REFRESH);
      await pass(5000);
      await writing;

      expect(await AsyncStorage.getItem('token')).toBe(ACCESS);
      expect(await readSession()).toMatchObject({ state: 'signedIn' });
      // And it still counts as "can't" for the rest of this run: a renewal does not ask the phone again.
      await writeSession(ACCESS, REFRESH);
      expect(lock).toHaveBeenCalledTimes(1);
    });
  });

  describe('a log out or an ended session while the saved copy is being unlocked brings nobody back', () => {
    beforeEach(async () => {
      await save();
      startTheAppAgain();
      jest.clearAllMocks();
    });

    it('a log out during the unlock: the restore gets nothing, though the phone then answers with the text', async () => {
      const unlocking = deferred<string>();
      unlockSaved.mockReturnValue(unlocking.promise);
      const lockedCopy = (await saved())!;
      const reading = lockedQueryStorage.getItem(SAVED_KEY);
      await pass(0);
      expect(unlockSaved).toHaveBeenCalledTimes(1);

      await clearSavedQueries();
      unlocking.resolve(unlockedWith('saved', lockedCopy));

      await expect(reading).resolves.toBeNull();
      expect(await saved()).toBeNull();
    });

    it('through the whole restore: the old rider and their delivery are not in the app', async () => {
      const unlocking = deferred<string>();
      unlockSaved.mockReturnValue(unlocking.promise);
      const lockedCopy = (await saved())!;
      const restoring = restore();
      await pass(0);

      await clearSavedQueries();
      unlocking.resolve(unlockedWith('saved', lockedCopy));

      await expect(restoring).resolves.toBeUndefined();
    });

    it('an ended session during the unlock does the same', async () => {
      const unlocking = deferred<string>();
      unlockSaved.mockReturnValue(unlocking.promise);
      const lockedCopy = (await saved())!;
      const restoring = restore();
      await pass(0);

      const ending = endExpiredSession({
        defaults: { headers: { common: {} } },
      } as any);
      await pass(100);
      await ending;
      unlocking.resolve(unlockedWith('saved', lockedCopy));

      await expect(restoring).resolves.toBeUndefined();
      expect(await saved()).toBeNull();
    });

    it('a removal during the second try at unlocking counts too', async () => {
      const unlocking = deferred<string>();
      const lockedCopy = (await saved())!;
      unlockSaved
        .mockRejectedValueOnce(refusal('NO_ANSWER', 'KeyStoreException'))
        .mockReturnValue(unlocking.promise);
      const reading = lockedQueryStorage.getItem(SAVED_KEY);
      await pass(200);
      expect(unlockSaved).toHaveBeenCalledTimes(2);

      await clearSavedQueries();
      unlocking.resolve(unlockedWith('saved', lockedCopy));

      await expect(reading).resolves.toBeNull();
    });

    it('with no removal, the same slow unlock does restore the delivery', async () => {
      const unlocking = deferred<string>();
      unlockSaved.mockReturnValue(unlocking.promise);
      const lockedCopy = (await saved())!;
      const restoring = restore();
      await pass(1000);

      unlocking.resolve(unlockedWith('saved', lockedCopy));

      expect(await restoring).toEqual([heldJob]);
    });
  });

  describe('a log out while a save is being locked leaves nothing saved', () => {
    it('the save is thrown away when the lock answers after the log out', async () => {
      const locking = deferred<string>();
      lockSaved.mockReturnValue(locking.promise);
      const saving = save();
      await pass(0);
      expect(lockSaved).toHaveBeenCalledTimes(1);

      // What a log out and an ended session both call.
      await clearSavedQueries();
      locking.resolve(lockedWith('saved', lockSaved.mock.calls[0][0]));
      await saving;
      await pass(3000);

      expect(await saved()).toBeNull();
      expect(await restore()).toBeUndefined();
    });

    it('the same when the lock fails after the log out: the readable text is not written either', async () => {
      const locking = deferred<string>();
      lockSaved.mockReturnValue(locking.promise);
      const saving = save();
      await pass(0);

      await clearSavedQueries();
      locking.reject(refusal('LOCK_FAILED', 'KeyStoreException'));
      await saving;
      await pass(3000);

      expect(await saved()).toBeNull();
      await expectNoCustomerReadable();
    });

    it('the same when the lock never answers', async () => {
      lockSaved.mockReturnValue(never());
      const saving = save();
      await pass(0);

      await clearSavedQueries();
      await pass(6000);
      await saving;

      expect(await saved()).toBeNull();
    });

    it('an ended session while a save is being locked leaves nothing saved either', async () => {
      const locking = deferred<string>();
      lockSaved.mockReturnValue(locking.promise);
      const saving = save();
      await pass(0);
      expect(lockSaved).toHaveBeenCalledTimes(1);

      // The real end of a session (a refused renewal, or a login the phone can't unlock).
      const ending = endExpiredSession({
        defaults: { headers: { common: {} } },
      } as any);
      await pass(100);
      await ending;
      locking.resolve(lockedWith('saved', lockSaved.mock.calls[0][0]));
      await saving;
      await pass(3000);

      expect(await saved()).toBeNull();
      await expectNoCustomerReadable();
      expect(await restore()).toBeUndefined();
    });

    it('a copy that was already saved is removed by the log out', async () => {
      await save();
      expect(await saved()).toMatch(/^v1:/);

      await clearSavedQueries();

      expect(await saved()).toBeNull();
    });

    it('the next rider on that phone is saved as usual', async () => {
      const locking = deferred<string>();
      lockSaved.mockReturnValueOnce(locking.promise);
      const saving = save();
      await pass(0);
      await clearSavedQueries();
      locking.resolve(lockedWith('saved', 'the last rider'));
      await saving;
      await pass(3000);

      await save();

      expect(await saved()).toMatch(/^v1:/);
      startTheAppAgain();
      expect(await restore()).toEqual([heldJob]);
    });
  });

  describe('the two keys never cost each other', () => {
    it('the saved deliveries use only their own key, and the login only its own', async () => {
      await writeSession(ACCESS, REFRESH);
      await save();
      startTheAppAgain();
      await readSession();
      await restore();

      expect(lock).toHaveBeenCalledTimes(1);
      expect(unlock).toHaveBeenCalledTimes(1);
      expect(lockSaved).toHaveBeenCalledTimes(1);
      expect(unlockSaved).toHaveBeenCalledTimes(1);
      expect(lock.mock.calls[0][0]).not.toContain(CUSTOMER_NAME);
      expect(lockSaved.mock.calls[0][0]).not.toContain(ACCESS);
    });

    it('a saved copy that is broken or can not be locked leaves the login as it was', async () => {
      await writeSession(ACCESS, REFRESH);
      await save();
      const loginStored = await AsyncStorage.getItem('session');
      startTheAppAgain();
      unlockSaved.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));
      lockSaved.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      expect(await restore()).toBeUndefined();
      await save();

      expect(await AsyncStorage.getItem('session')).toBe(loginStored);
      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: ACCESS,
        refreshToken: REFRESH,
      });
      // The login is still locked at its next renewal: the saved copy's failure is not held against it.
      await writeSession(ACCESS, REFRESH);
      expect((await AsyncStorage.getItem('session')) ?? '').toMatch(/^v1:/);
      expect(await AsyncStorage.getItem('token')).toBeFalsy();
    });

    it('a login that is broken or can not be locked leaves the saved deliveries as they were', async () => {
      await writeSession(ACCESS, REFRESH);
      await save();
      const copyStored = await saved();
      startTheAppAgain();
      unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));
      lock.mockRejectedValue(refusal('LOCK_FAILED', 'KeyStoreException'));

      expect(await readSession()).toEqual({
        state: 'unreadable',
        broken: true,
      });
      await writeSession(ACCESS, REFRESH);

      expect(await saved()).toBe(copyStored);
      expect(await restore()).toEqual([heldJob]);
      // And the next save of the deliveries is still locked.
      await save();
      expect(await saved()).toMatch(/^v1:/);
      await expectNoCustomerReadable();
    });
  });

  describe('no log line holds the saved text', () => {
    it('when unlocking fails as broken, as no answer, and by never answering', async () => {
      await save();
      const locked = (await saved())!;
      startTheAppAgain();
      unlockSaved.mockRejectedValueOnce(
        refusal('BROKEN', 'AEADBadTagException'),
      );
      await restore();
      unlockSaved.mockRejectedValue(refusal('NO_ANSWER', 'KeyStoreException'));
      const noAnswer = restore();
      await pass(200);
      await noAnswer;
      unlockSaved.mockReturnValue(never());
      const stuck = restore();
      await pass(4200);
      await stuck;

      expect(logged).toHaveBeenCalled();
      expect(everythingLogged()).toContain('BROKEN');
      expectNoSecretLogged(locked);
    });

    it('when locking fails, and when it never answers', async () => {
      lockSaved.mockRejectedValueOnce(
        refusal('LOCK_FAILED', 'KeyStoreException'),
      );
      await save();
      startTheAppAgain();
      lockSaved.mockReturnValue(never());
      const saving = save();
      await pass(6000);
      await saving;

      expect(logged).toHaveBeenCalledTimes(2);
      expect(everythingLogged()).toContain('LOCK_FAILED');
      expectNoSecretLogged();
    });

    it('the search above would find a customer in a logged text', () => {
      console.log('The saved deliveries could not be locked', heldJob);
      expect(() => expectNoSecretLogged()).toThrow();
    });
  });
});
