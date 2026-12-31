import React from 'react';
import { NativeModules } from 'react-native';
import { act, cleanup, render } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import { HomeScreen } from './Home';
import { User, UserStatus } from '@app/types/types';
import { OrderSetting } from '@app/types/enums';
import { TabScreens } from '@app/navigation/tabs/types';

// Scope row 433: the real HomeScreen (while Online) tells Android once that it is ready,
// never repeats on redraw, and renders cleanly when NativeModules.Measure is missing (iPhone).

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

jest.mock('@app/hooks/useChat', () => ({
  useChatUnseen: () => false,
}));

const mockHomeOrders = {
  dataSourceNew: [],
  dataSourceInProgress: [],
  handAnswerIds: [],
  serverInProgress: [],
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

describe('HomeScreen reports ready to Android (scope row 433)', () => {
  let queryClient: QueryClient;
  let originalMeasure: unknown;

  const mockNavigation = {
    navigate: jest.fn(),
    setOptions: jest.fn(),
  } as any;

  const mockRoute = {
    key: 'home-key',
    name: TabScreens.Home,
    params: undefined,
  } as any;

  beforeEach(() => {
    // HomeScreen schedules timers through React Query and its children; fake timers keep Jest clean.
    jest.useFakeTimers();
    jest.clearAllMocks();
    originalMeasure = NativeModules.Measure;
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
    NativeModules.Measure = originalMeasure;
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  const tree = (routeKey = 'home-key') => (
    <QueryClientProvider client={queryClient}>
      <NavigationContainer>
        <HomeScreen
          navigation={mockNavigation}
          route={{ ...mockRoute, key: routeKey }}
        />
      </NavigationContainer>
    </QueryClientProvider>
  );

  it('calls NativeModules.Measure.reportReady() once when Home mounts while Online, and not again on redraw', async () => {
    const reportReady = jest.fn();
    NativeModules.Measure = { reportReady };

    const { rerender } = render(tree('home-1'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(reportReady).toHaveBeenCalledTimes(1);

    // Passing a new route prop forces HomeScreen to redraw without unmounting.
    rerender(tree('home-2'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(reportReady).toHaveBeenCalledTimes(1);
  });

  it('renders cleanly while Online when NativeModules.Measure is missing (iPhone)', async () => {
    NativeModules.Measure = undefined;

    expect(() => render(tree())).not.toThrow();
    await act(async () => {
      await Promise.resolve();
    });
  });
});
