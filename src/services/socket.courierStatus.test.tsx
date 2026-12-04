import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Socket } from 'socket.io-client';
import { QueryKeys } from '@app/utilities/queryKeys';
import { COURIER_STATUS_CHANGED_EVENT } from './liveConnection';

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

// Spec 0066 (row 209, AC-6): COURIER_STATUS_CHANGED on the live socket refreshes
// in-progress jobs first and the rider second (refreshJobsThenRider).
describe('SocketProvider COURIER_STATUS_CHANGED (spec 0066, row 209, AC-6)', () => {
  let queryClient: QueryClient;
  let tree: renderer.ReactTestRenderer;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockLatestSocket = null;
    await AsyncStorage.setItem('token', 'courier-jwt-token');
    // gcTime: Infinity prevents a React Query timer from keeping the Jest worker alive.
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
    jest.restoreAllMocks();
  });

  it('refreshes inProgressOrders first and only then invalidates user when COURIER_STATUS_CHANGED arrives', async () => {
    const order: string[] = [];
    let resolveJobs!: () => void;

    jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockImplementation((filters: any) => {
        const key = filters?.queryKey?.[0];
        order.push(key);
        if (key === QueryKeys.inProgressOrders) {
          return new Promise<void>(resolve => {
            resolveJobs = resolve;
          });
        }
        return Promise.resolve();
      });

    await act(async () => {
      mockLatestSocket!.emit(COURIER_STATUS_CHANGED_EVENT, {
        status: 'OFFLINE',
        changedAt: '2026-12-04T04:00:00.000Z',
      });
    });

    // While inProgressOrders is still refreshing, user must NOT be invalidated yet
    expect(order).toEqual([QueryKeys.inProgressOrders]);

    await act(async () => {
      resolveJobs();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(order).toEqual([QueryKeys.inProgressOrders, QueryKeys.user]);
  });

  it('catches errors from refreshJobsThenRider without crashing when invalidation fails', async () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    jest
      .spyOn(queryClient, 'invalidateQueries')
      .mockRejectedValueOnce(new Error('Refresh failed'));

    await act(async () => {
      mockLatestSocket!.emit(COURIER_STATUS_CHANGED_EVENT, {
        status: 'OFFLINE',
        changedAt: '2026-12-04T04:00:00.000Z',
      });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(logSpy).toHaveBeenCalledWith(
      'Could not read the rider again',
      expect.any(Error),
    );
    logSpy.mockRestore();
  });

  it('does not invalidate jobs or user for an unrelated socket event', async () => {
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      mockLatestSocket!.emit('SOMETHING_ELSE', { status: 'OFFLINE' });
    });

    expect(invalidate).not.toHaveBeenCalled();
  });
});
