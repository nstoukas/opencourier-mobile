import React from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { client } from '@app/services/Client';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  useDispatchState,
  useIsDispatchStopped,
  DispatchState,
} from './useDispatchState';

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
      <QueryClientProvider client={activeQueryClient!}>{children}</QueryClientProvider>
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
});
