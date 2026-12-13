import React from 'react';
import { AppState, Text } from 'react-native';
import { act, cleanup, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import notifee from '@notifee/react-native';
import i18n from '@app/localization/i18n';
import { client } from '@app/services/Client';
import {
  receiveDispatchStopNotice,
  resetDispatchStopNoticesForTests,
} from '@app/services/dispatchStopNotice/dispatchStopNotice';
import {
  useDispatchState,
  useIsDispatchStopped,
  type DispatchState,
} from '@app/hooks/useDispatchState';
import { DispatchStopBanner } from './DispatchStopBanner';
import { styles } from './DispatchStopBanner.styles';
import { dispatchStopSentence } from '@app/utilities/dispatchStopSentence';

jest.mock('@app/services/Client', () => ({
  client: { get: jest.fn() },
}));

jest.mock('@app/hooks/useDispatchState', () => {
  const actual = jest.requireActual('@app/hooks/useDispatchState');
  return {
    ...actual,
    useDispatchState: jest.fn(),
  };
});

describe('DispatchStopBanner (spec 0014 AC-7, review fix af6d39c)', () => {
  const mockCurrent = {
    reason: 'HEAT' as const,
    startsAt: '2026-11-01T10:00:00Z',
    endsAt: '2026-11-01T15:00:00Z',
    message: 'Dispatch is stopped until 17:00 (heat).',
  };

  const mockNext = {
    reason: 'STORM' as const,
    startsAt: '2026-11-01T18:00:00Z',
    endsAt: null,
    message: 'Dispatch stops today 18:00 (storm).',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing when data is undefined or has neither current nor next stop', () => {
    (useDispatchState as jest.Mock).mockReturnValue({ data: undefined });
    const { toJSON, rerender } = render(<DispatchStopBanner />);
    expect(toJSON()).toBeNull();
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();

    (useDispatchState as jest.Mock).mockReturnValue({
      data: { current: null, next: null },
    });
    rerender(<DispatchStopBanner />);
    expect(toJSON()).toBeNull();
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
  });

  it('with current stop: renders "Dispatch stopped", current.message, and alert role', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: {
        current: mockCurrent,
        next: null,
      },
    });

    render(<DispatchStopBanner />);

    const banner = screen.getByTestId('dispatch-stop-banner');
    expect(banner).toBeTruthy();
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(
      screen.getByText('Dispatch is stopped until 17:00 (heat).'),
    ).toBeTruthy();

    const card = banner.children[0] as any;
    expect(card.props.accessibilityRole).toBe('alert');
    // Card uses stopped style
    expect(card.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining(styles.stopped)]),
    );
  });

  it('with only next stop: renders "Dispatch stops soon", next.message, and text role', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: {
        current: null,
        next: mockNext,
      },
    });

    render(<DispatchStopBanner />);

    const banner = screen.getByTestId('dispatch-stop-banner');
    expect(banner).toBeTruthy();
    expect(screen.getByText('Dispatch stops soon')).toBeTruthy();
    expect(
      screen.getByText('Dispatch stops today 18:00 (storm).'),
    ).toBeTruthy();

    const card = banner.children[0] as any;
    expect(card.props.accessibilityRole).toBe('text');
    // Card uses soon style
    expect(card.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining(styles.soon)]),
    );
  });

  it('with both current and next stops: shows current before next', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: {
        current: mockCurrent,
        next: mockNext,
      },
    });

    render(<DispatchStopBanner />);

    const banner = screen.getByTestId('dispatch-stop-banner');
    expect(banner).toBeTruthy();
    // Must show current stop details
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(
      screen.getByText('Dispatch is stopped until 17:00 (heat).'),
    ).toBeTruthy();
    const card = banner.children[0] as any;
    expect(card.props.accessibilityRole).toBe('alert');

    // Must NOT show next stop details
    expect(screen.queryByText('Dispatch stops soon')).toBeNull();
    expect(
      screen.queryByText('Dispatch stops today 18:00 (storm).'),
    ).toBeNull();
  });

  it('passes inFront prop to useDispatchState (defaults to true)', () => {
    (useDispatchState as jest.Mock).mockReturnValue({
      data: { current: mockCurrent, next: null },
    });

    // Default inFront
    const { rerender } = render(<DispatchStopBanner />);
    expect(useDispatchState).toHaveBeenLastCalledWith(true);

    // Explicit inFront = false
    rerender(<DispatchStopBanner inFront={false} />);
    expect(useDispatchState).toHaveBeenLastCalledWith(false);

    // Explicit inFront = true
    rerender(<DispatchStopBanner inFront={true} />);
    expect(useDispatchState).toHaveBeenLastCalledWith(true);
  });

  it('words the stop sentence through dispatchStopSentence in Greek and falls back on an unknown code (row 207)', async () => {
    const nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
    try {
      await i18n.changeLanguage('el');
      const codedStop = {
        ...mockCurrent,
        messageCode: 'DISPATCH_STOPPED_RIDER',
        messageParams: {
          reason: 'HEAT',
          until: '2026-07-15T14:00:00Z',
        },
      };
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: codedStop, next: null },
      });

      const { rerender, unmount } = render(<DispatchStopBanner />);

      expect(screen.getByText('Παύση διανομών')).toBeTruthy();
      expect(screen.getByText(dispatchStopSentence(codedStop))).toBeTruthy();
      expect(
        screen.getByText(
          'Οι διανομές έχουν σταματήσει έως τις 17:00 (καύσωνας).',
        ),
      ).toBeTruthy();

      // Unknown code falls back to the English message even when the app is in Greek.
      (useDispatchState as jest.Mock).mockReturnValue({
        data: {
          current: {
            ...mockCurrent,
            messageCode: 'UNKNOWN_FUTURE_CODE',
            messageParams: {},
          },
          next: null,
        },
      });
      rerender(<DispatchStopBanner />);
      expect(
        screen.getByText('Dispatch is stopped until 17:00 (heat).'),
      ).toBeTruthy();
      // Unmount before restoring language so useTranslation does not trigger an out-of-act update.
      unmount();
    } finally {
      cleanup();
      nowSpy.mockRestore();
      await i18n.changeLanguage('en');
    }
  });

  it('keeps showing the whole sentence (not the short notice body) for timed and open stops in both languages (row 207 follow-up)', async () => {
    const nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
    const timedStop = {
      ...mockCurrent,
      messageCode: 'DISPATCH_STOPPED_RIDER',
      messageParams: {
        reason: 'HEAT',
        until: '2026-07-15T14:00:00Z',
      },
    };
    const openStop = {
      ...mockCurrent,
      endsAt: null,
      message: 'Dispatch is stopped until the co-op restarts it (storm).',
      messageCode: 'DISPATCH_STOPPED_RIDER_OPEN',
      messageParams: { reason: 'STORM' },
    };

    try {
      await i18n.changeLanguage('en');
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: timedStop, next: null },
      });
      const { rerender, unmount } = render(<DispatchStopBanner />);
      expect(
        screen.getByText('Dispatch is stopped until 17:00 (heat).'),
      ).toBeTruthy();
      expect(screen.queryByText('Until 17:00 (heat)')).toBeNull();

      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: openStop, next: null },
      });
      rerender(<DispatchStopBanner />);
      expect(
        screen.getByText(
          'Dispatch is stopped until the co-op restarts it (storm).',
        ),
      ).toBeTruthy();
      expect(screen.queryByText('Until restarted (storm)')).toBeNull();

      // Unmount before changing language so useTranslation does not update outside act.
      unmount();

      await i18n.changeLanguage('el');
      (useDispatchState as jest.Mock).mockReturnValue({
        data: { current: openStop, next: null },
      });
      const elRendered = render(<DispatchStopBanner />);
      expect(
        screen.getByText(
          'Οι διανομές έχουν σταματήσει μέχρι να τις ξεκινήσει ξανά ο συνεταιρισμός (καταιγίδα).',
        ),
      ).toBeTruthy();
      expect(screen.queryByText('Έως την επανέναρξη (καταιγίδα)')).toBeNull();
      elRendered.unmount();
    } finally {
      cleanup();
      nowSpy.mockRestore();
      await i18n.changeLanguage('en');
    }
  });
});

// Row 270: drive the real DispatchStopBanner, real useDispatchState, real useIsDispatchStopped reader,
// and real receiveDispatchStopNotice (live and push) with fake timers, proving the banner and reader
// refresh immediately without waiting for the 60 s poll and without logging React Query's queryFn error.
describe('DispatchStopBanner live and push refresh with reader (row 270)', () => {
  const actualHooks = jest.requireActual('@app/hooks/useDispatchState') as {
    useDispatchState: typeof useDispatchState;
  };

  const activeStop = {
    reason: 'HEAT' as const,
    startsAt: '2026-07-15T10:00:00Z',
    endsAt: '2026-07-15T14:00:00Z',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: {
      reason: 'HEAT',
      until: '2026-07-15T14:00:00Z',
    },
  };

  const noStop: DispatchState = { current: null, next: null };
  const stoppedState: DispatchState = { current: activeStop, next: null };

  // Live socket message (JSON object with nested params).
  const liveStopped = {
    kind: 'STOPPED' as const,
    stopId: 'stop-live-1',
    message: activeStop.message,
    messageCode: activeStop.messageCode,
    messageParams: activeStop.messageParams,
    sentAt: '2026-07-15T10:00:00Z',
  };

  const liveRestarted = {
    kind: 'RESTARTED' as const,
    stopId: 'stop-live-1',
    message: null,
    messageCode: null,
    messageParams: null,
    sentAt: '2026-07-15T14:00:00Z',
  };

  // Push message (FCM data-only payload: every field is a string, params are JSON text).
  const pushStopped = {
    type: 'DISPATCH_STOP_CHANGED',
    kind: 'STOPPED',
    stopId: 'stop-push-1',
    message: activeStop.message,
    messageCode: activeStop.messageCode,
    messageParams: JSON.stringify(activeStop.messageParams),
    sentAt: '2026-07-15T10:00:00Z',
  };

  const pushRestarted = {
    type: 'DISPATCH_STOP_CHANGED',
    kind: 'RESTARTED',
    stopId: 'stop-push-1',
    message: '',
    messageCode: '',
    messageParams: '',
    sentAt: '2026-07-15T14:00:00Z',
  };

  // Small sibling component mirroring Home's useIsDispatchStopped reader next to DispatchStopBanner.
  const StopReaderProbe = () => {
    const isStopped = useIsDispatchStopped();
    return <Text testID="reader-stopped">{String(isStopped)}</Text>;
  };

  let queryClient: QueryClient;
  let errorSpy: jest.SpyInstance;

  // Flush queued promises and React Query's setTimeout(cb, 0) notification batch
  // without advancing the fake clock (0 ms elapsed, so the 60 s poll timer never fires).
  const flushMicrotasks = async () => {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
  };

  const answer = (state: DispatchState) =>
    (client.get as jest.Mock).mockResolvedValueOnce({
      data: { error: null, result: state },
    });

  const renderBannerWithReader = (
    order: 'reader-first' | 'banner-first' = 'reader-first',
  ) =>
    render(
      <QueryClientProvider client={queryClient}>
        {order === 'reader-first' ? (
          <>
            <StopReaderProbe />
            <DispatchStopBanner inFront={true} />
          </>
        ) : (
          <>
            <DispatchStopBanner inFront={true} />
            <StopReaderProbe />
          </>
        )}
      </QueryClientProvider>,
    );

  beforeEach(async () => {
    jest.clearAllMocks();
    // Clear any unconsumed mockResolvedValueOnce values from a prior test.
    (client.get as jest.Mock).mockReset();
    resetDispatchStopNoticesForTests();
    (notifee.getDisplayedNotifications as jest.Mock)
      .mockReset()
      .mockResolvedValue([]);
    (notifee.displayNotification as jest.Mock)
      .mockReset()
      .mockResolvedValue(undefined);
    await i18n.changeLanguage('en');

    // Fake timers keep the 60 s poll frozen at 0 ms so every refresh below is proven immediate.
    jest.useFakeTimers({ now: Date.parse('2026-07-15T10:00:00Z') });
    AppState.currentState = 'active';
    (useDispatchState as jest.Mock).mockImplementation(
      actualHooks.useDispatchState,
    );
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    // gcTime: Infinity prevents a React Query cleanup timer from keeping Jest open.
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
      },
    });
  });

  afterEach(() => {
    // Unmount components before clearing the QueryClient and restoring timers.
    cleanup();
    queryClient.clear();
    resetDispatchStopNoticesForTests();
    (useDispatchState as jest.Mock).mockReset();
    errorSpy.mockRestore();
    jest.useRealTimers();
  });

  it('a live stop start and end refresh the banner and reader at once (without advancing the 60 s timer) with no queryFn error', async () => {
    answer(noStop);
    renderBannerWithReader('banner-first');
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('false');
    expect(errorSpy).not.toHaveBeenCalled();

    // Live STOPPED arrives: banner appears and reader turns true immediately (0 ms elapsed).
    answer(stoppedState);
    await act(async () => {
      await receiveDispatchStopNotice(liveStopped, queryClient);
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('dispatch-stop-banner')).toBeTruthy();
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(
      screen.getByText('Dispatch is stopped until 17:00 (heat).'),
    ).toBeTruthy();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('true');
    expect(errorSpy).not.toHaveBeenCalled();

    // Live RESTARTED arrives: banner disappears and reader turns false immediately (0 ms elapsed).
    answer(noStop);
    await act(async () => {
      await receiveDispatchStopNotice(liveRestarted, queryClient);
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(3);
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('false');
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('a push stop start and end refresh the banner and reader at once (without advancing the 60 s timer) with no queryFn error', async () => {
    answer(noStop);
    renderBannerWithReader('reader-first');
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('false');

    // Push STOPPED (FCM string payload) refreshes the banner at once.
    answer(stoppedState);
    await act(async () => {
      await receiveDispatchStopNotice(pushStopped, queryClient);
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('dispatch-stop-banner')).toBeTruthy();
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(
      screen.getByText('Dispatch is stopped until 17:00 (heat).'),
    ).toBeTruthy();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('true');

    // Push RESTARTED clears the banner at once.
    answer(noStop);
    await act(async () => {
      await receiveDispatchStopNotice(pushRestarted, queryClient);
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(3);
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('false');
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each(['reader-first', 'banner-first'] as const)(
    'keeps total server calls to the banner only and logs no queryFn error in render order: %s',
    async order => {
      answer(noStop);
      renderBannerWithReader(order);
      await flushMicrotasks();
      expect(client.get).toHaveBeenCalledTimes(1);

      answer(stoppedState);
      await act(async () => {
        await receiveDispatchStopNotice(liveStopped, queryClient);
      });
      await flushMicrotasks();
      expect(client.get).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('reader-stopped').props.children).toBe('true');

      answer(noStop);
      await act(async () => {
        await receiveDispatchStopNotice(pushRestarted, queryClient);
      });
      await flushMicrotasks();
      expect(client.get).toHaveBeenCalledTimes(3);
      expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
      expect(screen.getByTestId('reader-stopped').props.children).toBe('false');
      expect(errorSpy).not.toHaveBeenCalled();
    },
  );

  it('still refreshes the banner and reader at once when posting the notification fails', async () => {
    answer(noStop);
    renderBannerWithReader('banner-first');
    await flushMicrotasks();

    answer(stoppedState);
    (notifee.displayNotification as jest.Mock).mockRejectedValueOnce(
      new Error('shade unavailable'),
    );

    await act(async () => {
      await expect(
        receiveDispatchStopNotice(liveStopped, queryClient),
      ).rejects.toThrow('shade unavailable');
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('dispatch-stop-banner')).toBeTruthy();
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('true');
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('keeps the shown banner intact if the live refetch fails, then clears when a later notice succeeds', async () => {
    answer(stoppedState);
    renderBannerWithReader('reader-first');
    await flushMicrotasks();
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('true');

    // Refetch triggered by restart fails (network error): banner keeps the cached stop and logs no queryFn error.
    (client.get as jest.Mock).mockRejectedValueOnce(new Error('network down'));
    await act(async () => {
      await receiveDispatchStopNotice(liveRestarted, queryClient);
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Dispatch stopped')).toBeTruthy();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('true');
    expect(errorSpy).not.toHaveBeenCalled();

    // A push copy arrives once the network is back: banner clears immediately.
    answer(noStop);
    await act(async () => {
      await receiveDispatchStopNotice(pushRestarted, queryClient);
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(3);
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
    expect(screen.getByTestId('reader-stopped').props.children).toBe('false');
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('ignores an unreadable stop notice without triggering a refetch', async () => {
    answer(noStop);
    renderBannerWithReader('reader-first');
    await flushMicrotasks();
    expect(client.get).toHaveBeenCalledTimes(1);

    await act(async () => {
      await receiveDispatchStopNotice(
        { kind: 'BOGUS', stopId: 'stop-1' },
        queryClient,
      );
    });
    await flushMicrotasks();

    expect(client.get).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('dispatch-stop-banner')).toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
