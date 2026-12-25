import React from 'react';
import { AppState, AppStateStatus, TextInput } from 'react-native';
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
  renderHook,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { client } from '@app/services/Client';
import { CancelledJobCard } from './CancelledJobCard';
import {
  CancelledBy,
  CancelledJob,
} from '@app/services/cancelledJobs/cancelledJobs';
import { useSetAsideJobs } from '@app/services/setAsideJobs';
import { clearDoneNotice } from '@app/services/doneNotice';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { setAppLocale } from '@app/utilities/locale';
import { QueryKeys } from '@app/utilities/queryKeys';
import i18n from '@app/localization/i18n';

// Fake only the HTTP client so CancelledJobCard runs with the real useCancelledJobs hook,
// the real cancelledJobs service (polling, alerts, acknowledgements), and a real QueryClient.
jest.mock('@app/services/Client', () => ({
  client: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const ONE_MINUTE = 60_000;

const makeJob = (overrides: Partial<CancelledJob> = {}): CancelledJob => ({
  id: 'del-corr-1',
  orderReference: 'ORD-414',
  pickupName: 'Taverna Volos',
  pickupBusinessName: 'Ouzeri Volos',
  pickupAddress: 'Argonafton 12, Volos',
  pickupPhoneNumber: '+302421011111',
  cancelledBy: 'COOP',
  cancelledAt: '2026-12-25T10:00:00Z',
  pickedUp: false,
  payAmount: 800,
  currencyCode: 'EUR',
  foodOutcome: null,
  ...overrides,
});

const apiResponse = (jobs: CancelledJob[]) => ({
  data: {
    error: null,
    result: { data: jobs },
  },
});

describe('CancelledJobCard after a cancellation correction (spec 0110, AC-17, AC-10)', () => {
  let queryClient: QueryClient;
  let appStateListeners: Array<(state: AppStateStatus) => void>;

  // Drain queued microtasks and React Query's setTimeout(cb, 0) notification batch
  // (Node/Jest fake timers clamp 0 ms timeouts to 1 ms; 1 ms never triggers the 60 s poll).
  const flush = async () => {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
  };

  // Advance the fake clock by one minute so useCancelledJobs's refetchInterval fires once,
  // then drain microtasks and React Query's notification batch so the card re-renders.
  const advanceOneMinutePoll = async () => {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ONE_MINUTE);
    });
    await flush();
  };

  const triggerAppState = async (state: AppStateStatus) => {
    AppState.currentState = state;
    await act(async () => {
      appStateListeners.forEach(listener => listener(state));
    });
    await flush();
  };

  const createWrapper = (seed?: (qc: QueryClient) => void) => {
    // gcTime: Infinity stops React Query's garbage-collection timer from keeping Jest open.
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
          gcTime: Infinity,
        },
      },
    });
    seed?.(queryClient);
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    (client.get as jest.Mock).mockReset();
    (client.post as jest.Mock).mockReset();
    await AsyncStorage.clear();
    clearDoneNotice();

    appStateListeners = [];
    AppState.currentState = 'active';
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((event: string, listener: any) => {
        if (event === 'change') {
          appStateListeners.push(listener);
        }
        return {
          remove: () => {
            appStateListeners = appStateListeners.filter(l => l !== listener);
          },
        } as any;
      });
  });

  afterEach(async () => {
    // Unmount before clearing stores, cache, language and fake timers so Jest exits cleanly.
    cleanup();
    clearDoneNotice();
    queryClient?.clear();
    await AsyncStorage.clear();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    setAppLocale('en');
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe('AC-17: open card updates who cancelled and keeps the same pay', () => {
    it('updates from COOP to CUSTOMER on the next one-minute poll with no touch and keeps the same pay', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'COOP', payAmount: 800 })]),
        )
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'CUSTOMER', payAmount: 800 })]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(screen.getByText('Cancelled by the co-op')).toBeTruthy();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();

      await advanceOneMinutePoll();

      expect(client.get).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Cancelled by the customer')).toBeTruthy();
      expect(screen.queryByText('Cancelled by the co-op')).toBeNull();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();
    });

    it.each<[CancelledBy, CancelledBy, string, string]>([
      [
        'COOP',
        'RESTAURANT',
        'Cancelled by the co-op',
        'Cancelled by the restaurant',
      ],
      [
        'CUSTOMER',
        'RESTAURANT',
        'Cancelled by the customer',
        'Cancelled by the restaurant',
      ],
      [
        'RESTAURANT',
        'COOP',
        'Cancelled by the restaurant',
        'Cancelled by the co-op',
      ],
      [
        'CUSTOMER',
        'COOP',
        'Cancelled by the customer',
        'Cancelled by the co-op',
      ],
    ])(
      'updates on the one-minute poll when corrected from %s to %s with the same pay',
      async (from, to, beforeLine, afterLine) => {
        (client.get as jest.Mock)
          .mockResolvedValueOnce(
            apiResponse([makeJob({ cancelledBy: from, payAmount: 650 })]),
          )
          .mockResolvedValueOnce(
            apiResponse([makeJob({ cancelledBy: to, payAmount: 650 })]),
          );

        render(<CancelledJobCard />, { wrapper: createWrapper() });
        await flush();

        expect(screen.getByText(beforeLine)).toBeTruthy();
        expect(
          screen.getByText('You are paid €6.50 for this job.'),
        ).toBeTruthy();

        await advanceOneMinutePoll();

        expect(screen.getByText(afterLine)).toBeTruthy();
        expect(screen.queryByText(beforeLine)).toBeNull();
        expect(
          screen.getByText('You are paid €6.50 for this job.'),
        ).toBeTruthy();
      },
    );

    it('updates on return to the foreground without waiting for the one-minute poll', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'COOP', payAmount: 800 })]),
        )
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'RESTAURANT', payAmount: 800 })]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(screen.getByText('Cancelled by the co-op')).toBeTruthy();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();

      await triggerAppState('background');
      expect(client.get).toHaveBeenCalledTimes(1);

      await triggerAppState('active');

      expect(client.get).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Cancelled by the restaurant')).toBeTruthy();
      expect(screen.queryByText('Cancelled by the co-op')).toBeNull();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();
    });

    it('updates the corrected canceller and keeps the same pay in Greek', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      setAppLocale('el');
      const expectedPay = `Πληρώνεστε ${formatCurrencyFromCents(
        800,
        'EUR',
      )} για αυτή την παραγγελία.`;

      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'COOP', payAmount: 800 })]),
        )
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'CUSTOMER', payAmount: 800 })]),
        )
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'RESTAURANT', payAmount: 800 })]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(screen.getByText('Ακυρώθηκε από τον συνεταιρισμό')).toBeTruthy();
      expect(screen.getByText(expectedPay)).toBeTruthy();

      await advanceOneMinutePoll();

      expect(screen.getByText('Ακυρώθηκε από τον πελάτη')).toBeTruthy();
      expect(screen.queryByText('Ακυρώθηκε από τον συνεταιρισμό')).toBeNull();
      expect(screen.getByText(expectedPay)).toBeTruthy();

      await advanceOneMinutePoll();

      expect(screen.getByText('Ακυρώθηκε από το κατάστημα')).toBeTruthy();
      expect(screen.queryByText('Ακυρώθηκε από τον πελάτη')).toBeNull();
      expect(screen.getByText(expectedPay)).toBeTruthy();
    });

    it('keeps the open card visible if a poll fails and shows the correction on the next successful poll', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'COOP', payAmount: 800 })]),
        )
        .mockRejectedValueOnce(new Error('Network offline'))
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'CUSTOMER', payAmount: 800 })]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(screen.getByText('Cancelled by the co-op')).toBeTruthy();

      // First poll fails: existing data stays on screen.
      await advanceOneMinutePoll();
      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(screen.getByText('Cancelled by the co-op')).toBeTruthy();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();

      // Next poll succeeds: correction appears.
      await advanceOneMinutePoll();
      expect(screen.getByText('Cancelled by the customer')).toBeTruthy();
      expect(screen.queryByText('Cancelled by the co-op')).toBeNull();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();
    });

    it('keeps the sentence that pay is being recorded when payAmount is null through a correction', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'COOP', payAmount: null })]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({ cancelledBy: 'RESTAURANT', payAmount: null }),
          ]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(screen.getByText('Cancelled by the co-op')).toBeTruthy();
      expect(
        screen.getByText('Your pay for this job is being recorded.'),
      ).toBeTruthy();
      expect(screen.queryByText(/You are paid/)).toBeNull();

      await advanceOneMinutePoll();

      expect(client.get).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Cancelled by the restaurant')).toBeTruthy();
      expect(screen.queryByText('Cancelled by the co-op')).toBeNull();
      expect(
        screen.getByText('Your pay for this job is being recorded.'),
      ).toBeTruthy();
      expect(screen.queryByText(/You are paid/)).toBeNull();
    });

    it('on cold restart shows the restored cached canceller first, reads at once on mount, then shows the corrected one with the same pay and no second alert', async () => {
      const fiveMinutesAgo = Date.now() - 5 * ONE_MINUTE;
      // The job was already alerted before the app closed.
      await AsyncStorage.setItem(
        'cancelledJobsAlerted',
        JSON.stringify({ 'del-corr-1': fiveMinutesAgo }),
      );

      // Hold the mount fetch open so we can observe the persisted cache render first.
      let resolveMountFetch!: (value: ReturnType<typeof apiResponse>) => void;
      (client.get as jest.Mock).mockReturnValueOnce(
        new Promise<ReturnType<typeof apiResponse>>(resolve => {
          resolveMountFetch = resolve;
        }),
      );

      const wrapper = createWrapper(qc => {
        // Seed the cache with an older timestamp as queryPersistence.ts restores it on cold start.
        qc.setQueryData(
          [QueryKeys.cancelledJobs],
          [makeJob({ cancelledBy: 'COOP', payAmount: 800 })],
          { updatedAt: fiveMinutesAgo },
        );
      });

      render(<CancelledJobCard />, { wrapper });
      await flush();

      // Shows the persisted old canceller immediately and has already started reading on mount.
      expect(client.get).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(screen.getByText('Cancelled by the co-op')).toBeTruthy();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();
      expect(notifee.displayNotification).not.toHaveBeenCalled();

      // Mount read returns the corrected canceller with the same pay.
      resolveMountFetch(
        apiResponse([makeJob({ cancelledBy: 'CUSTOMER', payAmount: 800 })]),
      );
      await flush();

      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(screen.getByText('Cancelled by the customer')).toBeTruthy();
      expect(screen.queryByText('Cancelled by the co-op')).toBeNull();
      expect(screen.getByText('You are paid €8.00 for this job.')).toBeTruthy();
      expect(notifee.displayNotification).not.toHaveBeenCalled();
    });

    it('does not poll on the one-minute timer while Home is not in front', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'COOP', payAmount: 800 })]),
        )
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'CUSTOMER', payAmount: 800 })]),
        );

      render(<CancelledJobCard inFront={false} />, {
        wrapper: createWrapper(),
      });
      await flush();

      expect(client.get).toHaveBeenCalledTimes(1);
      await advanceOneMinutePoll();
      expect(client.get).toHaveBeenCalledTimes(1);
    });
  });

  describe('AC-17 after a pickup: typing a food note and setting aside with Later', () => {
    it('keeps the food note sheet open and preserves typed text when a correction arrives, and still sends the answer', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: true,
              cancelledBy: 'COOP',
              payAmount: 500,
            }),
          ]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: true,
              cancelledBy: 'CUSTOMER',
              payAmount: 500,
            }),
          ]),
        )
        // Refetch after food outcome is recorded.
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: true,
              cancelledBy: 'CUSTOMER',
              payAmount: 500,
              foodOutcome: 'NOT_RETURNED',
            }),
          ]),
        );
      (client.post as jest.Mock).mockResolvedValueOnce({ data: {} });

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      fireEvent.press(screen.getByText("Couldn't return it"));
      expect(screen.getByTestId('cancelled-job-note')).toBeTruthy();

      const noteInput = screen.UNSAFE_getByType(TextInput);
      fireEvent.changeText(noteInput, 'Restaurant was already closed');

      // Correction arrives while the rider is typing.
      await advanceOneMinutePoll();
      expect(client.get).toHaveBeenCalledTimes(2);

      // The note question stays open with the typed text intact.
      expect(screen.getByTestId('cancelled-job-note')).toBeTruthy();
      expect(screen.UNSAFE_getByType(TextInput).props.value).toBe(
        'Restaurant was already closed',
      );

      // Submitting still sends the rider's note, then the refetched NOT_RETURNED job closes the sheet.
      await act(async () => {
        fireEvent.press(screen.getByText('Send'));
        await jest.advanceTimersByTimeAsync(0);
      });
      await flush();

      expect(client.post).toHaveBeenCalledWith(
        'deliveries/del-corr-1/food-outcome',
        {
          outcome: 'NOT_RETURNED',
          note: 'Restaurant was already closed',
        },
      );
      expect(client.get).toHaveBeenCalledTimes(3);
      expect(screen.queryByTestId('cancelled-job-note')).toBeNull();
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
    });

    it.each(['RETURNED', 'NOT_RETURNED'] as const)(
      'stays hidden and raises no alert when a post-pickup job already has foodOutcome %s and a later poll brings a corrected canceller',
      async foodOutcome => {
        // The rider was already alerted when the job was first cancelled.
        await AsyncStorage.setItem(
          'cancelledJobsAlerted',
          JSON.stringify({ 'del-corr-1': Date.now() }),
        );
        (client.get as jest.Mock)
          .mockResolvedValueOnce(
            apiResponse([
              makeJob({
                pickedUp: true,
                cancelledBy: 'COOP',
                payAmount: 500,
                foodOutcome,
              }),
            ]),
          )
          .mockResolvedValueOnce(
            apiResponse([
              makeJob({
                pickedUp: true,
                cancelledBy: 'CUSTOMER',
                payAmount: 500,
                foodOutcome,
              }),
            ]),
          );

        render(<CancelledJobCard />, { wrapper: createWrapper() });
        await flush();

        expect(client.get).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
        expect(screen.queryByTestId('cancelled-job-note')).toBeNull();
        expect(notifee.displayNotification).not.toHaveBeenCalled();

        // Corrected canceller arrives on the next poll: card stays hidden and no alert fires.
        await advanceOneMinutePoll();

        expect(client.get).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
        expect(screen.queryByTestId('cancelled-job-note')).toBeNull();
        expect(notifee.displayNotification).not.toHaveBeenCalled();
      },
    );

    it('shows the corrected canceller when the rider taps Back from the food note after a correction arrived', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: true,
              cancelledBy: 'COOP',
              payAmount: 500,
            }),
          ]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: true,
              cancelledBy: 'RESTAURANT',
              payAmount: 500,
            }),
          ]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      fireEvent.press(screen.getByText("Couldn't return it"));
      fireEvent.changeText(screen.UNSAFE_getByType(TextInput), 'Spilled bag');

      await advanceOneMinutePoll();

      fireEvent.press(screen.getByText('Back'));

      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(screen.getByText('Cancelled by the restaurant')).toBeTruthy();
      expect(screen.queryByText('Cancelled by the co-op')).toBeNull();
      expect(screen.getByText('You are paid €5.00 for this job.')).toBeTruthy();
    });

    it('does not bring back a card set aside with Later when a correction arrives, and shows the correction once reopened', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: true,
              cancelledBy: 'COOP',
              payAmount: 500,
            }),
          ]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: true,
              cancelledBy: 'CUSTOMER',
              payAmount: 500,
            }),
          ]),
        );

      const setAsideReader = renderHook(() => useSetAsideJobs());
      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();

      fireEvent.press(screen.getByLabelText('Later'));
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();

      // Correction arrives on the poll: card stays set aside.
      await advanceOneMinutePoll();
      expect(client.get).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();

      const entry = setAsideReader.result.current.find(
        job => job.kind === 'job-cancelled',
      );
      expect(entry).toBeDefined();

      // Reopening from Home's notice displays the corrected canceller and same pay.
      act(() => {
        entry!.open();
      });

      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
      expect(screen.getByText('Cancelled by the customer')).toBeTruthy();
      expect(screen.queryByText('Cancelled by the co-op')).toBeNull();
      expect(screen.getByText('You are paid €5.00 for this job.')).toBeTruthy();
    });
  });

  describe('AC-17 before pickup: closed with OK stays closed after a correction', () => {
    it('stays closed on the next poll and on return to the foreground once acknowledged with OK', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: false,
              cancelledBy: 'COOP',
              payAmount: 350,
            }),
          ]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: false,
              cancelledBy: 'CUSTOMER',
              payAmount: 350,
            }),
          ]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: false,
              cancelledBy: 'RESTAURANT',
              payAmount: 350,
            }),
          ]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();

      await act(async () => {
        fireEvent.press(screen.getByText('OK'));
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();

      // Corrected answer arrives via one-minute poll.
      await advanceOneMinutePoll();
      expect(client.get).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();

      // Another corrected answer arrives on return to foreground.
      await triggerAppState('background');
      await triggerAppState('active');
      expect(client.get).toHaveBeenCalledTimes(3);
      expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
    });
  });

  describe('AC-10: a correction raises no second alert', () => {
    it('calls notifee.displayNotification only once in all across initial load, one-minute poll correction, and foreground refetch', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'COOP', payAmount: 800 })]),
        )
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'CUSTOMER', payAmount: 800 })]),
        )
        .mockResolvedValueOnce(
          apiResponse([makeJob({ cancelledBy: 'RESTAURANT', payAmount: 800 })]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      await advanceOneMinutePoll();
      expect(client.get).toHaveBeenCalledTimes(2);
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);

      await triggerAppState('background');
      await triggerAppState('active');
      expect(client.get).toHaveBeenCalledTimes(3);
      expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    });
  });

  describe('Unanswered split (leftSplit true): keeps its own sentence and names no canceller', () => {
    it('never shows who cancelled when cancelledBy changes on a leftSplit job', async () => {
      (client.get as jest.Mock)
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: false,
              leftSplit: true,
              cancelledBy: 'RESTAURANT',
              payAmount: 350,
              splitWaitPayAmount: 120,
            }),
          ]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: false,
              leftSplit: true,
              cancelledBy: 'COOP',
              payAmount: 350,
              splitWaitPayAmount: 120,
            }),
          ]),
        )
        .mockResolvedValueOnce(
          apiResponse([
            makeJob({
              pickedUp: false,
              leftSplit: true,
              cancelledBy: 'CUSTOMER',
              payAmount: 350,
              splitWaitPayAmount: 120,
            }),
          ]),
        );

      render(<CancelledJobCard />, { wrapper: createWrapper() });
      await flush();

      const assertLeftSplitCard = () => {
        expect(screen.getByText('You left this order')).toBeTruthy();
        expect(
          screen.getByText('Dispatch did not answer in time.'),
        ).toBeTruthy();
        expect(
          screen.getByText('You are paid €4.70 for the trip and the wait.'),
        ).toBeTruthy();
        expect(screen.queryByText(/cancelled/i)).toBeNull();
        expect(screen.queryByText(/the co-op/i)).toBeNull();
        expect(screen.queryByText(/the customer/i)).toBeNull();
        expect(screen.queryByText('Cancelled by the restaurant')).toBeNull();
      };

      assertLeftSplitCard();

      await advanceOneMinutePoll();
      assertLeftSplitCard();

      await advanceOneMinutePoll();
      assertLeftSplitCard();
    });
  });
});
