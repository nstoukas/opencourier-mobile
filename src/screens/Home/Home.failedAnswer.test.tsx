// Spec 0085 (AC-9): an answer that fails on the second card. The real `useHomeOrders` takes the offer off
// the list and puts it back, so Home has to find its way to that card again.
import React from 'react';
import { Alert } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import '@app/localization/i18n';
import { Order, UserStatus } from '@app/types/types';
import { OrderSetting } from '@app/types/enums';
import { clearOfferAnswerResult } from '@app/services/offerAnswerResult';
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
const mockDecline = jest.fn();
let mockServerOffers: Order[] = [];
jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      getNewOrders: () => Promise.resolve(mockServerOffers),
      getInProgressOrders: () => Promise.resolve([]),
      acceptOrder: (params: unknown) => mockAccept(params),
      declineOrder: (id: string) => mockDecline(id),
    },
  },
}));

const offer = (id: string, restaurant: string): Order =>
  ({
    id,
    offeredAt: `2026-12-23T10:00:0${id.length % 10}.000Z`,
    currencyCode: 'EUR',
    totalCompensation: 500,
    pickupBusinessName: restaurant,
    pickupLocation: { latitude: 39.36, longitude: 22.94 },
    dropoffLocation: { latitude: 39.37, longitude: 22.95 },
  } as unknown as Order);

describe('Home after a failed answer (spec 0085, AC-9)', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockServerOffers = [offer('a', 'Pizza Roma'), offer('bb', 'Burger House')];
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

  it.each([
    ['Accept', 'offer-accept', mockAccept],
    ['Decline', 'offer-decline', mockDecline],
  ])(
    '%s on the second offer: Home shows that offer again, with its box',
    async (_name, testID, request) => {
      const refused = new AxiosError('Refused');
      refused.response = {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: {} as any,
        data: { result: [{ code: 'NEW_ONE', message: 'No room left.' }] },
      };
      request.mockRejectedValueOnce(refused);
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
      fireEvent.press(screen.getByTestId('home-card-next'));
      expect(screen.getByText('Burger House')).toBeTruthy();

      // Past the answers' dead half second (spec 0088, AC-2).
      act(() => {
        jest.advanceTimersByTime(500);
      });
      fireEvent(screen.getByTestId(testID), 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      });
      await settle();

      expect(request).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Burger House')).toBeTruthy();
      expect(screen.queryByText('Pizza Roma')).toBeNull();
      expect(screen.getByTestId('offer-answer-error')).toBeTruthy();
      expect(screen.getByText('No room left.')).toBeTruthy();
      expect(Alert.alert).not.toHaveBeenCalled();
    },
  );
});
