import React from 'react';
import { render, screen, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeScreen } from './Home';
import { User, UserStatus } from '@app/types/types';
import { OrderSetting } from '@app/types/enums';
import { HomeCard } from '@app/components/HomeCard/HomeCard';
import * as locationForOnline from '@app/services/locationForOnline';
import * as goOnlineChecks from '@app/services/offerPush/goOnlineChecks';
import '@app/localization/i18n';

let mockIsFocused = true;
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

const mockUpdateStatus = jest.fn();
let mockUser: User | undefined = {
  id: 'courier-1',
  status: UserStatus.Offline,
  deliverySetting: OrderSetting.manual,
  createdAt: new Date().toISOString(),
} as User;

jest.mock('@app/hooks/useUser', () => () => ({
  user: mockUser,
  isLoading: false,
  updateStatus: mockUpdateStatus,
}));

const mockRequestLocationPermission = jest.fn();
jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: false,
    requestLocationPermission: mockRequestLocationPermission,
  }),
}));

describe('Home screen going Online gate (spec 0039, AC-16)', () => {
  let queryClient: QueryClient;
  const mockNavigation: any = {
    navigate: jest.fn(),
    setOptions: jest.fn(),
    dispatch: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = {
      id: 'courier-1',
      status: UserStatus.Offline,
      deliverySetting: OrderSetting.manual,
      createdAt: new Date().toISOString(),
    } as User;
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderHome = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <HomeScreen navigation={mockNavigation} route={{} as any} />
      </QueryClientProvider>,
    );

  it('going Online with location refused keeps the rider Offline and returns swipe knob to start (Clause 10)', async () => {
    jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(false);

    renderHome();

    const homeCard = screen.UNSAFE_getByType(HomeCard);
    expect(homeCard.props.mode).toBe('offline');
    expect(homeCard.props.goOnlineAttempt).toBe(0);

    // Trigger swipe to go Online
    await act(async () => {
      await homeCard.props.onGoOnline(true);
    });

    expect(mockUpdateStatus).not.toHaveBeenCalled();

    // The attempt counter increments to change the ButtonSwipe key, springing the knob back
    const updatedHomeCard = screen.UNSAFE_getByType(HomeCard);
    expect(updatedHomeCard.props.goOnlineAttempt).toBe(1);
  });

  it('going Online with location granted sets the rider Online', async () => {
    jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(true);

    renderHome();

    const homeCard = screen.UNSAFE_getByType(HomeCard);

    // Trigger swipe to go Online
    await act(async () => {
      await homeCard.props.onGoOnline(true);
    });

    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Online);
  });

  // Spec 0086 (AC-19): logout swaps Home away while a question of the going Online checks is open.
  it('a rider who logged out while the questions were open is not set Online', async () => {
    jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(true);
    let answer!: () => void;
    const checks = jest
      .spyOn(goOnlineChecks, 'prepareToGoOnline')
      .mockReturnValue(
        new Promise<void>(resolve => {
          answer = resolve;
        }),
      );

    const view = renderHome();
    const homeCard = screen.UNSAFE_getByType(HomeCard);
    let going!: Promise<void>;
    await act(async () => {
      going = homeCard.props.onGoOnline(true);
    });
    expect(checks).toHaveBeenCalled();

    view.unmount();
    await act(async () => {
      answer();
      await going;
    });

    expect(mockUpdateStatus).not.toHaveBeenCalled();
    checks.mockRestore();
  });

  // Row 333: a screen reader's second double tap must not start the questions again.
  it('Go online activated twice asks once and updates once', async () => {
    const location = jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(true);
    let answer!: () => void;
    const checks = jest
      .spyOn(goOnlineChecks, 'prepareToGoOnline')
      .mockReturnValue(
        new Promise<void>(resolve => {
          answer = resolve;
        }),
      );
    location.mockClear();

    renderHome();
    const { onGoOnline } = screen.UNSAFE_getByType(HomeCard).props;
    let first!: Promise<void>;
    let second!: Promise<void>;
    await act(async () => {
      first = onGoOnline(true);
      second = onGoOnline(true);
    });
    await act(async () => {
      answer();
      await Promise.all([first, second]);
    });

    expect(location).toHaveBeenCalledTimes(1);
    expect(checks).toHaveBeenCalledTimes(1);
    expect(mockUpdateStatus).toHaveBeenCalledTimes(1);
    checks.mockRestore();
  });

  it('Go online works again after a refusal', async () => {
    const location = jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);

    renderHome();
    await act(async () => {
      await screen.UNSAFE_getByType(HomeCard).props.onGoOnline(true);
    });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
    await act(async () => {
      await screen.UNSAFE_getByType(HomeCard).props.onGoOnline(true);
    });

    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Online);
    location.mockRestore();
  });
});
