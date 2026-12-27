import React from 'react';
import { Platform, Pressable } from 'react-native';
import axios, {
  AxiosError,
  AxiosHeaders,
  InternalAxiosRequestConfig,
} from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react-native';
import { Socket } from 'socket.io-client';
import '@app/localization/i18n';
import { DialogHost } from '@app/components/DialogHost/DialogHost';
import { client } from '@app/services/Client';
import * as dialog from '@app/services/dialog';
import { resetOutboxForTests } from '@app/services/jobStepOutbox';
import { queryClient } from '@app/services/queryClient';
import { services } from '@app/services/service';
import { installSessionRefresh, saveSession } from '@app/services/session';
import { LOGOUT_OFFLINE_TIMEOUT_MS } from '@app/utilities/constants';
import { QueryKeys } from '@app/utilities/queryKeys';
import { useLogout } from './useLogout';

// Spec 0117 (AC-11, review of 27 December): the rider's own log out never shows "You were signed out" or the
// "session ended" dialog, even when another request is refused meanwhile. From the moment auth/logout lands
// the server refuses this phone's pass with 401 and SIGNED_OUT, and the app must not read that as a session
// somebody else ended.
//
// Everything of the app's here is real: `useLogout`, the session code behind `installSessionRefresh`, the
// app's own HTTP client, the dialog queue and `DialogHost`, and (where named) the live connection. Only the
// server is a stand in, set as the adapter of the client and of plain axios (which sends the renewal).

jest.mock('@app/services/offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
  cancelEndedOfferAlert: jest.fn(),
}));
jest.mock('@app/services/shifts/shiftReminder', () => ({
  syncShiftReminders: jest.fn().mockResolvedValue(undefined),
}));

// A fake socket handed to the real LiveConnection, as in socket.closedByServer.test.tsx.
class FakeSocket {
  connected = false;
  active = true;
  events = new Map<string, Array<(...args: any[]) => void>>();

  on(event: string, listener: (...args: any[]) => void) {
    const list = this.events.get(event) ?? [];
    list.push(listener);
    this.events.set(event, list);
    return this;
  }

  emit(event: string, ...args: any[]) {
    for (const listener of [...(this.events.get(event) ?? [])]) {
      listener(...args);
    }
  }

  connect() {}

  disconnect() {
    this.emit('disconnect', 'io client disconnect');
  }

  removeAllListeners() {
    this.events.clear();
  }
}

let createdSockets: FakeSocket[] = [];
const mockCreateCourierSocket = jest.fn((): Socket => {
  const socket = new FakeSocket();
  createdSockets.push(socket);
  return socket as unknown as Socket;
});
jest.mock('@app/services/liveConnection', () => {
  const actual = jest.requireActual('@app/services/liveConnection');
  return { ...actual, createCourierSocket: () => mockCreateCourierSocket() };
});

import SocketProvider from '@app/services/socket';

const SIGNED_OUT = {
  error: true,
  result: [
    {
      code: 'SIGNED_OUT',
      message: 'You were signed out. Log in again.',
      statusCode: 401,
    },
  ],
};
const RENEWAL = 'auth/refresh-tokens';

// One request as the server saw it, and what it answered.
type Seen = {
  method: string;
  path: string;
  authorization: string | undefined;
  status: number | 'no answer';
};
// Requests to `path` wait here until the test lets them go: either before the server reads them (still on
// their way), or after the server acted, with only the answer on its way back.
type Hold = {
  path: string;
  when: 'on its way' | 'answer';
  waiting: Array<() => void>;
};

// The Account row the rider taps.
const AccountRow = () => {
  const logOut = useLogout();
  return <Pressable testID="log-out-row" onPress={logOut} />;
};

describe('useLogout: a request refused while the rider logs out (spec 0117, AC-11)', () => {
  let view: ReturnType<typeof render>;
  let showDialog: jest.SpyInstance;
  let forgetRider: jest.SpyInstance;
  let interceptor: number;
  let oldClientAdapter: typeof client.defaults.adapter;
  let oldAxiosAdapter: typeof axios.defaults.adapter;

  // The server's own state.
  let requests: Seen[];
  let holds: Hold[];
  let passNumber: number;
  // The pass and the renewal token the server accepts now.
  let access: string;
  let refresh: string;
  // This phone's line is deleted: by its own auth/logout, or from another phone.
  let lineEnded: boolean;
  let riderStatus: string;
  // Paths that get no answer at all (no signal).
  let noAnswer: string[];
  // The pass expires once more right after the phone's push address is removed.
  let expireAfterUnregister: boolean;

  const newPass = () => {
    passNumber += 1;
    access = `access-${passNumber}`;
    refresh = `refresh-${passNumber}`;
  };
  // The pass the phone holds is too old now; its renewal token is still good.
  const expirePass = () => {
    access = `no phone holds this (${access} expired)`;
  };

  const hold = (path: string, when: Hold['when']): Hold => {
    const held: Hold = { path, when, waiting: [] };
    holds.push(held);
    return held;
  };
  const waitAt = (path: string, when: Hold['when']): Promise<void> => {
    const held = holds.find(one => one.path === path && one.when === when);
    return held
      ? new Promise(resolve => held.waiting.push(resolve))
      : Promise.resolve();
  };
  const release = async (held: Hold) => {
    holds = holds.filter(one => one !== held);
    await act(async () => {
      held.waiting.splice(0).forEach(go => go());
    });
  };
  const arrivedAt = (held: Hold) =>
    waitFor(() => expect(held.waiting).toHaveLength(1));

  const decide = (
    config: InternalAxiosRequestConfig,
    seen: Seen,
  ): { status: number; data: unknown } | 'no answer' => {
    const { path, method, authorization } = seen;
    const ok = (data: unknown) => ({ status: 200, data });
    const session = () =>
      ok({
        result: { session: { accessToken: access, refreshToken: refresh } },
      });
    if (noAnswer.some(silent => path.startsWith(silent))) {
      return 'no answer';
    }
    if (path === RENEWAL) {
      if (lineEnded) {
        return { status: 401, data: SIGNED_OUT };
      }
      const sent = AxiosHeaders.from(config.headers as any).get(
        'x-refresh-token',
      );
      if (sent !== refresh) {
        return { status: 401, data: {} };
      }
      newPass();
      return session();
    }
    if (path === 'auth/login') {
      lineEnded = false;
      newPass();
      return session();
    }
    if (lineEnded) {
      return { status: 401, data: SIGNED_OUT };
    }
    if (authorization !== `Bearer ${access}`) {
      return { status: 401, data: {} };
    }
    if (path === 'auth/logout') {
      lineEnded = true;
      return { status: 204, data: '' };
    }
    if (path === 'auth/me') {
      return ok({
        result: {
          email: 'rider@example.com',
          role: 'COURIER',
          courier: { id: 'courier-1', status: riderStatus },
        },
      });
    }
    if (path === 'courier/status') {
      riderStatus = JSON.parse(config.data).status;
      return ok({ result: {} });
    }
    if (path.startsWith('devices/') && method === 'DELETE') {
      if (expireAfterUnregister) {
        expirePass();
      }
      return ok({ result: {} });
    }
    return ok({ result: { data: [] } });
  };

  // Stands in for the server, behind the app's client and behind plain axios.
  const server = async (config: InternalAxiosRequestConfig) => {
    const url = (config.url ?? '').split('?')[0];
    const seen: Seen = {
      method: (config.method ?? 'get').toUpperCase(),
      // The renewal is sent with its whole address.
      path: url.endsWith(RENEWAL) ? RENEWAL : url,
      authorization: config.headers?.Authorization as string | undefined,
      status: 'no answer',
    };
    await waitAt(seen.path, 'on its way');
    requests.push(seen);
    const decided = decide(config, seen);
    seen.status = decided === 'no answer' ? decided : decided.status;
    await waitAt(seen.path, 'answer');
    if (decided === 'no answer') {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    }
    const response = {
      status: decided.status,
      statusText: '',
      data: decided.data,
      headers: {},
      config,
    };
    if (decided.status >= 400) {
      throw new AxiosError(
        `Request failed with status code ${decided.status}`,
        'ERR_BAD_REQUEST',
        config,
        null,
        response as any,
      );
    }
    return response;
  };

  const sentTo = (path: string) =>
    requests.filter(request => request.path === path);
  const socket = () => createdSockets[createdSockets.length - 1];
  const settle = (ms = 60) =>
    act(async () => {
      await new Promise(resolve => setTimeout(resolve, ms));
    });

  // Another request of the app's, as a timer or a screen would send it. Not awaited here.
  const anotherRequest = () => {
    const answer = client.get('courier/orders');
    // The test reads the refusal later; until then Node must not call it unhandled.
    answer.catch(() => undefined);
    return answer;
  };
  const expectRefused = (answer: Promise<unknown>) =>
    act(async () => {
      await expect(answer).rejects.toMatchObject({ response: { status: 401 } });
    });

  // The Account row on screen, with the rider loaded. `live` adds the real live connection, up.
  const mount = async ({ live = false } = {}) => {
    view = render(
      <QueryClientProvider client={queryClient}>
        {live ? (
          <SocketProvider>
            <AccountRow />
          </SocketProvider>
        ) : (
          <AccountRow />
        )}
        <DialogHost />
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(queryClient.getQueryData([QueryKeys.user])).toMatchObject({
        id: 'courier-1',
      }),
    );
    if (live) {
      await waitFor(() => expect(createdSockets).toHaveLength(1));
      act(() => {
        socket().emit('connect');
      });
      await settle();
    }
  };

  // Taps Log out, then "Log out" in the question. The dialog ignores a tap in its first 300 ms (spec 0086).
  const tapLogOutAndConfirm = async () => {
    await act(async () => {
      fireEvent.press(view.getByTestId('log-out-row'));
    });
    await waitFor(() => expect(view.getByText('Log out?')).toBeTruthy());
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    await act(async () => {
      fireEvent.press(view.getByText('Log out'));
    });
    clock.mockRestore();
  };
  // The log out reached its end: the rider is forgotten on the phone, and its last step had time to run.
  const logOutFinished = async () => {
    await waitFor(() => expect(forgetRider).toHaveBeenCalledTimes(1));
    await settle();
  };
  // auth/logout reached the server, which deleted this phone's line.
  const logOutLanded = () => waitFor(() => expect(lineEnded).toBe(true));

  // Every dialog the app ever asked for, by title.
  const said = (): string[] =>
    showDialog.mock.calls.map(([{ title }]) => title);

  // Only the rider's own question was ever a dialog, nothing is on screen now, and the phone is logged out.
  const expectLoggedOutAndNothingSaid = async () => {
    expect(said()).toEqual(['Log out?']);
    expect(view.queryByTestId('dialog')).toBeNull();
    expect(view.queryByText('You were signed out')).toBeNull();
    expect(view.queryByText('Please log in again')).toBeNull();
    expect(await AsyncStorage.getItem('token')).toBeNull();
    expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
    expect(client.defaults.headers.common.Authorization).toBeUndefined();
  };

  beforeAll(() => {
    oldClientAdapter = client.defaults.adapter;
    oldAxiosAdapter = axios.defaults.adapter;
    client.defaults.adapter = server as any;
    axios.defaults.adapter = server as any;
    interceptor = installSessionRefresh(client);
    // No second and third try of a refused list: they would outlast the test. The read of the rider asks
    // for one more try itself, a second later: here it comes at once, so no timer is left behind.
    queryClient.setDefaultOptions({
      queries: {
        ...queryClient.getDefaultOptions().queries,
        retry: false,
        retryDelay: 0,
      },
    });
  });

  afterAll(() => {
    client.interceptors.response.eject(interceptor);
    client.defaults.adapter = oldClientAdapter;
    axios.defaults.adapter = oldAxiosAdapter;
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    createdSockets = [];
    requests = [];
    holds = [];
    passNumber = 0;
    lineEnded = false;
    riderStatus = 'ONLINE';
    noAnswer = [];
    expireAfterUnregister = false;
    newPass();
    dialog.clearDialogs();
    resetOutboxForTests();
    queryClient.clear();
    await AsyncStorage.clear();
    // The rider is logged in on this phone with the pass the server accepts.
    await saveSession(access, refresh, client);
    showDialog = jest.spyOn(dialog, 'showDialog');
    forgetRider = jest.spyOn(services, 'logout');
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    // Nothing may stay held, or its request outlives the test.
    for (const held of [...holds]) {
      await release(held);
    }
    await act(async () => {
      await queryClient.cancelQueries();
    });
    cleanup();
    queryClient.clear();
    dialog.clearDialogs();
    jest.restoreAllMocks();
  });

  it('with nothing else going on: goes Offline, ends this sign in on the server, logs out, and asks only "Log out?"', async () => {
    await mount();

    await tapLogOutAndConfirm();
    await logOutFinished();

    expect(riderStatus).toBe('OFFLINE');
    expect(sentTo('auth/logout').map(request => request.status)).toEqual([204]);
    expect(sentTo(RENEWAL)).toHaveLength(0);
    await expectLoggedOutAndNothingSaid();
  });

  describe('another request refused with 401 SIGNED_OUT after auth/logout landed', () => {
    it('refused while the tokens are still saved on the phone: no "You were signed out", then or later', async () => {
      await mount();
      // The server deleted the line; its answer to the phone is still on its way.
      const logoutAnswer = hold('auth/logout', 'answer');
      await tapLogOutAndConfirm();
      await logOutLanded();
      // The phone still holds both tokens, so a renewal could be tried, and would be refused too.
      expect(await AsyncStorage.getItem('token')).toBe('access-1');
      expect(await AsyncStorage.getItem('refreshToken')).toBe('refresh-1');

      const other = anotherRequest();
      await expectRefused(other);
      await settle();

      expect(sentTo('courier/orders').map(request => request.status)).toEqual([
        401,
      ]);
      expect(said()).toEqual(['Log out?']);
      expect(view.queryByTestId('dialog')).toBeNull();

      await release(logoutAnswer);
      await logOutFinished();
      await expectLoggedOutAndNothingSaid();
    });

    it('that request is passed on as it is: no renewal is asked of the server, and it is not sent again', async () => {
      await mount();
      const logoutAnswer = hold('auth/logout', 'answer');
      await tapLogOutAndConfirm();
      await logOutLanded();

      await expectRefused(anotherRequest());
      await settle();
      await release(logoutAnswer);
      await logOutFinished();

      expect(sentTo(RENEWAL)).toHaveLength(0);
      expect(sentTo('courier/orders')).toHaveLength(1);
    });

    it('several refused together while the tokens are still saved: still nothing said', async () => {
      await mount();
      const logoutAnswer = hold('auth/logout', 'answer');
      await tapLogOutAndConfirm();
      await logOutLanded();

      const others = [anotherRequest(), anotherRequest(), anotherRequest()];
      for (const other of others) {
        await expectRefused(other);
      }
      await settle();
      await release(logoutAnswer);
      await logOutFinished();

      await expectLoggedOutAndNothingSaid();
    });

    it('sent before the log out, its refusal arriving after the log out finished: no "session ended" dialog on Log in', async () => {
      await mount();
      // On its way to the server, with this phone's pass on it.
      const slow = hold('courier/orders', 'on its way');
      const other = anotherRequest();
      await arrivedAt(slow);

      await tapLogOutAndConfirm();
      await logOutFinished();
      expect(sentTo('auth/logout').map(request => request.status)).toEqual([
        204,
      ]);
      await expectLoggedOutAndNothingSaid();

      // It reaches the server only now, and is refused.
      await release(slow);
      await expectRefused(other);
      await settle();

      expect(sentTo('courier/orders')).toEqual([
        expect.objectContaining({
          authorization: 'Bearer access-1',
          status: 401,
        }),
      ]);
      await expectLoggedOutAndNothingSaid();
    });

    it('the live connection refused with SIGNED_OUT meanwhile: nothing said', async () => {
      await mount({ live: true });
      const logoutAnswer = hold('auth/logout', 'answer');
      await tapLogOutAndConfirm();
      await logOutLanded();

      // socket.io gave up: the server refused the connection and named why.
      socket().active = false;
      act(() => {
        socket().emit('connect_error', {
          message: 'You were signed out. Log in again.',
          data: { code: 'SIGNED_OUT' },
        });
      });
      await settle(150);
      expect(said()).toEqual(['Log out?']);

      await release(logoutAnswer);
      await logOutFinished();
      await expectLoggedOutAndNothingSaid();
    });

    it('the live connection closed by the server meanwhile: the read of the rider is refused, and nothing is said', async () => {
      await mount({ live: true });
      const logoutAnswer = hold('auth/logout', 'answer');
      await tapLogOutAndConfirm();
      await logOutLanded();
      const readsBefore = sentTo('auth/me').length;

      act(() => {
        socket().emit('disconnect', 'io server disconnect');
      });
      // The app read the rider (AC-9), with this phone's pass, and the server refused it.
      await waitFor(() =>
        expect(sentTo('auth/me').length).toBeGreaterThan(readsBefore),
      );
      expect(sentTo('auth/me')[readsBefore]).toMatchObject({
        authorization: 'Bearer access-1',
        status: 401,
      });
      await settle(150);
      expect(said()).toEqual(['Log out?']);
      expect(sentTo(RENEWAL)).toHaveLength(0);

      await release(logoutAnswer);
      await logOutFinished();
      await expectLoggedOutAndNothingSaid();
    });
  });

  describe('going Offline got no answer, so auth/logout is skipped', () => {
    it.each([
      [
        'refused because the pass had expired',
        () => {
          expirePass();
        },
      ],
      [
        'refused with SIGNED_OUT (signed out from another phone meanwhile)',
        () => {
          lineEnded = true;
        },
      ],
    ])(
      'a request sent before the log out and %s afterwards says nothing',
      async (_name, serverChanges) => {
        await mount();
        const slow = hold('courier/orders', 'on its way');
        const other = anotherRequest();
        await arrivedAt(slow);
        noAnswer = ['courier/status'];

        await tapLogOutAndConfirm();
        await logOutFinished();
        expect(sentTo('courier/status').map(request => request.status)).toEqual(
          ['no answer'],
        );
        expect(sentTo('auth/logout')).toHaveLength(0);

        serverChanges();
        await release(slow);
        await expectRefused(other);
        await settle();

        await expectLoggedOutAndNothingSaid();
      },
    );
  });

  describe('a renewal on its way when the rider logs out, answered with fresh tokens afterwards', () => {
    // Nothing of the fresh session may be on the phone, or have been used.
    const expectFreshTokensDropped = async (other: Promise<unknown>) => {
      // The server did renew: it now accepts a second pass.
      expect(sentTo(RENEWAL).map(request => request.status)).toEqual([200]);
      expect(access).toBe('access-2');
      // The request that waited for the renewal fails; it is not sent again with the new pass.
      await expectRefused(other);
      await settle();
      expect(
        requests.filter(request => request.authorization === 'Bearer access-2'),
      ).toEqual([]);
      await expectLoggedOutAndNothingSaid();
    };

    it('started before the tap, with no answer to going Offline: the tokens stay off the phone and the client', async () => {
      await mount();
      expirePass();
      const renewal = hold(RENEWAL, 'on its way');
      // Refused for its expired pass, so the app asks for a renewal, which is slow.
      const other = anotherRequest();
      await arrivedAt(renewal);
      noAnswer = ['courier/status'];

      await tapLogOutAndConfirm();
      await logOutFinished();
      await expectLoggedOutAndNothingSaid();

      await release(renewal);
      await settle();
      await expectFreshTokensDropped(other);
    });

    it("started during the log out, which the server's line outlives (auth/logout refused for the expired pass): the same", async () => {
      await mount();
      // The server set the rider Offline; its answer is still on its way.
      const statusAnswer = hold('courier/status', 'answer');
      await tapLogOutAndConfirm();
      await arrivedAt(statusAnswer);
      expirePass();
      const renewal = hold(RENEWAL, 'on its way');
      const other = anotherRequest();
      await arrivedAt(renewal);

      await release(statusAnswer);
      await logOutFinished();
      // The line is still there, so the renewal token is still good on the server.
      expect(sentTo('auth/logout').map(request => request.status)).toEqual([
        401,
      ]);
      expect(lineEnded).toBe(false);
      await expectLoggedOutAndNothingSaid();

      await release(renewal);
      await settle();
      await expectFreshTokensDropped(other);
    });
  });

  it('before auth/logout, an expired pass is still renewed: the unregister and the go Offline calls are each renewed and sent again', async () => {
    // Only Android has a push address to take off the rider.
    jest.replaceProperty(Platform, 'OS', 'android');
    // The unregister step races Firebase against a 3 second timer, which would keep Jest open after the
    // test: it is noted here and stopped at the end. A plain function, not a Jest mock, or `waitFor`
    // would take the timers for fake ones.
    const realSetTimeout = global.setTimeout;
    const longWaits: Array<ReturnType<typeof setTimeout>> = [];
    global.setTimeout = ((run: () => void, ms?: number) => {
      const timer = realSetTimeout(run, ms);
      if (ms === LOGOUT_OFFLINE_TIMEOUT_MS) {
        longWaits.push(timer);
      }
      return timer;
    }) as unknown as typeof setTimeout;
    try {
      await unregisterAndGoOfflineAreRenewed();
    } finally {
      global.setTimeout = realSetTimeout;
      longWaits.forEach(timer => clearTimeout(timer));
    }
    expect(longWaits).toHaveLength(1);
  });

  const unregisterAndGoOfflineAreRenewed = async () => {
    await mount();
    expirePass();
    expireAfterUnregister = true;

    await tapLogOutAndConfirm();
    await logOutFinished();

    const ofTheLogOut = requests
      .filter(
        ({ path }) =>
          path.startsWith('devices/') ||
          ['courier/status', RENEWAL, 'auth/logout'].includes(path),
      )
      .map(
        ({ method, path, status, authorization }) =>
          `${method} ${path} ${status}${
            path === RENEWAL ? '' : ` (${authorization})`
          }`,
      );
    expect(ofTheLogOut).toEqual([
      'DELETE devices/test-fcm-token 401 (Bearer access-1)',
      `POST ${RENEWAL} 200`,
      'DELETE devices/test-fcm-token 200 (Bearer access-2)',
      'PATCH courier/status 401 (Bearer access-2)',
      `POST ${RENEWAL} 200`,
      'PATCH courier/status 200 (Bearer access-3)',
      'POST auth/logout 204 (Bearer access-3)',
    ]);
    expect(riderStatus).toBe('OFFLINE');
    expect(lineEnded).toBe(true);
    await expectLoggedOutAndNothingSaid();
  };

  describe('after the next login everything is as before', () => {
    const logOutThenLogIn = async () => {
      await mount();
      await tapLogOutAndConfirm();
      await logOutFinished();
      await expectLoggedOutAndNothingSaid();
      await act(async () => {
        await services.userService.login({
          email: 'rider@example.com',
          password: 'a-password',
        });
      });
      expect(await AsyncStorage.getItem('token')).toBe('access-2');
      expect(lineEnded).toBe(false);
    };

    it('an expired pass is renewed and the request sent again', async () => {
      await logOutThenLogIn();
      expirePass();

      await act(async () => {
        await expect(client.get('courier/orders')).resolves.toMatchObject({
          status: 200,
        });
      });

      expect(sentTo(RENEWAL).map(request => request.status)).toEqual([200]);
      expect(await AsyncStorage.getItem('token')).toBe('access-3');
      expect(await AsyncStorage.getItem('refreshToken')).toBe('refresh-3');
      expect(client.defaults.headers.common.Authorization).toBe(
        'Bearer access-3',
      );
      expect(said()).toEqual(['Log out?']);
    });

    it('a real SIGNED_OUT refusal ends the session and says "You were signed out", "Log in again." once', async () => {
      await logOutThenLogIn();
      // Another phone signed this one out.
      lineEnded = true;

      await expectRefused(anotherRequest());
      await waitFor(() =>
        expect(view.getByText('You were signed out')).toBeTruthy(),
      );
      expect(view.getByText('Log in again.')).toBeTruthy();
      // A second and a third refusal do not say it again.
      await expectRefused(anotherRequest());
      await expectRefused(anotherRequest());
      await settle();

      expect(view.getAllByText('You were signed out')).toHaveLength(1);
      expect(new Set(said())).toEqual(
        new Set(['Log out?', 'You were signed out']),
      );
      // The renewal was asked once, and refused with the reason.
      expect(sentTo(RENEWAL).map(request => request.status)).toEqual([401]);
      expect(await AsyncStorage.getItem('token')).toBeNull();
      expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
      expect(client.defaults.headers.common.Authorization).toBeUndefined();
    });
  });
});
