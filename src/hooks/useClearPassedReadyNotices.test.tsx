import React from 'react';
import {
  act,
  cleanup,
  renderHook,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import notifee from '@notifee/react-native';
import { OrderStatus } from '@app/types/enums';
import { Order } from '@app/types/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { services } from '@app/services/service';
import { addJobSteps, resetOutboxForTests } from '@app/services/jobStepOutbox';
import {
  passedPickupIds,
  useClearPassedReadyNotices,
} from './useClearPassedReadyNotices';

jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      getInProgressOrders: jest.fn(),
    },
  },
}));

const makeOrder = (id: string, status: OrderStatus): Order =>
  ({
    id,
    status,
  } as unknown as Order);

// Row 237 (item 13): a food ready notice leaves the tray once its job is shown past the restaurant
// (including while the pickup waits in the outbox) or once a previously held job is gone. A job never
// seen held is never cleared, and edited-<id> notices are never touched.
describe('useClearPassedReadyNotices (row 237, item 13)', () => {
  let queryClient: QueryClient;

  const createWrapper = () => {
    queryClient = new QueryClient({
      defaultOptions: {
        // Row 158: gcTime Infinity keeps Jest workers from lingering on GC timers.
        queries: { retry: false, gcTime: Infinity },
      },
    });
    return ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    resetOutboxForTests();
  });

  afterEach(() => {
    cleanup();
    resetOutboxForTests();
    queryClient?.clear();
  });

  describe('passedPickupIds (pure logic)', () => {
    it('returns jobs past pickup and jobs seen before that are now gone, never unseen jobs', () => {
      const before = new Set(['job-staying', 'job-gone']);
      const now = [
        { id: 'job-staying', status: OrderStatus.dispatched },
        { id: 'job-picked', status: OrderStatus.picked_up },
        {
          id: 'job-arrived-pickup',
          status: OrderStatus.courier_arrived_at_pickup_location,
        },
      ];

      expect(passedPickupIds(before, now)).toEqual(['job-picked', 'job-gone']);
    });

    it('returns empty when no jobs were seen before and current list is empty', () => {
      expect(passedPickupIds(new Set(), [])).toEqual([]);
    });
  });

  const waitForJobsLoaded = async () => {
    await waitFor(() =>
      expect(
        queryClient.getQueryState([QueryKeys.inProgressOrders])?.status,
      ).toBe('success'),
    );
  };

  describe('hook behaviour', () => {
    it('does NOT clear any ready notice for a job still before the restaurant or never seen', async () => {
      (
        services.orderService.getInProgressOrders as jest.Mock
      ).mockResolvedValue([
        makeOrder('job-1', OrderStatus.dispatched),
        makeOrder('job-2', OrderStatus.courier_arrived_at_pickup_location),
      ]);

      const wrapper = createWrapper();
      renderHook(() => useClearPassedReadyNotices('courier-1'), { wrapper });

      await waitForJobsLoaded();
      expect(notifee.cancelNotification).not.toHaveBeenCalled();
    });

    it('clears ready-<id> once when the job moves past the restaurant on the server, never touching edited-<id>', async () => {
      (
        services.orderService.getInProgressOrders as jest.Mock
      ).mockResolvedValue([makeOrder('job-1', OrderStatus.dispatched)]);

      const wrapper = createWrapper();
      renderHook(() => useClearPassedReadyNotices('courier-1'), { wrapper });

      await waitForJobsLoaded();
      expect(notifee.cancelNotification).not.toHaveBeenCalled();

      // Server status moves to PICKED_UP.
      act(() => {
        queryClient.setQueryData(
          [QueryKeys.inProgressOrders],
          [makeOrder('job-1', OrderStatus.picked_up)],
        );
      });

      await waitFor(() =>
        expect(notifee.cancelNotification).toHaveBeenCalledWith('ready-job-1'),
      );
      expect(notifee.cancelNotification).toHaveBeenCalledTimes(1);
      expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
        'edited-job-1',
      );
    });

    it('clears ready-<id> while the pickup waits in the outbox (server still DISPATCHED)', async () => {
      (
        services.orderService.getInProgressOrders as jest.Mock
      ).mockResolvedValue([makeOrder('job-outbox', OrderStatus.dispatched)]);

      const wrapper = createWrapper();
      renderHook(() => useClearPassedReadyNotices('courier-1'), { wrapper });

      await waitForJobsLoaded();
      expect(notifee.cancelNotification).not.toHaveBeenCalled();

      // Rider swipes Picked up while offline: step waits in the outbox.
      await act(async () => {
        await addJobSteps([
          {
            deliveryId: 'job-outbox',
            courierId: 'courier-1',
            step: 'picked_up',
            tappedAt: Date.now(),
            restaurantName: 'Test Grill',
          },
        ]);
      });

      await waitFor(() =>
        expect(notifee.cancelNotification).toHaveBeenCalledWith(
          'ready-job-outbox',
        ),
      );
      expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
        'edited-job-outbox',
      );
    });

    it('clears ready-<id> when a job held before is gone from the list (delivered / cancelled / taken away)', async () => {
      (
        services.orderService.getInProgressOrders as jest.Mock
      ).mockResolvedValue([
        makeOrder('job-gone', OrderStatus.courier_arrived_at_pickup_location),
      ]);

      const wrapper = createWrapper();
      renderHook(() => useClearPassedReadyNotices('courier-1'), { wrapper });

      await waitForJobsLoaded();
      expect(notifee.cancelNotification).not.toHaveBeenCalled();

      // Job disappears from in-progress list.
      act(() => {
        queryClient.setQueryData([QueryKeys.inProgressOrders], []);
      });

      await waitFor(() =>
        expect(notifee.cancelNotification).toHaveBeenCalledWith(
          'ready-job-gone',
        ),
      );
      expect(notifee.cancelNotification).toHaveBeenCalledTimes(1);
      expect(notifee.cancelNotification).not.toHaveBeenCalledWith(
        'edited-job-gone',
      );
    });

    it('does NOT clear any notice when the initial list is empty (a job never seen held)', async () => {
      (
        services.orderService.getInProgressOrders as jest.Mock
      ).mockResolvedValue([]);

      const wrapper = createWrapper();
      renderHook(() => useClearPassedReadyNotices('courier-1'), { wrapper });

      await waitForJobsLoaded();
      expect(notifee.cancelNotification).not.toHaveBeenCalled();
    });

    it('a job handed back and taken again before the restaurant can be cleared again on the next pickup', async () => {
      (
        services.orderService.getInProgressOrders as jest.Mock
      ).mockResolvedValue([makeOrder('job-retry', OrderStatus.dispatched)]);

      const wrapper = createWrapper();
      renderHook(() => useClearPassedReadyNotices('courier-1'), { wrapper });

      await waitForJobsLoaded();

      // 1. Handed back -> gone -> cleared once.
      act(() => {
        queryClient.setQueryData([QueryKeys.inProgressOrders], []);
      });
      await waitFor(() =>
        expect(notifee.cancelNotification).toHaveBeenCalledTimes(1),
      );

      // 2. Offered and accepted again before pickup -> mark resets (let React Query notify & commit useEffect).
      await act(async () => {
        queryClient.setQueryData(
          [QueryKeys.inProgressOrders],
          [makeOrder('job-retry', OrderStatus.dispatched)],
        );
        await new Promise(resolve => setTimeout(resolve, 20));
      });

      // 3. Picked up -> cleared a second time.
      await act(async () => {
        queryClient.setQueryData(
          [QueryKeys.inProgressOrders],
          [makeOrder('job-retry', OrderStatus.picked_up)],
        );
      });
      await waitFor(() =>
        expect(notifee.cancelNotification).toHaveBeenCalledTimes(2),
      );
      expect(notifee.cancelNotification).toHaveBeenLastCalledWith(
        'ready-job-retry',
      );
    });

    it('does nothing when courierId is undefined (logged out)', () => {
      const wrapper = createWrapper();
      renderHook(() => useClearPassedReadyNotices(undefined), { wrapper });

      expect(services.orderService.getInProgressOrders).not.toHaveBeenCalled();
      expect(notifee.cancelNotification).not.toHaveBeenCalled();
    });
  });
});
