// Row 372: a new offer never replaces the one being read. Home with the real `useHomeOrders`; the list is what the
// server answers, newest offer first.
import React from 'react';
import { Alert } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import '@app/localization/i18n';
import { Order, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';
import { clearOfferAnswerResult } from '@app/services/offerAnswerResult';
import { QueryKeys } from '@app/utilities/queryKeys';
import { HomeScreen } from './Home';

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  const mockReact = require('react');
  return {
    ...actual,
    useIsFocused: () => true,
    useFocusEffect: (callback: () => void | (() => void)) => {
      mockReact.useEffect(() => callback(), [callback]);
    },
  };
});
jest.mock('@app/hooks/useDispatchState', () => ({
  useDispatchState: () => ({
    data: { current: null, next: null },
    isLoading: false,
    refetch: jest.fn(),
  }),
  useIsDispatchStopped: () => false,
}));
jest.mock('@app/hooks/useJobContact', () => ({
  useJobContact: () => ({ data: {}, isLoading: false, refetch: jest.fn() }),
}));
const mockUser = {
  id: 'courier-1',
  status: 'ONLINE' as UserStatus,
  deliverySetting: 'manual' as OrderSetting,
};
jest.mock('@app/hooks/useUser', () => () => ({
  user: mockUser,
  isLoading: false,
  updateStatus: jest.fn(),
}));
jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: true,
    requestLocationPermission: jest.fn(),
  }),
}));
jest.mock('@app/hooks/useDeliveryRoute', () => ({
  useDeliveryRoute: () => ({ data: null, isLoading: false, isError: false }),
}));
jest.mock('@app/hooks/usePickupPoints', () => ({
  usePickupPoints: () => ({ data: [], isLoading: false }),
}));
jest.mock('@app/hooks/useNavigateTo', () => ({
  useNavigateTo: () => jest.fn(),
}));
jest.mock('@app/services/socket', () => ({
  useConnectionStatus: () => 'connected',
}));
jest.mock('@app/hooks/useChat', () => ({ useChatUnseen: () => 0 }));
jest.mock('@app/services/offerPush/offerAlert', () => ({
  cancelOfferAlert: jest.fn(),
  isOfferAlertDisplayed: jest.fn().mockResolvedValue(false),
}));
jest.mock('@app/services/offerPush/phone', () => ({
  playOfferSound: jest.fn(),
}));

const mockAccept = jest.fn();
let mockServerOffers: Order[] = [];
let mockServerJobs: Order[] = [];
jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      getNewOrders: () => Promise.resolve(mockServerOffers),
      getInProgressOrders: () => Promise.resolve(mockServerJobs),
      acceptOrder: (params: unknown) => mockAccept(params),
    },
  },
}));

const order = (id: string, restaurant: string, cents: number): Order =>
  ({
    id,
    offeredAt: '2026-12-23T10:00:00.000Z',
    currencyCode: 'EUR',
    totalCompensation: cents,
    pickupBusinessName: restaurant,
    pickupLocation: { latitude: 39.36, longitude: 22.94 },
    dropoffLocation: { latitude: 39.37, longitude: 22.95 },
  } as unknown as Order);

const roma = order('a', 'Pizza Roma', 510);
const burger = order('b', 'Burger House', 620);
const sushi = order('c', 'Sushi Bar', 730);
const job = {
  ...order('j', 'Taverna Job', 840),
  offeredAt: undefined,
  status: OrderStatus.accepted,
} as unknown as Order;

describe('Home keeps the offer being read in front (row 372)', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockServerOffers = [roma];
    mockServerJobs = [];
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    clearOfferAnswerResult();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const settle = async () => {
    for (let i = 0; i < 10; i++) {
      await act(async () => {
        await Promise.resolve();
        jest.advanceTimersByTime(1);
      });
    }
  };

  const open = async () => {
    const screen = render(
      <QueryClientProvider client={queryClient}>
        <NavigationContainer>
          <HomeScreen
            navigation={{ navigate: jest.fn(), setOptions: jest.fn() } as any}
            route={{ key: 'home', name: 'Home' } as any}
          />
        </NavigationContainer>
      </QueryClientProvider>,
    );
    await settle();
    return screen;
  };

  // The server's list of offers changes, and the app reads it.
  const offersAre = async (offers: Order[]) => {
    mockServerOffers = offers;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.newOrders] });
    });
    await settle();
  };

  const front = (screen: Awaited<ReturnType<typeof open>>) =>
    ['Pizza Roma', 'Burger House', 'Sushi Bar', 'Taverna Job'].filter(
      name => screen.queryAllByText(name).length > 0,
    );
  const pager = (screen: Awaited<ReturnType<typeof open>>) =>
    screen.getByTestId('home-card-pager').props.children;

  it('a new offer that lands first does not take its place, twice in a row', async () => {
    const screen = await open();
    expect(front(screen)).toEqual(['Pizza Roma']);

    await offersAre([burger, roma]);
    expect(front(screen)).toEqual(['Pizza Roma']);
    expect(screen.getByText(/5\.10/)).toBeTruthy();
    expect(screen.queryByText(/6\.20/)).toBeNull();
    // The new one is counted: it is the first of the two, the one in front the second.
    expect(pager(screen)).toBe('2 of 2');

    await offersAre([sushi, burger, roma]);
    expect(front(screen)).toEqual(['Pizza Roma']);
    expect(pager(screen)).toBe('3 of 3');
  });

  it('the arrows turn, and the card turned to stays when another offer lands', async () => {
    const screen = await open();
    await offersAre([burger, roma]);

    fireEvent.press(screen.getByTestId('home-card-next'));
    expect(front(screen)).toEqual(['Burger House']);
    expect(pager(screen)).toBe('1 of 2');
    fireEvent.press(screen.getByTestId('home-card-previous'));
    expect(front(screen)).toEqual(['Pizza Roma']);
    fireEvent.press(screen.getByTestId('home-card-previous'));
    expect(front(screen)).toEqual(['Burger House']);

    await offersAre([sushi, burger, roma]);
    expect(front(screen)).toEqual(['Burger House']);
  });

  it('when the offer in front ends, the first card shows', async () => {
    mockServerOffers = [sushi, burger, roma];
    const screen = await open();
    fireEvent.press(screen.getByTestId('home-card-next'));
    fireEvent.press(screen.getByTestId('home-card-next'));
    expect(front(screen)).toEqual(['Pizza Roma']);

    await offersAre([sushi, burger]);

    expect(front(screen)).toEqual(['Sushi Bar']);
    expect(pager(screen)).toBe('1 of 2');
  });

  it('turns from an offer to a job and stays there while nothing changes', async () => {
    mockServerJobs = [job];
    const screen = await open();
    expect(front(screen)).toEqual(['Pizza Roma']);

    fireEvent.press(screen.getByTestId('home-card-next'));
    await settle();

    expect(front(screen)).toEqual(['Taverna Job']);
    expect(pager(screen)).toBe('2 of 2');
  });

  it('a job in front gives way to a new offer', async () => {
    mockServerOffers = [];
    mockServerJobs = [job];
    const screen = await open();
    expect(front(screen)).toEqual(['Taverna Job']);

    await offersAre([burger]);

    expect(front(screen)).toEqual(['Burger House']);
  });

  it('a failed answer takes the rider back to its offer once, not at every later change', async () => {
    mockServerOffers = [burger, roma];
    const refused = new AxiosError('Refused');
    refused.response = {
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: {} as any,
      data: { result: [{ code: 'NEW_ONE', message: 'No room left.' }] },
    };
    mockAccept.mockRejectedValueOnce(refused);
    const screen = await open();
    fireEvent.press(screen.getByTestId('home-card-next'));
    act(() => {
      jest.advanceTimersByTime(500);
    });
    fireEvent(screen.getByTestId('offer-accept'), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
    await settle();
    expect(front(screen)).toEqual(['Pizza Roma']);

    // The rider turns to the other offer, then a third one lands.
    fireEvent.press(screen.getByTestId('home-card-next'));
    expect(front(screen)).toEqual(['Burger House']);
    await offersAre([sushi, burger, roma]);

    expect(front(screen)).toEqual(['Burger House']);
  });
  // A stack: two orders of one offer group share a card, and the second may arrive a moment after the first.
  const paired = (offered: Order): Order =>
    ({ ...offered, offerGroupId: 'g1' } as Order);

  it.each([
    ['first', [burger, roma]],
    ['last', [roma, burger]],
  ])(
    'the offer in front stays when its stack partner arrives, listed %s',
    async (_where, [one, two]) => {
      mockServerOffers = [sushi, paired(roma)];
      const screen = await open();
      fireEvent.press(screen.getByTestId('home-card-next'));
      expect(front(screen)).toEqual(['Pizza Roma']);

      await offersAre([sushi, paired(one!), paired(two!)]);

      // A pair's card shows both pays, not the restaurants' names.
      expect(screen.getByText(/5\.10/)).toBeTruthy();
      expect(screen.queryByText(/7\.30/)).toBeNull();
      expect(pager(screen)).toBe('2 of 2');

      // And it stays through the next change too.
      await offersAre([
        order('d', 'Another', 940),
        sushi,
        paired(one!),
        paired(two!),
      ]);
      expect(screen.getByText(/5\.10/)).toBeTruthy();
      expect(screen.queryByText(/9\.40/)).toBeNull();
      expect(pager(screen)).toBe('3 of 3');
    },
  );
});
