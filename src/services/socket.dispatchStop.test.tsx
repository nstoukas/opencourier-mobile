import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import notifee from '@notifee/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Socket } from 'socket.io-client';
import i18n from '@app/localization/i18n';
import { QueryKeys } from '@app/utilities/queryKeys';
import { DISPATCH_STOP_CHANGED_EVENT } from './liveConnection';
import { resetDispatchStopNoticesForTests } from './dispatchStopNotice/dispatchStopNotice';

// A minimal stand-in for Socket.IO that records listeners and lets the test fire events.
class MockFakeSocket {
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
  disconnect() {}
  removeAllListeners() {
    this.events.clear();
  }
}

let mockLatestSocket: MockFakeSocket | null = null;

jest.mock('./liveConnection', () => {
  const actual = jest.requireActual('./liveConnection');
  return {
    ...actual,
    createCourierSocket: () => {
      mockLatestSocket = new MockFakeSocket();
      return mockLatestSocket as unknown as Socket;
    },
  };
});

jest.mock('@app/hooks/useUser', () => () => ({
  user: { id: 'courier-1', status: 'ONLINE' },
  isLoading: false,
  refetchUser: jest.fn(),
}));

jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      getInProgressOrders: jest.fn(() => Promise.resolve([])),
    },
  },
}));

import SocketProvider from './socket';

// Row 207 (spec 0014 follow-up): SocketProvider wires DISPATCH_STOP_CHANGED to receiveDispatchStopNotice,
// so the Home banner refreshes dispatchState at once and the phone posts a notice in the rider's language.
describe('SocketProvider DISPATCH_STOP_CHANGED (spec 0014, row 207)', () => {
  let queryClient: QueryClient;
  let tree: renderer.ReactTestRenderer;
  let nowSpy: jest.SpyInstance;

  const liveStopped = {
    kind: 'STOPPED',
    stopId: 'stop-socket-1',
    message: 'Dispatch is stopped until 17:00 (heat).',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: {
      reason: 'HEAT',
      until: '2026-07-15T14:00:00Z',
    },
    sentAt: '2026-07-15T10:00:00Z',
  };

  const liveRestarted = {
    kind: 'RESTARTED',
    stopId: 'stop-socket-1',
    message: null,
    messageCode: null,
    messageParams: null,
    sentAt: '2026-07-15T14:00:00Z',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    resetDispatchStopNoticesForTests();
    await i18n.changeLanguage('en');
    nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
    mockLatestSocket = null;
    await AsyncStorage.setItem('token', 'courier-jwt-token');
    // gcTime: Infinity prevents a React Query timer from keeping the Jest worker open.
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      },
    });
    await act(async () => {
      tree = renderer.create(
        <QueryClientProvider client={queryClient}>
          <SocketProvider>{null}</SocketProvider>
        </QueryClientProvider>,
      );
    });
    expect(mockLatestSocket).not.toBeNull();
  });

  afterEach(async () => {
    // Unmount before clearing module state so no mounted hook reacts to teardown.
    await act(async () => {
      tree.unmount();
    });
    resetDispatchStopNoticesForTests();
    queryClient.clear();
    nowSpy.mockRestore();
    await i18n.changeLanguage('en');
  });

  it('invalidates dispatchState and posts a STOPPED notice when DISPATCH_STOP_CHANGED arrives', async () => {
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      mockLatestSocket!.emit(DISPATCH_STOP_CHANGED_EVENT, liveStopped);
    });

    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [QueryKeys.dispatchState],
    });
    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'dispatch-stop-stop-socket-1',
        title: 'Dispatch stopped',
        body: 'Dispatch is stopped until 17:00 (heat).',
      }),
    );
  });

  it('posts a RESTARTED notice with no body in Greek when language is el', async () => {
    await i18n.changeLanguage('el');
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      mockLatestSocket!.emit(DISPATCH_STOP_CHANGED_EVENT, liveRestarted);
    });

    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [QueryKeys.dispatchState],
    });
    expect(notifee.displayNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'dispatch-stop-stop-socket-1',
        title: 'Επανέναρξη διανομών',
        body: undefined,
      }),
    );
  });

  it('dedupes a repeated live message while still invalidating dispatchState each time', async () => {
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      mockLatestSocket!.emit(DISPATCH_STOP_CHANGED_EVENT, liveStopped);
    });
    await act(async () => {
      mockLatestSocket!.emit(DISPATCH_STOP_CHANGED_EVENT, liveStopped);
    });

    expect(notifee.displayNotification).toHaveBeenCalledTimes(1);
    expect(
      invalidate.mock.calls.filter(
        ([arg]) => (arg as any).queryKey[0] === QueryKeys.dispatchState,
      ),
    ).toHaveLength(2);
  });

  it('still invalidates dispatchState and does not crash when posting the notice fails', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    (notifee.displayNotification as jest.Mock).mockRejectedValueOnce(
      new Error('Notifee failed'),
    );

    await act(async () => {
      mockLatestSocket!.emit(DISPATCH_STOP_CHANGED_EVENT, liveStopped);
    });

    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [QueryKeys.dispatchState],
    });
    logSpy.mockRestore();
  });

  it('does not invalidate dispatchState or post for an unrelated socket event', async () => {
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      mockLatestSocket!.emit('SOMETHING_ELSE', liveStopped);
    });

    expect(invalidate).not.toHaveBeenCalled();
    expect(notifee.displayNotification).not.toHaveBeenCalled();
  });
});
