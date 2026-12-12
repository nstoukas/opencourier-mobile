import React from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { client } from '@app/services/Client';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  alertNewTakenAway,
  TakenAwayJob,
} from '@app/services/takenAwayJobs/takenAwayJobs';
import { useTakenAwayJobs } from './useTakenAwayJobs';

jest.mock('@app/services/Client', () => ({
  client: {
    get: jest.fn(),
  },
}));

jest.mock('@app/services/takenAwayJobs/takenAwayJobs', () => {
  const actual = jest.requireActual(
    '@app/services/takenAwayJobs/takenAwayJobs',
  );
  return {
    ...actual,
    alertNewTakenAway: jest.fn(() => Promise.resolve([])),
  };
});

describe('useTakenAwayJobs (spec 0070, AC-1, AC-6, AC-9)', () => {
  let appStateListeners: Array<(state: AppStateStatus) => void> = [];
  let subscriptionRemoveSpy: jest.Mock;
  let activeQueryClient: QueryClient | undefined;

  const mockJobs: TakenAwayJob[] = [
    {
      id: 'evt-taken-1',
      deliveryId: 'cmxjdm95i00cuijayol985ujg',
      orderReference: 'ORD-1',
      restaurantName: 'Pizza Roma',
      kind: 'REASSIGNED',
      takenAt: '2026-12-12T10:00:00.000Z',
      pickedUp: false,
      payAmount: 350,
      currencyCode: 'EUR',
    },
  ];

  const createWrapper = () => {
    // gcTime: Infinity avoids React Query GC timers keeping Jest open (row 158).
    activeQueryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          gcTime: Infinity,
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

  it('GETs deliveries/taken-away and returns result.data', async () => {
    (client.get as jest.Mock).mockResolvedValueOnce({
      data: { error: null, result: { data: mockJobs } },
    });

    const { result, unmount } = renderHook(() => useTakenAwayJobs(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(client.get).toHaveBeenCalledWith('deliveries/taken-away');
    expect(result.current.data).toEqual(mockJobs);
    unmount();
  });

  it('calls alertNewTakenAway when non-empty data arrives and skips it when empty', async () => {
    (client.get as jest.Mock).mockResolvedValueOnce({
      data: { error: null, result: { data: mockJobs } },
    });

    const first = renderHook(() => useTakenAwayJobs(), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    expect(alertNewTakenAway).toHaveBeenCalledWith(mockJobs);
    first.unmount();

    (alertNewTakenAway as jest.Mock).mockClear();
    (client.get as jest.Mock).mockResolvedValueOnce({
      data: { error: null, result: { data: [] } },
    });

    const second = renderHook(() => useTakenAwayJobs(), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
    expect(alertNewTakenAway).not.toHaveBeenCalled();
    second.unmount();
  });

  it('keeps the query data even if alertNewTakenAway rejects', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    (client.get as jest.Mock).mockResolvedValueOnce({
      data: { error: null, result: { data: mockJobs } },
    });
    (alertNewTakenAway as jest.Mock).mockRejectedValueOnce(
      new Error('Notification blocked'),
    );

    const { result, unmount } = renderHook(() => useTakenAwayJobs(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await waitFor(() => expect(logSpy).toHaveBeenCalled());
    expect(result.current.data).toEqual(mockJobs);

    unmount();
    logSpy.mockRestore();
  });

  it('surfaces error state and does not alert when the request fails', async () => {
    (client.get as jest.Mock).mockRejectedValueOnce(new Error('Offline'));

    const { result, unmount } = renderHook(() => useTakenAwayJobs(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(alertNewTakenAway).not.toHaveBeenCalled();
    unmount();
  });

  it('refetches on return to foreground and cleans up the AppState listener on unmount', async () => {
    (client.get as jest.Mock).mockResolvedValue({
      data: { error: null, result: { data: mockJobs } },
    });

    const { result, unmount } = renderHook(() => useTakenAwayJobs(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.get).toHaveBeenCalledTimes(1);

    triggerAppState('background');
    expect(client.get).toHaveBeenCalledTimes(1);

    triggerAppState('active');
    await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2));

    expect(subscriptionRemoveSpy).not.toHaveBeenCalled();
    unmount();
    expect(subscriptionRemoveSpy).toHaveBeenCalledTimes(1);
  });

  it('polls every 60 s only while inFront is true and AppState is active', async () => {
    (client.get as jest.Mock).mockResolvedValue({
      data: { error: null, result: { data: mockJobs } },
    });

    const { result, rerender, unmount } = renderHook(
      ({ inFront }: { inFront: boolean }) => useTakenAwayJobs(inFront),
      {
        initialProps: { inFront: true },
        wrapper: createWrapper(),
      },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const getInterval = () => {
      const query = activeQueryClient
        ?.getQueryCache()
        .find({ queryKey: [QueryKeys.takenAwayJobs] });
      return (query as any)?.observers?.[0]?.options?.refetchInterval;
    };

    expect(getInterval()).toBe(60_000);

    // Home not in front -> stop polling.
    rerender({ inFront: false });
    await waitFor(() => expect(getInterval()).toBe(false));

    // Back in front -> resume polling.
    rerender({ inFront: true });
    await waitFor(() => expect(getInterval()).toBe(60_000));

    // App goes to background -> stop polling.
    triggerAppState('background');
    await waitFor(() => expect(getInterval()).toBe(false));

    // App returns to active -> resume polling.
    triggerAppState('active');
    await waitFor(() => expect(getInterval()).toBe(60_000));

    unmount();
  });
});
