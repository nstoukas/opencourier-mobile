// Row 370: an arrival the app noticed by itself is not sent for a job the rider no longer has, by the server's own
// list. The real outbox and the real hook; only the two requests to the server are stand ins.
import React from 'react';
import { AppState } from 'react-native';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addJobSteps,
  getOutboxItems,
  NewOutboxItem,
  resetOutboxForTests,
  waitingCount,
} from '@app/services/jobStepOutbox';
import { OrderStatus } from '@app/types/enums';
import { useJobStepOutbox } from './useJobStepOutbox';

const mockGetInProgress = jest.fn();
const mockSendJobStep = jest.fn();

jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      getInProgressOrders: () => mockGetInProgress(),
      sendJobStep: (...args: unknown[]) => mockSendJobStep(...args),
    },
  },
}));

const step = (
  deliveryId: string,
  fields: Partial<NewOutboxItem> = {},
): NewOutboxItem => ({
  courierId: 'courier-1',
  deliveryId,
  step: 'arrived_at_pickup',
  tappedAt: Date.now(),
  restaurantName: 'Ouzeri',
  ...fields,
});

describe('useJobStepOutbox and jobs the rider no longer has (row 370)', () => {
  let queryClient: QueryClient;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetOutboxForTests();
    await AsyncStorage.clear();
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation(() => ({ remove: jest.fn() } as any));
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    // Answers ten times and then fails, so a send that keeps asking by itself stops instead of filling the memory.
    let asked = 0;
    mockGetInProgress.mockImplementation(() => {
      asked += 1;
      return asked <= 10
        ? Promise.resolve([{ id: 'held' }])
        : Promise.reject(new Error('asked too often'));
    });
    mockSendJobStep.mockResolvedValue({
      kind: 'delivery',
      status: OrderStatus.dropped_off,
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    jest.restoreAllMocks();
  });

  const settle = () =>
    act(async () => {
      for (let i = 0; i < 100; i++) {
        await Promise.resolve();
      }
    });

  const start = async (courierId = 'courier-1') => {
    const view = renderHook(
      (rider: string) => useJobStepOutbox(rider, 'connected'),
      {
        initialProps: courierId,
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <QueryClientProvider client={queryClient}>
            {children}
          </QueryClientProvider>
        ),
      },
    );
    await settle();
    return view;
  };

  // What went to the server, as "delivery step".
  const sent = () =>
    mockSendJobStep.mock.calls.map(
      ([item]) => `${item.deliveryId} ${item.step}`,
    );

  it('does not send a detected arrival for a gone job, and sends the one for a held job', async () => {
    await addJobSteps([
      step('gone', { detected: true }),
      step('held', { detected: true }),
    ]);

    await start();

    expect(sent()).toEqual(['held arrived_at_pickup']);
    expect(getOutboxItems()).toEqual([]);
  });

  it('asks the server, not the list the phone already holds', async () => {
    queryClient.setQueryData(['inProgressOrders'], [{ id: 'gone' }]);
    await addJobSteps([step('gone', { detected: true })]);

    await start();

    expect(sent()).toEqual([]);
  });

  // A detected arrival that stays in the outbox (no answer to its send) must not set off the next check by itself.
  it('asks for the list once for each reason to send, not over and over', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockSendJobStep.mockResolvedValue({ kind: 'none' });
    await addJobSteps([step('held', { detected: true })]);

    await start();

    // Two reasons at the start: a step waits, and the live connection is up.
    expect(mockGetInProgress.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('always sends a tapped step, also for a gone job', async () => {
    await addJobSteps([step('gone')]);

    await start();

    expect(sent()).toEqual(['gone arrived_at_pickup']);
  });

  it('keeps a detected arrival with a tapped step waiting behind it, so both go in order', async () => {
    await addJobSteps([
      step('gone', { detected: true }),
      step('gone', { step: 'picked_up' }),
    ]);

    await start();

    expect(sent()).toEqual(['gone arrived_at_pickup', 'gone picked_up']);
  });

  it('tries the steps as before when the list gets no answer', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockGetInProgress.mockRejectedValue(new Error('Network Error'));
    await addJobSteps([step('gone', { detected: true })]);

    await start();

    expect(sent()).toEqual(['gone arrived_at_pickup']);
  });

  it('drops nothing by a list read after another rider logged in', async () => {
    let answer!: (jobs: unknown[]) => void;
    mockGetInProgress.mockReturnValue(
      new Promise(resolve => {
        answer = resolve;
      }),
    );
    await addJobSteps([step('mine', { detected: true })]);
    const view = await start();
    expect(mockGetInProgress).toHaveBeenCalled();

    view.rerender('courier-2');
    await act(async () => answer([]));
    await settle();

    expect(sent()).toEqual([]);
    expect(getOutboxItems().map(item => item.deliveryId)).toEqual(['mine']);
  });

  it('checks an arrival stored before the app was restarted', async () => {
    await AsyncStorage.setItem(
      'jobStepOutbox',
      JSON.stringify([
        { ...step('gone', { detected: true }), id: 'a', state: 'waiting' },
      ]),
    );
    resetOutboxForTests();

    await start();

    expect(await waitingCount('courier-1')).toBe(0);
    expect(mockGetInProgress).toHaveBeenCalled();
    expect(sent()).toEqual([]);
  });

  it("leaves another rider's detected arrival alone", async () => {
    await addJobSteps([
      step('gone', { detected: true }),
      step('theirs', { detected: true, courierId: 'courier-2' }),
    ]);

    await start();

    expect(sent()).toEqual([]);
    expect(getOutboxItems().map(item => item.deliveryId)).toEqual(['theirs']);
  });
  // Review fixes: the list is asked directly and briefly.
  it('still checks when the job list query is cancelled and read again meanwhile', async () => {
    let answer!: (jobs: unknown[]) => void;
    mockGetInProgress.mockReturnValueOnce(
      new Promise(resolve => {
        answer = resolve;
      }),
    );
    await addJobSteps([step('gone', { detected: true })]);
    await start();

    await act(async () => {
      queryClient.cancelQueries({ queryKey: ['inProgressOrders'] });
      queryClient.invalidateQueries({ queryKey: ['inProgressOrders'] });
    });
    await settle();
    expect(sent()).toEqual([]);
    await act(async () => answer([{ id: 'held' }]));
    await settle();

    expect(sent()).toEqual([]);
    expect(getOutboxItems()).toEqual([]);
  });

  it('waits at most 3 s for the list, then sends without it', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockGetInProgress.mockReturnValue(new Promise(() => {}));
    await addJobSteps([step('gone', { detected: true }), step('held')]);
    await start();

    await act(async () => {
      jest.advanceTimersByTime(2_999);
    });
    await settle();
    expect(sent()).toEqual([]);

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await settle();
    expect(sent()).toEqual([
      'gone arrived_at_pickup',
      'held arrived_at_pickup',
    ]);
    jest.useRealTimers();
  });

  it('sends nothing when another rider logged in while the list was slow', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockGetInProgress.mockReturnValue(new Promise(() => {}));
    await addJobSteps([step('mine', { detected: true })]);
    const view = await start();

    view.rerender('courier-2');
    await act(async () => {
      jest.advanceTimersByTime(3_000);
    });
    await settle();

    expect(sent()).toEqual([]);
    expect(getOutboxItems().map(item => item.deliveryId)).toEqual(['mine']);
    jest.useRealTimers();
  });

  it.each([
    ['a gone job was dropped', 'gone', true],
    ['nothing was dropped', 'held', false],
  ])(
    'reads the job list again on the screen when %s: %s',
    async (_when, deliveryId, refreshed) => {
      // No answer to the send, so only the drop can ask for the list again.
      mockSendJobStep.mockResolvedValue({ kind: 'none' });
      const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
      await addJobSteps([step(deliveryId, { detected: true })]);

      await start();

      expect(invalidate.mock.calls.length > 0).toBe(refreshed);
      if (refreshed) {
        expect(invalidate).toHaveBeenCalledWith({
          queryKey: ['inProgressOrders'],
        });
      }
    },
  );
});
