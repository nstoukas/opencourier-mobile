import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Socket } from 'socket.io-client';
import '@app/localization/i18n';
import { QueryKeys } from '@app/utilities/queryKeys';
import { DELIVERY_STATUS_UPDATED_EVENT } from './liveConnection';

// A stand-in for the socket: remembers listeners and lets the test emit events.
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

// Spec 0070 (AC-1): when a job is reassigned away or returned by a dispatch stop, the backend sends
// DELIVERY_STATUS_UPDATED to the dropped rider; SocketProvider must refresh takenAwayJobs at once.
describe('SocketProvider DELIVERY_STATUS_UPDATED refreshes takenAwayJobs (spec 0070, AC-1)', () => {
  let queryClient: QueryClient;
  let tree: renderer.ReactTestRenderer;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockLatestSocket = null;
    await AsyncStorage.setItem('token', 'courier-jwt-token');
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
  });

  afterEach(() => {
    act(() => {
      tree.unmount();
    });
    queryClient.clear();
  });

  it('invalidates QueryKeys.takenAwayJobs when DELIVERY_STATUS_UPDATED arrives', async () => {
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      mockLatestSocket!.emit(DELIVERY_STATUS_UPDATED_EVENT, {
        deliveryId: 'cmxjdm95i00cuijayol985ujg',
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: [QueryKeys.takenAwayJobs],
    });
  });

  it('does not invalidate QueryKeys.takenAwayJobs for an unrelated socket event', async () => {
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');

    await act(async () => {
      mockLatestSocket!.emit('UNRELATED_EVENT', { deliveryId: 'del-1' });
    });

    expect(invalidateSpy).not.toHaveBeenCalledWith({
      queryKey: [QueryKeys.takenAwayJobs],
    });
  });
});
