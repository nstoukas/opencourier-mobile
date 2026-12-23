import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import '@app/localization/i18n';
import { HomeScreen } from './Home';
import { User, UserStatus } from '@app/types/types';
import { OrderSetting } from '@app/types/enums';
import { DrawerScreens } from '@app/navigation/drawer/types';
import { MainScreens } from '@app/navigation/main/types';
import { useCancelledJobs } from '@app/hooks/useCancelledJobs';
import { useTakenAwayJobs } from '@app/hooks/useTakenAwayJobs';
import {
  CancelledJob,
  loadAcknowledged,
} from '@app/services/cancelledJobs/cancelledJobs';
import {
  loadTakenAwayAcknowledged,
  TakenAwayJob,
} from '@app/services/takenAwayJobs/takenAwayJobs';

jest.mock('@app/hooks/useCancelledJobs');
jest.mock('@app/hooks/useTakenAwayJobs');

jest.mock('@app/services/cancelledJobs/cancelledJobs', () => {
  const actual = jest.requireActual(
    '@app/services/cancelledJobs/cancelledJobs',
  );
  return {
    ...actual,
    loadAcknowledged: jest.fn(),
  };
});

jest.mock('@app/services/takenAwayJobs/takenAwayJobs', () => {
  const actual = jest.requireActual(
    '@app/services/takenAwayJobs/takenAwayJobs',
  );
  return {
    ...actual,
    loadTakenAwayAcknowledged: jest.fn(),
  };
});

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
  updateDeliverySettings: jest.fn(),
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

jest.mock('@app/hooks/useHomeOrders', () => ({
  useHomeOrders: () => ({
    dataSourceNew: [],
    dataSourceInProgress: [],
    serverInProgress: [],
    timeLeftForOffer: jest.fn().mockReturnValue(30_000),
    totalTimeForOffer: jest.fn().mockReturnValue(60_000),
    waitedTimeForOffer: jest.fn().mockReturnValue(0),
    refetchNew: jest.fn(),
    refetchInProgress: jest.fn(),
    declineOrderFn: jest.fn(),
    acceptOrderFn: jest.fn(),
    isLoading: false,
  }),
}));

const sampleCancelledJob: CancelledJob = {
  id: 'del-cancelled-1',
  orderReference: 'ORD-C1',
  pickupName: 'Taverna',
  pickupBusinessName: 'Taverna Volos',
  pickupAddress: 'Argonafton 10, Volos',
  pickupPhoneNumber: '+302421011111',
  cancelledBy: 'RESTAURANT',
  cancelledAt: '2026-12-12T10:00:00.000Z',
  pickedUp: false,
  payAmount: 350,
  currencyCode: 'EUR',
  foodOutcome: null,
};

const samplePickedUpCancelledJob: CancelledJob = {
  ...sampleCancelledJob,
  id: 'del-cancelled-food-1',
  pickedUp: true,
  foodOutcome: null,
};

const sampleTakenAwayJob: TakenAwayJob = {
  id: 'evt-taken-1',
  deliveryId: 'cmxjdm95i00cuijayol985ujg',
  orderReference: 'LONG-REF-DO-NOT-SHOW',
  restaurantName: 'Burger Volos',
  kind: 'REASSIGNED',
  takenAt: '2026-12-12T10:05:00.000Z',
  pickedUp: true,
  payAmount: 450,
  currencyCode: 'EUR',
};

const flushMicrotasks = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('HomeScreen taken away and cancelled card coordination (spec 0070, AC-3, AC-8, review fixes)', () => {
  const mockNav = {
    navigate: jest.fn(),
    toggleDrawer: jest.fn(),
  } as any;

  const mockRoute = {
    key: 'home-key',
    name: DrawerScreens.Home,
    params: undefined,
  } as any;

  let testQueryClient: QueryClient;
  let currentRender: ReturnType<typeof render> | null = null;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    await AsyncStorage.clear();
    (useCancelledJobs as jest.Mock).mockReturnValue({ data: [] });
    (useTakenAwayJobs as jest.Mock).mockReturnValue({ data: [] });
    (loadAcknowledged as jest.Mock).mockResolvedValue(new Set());
    (loadTakenAwayAcknowledged as jest.Mock).mockResolvedValue(new Set());

    testQueryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
  });

  afterEach(() => {
    currentRender?.unmount();
    currentRender = null;
    testQueryClient.clear();
    jest.useRealTimers();
  });

  const renderHome = () => {
    currentRender = render(
      <QueryClientProvider client={testQueryClient}>
        <NavigationContainer>
          <HomeScreen navigation={mockNav} route={mockRoute} />
        </NavigationContainer>
      </QueryClientProvider>,
    );
    return currentRender;
  };

  it('never shows TakenAwayJobCard while CancelledJobCard is still reading storage on a cold start, and never mounts two modals at once (AC-8)', async () => {
    // Cold start: both cards have pending items, and taken away's storage read resolves first.
    let resolveCancelledLoad!: (ids: Set<string>) => void;
    (loadAcknowledged as jest.Mock).mockReturnValue(
      new Promise<Set<string>>(resolve => {
        resolveCancelledLoad = resolve;
      }),
    );
    (loadTakenAwayAcknowledged as jest.Mock).mockResolvedValue(new Set());
    (useCancelledJobs as jest.Mock).mockReturnValue({
      data: [samplePickedUpCancelledJob],
    });
    (useTakenAwayJobs as jest.Mock).mockReturnValue({
      data: [sampleTakenAwayJob],
    });

    const tree = renderHome();
    await flushMicrotasks();

    // CancelledJobCard has not finished reading storage yet (showing === null):
    // TakenAwayJobCard must wait and must NOT open a modal yet.
    expect(screen.queryByTestId('taken-away-card')).toBeNull();
    expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
    expect(tree.UNSAFE_queryAllByType('Modal' as any)).toHaveLength(0);

    // Now CancelledJobCard finishes reading storage -> only the cancelled card's modal opens.
    await act(async () => {
      resolveCancelledLoad(new Set());
      await Promise.resolve();
    });

    expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
    expect(screen.queryByTestId('taken-away-card')).toBeNull();
    expect(tree.UNSAFE_queryAllByType('Modal' as any)).toHaveLength(1);
  });

  it('shows a cancelled job owing a food answer first, then the taken away card once the cancelled card is set aside (AC-8)', async () => {
    (useCancelledJobs as jest.Mock).mockReturnValue({
      data: [samplePickedUpCancelledJob],
    });
    (useTakenAwayJobs as jest.Mock).mockReturnValue({
      data: [sampleTakenAwayJob],
    });

    const tree = renderHome();
    await flushMicrotasks();

    // Only the cancelled card covers the screen.
    expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
    expect(screen.queryByTestId('taken-away-card')).toBeNull();
    expect(tree.UNSAFE_queryAllByType('Modal' as any)).toHaveLength(1);

    // Rider sets the cancelled card aside with Later -> notice appears and taken away card takes its turn.
    fireEvent.press(screen.getByLabelText('Later'));
    await flushMicrotasks();

    expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
    expect(screen.getByTestId('notice-job-cancelled')).toBeTruthy();
    expect(screen.getByTestId('taken-away-card')).toBeTruthy();
    expect(tree.UNSAFE_queryAllByType('Modal' as any)).toHaveLength(1);

    // Tapping the cancelled notice brings the cancelled card back and hides the taken away card -> still only one modal.
    fireEvent.press(screen.getByTestId('notice-job-cancelled-body'));
    await flushMicrotasks();

    expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
    expect(screen.queryByTestId('taken-away-card')).toBeNull();
    expect(tree.UNSAFE_queryAllByType('Modal' as any)).toHaveLength(1);
  });

  it('keeps TakenAwayJobCard Later state when a cancelled card arrives and is then closed (review fix)', async () => {
    // Start with only a taken away job.
    (useCancelledJobs as jest.Mock).mockReturnValue({ data: [] });
    (useTakenAwayJobs as jest.Mock).mockReturnValue({
      data: [sampleTakenAwayJob],
    });

    const tree = renderHome();
    await flushMicrotasks();

    expect(screen.getByTestId('taken-away-card')).toBeTruthy();

    // Rider taps Later -> taken away card steps aside behind its notice.
    fireEvent.press(screen.getByLabelText('Later'));
    await flushMicrotasks();

    expect(screen.queryByTestId('taken-away-card')).toBeNull();
    expect(screen.getByTestId('notice-job-taken-away')).toBeTruthy();

    // A pre-pickup cancelled job now arrives and covers the screen.
    (useCancelledJobs as jest.Mock).mockReturnValue({
      data: [sampleCancelledJob],
    });
    tree.rerender(
      <QueryClientProvider client={testQueryClient}>
        <NavigationContainer>
          <HomeScreen navigation={mockNav} route={mockRoute} />
        </NavigationContainer>
      </QueryClientProvider>,
    );
    await flushMicrotasks();

    expect(screen.getByTestId('cancelled-job-card')).toBeTruthy();
    expect(screen.queryByTestId('notice-job-taken-away')).toBeNull();

    // Rider closes the cancelled job with OK.
    await act(async () => {
      fireEvent.press(screen.getByText('OK'));
      await Promise.resolve();
    });
    await flushMicrotasks();

    // Taken away card must stay behind its notice (Later NOT forgotten, modal does NOT pop back up).
    expect(screen.queryByTestId('cancelled-job-card')).toBeNull();
    expect(screen.queryByTestId('taken-away-card')).toBeNull();
    expect(screen.getByTestId('notice-job-taken-away')).toBeTruthy();

    // And the card is not lost for good: tapping the notice reopens it.
    fireEvent.press(screen.getByTestId('notice-job-taken-away-body'));
    expect(screen.getByTestId('taken-away-card')).toBeTruthy();
  });

  it('opens dispatch chat untagged (no order param) from a picked-up TakenAwayJobCard and sets the card aside (AC-3, AC-5)', async () => {
    (useCancelledJobs as jest.Mock).mockReturnValue({ data: [] });
    (useTakenAwayJobs as jest.Mock).mockReturnValue({
      data: [sampleTakenAwayJob],
    });

    renderHome();
    await flushMicrotasks();

    expect(screen.getByTestId('taken-away-card')).toBeTruthy();

    fireEvent.press(screen.getByText('Chat'));
    await flushMicrotasks();

    expect(mockNav.navigate).toHaveBeenCalledTimes(1);
    expect(mockNav.navigate).toHaveBeenCalledWith(MainScreens.Chat);
    // Must not pass delivery/order params (server refuses chat tagged with a job no longer held).
    expect(mockNav.navigate.mock.calls[0]).toHaveLength(1);
    expect(screen.queryByTestId('taken-away-card')).toBeNull();
    expect(screen.getByTestId('notice-job-taken-away')).toBeTruthy();
  });
});
