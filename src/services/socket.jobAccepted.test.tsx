import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Socket } from 'socket.io-client';
import '@app/localization/i18n';
import { JOB_ACCEPTED_BY_DISPATCH_EVENT } from './liveConnection';
import { receiveJobAccepted } from './jobAccepted/jobAccepted';

jest.mock('./jobAccepted/jobAccepted', () => {
  const actual = jest.requireActual('./jobAccepted/jobAccepted');
  return {
    ...actual,
    receiveJobAccepted: jest.fn(() => Promise.resolve()),
  };
});

// Minimal stand-in for Socket.IO so SocketProvider can open a socket in Jest.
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

// Row 368: SocketProvider passes JOB_ACCEPTED_BY_DISPATCH and its query client to receiveJobAccepted.
describe('SocketProvider JOB_ACCEPTED_BY_DISPATCH (row 368)', () => {
  let queryClient: QueryClient;
  let tree: renderer.ReactTestRenderer;

  const validMessage = {
    deliveryId: '1a2b3c4d-1111-2222-3333-444455556666',
    shortId: '1a2b3c4d',
    acceptedAt: '2026-12-24T12:00:00.000Z',
    handBackUntil: null,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockLatestSocket = null;
    await AsyncStorage.setItem('token', 'courier-jwt-token');
    // gcTime: Infinity keeps TanStack Query from scheduling a real GC timer that hangs Jest.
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
    await act(async () => {
      tree.unmount();
    });
    queryClient.clear();
  });

  it('calls receiveJobAccepted with the live message and the query client', async () => {
    await act(async () => {
      mockLatestSocket!.emit(JOB_ACCEPTED_BY_DISPATCH_EVENT, validMessage);
    });

    expect(receiveJobAccepted).toHaveBeenCalledTimes(1);
    expect(receiveJobAccepted).toHaveBeenCalledWith(validMessage, queryClient);
  });

  it('catches and does not throw when receiveJobAccepted rejects', async () => {
    (receiveJobAccepted as jest.Mock).mockRejectedValueOnce(
      new Error('notifee display failed'),
    );

    await act(async () => {
      mockLatestSocket!.emit(JOB_ACCEPTED_BY_DISPATCH_EVENT, validMessage);
    });

    expect(receiveJobAccepted).toHaveBeenCalledTimes(1);
    expect(receiveJobAccepted).toHaveBeenCalledWith(validMessage, queryClient);
  });
});
