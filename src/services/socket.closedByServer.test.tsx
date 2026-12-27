import React from 'react';
import { Text } from 'react-native';
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react-native';
import { Socket } from 'socket.io-client';
import '@app/localization/i18n';
import { DialogHost } from '@app/components/DialogHost/DialogHost';
import { UserStatus } from '@app/types/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { client } from '@app/services/Client';
import { clearDialogs } from '@app/services/dialog';
import { queryClient } from '@app/services/queryClient';
import { installSessionRefresh, saveSession } from '@app/services/session';

// Only the renewal goes through `axios.post`; the tests decide what the server answers to it.
jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return { ...actual, post: jest.fn() };
});
jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
  cancelEndedOfferAlert: jest.fn(),
}));

// A fake socket handed to the real LiveConnection. Like socket.io's, closing it from the app's side
// fires `disconnect` with the reason `io client disconnect`.
class FakeSocket {
  connected = false;
  active = true;
  events = new Map<string, Array<(...args: any[]) => void>>();
  connectCalls = 0;
  disconnectCalls = 0;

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

  connect() {
    this.connectCalls++;
  }

  disconnect() {
    this.disconnectCalls++;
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

// LiveConnection itself is real; only the factory that would open a network socket is replaced.
jest.mock('./liveConnection', () => {
  const actual = jest.requireActual('./liveConnection');
  return {
    ...actual,
    createCourierSocket: () => mockCreateCourierSocket(),
  };
});

import SocketProvider, { useConnectionStatus } from './socket';

const StatusConsumer = () => {
  const status = useConnectionStatus();
  return <Text testID="connection-status">{status}</Text>;
};

const SERVER_CLOSED = 'io server disconnect';
const SIGNED_OUT_BODY = {
  error: true,
  result: [
    {
      code: 'SIGNED_OUT',
      message: 'You were signed out. Log in again.',
      statusCode: 401,
    },
  ],
};

// Spec 0117 (AC-9, operator's decision of 27 December): a phone signed out from another phone goes to
// Log in at once. The server closes its live connection, the app reads the rider once, that read is
// refused with 401 and SIGNED_OUT, and the session ends with the notice. A lost signal reads nothing.
// Everything here is the app's own code; only the server's answers and the socket are stand ins.
describe('SocketProvider: the server closed the live connection (spec 0117, AC-9)', () => {
  const renewal = axios.post as jest.Mock;
  let view: ReturnType<typeof render>;
  let interceptor: number;
  let oldAdapter: typeof client.defaults.adapter;
  // What the server does now: answers, or refuses everything as signed out.
  let signedOut: boolean;
  let riderStatus: UserStatus;
  // Each request the app sent: its path, and the login it carried.
  let requests: Array<{ url: string; authorization: string | undefined }>;

  // Stands in for the server behind the app's real HTTP client.
  const server = async (config: InternalAxiosRequestConfig) => {
    const url = config.url ?? '';
    const authorization = config.headers?.Authorization as string | undefined;
    requests.push({ url, authorization });
    const answer = (status: number, data: unknown) => ({
      status,
      statusText: '',
      data,
      headers: {},
      config,
    });
    if (signedOut || !authorization) {
      throw new AxiosError(
        'Request failed with status code 401',
        'ERR_BAD_REQUEST',
        config,
        null,
        answer(401, SIGNED_OUT_BODY) as any,
      );
    }
    if (url === 'auth/me') {
      return answer(200, {
        result: {
          email: 'rider@example.com',
          role: 'COURIER',
          courier: { id: 'courier-1', status: riderStatus },
        },
      });
    }
    return answer(200, { result: { data: [] } });
  };

  // Reads of the rider sent with this phone's login.
  const riderReads = () =>
    requests.filter(
      request =>
        request.url === 'auth/me' && request.authorization === 'Bearer token-1',
    ).length;
  const shownStatus = () =>
    view.getByTestId('connection-status').props.children;
  const socket = () => createdSockets[createdSockets.length - 1];
  // Time for a request that should not happen to happen.
  const settle = () =>
    act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50));
    });

  // An Online rider with a live connection that is up.
  const mountConnected = async () => {
    view = render(
      <QueryClientProvider client={queryClient}>
        <SocketProvider>
          <StatusConsumer />
        </SocketProvider>
        <DialogHost />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(createdSockets).toHaveLength(1));
    act(() => {
      socket().emit('connect');
    });
    expect(shownStatus()).toBe('connected');
    await settle();
  };

  beforeAll(() => {
    oldAdapter = client.defaults.adapter;
    client.defaults.adapter = server as any;
    interceptor = installSessionRefresh(client);
    // No second and third try of a refused list: they would outlast the test.
    queryClient.setDefaultOptions({
      queries: { ...queryClient.getDefaultOptions().queries, retry: false },
    });
  });

  afterAll(() => {
    client.interceptors.response.eject(interceptor);
    client.defaults.adapter = oldAdapter;
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    renewal.mockReset();
    createdSockets = [];
    requests = [];
    signedOut = false;
    riderStatus = UserStatus.Online;
    clearDialogs();
    queryClient.clear();
    await AsyncStorage.clear();
    await saveSession('token-1', 'refresh-1', client);
  });

  afterEach(async () => {
    // A request still on its way would leave its query waiting a day to be dropped, and Jest waiting with it.
    await act(async () => {
      await queryClient.cancelQueries();
    });
    cleanup();
    queryClient.clear();
    clearDialogs();
  });

  it('signed out from another phone: the server closes the connection, the rider is read once, the read is refused, and the session ends with the notice', async () => {
    await mountConnected();
    const readsBefore = riderReads();
    // The other phone signed this one out: every request is refused now, the renewal too.
    signedOut = true;
    renewal.mockRejectedValue(
      Object.assign(new Error('Refresh 401'), {
        response: { status: 401, data: SIGNED_OUT_BODY },
      }),
    );

    act(() => {
      socket().emit('disconnect', SERVER_CLOSED);
    });

    // The rider was not asked to do anything: the notice comes by itself.
    await waitFor(() =>
      expect(view.getByText('You were signed out')).toBeTruthy(),
    );
    expect(view.getByText('Log in again.')).toBeTruthy();
    // One read of the rider with this phone's login, and one renewal.
    expect(riderReads()).toBe(readsBefore + 1);
    expect(renewal).toHaveBeenCalledTimes(1);
    expect(renewal.mock.calls[0][0]).toMatch(/auth\/refresh-tokens$/);
    // The login is gone from the phone.
    expect(await AsyncStorage.getItem('token')).toBeNull();
    expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
    expect(client.defaults.headers.common.Authorization).toBeUndefined();
    // With no rider the app shows Log in, and the live connection is closed for good.
    await waitFor(() => expect(shownStatus()).toBe('off'));
    expect(queryClient.getQueryData([QueryKeys.user])).toBeUndefined();
    expect(createdSockets).toHaveLength(1);
    // Said once.
    expect(view.getAllByText('You were signed out')).toHaveLength(1);
  });

  it('the server closes the connection but the login is still good: the rider is read once and nothing ends the session', async () => {
    await mountConnected();
    const readsBefore = riderReads();

    act(() => {
      socket().emit('disconnect', SERVER_CLOSED);
    });
    expect(shownStatus()).toBe('disconnected');
    await settle();

    expect(riderReads()).toBe(readsBefore + 1);
    expect(renewal).not.toHaveBeenCalled();
    expect(view.queryByTestId('dialog')).toBeNull();
    expect(await AsyncStorage.getItem('token')).toBe('token-1');
    expect(await AsyncStorage.getItem('refreshToken')).toBe('refresh-1');
    expect(queryClient.getQueryData([QueryKeys.user])).toMatchObject({
      id: 'courier-1',
    });
    // The socket is neither closed nor replaced by the app.
    expect(shownStatus()).toBe('disconnected');
    expect(socket().disconnectCalls).toBe(0);
    expect(createdSockets).toHaveLength(1);
  });

  it.each([
    ['transport close'],
    ['transport error'],
    ['ping timeout'],
    [undefined],
  ])(
    'a lost signal (reason %s): disconnected, the rider is not read, and reconnecting is left to socket.io',
    async reason => {
      await mountConnected();
      const sentBefore = requests.length;
      // Even on a phone that was signed out meanwhile, a lost signal asks nothing.
      signedOut = true;

      act(() => {
        socket().emit('disconnect', reason);
      });
      expect(shownStatus()).toBe('disconnected');
      await settle();

      expect(requests).toHaveLength(sentBefore);
      expect(renewal).not.toHaveBeenCalled();
      expect(view.queryByTestId('dialog')).toBeNull();
      expect(await AsyncStorage.getItem('token')).toBe('token-1');
      // The app neither closes the socket nor connects it again itself.
      expect(socket().disconnectCalls).toBe(0);
      expect(socket().connectCalls).toBe(0);
      expect(createdSockets).toHaveLength(1);
      // socket.io's own reconnect is still seen.
      signedOut = false;
      act(() => {
        socket().emit('connect');
      });
      expect(shownStatus()).toBe('connected');
    },
  );

  it('going Offline closes the connection from the app: no read of the rider follows it', async () => {
    await mountConnected();
    riderStatus = UserStatus.Offline;
    const readsBefore = riderReads();

    // The one read here is the app learning the new status, as after the rider's own tap.
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [QueryKeys.user] });
    });
    await waitFor(() => expect(socket().disconnectCalls).toBe(1));
    await settle();

    expect(shownStatus()).toBe('off');
    expect(riderReads()).toBe(readsBefore + 1);
    expect(view.queryByTestId('dialog')).toBeNull();
  });

  it('the provider going away (log out) closes the connection from the app: nothing is read', async () => {
    await mountConnected();
    const sentBefore = requests.length;
    const open = socket();

    view.unmount();
    await settle();

    expect(open.disconnectCalls).toBe(1);
    expect(requests).toHaveLength(sentBefore);
    expect(renewal).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem('token')).toBe('token-1');
  });
});
