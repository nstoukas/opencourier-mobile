import React from 'react';
import { RefreshControl } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import enTranslations from '@app/localization/en/translations';
import elTranslations from '@app/localization/el/translations';
import { setAppLocale } from '@app/utilities/locale';
import { EarningsDelivery } from './EarningsDelivery';
import { useEarningsDelivery } from '@app/hooks/useEarnings';
import { client } from '@app/services/Client';
import * as dialog from '@app/services/dialog';
import { MainScreens } from '@app/navigation/main/types';
import { EarningsDeliveryDetail } from '@app/types/earnings';
import { PagedList, ReviewRequest } from '@app/types/types';

// Only the job-detail hook is mocked here; useOpenReview, useWithdrawReviewRequest,
// findOpenReview and reviewService all run for real against the spied HTTP client.
jest.mock('@app/hooks/useEarnings', () => {
  const actual = jest.requireActual('@app/hooks/useEarnings');
  return {
    ...actual,
    useEarningsDelivery: jest.fn(),
  };
});

describe('EarningsDelivery: open review request on its job (scope row 229)', () => {
  let queryClient: QueryClient;
  let clientGetSpy: jest.SpyInstance;
  let clientPostSpy: jest.SpyInstance;
  let dialogSpy: jest.SpyInstance;
  let consoleLogSpy: jest.SpyInstance;

  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  const defaultProps: any = {
    navigation: mockNavigation,
    route: { params: { deliveryId: 'del-123' } },
  };

  const sampleDelivery: EarningsDeliveryDetail = {
    deliveryId: 'del-123',
    currencyCode: 'EUR',
    pickupName: 'Souvlaki Bar',
    dropoffArea: 'Dimitriadis',
    paidKm: 2.5,
    jobs: [
      {
        acceptedAt: '2026-12-10T10:00:00.000Z',
        endedAt: '2026-12-10T10:20:00.000Z',
        endLabel: null,
        minutes: 20,
        pickupWaitSeconds: 60,
      },
    ],
    breakdown: {
      baseFeeCents: 200,
      distanceFeeCents: 150,
      deliveryPayCents: 350,
      tipsCents: 0,
      compensations: [],
      totalCents: 350,
    },
    timeline: [],
  };

  const makeReview = (
    overrides: Partial<ReviewRequest> = {},
  ): ReviewRequest => ({
    id: 'rev-open-42',
    topic: 'PAY',
    note: 'Wait time looks missing',
    status: 'OPEN',
    createdAt: '2026-12-10T12:00:00.000Z',
    // 22:30 UTC on 12 Dec is 00:30 on 13 Dec in Europe/Athens (UTC+2 in winter).
    // That crosses midnight between UTC and co-op time so both day and clock prove co-op time.
    dueAt: '2026-12-12T22:30:00.000Z',
    overdue: false,
    outcome: null,
    answer: null,
    answeredAt: null,
    withdrawnAt: null,
    correctionCents: null,
    correctionCurrency: null,
    delivery: {
      id: 'del-123',
      pickupName: 'Souvlaki Bar',
      createdAt: '2026-12-10T10:00:00.000Z',
    },
    ...overrides,
  });

  const makePageResponse = (
    data: ReviewRequest[],
    currentPage = 1,
    nextPage: number | null = null,
  ) => ({
    data: {
      result: {
        data,
        pagination: { currentPage, nextPage, totalItems: data.length },
      } as PagedList<ReviewRequest>,
    },
  });

  const useLanguage = async (lang: 'el' | 'en') => {
    await i18n.changeLanguage(lang);
    setAppLocale(lang);
  };

  // Flush React Query promises and fake-timer notifications so the screen settles.
  const settle = () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });

  const renderScreen = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <EarningsDelivery {...defaultProps} />
      </QueryClientProvider>,
    );

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-11T12:00:00.000Z'));
    jest.clearAllMocks();
    await useLanguage('en');

    // gcTime: Infinity prevents React Query's garbage-collection timers from keeping Jest open.
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });

    (useEarningsDelivery as jest.Mock).mockReturnValue({
      data: sampleDelivery,
      isLoading: false,
      isError: false,
      failureCount: 0,
      refetch: jest.fn().mockResolvedValue(undefined),
      dataUpdatedAt: Date.now(),
    });

    clientGetSpy = jest.spyOn(client, 'get');
    clientPostSpy = jest.spyOn(client, 'post');
    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    // Unmount before clearing caches or changing language so hooks do not update outside act().
    cleanup();
    queryClient.clear();
    clientGetSpy.mockRestore();
    clientPostSpy.mockRestore();
    dialogSpy.mockRestore();
    consoleLogSpy.mockRestore();
    await useLanguage('en');
    jest.useRealTimers();
  });

  describe('showing an open review with due date or overdue (clause 1)', () => {
    it('shows "Review request open", due date in Europe/Athens co-op time, and Withdraw; hides Ask', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.getByText('Review request open')).toBeTruthy();
      // 2026-12-12T22:30:00.000Z in Europe/Athens (UTC+2) is 13 Dec, 00:30 (not 12 Dec, 22:30 UTC).
      expect(
        reviewCard.getByText('A representative answers by 13 Dec, 00:30'),
      ).toBeTruthy();
      expect(reviewCard.queryByText(/12 Dec, 22:30/)).toBeNull();
      expect(reviewCard.getByText('Withdraw')).toBeTruthy();
      expect(reviewCard.queryByText('Ask for a review')).toBeNull();
      expect(
        reviewCard.queryByText(i18n.t('translations:review_overdue')),
      ).toBeNull();
      expect(clientGetSpy).toHaveBeenCalledWith('review-requests', {
        params: { page: 1, perPage: 100 },
      });
    });

    it('shows the Greek heading (review_open_title), co-op time due date, and Withdraw in el', async () => {
      await useLanguage('el');
      clientGetSpy.mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.getByText('Ανοιχτό αίτημα επανεξέτασης')).toBeTruthy();
      // Co-op wall clock is 13 <Greek Dec>, 00:30 regardless of the host machine's TZ.
      expect(
        reviewCard.getByText(/Ένας εκπρόσωπος απαντά έως 13 .+, 00:30/),
      ).toBeTruthy();
      expect(reviewCard.queryByText(/22:30/)).toBeNull();
      expect(reviewCard.getByText('Ανάκληση')).toBeTruthy();
      expect(reviewCard.queryByText('Αίτημα επανεξέτασης')).toBeNull();
    });

    it('shows the overdue text instead of the due date when overdue is true', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([makeReview({ overdue: true })]),
      );

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.getByText('Review request open')).toBeTruthy();
      expect(
        reviewCard.getByText('Overdue. A representative has not answered yet.'),
      ).toBeTruthy();
      expect(reviewCard.queryByText(/A representative answers by/)).toBeNull();
      expect(reviewCard.getByText('Withdraw')).toBeTruthy();
      expect(reviewCard.queryByText('Ask for a review')).toBeNull();
    });

    it('finds an open review on a later page of GET review-requests using perPage 100', async () => {
      const targetOnPage2 = makeReview({
        id: 'rev-page-2',
        dueAt: '2026-07-12T21:15:00.000Z', // Summer EEST (UTC+3): 13 Jul, 00:15
      });

      clientGetSpy
        .mockResolvedValueOnce(
          makePageResponse(
            [
              makeReview({
                id: 'rev-other-delivery',
                delivery: {
                  id: 'del-999',
                  pickupName: 'Other Place',
                  createdAt: '2026-12-10T09:00:00.000Z',
                },
              }),
            ],
            1,
            2,
          ),
        )
        .mockResolvedValueOnce(makePageResponse([targetOnPage2], 2, 3));

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.getByText('Review request open')).toBeTruthy();
      expect(
        reviewCard.getByText('A representative answers by 13 Jul, 00:15'),
      ).toBeTruthy();
      expect(reviewCard.queryByText('Ask for a review')).toBeNull();
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
      expect(clientGetSpy).toHaveBeenNthCalledWith(1, 'review-requests', {
        params: { page: 1, perPage: 100 },
      });
      expect(clientGetSpy).toHaveBeenNthCalledWith(2, 'review-requests', {
        params: { page: 2, perPage: 100 },
      });
    });

    it('ignores requests for another delivery, general requests, and ANSWERED or WITHDRAWN requests for this delivery', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([
          makeReview({
            id: 'rev-other-del',
            status: 'OPEN',
            delivery: {
              id: 'del-other',
              pickupName: 'Other Shop',
              createdAt: '2026-12-10T08:00:00.000Z',
            },
          }),
          makeReview({
            id: 'rev-general',
            status: 'OPEN',
            delivery: null,
          }),
          makeReview({
            id: 'rev-answered',
            status: 'ANSWERED',
            answeredAt: '2026-12-11T09:00:00.000Z',
          }),
          makeReview({
            id: 'rev-withdrawn',
            status: 'WITHDRAWN',
            withdrawnAt: '2026-12-11T10:00:00.000Z',
          }),
        ]),
      );

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.queryByText('Review request open')).toBeNull();
      expect(reviewCard.queryByText('Withdraw')).toBeNull();
      expect(reviewCard.getByText('Ask for a review')).toBeTruthy();
    });

    it('stops reading after 5 pages (never asks for page 6) and shows Ask when not found', async () => {
      clientGetSpy.mockImplementation(async (_path, config) => {
        const page = config?.params?.page ?? 1;
        return makePageResponse(
          [
            makeReview({
              id: `rev-p${page}`,
              delivery: {
                id: `del-other-${page}`,
                pickupName: 'Other',
                createdAt: '2026-12-10T08:00:00.000Z',
              },
            }),
          ],
          page,
          page + 1,
        );
      });

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.getByText('Ask for a review')).toBeTruthy();
      expect(reviewCard.queryByText('Review request open')).toBeNull();
      expect(clientGetSpy).toHaveBeenCalledTimes(5);
      expect(clientGetSpy.mock.calls.map(c => c[1]?.params)).toEqual([
        { page: 1, perPage: 100 },
        { page: 2, perPage: 100 },
        { page: 3, perPage: 100 },
        { page: 4, perPage: 100 },
        { page: 5, perPage: 100 },
      ]);
    });
  });

  describe('withdrawing an open review (clause 2)', () => {
    it('opens the confirm alert, withdraws that request id when confirmed, and brings back Ask once the list has no open request', async () => {
      const otherDeliveryOpen = makeReview({
        id: 'rev-other-99',
        delivery: {
          id: 'del-other',
          pickupName: 'Other Place',
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      });
      const thisDeliveryOpen = makeReview({
        id: 'rev-this-exact-77',
      });

      clientGetSpy
        // First load: this delivery has rev-this-exact-77 open (after another delivery's open request).
        .mockResolvedValueOnce(
          makePageResponse([otherDeliveryOpen, thisDeliveryOpen]),
        )
        // Refetch after withdraw invalidation: rev-this-exact-77 is now WITHDRAWN.
        .mockResolvedValueOnce(
          makePageResponse([
            otherDeliveryOpen,
            {
              ...thisDeliveryOpen,
              status: 'WITHDRAWN',
              withdrawnAt: '2026-12-11T12:05:00.000Z',
            },
          ]),
        );

      clientPostSpy.mockResolvedValueOnce({
        data: {
          result: {
            ...thisDeliveryOpen,
            status: 'WITHDRAWN',
            withdrawnAt: '2026-12-11T12:05:00.000Z',
          },
        },
      });

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      fireEvent.press(reviewCard.getByText('Withdraw'));

      // Confirm dialog must open first; no network POST yet.
      expect(dialogSpy).toHaveBeenCalledTimes(1);
      expect(dialogSpy).toHaveBeenCalledWith({
        title: i18n.t('translations:review_withdraw_title'),
        body: i18n.t('translations:review_withdraw_body'),
        buttons: expect.any(Array),
      });
      expect(clientPostSpy).not.toHaveBeenCalled();

      // Confirm withdrawal in the Alert buttons ([Withdraw, Keep it]).
      const buttons = dialogSpy.mock.calls[0][0].buttons;
      expect(buttons![0].text).toBe(
        i18n.t('translations:review_withdraw_confirm'),
      );
      expect(buttons![1].text).toBe(
        i18n.t('translations:review_withdraw_keep'),
      );

      act(() => {
        buttons![0].onPress!();
      });
      await settle();

      // Must withdraw this request's own id, never the other request's id.
      expect(clientPostSpy).toHaveBeenCalledTimes(1);
      expect(clientPostSpy).toHaveBeenCalledWith(
        'review-requests/rev-this-exact-77/withdraw',
      );
      expect(clientGetSpy).toHaveBeenCalledTimes(2);

      // Once the list shows no open request, Ask for a review returns.
      const updatedCard = within(screen.getByTestId('earnings-review'));
      expect(updatedCard.queryByText('Review request open')).toBeNull();
      expect(updatedCard.queryByText('Withdraw')).toBeNull();
      expect(updatedCard.getByText('Ask for a review')).toBeTruthy();
    });

    it('does not withdraw if the rider taps Keep it instead of confirming', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([makeReview({ id: 'rev-keep-me' })]),
      );

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      fireEvent.press(reviewCard.getByText('Withdraw'));

      expect(dialogSpy).toHaveBeenCalledTimes(1);
      // Cancel button has no onPress; nothing is sent and the open review stays shown.
      expect(clientPostSpy).not.toHaveBeenCalled();
      expect(reviewCard.getByText('Review request open')).toBeTruthy();
      expect(reviewCard.queryByText('Ask for a review')).toBeNull();
    });

    it('keeps showing the open review and alerts when withdrawing fails', async () => {
      const openReq = makeReview({ id: 'rev-fail-withdraw' });
      clientGetSpy
        .mockResolvedValueOnce(makePageResponse([openReq]))
        .mockResolvedValueOnce(makePageResponse([openReq]));
      clientPostSpy.mockRejectedValueOnce(new Error('Network Error'));

      renderScreen();
      await settle();

      fireEvent.press(
        within(screen.getByTestId('earnings-review')).getByText('Withdraw'),
      );
      const buttons = dialogSpy.mock.calls[0][0].buttons;
      act(() => {
        buttons![0].onPress!();
      });
      await settle();

      expect(dialogSpy).toHaveBeenCalledWith({
        title: i18n.t('translations:review_withdraw_failed_title'),
        body: i18n.t('translations:review_send_no_connection'),
      });
      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.getByText('Review request open')).toBeTruthy();
      expect(reviewCard.queryByText('Ask for a review')).toBeNull();
    });

    it('keeps Withdraw disabled after withdraw is accepted until the reread resolves, preventing a second withdraw, then shows Ask', async () => {
      const openReq = makeReview({ id: 'rev-hold-reread' });
      let resolveReread!: (value: any) => void;
      const rereadPromise = new Promise(resolve => {
        resolveReread = resolve;
      });

      clientGetSpy
        // Initial read: this delivery has an open request.
        .mockResolvedValueOnce(makePageResponse([openReq]))
        // Reread after withdraw invalidation: held open until we resolve it below.
        .mockReturnValueOnce(rereadPromise);

      clientPostSpy.mockResolvedValueOnce({
        data: {
          result: {
            ...openReq,
            status: 'WITHDRAWN',
            withdrawnAt: '2026-12-11T12:05:00.000Z',
          },
        },
      });

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      const withdrawButton = reviewCard.getByRole('button', {
        name: 'Withdraw',
      });
      expect(withdrawButton.props.accessibilityState?.disabled).toBeFalsy();

      // Tap Withdraw and confirm in the dialog.
      fireEvent.press(withdrawButton);
      expect(dialogSpy).toHaveBeenCalledTimes(1);
      const buttons = dialogSpy.mock.calls[0][0].buttons;
      act(() => {
        buttons![0].onPress!();
      });
      // Let the withdraw POST resolve and trigger the reread, while the reread stays pending.
      await settle();

      expect(clientPostSpy).toHaveBeenCalledTimes(1);
      expect(clientGetSpy).toHaveBeenCalledTimes(2);

      // Withdraw must stay disabled until the reread settles; tapping (and confirming, if an alert
      // opened) must not send a second withdraw call.
      const pendingCard = within(screen.getByTestId('earnings-review'));
      const pendingWithdrawButton = pendingCard.getByRole('button', {
        name: 'Withdraw',
      });
      expect(pendingWithdrawButton.props.accessibilityState?.disabled).toBe(
        true,
      );

      fireEvent.press(pendingWithdrawButton);
      if (dialogSpy.mock.calls.length > 1) {
        const secondButtons = dialogSpy.mock.calls[1][0].buttons;
        act(() => {
          secondButtons![0].onPress!();
        });
        await settle();
      }
      expect(dialogSpy).toHaveBeenCalledTimes(1);
      expect(clientPostSpy).toHaveBeenCalledTimes(1);

      // Now let the reread resolve with no open request: Ask for a review returns.
      resolveReread(
        makePageResponse([
          {
            ...openReq,
            status: 'WITHDRAWN',
            withdrawnAt: '2026-12-11T12:05:00.000Z',
          },
        ]),
      );
      await settle();

      const updatedCard = within(screen.getByTestId('earnings-review'));
      expect(updatedCard.queryByText('Review request open')).toBeNull();
      expect(updatedCard.queryByText('Withdraw')).toBeNull();
      expect(updatedCard.getByText('Ask for a review')).toBeTruthy();
      expect(clientPostSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('never offering a second request (clause 3)', () => {
    it('hides Ask for a review and shows a spinner while the open request is loading', async () => {
      let resolveList!: (value: any) => void;
      clientGetSpy.mockReturnValueOnce(
        new Promise(resolve => {
          resolveList = resolve;
        }),
      );

      renderScreen();

      // Still loading: Ask button must stay hidden so it cannot flash and be tapped.
      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.getByTestId('earnings-review-loading')).toBeTruthy();
      expect(reviewCard.queryByText('Ask for a review')).toBeNull();
      expect(reviewCard.queryByText('Review request open')).toBeNull();

      // Now the list arrives with an open request: transitions straight to the open card.
      resolveList(makePageResponse([makeReview()]));
      await settle();

      const loadedCard = within(screen.getByTestId('earnings-review'));
      expect(loadedCard.queryByTestId('earnings-review-loading')).toBeNull();
      expect(loadedCard.getByText('Review request open')).toBeTruthy();
      expect(loadedCard.queryByText('Ask for a review')).toBeNull();
    });

    it('shows Ask for a review when there is no open request and navigates to RequestReview on press', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([]));

      renderScreen();
      await settle();

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.queryByTestId('earnings-review-loading')).toBeNull();
      expect(reviewCard.queryByText('Review request open')).toBeNull();
      const askButton = reviewCard.getByText('Ask for a review');
      expect(askButton).toBeTruthy();

      fireEvent.press(askButton);
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: 'del-123',
          deliveryLabel: 'Souvlaki Bar · #el-123',
          payDay: '10 Dec',
        },
      );
    });

    it('gives the loading spinner the review_open_loading accessibility label in en and el', async () => {
      // Both translation files must define the screen-reader label for the loading spinner.
      expect(enTranslations.review_open_loading).toBe(
        'Checking for a review request',
      );
      expect(elTranslations.review_open_loading).toBe(
        'Έλεγχος για αίτημα επανεξέτασης',
      );

      // Keep the first read pending so the spinner stays visible.
      clientGetSpy.mockReturnValueOnce(new Promise(() => {}));

      renderScreen();

      const enCard = within(screen.getByTestId('earnings-review'));
      const enSpinner = enCard.getByTestId('earnings-review-loading');
      expect(enSpinner.props.accessibilityLabel).toBe(
        'Checking for a review request',
      );
      expect(enCard.getByLabelText('Checking for a review request')).toBe(
        enSpinner,
      );

      // Unmount and check the Greek label as well.
      cleanup();
      queryClient.clear();
      await useLanguage('el');
      clientGetSpy.mockReturnValueOnce(new Promise(() => {}));

      renderScreen();

      const elCard = within(screen.getByTestId('earnings-review'));
      const elSpinner = elCard.getByTestId('earnings-review-loading');
      expect(elSpinner.props.accessibilityLabel).toBe(
        'Έλεγχος για αίτημα επανεξέτασης',
      );
      expect(elCard.getByLabelText('Έλεγχος για αίτημα επανεξέτασης')).toBe(
        elSpinner,
      );
    });

    it('shows Ask for a review when GET review-requests fails (cannot be read)', async () => {
      clientGetSpy.mockRejectedValue(new Error('No connection'));

      renderScreen();
      // Advance past useOpenReview's single 1 s retry delay so the failed read settles.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1500);
      });

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.queryByTestId('earnings-review-loading')).toBeNull();
      expect(reviewCard.queryByText('Review request open')).toBeNull();
      expect(reviewCard.getByText('Ask for a review')).toBeTruthy();
    });

    it('retries a failed first read exactly once (2 calls, not 4), then hides the spinner and shows Ask', async () => {
      // Do not set `retry` on the QueryClient defaults: useOpenReview's own `retry: 1` must decide
      // the retry count. `retryDelay: 0` keeps the retry immediate under Jest.
      const defaultRetryClient = new QueryClient({
        defaultOptions: {
          queries: { retryDelay: 0, gcTime: Infinity },
          mutations: { retry: false, gcTime: Infinity },
        },
      });
      clientGetSpy.mockRejectedValue(new Error('No connection'));

      render(
        <QueryClientProvider client={defaultRetryClient}>
          <EarningsDelivery {...defaultProps} />
        </QueryClientProvider>,
      );
      await settle();

      // One initial try plus one retry for page 1, not React Query's default of four calls.
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
      expect(clientGetSpy).toHaveBeenNthCalledWith(1, 'review-requests', {
        params: { page: 1, perPage: 100 },
      });
      expect(clientGetSpy).toHaveBeenNthCalledWith(2, 'review-requests', {
        params: { page: 1, perPage: 100 },
      });

      const reviewCard = within(screen.getByTestId('earnings-review'));
      expect(reviewCard.queryByTestId('earnings-review-loading')).toBeNull();
      expect(reviewCard.queryByText('Review request open')).toBeNull();
      expect(reviewCard.getByText('Ask for a review')).toBeTruthy();

      cleanup();
      defaultRetryClient.clear();
    });

    it('refetches the open review request on pull-to-refresh', async () => {
      clientGetSpy
        .mockResolvedValueOnce(makePageResponse([]))
        .mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();

      expect(
        within(screen.getByTestId('earnings-review')).getByText(
          'Ask for a review',
        ),
      ).toBeTruthy();

      act(() => {
        screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
      });
      await settle();

      const refreshedCard = within(screen.getByTestId('earnings-review'));
      expect(refreshedCard.getByText('Review request open')).toBeTruthy();
      expect(refreshedCard.queryByText('Ask for a review')).toBeNull();
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
    });
  });
});
