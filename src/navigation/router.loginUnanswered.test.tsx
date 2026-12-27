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

jest.mock('@app/screens/AddNote/AddNote', () => {
  const { View } = require('react-native');
  return {
    AddNote: () => <View testID="mock-add-note" />,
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

import { NativeModules } from 'react-native';
import { act, cleanup, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearSession,
  forgetLoginUnanswered,
  isLoginUnanswered,
  readSession,
  resetSessionStoreForTests,
  writeSession,
} from '@app/services/sessionStore';
import { Router } from './router';

// Spec 0118 (AC-16) and the night run of 28 December, point 3: the rider's saved details open the map before the
// login is read. While the phone gives no answer for the login, the router shows the first screen instead, where
// "Try again" is. A map that looks signed in and gets no offers would cost the rider pay.

const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';
const LOGIN_TEXT = JSON.stringify({
  accessToken: ACCESS,
  refreshToken: REFRESH,
});
const LOCKED_LOGIN = `v1:${Buffer.from(LOGIN_TEXT, 'utf8').toString('base64')}`;

// The pretend lock module (the real one is Kotlin).
const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();
const phoneGivesNoAnswer = () =>
  unlock.mockRejectedValue(
    Object.assign(new Error('KeyStoreException'), { code: 'NO_ANSWER' }),
  );
const phoneAnswers = () => unlock.mockResolvedValue(LOGIN_TEXT);
const loginIsBroken = () =>
  unlock.mockRejectedValue(
    Object.assign(new Error('AEADBadTagException'), { code: 'BROKEN' }),
  );

describe('Router while the saved login goes unanswered (spec 0118, AC-16)', () => {
  const draw = () =>
    render(
      <NavigationContainer>
        <Router />
      </NavigationContainer>,
    );
  const firstScreen = () => screen.queryByTestId('mock-loading');
  const map = () => screen.queryByTestId('mock-main-stack');
  // Some part of the app asks for the login, as about six do when it opens.
  const somebodyReadsTheLogin = () =>
    act(async () => {
      await readSession();
    });

  beforeEach(async () => {
    jest.clearAllMocks();
    // The rider's details were saved in the last 24 hours, so the app has a user before any login is read.
    mockUseUser.mockReturnValue({
      user: { id: 'courier-1', name: 'Courier' },
    });
    await AsyncStorage.clear();
    await AsyncStorage.setItem('session', LOCKED_LOGIN);
    resetSessionStoreForTests();
    lock.mockReset().mockResolvedValue(LOCKED_LOGIN);
    unlock.mockReset();
    phoneAnswers();
    NativeModules.SessionLock = { lock, unlock };
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    jest.restoreAllMocks();
    delete NativeModules.SessionLock;
  });

  it('with saved details and a login that reads, shows the map', async () => {
    draw();
    await somebodyReadsTheLogin();

    expect(map()).toBeTruthy();
    expect(firstScreen()).toBeNull();
  });

  it('when a read of the login gets no answer, the first screen comes back in place of the map', async () => {
    draw();
    expect(map()).toBeTruthy();
    phoneGivesNoAnswer();

    await somebodyReadsTheLogin();

    expect(isLoginUnanswered()).toBe(true);
    expect(firstScreen()).toBeTruthy();
    expect(map()).toBeNull();
  });

  it('opened while the login is already unanswered, starts on the first screen', async () => {
    phoneGivesNoAnswer();
    await readSession();

    draw();

    expect(firstScreen()).toBeTruthy();
    expect(map()).toBeNull();
  });

  it('once a later read is answered (the rider pressed "Try again"), the map shows', async () => {
    phoneGivesNoAnswer();
    await readSession();
    draw();
    expect(firstScreen()).toBeTruthy();
    phoneAnswers();

    await somebodyReadsTheLogin();

    expect(map()).toBeTruthy();
    expect(firstScreen()).toBeNull();
  });

  it('a broken login is not "no answer": the router does not hold the first screen for it', async () => {
    loginIsBroken();
    draw();

    await somebodyReadsTheLogin();

    // The first screen itself ends this session and the user goes with it (Loading and session tests).
    expect(isLoginUnanswered()).toBe(false);
    expect(map()).toBeTruthy();
  });

  it('removing the login does not bring the map back: a session that is ending never draws it (review, finding 4)', async () => {
    phoneGivesNoAnswer();
    await readSession();
    draw();
    expect(firstScreen()).toBeTruthy();

    // The first step of the clean up. The saved rider is still there at this moment.
    await act(async () => {
      await clearSession();
    });

    expect(firstScreen()).toBeTruthy();
    expect(map()).toBeNull();
  });

  it('the wait ends when the end of the session says so, and at a new sign in', async () => {
    phoneGivesNoAnswer();
    await readSession();
    draw();
    expect(firstScreen()).toBeTruthy();

    act(() => forgetLoginUnanswered());
    expect(map()).toBeTruthy();

    await somebodyReadsTheLogin();
    expect(firstScreen()).toBeTruthy();
    await act(async () => {
      await writeSession(ACCESS, REFRESH);
    });
    expect(map()).toBeTruthy();
  });

  it('with no saved details the first screen shows as always, answered or not', () => {
    mockUseUser.mockReturnValue({ user: undefined as any });

    draw();

    expect(firstScreen()).toBeTruthy();
    expect(map()).toBeNull();
  });

  it('stops listening when it is taken off the screen', async () => {
    const view = draw();
    view.unmount();
    phoneGivesNoAnswer();

    // Would warn about an update on an unmounted component if the router still listened.
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    await readSession();

    expect(errors).not.toHaveBeenCalled();
  });
});
