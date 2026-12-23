import React from 'react';
import { Alert } from 'react-native';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { services } from '@app/services/service';
import * as dialog from '@app/services/dialog';
import { client } from '@app/services/Client';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  useHasNewReviewAnswer,
  useHowItWorks,
  useReviewOf,
  useReviewRequests,
  useSettingChanges,
  useSendReviewRequest,
  useWithdrawReviewRequest,
} from './useReviewRequests';
import { coopDayAndClock } from '@app/utilities/dateLabels';
import * as reviewSeen from '@app/services/reviewSeen';

describe('useReviewRequests hooks (spec 0038, AC-1, AC-2, AC-8, AC-11, AC-13)', () => {
  let queryClient: QueryClient;
  let alertSpy: jest.SpyInstance;
  const tellSent = jest.fn();
  const tellFailure = jest.fn();
  let dialogSpy: jest.SpyInstance;

  const createWrapper = () => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, retryDelay: 0, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    alertSpy = jest.spyOn(Alert, 'alert');
    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    alertSpy.mockRestore();
    dialogSpy.mockRestore();
    queryClient?.clear();
  });

  describe('useHowItWorks (AC-11)', () => {
    it('fetches explanation from reviewService and has staleTime 0', async () => {
      const mockData = {
        offers: ['Offer rule 1'],
        pay: ['Pay rule 1'],
        personDecides: ['Person rule 1'],
        appRecords: ['Record rule 1'],
        reviewAnswerDays: 14,
      };
      jest
        .spyOn(services.reviewService, 'getHowItWorks')
        .mockResolvedValueOnce(mockData);

      const { result } = renderHook(() => useHowItWorks(), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toEqual(mockData);
      expect(services.reviewService.getHowItWorks).toHaveBeenCalledTimes(1);

      // Verify staleTime is 0. Row 137: the key holds the language on show (English under Jest).
      const query = queryClient
        .getQueryCache()
        .find({ queryKey: [QueryKeys.howItWorks, 'en'], exact: true });
      expect(query).toBeDefined();
      expect((query?.options as any)?.staleTime).toBe(0);
    });

    // Row 137: the page is worded by the server, so the hook asks for it in the app's language.
    describe('the app language (row 137)', () => {
      afterEach(async () => {
        // jest.setup.js pins English; hand it back.
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      });

      it('asks the service for the page in the language on show', async () => {
        const spy = jest
          .spyOn(services.reviewService, 'getHowItWorks')
          .mockResolvedValue({ offers: ['in English'] } as any);

        const { result } = renderHook(() => useHowItWorks(), {
          wrapper: createWrapper(),
        });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith('en');
      });

      it('asks in Greek when the app is in Greek, under a key that holds "el"', async () => {
        await act(async () => {
          await i18n.changeLanguage('el');
        });
        const spy = jest
          .spyOn(services.reviewService, 'getHowItWorks')
          .mockResolvedValue({ offers: ['στα ελληνικά'] } as any);

        const { result } = renderHook(() => useHowItWorks(), {
          wrapper: createWrapper(),
        });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith('el');
        const keys = queryClient
          .getQueryCache()
          .getAll()
          .map(query => query.queryKey);
        expect(keys).toEqual([[QueryKeys.howItWorks, 'el']]);
      });

      it('switching the language fetches the page again, and shows the new language page', async () => {
        const english = { offers: ['in English'] };
        const greek = { offers: ['στα ελληνικά'] };
        const spy = jest
          .spyOn(services.reviewService, 'getHowItWorks')
          .mockImplementation(async language =>
            language === 'el' ? (greek as any) : (english as any),
          );

        const { result, rerender } = renderHook(() => useHowItWorks(), {
          wrapper: createWrapper(),
        });
        await waitFor(() => expect(result.current.data).toEqual(english));
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenLastCalledWith('en');

        // The rider picks Greek in Settings; the screen draws again.
        await act(async () => {
          await i18n.changeLanguage('el');
        });
        rerender({});

        await waitFor(() => expect(result.current.data).toEqual(greek));
        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy).toHaveBeenLastCalledWith('el');
        // One saved answer per language: the English page is never shown as the Greek one.
        const keys = queryClient
          .getQueryCache()
          .getAll()
          .map(query => query.queryKey);
        expect(keys).toEqual(
          expect.arrayContaining([
            [QueryKeys.howItWorks, 'en'],
            [QueryKeys.howItWorks, 'el'],
          ]),
        );
      });
    });
  });

  describe('useReviewRequests (AC-8)', () => {
    it('loads pages of rider requests and fetchNextPage advances page', async () => {
      const page1 = {
        data: [{ id: 'rev-1', status: 'OPEN' as const }],
        pagination: { currentPage: 1, nextPage: 2, totalItems: 2 },
      };
      const page2 = {
        data: [{ id: 'rev-2', status: 'ANSWERED' as const }],
        pagination: { currentPage: 2, nextPage: null, totalItems: 2 },
      };

      const getRequestsSpy = jest
        .spyOn(services.reviewService, 'getReviewRequests')
        .mockResolvedValueOnce(page1 as any)
        .mockResolvedValueOnce(page2 as any);

      const { result } = renderHook(() => useReviewRequests(), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(getRequestsSpy).toHaveBeenCalledWith(1);
      expect(result.current.data?.pages[0]).toEqual(page1);

      // Fetch next page
      await act(async () => {
        result.current.fetchNextPage();
      });

      await waitFor(() => {
        expect(getRequestsSpy).toHaveBeenCalledWith(2);
        expect(result.current.data?.pages).toHaveLength(2);
      });
    });
  });

  describe('useReviewOf (scope row 229)', () => {
    // Spying on the underlying HTTP client verifies both useReviewOf and reviewService together.
    let clientGetSpy: jest.SpyInstance;

    beforeEach(() => {
      clientGetSpy = jest.spyOn(client, 'get');
    });

    afterEach(() => {
      clientGetSpy.mockRestore();
    });

    const makeReview = (overrides: Record<string, any> = {}) => ({
      id: 'rev-1',
      topic: 'PAY',
      note: 'Pay check',
      status: 'OPEN',
      createdAt: '2026-12-10T10:00:00.000Z',
      dueAt: '2026-12-24T10:00:00.000Z',
      overdue: false,
      outcome: null,
      answer: null,
      answeredAt: null,
      withdrawnAt: null,
      correctionCents: null,
      correctionCurrency: null,
      delivery: {
        id: 'del-target',
        pickupName: 'Souvlaki Bar',
        createdAt: '2026-12-10T09:00:00.000Z',
      },
      ...overrides,
    });

    it('reads GET review-requests with perPage 100 across pages until it finds the newest request about this delivery that was not withdrawn', async () => {
      const target = makeReview({ id: 'rev-found-p2' });
      clientGetSpy
        .mockResolvedValueOnce({
          data: {
            result: {
              data: [
                makeReview({
                  id: 'rev-other',
                  delivery: {
                    id: 'del-other',
                    pickupName: 'Other',
                    createdAt: '2026-12-10T08:00:00.000Z',
                  },
                }),
                makeReview({ id: 'rev-general', delivery: null }),
                makeReview({ id: 'rev-withdrawn', status: 'WITHDRAWN' }),
              ],
              pagination: { currentPage: 1, nextPage: 2, totalItems: 105 },
            },
          },
        })
        .mockResolvedValueOnce({
          data: {
            result: {
              data: [target],
              pagination: { currentPage: 2, nextPage: 3, totalItems: 105 },
            },
          },
        });

      const { result } = renderHook(() => useReviewOf('del-target'), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toEqual(target);
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
      expect(clientGetSpy).toHaveBeenNthCalledWith(1, 'review-requests', {
        params: { page: 1, perPage: 100 },
      });
      expect(clientGetSpy).toHaveBeenNthCalledWith(2, 'review-requests', {
        params: { page: 2, perPage: 100 },
      });

      // Key starts with reviewRequests so withdraw/send invalidation refreshes it; staleTime is 0.
      const query = queryClient.getQueryCache().find({
        queryKey: [QueryKeys.reviewRequests, 'about', 'del-target'],
        exact: true,
      });
      expect(query).toBeDefined();
      expect((query?.options as any)?.staleTime).toBe(0);
    });

    it('stops after 5 pages (never asks for page 6) and returns null when no request matches', async () => {
      clientGetSpy.mockImplementation(async (_path, config) => {
        const page = config?.params?.page ?? 1;
        return {
          data: {
            result: {
              data: [
                makeReview({
                  id: `rev-p${page}`,
                  delivery: {
                    id: `del-other-${page}`,
                    pickupName: 'Other',
                    createdAt: '2026-12-10T08:00:00.000Z',
                  },
                }),
              ],
              pagination: {
                currentPage: page,
                nextPage: page + 1,
                totalItems: 600,
              },
            },
          },
        };
      });

      const { result } = renderHook(() => useReviewOf('del-missing'), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toBeNull();
      expect(clientGetSpy).toHaveBeenCalledTimes(5);
      expect(clientGetSpy.mock.calls.map(c => c[1]?.params)).toEqual([
        { page: 1, perPage: 100 },
        { page: 2, perPage: 100 },
        { page: 3, perPage: 100 },
        { page: 4, perPage: 100 },
        { page: 5, perPage: 100 },
      ]);
    });

    it('refetches when reviewRequests is invalidated after withdrawing a request', async () => {
      const openReq = makeReview({ id: 'rev-to-withdraw' });
      clientGetSpy
        .mockResolvedValueOnce({
          data: {
            result: {
              data: [openReq],
              pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
            },
          },
        })
        .mockResolvedValueOnce({
          data: {
            result: {
              data: [{ ...openReq, status: 'WITHDRAWN' }],
              pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
            },
          },
        });
      const withdrawSpy = jest
        .spyOn(services.reviewService, 'withdrawReviewRequest')
        .mockResolvedValueOnce({ ...openReq, status: 'WITHDRAWN' } as any);

      const wrapper = createWrapper();
      const { result, unmount } = renderHook(
        () => ({
          open: useReviewOf('del-target'),
          withdraw: useWithdrawReviewRequest(),
        }),
        { wrapper },
      );

      await waitFor(() => expect(result.current.open.data).toEqual(openReq));

      act(() => {
        result.current.withdraw.confirmWithdraw('rev-to-withdraw');
      });
      const buttons = dialogSpy.mock.calls[0][0].buttons;
      act(() => {
        buttons[0].onPress();
      });

      await waitFor(() => {
        expect(result.current.open.data).toBeNull();
        expect(result.current.withdraw.isPending).toBe(false);
      });
      expect(withdrawSpy).toHaveBeenCalledWith('rev-to-withdraw');
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
      unmount();
      withdrawSpy.mockRestore();
    });

    // Leaves `retry` unset on the QueryClient so useReviewOf's own `retry: 1` decides the retry
    // count (instead of the test client overriding it). `retryDelay: 0` keeps the test fast.
    const createDefaultRetryWrapper = () => {
      queryClient = new QueryClient({
        defaultOptions: {
          queries: { retryDelay: 0, gcTime: Infinity },
          mutations: { retry: false, gcTime: Infinity },
        },
      });
      return ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
    };

    // Spec 0090 (AC-18): the job page shows an answered request too.
    it('returns an answered request about this delivery, never a withdrawn one', async () => {
      const answered = makeReview({ id: 'rev-answered', status: 'ANSWERED' });
      clientGetSpy.mockResolvedValue({
        data: {
          result: {
            data: [
              makeReview({ id: 'rev-withdrawn', status: 'WITHDRAWN' }),
              answered,
            ],
            pagination: { currentPage: 1, nextPage: null, totalItems: 2 },
          },
        },
      });

      const { result, unmount } = renderHook(() => useReviewOf('del-target'), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toEqual(answered);
      unmount();
    });

    it('reports an error and leaves data undefined when GET review-requests fails', async () => {
      clientGetSpy.mockRejectedValue(new Error('No connection'));

      const { result } = renderHook(() => useReviewOf('del-target'), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.data).toBeUndefined();
    });

    it('retries a failed first read exactly once (2 calls, not 4) using its own retry: 1 setting', async () => {
      clientGetSpy.mockRejectedValue(new Error('No connection'));

      const { result, unmount } = renderHook(() => useReviewOf('del-target'), {
        wrapper: createDefaultRetryWrapper(),
      });

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.data).toBeUndefined();
      // One initial try plus one retry, not React Query's default 4 tries.
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
      expect(clientGetSpy).toHaveBeenNthCalledWith(1, 'review-requests', {
        params: { page: 1, perPage: 100 },
      });
      expect(clientGetSpy).toHaveBeenNthCalledWith(2, 'review-requests', {
        params: { page: 1, perPage: 100 },
      });
      unmount();
    });

    it('recovers on the single retry when the first read fails and the retry succeeds', async () => {
      const target = makeReview({ id: 'rev-recovered' });
      clientGetSpy
        .mockRejectedValueOnce(new Error('Transient network blip'))
        .mockResolvedValueOnce({
          data: {
            result: {
              data: [target],
              pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
            },
          },
        });

      const { result, unmount } = renderHook(() => useReviewOf('del-target'), {
        wrapper: createDefaultRetryWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(result.current.data).toEqual(target);
      expect(clientGetSpy).toHaveBeenCalledTimes(2);
      unmount();
    });

    it('keeps withdraw isPending true after the server accepts withdraw until the open-review reread resolves', async () => {
      const openReq = makeReview({ id: 'rev-pending-reread' });
      let resolveReread!: (value: any) => void;
      const rereadPromise = new Promise(resolve => {
        resolveReread = resolve;
      });

      clientGetSpy
        .mockResolvedValueOnce({
          data: {
            result: {
              data: [openReq],
              pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
            },
          },
        })
        .mockReturnValueOnce(rereadPromise);

      const withdrawSpy = jest
        .spyOn(services.reviewService, 'withdrawReviewRequest')
        .mockResolvedValueOnce({ ...openReq, status: 'WITHDRAWN' } as any);

      const wrapper = createWrapper();
      const { result, unmount } = renderHook(
        () => ({
          open: useReviewOf('del-target'),
          withdraw: useWithdrawReviewRequest(),
        }),
        { wrapper },
      );

      await waitFor(() => expect(result.current.open.data).toEqual(openReq));
      expect(result.current.withdraw.isPending).toBe(false);

      act(() => {
        result.current.withdraw.confirmWithdraw('rev-pending-reread');
      });
      const buttons = dialogSpy.mock.calls[0][0].buttons;
      act(() => {
        buttons[0].onPress();
      });

      // Wait until the withdraw resolved, onSettled started the reread (2nd GET), and React Query's
      // setTimeout(0) notify batch has flushed so any non-awaited onSettled would have cleared isPending.
      await waitFor(() => expect(clientGetSpy).toHaveBeenCalledTimes(2));
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
      });
      expect(withdrawSpy).toHaveBeenCalledTimes(1);
      expect(result.current.withdraw.isPending).toBe(true);

      // Once the reread resolves with the withdrawn request, isPending clears and open becomes null.
      await act(async () => {
        resolveReread({
          data: {
            result: {
              data: [{ ...openReq, status: 'WITHDRAWN' }],
              pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
            },
          },
        });
        await new Promise(resolve => setTimeout(resolve, 20));
      });

      await waitFor(() => {
        expect(result.current.withdraw.isPending).toBe(false);
        expect(result.current.open.data).toBeNull();
      });
      unmount();
      withdrawSpy.mockRestore();
    });

    it('keeps withdraw isPending true after a failed withdraw until the open-review reread resolves', async () => {
      const openReq = makeReview({ id: 'rev-fail-reread' });
      let resolveReread!: (value: any) => void;
      const rereadPromise = new Promise(resolve => {
        resolveReread = resolve;
      });

      clientGetSpy
        .mockResolvedValueOnce({
          data: {
            result: {
              data: [openReq],
              pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
            },
          },
        })
        .mockReturnValueOnce(rereadPromise);

      const withdrawSpy = jest
        .spyOn(services.reviewService, 'withdrawReviewRequest')
        .mockRejectedValueOnce(new Error('Network Error'));

      const wrapper = createWrapper();
      const { result, unmount } = renderHook(
        () => ({
          open: useReviewOf('del-target'),
          withdraw: useWithdrawReviewRequest(),
        }),
        { wrapper },
      );

      await waitFor(() => expect(result.current.open.data).toEqual(openReq));

      act(() => {
        result.current.withdraw.confirmWithdraw('rev-fail-reread');
      });
      const buttons = dialogSpy.mock.calls[0][0].buttons;
      act(() => {
        buttons[0].onPress();
      });

      await waitFor(() => expect(clientGetSpy).toHaveBeenCalledTimes(2));
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
      });
      expect(result.current.withdraw.isPending).toBe(true);

      await act(async () => {
        resolveReread({
          data: {
            result: {
              data: [openReq],
              pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
            },
          },
        });
        await new Promise(resolve => setTimeout(resolve, 20));
      });

      await waitFor(() => {
        expect(result.current.withdraw.isPending).toBe(false);
        expect(result.current.open.data).toEqual(openReq);
      });
      unmount();
      withdrawSpy.mockRestore();
    });
  });

  describe('useSettingChanges (AC-13)', () => {
    it('loads paged changes from reviewService and fetchNextPage works', async () => {
      const page1 = {
        data: [{ at: '2026-11-19T00:00:00Z', label: 'Wait pay' }],
        pagination: { currentPage: 1, nextPage: 2, totalItems: 2 },
      };
      const page2 = {
        data: [{ at: '2026-11-18T00:00:00Z', label: 'Base fee' }],
        pagination: { currentPage: 2, nextPage: null, totalItems: 2 },
      };

      const getChangesSpy = jest
        .spyOn(services.reviewService, 'getSettingChanges')
        .mockResolvedValueOnce(page1 as any)
        .mockResolvedValueOnce(page2 as any);

      const { result } = renderHook(() => useSettingChanges(), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      // Row 137: the page number and the language on show (English under Jest).
      expect(getChangesSpy).toHaveBeenCalledWith(1, 'en');
      expect(result.current.hasNextPage).toBe(true);

      await act(async () => {
        await result.current.fetchNextPage();
      });

      await waitFor(() => {
        expect(getChangesSpy).toHaveBeenCalledWith(2, 'en');
        expect(result.current.data?.pages).toHaveLength(2);
      });
    });

    // Row 137: "What changed" in the app's language, like the page above it.
    describe('the app language (row 137)', () => {
      afterEach(async () => {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      });

      const onePage = (label: string) => ({
        data: [{ at: '2026-11-19T00:00:00Z', label }],
        pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
      });

      it('switching the language fetches the changes again in that language, under its own key', async () => {
        const spy = jest
          .spyOn(services.reviewService, 'getSettingChanges')
          .mockImplementation(async (_page, language) =>
            language === 'el'
              ? (onePage('Βασική αμοιβή') as any)
              : (onePage('Base fee') as any),
          );

        const { result, rerender } = renderHook(() => useSettingChanges(), {
          wrapper: createWrapper(),
        });
        await waitFor(() =>
          expect(result.current.data?.pages[0]).toEqual(onePage('Base fee')),
        );
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenLastCalledWith(1, 'en');

        await act(async () => {
          await i18n.changeLanguage('el');
        });
        rerender({});

        await waitFor(() =>
          expect(result.current.data?.pages[0]).toEqual(
            onePage('Βασική αμοιβή'),
          ),
        );
        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy).toHaveBeenLastCalledWith(1, 'el');
        const keys = queryClient
          .getQueryCache()
          .getAll()
          .map(query => query.queryKey);
        expect(keys).toEqual(
          expect.arrayContaining([
            [QueryKeys.settingChanges, 'en'],
            [QueryKeys.settingChanges, 'el'],
          ]),
        );
      });
    });
  });

  describe('useSendReviewRequest (AC-1, AC-2)', () => {
    it('calls sendReviewRequest and invalidates reviewRequests on success', async () => {
      const created = { id: 'rev-new', topic: 'PAY', note: 'Test' } as any;
      const sendSpy = jest
        .spyOn(services.reviewService, 'sendReviewRequest')
        .mockResolvedValueOnce(created);

      const wrapper = createWrapper();
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      const { result } = renderHook(
        () => useSendReviewRequest(tellSent, tellFailure),
        { wrapper },
      );

      await act(async () => {
        await result.current.mutateAsync({
          topic: 'PAY',
          note: 'Please review pay',
          deliveryId: 'del-1',
        });
      });

      expect(sendSpy).toHaveBeenCalledWith({
        topic: 'PAY',
        note: 'Please review pay',
        deliveryId: 'del-1',
      });
      expect(tellSent).toHaveBeenCalledWith({
        title: i18n.t('translations:review_sent_title'),
        line: undefined,
      });
      expect(tellFailure).not.toHaveBeenCalled();
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.reviewRequests],
      });
    });

    it('shows Alert with app sentence (review_send_already_open) on 409 instead of server id', async () => {
      const axios409Error = new axios.AxiosError(
        'Request failed with status code 409',
        '409',
        undefined,
        undefined,
        {
          status: 409,
          data: {
            result: [
              {
                message:
                  'A review request is already open for this delivery (rev-open-1)',
              },
            ],
          },
        } as any,
      );

      jest
        .spyOn(services.reviewService, 'sendReviewRequest')
        .mockRejectedValueOnce(axios409Error);

      const wrapper = createWrapper();
      const { result } = renderHook(
        () => useSendReviewRequest(tellSent, tellFailure),
        { wrapper },
      );

      await act(async () => {
        result.current.mutate({
          topic: 'PAY',
          note: 'Duplicate note',
          deliveryId: 'del-1',
        });
      });

      await waitFor(() => {
        // Spec 0091 (AC-12): a blue box (calm), not a failure in red.
        expect(tellFailure).toHaveBeenCalledWith({
          title: i18n.t('translations:review_already_open'),
          line: i18n.t('translations:review_send_already_open'),
          calm: true,
        });
      });
    });

    it('shows Alert with server sentence on any other refusal (e.g. 404)', async () => {
      const axios404Error = new axios.AxiosError(
        'Request failed with status code 404',
        '404',
        undefined,
        undefined,
        {
          status: 404,
          data: {
            result: [
              {
                message: 'Delivery del-999 not found or never offered to you',
              },
            ],
          },
        } as any,
      );

      jest
        .spyOn(services.reviewService, 'sendReviewRequest')
        .mockRejectedValueOnce(axios404Error);

      const wrapper = createWrapper();
      const { result } = renderHook(
        () => useSendReviewRequest(tellSent, tellFailure),
        { wrapper },
      );

      await act(async () => {
        result.current.mutate({
          topic: 'PAY',
          note: 'Note for unknown delivery',
          deliveryId: 'del-999',
        });
      });

      await waitFor(() => {
        expect(tellFailure).toHaveBeenCalledWith({
          title: i18n.t('translations:review_send_failed_title'),
          line: 'Delivery del-999 not found or never offered to you',
        });
      });
    });

    it('shows no connection Alert when offline (network error without response)', async () => {
      const networkError = new axios.AxiosError(
        'Network Error',
        'ERR_NETWORK',
        undefined,
        undefined,
        undefined, // response is undefined
      );

      jest
        .spyOn(services.reviewService, 'sendReviewRequest')
        .mockRejectedValueOnce(networkError);

      const wrapper = createWrapper();
      const { result } = renderHook(
        () => useSendReviewRequest(tellSent, tellFailure),
        { wrapper },
      );

      await act(async () => {
        result.current.mutate({
          topic: 'PAY',
          note: 'Offline note',
        });
      });

      await waitFor(() => {
        expect(tellFailure).toHaveBeenCalledWith({
          title: i18n.t('translations:review_send_failed_title'),
          line: i18n.t('translations:review_send_no_connection'),
        });
      });
    });

    // Spec 0091 (AC-12): the sent page says by when a representative answers.
    it('says by when a person answers, from the server due date', async () => {
      const dueAt = '2026-11-26T12:00:00.000Z';
      jest
        .spyOn(services.reviewService, 'sendReviewRequest')
        .mockResolvedValueOnce({ id: 'rev-due', dueAt } as any);
      const wrapper = createWrapper();
      const { result } = renderHook(
        () => useSendReviewRequest(tellSent, tellFailure),
        { wrapper },
      );

      await act(async () => {
        await result.current.mutateAsync({ topic: 'PAY', note: 'x' });
      });

      expect(tellSent).toHaveBeenCalledWith({
        title: i18n.t('translations:review_sent_title'),
        line: i18n.t('translations:review_due', {
          when: coopDayAndClock(Date.parse(dueAt)),
        }),
      });
    });
  });

  describe('useHasNewReviewAnswer (spec 0089, AC-16)', () => {
    const run = async (requests: unknown[], seen: string[]) => {
      jest.spyOn(reviewSeen, 'useReviewSeen').mockReturnValue(seen);
      const get = jest
        .spyOn(services.reviewService, 'getReviewRequests')
        .mockResolvedValue({ data: requests, pagination: {} } as any);
      const wrapper = createWrapper();
      const view = renderHook(() => useHasNewReviewAnswer(), { wrapper });
      await waitFor(() => expect(get).toHaveBeenCalled());
      await act(async () => {});
      return view;
    };

    it('is true for an answered request this phone has not shown', async () => {
      const view = await run([{ id: 'a', status: 'ANSWERED' }], []);
      await waitFor(() => expect(view.result.current).toBe(true));
    });

    it('is false once it was shown', async () => {
      const view = await run([{ id: 'a', status: 'ANSWERED' }], ['a']);
      expect(view.result.current).toBe(false);
    });

    it('is false for open and withdrawn requests', async () => {
      const view = await run(
        [
          { id: 'a', status: 'OPEN' },
          { id: 'b', status: 'WITHDRAWN' },
        ],
        [],
      );
      expect(view.result.current).toBe(false);
    });
  });

  describe('useWithdrawReviewRequest (AC-8)', () => {
    it('confirmWithdraw prompts user with Keep and Confirm; Confirm triggers withdrawal mutation', async () => {
      const withdrawSpy = jest
        .spyOn(services.reviewService, 'withdrawReviewRequest')
        .mockResolvedValueOnce({ id: 'rev-1', status: 'WITHDRAWN' } as any);

      const wrapper = createWrapper();
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      const { result } = renderHook(() => useWithdrawReviewRequest(), {
        wrapper,
      });

      // User initiates withdraw
      act(() => {
        result.current.confirmWithdraw('rev-1');
      });

      // Spec 0089 (AC-21): the app's own question box, not Alert.alert.
      expect(alertSpy).not.toHaveBeenCalled();
      expect(dialogSpy).toHaveBeenCalledWith({
        title: i18n.t('translations:review_withdraw_title'),
        body: i18n.t('translations:review_withdraw_body'),
        buttons: [
          {
            text: i18n.t('translations:review_withdraw_confirm'),
            onPress: expect.any(Function),
          },
          {
            text: i18n.t('translations:review_withdraw_keep'),
            tone: 'cancel',
          },
        ],
      });
      expect(withdrawSpy).not.toHaveBeenCalled();

      const alertButtons = dialogSpy.mock.calls[0][0].buttons;
      // Press confirm button
      await act(async () => {
        await alertButtons![0].onPress!();
      });

      expect(withdrawSpy).toHaveBeenCalledWith('rev-1');
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.reviewRequests],
      });
    });

    it('shows a box with the server error if withdrawal fails (e.g. 409 already closed)', async () => {
      const axios409Error = new axios.AxiosError(
        'Request failed with status code 409',
        '409',
        undefined,
        undefined,
        {
          status: 409,
          data: {
            result: [{ message: 'This request is no longer open.' }],
          },
        } as any,
      );

      jest
        .spyOn(services.reviewService, 'withdrawReviewRequest')
        .mockRejectedValueOnce(axios409Error);

      const wrapper = createWrapper();
      const { result } = renderHook(() => useWithdrawReviewRequest(), {
        wrapper,
      });

      act(() => {
        result.current.confirmWithdraw('rev-1');
      });

      const alertButtons = dialogSpy.mock.calls[0][0].buttons;
      await act(async () => {
        await alertButtons![0].onPress!();
      });

      await waitFor(() => {
        expect(dialogSpy).toHaveBeenCalledWith({
          title: i18n.t('translations:review_withdraw_failed_title'),
          body: 'This request is no longer open.',
        });
      });
    });
  });
});
