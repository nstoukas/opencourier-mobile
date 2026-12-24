import * as dialog from '@app/services/dialog';
import React from 'react';

import { renderHook, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { services } from '@app/services/service';
import { dropWaitingSteps } from '@app/services/jobStepOutbox';
import { dropHeldArrival } from '@app/services/heldArrivals';
import {
  isHandBackInFlight,
  endHandBack,
} from '@app/services/handBackInFlight';
import { Order } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import { QueryKeys } from '@app/utilities/queryKeys';
import { useHandBack, useHandBackCountdown } from './useHandBack';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';

jest.mock('@app/services/jobStepOutbox', () => ({
  dropWaitingSteps: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@app/services/heldArrivals', () => ({
  dropHeldArrival: jest.fn().mockResolvedValue(undefined),
}));

describe('useHandBack & useHandBackCountdown (spec 0020, AC-9)', () => {
  let queryClient: QueryClient;
  let alertSpy: jest.Mock;
  let handBackSpy: jest.SpyInstance;
  let getInProgressOrdersSpy: jest.SpyInstance;

  const mockOrder: Order = {
    id: 'del-handback-123',
    status: OrderStatus.accepted,
    dropoffName: 'Customer Test',
  } as Order;

  const createWrapper = () => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      },
    });
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    endHandBack(mockOrder.id);
    alertSpy = jest.fn();
    jest
      .spyOn(dialog, 'showDialog')
      .mockImplementation(shown =>
        shown.buttons
          ? alertSpy(shown.title, shown.body, shown.buttons)
          : alertSpy(shown.title, shown.body),
      );
    handBackSpy = jest
      .spyOn(services.orderService, 'handBack')
      .mockResolvedValue({ status: 'ASSIGNING_COURIER' });
    // Prevent any unmocked re-read of jobs from attempting a real HTTP request.
    getInProgressOrdersSpy = jest
      .spyOn(services.orderService, 'getInProgressOrders')
      .mockResolvedValue([]);
  });

  afterEach(() => {
    jest.mocked(dialog.showDialog).mockRestore();
    handBackSpy.mockRestore();
    getInProgressOrdersSpy.mockRestore();
  });

  describe('useHandBackCountdown', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('counts down whole seconds each second and stops at 0', () => {
      const now = 100_000;
      jest.setSystemTime(now);

      const untilOnPhone = now + 3000; // 3 seconds
      const { result } = renderHook(() => useHandBackCountdown(untilOnPhone));

      expect(result.current).toBe(3);

      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current).toBe(2);

      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current).toBe(1);

      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(result.current).toBe(0);

      // Past 0 stays 0
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(result.current).toBe(0);
    });

    it('returns 0 immediately when untilOnPhone is null or in the past', () => {
      const { result: nullResult } = renderHook(() =>
        useHandBackCountdown(null),
      );
      expect(nullResult.current).toBe(0);

      const { result: pastResult } = renderHook(() =>
        useHandBackCountdown(Date.now() - 5000),
      );
      expect(pastResult.current).toBe(0);
    });
  });

  describe('useHandBack workflow', () => {
    it('nothing is sent until the confirm "Give it back" is pressed; cancel does nothing', () => {
      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper: createWrapper(),
      });

      // Tap Hand back button
      act(() => {
        result.current.handBack(mockOrder);
      });

      // Asks confirmation
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith(
        'Give this order back?',
        'It goes to another rider. No cost to you.',
        expect.arrayContaining([
          expect.objectContaining({ text: 'Keep it', tone: 'cancel' }),
          expect.objectContaining({ text: 'Give it back' }),
        ]),
      );

      // Nothing sent yet
      expect(handBackSpy).not.toHaveBeenCalled();

      // Tap Keep it (cancel)
      const buttons = alertSpy.mock.calls[0][2];
      const cancelButton = buttons.find((b: any) => b.text === 'Keep it');
      if (cancelButton?.onPress) {
        act(() => {
          cancelButton.onPress();
        });
      }

      expect(handBackSpy).not.toHaveBeenCalled();
    });

    // Row 362: with two orders carried together the question says which one it is about.
    it('with a name, the question carries it and only that order is sent', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [{ id: 'del-other' } as Order, mockOrder],
      );
      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      act(() => {
        result.current.handBack(mockOrder, 'Iasonos 50');
      });
      const [title, body, buttons] = alertSpy.mock.calls[0];
      expect(title).toBe('Give this order back?');
      expect(body).toBe(
        'Iasonos 50\nIt goes to another rider. No cost to you.',
      );
      expect(handBackSpy).not.toHaveBeenCalled();

      await act(async () => {
        await buttons.find((b: any) => b.text === 'Give it back').onPress();
      });
      expect(handBackSpy.mock.calls).toEqual([[mockOrder.id]]);
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([{ id: 'del-other' }]);
    });

    it('on success: calls handBack, dropWaitingSteps, removes job from cache, invalidates queries', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder, { id: 'del-other' } as Order],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      act(() => {
        result.current.handBack(mockOrder);
      });

      const buttons = alertSpy.mock.calls[0][2];
      const confirmButton = buttons.find((b: any) => b.text === 'Give it back');

      await act(async () => {
        await confirmButton.onPress();
      });

      // 1. handBack called
      expect(handBackSpy).toHaveBeenCalledWith('del-handback-123');

      // 2. dropWaitingSteps and dropHeldArrival called for this courier and delivery
      expect(dropWaitingSteps).toHaveBeenCalledWith(
        'courier-1',
        'del-handback-123',
      );
      expect(dropHeldArrival).toHaveBeenCalledWith(
        'courier-1',
        'del-handback-123',
      );

      // 3. Removed from inProgressOrders cache immediately
      const cachedJobs = queryClient.getQueryData<Order[]>([
        QueryKeys.inProgressOrders,
      ]);
      expect(cachedJobs).toEqual([{ id: 'del-other' }]);

      // 4. Invalidates newOrders and inProgressOrders
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });
    });

    it('on 409 refusal: shows server sentence and invalidates jobs', async () => {
      const wrapper = createWrapper();
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      const error409 = new AxiosError('Conflict');
      error409.response = {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: {} as any,
        data: {
          error: true,
          result: [
            {
              message:
                'You are at the restaurant. Report an issue or call dispatch to give this order back.',
            },
          ],
        },
      };

      handBackSpy.mockRejectedValueOnce(error409);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      act(() => {
        result.current.handBack(mockOrder);
      });

      const confirmButton = alertSpy.mock.calls[0][2].find(
        (b: any) => b.text === 'Give it back',
      );

      await act(async () => {
        await confirmButton.onPress();
      });

      // Shows server's sentence
      expect(alertSpy).toHaveBeenCalledWith(
        undefined,
        'You are at the restaurant. Report an issue or call dispatch to give this order back.',
      );

      // Still invalidates inProgressOrders so server has the last word
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });
    });

    it('on 404: shows "This order is no longer yours. Check your jobs."', async () => {
      const wrapper = createWrapper();

      const error404 = new AxiosError('Not Found');
      error404.response = {
        status: 404,
        statusText: 'Not Found',
        headers: {},
        config: {} as any,
        data: { error: true, message: 'Delivery not found' },
      };

      handBackSpy.mockRejectedValueOnce(error404);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      act(() => {
        result.current.handBack(mockOrder);
      });

      const confirmButton = alertSpy.mock.calls[0][2].find(
        (b: any) => b.text === 'Give it back',
      );

      await act(async () => {
        await confirmButton.onPress();
      });

      expect(alertSpy).toHaveBeenCalledWith(
        undefined,
        'This order is no longer yours. Check your jobs.',
      );
    });

    it('on network failure (no response): shows no connection sentence', async () => {
      const wrapper = createWrapper();
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      const networkError = new AxiosError('Network Error');
      // No response object
      handBackSpy.mockRejectedValueOnce(networkError);
      // Re-reading jobs shows the order is still assigned to this rider (did not land).
      getInProgressOrdersSpy.mockResolvedValueOnce([mockOrder]);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      act(() => {
        result.current.handBack(mockOrder);
      });

      const confirmButton = alertSpy.mock.calls[0][2].find(
        (b: any) => b.text === 'Give it back',
      );

      await act(async () => {
        confirmButton.onPress();
      });

      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({
          queryKey: [QueryKeys.inProgressOrders],
        });
      });

      expect(alertSpy).toHaveBeenCalledWith(
        undefined,
        'No connection. Try again when you have signal.',
      );
    });

    it('ignores second send while one is already in flight', async () => {
      const wrapper = createWrapper();
      let resolveHandBack: (val: any) => void;
      const deferredHandBack = new Promise(resolve => {
        resolveHandBack = resolve;
      });
      handBackSpy.mockReturnValueOnce(deferredHandBack);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      // First hand back confirm
      act(() => {
        result.current.handBack(mockOrder);
      });
      const confirmButton1 = alertSpy.mock.calls[0][2].find(
        (b: any) => b.text === 'Give it back',
      );

      act(() => {
        confirmButton1.onPress();
      });

      expect(handBackSpy).toHaveBeenCalledTimes(1);
      expect(result.current.handingBackId).toBe('del-handback-123');

      // Second tap while first is in flight
      act(() => {
        result.current.handBack(mockOrder);
      });

      // No second confirm dialog while handingBackId is set
      expect(alertSpy).toHaveBeenCalledTimes(1);

      // Now resolve the in-flight request
      await act(async () => {
        resolveHandBack!({ status: 'ASSIGNING_COURIER' });
        await Promise.resolve();
      });

      expect(handBackSpy).toHaveBeenCalledTimes(1);
      expect(result.current.handingBackId).toBeNull();
    });

    it('marks delivery in flight during request and clears it after success, dropping held arrival before flag is cleared (AC-12)', async () => {
      const wrapper = createWrapper();
      let wasInFlightDuringRequest = false;
      let wasInFlightWhenHoldDropped = false;

      (dropHeldArrival as jest.Mock).mockImplementation(async () => {
        wasInFlightWhenHoldDropped = isHandBackInFlight(mockOrder.id);
      });

      handBackSpy.mockImplementation(async () => {
        wasInFlightDuringRequest = isHandBackInFlight(mockOrder.id);
        return { status: 'ASSIGNING_COURIER' };
      });

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      act(() => {
        result.current.handBack(mockOrder);
      });

      const confirmButton = alertSpy.mock.calls[0][2].find(
        (b: any) => b.text === 'Give it back',
      );

      await act(async () => {
        await confirmButton.onPress();
      });

      // Flag was set during request
      expect(wasInFlightDuringRequest).toBe(true);
      // dropHeldArrival was called for this courier and order
      expect(dropHeldArrival).toHaveBeenCalledWith('courier-1', mockOrder.id);
      // dropHeldArrival happened while flag was still in flight (ordering check)
      expect(wasInFlightWhenHoldDropped).toBe(true);
      // Flag cleared in finally after success
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('clears in-flight flag on failure and does NOT drop held arrival (AC-12)', async () => {
      const wrapper = createWrapper();
      let wasInFlightDuringRequest = false;

      handBackSpy.mockImplementation(async () => {
        wasInFlightDuringRequest = isHandBackInFlight(mockOrder.id);
        throw new Error('Server error');
      });

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      act(() => {
        result.current.handBack(mockOrder);
      });

      const confirmButton = alertSpy.mock.calls[0][2].find(
        (b: any) => b.text === 'Give it back',
      );

      await act(async () => {
        await confirmButton.onPress();
      });

      // Flag was set during request
      expect(wasInFlightDuringRequest).toBe(true);
      // Flag cleared in finally despite failure
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
      // Hold is NOT dropped on failure
      expect(dropHeldArrival).not.toHaveBeenCalled();
    });
  });

  describe('after no answer (scope row 208)', () => {
    // Helper that triggers Hand back, taps confirm, and waits until the final
    // inProgressOrders invalidation completes so no async work leaks out.
    const triggerHandBackAndWait = async (
      result: { current: ReturnType<typeof useHandBack> },
      invalidateSpy: jest.SpyInstance,
      order: Order = mockOrder,
    ) => {
      act(() => {
        result.current.handBack(order);
      });
      const confirmButton = alertSpy.mock.calls[0][2].find(
        (b: any) => b.text === i18n.t('translations:hand_back_confirm'),
      );
      await act(async () => {
        confirmButton.onPress();
      });
      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({
          queryKey: [QueryKeys.inProgressOrders],
        });
      });
    };

    it('on timeout when the job is no longer in progress (LANDED): finishes silently like a yes and shows no alert', async () => {
      const wrapper = createWrapper();
      const otherJob: Order = {
        id: 'del-other',
        status: OrderStatus.dispatched,
      } as Order;
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder, otherJob],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      let wasInFlightWhenHoldDropped = false;
      (dropHeldArrival as jest.Mock).mockImplementationOnce(async () => {
        wasInFlightWhenHoldDropped = isHandBackInFlight(mockOrder.id);
      });

      const timeoutError = new AxiosError(
        'timeout of 10000ms exceeded',
        'ECONNABORTED',
      );
      handBackSpy.mockRejectedValueOnce(timeoutError);
      // Only another job remains, so the hand back landed on the server.
      getInProgressOrdersSpy.mockResolvedValueOnce([otherJob]);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      // Re-read the rider's jobs once after getting no answer.
      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);

      // Only the initial confirmation dialog was shown; no failure alert.
      expect(alertSpy).toHaveBeenCalledTimes(1);

      // Drops both waiting steps and held arrival (while still marked in flight).
      expect(dropWaitingSteps).toHaveBeenCalledWith('courier-1', mockOrder.id);
      expect(dropHeldArrival).toHaveBeenCalledWith('courier-1', mockOrder.id);
      expect(wasInFlightWhenHoldDropped).toBe(true);

      // Removes the job from inProgressOrders cache immediately while keeping other jobs.
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([otherJob]);

      // Invalidates newOrders and inProgressOrders.
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });

      // Clears busy indicator and in-flight flag.
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('on network error when the job list comes back empty (LANDED): finishes silently and drops steps and held arrival', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      handBackSpy.mockRejectedValueOnce(new AxiosError('Network Error'));
      getInProgressOrdersSpy.mockResolvedValueOnce([]);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(dropWaitingSteps).toHaveBeenCalledWith('courier-1', mockOrder.id);
      expect(dropHeldArrival).toHaveBeenCalledWith('courier-1', mockOrder.id);
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([]);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('on timeout when the job is still the rider own (NOT_LANDED): alerts no connection and keeps the job', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      const timeoutError = new AxiosError(
        'timeout of 10000ms exceeded',
        'ECONNABORTED',
      );
      handBackSpy.mockRejectedValueOnce(timeoutError);
      getInProgressOrdersSpy.mockResolvedValueOnce([mockOrder]);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(2);
      expect(alertSpy).toHaveBeenLastCalledWith(
        undefined,
        'No connection. Try again when you have signal.',
      );

      // Step did not land: keep waiting steps, held arrival, and cached job; do not refresh newOrders.
      expect(dropWaitingSteps).not.toHaveBeenCalled();
      expect(dropHeldArrival).not.toHaveBeenCalled();
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([mockOrder]);
      expect(invalidateSpy).not.toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('on no answer when re-reading jobs also fails (UNKNOWN): alerts non-failure message and keeps the job', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      handBackSpy.mockRejectedValueOnce(
        new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED'),
      );
      getInProgressOrdersSpy.mockRejectedValueOnce(
        new AxiosError('Network Error'),
      );

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(2);
      expect(alertSpy).toHaveBeenLastCalledWith(
        undefined,
        'No connection. Check your jobs when you have signal.',
      );
      // Never shows a failure sentence when the outcome is unknown.
      expect(alertSpy).not.toHaveBeenCalledWith(
        undefined,
        i18n.t('translations:hand_back_no_connection'),
      );
      expect(alertSpy).not.toHaveBeenCalledWith(
        undefined,
        i18n.t('translations:hand_back_failed'),
      );

      expect(dropWaitingSteps).not.toHaveBeenCalled();
      expect(dropHeldArrival).not.toHaveBeenCalled();
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([mockOrder]);
      expect(invalidateSpy).not.toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('shows the Greek no_answer_unknown sentence when re-reading jobs fails in Greek', async () => {
      await i18n.changeLanguage('el');
      let unmountHook: (() => void) | undefined;
      try {
        const wrapper = createWrapper();
        queryClient.setQueryData<Order[]>(
          [QueryKeys.inProgressOrders],
          [mockOrder],
        );
        const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

        handBackSpy.mockRejectedValueOnce(new AxiosError('Network Error'));
        getInProgressOrdersSpy.mockRejectedValueOnce(
          new Error('Still offline'),
        );

        const { result, unmount } = renderHook(() => useHandBack('courier-1'), {
          wrapper,
        });
        unmountHook = unmount;

        await triggerHandBackAndWait(result, invalidateSpy);

        expect(alertSpy).toHaveBeenLastCalledWith(
          undefined,
          'Δεν υπάρχει σύνδεση. Ελέγξτε τις παραγγελίες σας όταν έχετε σήμα.',
        );
      } finally {
        unmountHook?.();
        await i18n.changeLanguage('en');
      }
    });

    it('makes no extra read of jobs on answered refusals (404, 409, 500) or non-Axios errors', async () => {
      const error404 = new AxiosError('Not Found');
      error404.response = {
        status: 404,
        statusText: 'Not Found',
        headers: {},
        config: {} as any,
        data: { error: true },
      };

      const error409 = new AxiosError('Conflict');
      error409.response = {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: {} as any,
        data: {
          error: true,
          result: [{ message: 'The hand back window is over.' }],
        },
      };

      const error500 = new AxiosError('Server Error');
      error500.response = {
        status: 500,
        statusText: 'Server Error',
        headers: {},
        config: {} as any,
        data: {},
      };

      const cases: Array<{ error: unknown; expectedAlert: string }> = [
        {
          error: error404,
          expectedAlert: i18n.t('translations:hand_back_not_yours'),
        },
        {
          error: error409,
          expectedAlert: 'The hand back window is over.',
        },
        {
          error: error500,
          expectedAlert: i18n.t('translations:hand_back_failed'),
        },
        {
          error: new Error('Unexpected non-axios failure'),
          expectedAlert: i18n.t('translations:hand_back_no_connection'),
        },
      ];

      for (const { error, expectedAlert } of cases) {
        jest.clearAllMocks();
        endHandBack(mockOrder.id);
        const wrapper = createWrapper();
        queryClient.setQueryData<Order[]>(
          [QueryKeys.inProgressOrders],
          [mockOrder],
        );
        const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
        handBackSpy.mockRejectedValueOnce(error);

        const { result, unmount } = renderHook(() => useHandBack('courier-1'), {
          wrapper,
        });

        await triggerHandBackAndWait(result, invalidateSpy);

        expect(getInProgressOrdersSpy).not.toHaveBeenCalled();
        expect(alertSpy).toHaveBeenLastCalledWith(undefined, expectedAlert);
        expect(dropWaitingSteps).not.toHaveBeenCalled();
        expect(dropHeldArrival).not.toHaveBeenCalled();
        expect(
          queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
        ).toEqual([mockOrder]);
        expect(result.current.handingBackId).toBeNull();
        expect(isHandBackInFlight(mockOrder.id)).toBe(false);
        unmount();
      }
    });

    // Helper to build an AxiosError with an HTTP response status from a server or proxy.
    const makeStatusError = (status: number, statusText: string) => {
      const error = new AxiosError(statusText);
      error.response = {
        status,
        statusText,
        headers: {},
        config: {} as any,
        data: {},
      };
      return error;
    };

    it('on 504 gateway timeout when the job is gone (LANDED): finishes silently like a yes', async () => {
      const wrapper = createWrapper();
      const otherJob: Order = {
        id: 'del-other',
        status: OrderStatus.dispatched,
      } as Order;
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder, otherJob],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      handBackSpy.mockRejectedValueOnce(
        makeStatusError(504, 'Gateway Timeout'),
      );
      // Only another job remains, so the hand back landed on the server.
      getInProgressOrdersSpy.mockResolvedValueOnce([otherJob]);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      // Only the confirmation dialog was shown; no failure alert.
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(dropWaitingSteps).toHaveBeenCalledWith('courier-1', mockOrder.id);
      expect(dropHeldArrival).toHaveBeenCalledWith('courier-1', mockOrder.id);
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([otherJob]);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('on 502 bad gateway when the job is still there (NOT_LANDED): reads jobs once, alerts, and keeps the job', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      handBackSpy.mockRejectedValueOnce(makeStatusError(502, 'Bad Gateway'));
      // The job is still in the rider's list, so the hand back did not land.
      getInProgressOrdersSpy.mockResolvedValueOnce([mockOrder]);

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      expect(getInProgressOrdersSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(2);
      expect(alertSpy).toHaveBeenLastCalledWith(
        undefined,
        i18n.t('translations:hand_back_failed'),
      );
      expect(dropWaitingSteps).not.toHaveBeenCalled();
      expect(dropHeldArrival).not.toHaveBeenCalled();
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([mockOrder]);
      expect(invalidateSpy).not.toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('on 503 service unavailable: makes no read of jobs, alerts, and keeps the job', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      handBackSpy.mockRejectedValueOnce(
        makeStatusError(503, 'Service Unavailable'),
      );

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      expect(getInProgressOrdersSpy).not.toHaveBeenCalled();
      expect(alertSpy).toHaveBeenCalledTimes(2);
      expect(alertSpy).toHaveBeenLastCalledWith(
        undefined,
        i18n.t('translations:hand_back_failed'),
      );
      expect(dropWaitingSteps).not.toHaveBeenCalled();
      expect(dropHeldArrival).not.toHaveBeenCalled();
      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.inProgressOrders]),
      ).toEqual([mockOrder]);
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });

    it('makes no extra read of jobs on success and clears handingBackId', async () => {
      const wrapper = createWrapper();
      queryClient.setQueryData<Order[]>(
        [QueryKeys.inProgressOrders],
        [mockOrder],
      );
      const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

      const { result } = renderHook(() => useHandBack('courier-1'), {
        wrapper,
      });

      await triggerHandBackAndWait(result, invalidateSpy);

      expect(getInProgressOrdersSpy).not.toHaveBeenCalled();
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.inProgressOrders],
      });
      expect(result.current.handingBackId).toBeNull();
      expect(isHandBackInFlight(mockOrder.id)).toBe(false);
    });
  });
});
