import React from 'react';
import { render, cleanup } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import { HomeScreen } from './Home';
import { RouteMap } from '@app/components/RouteMap/RouteMap';
import { InProgressCell } from '@app/components/InProgressCell/InProgressCell';
import { Order, StackStop, User, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';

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

let mockDeliveryRoute = {
  data: undefined as any,
  isLoading: false,
  isError: false,
};

jest.mock('@app/hooks/useDeliveryRoute', () => ({
  useDeliveryRoute: () => mockDeliveryRoute,
}));

let mockStackRoute = {
  data: undefined as any,
  isLoading: false,
  isError: false,
};

jest.mock('@app/hooks/useStackRoute', () => ({
  useStackRoute: () => mockStackRoute,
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

describe('HomeScreen dropoff street on map and job card (spec 0083, AC-6, AC-7, AC-8)', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    mockDeliveryRoute = { data: undefined, isLoading: false, isError: false };
    mockStackRoute = { data: undefined, isLoading: false, isError: false };
    mockHomeOrders.dataSourceNew = [];
    mockHomeOrders.dataSourceInProgress = [];
    mockHomeOrders.serverInProgress = [];
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  const renderHome = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <NavigationContainer>
          <HomeScreen
            navigation={{ navigate: jest.fn(), toggleDrawer: jest.fn() } as any}
            route={{ key: 'home', name: 'Home' } as any}
          />
        </NavigationContainer>
      </QueryClientProvider>,
    );

  const singleOffer: Order = {
    id: 'single-1',
    currencyCode: 'EUR',
    deliveryFee: 450,
    pickupBusinessName: 'Pizza Roma',
    dropoffArea: 'Κέντρο',
    pickupLocation: { latitude: 39.36, longitude: 22.94 },
    dropoffLocation: {
      latitude: 39.37,
      longitude: 22.95,
      street: 'Κωνσταντά',
      houseNumber: '112',
    },
  } as unknown as Order;

  const pairStops: StackStop[] = [
    { deliveryId: 'pair-1', stop: 'PICKUP' },
    { deliveryId: 'pair-2', stop: 'PICKUP' },
    { deliveryId: 'pair-1', stop: 'DROPOFF' },
    { deliveryId: 'pair-2', stop: 'DROPOFF' },
  ];

  const makePair = (asJob: boolean): [Order, Order] => [
    {
      id: 'pair-1',
      offerGroupId: asJob ? undefined : 'group-1',
      status: asJob ? OrderStatus.dispatched : undefined,
      handBackUntilOnPhone: asJob ? Date.now() + 60_000 : undefined,
      stackStops: pairStops,
      currencyCode: 'EUR',
      deliveryFee: 400,
      pickupBusinessName: 'Pizza Roma',
      dropoffArea: 'Κέντρο',
      pickupLocation: { latitude: 39.36, longitude: 22.94 },
      dropoffLocation: {
        latitude: 39.37,
        longitude: 22.95,
        street: 'Κωνσταντά',
        houseNumber: '112',
      },
    } as unknown as Order,
    {
      id: 'pair-2',
      offerGroupId: asJob ? undefined : 'group-1',
      status: asJob ? OrderStatus.dispatched : undefined,
      handBackUntilOnPhone: asJob ? Date.now() + 60_000 : undefined,
      stackStops: pairStops,
      currencyCode: 'EUR',
      deliveryFee: 420,
      pickupBusinessName: 'Souvlaki Bar',
      dropoffArea: 'Ανάληψη',
      pickupLocation: { latitude: 39.362, longitude: 22.942 },
      dropoffLocation: {
        latitude: 39.372,
        longitude: 22.952,
        street: 'Ιάσονος',
        houseNumber: '50',
      },
    } as unknown as Order,
  ];

  describe('AC-6: single order map label shows street only, never area, and disappears on empty street or after delivery', () => {
    it('passes the street only (not the area) as dropoffLabel for a single offer and draws dropoff-label', () => {
      mockHomeOrders.dataSourceNew = [singleOffer];

      const { UNSAFE_getByType, getByTestId, queryByText } = renderHome();

      const map = UNSAFE_getByType(RouteMap);
      expect(map.props.dropoffLabel).toBe('Κωνσταντά 112');
      // The pin label shows street only, never the area.
      const label = getByTestId('dropoff-label');
      expect(label).toBeTruthy();
      expect(label.findByProps({ children: 'Κωνσταντά 112' })).toBeTruthy();
      expect(queryByText('Κέντρο, Κωνσταντά 112')).toBeTruthy(); // on the offer card
      // Ensure the label marker itself does not include the area.
      expect(
        label.findAll(
          node =>
            typeof node.props?.children === 'string' &&
            node.props.children.includes('Κέντρο'),
        ),
      ).toHaveLength(0);
    });

    it('passes empty dropoffLabel and draws no label when the single order has no street', () => {
      mockHomeOrders.dataSourceNew = [
        {
          ...singleOffer,
          dropoffLocation: { latitude: 39.37, longitude: 22.95 } as any,
        },
      ];

      const { UNSAFE_getByType, queryByTestId } = renderHome();

      expect(UNSAFE_getByType(RouteMap).props.dropoffLabel).toBe('');
      expect(queryByTestId('dropoff-label')).toBeNull();
    });

    it.each([
      [
        'dispatched after the hand back minute ends',
        OrderStatus.dispatched,
        -1_000,
      ],
      ['picked up', OrderStatus.picked_up, -60_000],
      ['on the way to the customer', OrderStatus.on_the_way, -120_000],
    ])(
      'keeps the street-only label on the map for a single held job when %s',
      (_stage, status, handBackOffsetMs) => {
        const heldJob: Order = {
          ...singleOffer,
          status,
          handBackUntilOnPhone: Date.now() + handBackOffsetMs,
        };
        mockHomeOrders.dataSourceInProgress = [heldJob];
        mockHomeOrders.serverInProgress = [heldJob];

        const { UNSAFE_getByType, getByTestId } = renderHome();

        expect(UNSAFE_getByType(RouteMap).props.dropoffLabel).toBe(
          'Κωνσταντά 112',
        );
        expect(getByTestId('dropoff-pin')).toBeTruthy();
        const label = getByTestId('dropoff-label');
        expect(label.findByProps({ children: 'Κωνσταντά 112' })).toBeTruthy();
        // Street only on the pin label, never the area.
        expect(
          label.findAll(
            node =>
              typeof node.props?.children === 'string' &&
              node.props.children.includes('Κέντρο'),
          ),
        ).toHaveLength(0);
      },
    );

    it('draws no dropoff pin and no label once a single order is dropped off', () => {
      const droppedJob: Order = {
        ...singleOffer,
        status: OrderStatus.dropped_off,
      };
      mockHomeOrders.dataSourceInProgress = [droppedJob];
      mockHomeOrders.serverInProgress = [droppedJob];

      const { UNSAFE_getByType, queryByTestId } = renderHome();

      expect(UNSAFE_getByType(RouteMap).props.dropoff).toBeUndefined();
      expect(queryByTestId('dropoff-pin')).toBeNull();
      expect(queryByTestId('dropoff-label')).toBeNull();
    });
  });

  describe('AC-7: two orders with route loading or failed show plain pins and NO street label', () => {
    it.each([
      [
        'loading (missing route)',
        { data: undefined, isLoading: true, isError: false },
      ],
      ['failed route', { data: undefined, isLoading: false, isError: true }],
    ])(
      'offered pair when stack route is %s: plain pins are drawn, dropoffLabel is empty, and no label is rendered',
      (_label, routeState) => {
        const [pair1, pair2] = makePair(false);
        mockHomeOrders.dataSourceNew = [pair1, pair2];
        mockStackRoute = routeState;

        const { UNSAFE_getByType, getByTestId, queryByTestId } = renderHome();

        const map = UNSAFE_getByType(RouteMap);
        expect(map.props.stops).toEqual([]);
        expect(map.props.dropoffLabel).toBe('');
        // Falls back to the first order's plain pins with NO street label.
        expect(getByTestId('pickup-pin')).toBeTruthy();
        expect(getByTestId('dropoff-pin')).toBeTruthy();
        expect(queryByTestId('dropoff-label')).toBeNull();
      },
    );

    it.each([
      [
        'loading (missing route)',
        { data: undefined, isLoading: true, isError: false },
      ],
      ['failed route', { data: undefined, isLoading: false, isError: true }],
    ])(
      'held pair when stack route is %s: plain pins are drawn, dropoffLabel is empty, and no label is rendered',
      (_label, routeState) => {
        const [job1, job2] = makePair(true);
        mockHomeOrders.dataSourceInProgress = [job1, job2];
        mockHomeOrders.serverInProgress = [job1, job2];
        mockStackRoute = routeState;

        const { UNSAFE_getByType, getByTestId, queryByTestId } = renderHome();

        const map = UNSAFE_getByType(RouteMap);
        expect(map.props.stops).toEqual([]);
        expect(map.props.dropoffLabel).toBe('');
        expect(getByTestId('pickup-pin')).toBeTruthy();
        expect(getByTestId('dropoff-pin')).toBeTruthy();
        expect(queryByTestId('dropoff-label')).toBeNull();
      },
    );

    // An add-on offer's stackStops names both the held job and the offered order.
    const addOnStops: StackStop[] = [
      { deliveryId: 'held-1', stop: 'PICKUP' },
      { deliveryId: 'addon-2', stop: 'PICKUP' },
      { deliveryId: 'held-1', stop: 'DROPOFF' },
      { deliveryId: 'addon-2', stop: 'DROPOFF' },
    ];

    const makeAddOn = (): { heldJob: Order; addOnOffer: Order } => ({
      heldJob: {
        id: 'held-1',
        status: OrderStatus.picked_up,
        currencyCode: 'EUR',
        deliveryFee: 400,
        totalCompensation: 400,
        pickupBusinessName: 'Pizza Roma',
        dropoffArea: 'Κέντρο',
        pickupLocation: { latitude: 39.36, longitude: 22.94 },
        dropoffLocation: {
          latitude: 39.37,
          longitude: 22.95,
          street: 'Κωνσταντά',
          houseNumber: '112',
        },
      } as unknown as Order,
      addOnOffer: {
        id: 'addon-2',
        addOn: true,
        stackStops: addOnStops,
        currencyCode: 'EUR',
        deliveryFee: 420,
        totalCompensation: 420,
        pickupBusinessName: 'Souvlaki Bar',
        dropoffArea: 'Ανάληψη',
        pickupLocation: { latitude: 39.362, longitude: 22.942 },
        dropoffLocation: {
          latitude: 39.372,
          longitude: 22.952,
          street: 'Ιάσονος',
          houseNumber: '50',
        },
      } as unknown as Order,
    });

    it.each([
      [
        'loaded route',
        {
          data: {
            legs: [],
            stops: [
              {
                number: 1,
                deliveryId: 'held-1',
                stop: 'PICKUP' as const,
                latitude: 39.36,
                longitude: 22.94,
                done: true,
              },
              {
                number: 2,
                deliveryId: 'addon-2',
                stop: 'PICKUP' as const,
                latitude: 39.362,
                longitude: 22.942,
                done: false,
              },
            ],
          },
          isLoading: false,
          isError: false,
        },
        true,
      ],
      [
        'loading (missing route)',
        { data: undefined, isLoading: true, isError: false },
        false,
      ],
      [
        'failed route',
        { data: undefined, isLoading: false, isError: true },
        false,
      ],
    ])(
      'add-on offer joined to its held job when stack route is %s: dropoffLabel is empty and no label is rendered',
      (_label, routeState, hasLoadedStops) => {
        const { heldJob, addOnOffer } = makeAddOn();
        mockHomeOrders.dataSourceNew = [addOnOffer];
        mockHomeOrders.dataSourceInProgress = [heldJob];
        mockHomeOrders.serverInProgress = [heldJob];
        mockStackRoute = routeState;

        const { UNSAFE_getByType, getByTestId, queryByTestId } = renderHome();

        const map = UNSAFE_getByType(RouteMap);
        expect(map.props.dropoffLabel).toBe('');
        expect(queryByTestId('dropoff-label')).toBeNull();
        if (hasLoadedStops) {
          expect(getByTestId('stack-stop-pin-1')).toBeTruthy();
        } else {
          expect(map.props.stops).toEqual([]);
          expect(getByTestId('pickup-pin')).toBeTruthy();
          expect(getByTestId('dropoff-pin')).toBeTruthy();
        }
      },
    );

    it('add-on offer before the job list has its held job: shows the street label on the map (spec Edge cases)', () => {
      const { addOnOffer } = makeAddOn();
      mockHomeOrders.dataSourceNew = [addOnOffer];
      // Held job has not arrived in the job list yet, so Home shows a single order on the map.
      mockHomeOrders.dataSourceInProgress = [];
      mockHomeOrders.serverInProgress = [];

      const { UNSAFE_getByType, getByTestId, queryByTestId } = renderHome();

      expect(getByTestId('add-on-offer-card')).toBeTruthy();
      expect(queryByTestId('stack-stop-list')).toBeNull();
      const map = UNSAFE_getByType(RouteMap);
      expect(map.props.dropoffLabel).toBe('Ιάσονος 50');
      const label = getByTestId('dropoff-label');
      expect(label.findByProps({ children: 'Ιάσονος 50' })).toBeTruthy();
    });
  });

  describe('AC-8: Home passes isOneOfTwo to InProgressCell', () => {
    it('passes isOneOfTwo={false} for a single held job so the drop off line shows during the hand back minute', () => {
      const singleJob: Order = {
        ...singleOffer,
        status: OrderStatus.dispatched,
        handBackUntilOnPhone: Date.now() + 60_000,
      };
      mockHomeOrders.dataSourceInProgress = [singleJob];
      mockHomeOrders.serverInProgress = [singleJob];

      const { UNSAFE_getByType, getByTestId } = renderHome();

      const cell = UNSAFE_getByType(InProgressCell);
      expect(cell.props.isOneOfTwo).toBe(false);
      expect(getByTestId('job-dropoff-place').props.children).toBe(
        'Drop off: Κέντρο, Κωνσταντά 112',
      );
    });

    it('passes isOneOfTwo={true} for a held pair so the job card omits its drop off line (the stop list above already says it)', () => {
      const [job1, job2] = makePair(true);
      mockHomeOrders.dataSourceInProgress = [job1, job2];
      mockHomeOrders.serverInProgress = [job1, job2];

      const { UNSAFE_getByType, getByTestId, queryByTestId, getByText } =
        renderHome();

      const cell = UNSAFE_getByType(InProgressCell);
      expect(cell.props.isOneOfTwo).toBe(true);
      expect(getByTestId('stack-stop-list')).toBeTruthy();
      expect(queryByTestId('job-dropoff-place')).toBeNull();
      // The stop list above the card shows the area and street for both orders.
      expect(getByText('Drop off · Κέντρο, Κωνσταντά 112')).toBeTruthy();
      expect(getByText('Drop off · Ανάληψη, Ιάσονος 50')).toBeTruthy();
    });

    it('shows job-dropoff-place when a held pair has an unusable stop list on the shown order so no stop list is drawn', () => {
      const [baseJob1, baseJob2] = makePair(true);
      // groupJobs checks job1's list (valid, with pair-2's pickup first), so Home
      // shows job2 as the active order with job1 as partner; job2 carries a stale
      // list for another pair, so stackStopsOf(job2, job1) returns null.
      const job1: Order = {
        ...baseJob1,
        stackStops: [
          { deliveryId: 'pair-2', stop: 'PICKUP' },
          { deliveryId: 'pair-1', stop: 'PICKUP' },
          { deliveryId: 'pair-2', stop: 'DROPOFF' },
          { deliveryId: 'pair-1', stop: 'DROPOFF' },
        ],
      };
      const job2: Order = {
        ...baseJob2,
        stackStops: [
          { deliveryId: 'pair-2', stop: 'PICKUP' },
          { deliveryId: 'other-3', stop: 'PICKUP' },
          { deliveryId: 'pair-2', stop: 'DROPOFF' },
          { deliveryId: 'other-3', stop: 'DROPOFF' },
        ],
      };
      mockHomeOrders.dataSourceInProgress = [job1, job2];
      mockHomeOrders.serverInProgress = [job1, job2];

      const { UNSAFE_getByType, getByTestId, queryByTestId } = renderHome();

      expect(queryByTestId('stack-stop-list')).toBeNull();
      expect(UNSAFE_getByType(InProgressCell).props.isOneOfTwo).toBe(false);
      expect(getByTestId('job-dropoff-place').props.children).toBe(
        'Drop off: Ανάληψη, Ιάσονος 50',
      );
    });
  });
});
