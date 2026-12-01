import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Socket } from 'socket.io-client';
import '@app/localization/i18n';
import { JOB_FINISHED_BY_DISPATCH_EVENT } from './liveConnection';
import { receiveJobFinished } from './jobFinished/jobFinished';

jest.mock('./jobFinished/jobFinished', () => {
  const actual = jest.requireActual('./jobFinished/jobFinished');
  return {
    ...actual,
    receiveJobFinished: jest.fn(() => Promise.resolve()),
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

// Spec 0055 (AC-10): SocketProvider passes JOB_FINISHED_BY_DISPATCH to receiveJobFinished;
// refetches stay with DELIVERY_STATUS_UPDATED.
describe('SocketProvider JOB_FINISHED_BY_DISPATCH (spec 0055, AC-10)', () => {
  let queryClient: QueryClient;
  let invalidateSpy: jest.SpyInstance;
  let tree: renderer.ReactTestRenderer;

  const validMessage = {
    deliveryId: '1a2b3c4d-1111-2222-3333-444455556666',
    shortId: '1a2b3c4d',
    finishedAt: '2026-12-01T18:00:00.000Z',
    setOffline: true,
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
    invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
  });

  afterEach(async () => {
    invalidateSpy.mockRestore();
    await act(async () => {
      tree.unmount();
    });
    queryClient.clear();
  });

  it('calls receiveJobFinished with the live message and does not invalidate queries itself', async () => {
    await act(async () => {
      mockLatestSocket!.emit(JOB_FINISHED_BY_DISPATCH_EVENT, validMessage);
    });

    expect(receiveJobFinished).toHaveBeenCalledTimes(1);
    expect(receiveJobFinished).toHaveBeenCalledWith(validMessage);
    // AC-10: DELIVERY_STATUS_UPDATED is what refetches jobs and rider status, not this event.
    expect(invalidateSpy).not.toHaveBeenCalled();
  });

  it('catches and does not throw when receiveJobFinished rejects', async () => {
    (receiveJobFinished as jest.Mock).mockRejectedValueOnce(
      new Error('notifee display failed'),
    );

    await act(async () => {
      mockLatestSocket!.emit(JOB_FINISHED_BY_DISPATCH_EVENT, validMessage);
    });

    expect(receiveJobFinished).toHaveBeenCalledTimes(1);
    expect(receiveJobFinished).toHaveBeenCalledWith(validMessage);
  });
});
