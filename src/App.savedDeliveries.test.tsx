import React from 'react';
import { NativeModules } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Row 431: the whole app, as a rider opens it, with the deliveries it saved the last time (spec 0009) stored locked.
// Everything is real but the server, the live socket and the lock itself, which is Kotlin: a pretend
// `NativeModules.SessionLock` stands in for it.

import '@app/localization/i18n';
import App from '../App';
import { client } from '@app/services/Client';
import * as dialog from '@app/services/dialog';
import { resetLockedQueryStorageForTests } from '@app/services/lockedQueryStorage';
import { queryClient } from '@app/services/queryClient';
import { saveSession } from '@app/services/session';
import {
  readAccessToken,
  resetSessionStoreForTests,
} from '@app/services/sessionStore';
import { User, UserStatus } from '@app/types/types';
import { OrderSetting, OrderStatus } from '@app/types/enums';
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

// What must never be readable on the phone.
const CUSTOMER_NAME = 'Eleni Papadopoulou';
const CUSTOMER_PHONE = '+30 694 555 0199';
const CUSTOMER_ADDRESS = 'Dimitriados 112, Volos 382 21';
const CUSTOMER_NOTE = 'Ring twice, third floor, the dog is friendly';
const SECRETS = [
  CUSTOMER_NAME,
  CUSTOMER_PHONE,
  CUSTOMER_ADDRESS,
  CUSTOMER_NOTE,
];

const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';

// What the pretend module does to a text: base64, so nothing in it can be found by searching.
const lockedTextOf = (text: string) =>
  `v1:${Buffer.from(text, 'utf8').toString('base64')}`;
const unlockedTextOf = (locked: string) =>
  Buffer.from(locked.slice(3), 'base64').toString('utf8');
const refusal = (code: 'BROKEN' | 'NO_ANSWER', name: string) =>
  Object.assign(new Error(name), { code });

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();
const lockSaved = jest.fn<Promise<string>, [string]>();
const unlockSaved = jest.fn<Promise<string>, [string]>();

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
const aJob = (id: string) => ({
  id,
  status: OrderStatus.dispatched,
  currencyCode: 'EUR',
  pickupName: 'Pizza Roma',
  pickupLocation: { latitude: 39.36, longitude: 22.94 },
  dropoffLocation: { latitude: 39.37, longitude: 22.95 },
  dropoffName: CUSTOMER_NAME,
  dropoffPhoneNumber: CUSTOMER_PHONE,
  dropoffLocationFormattedAddress: CUSTOMER_ADDRESS,
  dropoffNotes: CUSTOMER_NOTE,
});
// The job as the phone saved it the last time, and as the server has it now.
const savedJob = aJob('job-saved');
const freshJob = aJob('job-fresh');

// The text the app's persister writes (spec 0009): the rider and the job they hold.
const savedText = () => {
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
  return JSON.stringify({
    buster: '',
    timestamp: Date.now(),
    clientState: {
      mutations: [],
      queries: [
        savedQuery([QueryKeys.user], riderOnline),
        savedQuery([QueryKeys.inProgressOrders], [savedJob]),
      ],
    },
  });
};

// Where the pretend clock of the next test starts.
let clock = Date.now();

describe('the whole app with saved deliveries that are locked (row 431)', () => {
  // Does the server answer? With no signal, every request fails with no answer at all.
  let signal: boolean;
  let realAdapter: typeof client.defaults.adapter;

  // Lets the clock run, in small steps: work that starts a timer only after React has drawn would otherwise find
  // the clock already moved past it.
  const pass = async (ms: number) => {
    for (let gone = 0; gone < ms; gone += 100) {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });
    }
  };
  const jobsInTheApp = () =>
    (
      queryClient.getQueryData<{ id: string }[]>([
        QueryKeys.inProgressOrders,
      ]) ?? []
    ).map(job => job.id);
  const everythingStored = async () => {
    const pairs = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    return pairs.map(([, value]) => value ?? '').join('\n');
  };
  const expectNoCustomerReadable = async () => {
    const all = await everythingStored();
    for (const secret of SECRETS) {
      expect(all).not.toContain(secret);
    }
  };

  beforeEach(async () => {
    // Fake timers prevent React Query's gc and retry timers from keeping Jest alive. The app's persister saves at
    // most once a second and remembers when it last did, so each test's pretend clock starts after the last one's.
    jest.useFakeTimers({ now: clock });
    jest.clearAllMocks();
    dialog.clearDialogs();
    await AsyncStorage.clear();
    queryClient.clear();
    lock.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlock
      .mockReset()
      .mockImplementation(async locked => unlockedTextOf(locked));
    lockSaved.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlockSaved
      .mockReset()
      .mockImplementation(async locked => unlockedTextOf(locked));
    NativeModules.SessionLock = { lock, unlock, lockSaved, unlockSaved };
    // A login, so what an earlier test was told does not silence this one. Then the phone is as a new start of
    // the app finds it: a locked login, the deliveries saved locked, and nothing in memory.
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await AsyncStorage.clear();
    await AsyncStorage.setItem(
      'session',
      lockedTextOf(
        JSON.stringify({ accessToken: ACCESS, refreshToken: REFRESH }),
      ),
    );
    await AsyncStorage.setItem('queryCache', lockedTextOf(savedText()));
    resetSessionStoreForTests();
    resetLockedQueryStorageForTests();
    jest.clearAllMocks();

    signal = true;
    const server = (answer: unknown) => async () => {
      if (!signal) {
        throw Object.assign(new Error('Network Error'), {
          code: 'ERR_NETWORK',
        });
      }
      if (!(await readAccessToken())) {
        throw Object.assign(new Error('Request failed with status code 401'), {
          response: { status: 401, data: {} },
        });
      }
      return answer;
    };
    mockGetUser.mockImplementation(server(riderOnline));
    mockGetNewOrders.mockImplementation(server([]));
    mockGetInProgressOrders.mockImplementation(server([freshJob]));
    mockGetOrdersHistory.mockImplementation(server([]));
    mockRegisterDevice.mockResolvedValue(undefined);
    // Nothing here may reach a real server (the dev backend may be running on this machine, and it would refuse
    // this login and end the session). Whatever the app asks beyond the stand ins above gets no answer.
    realAdapter = client.defaults.adapter;
    client.defaults.adapter = async () => {
      throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
    };
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(async () => {
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    screen.unmount();
    dialog.clearDialogs();
    queryClient.clear();
    // A save the persister had put off must run out here: left waiting on this test's clock, it would hold up
    // every save of the tests after it.
    await jest.advanceTimersByTimeAsync(10000);
    clock = Date.now() + 60000;
    jest.restoreAllMocks();
    delete NativeModules.SessionLock;
    client.defaults.adapter = realAdapter;
  });

  it('with no signal after a restart, the rider still has their saved delivery', async () => {
    signal = false;
    render(<App />);

    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    await pass(3000);

    expect(jobsInTheApp()).toEqual(['job-saved']);
    expect(unlockSaved).toHaveBeenCalledTimes(1);
    await expectNoCustomerReadable();
  });

  it('with signal, the fresh delivery replaces the saved one and is saved locked', async () => {
    render(<App />);

    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    await pass(3000);

    expect(jobsInTheApp()).toEqual(['job-fresh']);
    const saved = (await AsyncStorage.getItem('queryCache')) ?? '';
    expect(saved).toMatch(/^v1:/);
    expect(unlockedTextOf(saved)).toContain('job-fresh');
    await expectNoCustomerReadable();
  });

  it("an older app's readable copy is used at once, and locked within a few seconds", async () => {
    await AsyncStorage.setItem('queryCache', savedText());
    expect(await everythingStored()).toContain(CUSTOMER_NAME);
    signal = false;
    render(<App />);

    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    expect(jobsInTheApp()).toEqual(['job-saved']);
    await pass(3000);

    expect(await AsyncStorage.getItem('queryCache')).toMatch(/^v1:/);
    await expectNoCustomerReadable();
    expect(jobsInTheApp()).toEqual(['job-saved']);
  });

  describe.each<[string, () => void]>([
    [
      'broken',
      () =>
        unlockSaved.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException')),
    ],
    [
      'no answer from the phone',
      () =>
        unlockSaved.mockRejectedValue(
          refusal('NO_ANSWER', 'KeyStoreException'),
        ),
    ],
    [
      'a Keystore that never answers',
      () => unlockSaved.mockReturnValue(new Promise<string>(() => {})),
    ],
    [
      'an older build of the lock, which only knows the login',
      () => {
        NativeModules.SessionLock = { lock, unlock };
      },
    ],
  ])('saved deliveries that can not be unlocked: %s', (_name, breakIt) => {
    beforeEach(() => breakIt());

    it('the app still opens, drops the saved copy and loads fresh, with no "Try again" and no notice', async () => {
      render(<App />);
      // A Keystore that never answers is given up after two tries of 2 seconds.
      await pass(5000);

      expect(await screen.findByTestId('home-screen')).toBeTruthy();
      await pass(3000);

      expect(jobsInTheApp()).toEqual(['job-fresh']);
      expect(screen.queryByText('Try again')).toBeNull();
      expect(screen.queryByText('Please log in again')).toBeNull();
      // The rider is still signed in: the saved copy's key is not the login's.
      expect(await readAccessToken()).toBe(ACCESS);
      expect(await AsyncStorage.getItem('session')).toMatch(/^v1:/);
    });

    it('with no signal either, the first screen says so and offers "Try again": no crash, no stuck spinner, no old delivery', async () => {
      signal = false;
      render(<App />);

      // The first screen reads the rider twice before it gives up.
      await pass(40000);

      expect(jobsInTheApp()).toEqual([]);
      expect(screen.queryByTestId('home-screen')).toBeNull();
      // Something is drawn, and it is the first screen's own "no connection" with its way on.
      expect(screen.getByText('Try again')).toBeTruthy();
      expect(await readAccessToken()).toBe(ACCESS);
    });
  });

  // Review of row 431: the phone can still be unlocking the saved copy when the session ends.
  it('a session that ends while the saved copy is being unlocked: the old rider does not come back', async () => {
    // The login is broken, so the first screen ends the session (spec 0118, AC-8) ...
    unlock.mockRejectedValue(refusal('BROKEN', 'AEADBadTagException'));
    // ... while the phone has not yet answered for the saved deliveries.
    let phoneAnswers: (text: string) => void = () => {};
    unlockSaved.mockReturnValue(
      new Promise<string>(resolve => {
        phoneAnswers = resolve;
      }),
    );
    const lockedCopy = (await AsyncStorage.getItem('queryCache')) ?? '';
    render(<App />);

    expect(await screen.findByText('Log in')).toBeTruthy();
    expect(unlockSaved).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem('queryCache')).toBeNull();

    // Now the phone hands over the old rider's saved text.
    phoneAnswers(unlockedTextOf(lockedCopy));
    await pass(3000);

    expect(screen.queryByTestId('home-screen')).toBeNull();
    expect(screen.getByText('Log in')).toBeTruthy();
    expect(queryClient.getQueryData([QueryKeys.user])).toBeUndefined();
    expect(jobsInTheApp()).toEqual([]);
    // What the app has saved since (an empty cache, locked) holds nothing of the old rider.
    const savedNow = (await AsyncStorage.getItem('queryCache')) ?? '';
    const textNow = savedNow ? unlockedTextOf(savedNow) : '';
    for (const trace of [...SECRETS, 'job-saved', riderOnline.email]) {
      expect(textNow).not.toContain(trace);
    }
    await expectNoCustomerReadable();
  });

  it('a build with no lock module at all: a locked copy from another build is dropped, and the app loads fresh', async () => {
    delete NativeModules.SessionLock;
    // Without the module the login is readable, as on an iPhone.
    await AsyncStorage.multiSet([
      ['session', ''],
      ['token', ACCESS],
      ['refreshToken', REFRESH],
    ]);
    render(<App />);

    expect(await screen.findByTestId('home-screen')).toBeTruthy();
    await pass(3000);

    expect(jobsInTheApp()).toEqual(['job-fresh']);
  });
});
