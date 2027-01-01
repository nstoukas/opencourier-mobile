import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import {
  persistQueryClientRestore,
  persistQueryClientSave,
  persistQueryClientSubscribe,
} from '@tanstack/react-query-persist-client';
import { QueryKeys } from '@app/utilities/queryKeys';
import { resetLockedQueryStorageForTests } from './lockedQueryStorage';
import { clearSavedQueries, persistOptions } from './queryPersistence';

// Row 435: React Query calls `persistClient` on every cache event, including queries that are never saved.
// Using the real persister, a real QueryClient cache, and a counted `lockSaved`, prove that only new data in
// kept queries triggers a save, saves stay within ~1 s, failed/skipped saves retry, and logout leaves nothing.

const lockedTextOf = (text: string) =>
  `v1:${Buffer.from(text, 'utf8').toString('base64')}`;
const unlockedTextOf = (locked: string) =>
  Buffer.from(locked.slice(3), 'base64').toString('utf8');
const refusal = (code: 'NO_ANSWER' | 'LOCK_FAILED', name: string) =>
  Object.assign(new Error(name), { code });

const lockSaved = jest.fn<Promise<string>, [string]>();
const unlockSaved = jest.fn<Promise<string>, [string]>();

const rider = {
  id: 'courier-1',
  firstName: 'Nikos',
  status: 'ONLINE',
};
const job1 = {
  id: 'job-1',
  status: 'DISPATCHED',
  pickupName: 'Pizza Roma',
  dropoffName: 'Eleni Papadopoulou',
};
const job2 = {
  id: 'job-2',
  status: 'PICKED_UP',
  pickupName: 'Souvlaki Bar',
  dropoffName: 'Giorgos Nikolaou',
};

// The persister's throttle remembers the timestamp of the last save across tests, so each test starts later.
let clock = Date.now();

describe('queryPersistence does less work (row 435)', () => {
  let queryClient: QueryClient;
  let unsubscribe: (() => void) | undefined;
  let logged: jest.SpyInstance;

  const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

  // Restores the saved cache into a brand-new QueryClient, simulating an app restart.
  const restoreOnRestart = async () => {
    resetLockedQueryStorageForTests();
    const fresh = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    await persistQueryClientRestore({
      queryClient: fresh,
      persister: persistOptions.persister,
      maxAge: persistOptions.maxAge,
    });
    return fresh;
  };

  beforeEach(async () => {
    jest.useFakeTimers({ now: clock });
    await AsyncStorage.clear();
    await clearSavedQueries();
    resetLockedQueryStorageForTests();
    jest.clearAllMocks();

    lockSaved.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlockSaved
      .mockReset()
      .mockImplementation(async locked => unlockedTextOf(locked));
    NativeModules.SessionLock = {
      lock: jest.fn(),
      unlock: jest.fn(),
      lockSaved,
      unlockSaved,
    };

    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    unsubscribe = persistQueryClientSubscribe({
      queryClient,
      persister: persistOptions.persister,
      dehydrateOptions: persistOptions.dehydrateOptions,
    });
    logged = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    unsubscribe?.();
    unsubscribe = undefined;
    queryClient.clear();
    // Flush any pending throttle timer on this test's clock before advancing to the next test.
    await pass(15000);
    await clearSavedQueries();
    clock = Date.now() + 60000;
    jest.useRealTimers();
    delete NativeModules.SessionLock;
    logged.mockRestore();
  });

  it('after a first save, non-kept reads, a mutation, and the start and failure of a job list read cause no further lockSaved call', async () => {
    // First save of kept data.
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.user],
      queryFn: async () => rider,
    });
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.inProgressOrders],
      queryFn: async () => [job1],
    });
    await pass(1500);
    const countAfterFirstSave = lockSaved.mock.calls.length;
    expect(countAfterFirstSave).toBeGreaterThanOrEqual(1);

    // Non-kept reads: deliveryRoute, dispatchState, newOrders.
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.deliveryRoute, 'job-1', 'DISPATCHED'],
      queryFn: async () => [{ points: [] }],
    });
    await pass(1500);

    await queryClient.fetchQuery({
      queryKey: [QueryKeys.dispatchState],
      queryFn: async () => ({ current: null, next: null }),
    });
    await pass(1500);

    await queryClient.fetchQuery({
      queryKey: [QueryKeys.newOrders],
      queryFn: async () => [{ id: 'offer-1' }],
    });
    await pass(1500);

    // A mutation in the cache.
    await queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: async () => 'done' })
      .execute(undefined);
    await pass(1500);

    // Start and failure of a job list read (keeps existing data, no new dataUpdatedAt / dataUpdateCount).
    let rejectJobRead!: (err: Error) => void;
    const failedRead = queryClient
      .fetchQuery({
        queryKey: [QueryKeys.inProgressOrders],
        queryFn: () =>
          new Promise((_, reject) => {
            rejectJobRead = reject;
          }),
      })
      .catch(() => undefined);
    // Start of the fetch happened while pending.
    await pass(1500);
    rejectJobRead(new Error('Network offline'));
    await failedRead;
    await pass(1500);

    // None of those events changed kept data, so lockSaved was never called again.
    expect(lockSaved).toHaveBeenCalledTimes(countAfterFirstSave);
  });

  it('new data in a saved query is on the phone within about 1 s and a restart restores it', async () => {
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.inProgressOrders],
      queryFn: async () => [job1],
    });
    // First data settles on disk; the 1 s throttle window is still open after that save.
    await pass(1500);
    const before = lockSaved.mock.calls.length;

    // Fresh server data arrives for the exact same query key (only dataUpdatedAt / dataUpdateCount change).
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.inProgressOrders],
      queryFn: async () => [job1, job2],
    });

    // Within ~1 s (1100 ms) the new data is locked and saved — a 10 s throttle would miss this.
    await pass(1100);
    expect(lockSaved).toHaveBeenCalledTimes(before + 1);

    const restored = await restoreOnRestart();
    expect(restored.getQueryData([QueryKeys.inProgressOrders])).toEqual([
      job1,
      job2,
    ]);
    restored.clear();
  });

  it('an edit by hand of the job list (setQueryData) is on the phone within about 1 s and a restart restores it', async () => {
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.inProgressOrders],
      queryFn: async () => [job1],
    });
    await pass(1500);
    const before = lockSaved.mock.calls.length;

    // Hand edit (like a hand-back or split) of the exact same query key.
    const edited = { ...job1, status: 'PICKED_UP' };
    queryClient.setQueryData([QueryKeys.inProgressOrders], [edited]);

    await pass(1100);
    expect(lockSaved).toHaveBeenCalledTimes(before + 1);

    const restored = await restoreOnRestart();
    expect(restored.getQueryData([QueryKeys.inProgressOrders])).toEqual([
      edited,
    ]);
    restored.clear();
  });

  it('a save the phone gave no answer to (setItem answers false) is tried again at the next cache event with no new data', async () => {
    // First save succeeds and establishes the query in the cache.
    queryClient.setQueryData([QueryKeys.inProgressOrders], [job1]);
    await pass(1500);
    const before = lockSaved.mock.calls.length;

    // Phone gives NO_ANSWER -> lockedQueryStorage.setItem returns false and skips writing.
    lockSaved.mockRejectedValueOnce(refusal('NO_ANSWER', 'KeyStoreException'));
    queryClient.setQueryData([QueryKeys.inProgressOrders], [job2]);
    await pass(1500);

    expect(lockSaved).toHaveBeenCalledTimes(before + 1);
    const stillOld = await restoreOnRestart();
    expect(stillOld.getQueryData([QueryKeys.inProgressOrders])).toEqual([job1]);
    stillOld.clear();

    // A later cache event with no new kept data (reading a non-kept query) retries the skipped save.
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.newOrders],
      queryFn: async () => [],
    });
    await pass(1500);

    expect(lockSaved).toHaveBeenCalledTimes(before + 2);
    const restored = await restoreOnRestart();
    expect(restored.getQueryData([QueryKeys.inProgressOrders])).toEqual([job2]);
    restored.clear();
  });

  it('a save whose storage write threw is tried again at the next cache event with no new data', async () => {
    queryClient.setQueryData([QueryKeys.inProgressOrders], [job1]);
    await pass(1500);
    const before = lockSaved.mock.calls.length;

    // AsyncStorage.setItem throws once -> savingPersister's storage.setItem rejects, clearing handedOver.
    jest
      .spyOn(AsyncStorage, 'setItem')
      .mockRejectedValueOnce(new Error('Disk busy'));

    queryClient.setQueryData([QueryKeys.inProgressOrders], [job2]);
    await pass(1500);

    expect(lockSaved).toHaveBeenCalledTimes(before + 1);
    const stillOld = await restoreOnRestart();
    expect(stillOld.getQueryData([QueryKeys.inProgressOrders])).toEqual([job1]);
    stillOld.clear();

    // Next cache event with no new kept data retries and succeeds.
    await queryClient.fetchQuery({
      queryKey: [QueryKeys.dispatchState],
      queryFn: async () => ({ current: null, next: null }),
    });
    await pass(1500);

    expect(lockSaved).toHaveBeenCalledTimes(before + 2);
    const restored = await restoreOnRestart();
    expect(restored.getQueryData([QueryKeys.inProgressOrders])).toEqual([job2]);
    restored.clear();
  });

  it('after log out nothing of the old rider is stored, also when a save was waiting', async () => {
    // Initial save completes, starting the 1 s throttle window.
    queryClient.setQueryData([QueryKeys.user], rider);
    queryClient.setQueryData([QueryKeys.inProgressOrders], [job1]);
    await pass(100);
    expect(lockSaved).toHaveBeenCalledTimes(1);

    // Second change schedules a waiting save inside the 1 s throttle window.
    queryClient.setQueryData([QueryKeys.inProgressOrders], [job1, job2]);
    await pass(100);

    // Log out: reset queries and clear saved queries while the throttled save is waiting.
    queryClient.resetQueries();
    await clearSavedQueries();

    // Let any waiting throttle timer fire.
    await pass(3000);

    // Nothing of the old rider (user or jobs) is stored or restored.
    const raw = await AsyncStorage.getItem('queryCache');
    const text = raw ? unlockedTextOf(raw) : '';
    expect(text).not.toContain(job1.dropoffName);
    expect(text).not.toContain(job2.dropoffName);
    expect(text).not.toContain(rider.firstName);

    const restored = await restoreOnRestart();
    expect(restored.getQueryData([QueryKeys.user])).toBeUndefined();
    expect(restored.getQueryData([QueryKeys.inProgressOrders])).toBeUndefined();
    restored.clear();
  });

  it('after log out, the same rider data is saved again at the next login even with the same timestamps', async () => {
    const fixedTime = Date.now();
    // Unsubscribe automatic events so we control the exact logout -> re-login save sequence directly.
    unsubscribe?.();
    unsubscribe = undefined;

    queryClient.setQueryData([QueryKeys.user], rider, { updatedAt: fixedTime });
    queryClient.setQueryData([QueryKeys.inProgressOrders], [job1], {
      updatedAt: fixedTime,
    });
    await persistQueryClientSave({
      queryClient,
      persister: persistOptions.persister,
      dehydrateOptions: persistOptions.dehydrateOptions,
    });
    await pass(1500);
    expect(lockSaved).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem('queryCache')).toMatch(/^v1:/);

    // Log out clears storage and must also clear `handedOver`.
    await clearSavedQueries();
    expect(await AsyncStorage.getItem('queryCache')).toBeNull();

    // Next login of the same rider with the exact same query state (same hash, updatedAt, updateCount).
    const nextLoginClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    nextLoginClient.setQueryData([QueryKeys.user], rider, {
      updatedAt: fixedTime,
    });
    nextLoginClient.setQueryData([QueryKeys.inProgressOrders], [job1], {
      updatedAt: fixedTime,
    });
    await persistQueryClientSave({
      queryClient: nextLoginClient,
      persister: persistOptions.persister,
      dehydrateOptions: persistOptions.dehydrateOptions,
    });
    await pass(1500);

    // If removeClient forgot to clear handedOver, this save would be skipped and storage would stay null.
    expect(lockSaved).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem('queryCache')).toMatch(/^v1:/);

    const restored = await restoreOnRestart();
    expect(restored.getQueryData([QueryKeys.user])).toEqual(rider);
    expect(restored.getQueryData([QueryKeys.inProgressOrders])).toEqual([job1]);
    restored.clear();
    nextLoginClient.clear();
  });
});
