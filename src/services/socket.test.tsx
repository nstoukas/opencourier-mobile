import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { AppState, AppStateStatus } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '@notifee/react-native';
import { Socket } from 'socket.io-client';
import { Order, UserStatus } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import { QueryKeys } from '@app/utilities/queryKeys';
import { socketUrl } from '@app/utilities/config';
import {
  DELIVERY_STATUS_UPDATED_EVENT,
  OFFER_ENDED_EVENT,
  OFFER_EVENT,
  OfferEndedMessage,
} from './liveConnection';

// Mock AsyncStorage using the official jest mock
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Minimal EventEmitter fake socket to test provider lifecycle through makeSocket seam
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

  listenerCount(event: string): number {
    return this.events.get(event)?.length ?? 0;
  }
}

let latestSocket: FakeSocket | null = null;
let createdSockets: FakeSocket[] = [];

// Track makeSocket calls; LiveConnection is NOT mocked whole, only the socket factory seam is intercepted.
const mockCreateCourierSocket = jest.fn(
  (url: string, token: string): Socket => {
    const s = new FakeSocket(url, token);
    latestSocket = s;
    createdSockets.push(s);
    return s as unknown as Socket;
  },
);

jest.mock('./liveConnection', () => {
  const actual = jest.requireActual('./liveConnection');
  return {
    ...actual,
    createCourierSocket: (url: string, token: string) =>
      mockCreateCourierSocket(url, token),
  };
});

let mockUser: { id: string; status: UserStatus } | null = {
  id: 'courier-1',
  status: UserStatus.Online,
};

jest.mock('@app/hooks/useUser', () => () => ({
  user: mockUser,
  isLoading: false,
  refetchUser: jest.fn(),
}));

let mockInProgressOrdersData: Order[] = [];

jest.mock('@app/services/service', () => ({
  services: {
    orderService: {
      getInProgressOrders: jest
        .fn()
        .mockImplementation(() => Promise.resolve(mockInProgressOrdersData)),
    },
  },
}));

import SocketProvider, { useConnectionStatus } from './socket';
import { clearSession, writeSession } from './sessionStore';

// Consumer component to test useConnectionStatus() context hook
const StatusConsumer = () => {
  const status = useConnectionStatus();
  return <Text testID="connection-status">{status}</Text>;
};

let appStateListener: ((state: AppStateStatus) => void) | undefined;

beforeAll(() => {
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((event: string, listener: any) => {
      if (event === 'change') {
        appStateListener = listener;
      }
      return { remove: jest.fn() } as any;
    });
});

describe('SocketProvider and useConnectionStatus', () => {
  let queryClient: QueryClient;
  let invalidateQueriesSpy: jest.SpyInstance;

  const renderTree = (qc: QueryClient) => (
    <QueryClientProvider client={qc}>
      <SocketProvider>
        <StatusConsumer />
      </SocketProvider>
    </QueryClientProvider>
  );

  beforeEach(async () => {
    jest.clearAllMocks();
    latestSocket = null;
    createdSockets = [];
    mockUser = { id: 'courier-1', status: UserStatus.Online };
    mockInProgressOrdersData = [];
    appStateListener = undefined;
    await AsyncStorage.clear();
    await AsyncStorage.setItem('token', 'courier-jwt-token');

    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      },
    });
    invalidateQueriesSpy = jest.spyOn(queryClient, 'invalidateQueries');
  });

  afterEach(async () => {
    queryClient.cancelQueries();
    queryClient.clear();
  });

  describe('Clause 2 & 4: TanStack Query invalidation wiring via real LiveConnection', () => {
    it('refetches offers on NEW_DELIVERY_OFFER event', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      invalidateQueriesSpy.mockClear();

      // Emit offer event from real socket
      act(() => {
        latestSocket!.emit(OFFER_EVENT, { deliveryId: 'order-123' });
      });

      expect(invalidateQueriesSpy).toHaveBeenCalledTimes(1);
      expect(invalidateQueriesSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });

      act(() => {
        tree.unmount();
      });
    });

    it('refetches offers and in progress jobs on every connect/reconnect', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      invalidateQueriesSpy.mockClear();

      // Emit connect event
      act(() => {
        latestSocket!.emit('connect');
      });

      // Row 370: cancelled jobs, taken away jobs and Earnings too.
      expect(invalidateQueriesSpy.mock.calls.map(call => call[0])).toEqual(
        [
          QueryKeys.newOrders,
          QueryKeys.inProgressOrders,
          QueryKeys.cancelledJobs,
          QueryKeys.takenAwayJobs,
          QueryKeys.chatMessages,
          QueryKeys.earningsMonth,
          QueryKeys.earningsDelivery,
        ].map(key => ({ queryKey: [key] })),
      );

      act(() => {
        tree.unmount();
      });
    });

    it('refetches offers, history, cancelledJobs, then inProgressOrders, and only after that resolves is user invalidated on DELIVERY_STATUS_UPDATED (spec 0008, AC-9, spec 0015)', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      invalidateQueriesSpy.mockClear();

      // Control the resolution of inProgressOrders invalidation to pin the order
      let resolveInProgress!: () => void;
      const inProgressPromise = new Promise<void>(resolve => {
        resolveInProgress = resolve;
      });

      invalidateQueriesSpy.mockImplementation((filters?: any) => {
        if (filters?.queryKey?.[0] === QueryKeys.inProgressOrders) {
          return inProgressPromise;
        }
        return Promise.resolve();
      });

      // Emit delivery status updated event
      act(() => {
        latestSocket!.emit(DELIVERY_STATUS_UPDATED_EVENT, {
          deliveryId: 'order-123',
          status: 'PICKED_UP',
        });
      });

      // newOrders, cancelledJobs, takenAwayJobs (spec 0070), earningsMonth, earningsDelivery, and inProgressOrders are called in the first wave
      expect(invalidateQueriesSpy).toHaveBeenCalledTimes(6);
      expect(invalidateQueriesSpy).toHaveBeenNthCalledWith(1, {
        queryKey: [QueryKeys.newOrders],
      });
      expect(invalidateQueriesSpy).toHaveBeenNthCalledWith(2, {
        queryKey: [QueryKeys.cancelledJobs],
      });
      expect(invalidateQueriesSpy).toHaveBeenNthCalledWith(3, {
        queryKey: [QueryKeys.takenAwayJobs],
      });
      expect(invalidateQueriesSpy).toHaveBeenNthCalledWith(4, {
        queryKey: [QueryKeys.earningsMonth],
      });
      expect(invalidateQueriesSpy).toHaveBeenNthCalledWith(5, {
        queryKey: [QueryKeys.earningsDelivery],
      });
      expect(invalidateQueriesSpy).toHaveBeenNthCalledWith(6, {
        queryKey: [QueryKeys.inProgressOrders],
      });

      // Crucial: user is NOT invalidated yet while inProgressOrders is in flight
      expect(invalidateQueriesSpy).not.toHaveBeenCalledWith({
        queryKey: [QueryKeys.user],
      });

      // Now inProgressOrders resolves
      await act(async () => {
        resolveInProgress();
      });

      // Now user must be invalidated (7th call, strictly after inProgressOrders resolves)
      expect(invalidateQueriesSpy).toHaveBeenCalledTimes(7);
      expect(invalidateQueriesSpy).toHaveBeenNthCalledWith(7, {
        queryKey: [QueryKeys.user],
      });

      act(() => {
        tree.unmount();
      });
    });

    it('removes ended offer from newOrders query cache immediately and refetches on OFFER_ENDED (AC-5, Value 5)', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();

      // Populate newOrders in TanStack Query cache
      queryClient.setQueryData<Order[]>(
        [QueryKeys.newOrders],
        [{ id: 'order-to-keep' } as Order, { id: 'order-expired' } as Order],
      );

      expect(
        queryClient.getQueryData<Order[]>([QueryKeys.newOrders]),
      ).toHaveLength(2);
      invalidateQueriesSpy.mockClear();

      // Emit OFFER_ENDED for order-expired
      act(() => {
        latestSocket!.emit(OFFER_ENDED_EVENT, {
          deliveryId: 'order-expired',
          reason: 'EXPIRED',
        });
      });

      // Cache updated in place: order-expired is removed immediately without waiting for network
      const cached = queryClient.getQueryData<Order[]>([QueryKeys.newOrders]);
      expect(cached?.map(o => o.id)).toEqual(['order-to-keep']);

      // TanStack Query invalidation triggered for newOrders
      expect(invalidateQueriesSpy).toHaveBeenCalledTimes(1);
      expect(invalidateQueriesSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });

      // Cancels any ongoing alert for the ended offer (spec 0003, AC-6)
      expect(notifee.cancelNotification).toHaveBeenCalledWith('order-expired');

      act(() => {
        tree.unmount();
      });
    });

    it('Row 154 & 155: stops alert, drops matching offer from cache, and keeps ended offer on OFFER_ENDED with ANSWERED', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      const offeredAt = '2026-11-24T18:00:00.000Z';

      queryClient.setQueryData<Order[]>(
        [QueryKeys.newOrders],
        [
          { id: 'order-ans', offeredAt } as Order,
          { id: 'order-other', offeredAt: '2026-11-24T18:01:00.000Z' } as Order,
        ],
      );

      // Emit OFFER_ENDED with reason ANSWERED and offeredAt
      await act(async () => {
        latestSocket!.emit(OFFER_ENDED_EVENT, {
          deliveryId: 'order-ans',
          reason: 'ANSWERED',
          offeredAt,
        });
      });

      // Matching offer is removed from query cache
      const cached = queryClient.getQueryData<Order[]>([QueryKeys.newOrders]);
      expect(cached?.map(o => o.id)).toEqual(['order-other']);

      // Alert cancelled
      expect(notifee.cancelNotification).toHaveBeenCalledWith('order-ans');

      // Row 155: kept in answered_offer_ids
      const stored = await AsyncStorage.getItem('answered_offer_ids');
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!)).toContain(`order-ans@${offeredAt}`);

      act(() => {
        tree.unmount();
      });
    });

    it('Review fix: OFFER_ENDED keeps a cached offer of the same delivery if offeredAt differs', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      const olderOfferedAt = '2026-11-24T18:00:00.000Z';
      const newerOfferedAt = '2026-11-24T18:05:00.000Z';

      queryClient.setQueryData<Order[]>(
        [QueryKeys.newOrders],
        [{ id: 'order-1', offeredAt: newerOfferedAt } as Order],
      );

      // Older offer ended arrives
      await act(async () => {
        latestSocket!.emit(OFFER_ENDED_EVENT, {
          deliveryId: 'order-1',
          reason: 'EXPIRED',
          offeredAt: olderOfferedAt,
        });
      });

      // Newer offer is preserved in cache
      const cached = queryClient.getQueryData<Order[]>([QueryKeys.newOrders]);
      expect(cached).toEqual([{ id: 'order-1', offeredAt: newerOfferedAt }]);

      act(() => {
        tree.unmount();
      });
    });

    it('Spec 0058 (AC-4): OFFER_ENDED with reason WITHDRAWN drops only that offer, cancels its alert, remembers it, and shows no notice', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      const offeredAt = '2026-12-01T19:00:00.000Z';

      // Two offers in cache (for example a stack partner that must stay offered alone)
      queryClient.setQueryData<Order[]>(
        [QueryKeys.newOrders],
        [
          { id: 'order-withdrawn', offeredAt } as Order,
          { id: 'order-partner', offeredAt } as Order,
        ],
      );
      invalidateQueriesSpy.mockClear();

      const payload: OfferEndedMessage = {
        deliveryId: 'order-withdrawn',
        reason: 'WITHDRAWN',
        offeredAt,
      };
      await act(async () => {
        latestSocket!.emit(OFFER_ENDED_EVENT, payload);
      });

      // Only the withdrawn offer is removed; the other offer stays in cache
      const cached = queryClient.getQueryData<Order[]>([QueryKeys.newOrders]);
      expect(cached?.map(o => o.id)).toEqual(['order-partner']);

      // Refetches newOrders so the server stays the source of truth
      expect(invalidateQueriesSpy).toHaveBeenCalledTimes(1);
      expect(invalidateQueriesSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });

      // Alert stops ringing, and no notice of its own is posted
      expect(notifee.cancelNotification).toHaveBeenCalledWith(
        'order-withdrawn',
      );
      expect(notifee.displayNotification).not.toHaveBeenCalled();

      // Remembered as ended so a late push for this exact offer will not ring
      const stored = await AsyncStorage.getItem('answered_offer_ids');
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!)).toContain(`order-withdrawn@${offeredAt}`);

      act(() => {
        tree.unmount();
      });
    });

    it('Spec 0058 (AC-4): OFFER_ENDED with reason WITHDRAWN keeps a newer offer of the same delivery and ignores missing deliveryId quietly', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      const olderOfferedAt = '2026-12-01T19:00:00.000Z';
      const newerOfferedAt = '2026-12-01T19:05:00.000Z';

      queryClient.setQueryData<Order[]>(
        [QueryKeys.newOrders],
        [{ id: 'order-reoffered', offeredAt: newerOfferedAt } as Order],
      );
      invalidateQueriesSpy.mockClear();

      // Stale WITHDRAWN for an earlier offer of the same delivery must not drop the newer offer
      await act(async () => {
        latestSocket!.emit(OFFER_ENDED_EVENT, {
          deliveryId: 'order-reoffered',
          reason: 'WITHDRAWN',
          offeredAt: olderOfferedAt,
        } satisfies OfferEndedMessage);
      });

      expect(queryClient.getQueryData<Order[]>([QueryKeys.newOrders])).toEqual([
        { id: 'order-reoffered', offeredAt: newerOfferedAt },
      ]);
      expect(notifee.displayNotification).not.toHaveBeenCalled();

      // Failure edge case: malformed WITHDRAWN without a deliveryId neither crashes nor cancels alerts
      (notifee.cancelNotification as jest.Mock).mockClear();
      await act(async () => {
        latestSocket!.emit(OFFER_ENDED_EVENT, {
          deliveryId: '',
          reason: 'WITHDRAWN',
        });
      });

      expect(notifee.cancelNotification).not.toHaveBeenCalled();
      expect(notifee.displayNotification).not.toHaveBeenCalled();

      act(() => {
        tree.unmount();
      });
    });
  });

  describe('Clause 1: ConnectionStatus context and useConnectionStatus via real socket events', () => {
    it('provides status from context and updates when real socket events fire', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      const getRenderedStatus = () =>
        tree.root.findByProps({ testID: 'connection-status' }).props.children;

      // When open() is called on an unconnected socket, status starts as 'connecting'
      expect(getRenderedStatus()).toBe('connecting');

      // Socket connects -> status is 'connected'
      act(() => {
        latestSocket!.emit('connect');
      });
      expect(getRenderedStatus()).toBe('connected');

      // Socket disconnects (network drop) -> status is 'disconnected'
      act(() => {
        latestSocket!.emit('disconnect');
      });
      expect(getRenderedStatus()).toBe('disconnected');

      // Server refuses login (active false) -> status is 'refused' (Minor 1)
      act(() => {
        latestSocket!.active = false;
        latestSocket!.emit(
          'connect_error',
          new Error('Authentication rejected'),
        );
      });
      expect(getRenderedStatus()).toBe('refused');

      act(() => {
        tree.unmount();
      });
    });
  });

  describe('Clause 2: Foreground resume on active AppState', () => {
    it('calls socket.connect() when AppState changes to active and socket is down', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      expect(appStateListener).toBeDefined();

      // Disconnect socket
      act(() => {
        latestSocket!.connected = false;
        latestSocket!.emit('disconnect');
      });
      expect(latestSocket!.connectCalls).toBe(0);

      // App comes back to active foreground
      act(() => {
        appStateListener?.('active');
      });

      expect(latestSocket!.connectCalls).toBe(1);

      // Background event should not call connect
      act(() => {
        appStateListener?.('background');
      });

      expect(latestSocket!.connectCalls).toBe(1);

      act(() => {
        tree.unmount();
      });
    });

    it('invalidates user query on active AppState to sync server status changes (spec 0008, AC-9)', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      expect(appStateListener).toBeDefined();

      invalidateQueriesSpy.mockClear();

      // App comes back to active foreground
      act(() => {
        appStateListener?.('active');
      });

      expect(invalidateQueriesSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.user],
      });

      act(() => {
        tree.unmount();
      });
    });
  });

  describe('Clause 3 & Minor 2: Provider level lifecycle rules with real LiveConnection', () => {
    it('opens connection with token from AsyncStorage and socketUrl when rider is online', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(mockCreateCourierSocket).toHaveBeenCalledWith(
        socketUrl,
        'courier-jwt-token',
      );
      expect(createdSockets.length).toBe(1);

      act(() => {
        tree.unmount();
      });
    });

    it('closes connection when rider is offline with no active jobs', async () => {
      mockUser = { id: 'courier-1', status: UserStatus.Offline };

      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(mockCreateCourierSocket).not.toHaveBeenCalled();
      expect(createdSockets.length).toBe(0);
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('off');

      act(() => {
        tree.unmount();
      });
    });

    it('going Offline while carrying a job keeps the connection open and it closes once the job ends (decision 57.1)', async () => {
      // Rider starts Online carrying 1 active delivery
      const activeJob: Order = {
        id: 'delivery-job-42',
        status: OrderStatus.picked_up,
      } as Order;
      mockInProgressOrdersData = [activeJob];
      mockUser = { id: 'courier-1', status: UserStatus.Online };

      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(createdSockets.length).toBe(1);
      const socket = latestSocket!;
      act(() => {
        socket.emit('connect');
      });
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('connected');

      // Rider goes Offline while still carrying the delivery (e.g. server switches Last Call to Offline)
      mockUser = { id: 'courier-1', status: UserStatus.Offline };
      await act(async () => {
        tree.update(renderTree(queryClient));
      });

      // Socket must STAY open: decision 57.1 ensures the rider can still receive job cancellations
      expect(socket.disconnectCalls).toBe(0);
      expect(socket.removeAllListenersCalls).toBe(0);
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('connected');

      // Now the active job completes or is cancelled (list becomes empty)
      mockInProgressOrdersData = [];
      await act(async () => {
        queryClient.setQueryData([QueryKeys.inProgressOrders], []);
        tree.update(renderTree(queryClient));
      });

      // With 0 jobs remaining and user Offline, socket must now cleanly close
      expect(socket.disconnectCalls).toBe(1);
      expect(socket.removeAllListenersCalls).toBe(1);
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('off');

      act(() => {
        tree.unmount();
      });
    });

    it('logout after the connection opened closes it', async () => {
      // Rider is Online and connection opens
      mockUser = { id: 'courier-1', status: UserStatus.Online };

      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(createdSockets.length).toBe(1);
      const socket = latestSocket!;
      act(() => {
        socket.emit('connect');
      });
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('connected');

      // Rider logs out: user becomes null
      mockUser = null;
      await act(async () => {
        tree.update(renderTree(queryClient));
      });

      // Socket must be cleanly closed and disconnected
      expect(socket.disconnectCalls).toBe(1);
      expect(socket.removeAllListenersCalls).toBe(1);
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('off');

      act(() => {
        tree.unmount();
      });
    });

    it('switching user (new token) replaces the socket and never leaves two NEW_DELIVERY_OFFER handlers', async () => {
      // Courier 1 logs in
      await AsyncStorage.setItem('token', 'token-courier-1');
      mockUser = { id: 'courier-1', status: UserStatus.Online };

      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(createdSockets.length).toBe(1);
      const firstSocket = latestSocket!;
      expect(firstSocket.token).toBe('token-courier-1');
      expect(firstSocket.listenerCount(OFFER_EVENT)).toBe(1);

      // Courier 1 logs out and Courier 2 logs in with a new token
      // Through the app's own store (spec 0118): it keeps the login in memory, so a change made in storage behind
      // its back is not seen.
      await clearSession();
      await writeSession('token-courier-2', 'refresh-courier-2');
      mockUser = { id: 'courier-2', status: UserStatus.Online };

      await act(async () => {
        tree.update(renderTree(queryClient));
      });

      // The old socket must be completely closed with listeners removed
      expect(firstSocket.disconnectCalls).toBe(1);
      expect(firstSocket.removeAllListenersCalls).toBe(1);
      expect(firstSocket.listenerCount(OFFER_EVENT)).toBe(0);

      // A fresh socket for Courier 2 must be created with exactly 1 handler
      expect(createdSockets.length).toBe(2);
      const secondSocket = latestSocket!;
      expect(secondSocket).not.toBe(firstSocket);
      expect(secondSocket.token).toBe('token-courier-2');
      expect(secondSocket.listenerCount(OFFER_EVENT)).toBe(1);

      // Emitting on the old socket must NOT trigger query invalidations
      invalidateQueriesSpy.mockClear();
      act(() => {
        firstSocket.emit(OFFER_EVENT, { deliveryId: 'stale-offer' });
      });
      expect(invalidateQueriesSpy).not.toHaveBeenCalled();

      // Emitting on the new socket triggers query invalidation exactly once
      act(() => {
        secondSocket.emit(OFFER_EVENT, { deliveryId: 'fresh-offer' });
      });
      expect(invalidateQueriesSpy).toHaveBeenCalledTimes(1);
      expect(invalidateQueriesSpy).toHaveBeenCalledWith({
        queryKey: [QueryKeys.newOrders],
      });

      act(() => {
        tree.unmount();
      });
    });

    it("resume() on foreground after 'refused' calls connect again", async () => {
      mockUser = { id: 'courier-1', status: UserStatus.Online };

      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(latestSocket).not.toBeNull();
      const socket = latestSocket!;

      // Server rejects the handshake (socket.active becomes false)
      act(() => {
        socket.active = false;
        socket.connected = false;
        socket.emit('connect_error', new Error('JWT token invalid or expired'));
      });

      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('refused');
      expect(socket.connectCalls).toBe(0);

      // App comes back to active foreground
      act(() => {
        appStateListener?.('active');
      });

      // LiveConnection.resume() should call socket.connect() and transition to connecting
      expect(socket.connectCalls).toBe(1);
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('connecting');

      act(() => {
        tree.unmount();
      });
    });

    it('the cancelled flag stops a late AsyncStorage read from reopening after logout', async () => {
      // Setup a deferred AsyncStorage read
      // The login is read with one multiGet of its three keys since spec 0118 (sessionStore.ts).
      type StoredPairs = [string, string | null][];
      let resolveToken: (value: string | null) => void = () => {};
      const loginPromise = new Promise<StoredPairs>(resolve => {
        resolveToken = token =>
          resolve([
            ['session', null],
            ['token', token],
            ['refreshToken', null],
          ]);
      });

      const origMultiGet = (
        AsyncStorage.multiGet as jest.Mock
      ).getMockImplementation();

      (AsyncStorage.multiGet as jest.Mock).mockImplementation(
        (keys: string[], callback?: any) => {
          if (keys.includes('token')) {
            return loginPromise;
          }
          return origMultiGet
            ? origMultiGet(keys, callback)
            : Promise.resolve([]);
        },
      );

      mockUser = { id: 'courier-1', status: UserStatus.Online };

      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      // While token read is still in flight, user logs out
      mockUser = null;
      await act(async () => {
        tree.update(renderTree(queryClient));
      });

      // Now the late token read finally resolves
      await act(async () => {
        resolveToken('late-token');
      });

      // Because the effect cleanup ran on logout, cancelled was set to true, so socket was never opened
      expect(createdSockets.length).toBe(0);
      expect(
        tree.root.findByProps({ testID: 'connection-status' }).props.children,
      ).toBe('off');

      act(() => {
        tree.unmount();
      });
      (AsyncStorage.multiGet as jest.Mock).mockImplementation(origMultiGet);
    });

    it('closes connection when SocketProvider unmounts', async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(renderTree(queryClient));
      });

      expect(createdSockets.length).toBe(1);
      const socket = latestSocket!;

      act(() => {
        tree.unmount();
      });

      expect(socket.disconnectCalls).toBe(1);
      expect(socket.removeAllListenersCalls).toBe(1);
    });
  });
});
