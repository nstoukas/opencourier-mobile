import React from 'react';
import { AppState, AppStateStatus } from 'react-native';
import {
  renderHook,
  act,
  waitFor,
  cleanup,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { client } from '@app/services/Client';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  useDispatchState,
  useIsDispatchStopped,
  DispatchState,
  WeatherSupplementView,
} from './useDispatchState';
import { useWeatherSupplement } from './useWeatherSupplement';

jest.mock('@app/services/Client', () => ({
  client: {
    get: jest.fn(),
  },
}));

describe('useDispatchState (spec 0014 AC-7, review fix af6d39c)', () => {
  let appStateListeners: Array<(state: AppStateStatus) => void> = [];
  let subscriptionRemoveSpy: jest.Mock;
  let activeQueryClient: QueryClient | undefined;

  const mockDispatchState: DispatchState = {
    current: {
      reason: 'HEAT',
      startsAt: '2026-11-01T10:00:00Z',
      endsAt: '2026-11-01T15:00:00Z',
      message: 'Dispatch is stopped until 17:00 (heat).',
    },
    next: null,
  };

  const createWrapper = () => {
    activeQueryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          gcTime: 0,
        },
      },
    });
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={activeQueryClient!}>
        {children}
      </QueryClientProvider>
    );
  };

  const triggerAppState = (state: AppStateStatus) => {
    AppState.currentState = state;
    act(() => {
      appStateListeners.forEach(listener => listener(state));
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    appStateListeners = [];
    AppState.currentState = 'active';
    subscriptionRemoveSpy = jest.fn();

    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((event: string, listener: any) => {
        if (event === 'change') {
          appStateListeners.push(listener);
        }
        return {
          remove: () => {
            subscriptionRemoveSpy();
            appStateListeners = appStateListeners.filter(l => l !== listener);
          },
        } as any;
      });
  });

  afterEach(() => {
    activeQueryClient?.clear();
    jest.restoreAllMocks();
  });

  it("GETs 'dispatch-state' with the app's client and returns data.result", async () => {
    (client.get as jest.Mock).mockResolvedValueOnce({
      data: {
        error: null,
        result: mockDispatchState,
      },
    });

    const { result, unmount } = renderHook(() => useDispatchState(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(client.get).toHaveBeenCalledWith('dispatch-state');
    expect(result.current.data).toEqual(mockDispatchState);
    unmount();
  });

  it("refetches when AppState changes to 'active'", async () => {
    (client.get as jest.Mock).mockResolvedValue({
      data: {
        error: null,
        result: mockDispatchState,
      },
    });

    const { result, unmount } = renderHook(() => useDispatchState(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.get).toHaveBeenCalledTimes(1);

    // Transition to background: refetch must NOT be called
    triggerAppState('background');
    expect(client.get).toHaveBeenCalledTimes(1);

    // Transition to active: refetch MUST be called
    triggerAppState('active');
    await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));
    unmount();
  });

  it('removes AppState listener on unmount', async () => {
    (client.get as jest.Mock).mockResolvedValue({
      data: {
        error: null,
        result: mockDispatchState,
      },
    });

    const { unmount } = renderHook(() => useDispatchState(), {
      wrapper: createWrapper(),
    });

    expect(subscriptionRemoveSpy).not.toHaveBeenCalled();
    unmount();
    expect(subscriptionRemoveSpy).toHaveBeenCalledTimes(1);
  });

  describe('polling interval (inFront and AppState gating)', () => {
    it('sets refetchInterval to 60000 ms while inFront is true and AppState is active', async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: mockDispatchState },
      });

      const { result, unmount } = renderHook(() => useDispatchState(true), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));

      const query = activeQueryClient
        ?.getQueryCache()
        .find({ queryKey: [QueryKeys.dispatchState] });
      const observer = (query as any)?.observers?.[0];
      expect(observer?.options?.refetchInterval).toBe(60_000);
      unmount();
    });

    it('sets refetchInterval to false when inFront is false', async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: mockDispatchState },
      });

      const { result, unmount } = renderHook(() => useDispatchState(false), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));

      const query = activeQueryClient
        ?.getQueryCache()
        .find({ queryKey: [QueryKeys.dispatchState] });
      const observer = (query as any)?.observers?.[0];
      expect(observer?.options?.refetchInterval).toBe(false);
      unmount();
    });

    it('sets refetchInterval to false when AppState is backgrounded', async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: mockDispatchState },
      });

      const { result, unmount } = renderHook(() => useDispatchState(true), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));

      const query = activeQueryClient
        ?.getQueryCache()
        .find({ queryKey: [QueryKeys.dispatchState] });
      const observer = (query as any)?.observers?.[0];
      expect(observer?.options?.refetchInterval).toBe(60_000);

      // App transitions to background
      triggerAppState('background');

      await waitFor(() => {
        expect(observer?.options?.refetchInterval).toBe(false);
      });
      unmount();
    });

    it('resumes refetchInterval of 60000 ms when returning to active while inFront is true', async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: mockDispatchState },
      });

      const { result, unmount } = renderHook(() => useDispatchState(true), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));

      const query = activeQueryClient
        ?.getQueryCache()
        .find({ queryKey: [QueryKeys.dispatchState] });
      const observer = (query as any)?.observers?.[0];
      expect(observer?.options?.refetchInterval).toBe(60_000);

      // App transitions to background -> stops polling
      triggerAppState('background');
      await waitFor(() => {
        expect(observer?.options?.refetchInterval).toBe(false);
      });

      // App transitions back to active -> resumes polling
      triggerAppState('active');
      await waitFor(() => {
        expect(observer?.options?.refetchInterval).toBe(60_000);
      });
      unmount();
    });
  });

  // Row 237 (item 14): useIsDispatchStopped reads the cached dispatchState without fetching.
  describe('useIsDispatchStopped (row 237, item 14)', () => {
    it('returns true only when an active stop (current) is in cache, false when null/empty/next-only, and never fetches', async () => {
      const wrapper = createWrapper();
      // Empty cache -> false, no network call.
      const { result, unmount } = renderHook(() => useIsDispatchStopped(), {
        wrapper,
      });
      expect(result.current).toBe(false);
      expect(client.get).not.toHaveBeenCalled();

      // Upcoming stop only (next set, current null) -> still false.
      act(() => {
        activeQueryClient!.setQueryData<DispatchState>(
          [QueryKeys.dispatchState],
          { current: null, next: mockDispatchState.current },
        );
      });
      await waitFor(() => expect(result.current).toBe(false));

      // Active stop (current set) -> true.
      act(() => {
        activeQueryClient!.setQueryData<DispatchState>(
          [QueryKeys.dispatchState],
          mockDispatchState,
        );
      });
      await waitFor(() => expect(result.current).toBe(true));
      expect(client.get).not.toHaveBeenCalled();

      unmount();
    });
  });

  // Row 270: useIsDispatchStopped shares fetchDispatchState with useDispatchState so React Query's
  // dev check never logs "No queryFn was passed", while keeping enabled: false so it stays a pure reader.
  describe('row 270: shared queryFn and pure reader invariants', () => {
    const noStopState: DispatchState = { current: null, next: null };
    let errorSpy: jest.SpyInstance;
    let queryClient: QueryClient;

    // Drain queued promises and React Query's setTimeout(cb, 0) notification batch
    // without advancing the fake clock (0 ms elapsed, so the 60 s poll timer never fires).
    const flushMicrotasks = async () => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
    };

    const makeWrapper = () => {
      // gcTime: Infinity prevents React Query's garbage-collection timer from keeping Jest open.
      queryClient = new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            gcTime: Infinity,
          },
        },
      });
      return ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
    };

    beforeEach(() => {
      // Clear any unconsumed mockResolvedValueOnce values from a prior test.
      (client.get as jest.Mock).mockReset();
      jest.useFakeTimers();
      errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
      // Unmount mounted hooks before clearing the QueryClient cache and restoring timers.
      cleanup();
      queryClient?.clear();
      errorSpy.mockRestore();
      jest.useRealTimers();
    });

    it('mounted alone: logs no queryFn error, makes no server call, and starts no timer of its own', async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: mockDispatchState },
      });
      const wrapper = makeWrapper();

      const { result, rerender, unmount } = renderHook(
        () => useIsDispatchStopped(),
        { wrapper },
      );

      await flushMicrotasks();
      expect(result.current).toBe(false);
      expect(client.get).not.toHaveBeenCalled();

      // Re-rendering the reader must not log React Query's dev warning either.
      rerender({});
      await flushMicrotasks();

      // Advancing 5 minutes proves the reader does not start a 60 s poll timer of its own.
      await act(async () => {
        jest.advanceTimersByTime(5 * 60_000);
      });
      await flushMicrotasks();
      expect(client.get).not.toHaveBeenCalled();

      // Invalidating the key while only the disabled reader is mounted must still make no network call.
      await act(async () => {
        await queryClient.invalidateQueries({
          queryKey: [QueryKeys.dispatchState],
        });
      });
      await flushMicrotasks();
      expect(client.get).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();

      unmount();
    });

    it.each([
      ['banner first, reader second', 'banner-first'],
      ['reader first, banner second', 'reader-first'],
    ] as const)(
      'mounted alongside useDispatchState (%s): logs no queryFn error, makes only the banner server calls, and flips on invalidation without waiting 60 s',
      async (_label, order) => {
        (client.get as jest.Mock)
          .mockResolvedValueOnce({ data: { error: null, result: noStopState } })
          .mockResolvedValueOnce({
            data: { error: null, result: mockDispatchState },
          })
          .mockResolvedValueOnce({ data: { error: null, result: noStopState } })
          .mockResolvedValueOnce({
            data: { error: null, result: noStopState },
          });

        const wrapper = makeWrapper();

        // Call the two hooks in the chosen render order inside one component tree.
        const { result, unmount } = renderHook(
          () => {
            if (order === 'reader-first') {
              const isStopped = useIsDispatchStopped();
              const banner = useDispatchState(true);
              return { banner, isStopped };
            }
            const banner = useDispatchState(true);
            const isStopped = useIsDispatchStopped();
            return { banner, isStopped };
          },
          { wrapper },
        );

        await flushMicrotasks();
        expect(client.get).toHaveBeenCalledTimes(1);
        expect(client.get).toHaveBeenCalledWith('dispatch-state');
        expect(result.current.banner.data).toEqual(noStopState);
        expect(result.current.isStopped).toBe(false);
        expect(errorSpy).not.toHaveBeenCalled();

        // Simulate the same invalidateQueries([QueryKeys.dispatchState]) that dispatchStopNotice sends on stop start.
        // Do NOT advance the 60 s timer: the refetch must happen immediately.
        await act(async () => {
          await queryClient.invalidateQueries({
            queryKey: [QueryKeys.dispatchState],
          });
        });
        await flushMicrotasks();
        expect(client.get).toHaveBeenCalledTimes(2);
        expect(result.current.banner.data).toEqual(mockDispatchState);
        expect(result.current.isStopped).toBe(true);
        expect(errorSpy).not.toHaveBeenCalled();

        // Simulate stop end via the same invalidation, still without advancing the 60 s timer.
        await act(async () => {
          await queryClient.invalidateQueries({
            queryKey: [QueryKeys.dispatchState],
          });
        });
        await flushMicrotasks();
        expect(client.get).toHaveBeenCalledTimes(3);
        expect(result.current.banner.data).toEqual(noStopState);
        expect(result.current.isStopped).toBe(false);
        expect(errorSpy).not.toHaveBeenCalled();

        // Advancing one 60 s interval fires only the banner's single poll (not a second one from the reader).
        await act(async () => {
          jest.advanceTimersByTime(60_000);
        });
        await flushMicrotasks();
        expect(client.get).toHaveBeenCalledTimes(4);
        expect(errorSpy).not.toHaveBeenCalled();

        unmount();
      },
    );

    it('mounting the reader after useDispatchState has settled reads the cache with no extra fetch and no queryFn error', async () => {
      (client.get as jest.Mock).mockResolvedValue({
        data: { error: null, result: mockDispatchState },
      });
      const wrapper = makeWrapper();

      // Read `data` during render (as a component does) so React Query's tracked-props subscribes to it.
      const banner = renderHook(
        () => {
          const { data } = useDispatchState(false);
          return { data };
        },
        { wrapper },
      );
      await flushMicrotasks();
      expect(client.get).toHaveBeenCalledTimes(1);
      expect(banner.result.current.data).toEqual(mockDispatchState);

      // Now mount the reader after the initial fetch is done (staleTime is 0, so an enabled query would refetch here).
      const reader = renderHook(() => useIsDispatchStopped(), { wrapper });
      await flushMicrotasks();

      expect(reader.result.current).toBe(true);
      expect(client.get).toHaveBeenCalledTimes(1);
      expect(errorSpy).not.toHaveBeenCalled();

      reader.unmount();
      banner.unmount();
    });

    it('handles server errors on initial load and on invalidation refetch without logging a queryFn error', async () => {
      (client.get as jest.Mock)
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce({
          data: { error: null, result: mockDispatchState },
        })
        .mockRejectedValueOnce(new Error('timeout'));

      const wrapper = makeWrapper();

      const { result, unmount } = renderHook(
        () => {
          const isStopped = useIsDispatchStopped();
          // Destructure `data` and `isError` during render so React Query tracks both properties.
          const { data, isError } = useDispatchState(true);
          return { data, isError, isStopped };
        },
        { wrapper },
      );

      // Failure on initial fetch: reader safely returns false and no queryFn error is logged.
      await flushMicrotasks();
      expect(client.get).toHaveBeenCalledTimes(1);
      expect(result.current.isError).toBe(true);
      expect(result.current.isStopped).toBe(false);
      expect(errorSpy).not.toHaveBeenCalled();

      // Recovery on invalidation: stop becomes active.
      await act(async () => {
        await queryClient.invalidateQueries({
          queryKey: [QueryKeys.dispatchState],
        });
      });
      await flushMicrotasks();
      expect(client.get).toHaveBeenCalledTimes(2);
      expect(result.current.data).toEqual(mockDispatchState);
      expect(result.current.isStopped).toBe(true);

      // Failure on a later invalidation refetch: React Query keeps the cached stop, reader stays true, no queryFn error.
      await act(async () => {
        await queryClient.invalidateQueries({
          queryKey: [QueryKeys.dispatchState],
        });
      });
      await flushMicrotasks();
      expect(client.get).toHaveBeenCalledTimes(3);
      expect(result.current.isError).toBe(true);
      expect(result.current.isStopped).toBe(true);
      expect(errorSpy).not.toHaveBeenCalled();

      unmount();
    });
  });

  describe('harsh weather supplement in dispatch-state (spec 0112, AC-8, AC-17)', () => {
    it('returns weatherSupplement when on, null when off, and handles an older server omitting it without tripping useIsDispatchStopped', async () => {
      const withWeather: DispatchState = {
        current: null,
        next: null,
        weatherSupplement: {
          weather: 'RAIN',
          percent: 20,
          startsAt: '2026-12-26T13:00:00.000Z',
          endsAt: '2026-12-26T15:00:00.000Z',
          message: 'Harsh weather: +20% on new orders, until 17:00',
          messageCode: 'WEATHER_SUPPLEMENT_RIDER',
          messageParams: {
            weather: 'RAIN',
            percent: 20,
            endsAt: '2026-12-26T15:00:00.000Z',
          },
        },
      };

      (client.get as jest.Mock).mockResolvedValueOnce({
        data: { error: null, result: withWeather },
      });

      const { result, unmount } = renderHook(
        () => ({
          state: useDispatchState(),
          stopped: useIsDispatchStopped(),
        }),
        { wrapper: createWrapper() },
      );

      await waitFor(() => expect(result.current.state.isSuccess).toBe(true));

      expect(result.current.state.data?.weatherSupplement).toEqual(
        withWeather.weatherSupplement,
      );
      // AC-8: a harsh weather supplement never counts as a dispatch stop.
      expect(result.current.stopped).toBe(false);
      unmount();

      // Older server response with no weatherSupplement field still parses cleanly.
      const olderServer = { current: null, next: null };
      (client.get as jest.Mock).mockResolvedValueOnce({
        data: { error: null, result: olderServer },
      });
      const older = renderHook(() => useDispatchState(), {
        wrapper: createWrapper(),
      });
      await waitFor(() => expect(older.result.current.isSuccess).toBe(true));
      expect(older.result.current.data?.weatherSupplement).toBeUndefined();
      older.unmount();
    });
  });

  // Row 416 review: fetchDispatchState derives clockOffsetMs from the response Date header,
  // and useWeatherSupplement uses it so the harsh weather notice ends on the server's clock.
  describe('clockOffsetMs from the Date header (row 416 review)', () => {
    const HOUR_MS = 60 * 60 * 1000;
    const ENDS_AT = '2026-12-26T15:00:00.000Z';
    const SERVER_DATE_HEADER = 'Sat, 26 Dec 2026 14:59:50 GMT'; // 10 s before ENDS_AT
    const activeWeather: WeatherSupplementView = {
      weather: 'RAIN',
      percent: 20,
      startsAt: '2026-12-26T13:00:00.000Z',
      endsAt: ENDS_AT,
      message: 'Harsh weather: +20% on new orders, until 17:00',
      messageCode: 'WEATHER_SUPPLEMENT_RIDER',
      messageParams: { weather: 'RAIN', percent: 20, endsAt: ENDS_AT },
    };

    let queryClient: QueryClient;

    const flushMicrotasks = async () => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
    };

    const makeWrapper = () => {
      // gcTime: Infinity stops React Query's cleanup timer from keeping Jest open under fake timers.
      queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity } },
      });
      return ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
    };

    beforeEach(() => {
      (client.get as jest.Mock).mockReset();
      jest.useFakeTimers();
    });

    afterEach(() => {
      cleanup();
      queryClient?.clear();
      jest.useRealTimers();
    });

    it('computes clockOffsetMs from the Date header (+500 ms half-second adjustment) using the request midpoint', async () => {
      // Request starts at 14:59:50.000Z and finishes 200 ms later -> midpoint 14:59:50.100Z.
      const sentAt = Date.parse('2026-12-26T14:59:50.000Z');
      jest.setSystemTime(sentAt);
      (client.get as jest.Mock).mockImplementationOnce(async () => {
        // Move the fake clock forward to simulate a 200 ms network round trip.
        jest.setSystemTime(sentAt + 200);
        return {
          data: {
            error: null,
            result: {
              current: null,
              next: null,
              weatherSupplement: activeWeather,
            },
          },
          headers: { date: SERVER_DATE_HEADER },
        };
      });

      const { result, unmount } = renderHook(
        () => {
          // Destructure data and isSuccess during render so React Query's tracked-props subscribes to them.
          const { data, isSuccess } = useDispatchState(false);
          return { data, isSuccess };
        },
        { wrapper: makeWrapper() },
      );

      await flushMicrotasks();

      expect(result.current.isSuccess).toBe(true);
      // serverNow = Date.parse(14:59:50 GMT) + 500 = 14:59:50.500Z; midpoint = 14:59:50.100Z -> offset = +400 ms.
      expect(result.current.data?.clockOffsetMs).toBe(400);
      unmount();
    });

    it('phone 2 hours fast: still shows the weather notice and drops it at the server end time', async () => {
      // Phone clock is 2 hours ahead of the server (16:59:50Z vs 14:59:50 GMT).
      jest.setSystemTime(Date.parse('2026-12-26T16:59:50.000Z'));
      (client.get as jest.Mock).mockResolvedValueOnce({
        data: {
          error: null,
          result: {
            current: null,
            next: null,
            weatherSupplement: activeWeather,
          },
        },
        headers: { date: SERVER_DATE_HEADER },
      });

      const { result, unmount } = renderHook(
        () => {
          const query = useDispatchState(false);
          const weather = useWeatherSupplement(query.data);
          return { query, weather };
        },
        { wrapper: makeWrapper() },
      );

      await flushMicrotasks();

      expect(result.current.query.data?.clockOffsetMs).toBe(-2 * HOUR_MS + 500);
      // Even though phone clock is ~2 hours past ENDS_AT, the notice is shown.
      expect(result.current.weather).toEqual(activeWeather);

      // 9 s later (server ~14:59:59.500Z): still shown.
      act(() => {
        jest.advanceTimersByTime(9000);
      });
      expect(result.current.weather).toEqual(activeWeather);

      // At the server's end time (500 ms more -> 15:00:00.000Z server): notice goes off.
      act(() => {
        jest.advanceTimersByTime(500);
      });
      expect(result.current.weather).toBeNull();
      unmount();
    });

    it('phone 2 hours slow: drops the weather notice at the server end time, not 2 hours later', async () => {
      // Phone clock is 2 hours behind the server (12:59:50Z vs 14:59:50 GMT).
      jest.setSystemTime(Date.parse('2026-12-26T12:59:50.000Z'));
      (client.get as jest.Mock).mockResolvedValueOnce({
        data: {
          error: null,
          result: {
            current: null,
            next: null,
            weatherSupplement: activeWeather,
          },
        },
        headers: { date: SERVER_DATE_HEADER },
      });

      const { result, unmount } = renderHook(
        () => {
          const query = useDispatchState(false);
          const weather = useWeatherSupplement(query.data);
          return { query, weather };
        },
        { wrapper: makeWrapper() },
      );

      await flushMicrotasks();

      expect(result.current.query.data?.clockOffsetMs).toBe(2 * HOUR_MS + 500);
      expect(result.current.weather).toEqual(activeWeather);

      // 9 s later (server ~14:59:59.500Z): still shown.
      act(() => {
        jest.advanceTimersByTime(9000);
      });
      expect(result.current.weather).toEqual(activeWeather);

      // At the server's end time (500 ms more -> phone is only 12:59:59.500Z, 2 hours early): drops now.
      act(() => {
        jest.advanceTimersByTime(500);
      });
      expect(result.current.weather).toBeNull();
      unmount();
    });

    it.each([
      ['no headers object', undefined],
      ['missing date header', {}],
      ['empty date header', { date: '' }],
      ['non-date header value', { date: 'not-a-real-date' }],
    ])(
      'adds no clockOffsetMs and falls back to the phone clock when response has %s',
      async (_label, headers) => {
        // Phone clock is 10 s before ENDS_AT.
        jest.setSystemTime(Date.parse('2026-12-26T14:59:50.000Z'));
        (client.get as jest.Mock).mockResolvedValueOnce({
          data: {
            error: null,
            result: {
              current: null,
              next: null,
              weatherSupplement: activeWeather,
            },
          },
          ...(headers !== undefined ? { headers } : {}),
        });

        const { result, unmount } = renderHook(
          () => {
            const { data, isSuccess } = useDispatchState(false);
            const weather = useWeatherSupplement(data);
            return { data, isSuccess, weather };
          },
          { wrapper: makeWrapper() },
        );

        await flushMicrotasks();

        expect(result.current.isSuccess).toBe(true);
        expect(result.current.data?.clockOffsetMs).toBeUndefined();
        expect('clockOffsetMs' in (result.current.data ?? {})).toBe(false);
        expect(result.current.weather).toEqual(activeWeather);

        // Falls back to the phone's clock: still on at 9 s, off at 10 s.
        act(() => {
          jest.advanceTimersByTime(9000);
        });
        expect(result.current.weather).toEqual(activeWeather);

        act(() => {
          jest.advanceTimersByTime(1000);
        });
        expect(result.current.weather).toBeNull();
        unmount();
      },
    );
  });
});
