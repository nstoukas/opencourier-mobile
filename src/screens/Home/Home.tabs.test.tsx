import React from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import { Tabs } from '@app/navigation/tabs/TabNavigation';
import { HomeCard } from '@app/components/HomeCard/HomeCard';
import { RouteMap } from '@app/components/RouteMap/RouteMap';
import { MapNotices } from '@app/components/MapNotices/MapNotices';
import { Order, StackStop, User, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';

// Spec 0088 (AC-2, AC-14): the real Home inside the real tabs. The other three tabs are stand ins.

function mockScreen() {
  return () => null;
}
jest.mock('@app/screens/Earnings/Earnings', () => ({ Earnings: mockScreen() }));
jest.mock('@app/screens/Settings/Settings', () => ({
  SettingsScreen: mockScreen(),
}));
jest.mock('@app/screens/More/More', () => ({ More: mockScreen() }));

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

const mockUser = {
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
jest.mock('@app/hooks/useChat', () => ({ useChatUnseen: () => false }));

const mockAccept = jest.fn();
const mockDecline = jest.fn();
let mockOrders: { offers: Order[]; jobs: Order[] } = { offers: [], jobs: [] };
const mockListeners = new Set<() => void>();
const mockStable = {
  handAnswerIds: [] as string[],
  timeLeftForOffer: () => 30000,
  totalTimeForOffer: () => 60000,
  waitedTimeForOffer: () => 0,
  refetchNew: jest.fn(),
  refetchInProgress: jest.fn(),
  declineOrderFn: (id: string) => mockDecline(id),
  acceptOrderFn: (id: string) => mockAccept(id),
  isLoading: false,
};
jest.mock('@app/hooks/useHomeOrders', () => ({
  useHomeOrders: () => {
    const { useSyncExternalStore: useStore } = require('react');
    const { offers, jobs } = useStore(
      (listener: () => void) => {
        mockListeners.add(listener);
        return () => mockListeners.delete(listener);
      },
      () => mockOrders,
    );
    return {
      ...mockStable,
      dataSourceNew: offers,
      dataSourceInProgress: jobs,
      serverInProgress: jobs,
    };
  },
}));

const setOrders = (offers: Order[], jobs: Order[] = []) =>
  act(() => {
    mockOrders = { offers, jobs };
    mockListeners.forEach(listener => listener());
  });

const order = (id: string, extra: Partial<Order> = {}) =>
  ({
    id,
    currencyCode: 'EUR',
    deliveryFee: 450,
    pickupBusinessName: `Shop ${id}`,
    dropoffArea: 'Center',
    pickupLocation: { latitude: 39.36, longitude: 22.94 },
    dropoffLocation: { latitude: 39.37, longitude: 22.95 },
    ...extra,
  } as unknown as Order);

const stops = (a: string, b: string): StackStop[] => [
  { deliveryId: a, stop: 'PICKUP' },
  { deliveryId: b, stop: 'PICKUP' },
  { deliveryId: a, stop: 'DROPOFF' },
  { deliveryId: b, stop: 'DROPOFF' },
];

const offer = order('offer-1');
const job = order('job-1', { status: OrderStatus.dispatched });
const pair = ['pair-1', 'pair-2'].map(id =>
  order(id, { offerGroupId: 'g1', stackStops: stops('pair-1', 'pair-2') }),
);
const addOn = order('add-1', {
  addOn: true,
  extraKm: 1,
  extraMinutes: 3,
  stackStops: stops('job-1', 'add-1'),
});

let queryClient: QueryClient;

const draw = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <NavigationContainer>
        <Tabs />
      </NavigationContainer>
    </QueryClientProvider>,
  );

const tabs = () => screen.queryByTestId('tab-bar');
const wait = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });
const holdAccept = () => {
  fireEvent(screen.getByTestId('offer-accept'), 'pressIn');
  wait(200);
  fireEvent(screen.getByTestId('offer-accept'), 'pressOut');
};
// The covered tab is hidden from screen readers, so it has to be asked for.
const press = (tab: string) =>
  fireEvent.press(screen.getByTestId(`tab-${tab}`));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockOrders = { offers: [], jobs: [] };
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('the tabs and the card on Map (AC-2)', () => {
  it.each([
    ['waiting for offers', [], []],
    ['a held job', [], [job]],
  ])('are drawn with %s', (_case, offers, jobs) => {
    mockOrders = { offers, jobs };
    draw();
    expect(tabs()).toBeTruthy();
  });

  it.each([
    ['an offer alone', [offer], []],
    ['two offered together', pair, []],
    ['one more for the road', [addOn], [job]],
  ])('are not drawn while the card is %s', (_case, offers, jobs) => {
    mockOrders = { offers, jobs };
    draw();
    expect(screen.getByTestId('offer-accept')).toBeTruthy();
    expect(tabs()).toBeNull();
  });

  it('go when an offer arrives and come back when it ends', () => {
    draw();
    expect(tabs()).toBeTruthy();
    setOrders([offer]);
    expect(tabs()).toBeNull();
    setOrders([]);
    expect(tabs()).toBeTruthy();
  });

  it('come back when the rider pages to a held job, and go again on paging back', () => {
    mockOrders = { offers: [offer], jobs: [job] };
    draw();
    expect(tabs()).toBeNull();
    fireEvent.press(screen.getByTestId('home-card-next'));
    expect(screen.queryByTestId('offer-accept')).toBeNull();
    expect(tabs()).toBeTruthy();
    fireEvent.press(screen.getByTestId('home-card-previous'));
    expect(tabs()).toBeNull();
  });

  it('stay when an offer arrives while another tab is open', () => {
    draw();
    press('Earnings');
    setOrders([offer]);
    expect(tabs()).toBeTruthy();
    // And go once the rider is back on Map.
    press('Home');
    expect(tabs()).toBeNull();
  });
});

describe('a tap meant for a tab never answers (AC-2)', () => {
  // A short tap: it starts and ends inside the first half second.
  const tapAccept = () => {
    fireEvent(screen.getByTestId('offer-accept'), 'pressIn');
    wait(250);
    fireEvent(screen.getByTestId('offer-accept'), 'pressOut');
  };

  it('a short tap in the first half second of an offer answers nothing, a later hold does', () => {
    draw();
    setOrders([offer]);
    wait(200);
    tapAccept();
    wait(50);
    expect(mockAccept).not.toHaveBeenCalled();

    holdAccept();
    expect(mockAccept).toHaveBeenCalledWith('offer-1');
  });

  it('the half second starts again each time the rider comes back to Map', () => {
    draw();
    // The offer arrives while the rider is on Earnings, where the tabs stay.
    press('Earnings');
    setOrders([offer]);
    wait(2000);
    press('Home');
    expect(tabs()).toBeNull();

    tapAccept();
    wait(250);
    expect(mockAccept).not.toHaveBeenCalled();

    holdAccept();
    expect(mockAccept).toHaveBeenCalledTimes(1);
  });
});

describe('Home sizes itself from the room above the tabs (AC-14)', () => {
  const layout = (height: number) =>
    fireEvent(screen.getByTestId('home-screen'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
    });
  const bar = (y: number, height: number) =>
    fireEvent(screen.getByTestId('home-bar-row'), 'layout', {
      nativeEvent: { layout: { x: 0, y, width: 360, height } },
    });

  it('uses the window until it is measured, then its own height for the panel, map and notices', () => {
    let windowHeight = 0;
    const Probe = () => {
      windowHeight = useWindowDimensions().height;
      return null;
    };
    render(<Probe />);
    draw();
    expect(screen.UNSAFE_getByType(HomeCard).props.roomHeight).toBe(
      windowHeight,
    );
    layout(500);
    expect(screen.UNSAFE_getByType(HomeCard).props.roomHeight).toBe(500);
    expect(screen.UNSAFE_getByType(RouteMap).props.mapHeight).toBe(500);
    expect(screen.UNSAFE_getByType(MapNotices).props.roomHeight).toBe(500);
  });

  it('keeps the panel under the bar at the top, whatever the letters do to it', () => {
    mockOrders = { offers: [], jobs: [job] };
    draw();
    layout(500);
    const maxHeight = () =>
      StyleSheet.flatten(screen.getByTestId('home-card-job').props.style)
        .maxHeight;
    bar(40, 60);
    // 78% of the room is under what the bar leaves (500 - 100 - 8).
    expect(maxHeight()).toBeCloseTo(390);
    bar(40, 160);
    expect(maxHeight()).toBeCloseTo(500 - 200 - 8);
  });

  it("tells the panel whether the tabs are under it, for the phone's strip", () => {
    draw();
    expect(screen.UNSAFE_getByType(HomeCard).props.tabsShown).toBe(true);
    setOrders([offer]);
    expect(screen.UNSAFE_getByType(HomeCard).props.tabsShown).toBe(false);
  });

  it('tells the map whether Home is the screen in front', () => {
    draw();
    expect(screen.UNSAFE_getByType(RouteMap).props.inFront).toBe(true);
    press('Settings');
    expect(screen.UNSAFE_getByType(RouteMap).props.inFront).toBe(false);
  });
});
