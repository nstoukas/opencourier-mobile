import React from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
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
import { color } from '@app/styles/theme';
import { EarningsDelivery } from './EarningsDelivery';
import { useEarningsDelivery } from '@app/hooks/useEarnings';
import { client } from '@app/services/Client';
import * as dialog from '@app/services/dialog';
import * as reviewSeen from '@app/services/reviewSeen';
import * as reviewNotice from '@app/services/reviewNotice';
import { MainScreens } from '@app/navigation/main/types';
import { EarningsDeliveryDetail } from '@app/types/earnings';
import { PagedList, ReviewRequest } from '@app/types/types';

// Spec 0090 (AC-18): the newest request about this order that was not withdrawn stands in a box above
// everything, open or answered; "Ask for a review" is a row at the end.
// Only the job-detail hook is mocked here; useReviewOf, useWithdrawReviewRequest,
// findReviewOf and reviewService all run for real against the spied HTTP client.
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
  let seenSpy: jest.SpyInstance;
  let clearNoticeSpy: jest.SpyInstance;
  let loadSeenSpy: jest.SpyInstance;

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
    seenSpy = jest.spyOn(reviewSeen, 'markReviewsSeen').mockResolvedValue();
    loadSeenSpy = jest
      .spyOn(reviewSeen, 'loadReviewSeen')
      .mockResolvedValue([]);
    clearNoticeSpy = jest
      .spyOn(reviewNotice, 'clearReviewNotice')
      .mockImplementation(async () => {});
  });

  // The review box above everything, and the Ask row at the end.
  const box = () => within(screen.getByTestId('earnings-review'));
  const askRow = () => screen.getByTestId('earnings-review-ask');
  const rowIsOff = () => askRow().props.accessibilityState.disabled === true;

  afterEach(async () => {
    // Unmount before clearing caches or changing language so hooks do not update outside act().
    cleanup();
    queryClient.clear();
    clientGetSpy.mockRestore();
    clientPostSpy.mockRestore();
    dialogSpy.mockRestore();
    consoleLogSpy.mockRestore();
    seenSpy.mockRestore();
    loadSeenSpy.mockRestore();
    clearNoticeSpy.mockRestore();
    await useLanguage('en');
    jest.useRealTimers();
  });

  describe('showing an open review with due date or overdue (clause 1)', () => {
    it('shows "Review request open", the topic, the words, the due date in co-op time and Withdraw; hides Ask', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();

      expect(box().getByText('Review request open')).toBeTruthy();
      expect(box().getByText('Pay')).toBeTruthy();
      expect(box().getByText('Wait time looks missing')).toBeTruthy();
      // 2026-12-12T22:30:00.000Z in Europe/Athens (UTC+2) is 13 Dec, 00:30 (not 12 Dec, 22:30 UTC).
      expect(
        box().getByText('A representative answers by 13 December 2026, 00:30'),
      ).toBeTruthy();
      expect(box().getByText('Withdraw')).toBeTruthy();
      expect(screen.queryByTestId('earnings-review-ask')).toBeNull();
      expect(screen.queryByText('Ask for a review')).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:review_overdue')),
      ).toBeNull();
      expect(clientGetSpy).toHaveBeenCalledWith('review-requests', {
        params: { page: 1, perPage: 100 },
      });
    });

    it('stands above everything else on the page', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();

      const texts = screen
        .getAllByText(/.*/s)
        .map(node => [node.props.children].flat().join(''));
      expect(texts.indexOf('Review request open')).toBeGreaterThan(-1);
      // The total is the first thing of the job itself.
      expect(texts.indexOf('Review request open')).toBeLessThan(
        texts.indexOf('€3.50'),
      );
    });

    it('shows the Greek heading, co-op time due date and Withdraw in el', async () => {
      await useLanguage('el');
      clientGetSpy.mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();

      expect(box().getByText('Ανοιχτό αίτημα επανεξέτασης')).toBeTruthy();
      expect(
        box().getByText(/Ένας εκπρόσωπος απαντά έως 13 .+, 00:30/),
      ).toBeTruthy();
      expect(box().queryByText(/22:30/)).toBeNull();
      expect(box().getByText('Ανάκληση')).toBeTruthy();
      expect(screen.queryByTestId('earnings-review-ask')).toBeNull();
    });

    it('shows the overdue text, in red, instead of the due date when overdue is true', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([makeReview({ overdue: true })]),
      );

      renderScreen();
      await settle();

      const overdue = box().getByText(
        'Overdue. A representative has not answered yet.',
      );
      expect(StyleSheet.flatten(overdue.props.style).color).toBe(
        color.destructive,
      );
      expect(box().queryByText(/A representative answers by/)).toBeNull();
      expect(box().getByText('Withdraw')).toBeTruthy();
      expect(screen.queryByTestId('earnings-review-ask')).toBeNull();
    });

    it('says "(text erased)" where the words of an open request were erased', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([
          makeReview({ note: '', textErasedAt: '2026-12-11T00:00:00.000Z' }),
        ]),
      );

      renderScreen();
      await settle();

      expect(box().getByText('(text erased)')).toBeTruthy();
    });

    it('marks nothing as read and clears no notice for an open one', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();
      screen.unmount();

      expect(seenSpy).not.toHaveBeenCalled();
      expect(clearNoticeSpy).not.toHaveBeenCalled();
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

      const reviewCard = box();
      expect(reviewCard.getByText('Review request open')).toBeTruthy();
      expect(
        reviewCard.getByText('A representative answers by 13 July 2026, 00:15'),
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

    it('draws no box for another delivery, a general request or a withdrawn one, and draws Ask', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([
          makeReview({
            id: 'rev-other-del',
            delivery: {
              id: 'del-other',
              pickupName: 'Other Shop',
              createdAt: '2026-12-10T08:00:00.000Z',
            },
          }),
          makeReview({ id: 'rev-general', delivery: null }),
          makeReview({
            id: 'rev-withdrawn',
            status: 'WITHDRAWN',
            withdrawnAt: '2026-12-11T10:00:00.000Z',
          }),
        ]),
      );

      renderScreen();
      await settle();

      expect(screen.queryByTestId('earnings-review')).toBeNull();
      expect(screen.queryByText('Withdraw')).toBeNull();
      expect(rowIsOff()).toBe(false);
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

      expect(rowIsOff()).toBe(false);
      expect(screen.queryByTestId('earnings-review')).toBeNull();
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

  describe('an answered request (spec 0090, AC-18)', () => {
    const answered = (overrides: Partial<ReviewRequest> = {}) =>
      makeReview({
        id: 'rev-answered',
        status: 'ANSWERED',
        outcome: 'CHANGED',
        answer: 'We added the waiting time',
        answeredAt: '2026-12-10T22:30:00.000Z',
        correctionCents: 120,
        correctionCurrency: 'EUR',
        ...overrides,
      });

    it('shows the outcome, the answer, the correction and the day, keeps Ask and offers no Withdraw', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([answered()]));

      renderScreen();
      await settle();

      expect(box().getByText('Changed and put right')).toBeTruthy();
      expect(box().getByText('We added the waiting time')).toBeTruthy();
      expect(box().getByText('€1.20 added to your pay')).toBeTruthy();
      // Co-op time: past midnight in Athens.
      expect(box().getByText('Answered 11 December 2026, 00:30')).toBeTruthy();
      expect(screen.queryByText('Withdraw')).toBeNull();
      expect(rowIsOff()).toBe(false);
    });

    it('a decision that stands says so and names no correction', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([
          answered({ outcome: 'STANDS', correctionCents: null }),
        ]),
      );

      renderScreen();
      await settle();

      expect(box().getByText('The decision stands')).toBeTruthy();
      expect(box().queryByText(/added to your pay/)).toBeNull();
    });

    it('says "(text erased)" where the answer was erased', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([
          answered({ answer: '', textErasedAt: '2026-12-11T00:00:00.000Z' }),
        ]),
      );

      renderScreen();
      await settle();

      expect(box().getByText('(text erased)')).toBeTruthy();
    });

    it('a newer withdrawn request does not hide the answered one', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([
          makeReview({ id: 'rev-w', status: 'WITHDRAWN' }),
          answered(),
        ]),
      );

      renderScreen();
      await settle();

      expect(box().getByText('Changed and put right')).toBeTruthy();
    });

    // Spec 0090 (AC-18): read on leaving, and only an answer that was in view.
    const scrollTo = (y: number) =>
      act(async () => {
        fireEvent.scroll(screen.UNSAFE_getByType(ScrollView), {
          nativeEvent: { contentOffset: { y } },
        });
      });
    const leave = async () => {
      screen.unmount();
      await settle();
    };
    // The requests are read only when the test says so.
    const slow = () => {
      let answer: () => void = () => undefined;
      clientGetSpy.mockReturnValueOnce(
        new Promise(resolve => {
          answer = () => resolve(makePageResponse([answered()]));
        }),
      );
      return async () => {
        answer();
        await settle();
      };
    };
    const expectRead = () => {
      expect(seenSpy).toHaveBeenCalledTimes(1);
      expect(seenSpy).toHaveBeenCalledWith(['rev-answered']);
      expect(clearNoticeSpy).toHaveBeenCalledTimes(1);
    };
    const expectNotRead = () => {
      expect(seenSpy).not.toHaveBeenCalled();
      expect(clearNoticeSpy).not.toHaveBeenCalled();
    };

    it('counts an answer in view as read, and clears its notice, only on leaving', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([answered()]));
      renderScreen();
      await settle();

      expectNotRead();
      await leave();

      expectRead();
    });

    it('stays read when the rider scrolls down after seeing it', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([answered()]));
      renderScreen();
      await settle();
      await scrollTo(600);
      await leave();

      expectRead();
    });

    it('is not read when it arrives after the rider has scrolled down', async () => {
      const arrive = slow();
      renderScreen();
      await scrollTo(600);
      await arrive();
      expect(screen.getByTestId('earnings-review')).toBeTruthy();
      await leave();

      expectNotRead();
    });

    it('is read when the rider then scrolls back up to it', async () => {
      const arrive = slow();
      renderScreen();
      await scrollTo(600);
      await arrive();
      await scrollTo(0);
      await leave();

      expectRead();
    });

    it('an answer read before clears no notice and is not marked again', async () => {
      loadSeenSpy.mockResolvedValue(['rev-answered']);
      clientGetSpy.mockResolvedValueOnce(makePageResponse([answered()]));
      renderScreen();
      await settle();
      await leave();

      expectNotRead();
    });

    it('a new answer does, when only another one was read before', async () => {
      loadSeenSpy.mockResolvedValue(['rev-old']);
      clientGetSpy.mockResolvedValueOnce(makePageResponse([answered()]));
      renderScreen();
      await settle();
      await leave();

      expectRead();
    });

    it('an open request never marks or clears, scrolled or not', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([makeReview()]));
      renderScreen();
      await settle();
      await scrollTo(600);
      await scrollTo(0);
      await leave();

      expectNotRead();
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

      fireEvent.press(box().getByText('Withdraw'));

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

      // Once the list shows no open request, the box goes and Ask returns.
      expect(screen.queryByTestId('earnings-review')).toBeNull();
      expect(screen.queryByText('Withdraw')).toBeNull();
      expect(screen.getByText('Ask for a review')).toBeTruthy();
    });

    it('does not withdraw if the rider taps Keep it instead of confirming', async () => {
      clientGetSpy.mockResolvedValueOnce(
        makePageResponse([makeReview({ id: 'rev-keep-me' })]),
      );

      renderScreen();
      await settle();

      fireEvent.press(box().getByText('Withdraw'));

      expect(dialogSpy).toHaveBeenCalledTimes(1);
      // Cancel button has no onPress; nothing is sent and the open review stays shown.
      expect(clientPostSpy).not.toHaveBeenCalled();
      expect(box().getByText('Review request open')).toBeTruthy();
      expect(screen.queryByTestId('earnings-review-ask')).toBeNull();
    });

    it('keeps showing the open review and alerts when withdrawing fails', async () => {
      const openReq = makeReview({ id: 'rev-fail-withdraw' });
      clientGetSpy
        .mockResolvedValueOnce(makePageResponse([openReq]))
        .mockResolvedValueOnce(makePageResponse([openReq]));
      clientPostSpy.mockRejectedValueOnce(new Error('Network Error'));

      renderScreen();
      await settle();

      fireEvent.press(box().getByText('Withdraw'));
      const buttons = dialogSpy.mock.calls[0][0].buttons;
      act(() => {
        buttons![0].onPress!();
      });
      await settle();

      expect(dialogSpy).toHaveBeenCalledWith({
        title: i18n.t('translations:review_withdraw_failed_title'),
        body: i18n.t('translations:review_send_no_connection'),
      });
      expect(box().getByText('Review request open')).toBeTruthy();
      expect(screen.queryByTestId('earnings-review-ask')).toBeNull();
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

      expect(screen.queryByTestId('earnings-review')).toBeNull();
      expect(screen.queryByText('Withdraw')).toBeNull();
      expect(screen.getByText('Ask for a review')).toBeTruthy();
      expect(clientPostSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('never offering a second request (clause 3)', () => {
    it('draws the row off while the requests are read, and no box', async () => {
      let resolveList!: (value: any) => void;
      clientGetSpy.mockReturnValueOnce(
        new Promise(resolve => {
          resolveList = resolve;
        }),
      );

      renderScreen();

      // Still loading: the row is there but off, so it cannot be tapped.
      expect(rowIsOff()).toBe(true);
      expect(screen.getByText('Checking for a review request')).toBeTruthy();
      fireEvent.press(askRow());
      expect(mockNavigation.navigate).not.toHaveBeenCalled();
      expect(screen.queryByTestId('earnings-review')).toBeNull();

      // Now the list arrives with an open request: the row goes and the box comes.
      resolveList(makePageResponse([makeReview()]));
      await settle();

      expect(screen.queryByTestId('earnings-review-ask')).toBeNull();
      expect(box().getByText('Review request open')).toBeTruthy();
    });

    it('works when there is no request, and passes on the label and the pay day', async () => {
      clientGetSpy.mockResolvedValueOnce(makePageResponse([]));

      renderScreen();
      await settle();

      expect(rowIsOff()).toBe(false);
      expect(screen.queryByText('Checking for a review request')).toBeNull();
      expect(
        screen.getByText('Something wrong with the offer or the pay?'),
      ).toBeTruthy();

      fireEvent.press(askRow());
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: 'del-123',
          deliveryLabel: 'Souvlaki Bar · #el-123',
          payDay: '10 Dec',
        },
      );
    });

    it('tells a screen reader it is checking, in en and el', async () => {
      expect(enTranslations.review_open_loading).toBe(
        'Checking for a review request',
      );
      expect(elTranslations.review_open_loading).toBe(
        'Έλεγχος για αίτημα επανεξέτασης',
      );

      clientGetSpy.mockReturnValueOnce(new Promise(() => {}));
      renderScreen();
      expect(askRow().props.accessibilityLabel).toBe(
        'Ask for a review, Checking for a review request',
      );

      cleanup();
      queryClient.clear();
      await useLanguage('el');
      clientGetSpy.mockReturnValueOnce(new Promise(() => {}));
      renderScreen();
      expect(askRow().props.accessibilityLabel).toBe(
        'Αίτημα επανεξέτασης, Έλεγχος για αίτημα επανεξέτασης',
      );
    });

    it('draws the row, and it works, when the requests cannot be read', async () => {
      clientGetSpy.mockRejectedValue(new Error('No connection'));

      renderScreen();
      // Advance past useReviewOf's single 1 s retry delay so the failed read settles.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1500);
      });

      expect(screen.queryByTestId('earnings-review')).toBeNull();
      expect(rowIsOff()).toBe(false);
      fireEvent.press(askRow());
      expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
    });

    it('retries a failed first read exactly once (2 calls, not 4)', async () => {
      // Do not set `retry` on the QueryClient defaults: useReviewOf's own `retry: 1` must decide.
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

      expect(clientGetSpy).toHaveBeenCalledTimes(2);
      expect(rowIsOff()).toBe(false);

      cleanup();
      defaultRetryClient.clear();
    });

    it('refetches the review request on pull-to-refresh', async () => {
      clientGetSpy
        .mockResolvedValueOnce(makePageResponse([]))
        .mockResolvedValueOnce(makePageResponse([makeReview()]));

      renderScreen();
      await settle();
      expect(screen.queryByTestId('earnings-review')).toBeNull();

      act(() => {
        screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
      });
      await settle();

      expect(box().getByText('Review request open')).toBeTruthy();
      expect(screen.queryByTestId('earnings-review-ask')).toBeNull();
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
    });
  });
});
