import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Linking } from 'react-native';
import {
  render,
  act,
  fireEvent,
  cleanup,
  within,
  waitFor,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MapView from 'react-native-maps';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { HomeScreen } from './Home';
import { Order, User, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';
import { InProgressCell } from '@app/components/InProgressCell/InProgressCell';
import { NewOrderCell } from '@app/components/NewOrderCell/NewOrderCell';
import { StackOfferCell } from '@app/components/StackOfferCell/StackOfferCell';
import { AddOnOfferCell } from '@app/components/AddOnOfferCell/AddOnOfferCell';
import { OfferAnswers } from '@app/components/OfferAnswers/OfferAnswers';
import { StackStopList } from '@app/components/StackStopList/StackStopList';
import { RouteMap } from '@app/components/RouteMap/RouteMap';
import { HomeBar } from '@app/components/HomeBar/HomeBar';
import { MapNotices } from '@app/components/MapNotices/MapNotices';
import { HomeCard } from '@app/components/HomeCard/HomeCard';
import { JobFooter } from '@app/components/JobFooter/JobFooter';
import ButtonSwipe from '@app/components/ButtonSwipe/ButtonSwipe';
import { CUSTOMER_SMS_PRESETS, smsUrl } from '@app/utilities/jobContact';
import { TabScreens } from '@app/navigation/tabs/types';
import { MainScreens } from '@app/navigation/main/types';
import { RootScreen } from '@app/navigation/types';
import * as dialogModule from '@app/services/dialog';
import { RouteLeg, RouteLegKind, StackRoute } from '@app/types/route';
import { QueryKeys } from '@app/utilities/queryKeys';
import { client as api } from '@app/services/Client';
import { useJobContact } from '@app/hooks/useJobContact';
import { services } from '@app/services/service';
import * as mapPreferences from '@app/services/mapPreferences';
import * as ownPositionModule from '@app/services/ownPosition';
import * as useSosModule from '@app/hooks/useSos';
import { resetSosStoreForTests, startSos } from '@app/services/sosStore';
import Geolocation from 'react-native-geolocation-service';
import * as shiftsApi from '@app/services/shifts/shiftsApi';

let mockIsFocused = true;
let mockLocationPermission = true;

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  const mockReact = require('react');
  return {
    ...actual,
    useIsFocused: () => mockIsFocused,
    useFocusEffect: (callback: () => void | (() => void)) => {
      mockReact.useEffect(() => {
        return callback();
      }, [callback]);
    },
  };
});

let mockDispatchState: any = {
  current: null,
  next: null,
};

jest.mock('@app/hooks/useDispatchState', () => ({
  useDispatchState: jest.fn(() => ({
    data: mockDispatchState,
    isLoading: false,
    refetch: jest.fn(),
  })),
  useIsDispatchStopped: jest.fn(() => Boolean(mockDispatchState?.current)),
}));

let mockJobContact: any = {
  dispatchPhoneNumber: '+302421012345',
};

jest.mock('@app/hooks/useJobContact', () => ({
  useJobContact: jest.fn(() => ({
    data: mockJobContact,
    isLoading: false,
    refetch: jest.fn(),
  })),
}));

let mockUser: User | undefined = {
  id: 'courier-1',
  status: UserStatus.Online,
  deliverySetting: OrderSetting.manual,
  createdAt: new Date().toISOString(),
} as User;

const mockUpdateStatus = jest.fn();

jest.mock('@app/hooks/useUser', () => () => ({
  user: mockUser,
  isLoading: false,
  updateStatus: mockUpdateStatus,
}));

jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: mockLocationPermission,
    requestLocationPermission: jest.fn(),
  }),
}));

const mockOffer: Order = {
  id: 'offer-999',
  offeredAt: '2026-11-02T10:00:00.000Z',
  totalCompensation: 500,
  pickupLocation: { latitude: 39.36, longitude: 22.94 },
  dropoffLocation: { latitude: 39.37, longitude: 22.95 },
  pickupLocationFormattedAddress: 'Offer Restaurant',
  dropoffLocationFormattedAddress: 'Offer Customer',
} as unknown as Order;

const mockJob: Order = {
  id: 'job-123',
  status: OrderStatus.dispatched,
  pickupLocation: { latitude: 39.36, longitude: 22.94 },
  dropoffLocation: { latitude: 39.37, longitude: 22.95 },
  pickupPhoneNumber: '111222333',
  dropoffPhoneNumber: '444555666',
  orderItems: [],
} as unknown as Order;

let mockHomeOrders = {
  dataSourceNew: [] as Order[],
  dataSourceInProgress: [mockJob] as Order[],
  handAnswerIds: [] as string[],
  serverInProgress: [mockJob] as Order[],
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

const mockRouteLegs: RouteLeg[] = [
  {
    kind: RouteLegKind.RiderToPickup,
    distanceMetres: 1200,
    durationSeconds: 240,
    points: [
      { latitude: 39.3622, longitude: 22.9425 },
      { latitude: 39.365, longitude: 22.945 },
    ],
  },
  {
    kind: RouteLegKind.PickupToDropoff,
    distanceMetres: 2900,
    durationSeconds: 300,
    points: [
      { latitude: 39.365, longitude: 22.945 },
      { latitude: 39.37, longitude: 22.95 },
    ],
  },
];

const OFFER_STATUS = 'ASSIGNING_COURIER';

const mockStackRoute: StackRoute = {
  legs: [
    {
      kind: RouteLegKind.BetweenStops,
      distanceMetres: 1200,
      durationSeconds: 240,
      points: [
        { latitude: 39.3622, longitude: 22.9425 },
        { latitude: 39.365, longitude: 22.945 },
      ],
      toStopNumber: 1,
    },
  ],
  stops: [
    {
      number: 1,
      deliveryId: 'job-123',
      stop: 'PICKUP',
      latitude: 39.36,
      longitude: 22.94,
      done: false,
    },
    {
      number: 2,
      deliveryId: 'offer-addon-1',
      stop: 'PICKUP',
      latitude: 39.37,
      longitude: 22.95,
      done: false,
    },
  ],
};

describe('HomeScreen (spec 0018, AC-5 to AC-15)', () => {
  const mockNav = {
    navigate: jest.fn(),
    setOptions: jest.fn(),
  } as any;
  const mockRoute = {
    key: 'home-key',
    name: TabScreens.Home,
    params: undefined,
  } as any;

  let openURLSpy: jest.SpyInstance;
  let canOpenURLSpy: jest.SpyInstance;
  let testQueryClient: QueryClient;
  let getDeliveryRouteSpy: jest.SpyInstance;
  let getPickupPointsSpy: jest.SpyInstance;
  let getStackRouteSpy: jest.SpyInstance;

  beforeEach(async () => {
    resetSosStoreForTests();
    await AsyncStorage.clear();
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockIsFocused = true;
    mockLocationPermission = true;
    mockDispatchState = { current: null, next: null };
    mockJobContact = { dispatchPhoneNumber: '+302421012345' };
    testQueryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    mockUser = {
      id: 'courier-1',
      status: UserStatus.Online,
      deliverySetting: OrderSetting.manual,
      createdAt: new Date().toISOString(),
    } as User;
    mockHomeOrders = {
      dataSourceNew: [],
      dataSourceInProgress: [mockJob],
      handAnswerIds: [],
      serverInProgress: [mockJob],
      timeLeftForOffer: jest.fn().mockReturnValue(30000),
      totalTimeForOffer: jest.fn().mockReturnValue(60000),
      waitedTimeForOffer: jest.fn().mockReturnValue(0),
      refetchNew: jest.fn(),
      refetchInProgress: jest.fn(),
      declineOrderFn: jest.fn(),
      acceptOrderFn: jest.fn(),
      isLoading: false,
    };
    openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
    canOpenURLSpy = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    getDeliveryRouteSpy = jest
      .spyOn(services.routeService, 'getDeliveryRoute')
      .mockResolvedValue(mockRouteLegs);
    getPickupPointsSpy = jest
      .spyOn(services.routeService, 'getPickupPoints')
      .mockResolvedValue([]);
    getStackRouteSpy = jest
      .spyOn(services.routeService, 'getStackRoute')
      .mockResolvedValue(mockStackRoute);
    jest
      .spyOn(mapPreferences, 'getRestaurantLayerChoice')
      .mockResolvedValue(null);
    ownPositionModule.setOwnPosition({ latitude: 39.3622, longitude: 22.9425 });
  });

  afterEach(async () => {
    cleanup();
    // Flush pending fetches and zero-delay notify timers under fake timers so an in-flight
    // route query cannot schedule a real 5-minute gcTime timer after jest.useRealTimers().
    await act(async () => {
      await jest.advanceTimersByTimeAsync(0);
    });
    openURLSpy.mockRestore();
    canOpenURLSpy.mockRestore();
    getDeliveryRouteSpy.mockRestore();
    getPickupPointsSpy.mockRestore();
    getStackRouteSpy.mockRestore();
    testQueryClient.clear();
    jest.clearAllTimers();
    ownPositionModule.setOwnPosition(null);
    jest.useRealTimers();
  });

  const renderHome = () =>
    render(
      <QueryClientProvider client={testQueryClient}>
        <NavigationContainer>
          <HomeScreen navigation={mockNav} route={mockRoute} />
        </NavigationContainer>
      </QueryClientProvider>,
    );

  describe('Card states with no offers or jobs (Pin 6, spec 0084 AC-7)', () => {
    it('with status ONLINE shows "Waiting for offers", Last call button, and Go offline button', () => {
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockUser!.status = UserStatus.Online;

      const { getByTestId, getByText } = renderHome();

      expect(getByTestId('home-card-words')).toBeTruthy();
      expect(getByText(i18n.t('translations:waiting_for_offers'))).toBeTruthy();
      expect(getByText(i18n.t('translations:last_call_button'))).toBeTruthy();
      expect(getByText(i18n.t('translations:go_offline'))).toBeTruthy();
    });

    it('with status LAST_CALL shows "Last Call", ending_soon line, Stay online button, and Go offline button', () => {
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockUser!.status = UserStatus.LastCall;

      const { getByTestId, getByText } = renderHome();

      expect(getByTestId('home-card-last_call')).toBeTruthy();
      expect(getByTestId('home-card-words')).toBeTruthy();
      expect(getByText(i18n.t('translations:ending_soon'))).toBeTruthy();
      expect(getByText(i18n.t('translations:stay_online'))).toBeTruthy();
      expect(getByText(i18n.t('translations:go_offline'))).toBeTruthy();
    });

    it('with status OFFLINE shows "You are offline" and the "Slide to go online" swipe', () => {
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockUser!.status = UserStatus.Offline;

      const { getByText, UNSAFE_getByType } = renderHome();

      expect(
        getByText(i18n.t('translations:offline_panel_title')),
      ).toBeTruthy();
      expect(getByText(i18n.t('translations:slide_to_online'))).toBeTruthy();
      const swipe = UNSAFE_getByType(ButtonSwipe);
      expect(swipe.props.title).toBe(i18n.t('translations:slide_to_online'));
    });
  });

  describe('Offers and jobs in the card (Pin 6, AC-8)', () => {
    it('shows NewOrderCell with Accept swipe and Decline button when an offer is present, before any job', () => {
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const { UNSAFE_getByType, UNSAFE_queryByType } = renderHome();

      // Offer cell is shown
      expect(UNSAFE_getByType(NewOrderCell)).toBeTruthy();
      // Job cell is NOT shown since offer comes first
      expect(UNSAFE_queryByType(InProgressCell)).toBeNull();
    });

    it('renders NewOrderCell without onCopyCustomer, onCopyRestaurant, toRestaurant, toCustomer or routeUnavailable (Pin 6, spec 0019, AC-3)', () => {
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];

      const { UNSAFE_getByType } = renderHome();

      const cell = UNSAFE_getByType(NewOrderCell);
      expect(cell).toBeTruthy();
      expect('onCopyCustomer' in cell.props).toBe(false);
      expect('onCopyRestaurant' in cell.props).toBe(false);
      expect('toRestaurant' in cell.props).toBe(false);
      expect('toCustomer' in cell.props).toBe(false);
      expect('routeUnavailable' in cell.props).toBe(false);
    });

    it('a rider on auto accept sees no offer card', () => {
      mockUser!.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const { UNSAFE_queryByType, UNSAFE_getByType } = renderHome();

      // Offer cell is hidden
      expect(UNSAFE_queryByType(NewOrderCell)).toBeNull();
      // Job cell is shown instead
      expect(UNSAFE_getByType(InProgressCell)).toBeTruthy();
    });

    it('shows a single offer card to a rider on auto accept when order is in handAnswerIds (row 130)', () => {
      mockUser!.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockHomeOrders.handAnswerIds = [mockOffer.id];

      const { UNSAFE_getByType, UNSAFE_queryByType, unmount } = renderHome();

      // Offer cell is shown because mockOffer is in handAnswerIds
      const cell = UNSAFE_getByType(NewOrderCell);
      expect(cell).toBeTruthy();
      expect(cell.props.order.id).toBe(mockOffer.id);
      expect(UNSAFE_queryByType(InProgressCell)).toBeNull();

      // Rider can accept or decline by hand
      const answers = UNSAFE_getByType(OfferAnswers);
      act(() => {
        answers.props.onAccept(mockOffer);
      });
      expect(mockHomeOrders.acceptOrderFn).toHaveBeenCalledWith(mockOffer.id);

      act(() => {
        answers.props.onDecline(mockOffer);
      });
      expect(mockHomeOrders.declineOrderFn).toHaveBeenCalledWith(mockOffer.id);

      unmount();
    });

    it('hides a single offer card from a rider on auto accept when order is not in handAnswerIds (row 130)', () => {
      mockUser!.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockHomeOrders.handAnswerIds = [];

      const { UNSAFE_queryByType, unmount } = renderHome();

      // Offer cell is hidden
      expect(UNSAFE_queryByType(NewOrderCell)).toBeNull();
      unmount();
    });

    it('shows the time and its bar to a rider on auto accept with order in handAnswerIds (decision 130.3; spec 0085, AC-3)', () => {
      mockUser!.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockHomeOrders.handAnswerIds = [mockOffer.id];

      const { getByText, getByTestId, unmount } = renderHome();

      expect(getByText('Ends in 30 s')).toBeTruthy();
      expect(getByTestId('offer-timer-bar')).toBeTruthy();

      unmount();
    });

    it('with two items shows "1 of 2", next/previous moves between them, and resets to first on list change', async () => {
      const job2: Order = { ...mockJob, id: 'job-456' };
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob, job2];
      mockHomeOrders.serverInProgress = [mockJob, job2];

      const { getByTestId, getByText, queryByText, rerender } = renderHome();

      // Pager shows "1 of 2"
      expect(getByTestId('home-card-pager')).toBeTruthy();
      expect(
        getByText(
          i18n.t('translations:card_position', { position: 1, count: 2 }),
        ),
      ).toBeTruthy();

      // Tap next
      fireEvent.press(getByTestId('home-card-next'));
      expect(
        getByText(
          i18n.t('translations:card_position', { position: 2, count: 2 }),
        ),
      ).toBeTruthy();

      // Tap previous
      fireEvent.press(getByTestId('home-card-previous'));
      expect(
        getByText(
          i18n.t('translations:card_position', { position: 1, count: 2 }),
        ),
      ).toBeTruthy();

      // Move to second position, then update the list
      fireEvent.press(getByTestId('home-card-next'));
      expect(
        getByText(
          i18n.t('translations:card_position', { position: 2, count: 2 }),
        ),
      ).toBeTruthy();

      // List changes (e.g. job finishes, replaced by single job)
      mockHomeOrders.dataSourceInProgress = [job2];
      mockHomeOrders.serverInProgress = [job2];

      rerender(
        <QueryClientProvider client={testQueryClient}>
          <NavigationContainer>
            <HomeScreen navigation={mockNav} route={mockRoute} />
          </NavigationContainer>
        </QueryClientProvider>,
      );

      // Now single job: pager is gone
      expect(queryByText(/of 2/)).toBeNull();
    });

    it('home has no tabs and no History', () => {
      const { queryByText } = renderHome();

      expect(queryByText(/history/i)).toBeNull();
      expect(queryByText(/in progress/i)).toBeNull();
      expect(queryByText(/new orders/i)).toBeNull();
    });
  });

  describe('Top bar, routes, and notices (Pin 6, spec 0084 AC-2, AC-5, AC-19)', () => {
    it('HomeBar replaces avatar and connection dot, has no menu button, opens StatusSheet, and renders notices under it', () => {
      mockDispatchState = {
        current: {
          reason: 'STORM',
          startsAt: '2026-11-01T10:00:00Z',
          message: 'Dispatch stopped for storm',
        },
        next: null,
      };

      const { getByTestId, queryByTestId, getByText } = renderHome();

      expect(getByTestId('home-bar')).toBeTruthy();
      // Avatar and connection dot left Home (spec 0084, AC-2).
      expect(queryByTestId('profile-badge')).toBeNull();
      expect(queryByTestId('connection-dot')).toBeNull();

      // No menu button (spec 0088, AC-13); status button opens StatusSheet (AC-5).
      expect(queryByTestId('home-menu-button')).toBeNull();

      fireEvent.press(getByTestId('home-status-button'));
      expect(mockNav.navigate).toHaveBeenCalledWith(RootScreen.StatusSheet);

      expect(getByTestId('notice-dispatch-stopped')).toBeTruthy();
      expect(getByText('Dispatch stopped for storm')).toBeTruthy();
    });

    it('opens StatusSheet from the bar while holding a job and while an offer is on screen (AC-5)', () => {
      // Holding a job: status button opens StatusSheet.
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];
      const jobView = renderHome();
      fireEvent.press(jobView.getByTestId('home-status-button'));
      expect(mockNav.navigate).toHaveBeenCalledWith(RootScreen.StatusSheet);
      jobView.unmount();

      // Offer on screen: status button still opens StatusSheet.
      mockNav.navigate.mockClear();
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      const offerView = renderHome();
      fireEvent.press(offerView.getByTestId('home-status-button'));
      expect(mockNav.navigate).toHaveBeenCalledWith(RootScreen.StatusSheet);
      offerView.unmount();
    });

    it('requests the route with server status of shown job and feeds legs to RouteMap and InProgressCell', async () => {
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [
        { ...mockJob, status: OrderStatus.dispatched },
      ];

      const component = renderHome();

      // Route requested for delivery id
      expect(getDeliveryRouteSpy).toHaveBeenCalledWith(mockJob.id);

      await waitFor(() => {
        const routeMap = component.UNSAFE_getByType(RouteMap);
        expect(routeMap.props.legs.length).toBeGreaterThan(0);
      });

      // InProgressCell receives formatted km and minutes
      const cell = component.UNSAFE_getByType(InProgressCell);
      expect(cell.props.toRestaurant).toEqual({ km: '1.2', minutes: 4 });
      expect(cell.props.toCustomer).toEqual({ km: '2.9', minutes: 5 });

      // JobFooter is rendered in HomeCard footer slot outside ScrollView (spec 0021, AC-9)
      const homeCard = component.UNSAFE_getByType(HomeCard);
      expect(homeCard.props.footer).toBeTruthy();
      const jobFooter = component.UNSAFE_getByType(JobFooter);
      expect(jobFooter.props.order.id).toBe(mockJob.id);
    });

    it('keeps the line, km and minutes of a rider who has moved 400 m along the route (row 373)', async () => {
      const start = { latitude: 39.3622, longitude: 22.9425 };
      // 2000 m due north, and 400 m along it.
      const degreesPerMetre = 180 / (Math.PI * 6371000);
      const north = (metres: number) => ({
        latitude: start.latitude + metres * degreesPerMetre,
        longitude: start.longitude,
      });
      getDeliveryRouteSpy.mockResolvedValue([
        {
          kind: RouteLegKind.RiderToPickup,
          distanceMetres: 2000,
          durationSeconds: 600,
          points: [start, north(2000)],
        },
      ]);
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [
        { ...mockJob, status: OrderStatus.dispatched },
      ];

      const component = renderHome();
      await waitFor(() => {
        expect(
          component.UNSAFE_getByType(InProgressCell).props.toRestaurant,
        ).toEqual({ km: '2.0', minutes: 10 });
      });

      act(() => {
        ownPositionModule.setOwnPosition(north(400));
      });

      expect(
        component.UNSAFE_getByType(InProgressCell).props.toRestaurant,
      ).toEqual({ km: '1.6', minutes: 8 });
      expect(component.UNSAFE_getByType(RouteMap).props.legs).toHaveLength(1);
    });

    it('hands the notices where the bar ends, so they know the room above the panel (row 403)', () => {
      const component = renderHome();
      act(() => {
        component.UNSAFE_getByType(HomeBar).props.onBarBottom(123);
      });

      expect(component.UNSAFE_getByType(MapNotices).props.barBottom).toBe(123);
    });

    it('shows "Route not available" as a notice (not in the job card) when route query fails with no data (AC-19)', async () => {
      getDeliveryRouteSpy.mockRejectedValue(
        new Error('503 Service Unavailable'),
      );
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const { getByTestId, queryByTestId, getByText } = renderHome();

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });
      }

      // Notice appears with "Navigation still works" for a job; job card has no route-unavailable line.
      expect(queryByTestId('route-unavailable')).toBeNull();
      expect(getByTestId('notice-route')).toBeTruthy();
      expect(
        getByText(i18n.t('translations:route_not_available')),
      ).toBeTruthy();
      expect(
        getByText(i18n.t('translations:route_navigation_works')),
      ).toBeTruthy();
    });

    it('shows "Route not available" with NO second line when an offer route fails with no data (AC-19)', async () => {
      getDeliveryRouteSpy.mockRejectedValue(
        new Error('503 Service Unavailable'),
      );
      mockHomeOrders.dataSourceNew = [mockOffer];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];

      const { getByTestId, getByText, queryByText } = renderHome();

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });
      }

      expect(getByTestId('notice-route')).toBeTruthy();
      expect(
        getByText(i18n.t('translations:route_not_available')),
      ).toBeTruthy();
      expect(
        queryByText(i18n.t('translations:route_navigation_works')),
      ).toBeNull();
    });

    it('shows no "Route not available" notice while a route is still loading (AC-19)', () => {
      // Never-resolving promise keeps the route query in loading state.
      getDeliveryRouteSpy.mockReturnValue(new Promise(() => {}));
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const { queryByTestId } = renderHome();
      expect(queryByTestId('notice-route')).toBeNull();
    });
  });

  describe('Contact controls from the job card (preserved from row 72)', () => {
    it('wires onCallCustomer and onCallRestaurant to phone urls', async () => {
      const { UNSAFE_getByType } = renderHome();

      const cell = UNSAFE_getByType(InProgressCell);
      await act(async () => {
        cell.props.onCallCustomer(mockJob);
      });
      expect(openURLSpy).toHaveBeenCalledWith('tel:444555666');

      await act(async () => {
        cell.props.jobActions.onCallRestaurant(mockJob);
      });
      expect(openURLSpy).toHaveBeenCalledWith('tel:111222333');
    });

    it('wires onCallDispatch when dispatchPhoneNumber is set', async () => {
      const { UNSAFE_getByType } = renderHome();

      const footer = UNSAFE_getByType(JobFooter);
      expect(footer.props.onCallDispatch).toBeDefined();

      await act(async () => {
        footer.props.onCallDispatch!();
      });
      expect(openURLSpy).toHaveBeenCalledWith('tel:+302421012345');
    });

    it('wires onReportProduct to navigate to ReportProduct screen with the order (spec 0032, AC-9)', async () => {
      const { UNSAFE_getByType } = renderHome();

      const footer = UNSAFE_getByType(JobFooter);
      expect(footer.props.onReportProduct).toBeDefined();

      await act(async () => {
        footer.props.onReportProduct!(mockJob);
      });
      expect(mockNav.navigate).toHaveBeenCalledWith(MainScreens.ReportProduct, {
        order: mockJob,
      });
    });

    it('wires onReportIssue to navigate to ReportIssue screen with the order', async () => {
      const { UNSAFE_getByType } = renderHome();

      const footer = UNSAFE_getByType(JobFooter);
      expect(footer.props.onReportIssue).toBeDefined();

      await act(async () => {
        footer.props.onReportIssue!(mockJob);
      });
      expect(mockNav.navigate).toHaveBeenCalledWith(MainScreens.ReportIssue, {
        order: mockJob,
      });
    });

    it('wires onLeaveWait and leavingWait to the job’s actions (spec 0033, AC-6)', () => {
      const { UNSAFE_getByType } = renderHome();

      const footer = UNSAFE_getByType(JobFooter);
      expect(footer.props.onLeaveWait).toBeDefined();
      expect(footer.props.leavingWait).toBe(false);
    });

    it('wires the hand back and the split to the job’s actions (spec 0020, spec 0047)', async () => {
      const { UNSAFE_getByType } = renderHome();

      const actions = UNSAFE_getByType(JobFooter);
      expect(typeof actions.props.onHandBack).toBe('function');
      expect(actions.props.handingBack).toBe(false);
      expect(typeof actions.props.onLeaveSplit).toBe('function');
      expect(actions.props.splitBusy).toBe(false);

      await act(async () => {
        actions.props.onRequestSplit!(mockJob);
      });
      expect(mockNav.navigate).toHaveBeenCalledWith(MainScreens.RequestSplit, {
        order: mockJob,
      });
    });

    // Row 363: the real contact hook here, so the setting travels from the server's answer to the question.
    it.each([
      [true, 'You are paid for the trip and the wait.'],
      [false, 'You are paid for the trip.'],
    ])(
      'leaving a split nobody answered: waitPayOn %s from config/contact reaches the question',
      async (waitPayOn, ending) => {
        const contactHook = jest.mocked(useJobContact);
        const faked = contactHook.getMockImplementation()!;
        contactHook.mockImplementation(
          jest.requireActual('@app/hooks/useJobContact').useJobContact,
        );
        const get = jest.spyOn(api, 'get').mockImplementation((url: string) =>
          url === 'config/contact'
            ? Promise.resolve({
                data: { result: { dispatchPhoneNumber: null, waitPayOn } },
              })
            : new Promise<never>(() => {}),
        );
        const ask = jest
          .spyOn(dialogModule, 'showDialog')
          .mockImplementation(() => {});
        try {
          const held = {
            ...mockJob,
            status: OrderStatus.courier_arrived_at_pickup_location,
            splitRequest: { id: 'split-1', status: 'OPEN' },
            splitCreatedAtOnPhone: Date.now() - 600_000,
            splitLeaveFromOnPhone: Date.now() - 1000,
          } as unknown as Order;
          mockHomeOrders.dataSourceInProgress = [held];
          mockHomeOrders.serverInProgress = [held];
          const { getByText, unmount } = renderHome();
          await act(async () => {
            await jest.advanceTimersByTimeAsync(1);
          });

          fireEvent.press(getByText(i18n.t('translations:split_leave_button')));
          expect(ask).toHaveBeenCalledTimes(1);
          expect(ask.mock.calls[0][0].body).toMatch(
            new RegExp(`right boxes\\. ${ending}$`),
          );
          unmount();
        } finally {
          ask.mockRestore();
          get.mockRestore();
          contactHook.mockImplementation(faked);
        }
      },
    );

    // Row 138 and spec 0086: the actions sit behind one ⋯ button on the panel; the footer under it
    // takes the same job actions, for the timed buttons and the swipe.
    it('draws the ⋯ button for the shown job inside the job panel, and gives panel and footer the same actions', () => {
      const { UNSAFE_getByType, getByTestId, queryByTestId } = renderHome();

      const cell = UNSAFE_getByType(InProgressCell);
      const footer = UNSAFE_getByType(JobFooter);
      expect(footer.props.order.id).toBe(cell.props.order.id);
      // The footer also hears of the other order of a pair (row 362); a single job has none.
      const { partner, partnerHandingBack, ...shared } = footer.props;
      expect(partner).toBeUndefined();
      expect(partnerHandingBack).toBe(false);
      expect(Object.keys(shared).sort()).toEqual(
        Object.keys(cell.props.jobActions).sort(),
      );
      expect(getByTestId('job-actions-button')).toBeTruthy();
      // Closed until tapped: no row is on screen.
      expect(queryByTestId('job-actions-sheet')).toBeNull();
      expect(queryByTestId(/^job-action-/)).toBeNull();
      expect(
        within(getByTestId('job-footer')).queryByTestId('job-actions-button'),
      ).toBeNull();
    });

    it('a tap on ⋯ opens the sheet, and choosing Report a problem opens the report and closes it', async () => {
      const { getByTestId, queryByTestId } = renderHome();

      fireEvent.press(getByTestId('job-actions-button'));
      const sheet = getByTestId('job-actions-sheet');
      expect(
        within(sheet).getByText(i18n.t('translations:job_actions_title')),
      ).toBeTruthy();

      await act(async () => {
        fireEvent.press(getByTestId('job-action-report'));
      });

      expect(mockNav.navigate).toHaveBeenCalledWith(MainScreens.ReportIssue, {
        order: expect.objectContaining({ id: mockJob.id }),
      });
      expect(queryByTestId('job-actions-sheet')).toBeNull();
    });

    it('opens the phone’s message app with the ready text the panel picked (AC-16)', async () => {
      const { UNSAFE_getByType } = renderHome();

      const cell = UNSAFE_getByType(InProgressCell);
      await act(async () => {
        cell.props.onTextCustomer(mockJob, CUSTOMER_SMS_PRESETS[0].body);
      });

      expect(openURLSpy).toHaveBeenCalledWith(
        smsUrl('444555666', CUSTOMER_SMS_PRESETS[0].body),
      );
    });
  });

  describe('User deliverySetting safety', () => {
    it('renders safely when user is undefined (no crash on deliverySetting)', () => {
      mockUser = undefined;
      const errorSpy = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      expect(() => {
        renderHome();
      }).not.toThrow();

      errorSpy.mockRestore();
    });
  });

  describe('one shot getCurrentPosition on focus (spec 0018 AC-5, review nit)', () => {
    it('runs on focus only when rider is Offline with no job and has permission', () => {
      mockUser!.status = UserStatus.Offline;
      mockHomeOrders.dataSourceInProgress = [];
      mockLocationPermission = true;

      renderHome();

      expect(Geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
    });

    it('does NOT run when rider is Online', () => {
      mockUser!.status = UserStatus.Online;
      mockHomeOrders.dataSourceInProgress = [];
      mockLocationPermission = true;

      renderHome();

      expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
    });

    it('does NOT run when rider is on Last call', () => {
      mockUser!.status = UserStatus.LastCall;
      mockHomeOrders.dataSourceInProgress = [];
      mockLocationPermission = true;

      renderHome();

      expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
    });

    it('does NOT run when rider is holding a job', () => {
      mockUser!.status = UserStatus.Offline;
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockLocationPermission = true;

      renderHome();

      expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
    });

    it('does NOT run when locationPermission is false', () => {
      mockUser!.status = UserStatus.Offline;
      mockHomeOrders.dataSourceInProgress = [];
      mockLocationPermission = false;

      renderHome();

      expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
    });
  });

  describe('SOS pill and banner visibility (spec 0022, AC-1)', () => {
    it('shows SOS pill when ONLINE with no jobs', () => {
      mockUser!.status = UserStatus.Online;
      mockHomeOrders.dataSourceInProgress = [];

      const { getByTestId, queryByTestId } = renderHome();

      expect(getByTestId('sos-hold-button')).toBeTruthy();
      expect(queryByTestId('sos-active-banner')).toBeNull();
    });

    it('shows SOS pill when LAST_CALL with no jobs', () => {
      mockUser!.status = UserStatus.LastCall;
      mockHomeOrders.dataSourceInProgress = [];

      const { getByTestId, queryByTestId } = renderHome();

      expect(getByTestId('sos-hold-button')).toBeTruthy();
      expect(queryByTestId('sos-active-banner')).toBeNull();
    });

    it('shows SOS pill when OFFLINE while holding a job', () => {
      mockUser!.status = UserStatus.Offline;
      mockHomeOrders.dataSourceInProgress = [mockJob];

      const { getByTestId, queryByTestId } = renderHome();

      expect(getByTestId('sos-hold-button')).toBeTruthy();
      expect(queryByTestId('sos-active-banner')).toBeNull();
    });

    it('never shows SOS pill when OFFLINE with no job', () => {
      mockUser!.status = UserStatus.Offline;
      mockHomeOrders.dataSourceInProgress = [];

      const { queryByTestId } = renderHome();

      expect(queryByTestId('sos-hold-button')).toBeNull();
      expect(queryByTestId('sos-active-banner')).toBeNull();
    });

    it('hides SOS pill and shows SOS active notice while rider SOS is shared, tapping notice opens Sos screen (AC-6)', async () => {
      mockUser!.status = UserStatus.Online;
      mockHomeOrders.dataSourceInProgress = [];

      // Start an SOS for this courier
      await act(async () => {
        await startSos('courier-1', { clientId: 'c1', heldAt: 1000 });
      });

      const openSosScreenSpy = jest
        .spyOn(useSosModule, 'openSosScreen')
        .mockImplementation(() => {});

      const { queryByTestId, getByTestId } = renderHome();

      expect(queryByTestId('sos-hold-button')).toBeNull();
      expect(getByTestId('notice-sos')).toBeTruthy();

      // Tapping notice opens Sos screen
      fireEvent.press(getByTestId('notice-sos-body'));
      expect(openSosScreenSpy).toHaveBeenCalledTimes(1);

      openSosScreenSpy.mockRestore();
    });
  });
  describe('Shift notice on Home (spec 0027 AC-1, AC-8; spec 0084 AC-17)', () => {
    let fetchShiftsSpy: jest.SpyInstance;

    beforeEach(() => {
      fetchShiftsSpy = jest.spyOn(shiftsApi, 'fetchShifts').mockResolvedValue({
        serverNow: new Date().toISOString(),
        occurrences: [],
        myBookings: [],
        clockOffsetMs: 0,
      });
    });

    afterEach(() => {
      fetchShiftsSpy.mockRestore();
    });

    it('shows "Free, no shift" notice while the co-op runs shifts', async () => {
      mockJobContact = {
        dispatchPhoneNumber: '+302421012345',
        shiftsEnabled: true,
      };
      const { findByTestId, getByText } = renderHome();
      expect(await findByTestId('notice-shift')).toBeTruthy();
      expect(getByText('Free, no shift')).toBeTruthy();
      expect(fetchShiftsSpy).toHaveBeenCalled();
    });

    it('shows no shift notice and reads no schedule while shifts are off or unknown', () => {
      for (const contact of [
        { dispatchPhoneNumber: '+302421012345', shiftsEnabled: false },
        { dispatchPhoneNumber: '+302421012345' },
      ]) {
        mockJobContact = contact;
        const { queryByTestId, unmount } = renderHome();
        expect(queryByTestId('notice-shift')).toBeNull();
        unmount();
      }
      expect(fetchShiftsSpy).not.toHaveBeenCalled();
    });
  });

  describe('Box model (spec 0043 AC-7): no box gauge or percentage anywhere on Home map', () => {
    it('shows no box gauge, fill, or percentage when showing an offer or an in-progress job', () => {
      // 1. With an active offer having boxSize: 'LARGE'
      const offerWithBox: Order = {
        ...mockOffer,
        boxSize: 'LARGE',
      } as unknown as Order;
      mockHomeOrders.dataSourceNew = [offerWithBox];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];

      const { queryByTestId, queryAllByText, unmount } = renderHome();
      expect(queryByTestId('box-gauge')).toBeNull();
      expect(queryByTestId('box-fill')).toBeNull();
      expect(queryAllByText(/%/)).toHaveLength(0);
      unmount();

      // 2. With an active job having boxSize: 'MEDIUM'
      const jobWithBox: Order = {
        ...mockJob,
        boxSize: 'MEDIUM',
      } as unknown as Order;
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [jobWithBox];
      mockHomeOrders.serverInProgress = [jobWithBox];

      const homeWithJob = renderHome();
      expect(homeWithJob.queryByTestId('box-gauge')).toBeNull();
      expect(homeWithJob.queryByTestId('box-fill')).toBeNull();
      expect(homeWithJob.queryAllByText(/%/)).toHaveLength(0);
      homeWithJob.unmount();
    });

    it('shows no box gauge, fill, or percentage on map when idle or waiting for offers', () => {
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockUser!.status = UserStatus.Online;

      const { queryByTestId, queryAllByText, unmount } = renderHome();
      expect(queryByTestId('box-gauge')).toBeNull();
      expect(queryByTestId('box-fill')).toBeNull();
      expect(queryAllByText(/%/)).toHaveLength(0);
      unmount();
    });
  });

  describe('Stacked offers and stacked jobs on Home (spec 0048, AC-8, AC-10)', () => {
    const stackOfferA: Order = {
      ...mockOffer,
      id: 'offer-stack-1',
      offerGroupId: 'grp-123',
      totalCompensation: 500,
    } as unknown as Order;

    const stackOfferB: Order = {
      ...mockOffer,
      id: 'offer-stack-2',
      offerGroupId: 'grp-123',
      totalCompensation: 450,
    } as unknown as Order;

    const stackStops = [
      { deliveryId: 'job-stack-1', stop: 'PICKUP' as const },
      { deliveryId: 'job-stack-2', stop: 'PICKUP' as const },
      { deliveryId: 'job-stack-1', stop: 'DROPOFF' as const },
      { deliveryId: 'job-stack-2', stop: 'DROPOFF' as const },
    ];

    const stackJobA: Order = {
      ...mockJob,
      id: 'job-stack-1',
      status: OrderStatus.dispatched,
      stackStops,
    } as unknown as Order;

    const stackJobB: Order = {
      ...mockJob,
      id: 'job-stack-2',
      status: OrderStatus.dispatched,
      stackStops,
    } as unknown as Order;

    it('renders StackOfferCell when two offers share an offerGroupId', () => {
      mockHomeOrders.dataSourceNew = [stackOfferA, stackOfferB];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];

      const { UNSAFE_getByType, queryByTestId, getByTestId, unmount } =
        renderHome();

      expect(UNSAFE_getByType(StackOfferCell)).toBeTruthy();
      expect(getByTestId('stack-offer-card')).toBeTruthy();
      expect(queryByTestId('new-order-cell')).toBeNull();
      unmount();
    });

    it('AC-8 (decision 128.0): a rider on auto accept sees no stacked offer card', () => {
      mockUser!.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [stackOfferA, stackOfferB];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];

      const { UNSAFE_queryByType, unmount } = renderHome();

      // On auto accept the phone takes a pair on arrival, as it takes a single offer
      expect(UNSAFE_queryByType(StackOfferCell)).toBeNull();
      unmount();
    });

    it('shows a stacked offer card to a rider on auto accept when orders are in handAnswerIds (decision 128.6)', () => {
      mockUser!.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [stackOfferA, stackOfferB];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];
      mockHomeOrders.handAnswerIds = ['offer-stack-1', 'offer-stack-2'];

      const { UNSAFE_getByType, getByTestId, unmount } = renderHome();

      expect(UNSAFE_getByType(StackOfferCell)).toBeTruthy();
      expect(getByTestId('stack-offer-card')).toBeTruthy();
      unmount();
    });

    it('shows the next stop’s panel first, then the list of all stops, with that order’s swipe (spec 0086, AC-11)', () => {
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [stackJobA, stackJobB];
      mockHomeOrders.serverInProgress = [stackJobA, stackJobB];

      const { getByTestId, UNSAFE_getByType, unmount } = renderHome();

      expect(getByTestId('stack-job')).toBeTruthy();
      const list = UNSAFE_getByType(StackStopList);
      const cell = UNSAFE_getByType(InProgressCell);
      const drawn = getByTestId('stack-job').findAll(
        node => node.type === InProgressCell || node.type === StackStopList,
      );
      expect(drawn.map(node => node.type)).toEqual([
        InProgressCell,
        StackStopList,
      ]);
      expect(list.props.orders.map((o: Order) => o.id)).toContain(
        cell.props.order.id,
      );
      // ⋯ and the swipe act on the next stop's order.
      expect(cell.props.isOneOfTwo).toBe(true);
      expect(UNSAFE_getByType(JobFooter).props.order.id).toBe(
        cell.props.order.id,
      );
      unmount();
    });

    it('falls back to single job card when only one job remains (partner ended or cancelled)', () => {
      // Only stackJobA is present; stackJobB is no longer held
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [stackJobA];
      mockHomeOrders.serverInProgress = [stackJobA];

      const { queryByTestId, UNSAFE_getByType, unmount } = renderHome();

      expect(queryByTestId('stack-job')).toBeNull();
      expect(UNSAFE_getByType(InProgressCell)).toBeTruthy();
      unmount();
    });

    // Row 362: the real hand back hook, with only the dialog and the server faked.
    describe('Hand back of each order (row 362)', () => {
      const HAND_BACK = /^Hand back/;
      let ask: jest.SpyInstance;
      let server: jest.SpyInstance;
      let answer: (value: any) => void;

      const heldPair = (
        a: Partial<Order> = {},
        b: Partial<Order> = {},
      ): Order[] => [
        {
          ...stackJobA,
          dropoffName: 'Eleni Alpha',
          dropoffLocation: { street: 'Iasonos', houseNumber: '50' },
          handBackUntilOnPhone: Date.now() + 20_000,
          ...a,
        } as unknown as Order,
        {
          ...stackJobB,
          dropoffName: 'Petros Beta',
          dropoffLocation: { street: 'Dimitriados', houseNumber: '12' },
          handBackUntilOnPhone: Date.now() + 45_000,
          ...b,
        } as unknown as Order,
      ];
      const hold = (jobs: Order[]) => {
        mockHomeOrders.dataSourceNew = [];
        mockHomeOrders.dataSourceInProgress = jobs;
        mockHomeOrders.serverInProgress = jobs;
        return renderHome();
      };
      const wordsOf = (view: ReturnType<typeof renderHome>) =>
        view.queryAllByText(HAND_BACK).map(node => node.props.children);
      const states = (view: ReturnType<typeof renderHome>) =>
        view
          .getAllByRole('button', { name: HAND_BACK })
          .map(node => !!node.props.accessibilityState?.disabled);

      beforeEach(() => {
        ask = jest
          .spyOn(dialogModule, 'showDialog')
          .mockImplementation(() => {});
        server = jest
          .spyOn(services.orderService, 'handBack')
          .mockImplementation(
            () =>
              new Promise(resolve => {
                answer = resolve;
              }) as any,
          );
      });
      afterEach(() => {
        ask.mockRestore();
        server.mockRestore();
      });

      it.each([
        ['Hand back · Dimitriados 12 · 45 s', 'Dimitriados 12', 'job-stack-2'],
        ['Hand back · Iasonos 50 · 20 s', 'Iasonos 50', 'job-stack-1'],
      ])(
        'a pair: "%s" asks about that order, sends only its id, and neither can be pressed meanwhile',
        async (label, name, id) => {
          const view = hold(heldPair());
          expect(wordsOf(view)).toEqual([
            'Hand back · Iasonos 50 · 20 s',
            'Hand back · Dimitriados 12 · 45 s',
          ]);
          expect(states(view)).toEqual([false, false]);

          fireEvent.press(view.getByText(label));
          expect(ask).toHaveBeenCalledTimes(1);
          const question = ask.mock.calls[0][0];
          expect(question.body).toBe(
            `${name}\nIt goes to another rider. No cost to you.`,
          );
          expect(server).not.toHaveBeenCalled();

          await act(async () => {
            question.buttons[0].onPress();
          });
          expect(server.mock.calls).toEqual([[id]]);
          expect(states(view)).toEqual([true, true]);

          await act(async () => {
            answer({ status: 'ASSIGNING_COURIER' });
            await jest.advanceTimersByTimeAsync(1);
          });
          expect(states(view)).toEqual([false, false]);
          expect(server).toHaveBeenCalledTimes(1);
          view.unmount();
        },
      );

      it('an order added after the first was picked up can be given back while the panel is about the first', () => {
        // The first is on its way to its customer, whose stop comes before the added pickup.
        const stops = [
          { deliveryId: 'job-stack-1', stop: 'PICKUP' as const },
          { deliveryId: 'job-stack-1', stop: 'DROPOFF' as const },
          { deliveryId: 'job-stack-2', stop: 'PICKUP' as const },
          { deliveryId: 'job-stack-2', stop: 'DROPOFF' as const },
        ];
        const view = hold(
          heldPair(
            {
              status: OrderStatus.on_the_way,
              handBackUntilOnPhone: null,
              stackStops: stops,
            },
            { stackStops: stops },
          ),
        );

        expect(view.UNSAFE_getByType(InProgressCell).props.order.id).toBe(
          'job-stack-1',
        );
        expect(wordsOf(view)).toEqual(['Hand back · Dimitriados 12 · 45 s']);
        fireEvent.press(view.getByText(HAND_BACK));
        expect(ask.mock.calls[0][0].body).toContain('Dimitriados 12');
        view.unmount();
      });

      it('two jobs that are not a pair: one plain button at a time, and a question with no name', async () => {
        const view = hold(
          heldPair({ stackStops: undefined }, { stackStops: undefined }),
        );

        expect(view.getByTestId('home-card-pager')).toBeTruthy();
        expect(wordsOf(view)).toEqual(['Hand back · 20 s']);
        fireEvent.press(view.getByTestId('home-card-next'));
        expect(wordsOf(view)).toEqual(['Hand back · 45 s']);

        fireEvent.press(view.getByText(HAND_BACK));
        const question = ask.mock.calls[0][0];
        expect(question.body).toBe('It goes to another rider. No cost to you.');
        await act(async () => {
          question.buttons[0].onPress();
        });
        expect(server.mock.calls).toEqual([['job-stack-2']]);
        view.unmount();
      });

      it('a single job keeps its plain button', () => {
        const view = hold([heldPair()[0]]);
        expect(wordsOf(view)).toEqual(['Hand back · 20 s']);
        view.unmount();
      });
    });
  });

  describe('Add-on offers on Home (spec 0048, row 81, AC-8, AC-10, cross check 2)', () => {
    const addOnStops = [
      { deliveryId: 'job-123', stop: 'PICKUP' as const },
      { deliveryId: 'offer-addon-1', stop: 'PICKUP' as const },
      { deliveryId: 'job-123', stop: 'DROPOFF' as const },
      { deliveryId: 'offer-addon-1', stop: 'DROPOFF' as const },
    ];

    const addOnOffer: Order = {
      ...mockOffer,
      id: 'offer-addon-1',
      addOn: true,
      totalCompensation: 325,
      extraKm: 1.8,
      extraMinutes: 6,
      stackStops: addOnStops,
    } as unknown as Order;

    it('renders AddOnOfferCell with partner job when an add on offer is present', () => {
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const { UNSAFE_getByType, getByTestId, queryByTestId, unmount } =
        renderHome();

      expect(UNSAFE_getByType(AddOnOfferCell)).toBeTruthy();
      expect(getByTestId('add-on-offer-card')).toBeTruthy();
      expect(queryByTestId('new-order-cell')).toBeNull();
      expect(queryByTestId('stack-offer-card')).toBeNull();
      unmount();
    });

    it('AC-8: displays AddOnOfferCell even when user is on auto_accept', () => {
      mockUser!.deliverySetting = OrderSetting.auto_accept;
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const { UNSAFE_getByType, getByTestId, unmount } = renderHome();

      expect(UNSAFE_getByType(AddOnOfferCell)).toBeTruthy();
      expect(getByTestId('add-on-offer-card')).toBeTruthy();
      unmount();
    });

    it('cross check 2: passes calm=true when the held job is in picked up status', () => {
      const pickedUpJob: Order = {
        ...mockJob,
        status: OrderStatus.picked_up,
      };
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [pickedUpJob];
      mockHomeOrders.serverInProgress = [pickedUpJob];

      const { UNSAFE_getByType, unmount } = renderHome();

      const cell = UNSAFE_getByType(AddOnOfferCell);
      expect(cell.props.calm).toBe(true);
      unmount();
    });

    it('cross check 2: passes calm=false when the held job is before pickup', () => {
      const dispatchedJob: Order = {
        ...mockJob,
        status: OrderStatus.dispatched,
      };
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [dispatchedJob];
      mockHomeOrders.serverInProgress = [dispatchedJob];

      const { UNSAFE_getByType, unmount } = renderHome();

      const cell = UNSAFE_getByType(AddOnOfferCell);
      expect(cell.props.calm).toBe(false);
      unmount();
    });

    it('wires onAccept and onDecline to acceptOrderFn and declineOrderFn', () => {
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const { UNSAFE_getByType, unmount } = renderHome();

      const answers = UNSAFE_getByType(OfferAnswers);

      act(() => {
        answers.props.onAccept(addOnOffer);
      });
      expect(mockHomeOrders.acceptOrderFn).toHaveBeenCalledWith(
        'offer-addon-1',
      );

      act(() => {
        answers.props.onDecline(addOnOffer);
      });
      expect(mockHomeOrders.declineOrderFn).toHaveBeenCalledWith(
        'offer-addon-1',
      );

      unmount();
    });

    it('review fix: renders AddOnOfferCell even before the job list has caught up (job not yet on phone)', () => {
      // The add-on offer is present in new orders, but in-progress orders list is still empty
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];

      const { UNSAFE_getByType, getByTestId, queryByTestId, unmount } =
        renderHome();

      // Rendered as AddOnOfferCell (not NewOrderCell) so the rider knows it is an add-on
      expect(UNSAFE_getByType(AddOnOfferCell)).toBeTruthy();
      expect(getByTestId('add-on-offer-card')).toBeTruthy();
      expect(queryByTestId('new-order-cell')).toBeNull();

      const cell = UNSAFE_getByType(AddOnOfferCell);
      expect(cell.props.job).toBeUndefined();
      expect(cell.props.stops).toEqual([]);
      // Errs on calm side when held job is not on phone
      expect(cell.props.calm).toBe(true);

      unmount();
    });

    it('review fix (8a8d7b0): add-on offer route query includes held job server status in serverStatuses', async () => {
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [
        { ...mockJob, status: OrderStatus.dispatched },
      ];

      const { unmount } = renderHome();

      // Stack route is requested with the add-on delivery ID
      expect(getStackRouteSpy).toHaveBeenCalledWith('offer-addon-1');

      // The query cache key carries both OFFER_STATUS and the held job's server status
      const expectedKey = `${OFFER_STATUS}+${OrderStatus.dispatched}`;
      const queryState = testQueryClient.getQueryState([
        QueryKeys.stackRoute,
        'offer-addon-1',
        expectedKey,
      ]);
      expect(queryState).toBeDefined();

      await waitFor(() => {
        expect(
          testQueryClient.getQueryState([
            QueryKeys.stackRoute,
            'offer-addon-1',
            expectedKey,
          ])?.status,
        ).toBe('success');
      });

      unmount();
    });

    it('review fix (8a8d7b0): held job pickup during add-on offer updates serverStatuses and requests updated route', async () => {
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [
        { ...mockJob, status: OrderStatus.dispatched },
      ];

      const component = renderHome();

      // Initial route request for dispatched status
      expect(getStackRouteSpy).toHaveBeenCalledTimes(1);
      const dispatchedKey = `${OFFER_STATUS}+${OrderStatus.dispatched}`;
      expect(
        testQueryClient.getQueryState([
          QueryKeys.stackRoute,
          'offer-addon-1',
          dispatchedKey,
        ]),
      ).toBeDefined();

      // Held job is picked up while the add-on offer is still displayed
      mockHomeOrders.serverInProgress = [
        { ...mockJob, status: OrderStatus.picked_up },
      ];

      component.rerender(
        <QueryClientProvider client={testQueryClient}>
          <NavigationContainer>
            <HomeScreen navigation={mockNav} route={mockRoute} />
          </NavigationContainer>
        </QueryClientProvider>,
      );

      // Status change in serverHeldJob causes stackServerStatuses to change, triggering a route refetch
      await waitFor(() => {
        expect(getStackRouteSpy).toHaveBeenCalledTimes(2);
      });

      const pickedUpKey = `${OFFER_STATUS}+${OrderStatus.picked_up}`;
      const pickedUpQueryState = testQueryClient.getQueryState([
        QueryKeys.stackRoute,
        'offer-addon-1',
        pickedUpKey,
      ]);
      expect(pickedUpQueryState).toBeDefined();

      await waitFor(() => {
        expect(
          testQueryClient.getQueryState([
            QueryKeys.stackRoute,
            'offer-addon-1',
            pickedUpKey,
          ])?.status,
        ).toBe('success');
      });

      component.unmount();
    });

    it('stack offer (not add-on) uses OFFER_STATUS alone, without held job status', () => {
      const stackOffer1: Order = {
        ...mockOffer,
        id: 'offer-stack-1',
        offerGroupId: 'grp-123',
        totalCompensation: 500,
      } as unknown as Order;
      const stackOffer2: Order = {
        ...mockOffer,
        id: 'offer-stack-2',
        offerGroupId: 'grp-123',
        totalCompensation: 450,
      } as unknown as Order;

      mockHomeOrders.dataSourceNew = [stackOffer1, stackOffer2];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [
        { ...mockJob, status: OrderStatus.dispatched },
      ];

      const { unmount } = renderHome();

      // For a stacked offer (both wait), stackServerStatuses stays OFFER_STATUS alone
      const stackQueryState = testQueryClient.getQueryState([
        QueryKeys.stackRoute,
        stackOffer1.id,
        OFFER_STATUS,
      ]);
      expect(stackQueryState).toBeDefined();

      // Held job status is NOT joined into the query key for normal stack offers
      const notExpectedKey = `${OFFER_STATUS}+${OrderStatus.dispatched}`;
      expect(
        testQueryClient.getQueryState([
          QueryKeys.stackRoute,
          stackOffer1.id,
          notExpectedKey,
        ]),
      ).toBeUndefined();

      unmount();
    });

    it('falls back to OFFER_STATUS when add-on partner job is not yet in serverInProgress', () => {
      mockHomeOrders.dataSourceNew = [addOnOffer];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [];

      const { unmount } = renderHome();

      // Partner job is in shown card but not yet in serverInProgress: falls back to OFFER_STATUS
      const fallbackQuery = testQueryClient.getQueryState([
        QueryKeys.stackRoute,
        addOnOffer.id,
        OFFER_STATUS,
      ]);
      expect(fallbackQuery).toBeDefined();

      unmount();
    });
  });

  describe('row 215 + spec 0084 AC-13: HomeBar height feeds RouteMap topInset (closed stack only)', () => {
    it('passes the measured bar height to RouteMap, refits once with top + 48, and ignores later height growth', async () => {
      const mockFitToCoordinates = (MapView as any)
        .fitToCoordinates as jest.Mock;
      mockFitToCoordinates.mockClear();

      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [
        { ...mockJob, status: OrderStatus.dispatched },
      ];

      const component = renderHome();
      const { getByTestId, unmount } = component;

      // Wait for the route query to settle so subsequent assertions only observe layout changes
      await waitFor(() => {
        expect(
          component.UNSAFE_getByType(RouteMap).props.legs.length,
        ).toBeGreaterThan(0);
      });

      // Before HomeBar lays out, topInset is 0 and the map uses the 96 dp floor
      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(0);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: expect.objectContaining({ top: 96 }),
        }),
      );

      const callsBeforeLayout = mockFitToCoordinates.mock.calls.length;
      // Past the moment in which a new card's height still fits (spec 0085). Jest runs as an iPhone,
      // where a later height change never fits (spec 0088, AC-15).
      const later = Date.now() + 5000;
      const clock = jest.spyOn(Date, 'now').mockReturnValue(later);

      // First layout of HomeBar reports 118 dp -> topInset updates and map refits with 166 dp
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 118 } },
      });

      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(118);
      expect(mockFitToCoordinates).toHaveBeenCalledTimes(callsBeforeLayout + 1);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: expect.objectContaining({ top: 166 }),
        }),
      );

      // A notice arriving later grows the closed bar to 180 dp -> topInset tracks it, no extra refit
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 180 } },
      });

      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(180);
      expect(mockFitToCoordinates).toHaveBeenCalledTimes(callsBeforeLayout + 1);

      clock.mockRestore();
      unmount();
    });

    it('counts only the bar and closed notice stack for RouteMap topInset, never the opened list (spec 0084, AC-13)', async () => {
      // Two notices with fontScale 2 (Jest default) -> 1 shown + "+1" button.
      mockDispatchState = {
        current: {
          reason: 'HEAT',
          startsAt: '2026-11-01T10:00:00Z',
          endsAt: '2026-11-01T15:00:00Z',
          message: 'Dispatch stopped.',
        },
        next: null,
      };
      getDeliveryRouteSpy.mockRejectedValue(new Error('503'));
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const component = renderHome();
      const { getByTestId, unmount } = component;

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });
      }

      // Closed stack height reported as 140 -> RouteMap gets topInset 140.
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 140 } },
      });
      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(140);

      // Open the full list via "+N" button -> layout grows to 420, but topInset MUST stay 140.
      fireEvent.press(getByTestId('notices-more'));
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 420 } },
      });
      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(140);

      // Closing the list via Less lets layout measurements update topInset again.
      fireEvent.press(getByTestId('notices-less'));
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 150 } },
      });
      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(150);

      unmount();
    });

    it('passes buttonsHidden={true} to RouteMap while the notice list is open and false when closed', async () => {
      mockDispatchState = {
        current: {
          reason: 'HEAT',
          startsAt: '2026-11-01T10:00:00Z',
          endsAt: '2026-11-01T15:00:00Z',
          message: 'Dispatch stopped.',
        },
        next: null,
      };
      getDeliveryRouteSpy.mockRejectedValue(new Error('503'));
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const component = renderHome();
      const { getByTestId, queryByTestId, unmount } = component;

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });
      }

      // Closed list -> buttonsHidden is false and map buttons are drawn.
      expect(component.UNSAFE_getByType(RouteMap).props.buttonsHidden).toBe(
        false,
      );
      expect(getByTestId('map-layers-button')).toBeTruthy();
      expect(getByTestId('map-recentre-button')).toBeTruthy();

      // Open the list -> buttonsHidden becomes true and both map buttons hide.
      fireEvent.press(getByTestId('notices-more'));
      expect(component.UNSAFE_getByType(RouteMap).props.buttonsHidden).toBe(
        true,
      );
      expect(queryByTestId('map-layers-button')).toBeNull();
      expect(queryByTestId('map-recentre-button')).toBeNull();

      // Close the list -> buttonsHidden returns to false and map buttons return.
      fireEvent.press(getByTestId('notices-less'));
      expect(component.UNSAFE_getByType(RouteMap).props.buttonsHidden).toBe(
        false,
      );
      expect(getByTestId('map-layers-button')).toBeTruthy();
      expect(getByTestId('map-recentre-button')).toBeTruthy();

      unmount();
    });

    it('applies a bar height that arrived while the notice list was open as RouteMap topInset once the list closes', async () => {
      mockDispatchState = {
        current: {
          reason: 'HEAT',
          startsAt: '2026-11-01T10:00:00Z',
          endsAt: '2026-11-01T15:00:00Z',
          message: 'Dispatch stopped.',
        },
        next: null,
      };
      getDeliveryRouteSpy.mockRejectedValue(new Error('503'));
      mockHomeOrders.dataSourceNew = [];
      mockHomeOrders.dataSourceInProgress = [mockJob];
      mockHomeOrders.serverInProgress = [mockJob];

      const component = renderHome();
      const { getByTestId, unmount } = component;

      for (let i = 0; i < 5; i++) {
        await act(async () => {
          jest.advanceTimersByTime(1000);
        });
      }

      // Closed stack height reported as 140 -> RouteMap gets topInset 140.
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 140 } },
      });
      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(140);

      // Open the list; a layout height of 110 arrives while the list is still open.
      // While open, topInset stays frozen at 140.
      fireEvent.press(getByTestId('notices-more'));
      fireEvent(getByTestId('home-bar'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 110 } },
      });
      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(140);

      // Close the list with NO further layout event -> topInset immediately uses 110.
      fireEvent.press(getByTestId('notices-less'));
      expect(component.UNSAFE_getByType(RouteMap).props.topInset).toBe(110);

      unmount();
    });
  });

  describe('Row 237 + spec 0084 AC-7: dispatch stop hides Waiting for offers and confirms in a dialog', () => {
    beforeEach(() => {
      mockHomeOrders = {
        ...mockHomeOrders,
        dataSourceNew: [],
        dataSourceInProgress: [],
      };
    });

    it('hides "Waiting for offers" when a dispatch stop is active, and shows it otherwise (item 14, AC-7)', () => {
      mockUser = {
        id: 'courier-1',
        status: UserStatus.Online,
        deliverySetting: OrderSetting.manual,
        createdAt: new Date().toISOString(),
      } as User;
      mockDispatchState = {
        current: {
          reason: 'HEAT',
          startsAt: '2026-11-01T10:00:00Z',
          endsAt: '2026-11-01T15:00:00Z',
          message: 'Dispatch is stopped.',
        },
        next: null,
      };

      const stoppedView = renderHome();
      expect(stoppedView.queryByTestId('home-card-words')).toBeNull();
      expect(
        stoppedView.queryByText(i18n.t('translations:waiting_for_offers')),
      ).toBeNull();
      stoppedView.unmount();

      mockDispatchState = { current: null, next: null };
      const openView = renderHome();
      expect(openView.queryByTestId('home-card-words')).toBeTruthy();
      expect(
        openView.getByText(i18n.t('translations:waiting_for_offers')),
      ).toBeTruthy();
      openView.unmount();
    });

    it('Go offline on Home asks in the dialog, goes nowhere, and only its yes sets the status (spec 0093, AC-15)', async () => {
      mockUser = {
        id: 'courier-1',
        status: UserStatus.Online,
        deliverySetting: OrderSetting.manual,
        createdAt: new Date().toISOString(),
      } as User;
      const ask = jest
        .spyOn(dialogModule, 'showDialog')
        .mockImplementation(() => {});
      const { getByText, unmount } = renderHome();
      testQueryClient.setQueryData([QueryKeys.user], mockUser);

      fireEvent.press(getByText(i18n.t('translations:go_offline')));

      expect(ask).toHaveBeenCalledTimes(1);
      expect(ask.mock.calls[0][0].title).toBe('Going Offline?');
      expect(mockNav.navigate).not.toHaveBeenCalled();
      expect(mockUpdateStatus).not.toHaveBeenCalled();

      await act(async () => {
        ask.mock.calls[0][0].buttons![0].onPress!();
      });
      expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Offline);
      ask.mockRestore();
      unmount();
    });
  });

  // Row 435: Home only takes new GPS points while it is the screen in front,
  // so another tab or screen in front does not make Home redraw on every fix.
  describe('own position pauses when Home is not in front (row 435)', () => {
    const oldPoint = { latitude: 39.3622, longitude: 22.9425 };
    const newPoint = { latitude: 39.3711, longitude: 22.9511 };
    const thirdPoint = { latitude: 39.38, longitude: 22.96 };

    const homeTree = () => (
      <QueryClientProvider client={testQueryClient}>
        <NavigationContainer>
          <HomeScreen navigation={mockNav} route={mockRoute} />
        </NavigationContainer>
      </QueryClientProvider>
    );

    it('keeps the old point on the map while Home is not in front, and shows the new one on return', () => {
      const prevAppState = AppState.currentState;
      AppState.currentState = 'active';
      try {
        ownPositionModule.setOwnPosition(oldPoint);
        // Home is mounted in the tab bar behind another screen.
        mockIsFocused = false;
        const component = render(homeTree());

        expect(component.UNSAFE_getByType(RouteMap).props.ownPosition).toEqual(
          oldPoint,
        );
        expect(component.getByTestId('rider-marker').props.coordinate).toEqual(
          oldPoint,
        );

        // A fresh fix arrives while Home is hidden: the map keeps the old point.
        act(() => {
          ownPositionModule.setOwnPosition(newPoint);
        });

        expect(component.UNSAFE_getByType(RouteMap).props.ownPosition).toEqual(
          oldPoint,
        );
        expect(component.getByTestId('rider-marker').props.coordinate).toEqual(
          oldPoint,
        );

        // Home returns to the front: the map catches up to the newest point.
        mockIsFocused = true;
        component.rerender(homeTree());

        expect(component.UNSAFE_getByType(RouteMap).props.ownPosition).toEqual(
          newPoint,
        );
        expect(component.getByTestId('rider-marker').props.coordinate).toEqual(
          newPoint,
        );

        component.unmount();
      } finally {
        AppState.currentState = prevAppState;
      }
    });

    it('updates right away while Home is in front, then holds its place when another screen covers it', () => {
      const prevAppState = AppState.currentState;
      AppState.currentState = 'active';
      try {
        ownPositionModule.setOwnPosition(oldPoint);
        mockIsFocused = true;
        const component = render(homeTree());

        act(() => {
          ownPositionModule.setOwnPosition(newPoint);
        });
        expect(component.UNSAFE_getByType(RouteMap).props.ownPosition).toEqual(
          newPoint,
        );

        // Another screen comes in front: later fixes wait until Home is back.
        mockIsFocused = false;
        component.rerender(homeTree());
        act(() => {
          ownPositionModule.setOwnPosition(thirdPoint);
        });
        expect(component.UNSAFE_getByType(RouteMap).props.ownPosition).toEqual(
          newPoint,
        );

        mockIsFocused = true;
        component.rerender(homeTree());
        expect(component.UNSAFE_getByType(RouteMap).props.ownPosition).toEqual(
          thirdPoint,
        );

        component.unmount();
      } finally {
        AppState.currentState = prevAppState;
      }
    });

    it('still hides ownPosition when location permission is off, even after Home returns to the front', () => {
      const prevAppState = AppState.currentState;
      AppState.currentState = 'active';
      try {
        mockLocationPermission = false;
        mockIsFocused = false;
        ownPositionModule.setOwnPosition(oldPoint);
        const component = render(homeTree());

        act(() => {
          ownPositionModule.setOwnPosition(newPoint);
        });

        mockIsFocused = true;
        component.rerender(homeTree());

        expect(
          component.UNSAFE_getByType(RouteMap).props.ownPosition,
        ).toBeNull();
        expect(component.queryByTestId('rider-marker')).toBeNull();

        component.unmount();
      } finally {
        AppState.currentState = prevAppState;
      }
    });
  });
});
