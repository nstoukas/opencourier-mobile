import React from 'react';
import {
  render,
  act,
  cleanup,
  fireEvent,
  within,
} from '@testing-library/react-native';
import { offerKeyOf } from '@app/services/offerPush/answeredOffers';
import {
  clearOfferAnswerResult,
  setAnswerProblem,
  setEndedOffer,
} from '@app/services/offerAnswerResult';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { HomeScreen } from './Home';
import { HomeCard } from '@app/components/HomeCard/HomeCard';
import { Order, StackStop, User, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';
import { NewOrderCell } from '@app/components/NewOrderCell/NewOrderCell';
import { StackOfferCell } from '@app/components/StackOfferCell/StackOfferCell';
import { AddOnOfferCell } from '@app/components/AddOnOfferCell/AddOnOfferCell';
import { OfferAnswers } from '@app/components/OfferAnswers/OfferAnswers';

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  const mockReact = require('react');
  return {
    ...actual,
    useIsFocused: () => true,
    useFocusEffect: (callback: () => void | (() => void)) => {
      mockReact.useEffect(() => {
        return callback();
      }, [callback]);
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
  useJobContact: () => ({
    data: { dispatchPhoneNumber: '+302421012345' },
    isLoading: false,
    refetch: jest.fn(),
  }),
}));

const mockUser: User = {
  id: 'courier-1',
  status: UserStatus.Online,
  deliverySetting: OrderSetting.manual,
  createdAt: new Date().toISOString(),
} as User;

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
  useDeliveryRoute: () => ({
    data: null,
    isLoading: false,
    isError: false,
  }),
}));

jest.mock('@app/hooks/usePickupPoints', () => ({
  usePickupPoints: () => ({
    data: [],
    isLoading: false,
  }),
}));

jest.mock('@app/hooks/useNavigateTo', () => ({
  useNavigateTo: () => jest.fn(),
}));

jest.mock('@app/services/socket', () => ({
  useConnectionStatus: () => 'connected',
}));

jest.mock('@app/hooks/useChat', () => ({
  useChatUnseen: () => 0,
}));

let mockHomeOrders = {
  dataSourceNew: [] as Order[],
  dataSourceInProgress: [] as Order[],
  serverInProgress: [] as Order[],
  handAnswerIds: [] as string[],
  timeLeftForOffer: jest.fn().mockReturnValue(30000),
  totalTimeForOffer: jest.fn().mockReturnValue(60000),
  waitedTimeForOffer: jest.fn().mockReturnValue(0),
  refetchNew: jest.fn(),
  refetchInProgress: jest.fn(),
  declineOrderFn: jest.fn(),
  acceptOrderFn: jest.fn(),
  isLoading: false,
};

jest.mock('@app/hooks/useHomeOrders', () => ({
  useHomeOrders: () => mockHomeOrders,
}));

describe('Home offer answers pinned in footer (Clause 6)', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    mockUser.status = UserStatus.Online;
    mockUser.deliverySetting = OrderSetting.manual;
  });

  afterEach(() => {
    cleanup();
    clearOfferAnswerResult();
    mockHomeOrders.handAnswerIds = [];
    mockHomeOrders.timeLeftForOffer.mockReturnValue(30000);
    queryClient.clear();
    jest.useRealTimers();
  });

  const renderHome = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <NavigationContainer>
          <HomeScreen
            navigation={{ navigate: jest.fn(), setOptions: jest.fn() } as any}
            route={{ key: 'home', name: 'Home' } as any}
          />
        </NavigationContainer>
      </QueryClientProvider>,
    );

  const singleOffer: Order = {
    id: 'single-offer-1',
    currencyCode: 'EUR',
    deliveryFee: 450,
    pickupLocation: { latitude: 39.36, longitude: 22.94 },
    dropoffLocation: { latitude: 39.37, longitude: 22.95 },
    pickupBusinessName: 'Pizza Roma',
    dropoffArea: 'Center',
  } as unknown as Order;

  // The panel's scrolling part holds the answers nowhere, and the time and
  // pay nowhere either (spec 0085, AC-1).
  const expectOutsideScroll = (screen: ReturnType<typeof renderHome>) => {
    const scroll = screen.getByTestId('home-card-scroll');
    for (const testID of ['offer-answers', 'offer-pay', 'offer-timer']) {
      expect(screen.getByTestId(testID)).toBeTruthy();
      expect(within(scroll).queryByTestId(testID)).toBeNull();
    }
  };

  it('pins OfferAnswers in footer with accept / accept_hold_hint for single offer, under the NewOrderCell', () => {
    mockHomeOrders.dataSourceNew = [singleOffer];
    mockHomeOrders.dataSourceInProgress = [];
    mockHomeOrders.serverInProgress = [];

    const screen = renderHome();
    const { UNSAFE_getByType, getByTestId, unmount } = screen;

    expect(UNSAFE_getByType(NewOrderCell)).toBeTruthy();

    // OfferAnswers is rendered in the footer
    const answers = UNSAFE_getByType(OfferAnswers);
    expect(answers.props.acceptLabel).toBe(i18n.t('translations:accept'));
    expect(answers.props.acceptHint).toBe(
      i18n.t('translations:accept_hold_hint'),
    );

    expectOutsideScroll(screen);

    // Holding Accept fires acceptOrderFn with the offer id
    // Past the half second in which a touch does nothing (spec 0088, AC-2).
    act(() => {
      jest.advanceTimersByTime(500);
    });
    const acceptBtn = getByTestId('offer-accept');
    fireEvent(acceptBtn, 'pressIn');
    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(mockHomeOrders.acceptOrderFn).toHaveBeenCalledWith('single-offer-1');

    // Holding Decline fires declineOrderFn with the offer id
    const declineBtn = getByTestId('offer-decline');
    fireEvent(declineBtn, 'pressIn');
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(mockHomeOrders.declineOrderFn).toHaveBeenCalledWith(
      'single-offer-1',
    );

    unmount();
  });

  it('pins OfferAnswers in footer with stack_offer_accept / stack_offer_hold_hint for pair offer, under the StackOfferCell', () => {
    const stops: StackStop[] = [
      { deliveryId: 'stack-1', stop: 'PICKUP' },
      { deliveryId: 'stack-2', stop: 'PICKUP' },
      { deliveryId: 'stack-1', stop: 'DROPOFF' },
      { deliveryId: 'stack-2', stop: 'DROPOFF' },
    ];
    const pair1: Order = {
      id: 'stack-1',
      offerGroupId: 'group-pair-1',
      stackStops: stops,
      currencyCode: 'EUR',
      deliveryFee: 400,
      pickupBusinessName: 'Pizza Roma',
      dropoffArea: 'Center',
    } as unknown as Order;
    const pair2: Order = {
      id: 'stack-2',
      offerGroupId: 'group-pair-1',
      stackStops: stops,
      currencyCode: 'EUR',
      deliveryFee: 420,
      pickupBusinessName: 'Burger House',
      dropoffArea: 'Port',
    } as unknown as Order;

    mockHomeOrders.dataSourceNew = [pair1, pair2];
    mockHomeOrders.dataSourceInProgress = [];
    mockHomeOrders.serverInProgress = [];

    const screen = renderHome();
    const { UNSAFE_getByType, getByTestId, unmount } = screen;

    expect(UNSAFE_getByType(StackOfferCell)).toBeTruthy();

    // OfferAnswers is rendered in footer and stack offer words
    const answers = UNSAFE_getByType(OfferAnswers);
    expect(answers.props.acceptLabel).toBe(
      i18n.t('translations:stack_offer_accept'),
    );
    expect(answers.props.acceptHint).toBe(
      i18n.t('translations:stack_offer_hold_hint'),
    );

    expectOutsideScroll(screen);

    // Screen reader activate action on Accept calls acceptOrderFn with pair1.id
    // Past the half second in which a touch does nothing (spec 0088, AC-2).
    act(() => {
      jest.advanceTimersByTime(500);
    });
    const acceptBtn = getByTestId('offer-accept');
    fireEvent(acceptBtn, 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
    expect(mockHomeOrders.acceptOrderFn).toHaveBeenCalledWith('stack-1');

    // Screen reader activate action on Decline calls declineOrderFn with pair1.id
    const declineBtn = getByTestId('offer-decline');
    fireEvent(declineBtn, 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
    expect(mockHomeOrders.declineOrderFn).toHaveBeenCalledWith('stack-1');

    unmount();
  });

  it('pins OfferAnswers in footer with add_on_offer_accept / add_on_offer_hold_hint for add on offer, under the AddOnOfferCell', () => {
    const heldJob: Order = {
      id: 'held-job-1',
      status: OrderStatus.dispatched,
      currencyCode: 'EUR',
      deliveryFee: 400,
    } as unknown as Order;

    const addOnStops: StackStop[] = [
      { deliveryId: 'held-job-1', stop: 'PICKUP' },
      { deliveryId: 'addon-offer-1', stop: 'PICKUP' },
      { deliveryId: 'held-job-1', stop: 'DROPOFF' },
      { deliveryId: 'addon-offer-1', stop: 'DROPOFF' },
    ];

    const addOnOffer: Order = {
      id: 'addon-offer-1',
      addOn: true,
      currencyCode: 'EUR',
      deliveryFee: 350,
      extraKm: 1.2,
      extraMinutes: 4,
      stackStops: addOnStops,
    } as unknown as Order;

    mockHomeOrders.dataSourceNew = [addOnOffer];
    mockHomeOrders.dataSourceInProgress = [heldJob];
    mockHomeOrders.serverInProgress = [heldJob];

    const screen = renderHome();
    const { UNSAFE_getByType, getByTestId, unmount } = screen;

    expect(UNSAFE_getByType(AddOnOfferCell)).toBeTruthy();

    // OfferAnswers is rendered in footer and add-on words
    const answers = UNSAFE_getByType(OfferAnswers);
    expect(answers.props.acceptLabel).toBe(
      i18n.t('translations:add_on_offer_accept'),
    );
    expect(answers.props.acceptHint).toBe(
      i18n.t('translations:add_on_offer_hold_hint'),
    );

    expectOutsideScroll(screen);

    // Holding Accept calls acceptOrderFn with addon id
    // Past the half second in which a touch does nothing (spec 0088, AC-2).
    act(() => {
      jest.advanceTimersByTime(500);
    });
    const acceptBtn = getByTestId('offer-accept');
    fireEvent(acceptBtn, 'pressIn');
    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(mockHomeOrders.acceptOrderFn).toHaveBeenCalledWith('addon-offer-1');

    // Holding Decline calls declineOrderFn with addon id
    const declineBtn = getByTestId('offer-decline');
    fireEvent(declineBtn, 'pressIn');
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(mockHomeOrders.declineOrderFn).toHaveBeenCalledWith('addon-offer-1');

    unmount();
  });

  describe('the fixed top and the red box (spec 0085, AC-1, AC-3, AC-9)', () => {
    const offerAt = (id: string, extra: Partial<Order> = {}): Order =>
      ({
        ...singleOffer,
        id,
        offeredAt: '2026-12-23T10:00:00.000Z',
        totalCompensation: 550,
        ...extra,
      } as Order);
    const first = offerAt('offer-a', { pickupBusinessName: 'Pizza Roma' });
    const other = offerAt('offer-b', { pickupBusinessName: 'Burger House' });

    const home = () => (
      <QueryClientProvider client={queryClient}>
        <NavigationContainer>
          <HomeScreen
            navigation={{ navigate: jest.fn(), setOptions: jest.fn() } as any}
            route={{ key: 'home', name: 'Home' } as any}
          />
        </NavigationContainer>
      </QueryClientProvider>
    );

    beforeEach(() => {
      mockHomeOrders.dataSourceNew = [first, other];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
    });

    const fail = (order: Order, title: string) =>
      act(() => {
        setAnswerProblem({
          offerKeys: [offerKeyOf(order.id, order.offeredAt)],
          title,
        });
      });

    it('the "offer has ended" notice goes when the same order is offered again, not before', () => {
      const screen = render(home());
      act(() => {
        setEndedOffer({ id: first.id, title: 'This offer has ended' });
      });
      expect(screen.getByText('This offer has ended')).toBeTruthy();

      mockHomeOrders.dataSourceNew = [other];
      screen.rerender(home());
      expect(screen.getByText('This offer has ended')).toBeTruthy();

      mockHomeOrders.dataSourceNew = [
        { ...first, offeredAt: '2026-12-23T11:00:00.000Z' },
        other,
      ];
      screen.rerender(home());

      expect(screen.queryByText('This offer has ended')).toBeNull();
    });

    it('the pager goes around, from the last card to the first', () => {
      const screen = render(home());

      fireEvent.press(screen.getByTestId('home-card-next'));
      expect(screen.getByText('Burger House')).toBeTruthy();
      fireEvent.press(screen.getByTestId('home-card-next'));
      expect(screen.getByText('Pizza Roma')).toBeTruthy();
      fireEvent.press(screen.getByTestId('home-card-previous'));
      expect(screen.getByText('Burger House')).toBeTruthy();
    });

    it('shows the box first in the details, only on the offer it is about', () => {
      const screen = render(home());

      fail(first, 'Refused for Pizza Roma');

      const scroll = screen.getByTestId('home-card-scroll');
      expect(within(scroll).getByTestId('offer-answer-error')).toBeTruthy();
      const json = JSON.stringify(screen.toJSON());
      expect(json.indexOf('Refused for Pizza Roma')).toBeLessThan(
        json.indexOf('"offer-card"'),
      );

      fireEvent.press(screen.getByTestId('home-card-next'));
      expect(screen.queryByTestId('offer-answer-error')).toBeNull();
      fireEvent.press(screen.getByTestId('home-card-previous'));
      expect(screen.getByTestId('offer-answer-error')).toBeTruthy();
    });

    it('goes to the card the failure is about', () => {
      const screen = render(home());

      fail(other, 'Refused for Burger House');

      expect(screen.getByText('Burger House')).toBeTruthy();
      expect(screen.getByText('Refused for Burger House')).toBeTruthy();
    });

    it('a new offer of the same order shows no box', () => {
      const screen = render(home());
      fail(first, 'Refused');

      mockHomeOrders.dataSourceNew = [
        { ...first, offeredAt: '2026-12-23T11:00:00.000Z' },
      ];
      screen.rerender(home());

      expect(screen.queryByTestId('offer-answer-error')).toBeNull();
    });

    it('asks HomeCard to scroll back to the top with the failure itself', () => {
      const screen = render(home());
      fail(first, 'Refused');

      expect(
        screen.UNSAFE_getByType(HomeCard).props.scrollToTopKey,
      ).toMatchObject({ title: 'Refused' });

      fireEvent.press(screen.getByTestId('home-card-next'));
      expect(screen.UNSAFE_getByType(HomeCard).props.scrollToTopKey).toBeNull();
    });

    it('starts the time again for a new offer', () => {
      mockHomeOrders.dataSourceNew = [first];
      mockHomeOrders.timeLeftForOffer.mockReturnValue(30000);
      const screen = render(home());
      expect(screen.getByText('Ends in 30 s')).toBeTruthy();

      mockHomeOrders.timeLeftForOffer.mockReturnValue(50000);
      mockHomeOrders.dataSourceNew = [
        { ...first, offeredAt: '2026-12-23T11:00:00.000Z' },
      ];
      screen.rerender(home());

      expect(screen.getByText('Ends in 50 s')).toBeTruthy();
    });

    it('shows the time to a rider on auto accept whose phone could not take the offer', () => {
      mockUser.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [first];
      mockHomeOrders.handAnswerIds = [first.id];

      const screen = render(home());

      expect(screen.getByText('Ends in 30 s')).toBeTruthy();
      expect(screen.getByTestId('offer-timer-bar')).toBeTruthy();
    });
  });
});
