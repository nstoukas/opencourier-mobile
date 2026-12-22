// Spec 0085 (AC-9, AC-10): what every failed answer leaves behind, when it goes, and what is left of it
// once the offer is gone. No native pop up for any of them.
import React from 'react';
import { Alert } from 'react-native';
import { act, cleanup, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import '@app/localization/i18n';
import { OrderSetting } from '@app/types/enums';
import { Order, StackStop } from '@app/types/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { OFFER_HAS_ENDED_CODE } from '@app/services/orderService';
import {
  AnswerProblem,
  EndedOffer,
  clearOfferAnswerResult,
  useAnswerProblem,
  useEndedOffer,
} from '@app/services/offerAnswerResult';
import { offerKeyOf } from '@app/services/offerPush/answeredOffers';
import { useHomeOrders } from './useHomeOrders';

jest.mock('@app/services/offerPush/offerAlert', () => ({
  cancelOfferAlert: jest.fn(),
  isOfferAlertDisplayed: jest.fn().mockResolvedValue(false),
}));

const mockAnswered = new Set<string>();
jest.mock('@app/services/offerPush/answeredOffers', () => ({
  ...jest.requireActual('@app/services/offerPush/answeredOffers'),
  isOfferAnswered: (key: string) => mockAnswered.has(key),
  markOfferAnswered: (key: string) => {
    mockAnswered.add(key);
    return true;
  },
  unmarkOfferAnswered: (key: string) => mockAnswered.delete(key),
  loadAnsweredOffers: () => Promise.resolve(),
}));

let mockDeliverySetting = 'manual';
let mockStatus = 'ONLINE';
jest.mock('./useUser', () => () => ({
  user: {
    id: 'rider-1',
    deliverySetting: mockDeliverySetting,
    status: mockStatus,
  },
  isLoading: false,
  refetchUser: jest.fn(),
}));

let mockSosSharing = false;
jest.mock('@app/hooks/useSos', () => ({ useSosRecord: () => null }));
jest.mock('@app/services/sosStore', () => ({
  isSharing: () => mockSosSharing,
}));

const mockAccept = jest.fn();
const mockDecline = jest.fn();
const mockGetNew = jest.fn();
const mockGetJobs = jest.fn();
jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      getNewOrders: () => mockGetNew(),
      getInProgressOrders: () => mockGetJobs(),
      acceptOrder: (params: unknown) => mockAccept(params),
      declineOrder: (id: string) => mockDecline(id),
    },
  },
}));
jest.mock('@app/services/offerPush/autoAccepted', () => ({
  announceAutoAccept: jest.fn(),
}));
jest.mock('@app/services/offerReminder', () => ({
  remindRiderOfOffer: jest.fn(),
  cancelOfferReminder: jest.fn(),
}));

const refusedWith = (status: number, result?: unknown): AxiosError => {
  const err = new AxiosError('Request failed');
  err.response = {
    status,
    statusText: 'Error',
    headers: {},
    config: {} as any,
    data: { error: true, result },
  };
  return err;
};
const withSentence = (sentence: string) =>
  refusedWith(409, [{ code: 'SOMETHING_NEW', message: sentence }]);
const ended = () =>
  refusedWith(409, [
    { code: OFFER_HAS_ENDED_CODE, message: 'This offer has ended' },
  ]);
const network = () => new AxiosError('Network Error');
const timeout = () => new AxiosError('timeout', 'ECONNABORTED');

const single: Order = {
  id: 'one',
  offeredAt: '2026-12-23T10:00:00.000Z',
} as Order;
const second: Order = {
  id: 'two',
  offeredAt: '2026-12-23T10:05:00.000Z',
} as Order;
const stackStops: StackStop[] = [
  { deliveryId: 'a', stop: 'PICKUP' },
  { deliveryId: 'b', stop: 'PICKUP' },
  { deliveryId: 'a', stop: 'DROPOFF' },
  { deliveryId: 'b', stop: 'DROPOFF' },
];
const pair: Order[] = ['a', 'b'].map(
  id =>
    ({
      id,
      offeredAt: '2026-12-23T10:00:00.000Z',
      offerGroupId: 'g',
      stackStops,
    } as Order),
);
const keyOf = (order: Order) => offerKeyOf(order.id, order.offeredAt);

describe('useHomeOrders: failed answers (spec 0085, AC-9, AC-10)', () => {
  let queryClient: QueryClient;
  let alert: jest.SpyInstance;
  let hook: ReturnType<typeof useHomeOrders>;
  let problem: AnswerProblem | null;
  let endedOffer: EndedOffer | null;
  // What the server lists; a refetch brings back whatever stands here.
  let serverOffers: Order[];
  let tree: ReturnType<typeof render>;

  const Probe = () => {
    hook = useHomeOrders();
    problem = useAnswerProblem();
    endedOffer = useEndedOffer();
    return null;
  };

  const settle = async () => {
    for (let i = 0; i < 10; i++) {
      await act(async () => {
        await Promise.resolve();
        jest.advanceTimersByTime(1);
      });
    }
  };

  const element = () => (
    <QueryClientProvider client={queryClient}>
      <Probe />
    </QueryClientProvider>
  );

  const offers = async (list: Order[]) => {
    serverOffers = list;
    act(() => {
      queryClient.setQueryData([QueryKeys.newOrders], list);
    });
    await settle();
  };

  const mount = async (list: Order[]) => {
    serverOffers = list;
    tree = render(element());
    await settle();
    mockGetNew.mockClear();
    mockGetJobs.mockClear();
  };

  const redraw = async () => {
    tree.rerender(element());
    await settle();
  };

  const accept = async (id: string) => {
    act(() => hook.acceptOrderFn(id));
    await settle();
  };
  const decline = async (id: string) => {
    act(() => hook.declineOrderFn(id));
    await settle();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockAnswered.clear();
    mockSosSharing = false;
    mockStatus = 'ONLINE';
    mockDeliverySetting = OrderSetting.manual;
    mockAccept.mockReset().mockResolvedValue({});
    mockDecline.mockReset().mockResolvedValue({});
    mockGetNew.mockImplementation(() => Promise.resolve(serverOffers));
    mockGetJobs.mockResolvedValue([]);
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    clearOfferAnswerResult();
    jest.useRealTimers();
    // None of these failures is ever a phone pop up.
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  describe.each([
    ['accept', accept, mockAccept],
    ['decline', decline, mockDecline],
  ] as const)('a single offer, %s', (_name, answer, request) => {
    it('keeps the offer and says why on it', async () => {
      request.mockRejectedValueOnce(withSentence('Your shift is over.'));
      await mount([single]);

      await answer('one');

      expect(problem).toEqual({
        offerKeys: [keyOf(single)],
        title: 'Your shift is over.',
        sentence: 'Your shift is over.',
      });
      expect(hook.dataSourceNew.map(o => o.id)).toEqual(['one']);
      expect(endedOffer).toBeNull();
    });

    it('says it was not sent when nothing answered', async () => {
      request.mockRejectedValueOnce(network());
      await mount([single]);

      await answer('one');

      expect(problem).toMatchObject({
        offerKeys: [keyOf(single)],
        title: 'Your answer was not sent',
        line: 'Hold the button again.',
      });
    });

    it('says it was not accepted when refused without words', async () => {
      request.mockRejectedValueOnce(refusedWith(500));
      await mount([single]);

      await answer('one');

      expect(problem?.title).toBe('Your answer was not accepted');
    });

    it('answering this offer again clears its box', async () => {
      request.mockRejectedValueOnce(network());
      await mount([single]);
      await answer('one');
      expect(problem).not.toBeNull();
      request.mockReturnValueOnce(new Promise(() => {}));

      await answer('one');

      expect(request).toHaveBeenCalledTimes(2);
      expect(problem).toBeNull();
    });

    it('answering another offer keeps this box', async () => {
      request.mockRejectedValueOnce(network());
      await mount([single, second]);
      await answer('one');
      request.mockReturnValueOnce(new Promise(() => {}));

      await answer('two');

      expect(problem?.offerKeys).toEqual([keyOf(single)]);
    });

    it('another offer that has ended keeps this box', async () => {
      request.mockRejectedValueOnce(network()).mockRejectedValueOnce(ended());
      await mount([single, second]);
      await answer('one');

      await answer('two');

      expect(problem?.offerKeys).toEqual([keyOf(single)]);
    });

    it('an offer that has ended: no box, a notice instead', async () => {
      request.mockRejectedValueOnce(network()).mockRejectedValueOnce(ended());
      await mount([single]);
      await answer('one');
      // The server no longer lists it.
      serverOffers = [];

      await answer('one');

      expect(problem).toBeNull();
      expect(endedOffer).toEqual({
        id: 'one',
        title: 'This offer has ended',
      });
      expect(hook.dataSourceNew).toEqual([]);
    });
  });

  describe.each([
    ['accept', accept, mockAccept],
    ['decline', decline, mockDecline],
  ] as const)('a pair, %s', (_name, answer, request) => {
    it.each([
      ['a sentence', withSentence('The pair changed.'), 'The pair changed.'],
      ['no answer', network(), 'Your answer was not sent'],
    ])('keeps the failure for both orders (%s)', async (_c, error, title) => {
      request.mockRejectedValueOnce(error);
      await mount(pair);

      await answer('a');

      expect(problem?.offerKeys).toEqual(pair.map(keyOf));
      expect(problem?.title).toBe(title);
      expect(hook.dataSourceNew.map(o => o.id)).toEqual(['a', 'b']);
    });

    it('answering through the partner clears it', async () => {
      request.mockRejectedValueOnce(network());
      await mount(pair);
      await answer('a');
      request.mockReturnValueOnce(new Promise(() => {}));

      await answer('b');

      expect(problem).toBeNull();
    });
  });

  describe('a lost reply is checked (AC-9)', () => {
    it.each([
      ['a network error', network()],
      ['a timeout', timeout()],
    ])(
      'an accept by hand with %s reads the offers and the jobs again',
      async (_name, error) => {
        mockAccept.mockRejectedValueOnce(error);
        await mount([single]);

        await accept('one');

        expect(mockGetNew).toHaveBeenCalled();
        expect(mockGetJobs).toHaveBeenCalled();
      },
    );

    it.each([
      ['a network error', network()],
      ['a timeout', timeout()],
    ])('so does a pair, with %s', async (_name, error) => {
      mockAccept.mockRejectedValueOnce(error);
      await mount(pair);

      await accept('a');

      expect(mockGetNew).toHaveBeenCalled();
      expect(mockGetJobs).toHaveBeenCalled();
    });

    it('a refusal with a response on a single accept by hand reads neither', async () => {
      mockAccept.mockRejectedValueOnce(withSentence('Your shift is over.'));
      await mount([single]);

      await accept('one');

      expect(mockGetNew).not.toHaveBeenCalled();
      expect(mockGetJobs).not.toHaveBeenCalled();
    });

    it('a decline with no response reads the offers again', async () => {
      mockDecline.mockRejectedValueOnce(network());
      await mount([single]);

      await decline('one');

      expect(mockGetNew).toHaveBeenCalled();
    });

    it('a decline refused with a response does not', async () => {
      mockDecline.mockRejectedValueOnce(refusedWith(500));
      await mount([single]);

      await decline('one');

      expect(mockGetNew).not.toHaveBeenCalled();
    });
  });

  describe('the automatic accept', () => {
    beforeEach(() => {
      mockDeliverySetting = OrderSetting.auto_accept;
    });

    it('with no sentence, asks the rider to hold Accept', async () => {
      mockAccept.mockRejectedValue(network());

      await mount([single]);

      expect(problem).toMatchObject({
        offerKeys: [keyOf(single)],
        title: 'Automatic accept did not work',
        line: 'Hold Accept to take it.',
      });
    });

    it("with a sentence, shows the server's sentence", async () => {
      mockAccept.mockRejectedValue(withSentence('Your shift is over.'));

      await mount([single]);

      expect(problem).toMatchObject({
        title: 'Automatic accept did not work',
        line: 'Your shift is over.',
      });
    });

    it('of a pair, keeps it for both', async () => {
      mockAccept.mockRejectedValue(network());

      await mount(pair);

      expect(problem?.offerKeys).toEqual(pair.map(keyOf));
      expect(problem?.title).toBe('Automatic accept did not work');
    });
  });

  describe('refused on the phone', () => {
    it('during an SOS: nothing is sent and the offer says why; Decline works', async () => {
      mockSosSharing = true;
      await mount([single]);

      await accept('one');

      expect(mockAccept).not.toHaveBeenCalled();
      expect(problem).toMatchObject({
        offerKeys: [keyOf(single)],
        title: "You can't take a job during an SOS. Tap I'm safe first.",
      });

      await decline('one');
      expect(mockDecline).toHaveBeenCalledWith('one');
      expect(problem).toBeNull();
    });

    it('the SOS box goes when the SOS is no longer shared, not before', async () => {
      mockSosSharing = true;
      await mount([single]);
      await accept('one');
      await redraw();
      expect(problem).not.toBeNull();

      mockSosSharing = false;
      await redraw();

      expect(problem).toBeNull();
      expect(endedOffer).toBeNull();
    });

    it('a failed send stays while no SOS is shared', async () => {
      mockAccept.mockRejectedValueOnce(network());
      await mount([single]);

      await accept('one');
      await redraw();
      await offers([{ ...single }]);

      expect(problem).not.toBeNull();
    });

    it('during an SOS with a pair: kept for both', async () => {
      mockSosSharing = true;
      await mount(pair);

      await accept('a');

      expect(problem?.offerKeys).toEqual(pair.map(keyOf));
    });

    const loading = async () => {
      await mount([pair[0]!]);
      await accept('a');
      expect(mockAccept).not.toHaveBeenCalled();
      expect(problem?.offerKeys).toContain(keyOf(pair[0]!));
    };

    it('while the second order of a pair is still loading, and stays so while it is', async () => {
      await loading();

      await offers([{ ...pair[0]! }]);

      expect(problem?.title).toBeTruthy();
    });

    it('the "still loading" box goes when the pair is whole', async () => {
      await loading();

      await offers(pair);

      expect(problem).toBeNull();
      expect(endedOffer).toBeNull();
    });

    it('it stays with both orders but no stop list yet', async () => {
      await loading();

      await offers(pair.map(o => ({ ...o, stackStops: undefined })));

      expect(problem).not.toBeNull();
    });

    it('and goes when the order became a single offer', async () => {
      await loading();

      await offers([
        { ...pair[0]!, offerGroupId: undefined, stackStops: undefined },
      ]);

      expect(problem).toBeNull();
    });
  });

  describe('once the offer leaves the list', () => {
    const fail = async (error: Error) => {
      mockAccept.mockRejectedValueOnce(error);
      await mount([single]);
      await accept('one');
      expect(problem).not.toBeNull();
    };

    it("the server's sentence becomes the notice, under the delivery id", async () => {
      await fail(withSentence('Your shift is over.'));

      await offers([]);

      expect(problem).toBeNull();
      expect(endedOffer).toEqual({ id: 'one', title: 'Your shift is over.' });
    });

    it.each([
      ['nothing answered', network()],
      ['a refusal without words', refusedWith(500)],
    ])('says nothing when %s', async (_name, error) => {
      await fail(error);

      await offers([]);

      expect(problem).toBeNull();
      expect(endedOffer).toBeNull();
    });

    it('going Offline clears the box and makes no notice, even with a sentence', async () => {
      await fail(withSentence('Your shift is over.'));

      mockStatus = 'OFFLINE';
      serverOffers = [];
      await redraw();

      expect(problem).toBeNull();
      expect(endedOffer).toBeNull();
    });

    it('a problem whose offer is still listed stays', async () => {
      await fail(withSentence('Your shift is over.'));

      await offers([{ ...single }, second]);

      expect(problem?.title).toBe('Your shift is over.');
      expect(endedOffer).toBeNull();
    });

    it('a pair problem stays while either order is listed', async () => {
      mockAccept.mockRejectedValueOnce(withSentence('The pair changed.'));
      await mount(pair);
      await accept('a');

      // The server split the pair: one of the two is still offered.
      await offers([{ ...pair[1]!, offerGroupId: undefined }]);

      expect(problem?.title).toBe('The pair changed.');
    });

    it('the same order offered again starts clean', async () => {
      await fail(network());
      const again = { ...single, offeredAt: '2026-12-23T11:00:00.000Z' };

      await offers([again]);

      expect(problem).toBeNull();
      expect(endedOffer).toBeNull();
      expect(hook.dataSourceNew.map(o => o.id)).toEqual(['one']);
    });
  });
});
