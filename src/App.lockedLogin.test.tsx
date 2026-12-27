import React from 'react';
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';

// Spec 0118 and its review of 28 December (findings 1, 3, 4 and 7): the whole app, as a rider opens it, with a
// login that is stored locked. Everything is real but the server, the live socket and the lock itself, which is
// Kotlin: a pretend `NativeModules.SessionLock` stands in for it.

let activeQueryClient: QueryClient | undefined;

jest.mock('@tanstack/react-query', () => {
  const actual = jest.requireActual('@tanstack/react-query');
  return {
    ...actual,
    QueryClient: class extends actual.QueryClient {
      constructor(config?: any) {
        super(config);
        activeQueryClient = this as unknown as QueryClient;
      }
    },
  };
});

import '@app/localization/i18n';
import App from '../App';
import { client } from '@app/services/Client';
import * as dialog from '@app/services/dialog';
import {
  addJobSteps,
  resetOutboxForTests,
  waitingCount,
} from '@app/services/jobStepOutbox';
import { answerOffer } from '@app/services/offerPush/answerOffer';
import {
  clearDeclineFailed,
  isDeclineFailed,
  markDeclineFailed,
  offerKeyOf,
} from '@app/services/offerPush/answeredOffers';
import { saveSession } from '@app/services/session';
import {
  hasSession,
  isLoginUnanswered,
  readAccessToken,
  resetSessionStoreForTests,
} from '@app/services/sessionStore';
import { User, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';
import { socketUrl } from '@app/utilities/config';
import { QueryKeys } from '@app/utilities/queryKeys';

// Under Jest the library's `GestureHandlerRootView` is a plain `View`, which any View would satisfy. A
// stand in of its own is in the tree only if the app really draws the library's wrapper.
jest.mock('react-native-gesture-handler', () => {
  const actual = jest.requireActual('react-native-gesture-handler');
  const { View } = require('react-native');
  return {
    ...actual,
    GestureHandlerRootView: (props: object) => (
      <View {...props} testID="gesture-root" />
    ),
  };
});

// Fake socket class to intercept socket connection through row 57's seam
class FakeSocket {
  connected = false;
  active = true;
  events = new Map<string, Array<(...args: any[]) => void>>();
  connectCalls = 0;
  disconnectCalls = 0;
  removeAllListenersCalls = 0;

  constructor(public readonly url: string, public readonly token: string) {}

  on(event: string, listener: (...args: any[]) => void) {
    const list = this.events.get(event) ?? [];
    list.push(listener);
    this.events.set(event, list);
    return this;
  }

  emit(event: string, ...args: any[]) {
    const list = this.events.get(event) ?? [];
    for (const listener of [...list]) {
      listener(...args);
    }
  }

  connect() {
    this.connectCalls++;
  }

  disconnect() {
    this.disconnectCalls++;
  }

  removeAllListeners() {
    this.removeAllListenersCalls++;
    this.events.clear();
  }
}

const mockCreateCourierSocket = jest.fn(
  (url: string, token: string) => new FakeSocket(url, token),
);

// Intercept socket creation seam so tests never touch the network
jest.mock('@app/services/liveConnection', () => {
  const actual = jest.requireActual('@app/services/liveConnection');
  return {
    ...actual,
    createCourierSocket: (url: string, token: string) =>
      mockCreateCourierSocket(url, token),
  };
});

const mockGetUser = jest.fn();
const mockRegisterDevice = jest.fn();
const mockGetNewOrders = jest.fn();
const mockGetInProgressOrders = jest.fn();
const mockGetOrdersHistory = jest.fn();

jest.mock('@app/services/service', () => ({
  services: {
    userService: {
      getUser: () => mockGetUser(),
      setUserStatus: jest.fn().mockResolvedValue({}),
      setDeliverySettings: jest.fn().mockResolvedValue({}),
      setUserLocation: jest.fn().mockResolvedValue({}),
    },
    notificationDeviceService: {
      registerDevice: (token: string) => mockRegisterDevice(token),
    },
    orderService: {
      getNewOrders: () => mockGetNewOrders(),
      getInProgressOrders: () => mockGetInProgressOrders(),
      getOrdersHistory: () => mockGetOrdersHistory(),
      acceptOrder: jest.fn().mockResolvedValue({}),
      declineOrder: jest.fn().mockResolvedValue({}),
    },
  },
}));

// Tokens that look like real ones.
const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';
const LOGIN_TEXT = JSON.stringify({
  accessToken: ACCESS,
  refreshToken: REFRESH,
});
const LOCKED_LOGIN = `v1:${Buffer.from(LOGIN_TEXT, 'utf8').toString('base64')}`;

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();
// The Kotlin module refuses with a code and the name of what went wrong.
const phoneGivesNoAnswer = () =>
  unlock.mockRejectedValue(
    Object.assign(new Error('KeyStoreException'), { code: 'NO_ANSWER' }),
  );
const phoneAnswers = () => unlock.mockResolvedValue(LOGIN_TEXT);
const loginIsBroken = () =>
  unlock.mockRejectedValue(
    Object.assign(new Error('AEADBadTagException'), { code: 'BROKEN' }),
  );

const riderOnline: User = {
  id: 'courier-1',
  userId: 'user-1',
  email: 'rider@example.com',
  role: ['courier'],
  firstName: 'Nikos',
  lastName: 'Courier',
  status: UserStatus.Online,
  deliverySetting: OrderSetting.manual,
  node_uri: 'http://localhost:3000',
  createdAt: '2026-01-01T00:00:00.000Z',
  currentLocation: {
    latitude: 39.36,
    longitude: 22.94,
  },
};
const heldJob = {
  id: 'job-1',
  status: OrderStatus.dispatched,
  currencyCode: 'EUR',
  pickupName: 'Pizza Roma',
  pickupLocation: { latitude: 39.36, longitude: 22.94 },
  dropoffLocation: { latitude: 39.37, longitude: 22.95 },
};

// What the app saved the last time it ran (spec 0009): the rider and the job they hold, as the app's own
// `PersistQueryClientProvider` writes them. With this the app has a rider before any login is read.
const saveRiderDetails = () => {
  const savedQuery = (queryKey: string[], data: unknown) => ({
    queryKey,
    queryHash: JSON.stringify(queryKey),
    state: {
      data,
      dataUpdateCount: 1,
      dataUpdatedAt: Date.now(),
      error: null,
      errorUpdateCount: 0,
      errorUpdatedAt: 0,
      fetchFailureCount: 0,
      fetchFailureReason: null,
      fetchMeta: null,
      isInvalidated: false,
      status: 'success',
      fetchStatus: 'idle',
    },
  });
  return AsyncStorage.setItem(
    'queryCache',
    JSON.stringify({
      buster: '',
      timestamp: Date.now(),
      clientState: {
        mutations: [],
        queries: [
          savedQuery([QueryKeys.user], riderOnline),
          savedQuery([QueryKeys.inProgressOrders], [heldJob]),
        ],
      },
    }),
  );
};

const LOG_IN_AGAIN_TITLE = 'Please log in again';
const LOG_IN_AGAIN_BODY = 'Log in again to get orders.';

describe('the whole app with a locked login (spec 0118, review of 28 December)', () => {
  const originalOS = Platform.OS;
  let realAdapter: typeof client.defaults.adapter;
  // For each registration of this phone for offer pushes: could the request carry a login when it was sent?
  let registeredWithLogin: boolean[];
  const declined = offerKeyOf('delivery-9', '2026-12-28T10:00:00.000Z');

  // Lets the clock run, with everything that waits on it.
  const pass = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  const socketsOpenedWithLogin = () =>
    mockCreateCourierSocket.mock.calls.filter(
      ([url, token]) => url === socketUrl && token === ACCESS,
    );

  beforeEach(async () => {
    // Fake timers prevent React Query's gc and retry timers from keeping Jest alive
    jest.useFakeTimers();
    jest.clearAllMocks();
    dialog.clearDialogs();
    resetOutboxForTests();
    await AsyncStorage.clear();
    activeQueryClient?.clear();
    // Push registration is Android only for now (row 59).
    Platform.OS = 'android';
    lock.mockReset().mockResolvedValue(LOCKED_LOGIN);
    unlock.mockReset();
    phoneAnswers();
    NativeModules.SessionLock = { lock, unlock };
    // A login, so what an earlier test was told does not silence this one. Then the phone is as a new start of
    // the app finds it: the rider's saved details, one locked login, and nothing in memory.
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await AsyncStorage.clear();
    await clearDeclineFailed();
    await saveRiderDetails();
    await AsyncStorage.setItem('session', LOCKED_LOGIN);
    resetSessionStoreForTests();
    jest.clearAllMocks();

    // The server answers a request only when it carries a login, as the real one does.
    const answersOnlyWithLogin = (answer: unknown) => async () => {
      if (!(await readAccessToken())) {
        throw Object.assign(new Error('Request failed with status code 401'), {
          response: { status: 401, data: {} },
        });
      }
      return answer;
    };
    mockGetUser.mockImplementation(answersOnlyWithLogin(riderOnline));
    mockGetNewOrders.mockImplementation(answersOnlyWithLogin([]));
    mockGetInProgressOrders.mockImplementation(answersOnlyWithLogin([heldJob]));
    mockGetOrdersHistory.mockImplementation(answersOnlyWithLogin([]));
    registeredWithLogin = [];
    mockRegisterDevice.mockImplementation(async () => {
      registeredWithLogin.push((await readAccessToken()) !== null);
    });
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    // Nothing here may reach a real server (the dev backend may be running on this machine, and it would refuse
    // this login and end the session). Whatever the app asks beyond the stand ins above gets no answer.
    realAdapter = client.defaults.adapter;
    client.defaults.adapter = async () => {
      throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
    };
    // Android's permission box does not exist under Jest: the rider has allowed everything it is asked for.
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
    jest
      .spyOn(PermissionsAndroid, 'request')
      .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({
      [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]:
        PermissionsAndroid.RESULTS.GRANTED,
      [PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]:
        PermissionsAndroid.RESULTS.GRANTED,
    } as any);
  });

  afterEach(async () => {
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    screen.unmount();
    dialog.clearDialogs();
    activeQueryClient?.clear();
    jest.restoreAllMocks();
    delete NativeModules.SessionLock;
    client.defaults.adapter = realAdapter;
    Platform.OS = originalOS;
  });

  describe('the phone gives no answer at first, and answers after "Try again" (finding 1)', () => {
    it('the live connection opens and the phone is registered for offer pushes, without a restart', async () => {
      phoneGivesNoAnswer();
      render(<App />);

      // The first screen comes back with "Try again" once both tries at the key have failed.
      expect(await screen.findByText('Try again')).toBeTruthy();
      expect(isLoginUnanswered()).toBe(true);
      // Nothing could start so far: no login was readable.
      expect(socketsOpenedWithLogin()).toEqual([]);
      expect(registeredWithLogin).not.toContain(true);

      phoneAnswers();
      fireEvent.press(screen.getByText('Try again'));

      expect(await screen.findByTestId('home-screen')).toBeTruthy();
      await pass(1000);
      expect(screen.queryByText('Try again')).toBeNull();
      // The rider is Online: the live connection must be open with their login, and this phone on the push list.
      expect(socketsOpenedWithLogin()).toHaveLength(1);
      expect(registeredWithLogin).toContain(true);
      expect(mockRegisterDevice).toHaveBeenLastCalledWith('test-fcm-token');
      // Nothing was deleted on the way.
      expect(await AsyncStorage.getItem('session')).toBe(LOCKED_LOGIN);
    });

    it('a login that reads at once starts both once, as before', async () => {
      render(<App />);

      expect(await screen.findByTestId('home-screen')).toBeTruthy();
      await pass(1000);

      expect(socketsOpenedWithLogin()).toHaveLength(1);
      expect(registeredWithLogin).toEqual([true]);
      expect(screen.queryByText('Try again')).toBeNull();
    });
  });

  describe('an answer from the alert failed with no screen, then the rider opens the app (finding 3)', () => {
    it('the phone answers now: the app opens with no "Try again", connected and registered', async () => {
      // Android runs the alert's button with no screen. The phone gives no answer, so the answer fails.
      phoneGivesNoAnswer();
      const answering = answerOffer(
        { deliveryId: 'delivery-7', offeredAt: '2026-12-28T10:00:00.000Z' },
        'accept',
      );
      await jest.advanceTimersByTimeAsync(1000);
      await expect(answering).resolves.toBe('failed');
      expect(isLoginUnanswered()).toBe(true);

      // Hours later the phone is fine, and the rider opens the app in the same process.
      phoneAnswers();
      render(<App />);

      expect(await screen.findByTestId('home-screen')).toBeTruthy();
      await pass(1000);
      expect(screen.queryByText('Try again')).toBeNull();
      expect(isLoginUnanswered()).toBe(false);
      expect(socketsOpenedWithLogin()).toHaveLength(1);
      expect(registeredWithLogin).toContain(true);
      expect(await AsyncStorage.getItem('session')).toBe(LOCKED_LOGIN);
    });
  });

  describe('the second try fails too, so the session ends (finding 4)', () => {
    it('goes to Log in with the notice, and the map is never drawn while the login is cleaned up', async () => {
      phoneGivesNoAnswer();
      render(<App />);
      expect(await screen.findByText('Try again')).toBeTruthy();
      await pass(1000);
      // The offers are asked for by the map alone. From here on, a map drawn even for a moment asks again.
      const askedByTheMap = () => mockGetNewOrders.mock.calls.length;
      const askedBefore = askedByTheMap();

      fireEvent.press(screen.getByText('Try again'));

      expect(await screen.findByText('Log in')).toBeTruthy();
      await pass(1000);
      expect(screen.queryByTestId('home-screen')).toBeNull();
      expect(askedByTheMap()).toBe(askedBefore);
      expect(screen.getAllByText(LOG_IN_AGAIN_TITLE)).toHaveLength(1);
      expect(screen.getByText(LOG_IN_AGAIN_BODY)).toBeTruthy();
      expect(await hasSession()).toBe(false);
      expect(isLoginUnanswered()).toBe(false);
      expect(socketsOpenedWithLogin()).toEqual([]);
    });
  });

  describe('a saved rider and a broken login (finding 7)', () => {
    it('ends on Log in with the new words said once; saved deliveries go, the outbox and failed Decline marks stay', async () => {
      loginIsBroken();
      await addJobSteps([
        {
          courierId: 'courier-1',
          deliveryId: 'job-1',
          step: 'delivered',
          tappedAt: 1_800_000_000_000,
          restaurantName: 'Pizza Roma',
        },
      ]);
      markDeclineFailed(declined);

      render(<App />);

      expect(await screen.findByText('Log in')).toBeTruthy();
      await pass(2000);
      // Still on Log in, and not on a map with no login.
      expect(screen.getByText('Log in')).toBeTruthy();
      expect(screen.queryByTestId('home-screen')).toBeNull();
      expect(screen.queryByText('Try again')).toBeNull();
      // Said once, in the words of spec 0118 and not those of an expired login.
      expect(screen.getAllByText(LOG_IN_AGAIN_TITLE)).toHaveLength(1);
      expect(screen.getAllByText(LOG_IN_AGAIN_BODY)).toHaveLength(1);
      expect(screen.queryByText(/expired/)).toBeNull();
      // The login and the rider's saved deliveries are gone, from the phone's storage and from the app's memory.
      expect(await hasSession()).toBe(false);
      expect(await AsyncStorage.getItem('session')).toBeNull();
      expect(await AsyncStorage.getItem('queryCache')).toBeNull();
      expect(
        activeQueryClient?.getQueryData([QueryKeys.inProgressOrders]),
      ).toBeUndefined();
      expect(activeQueryClient?.getQueryData([QueryKeys.user])).toBeUndefined();
      // The step waiting to be sent and the failed Decline's mark stay.
      expect(await waitingCount('courier-1')).toBe(1);
      expect(isDeclineFailed(declined)).toBe(true);
      expect(socketsOpenedWithLogin()).toEqual([]);
    });
  });
});
