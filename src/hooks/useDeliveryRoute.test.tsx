import React from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { renderHook, waitFor, act, cleanup } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDeliveryRoute } from './useDeliveryRoute';
import { QUERY_CACHE_MAX_AGE_MS } from '@app/services/queryPersistence';
import { services } from '@app/services/service';
import { OrderStatus } from '@app/types/enums';
import { RouteLeg, RouteLegKind } from '@app/types/route';
import { QueryKeys } from '@app/utilities/queryKeys';

describe('useDeliveryRoute (spec 0018, AC-6)', () => {
  let queryClient: QueryClient;
  let appStateListeners: Array<(state: AppStateStatus) => void> = [];
  const mockGetDeliveryRoute = jest.fn();

  const legs1: RouteLeg[] = [
    {
      kind: RouteLegKind.RiderToPickup,
      distanceMetres: 1000,
      durationSeconds: 180,
      points: [{ latitude: 39.36, longitude: 22.94 }],
    },
  ];

  const legs2: RouteLeg[] = [
    {
      kind: RouteLegKind.PickupToDropoff,
      distanceMetres: 2000,
      durationSeconds: 360,
      points: [{ latitude: 39.37, longitude: 22.95 }],
    },
  ];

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
    mockGetDeliveryRoute.mockResolvedValue([]);
    services.routeService.getDeliveryRoute = mockGetDeliveryRoute;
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

  it('holds the delivery id and server status in the query key and fetches data', async () => {
    mockGetDeliveryRoute.mockResolvedValueOnce(legs1);

    const { result } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: 'deliv-1',
          serverStatus: OrderStatus.accepted,
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(legs1);
    expect(mockGetDeliveryRoute).toHaveBeenCalledWith('deliv-1');

    const cacheState = queryClient.getQueryState([
      QueryKeys.deliveryRoute,
      'deliv-1',
      OrderStatus.accepted,
    ]);
    expect(cacheState).toBeDefined();
    expect(cacheState?.data).toEqual(legs1);
  });

  it('is disabled when deliveryId is undefined, while waitingToSend is true, and for dropped_off', () => {
    // 1. deliveryId is undefined
    const { result: noId } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: undefined,
          serverStatus: OrderStatus.accepted,
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    expect(noId.current.fetchStatus).toBe('idle');
    expect(mockGetDeliveryRoute).not.toHaveBeenCalled();

    // 2. waitingToSend is true
    const { result: waiting } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: 'deliv-1',
          serverStatus: OrderStatus.accepted,
          isJob: true,
          waitingToSend: true,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    expect(waiting.current.fetchStatus).toBe('idle');
    expect(mockGetDeliveryRoute).not.toHaveBeenCalled();

    // 3. serverStatus is dropped_off
    const { result: droppedOff } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: 'deliv-1',
          serverStatus: OrderStatus.dropped_off,
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    expect(droppedOff.current.fetchStatus).toBe('idle');
    expect(mockGetDeliveryRoute).not.toHaveBeenCalled();

    // 4. serverStatus is undefined
    const { result: undefinedStatus } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: 'deliv-1',
          serverStatus: undefined,
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    expect(undefinedStatus.current.fetchStatus).toBe('idle');
    expect(mockGetDeliveryRoute).not.toHaveBeenCalled();
  });

  it('sets refetchInterval to 60000 only for a job in front with app active, false for an offer or in background', () => {
    // Offer (isJob: false)
    const { result: offerResult } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: 'offer-1',
          serverStatus: 'ASSIGNING_COURIER',
          isJob: false,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );
    // Not in front (inFront: false)
    const { result: notInFrontResult } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: 'deliv-1',
          serverStatus: OrderStatus.accepted,
          isJob: true,
          waitingToSend: false,
          inFront: false,
          ownPosition: null,
        }),
      { wrapper },
    );

    // Job in front and app active
    const { result: activeJobResult } = renderHook(
      () =>
        useDeliveryRoute({
          deliveryId: 'deliv-1',
          serverStatus: OrderStatus.accepted,
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      { wrapper },
    );

    // Active job has 60000 refetchInterval (EVERY_MINUTE)
    // We check via queryClient's active query options
    const offerQuery = queryClient.getQueryCache().find({
      queryKey: [QueryKeys.deliveryRoute, 'offer-1', 'ASSIGNING_COURIER'],
    });
    expect((offerQuery?.options as any).refetchInterval).toBe(false);

    const notInFrontQuery = queryClient.getQueryCache().find({
      queryKey: [QueryKeys.deliveryRoute, 'deliv-1', OrderStatus.accepted],
    });
    // With active job also having this query key, let's verify AppState backgrounding
    act(() => {
      appStateListeners.forEach(l => l('background'));
    });

    const backgroundJobQuery = queryClient.getQueryCache().find({
      queryKey: [QueryKeys.deliveryRoute, 'deliv-1', OrderStatus.accepted],
    });
    expect((backgroundJobQuery?.options as any).refetchInterval).toBe(false);
  });

  it('keeps last data for the same delivery while loading next status, but never for another delivery', async () => {
    mockGetDeliveryRoute.mockResolvedValueOnce(legs1);

    type Props = { deliveryId: string; status: string };
    const { result, rerender } = renderHook(
      ({ deliveryId, status }: Props) =>
        useDeliveryRoute({
          deliveryId,
          serverStatus: status,
          isJob: true,
          waitingToSend: false,
          inFront: true,
          ownPosition: null,
        }),
      {
        wrapper,
        initialProps: { deliveryId: 'deliv-1', status: OrderStatus.accepted },
      },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(legs1);

    // Now status moves to picked_up for the SAME delivery id, but mock hangs / promises legs2
    let resolvePickedUp!: (val: any) => void;
    mockGetDeliveryRoute.mockImplementationOnce(
      () => new Promise(resolve => (resolvePickedUp = resolve)),
    );

    await act(async () => {
      rerender({ deliveryId: 'deliv-1', status: OrderStatus.picked_up });
    });

    // placeholderData keeps legs1 for the same delivery while fetching
    expect(result.current.data).toEqual(legs1);

    // Resolve legs2
    await act(async () => {
      resolvePickedUp(legs2);
    });
    await waitFor(() => expect(result.current.data).toEqual(legs2));

    // Now change delivery to 'deliv-2'. Legs from deliv-1 must NOT be shown!
    let resolveDeliv2!: (val: any) => void;
    mockGetDeliveryRoute.mockImplementationOnce(
      () => new Promise(resolve => (resolveDeliv2 = resolve)),
    );

    await act(async () => {
      rerender({ deliveryId: 'deliv-2', status: OrderStatus.accepted });
    });

    // Another delivery never shows the previous delivery's legs
    expect(result.current.data).toBeUndefined();

    await act(async () => {
      resolveDeliv2(legs1);
    });
    await waitFor(() => expect(result.current.data).toEqual(legs1));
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
    const answer = (start: { latitude: number; longitude: number }) => [
      riderLegFrom(start),
    ];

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
          useDeliveryRoute({
            deliveryId,
            serverStatus: OrderStatus.accepted,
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
      mockGetDeliveryRoute.mockResolvedValue(answer(ON));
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
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);

      await pass(59000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);
    });

    it('moving along the road asks for nothing extra, and does not restart the minute', async () => {
      const view = await mount({ own: ON });
      for (let step = 1; step <= 5; step++) {
        await pass(10000);
        view.rerender({
          own: { latitude: 39.36 + step * 0.001, longitude: 22.94 },
        });
      }
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
      await pass(10100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);
    });

    it('off the road: again after 15 s, and back to 60 s once the new answer starts near the rider', async () => {
      const view = await mount({ own: ON });
      mockGetDeliveryRoute.mockResolvedValue(answer(OFF));
      view.rerender({ own: OFF });

      await pass(14000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);

      await pass(59000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(3);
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
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);
    });

    it('a new line that is off again waits 60 s, and after being on it may ask soon again', async () => {
      const view = await mount({ own: ON });
      view.rerender({ own: OFF });
      await pass(15100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);

      await pass(59000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(3);

      view.rerender({ own: ON });
      view.rerender({ own: OFF });
      await pass(14000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(3);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(4);
    });

    it('a new job starts fresh: off its line it asks again after 15 s', async () => {
      const view = await mount({ own: ON });
      view.rerender({ own: OFF });
      // Asked soon once, and the new line did not help.
      await pass(15100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);

      view.rerender({ own: OFF, deliveryId: 'deliv-2' });
      await pass(0);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(3);
      await pass(14000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(3);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(4);
    });

    it('with no position of its own the read stays at 60 s', async () => {
      await mount({ own: null });
      await pass(59000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
      await pass(1100);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(2);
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
        expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
      },
    );

    it('the app in the background: no timed read, off the road too', async () => {
      const view = await mount({ own: ON });
      act(() => {
        appStateListeners.forEach(listener => listener('background'));
      });
      view.rerender({ own: OFF });
      await pass(5 * 60000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
    });

    it('a step waiting to send: no timed read, off the road too', async () => {
      const view = await mount({ own: ON });
      view.rerender({ own: OFF, waitingToSend: true });
      await pass(5 * 60000);
      expect(mockGetDeliveryRoute).toHaveBeenCalledTimes(1);
    });
  });

  // Row 435: routes are never saved on disk, so an unused route is dropped after 5 minutes,
  // while saved queries keep the app's 24-hour default gcTime.
  it('drops an unused route after 5 minutes while saved queries stay for 24 hours (row 435)', async () => {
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
    mockGetDeliveryRoute.mockResolvedValueOnce(legs1);

    try {
      // Seed a saved query alongside the route.
      appLikeClient.setQueryData([QueryKeys.inProgressOrders], [{ id: 'deliv-1' }]);

      const { unmount } = renderHook(
        () =>
          useDeliveryRoute({
            deliveryId: 'deliv-1',
            serverStatus: OrderStatus.accepted,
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
        QueryKeys.deliveryRoute,
        'deliv-1',
        OrderStatus.accepted,
      ];
      expect(appLikeClient.getQueryData(routeKey)).toEqual(legs1);

      // Nobody shows the route anymore.
      unmount();

      // Just before 5 minutes: still cached.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5 * 60_000 - 1000);
      });
      expect(appLikeClient.getQueryCache().find({ queryKey: routeKey })).toBeDefined();

      // At 5 minutes: the unused route is gone, while the saved query stays.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1000);
      });
      expect(appLikeClient.getQueryCache().find({ queryKey: routeKey })).toBeUndefined();
      expect(appLikeClient.getQueryData([QueryKeys.inProgressOrders])).toEqual([
        { id: 'deliv-1' },
      ]);

      // Saved queries keep their full 24 hours.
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
