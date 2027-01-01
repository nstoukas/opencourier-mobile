import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Geolocation from 'react-native-geolocation-service';
import { User, UserStatus } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import {
  POSITION_REFRESH_MS,
  TrackingMode,
} from '@app/utilities/locationTracking';
import { QueryKeys } from '@app/utilities/queryKeys';
import { getOwnPosition, setOwnPosition } from '@app/services/ownPosition';
import { getLatestFix, setLatestFix } from '@app/services/latestFix';
import * as sosStore from '@app/services/sosStore';
import { useLocationTracking } from './useLocationTracking';

const mockSetUserLocation = jest.fn();
const mockGetInProgressOrders = jest.fn();

jest.mock('@app/services/service', () => ({
  services: {
    userService: {
      setUserLocation: (...args: any[]) => mockSetUserLocation(...args),
      getUser: jest.fn().mockResolvedValue(null),
    },
    orderService: {
      getInProgressOrders: () => mockGetInProgressOrders(),
    },
  },
}));

jest.mock('@app/services/sosStore', () => ({
  addSosPoint: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@app/services/onlineService', () => ({
  showOnlineService: jest.fn().mockResolvedValue(true),
  stopOnlineService: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0066 (row 209, AC-5): the OS watch drops its distance filter so still phones keep sending a
// position at least every 4 minutes; failed sends take their mark back; overlapping sends are skipped;
// 409 still stops sending; SOS follows the rider's ordinary mode; map & arrival still see every fix.
describe('useLocationTracking still-phone refresh & gate (spec 0066, row 209, AC-5)', () => {
  let queryClient: QueryClient;
  let watchCallback: ((pos: any) => void) | undefined;
  let watchIdCounter = 700;
  let currentTime = 1_000_000;

  const baseLat = 39.3622;
  const baseLon = 22.9425;
  // ~150 m north of base (past Waiting's 100 m and Job's 30 m distance threshold)
  const moved150mLat = 39.36355;
  // ~50 m north of base (past Job's 30 m, below Waiting's 100 m)
  const moved50mLat = 39.36265;
  // ~10 m north of base (below both thresholds)
  const moved10mLat = 39.36229;

  const onlineUser: User = {
    id: 'rider-refresh-1',
    status: UserStatus.Online,
    currentLocation: { latitude: 39.0, longitude: 22.0 },
  } as User;

  const offlineUser: User = {
    id: 'rider-refresh-1',
    status: UserStatus.Offline,
    currentLocation: { latitude: 39.0, longitude: 22.0 },
  } as User;

  const activeJob = {
    id: 'order-refresh-1',
    status: OrderStatus.dispatched,
  } as any;

  // gcTime: Infinity prevents a React Query timer from keeping the Jest worker alive.
  const createWrapper = () => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      },
    });
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };

  const fireFix = (
    latitude = baseLat,
    longitude = baseLon,
    accuracy = 12,
  ) => {
    act(() => {
      watchCallback?.({
        coords: { latitude, longitude, accuracy },
        timestamp: currentTime,
      });
    });
  };

  // Flush microtasks so rejected/resolved setUserLocation promises settle inside catch/then handlers.
  const flushPromises = async () => {
    await act(async () => {
      for (let i = 0; i < 10; i++) {
        await Promise.resolve();
      }
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockSetUserLocation.mockResolvedValue(undefined);
    mockGetInProgressOrders.mockResolvedValue([]);
    watchCallback = undefined;
    currentTime = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => currentTime);

    (Geolocation.watchPosition as jest.Mock).mockImplementation(
      (success: (pos: any) => void) => {
        watchCallback = success;
        watchIdCounter += 1;
        return watchIdCounter;
      },
    );
    (Geolocation.getCurrentPosition as jest.Mock).mockImplementation(() => {});

    setOwnPosition(null);
    setLatestFix(null);
  });

  afterEach(() => {
    // Unmount mounted hooks before resetting shared module stores (row 158).
    cleanup();
    setOwnPosition(null);
    setLatestFix(null);
    queryClient?.clear();
    jest.restoreAllMocks();
  });

  it('passes osWatchOptions (literal distanceFilter 0 and mode accuracy) to watchPosition for Waiting and Job', () => {
    const wrapper = createWrapper();
    const { rerender } = renderHook(
      ({ user }) => useLocationTracking(user, true),
      { initialProps: { user: onlineUser }, wrapper },
    );

    // Waiting: rough accuracy, 60 s interval, literal distanceFilter 0
    expect(Geolocation.watchPosition).toHaveBeenLastCalledWith(
      expect.any(Function),
      expect.any(Function),
      {
        interval: 60000,
        fastestInterval: 30000,
        distanceFilter: 0,
        enableHighAccuracy: false,
        showLocationDialog: false,
        showsBackgroundLocationIndicator: true,
      },
    );

    // Job: precise accuracy, 10 s interval, literal distanceFilter 0
    act(() => {
      queryClient.setQueryData([QueryKeys.inProgressOrders], [activeJob]);
    });
    rerender({ user: onlineUser });

    expect(Geolocation.watchPosition).toHaveBeenLastCalledWith(
      expect.any(Function),
      expect.any(Function),
      {
        interval: 10000,
        fastestInterval: 10000,
        distanceFilter: 0,
        enableHighAccuracy: true,
        showLocationDialog: false,
        showsBackgroundLocationIndicator: true,
      },
    );
  });

  it('Waiting mode: a still phone skips early fixes and sends again within 4 minutes with 59.9 s spacing', async () => {
    renderHook(() => useLocationTracking(onlineUser, true), {
      wrapper: createWrapper(),
    });

    // Initial fix goes out right away
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // Still fixes spaced 59.9 s apart: at 59.9 s, 119.8 s, and 179.7 s nothing is sent
    const spacingMs = 59_900;
    currentTime += spacingMs;
    fireFix(baseLat, baseLon);
    currentTime += spacingMs;
    fireFix(baseLat, baseLon);
    currentTime += spacingMs;
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // 4th still fix at 239.6 s (still <= 4 minutes) reaches the server
    currentTime += spacingMs;
    expect(currentTime - 1_000_000).toBeLessThanOrEqual(POSITION_REFRESH_MS);
    fireFix(baseLat, baseLon);
    await flushPromises();

    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);
    expect(mockSetUserLocation).toHaveBeenLastCalledWith({
      latitude: baseLat,
      longitude: baseLon,
    });
  });

  it('Job mode: a still phone skips fixes before 3 min 50 s and sends within 4 minutes with 9.9 s spacing', async () => {
    const wrapper = createWrapper();
    queryClient.setQueryData([QueryKeys.inProgressOrders], [activeJob]);

    const { result } = renderHook(() => useLocationTracking(onlineUser, true), {
      wrapper,
    });
    expect(result.current).toBe(TrackingMode.Job);

    // Initial fix sends
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // 23 still fixes at 9.9 s spacing (227.7 s elapsed < 230 s) -> none sent
    currentTime += 9_900 * 23;
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // 24th still fix at 237.6 s (<= 4 min) -> sent
    currentTime += 9_900;
    expect(currentTime - 1_000_000).toBeLessThanOrEqual(POSITION_REFRESH_MS);
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);
  });

  it('moved fixes still send as before once distance and fastestInterval are met', async () => {
    renderHook(() => useLocationTracking(onlineUser, true), {
      wrapper: createWrapper(),
    });

    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // Moved 150 m, but only 20 s passed (< 30 s fastestInterval) -> skipped
    currentTime += 20_000;
    fireFix(moved150mLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // 35 s since last send and 150 m away -> sent
    currentTime += 15_000;
    fireFix(moved150mLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);
    expect(mockSetUserLocation).toHaveBeenLastCalledWith({
      latitude: moved150mLat,
      longitude: baseLon,
    });
  });

  it('a send overlapping a pending one does not go out', async () => {
    let resolveFirst!: () => void;
    mockSetUserLocation.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveFirst = resolve;
        }),
    );

    renderHook(() => useLocationTracking(onlineUser, true), {
      wrapper: createWrapper(),
    });

    // First fix starts sending and stays pending
    fireFix(baseLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // Another fix arrives while the first send is still in flight -> must NOT send
    currentTime += 5_000;
    fireFix(baseLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // First send completes; advance to refresh time and start a second pending send
    resolveFirst();
    await flushPromises();

    let resolveRefresh!: () => void;
    mockSetUserLocation.mockImplementationOnce(
      () =>
        new Promise<void>(resolve => {
          resolveRefresh = resolve;
        }),
    );

    currentTime += 180_000;
    fireFix(baseLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);

    // A still fix arriving while the refresh send is still pending must NOT send again
    currentTime += 10_000;
    fireFix(baseLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);

    resolveRefresh();
    await flushPromises();
  });

  it('a failed send takes the mark back so the very next still fix tries again', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    renderHook(() => useLocationTracking(onlineUser, true), {
      wrapper: createWrapper(),
    });

    // Fix 1 at t = 0 succeeds
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // Fix 2 at t = 180 s (refresh due) fails with a network error
    mockSetUserLocation.mockRejectedValueOnce(new Error('Network offline'));
    currentTime += 180_000;
    fireFix(baseLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);

    // Let the rejection run its catch block and roll back lastForwarded to Fix 1
    await flushPromises();

    // Fix 3 arrives one interval later (60 s after the failed attempt):
    // because the mark was taken back, it retries right away instead of waiting another 3 minutes
    currentTime += 60_000;
    fireFix(baseLat, baseLon);
    await flushPromises();

    expect(mockSetUserLocation).toHaveBeenCalledTimes(3);
    logSpy.mockRestore();
  });

  it('a late failure from an older send does not overwrite a newer send mark', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    renderHook(() => useLocationTracking(onlineUser, true), {
      wrapper: createWrapper(),
    });

    // Fix 1 at t = 0 succeeds
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // Fix 2 at t = 180 s (still refresh) hangs pending
    let rejectRefresh!: (err: Error) => void;
    mockSetUserLocation.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectRefresh = reject;
        }),
    );
    currentTime += 180_000;
    fireFix(baseLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);

    // Fix 3 at t = 215 s: rider moved 150 m (> 30 s and > 100 m after Fix 2) -> sends & succeeds
    currentTime += 35_000;
    fireFix(moved150mLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(3);

    // Now Fix 2 rejects late; it must NOT roll back Fix 3's newer mark
    rejectRefresh(new Error('Late timeout'));
    await flushPromises();

    // 60 s after Fix 3, rider is still at moved150mLat -> must NOT send (only 60 s since Fix 3)
    currentTime += 60_000;
    fireFix(moved150mLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(3);

    logSpy.mockRestore();
  });

  it('a 409 outside SOS clears the watch, invalidates user, and stops sending even after the refresh time passes', async () => {
    const wrapper = createWrapper();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    mockSetUserLocation.mockRejectedValueOnce({
      response: { status: 409 },
    });
    renderHook(() => useLocationTracking(onlineUser, true, false), { wrapper });

    fireFix(baseLat, baseLon);
    await flushPromises();

    expect(Geolocation.clearWatch).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [QueryKeys.user] });

    // Even 5 minutes later, a stray fix is dropped
    currentTime += 300_000;
    fireFix(baseLat, baseLon);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);
  });

  it('a 409 inside SOS keeps the watch for SOS points, invalidates user, and stops ordinary sends even after the refresh time passes', async () => {
    const wrapper = createWrapper();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    mockSetUserLocation.mockRejectedValueOnce({
      response: { status: 409 },
    });
    renderHook(() => useLocationTracking(onlineUser, true, true), { wrapper });

    fireFix(baseLat, baseLon);
    await flushPromises();

    expect(Geolocation.clearWatch).not.toHaveBeenCalled();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [QueryKeys.user] });
    expect(sosStore.addSosPoint).toHaveBeenCalledTimes(1);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // 5 minutes later during SOS: SOS point is still saved, ordinary send stays stopped
    currentTime += 300_000;
    fireFix(baseLat, baseLon);
    expect(sosStore.addSosPoint).toHaveBeenCalledTimes(2);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);
  });

  it('during an SOS, ordinary sends follow the mode the rider would otherwise be in (Waiting, Job, or Offline)', async () => {
    const wrapper = createWrapper();

    // Case A: Offline with no job + SOS -> SOS points saved, NO ordinary sends even after 5 minutes
    const { rerender } = renderHook(
      ({ user }) => useLocationTracking(user, true, true),
      { initialProps: { user: offlineUser }, wrapper },
    );

    fireFix(baseLat, baseLon);
    currentTime += 300_000;
    fireFix(moved150mLat, baseLon);
    await flushPromises();

    expect(sosStore.addSosPoint).toHaveBeenCalledTimes(2);
    expect(mockSetUserLocation).not.toHaveBeenCalled();

    // Case B: Online waiting + SOS -> ordinary refresh obeys Waiting (not every 5 s)
    (sosStore.addSosPoint as jest.Mock).mockClear();
    rerender({ user: onlineUser });

    // First ordinary fix goes out
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // 5 s later, still -> SOS point saved, ordinary fix throttled
    currentTime += 5_000;
    fireFix(baseLat, baseLon);
    expect(sosStore.addSosPoint).toHaveBeenCalledTimes(2);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);

    // 180 s after the first ordinary fix (Waiting refresh due) -> ordinary fix goes out
    currentTime += 175_000;
    fireFix(baseLat, baseLon);
    await flushPromises();
    expect(sosStore.addSosPoint).toHaveBeenCalledTimes(3);
    expect(mockSetUserLocation).toHaveBeenCalledTimes(2);

    // Case C: Active job + SOS -> ordinary sends follow Job (50 m after 10 s sends, whereas Waiting would need 100 m & 30 s)
    act(() => {
      queryClient.setQueryData([QueryKeys.inProgressOrders], [activeJob]);
    });
    rerender({ user: onlineUser });

    currentTime += 10_000;
    fireFix(moved50mLat, baseLon);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(3);
  });

  it('every fix still updates the map position (ownPosition) and arrival check (latestFix), even when throttled', async () => {
    const wrapper = createWrapper();
    queryClient.setQueryData([QueryKeys.user], onlineUser);

    renderHook(() => useLocationTracking(onlineUser, true), { wrapper });

    // Fix 1: forwarded to server, ownPosition, and latestFix; user cache stays untouched (row 435)
    fireFix(baseLat, baseLon, 8);
    await flushPromises();
    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);
    expect(getOwnPosition()).toEqual({ latitude: baseLat, longitude: baseLon });
    expect(getLatestFix()).toEqual({
      latitude: baseLat,
      longitude: baseLon,
      accuracyMetres: 8,
      at: currentTime,
      askedRough: true,
    });
    expect(queryClient.getQueryData<User>([QueryKeys.user])).toBe(onlineUser);

    // Fix 2: 10 s later and only 10 m away -> throttled for server,
    // but ownPosition and latestFix MUST still receive it
    currentTime += 10_000;
    fireFix(moved10mLat, baseLon, 6);
    await flushPromises();

    expect(mockSetUserLocation).toHaveBeenCalledTimes(1);
    expect(getOwnPosition()).toEqual({
      latitude: moved10mLat,
      longitude: baseLon,
    });
    expect(getLatestFix()).toEqual({
      latitude: moved10mLat,
      longitude: baseLon,
      accuracyMetres: 6,
      at: currentTime,
      askedRough: true,
    });
    // Neither fix mutates or replaces the user query cache
    expect(queryClient.getQueryData<User>([QueryKeys.user])).toBe(onlineUser);
    expect(
      queryClient.getQueryData<User>([QueryKeys.user])?.currentLocation,
    ).toEqual({ latitude: 39.0, longitude: 22.0 });
  });
});
