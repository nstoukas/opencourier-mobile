import React from 'react';
import { View } from 'react-native';
import {
  act,
  cleanup,
  render,
  renderHook,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useJobStepOutbox } from './useJobStepOutbox';
import * as jobStepOutbox from '@app/services/jobStepOutbox';
import { resetOutboxForTests, StepAnswer } from '@app/services/jobStepOutbox';
import {
  clearDoneNotice,
  setDoneNotice,
  useDoneNotice,
} from '@app/services/doneNotice';
import { services } from '@app/services/service';
import { ConnectionStatus } from '@app/services/liveConnection';
import { QueryKeys } from '@app/utilities/queryKeys';
import { JobStep } from '@app/utilities/jobSteps';

const MINUTE = 60 * 1000;
const detail = (totalCents: number) =>
  ({ breakdown: { totalCents }, currencyCode: 'EUR' } as any);

// Spec 0087 (AC-11, AC-13): what the outbox says on Home once the server has taken a step. The real
// outbox sends; only the two requests to the server are stood in for.
describe('useJobStepOutbox done notice (spec 0087)', () => {
  let queryClient: QueryClient;
  let send: jest.SpyInstance;
  let getDelivery: jest.SpyInstance;
  let done: { current: ReturnType<typeof useDoneNotice> };

  const delivered: StepAnswer = { kind: 'delivery', status: 'DROPPED_OFF' };
  const pickedUp: StepAnswer = { kind: 'delivery', status: 'PICKED_UP' };

  const Host = ({
    courierId,
    connection,
  }: {
    courierId?: string;
    connection: ConnectionStatus;
  }) => {
    useJobStepOutbox(courierId, connection);
    return <View />;
  };
  const host = (
    courierId: string | undefined = 'courier-1',
    connection: ConnectionStatus = 'disconnected',
  ) => (
    <QueryClientProvider client={queryClient}>
      <Host courierId={courierId} connection={connection} />
    </QueryClientProvider>
  );

  const tap = async (step: JobStep, deliveryId = 'del-000aaa', agoMs = 0) => {
    await act(async () => {
      await jobStepOutbox.addJobSteps([
        {
          courierId: 'courier-1',
          deliveryId,
          step,
          tappedAt: Date.now() - agoMs,
          restaurantName: 'R1',
        },
      ]);
    });
  };
  // Until the outbox has nothing left to send.
  const settled = () =>
    waitFor(() =>
      expect(
        jobStepOutbox.getOutboxItems().filter(i => i.state === 'waiting'),
      ).toEqual([]),
    );
  const flushed = () =>
    act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

  beforeEach(async () => {
    resetOutboxForTests();
    clearDoneNotice();
    await AsyncStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    send = jest
      .spyOn(services.orderService, 'sendJobStep')
      .mockResolvedValue(delivered);
    getDelivery = jest
      .spyOn(services.earningsService, 'getDelivery')
      .mockResolvedValue(detail(338));
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    done = renderHook(() => useDoneNotice()).result;
  });

  afterEach(() => {
    cleanup();
    resetOutboxForTests();
    clearDoneNotice();
    queryClient.clear();
    jest.restoreAllMocks();
  });

  it('with no signal says nothing; once sent says "delivered", then the pay (critical)', async () => {
    send.mockResolvedValue({ kind: 'none' });
    let answer!: (value: unknown) => void;
    getDelivery.mockReturnValue(
      new Promise(resolve => {
        answer = resolve;
      }),
    );
    const view = render(host());
    await tap('delivered');
    await flushed();
    expect(send).toHaveBeenCalled();
    expect(done.current).toBeNull();
    expect(getDelivery).not.toHaveBeenCalled();

    send.mockResolvedValue(delivered);
    view.rerender(host('courier-1', 'connected'));
    await settled();
    await waitFor(() =>
      expect(done.current).toEqual({
        kind: 'delivered',
        deliveryId: 'del-000aaa',
      }),
    );
    expect(getDelivery).toHaveBeenCalledTimes(1);
    expect(getDelivery).toHaveBeenCalledWith('del-000aaa');

    await act(async () => {
      answer(detail(338));
    });
    expect(done.current?.pay).toEqual({ cents: 338, currencyCode: 'EUR' });
    // Kept in Earnings' own saved query.
    expect(
      queryClient.getQueryData([QueryKeys.earningsDelivery, 'del-000aaa']),
    ).toEqual(detail(338));
  });

  it('says nothing for a refused "delivered"', async () => {
    send.mockResolvedValue({ kind: 'error', httpStatus: 400 });
    render(host());
    await tap('delivered');
    await settled();
    await flushed();
    expect(done.current).toBeNull();
    expect(getDelivery).not.toHaveBeenCalled();
  });

  it.each([
    ['29 minutes', 29, true],
    ['31 minutes', 31, false],
    ['an hour', 60, false],
  ])(
    'a "delivered" that waited %s (%i min) makes a notice: %s (critical)',
    async (_name, minutes, shown) => {
      render(host());
      await tap('delivered', 'del-000aaa', minutes * MINUTE);
      await settled();
      await flushed();
      expect(done.current !== null).toBe(shown);
      expect(getDelivery).toHaveBeenCalledTimes(shown ? 1 : 0);
    },
  );

  it('says no money when the pay cannot be read (critical)', async () => {
    getDelivery.mockRejectedValue(new Error('No signal'));
    render(host());
    await tap('delivered');
    await settled();
    await flushed();
    expect(done.current).toEqual({
      kind: 'delivered',
      deliveryId: 'del-000aaa',
    });
  });

  it('says no money for a pay of 0 (critical)', async () => {
    getDelivery.mockResolvedValue(detail(0));
    render(host());
    await tap('delivered');
    await settled();
    await flushed();
    expect(done.current).toEqual({
      kind: 'delivered',
      deliveryId: 'del-000aaa',
    });
  });

  it.each([
    ['while the server is asked', () => new Promise(() => {})],
    [
      'when the server cannot be asked',
      () => Promise.reject(new Error('down')),
    ],
  ])(
    'never shows an older figure saved on the phone, %s (critical)',
    async (_name, answer) => {
      queryClient.setQueryData(
        [QueryKeys.earningsDelivery, 'del-000aaa'],
        detail(100),
      );
      getDelivery.mockImplementation(answer);
      render(host());
      await tap('delivered');
      await settled();
      await flushed();
      expect(done.current).toEqual({
        kind: 'delivered',
        deliveryId: 'del-000aaa',
      });
    },
  );

  it('drops the pay of a rider who logged out while it was read', async () => {
    let answer!: (value: unknown) => void;
    getDelivery.mockReturnValue(
      new Promise(resolve => {
        answer = resolve;
      }),
    );
    const view = render(host());
    await tap('delivered');
    await settled();
    await waitFor(() => expect(getDelivery).toHaveBeenCalled());

    view.rerender(host(''));
    await act(async () => {
      answer(detail(338));
    });
    expect(done.current?.pay).toBeUndefined();
    expect(
      queryClient.getQueryData([QueryKeys.earningsDelivery, 'del-000aaa']),
    ).toBeUndefined();
  });

  it('two deliveries finished: only the newest (critical)', async () => {
    getDelivery.mockImplementation((id: string) =>
      Promise.resolve(detail(id === 'del-000aaa' ? 111 : 222)),
    );
    render(host());
    await tap('delivered', 'del-000aaa');
    await settled();
    await tap('delivered', 'del-000bbb');
    await settled();
    await flushed();
    expect(done.current).toEqual({
      kind: 'delivered',
      deliveryId: 'del-000bbb',
      pay: { cents: 222, currencyCode: 'EUR' },
    });
  });

  describe('the next pickup (critical)', () => {
    beforeEach(() => {
      setDoneNotice({ kind: 'delivered', deliveryId: 'del-000aaa' });
    });

    it('clears the notice once the server takes it', async () => {
      send.mockResolvedValue(pickedUp);
      render(host());
      await tap('picked_up', 'del-000bbb');
      await settled();
      await flushed();
      expect(done.current).toBeNull();
    });

    it.each([
      ['waits for signal', { kind: 'none' } as StepAnswer],
      ['is refused', { kind: 'error', httpStatus: 400 } as StepAnswer],
    ])('leaves it while the pickup %s', async (_name, answer) => {
      send.mockResolvedValue(answer);
      render(host());
      await tap('picked_up', 'del-000bbb');
      await flushed();
      expect(send).toHaveBeenCalled();
      expect(done.current).not.toBeNull();
    });
  });

  // Review fix: the answer to a step can arrive when its rider is no longer the one logged in.
  describe.each([
    ['the rider logged out', ''],
    ['another rider logged in', 'courier-2'],
  ])('an answer that arrives after %s', (_name, riderNow) => {
    const answerLate = async (step: JobStep, answer: StepAnswer) => {
      let finish!: (value: StepAnswer) => void;
      send.mockReturnValue(
        new Promise<StepAnswer>(resolve => {
          finish = resolve;
        }),
      );
      const view = render(host());
      await tap(step, 'del-000bbb');
      await waitFor(() => expect(send).toHaveBeenCalled());
      view.rerender(host(riderNow));
      await act(async () => {
        finish(answer);
      });
      await settled();
      await flushed();
    };

    it('a "delivered" sets no notice and reads no pay', async () => {
      await answerLate('delivered', delivered);
      expect(done.current).toBeNull();
      expect(getDelivery).not.toHaveBeenCalled();
    });

    it('a "picked up" leaves the notice on Home alone', async () => {
      act(() => {
        setDoneNotice({ kind: 'delivered', deliveryId: 'del-000aaa' });
      });
      await answerLate('picked_up', pickedUp);
      expect(done.current).toEqual({
        kind: 'delivered',
        deliveryId: 'del-000aaa',
      });
    });
  });
});
