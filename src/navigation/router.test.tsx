import React from 'react';
import { render } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';

const mockUseGrantedLocationPermission = jest.fn();
const mockUseLocationPermission = jest.fn(() => ({
  locationPermission: true,
  requestLocationPermission: jest.fn(),
}));
const mockUseLocationTracking = jest.fn();
const mockUseArrivalDetection = jest.fn();
const mockUseClearPassedReadyNotices = jest.fn();
const mockUseOfferPushRegistration = jest.fn();
const mockUseSos = jest.fn((_courierId?: string) => false);
const mockUseUser = jest.fn(() => ({
  user: { id: 'courier-1', name: 'Courier' },
}));

jest.mock('@app/hooks/useLocationPermission', () => ({
  useGrantedLocationPermission: () => mockUseGrantedLocationPermission(),
  useLocationPermission: () => mockUseLocationPermission(),
}));

jest.mock('@app/hooks/useLocationTracking', () => ({
  useLocationTracking: (...args: any[]) => mockUseLocationTracking(...args),
}));

jest.mock('@app/hooks/useSos', () => ({
  useSos: (courierId?: string) => mockUseSos(courierId),
}));

jest.mock('@app/hooks/useArrivalDetection', () => ({
  useArrivalDetection: (...args: any[]) => mockUseArrivalDetection(...args),
}));

jest.mock('@app/hooks/useClearPassedReadyNotices', () => ({
  useClearPassedReadyNotices: (...args: any[]) =>
    mockUseClearPassedReadyNotices(...args),
}));

jest.mock('@app/services/offerPush/registration', () => ({
  useOfferPushRegistration: (...args: any[]) =>
    mockUseOfferPushRegistration(...args),
}));

jest.mock('@app/hooks/useUser', () => () => mockUseUser());

jest.mock('./main/MainNavigation', () => {
  const { View } = require('react-native');
  return {
    MainStack: () => <View testID="mock-main-stack" />,
  };
});

jest.mock('./auth/AuthNavigation', () => {
  const { View } = require('react-native');
  return {
    AuthStack: () => <View testID="mock-auth-stack" />,
  };
});

jest.mock('@app/screens/Loading/Loading', () => {
  const { View } = require('react-native');
  return {
    LoadingScreen: () => <View testID="mock-loading" />,
  };
});

jest.mock('@app/hooks/useOfflineWithoutLocation', () => ({
  useOfflineWithoutLocation: jest.fn(),
}));

jest.mock('@app/screens/StatusPopup/StatusPopupScreen', () => {
  const { View } = require('react-native');
  return {
    StatusPopupScreen: () => <View testID="mock-status-popup" />,
  };
});

jest.mock('@app/screens/AddNote/AddNote', () => {
  const { View } = require('react-native');
  return {
    AddNote: () => <View testID="mock-add-note" />,
  };
});

jest.mock('@app/screens/DeleteNote/DeleteNote', () => {
  const { View } = require('react-native');
  return {
    DeleteNote: () => <View testID="mock-delete-note" />,
  };
});

jest.mock('@app/screens/DatePicker/DatePicker', () => {
  const { View } = require('react-native');
  return {
    DatePickerScreen: () => <View testID="mock-date-picker" />,
  };
});

jest.mock('@app/screens/Sos/SosScreen', () => {
  const { View } = require('react-native');
  return {
    SosScreen: () => <View testID="mock-sos-screen" />,
  };
});

// Spec 0078 (AC-24): the one time notice is its own component; the router only has to mount it for a signed in rider.
const mockPrivacyNoticeOnce = jest.fn(
  (_props: { courierId: string; offline: boolean }) => null,
);
jest.mock('@app/components/PrivacyNoticeOnce/PrivacyNoticeOnce', () => ({
  PrivacyNoticeOnce: (props: { courierId: string; offline: boolean }) =>
    mockPrivacyNoticeOnce(props),
}));

import { UserStatus } from '@app/types/types';
import { Router } from './router';

describe('Router (Row 67, Ruling: one permission reader)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls useGrantedLocationPermission exactly once when rendered', () => {
    render(
      <NavigationContainer>
        <Router />
      </NavigationContainer>,
    );

    expect(mockUseGrantedLocationPermission).toHaveBeenCalledTimes(1);
    expect(mockUseArrivalDetection).toHaveBeenCalledWith('courier-1');
    expect(mockUseClearPassedReadyNotices).toHaveBeenCalledWith('courier-1');
  });

  it('runs arrival detection via ArrivalDetector with undefined when no user is logged in (spec 0021, review nit)', () => {
    mockUseUser.mockReturnValueOnce({ user: undefined as any });

    render(
      <NavigationContainer>
        <Router />
      </NavigationContainer>,
    );

    expect(mockUseArrivalDetection).toHaveBeenCalledWith(undefined);
    expect(mockUseClearPassedReadyNotices).toHaveBeenCalledWith(undefined);
  });

  it('wires useSos and passes sosSharing to useLocationTracking (spec 0022, AC-5)', () => {
    mockUseSos.mockReturnValue(true);

    render(
      <NavigationContainer>
        <Router />
      </NavigationContainer>,
    );

    expect(mockUseSos).toHaveBeenCalledWith('courier-1');
    expect(mockUseLocationTracking).toHaveBeenCalledWith(
      { id: 'courier-1', name: 'Courier' },
      true,
      true,
    );
  });

  it('mounts the one time privacy notice for a signed in rider only (spec 0078, AC-24)', () => {
    render(
      <NavigationContainer>
        <Router />
      </NavigationContainer>,
    );
    // The mocked rider has no status, so is not Offline: the notice is told so.
    expect(mockPrivacyNoticeOnce).toHaveBeenCalledWith({
      courierId: 'courier-1',
      offline: false,
    });

    mockPrivacyNoticeOnce.mockClear();
    mockUseUser.mockReturnValue({ user: undefined as any });
    render(
      <NavigationContainer>
        <Router />
      </NavigationContainer>,
    );
    expect(mockPrivacyNoticeOnce).not.toHaveBeenCalled();
  });

  // Operator's call (review of slice 4): the notice opens only while the rider is Offline.
  it.each([
    [UserStatus.Offline, true],
    [UserStatus.Online, false],
    [UserStatus.LastCall, false],
  ])(
    'tells the privacy notice offline for status %s: %s',
    (status, offline) => {
      mockUseUser.mockReturnValue({
        user: { id: 'courier-1', name: 'Courier', status },
      } as any);
      render(
        <NavigationContainer>
          <Router />
        </NavigationContainer>,
      );
      expect(mockPrivacyNoticeOnce).toHaveBeenCalledWith({
        courierId: 'courier-1',
        offline,
      });
    },
  );
});
