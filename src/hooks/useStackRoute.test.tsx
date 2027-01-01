import React from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useStackRoute } from './useStackRoute';
import { QUERY_CACHE_MAX_AGE_MS } from '@app/services/queryPersistence';
import { services } from '@app/services/service';
import { RouteLegKind, StackRoute } from '@app/types/route';
import { QueryKeys } from '@app/utilities/queryKeys';

describe('useStackRoute (spec 0048, AC-10)', () => {
  let queryClient: QueryClient;
  let appStateListeners: Array<(state: AppStateStatus) => void> = [];
  const mockGetStackRoute = jest.fn();

  const sampleStackRoute: StackRoute = {
    legs: [
      {
        kind: RouteLegKind.BetweenStops,
        distanceMetres: 1200,
        durationSeconds: 240,
        points: [{ latitude: 39.36, longitude: 22.94 }],
        toStopNumber: 2,
      },
    ],
    stops: [
      {
        number: 1,
        deliveryId: 'deliv-1',
        stop: 'PICKUP',
        latitude: 39.36,
        longitude: 22.94,
        done: true,
      },
      {
        number: 2,
        deliveryId: 'deliv-2',
        stop: 'PICKUP',
        latitude: 39.37,
        longitude: 22.95,
        done: false,
      },
    ],
  };

  beforeEach(() => {
    appStateListeners = [];
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((type, listener) => {
        appStateListeners.push(listener as any);
        return {
          remove: () => {
            appStateListeners = appStateListeners.filter(l => l !== listener);
          },
        } as any;
      });

    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          gcTime: 0,
        },
      },
    });

    jest.clearAllMocks();
    mockGetStackRoute.mockResolvedValue(sampleStackRoute);
    services.routeService.getStackRoute = mockGetStackRoute;
  });

  afterEach(() => {
    // Unmount hooks before clearing the cache so the route's 5-minute gcTime timer is cancelled (row 435).
    cleanup();
    queryClient.clear();
    jest.restoreAllMocks();
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it('holds deliveryId and serverStatuses in the query key and fetches data', async () => {
    const { result } = renderHook(
      () =>
        useStackRoute({
          deliveryId: 'deliv-1',
          serverStatuses: 'DISPATCHED+DISPATCHED',
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(sampleStackRoute);
    expect(mockGetStackRoute).toHaveBeenCalledWith('deliv-1');

    const cacheState = queryClient.getQueryState([
      QueryKeys.stackRoute,
      'deliv-1',
      'DISPATCHED+DISPATCHED',
    ]);
    expect(cacheState).toBeDefined();
    expect(cacheState?.data).toEqual(sampleStackRoute);
  });

  it('is disabled when deliveryId is undefined, serverStatuses is undefined, or waitingToSend is true', () => {
    // 1. deliveryId is undefined
    const { result: noId } = renderHook(
      () =>
        useStackRoute({
          deliveryId: undefined,
          serverStatuses: 'DISPATCHED+DISPATCHED',
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    expect(noId.current.fetchStatus).toBe('idle');
    expect(mockGetStackRoute).not.toHaveBeenCalled();

    // 2. serverStatuses is undefined
    const { result: noStatus } = renderHook(
      () =>
        useStackRoute({
          deliveryId: 'deliv-1',
          serverStatuses: undefined,
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    expect(noStatus.current.fetchStatus).toBe('idle');
    expect(mockGetStackRoute).not.toHaveBeenCalled();

    // 3. waitingToSend is true
    const { result: waiting } = renderHook(
      () =>
        useStackRoute({
          deliveryId: 'deliv-1',
          serverStatuses: 'DISPATCHED+DISPATCHED',
          isJob: true,
          waitingToSend: true,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    expect(waiting.current.fetchStatus).toBe('idle');
    expect(mockGetStackRoute).not.toHaveBeenCalled();
  });

  // Row 373: how often a job's route is asked for while the rider moves.
  describe('the timed read on and off the drawn road (row 373)', () => {
    const ON = { latitude: 39.36, longitude: 22.94 };
    // About 860 m to the side.
    const OFF = { latitude: 39.362, longitude: 22.95 };
    const riderLegFrom = (start: { latitude: number; longitude: number }) => ({
      kind: RouteLegKind.RiderToPickup,
      distanceMetres: 1100,
      durationSeconds: 240,
      points: [start, { latitude: 39.37, longitude: start.longitude }],
    });
    const answer = (start: { latitude: number; longitude: number }) => ({
      legs: [riderLegFrom(start)],
      stops: [],
    });

    type Props = {
      own: { latitude: number; longitude: number } | null;
      isJob?: boolean;
      inFront?: boolean;
      waitingToSend?: boolean;
      deliveryId?: string;
    };

    const pass = async (ms: number) => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };

    const mount = async (initialProps: Props) => {
      const view = renderHook(
        ({
          own,
          isJob = true,
          inFront = true,
          waitingToSend = false,
          deliveryId = 'deliv-1',
        }: Props) =>
          useStackRoute({
            deliveryId,
            serverStatuses: 'DISPATCHED+DISPATCHED',
            isJob,
            waitingToSend,
            inFront,
            ownPosition: own,
          }),
        { wrapper, initialProps },
      );
      await pass(0);
      return view;
    };

    const stateWas = AppState.currentState;

    beforeEach(() => {
      // The hook reads only while the app is in use; Jest's AppState does not say so by itself.
      (AppState as { currentState: unknown }).currentState = 'active';
      jest.useFakeTimers();
      mockGetStackRoute.mockResolvedValue(answer(ON));
    });

    afterEach(() => {
      cleanup();
      queryClient.clear();
      jest.clearAllTimers();
      jest.useRealTimers();
      (AppState as { currentState: unknown }).currentState = stateWas;
    });

    it('on the road: not again at 15 s, again at 60 s', async () => {
      await mount({ own: ON });
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);

      await pass(59000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);
    });

    it('moving along the road asks for nothing extra, and does not restart the minute', async () => {
      const view = await mount({ own: ON });
      for (let step = 1; step <= 5; step++) {
        await pass(10000);
        view.rerender({
          own: { latitude: 39.36 + step * 0.001, longitude: 22.94 },
        });
      }
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
      await pass(10100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);
    });

    it('off the road: again after 15 s, and back to 60 s once the new answer starts near the rider', async () => {
      const view = await mount({ own: ON });
      mockGetStackRoute.mockResolvedValue(answer(OFF));
      view.rerender({ own: OFF });

      await pass(14000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);

      await pass(59000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(3);
    });

    it('flipping over the 200 m edge still gets a new line 15 s after first leaving it', async () => {
      const view = await mount({ own: ON });
      view.rerender({ own: OFF });
      for (const own of [ON, OFF]) {
        await pass(5000);
        view.rerender({ own });
      }
      await pass(4000);
      view.rerender({ own: ON });
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);
    });

    it('a new line that is off again waits 60 s, and after being on it may ask soon again', async () => {
      const view = await mount({ own: ON });
      view.rerender({ own: OFF });
      await pass(15100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);

      await pass(59000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(3);

      view.rerender({ own: ON });
      view.rerender({ own: OFF });
      await pass(14000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(3);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(4);
    });

    it('a new job starts fresh: off its line it asks again after 15 s', async () => {
      const view = await mount({ own: ON });
      view.rerender({ own: OFF });
      // Asked soon once, and the new line did not help.
      await pass(15100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);

      view.rerender({ own: OFF, deliveryId: 'deliv-2' });
      await pass(0);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(3);
      await pass(14000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(3);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(4);
    });

    it('with no position of its own the read stays at 60 s', async () => {
      await mount({ own: null });
      await pass(59000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['an offer', { isJob: false }],
      ['Home not in front', { inFront: false }],
    ] as const)(
      '%s: no timed read, on or off the road',
      async (_name, over) => {
        const view = await mount({ own: ON, ...over });
        await pass(5 * 60000);
        view.rerender({ own: OFF, ...over });
        await pass(5 * 60000);
        expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
      },
    );

    it('the app in the background: no timed read, off the road too', async () => {
      const view = await mount({ own: ON });
      act(() => {
        appStateListeners.forEach(listener => listener('background'));
      });
      view.rerender({ own: OFF });
      await pass(5 * 60000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
    });

    it('a step waiting to send: no timed read, off the road too', async () => {
      const view = await mount({ own: ON });
      view.rerender({ own: OFF, waitingToSend: true });
      await pass(5 * 60000);
      expect(mockGetStackRoute).toHaveBeenCalledTimes(1);
    });
  });

  // Row 435: stack routes are never saved on disk, so an unused route is dropped after 5 minutes,
  // while saved queries keep the app's 24-hour default gcTime.
  it('drops an unused stack route after 5 minutes while saved queries stay for 24 hours (row 435)', async () => {
    jest.useFakeTimers();
    const appLikeClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: QUERY_CACHE_MAX_AGE_MS },
      },
    });
    const appWrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={appLikeClient}>
        {children}
      </QueryClientProvider>
    );
    mockGetStackRoute.mockResolvedValueOnce(sampleStackRoute);

    try {
      appLikeClient.setQueryData([QueryKeys.inProgressOrders], [{ id: 'deliv-1' }]);

      const { unmount } = renderHook(
        () =>
          useStackRoute({
            deliveryId: 'deliv-1',
            serverStatuses: 'DISPATCHED+DISPATCHED',
            isJob: false,
            waitingToSend: false,
            inFront: true,
            ownPosition: null,
          }),
        { wrapper: appWrapper },
      );

      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });

      const routeKey = [
        QueryKeys.stackRoute,
        'deliv-1',
        'DISPATCHED+DISPATCHED',
      ];
      expect(appLikeClient.getQueryData(routeKey)).toEqual(sampleStackRoute);

      // Nobody shows the route anymore.
      unmount();

      await act(async () => {
        await jest.advanceTimersByTimeAsync(5 * 60_000 - 1000);
      });
      expect(appLikeClient.getQueryCache().find({ queryKey: routeKey })).toBeDefined();

      // At 5 minutes: the unused stack route is gone, while the saved query stays.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1000);
      });
      expect(appLikeClient.getQueryCache().find({ queryKey: routeKey })).toBeUndefined();
      expect(appLikeClient.getQueryData([QueryKeys.inProgressOrders])).toEqual([
        { id: 'deliv-1' },
      ]);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(
          QUERY_CACHE_MAX_AGE_MS - 5 * 60_000 - 1000,
        );
      });
      expect(appLikeClient.getQueryData([QueryKeys.inProgressOrders])).toEqual([
        { id: 'deliv-1' },
      ]);
    } finally {
      cleanup();
      appLikeClient.clear();
      jest.clearAllTimers();
      jest.useRealTimers();
    }
  });
});
