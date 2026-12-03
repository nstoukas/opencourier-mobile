import {
  DISPATCH_STOP_CHANGED_EVENT,
  LiveConnection,
  LiveConnectionHandlers,
} from './liveConnection';

// A minimal stand-in for Socket.IO that records listeners and lets the test emit events.
class FakeSocket {
  connected = true;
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

describe('liveConnection DISPATCH_STOP_CHANGED (spec 0014, row 207)', () => {
  const open = (handlers: Partial<LiveConnectionHandlers>) => {
    let socket: FakeSocket | null = null;
    const connection = new LiveConnection(
      () => {
        socket = new FakeSocket();
        return socket as any;
      },
      {
        onStatus: jest.fn(),
        onOffer: jest.fn(),
        onDeliveryStatusUpdated: jest.fn(),
        onConnected: jest.fn(),
        ...handlers,
      } as LiveConnectionHandlers,
    );
    connection.open('http://localhost:3000', 'token-abc');
    return socket! as FakeSocket;
  };

  it('uses the exact event name the backend emits', () => {
    expect(DISPATCH_STOP_CHANGED_EVENT).toBe('DISPATCH_STOP_CHANGED');
  });

  it('passes the DISPATCH_STOP_CHANGED payload to handlers.onDispatchStopChanged', () => {
    const onDispatchStopChanged = jest.fn();
    const socket = open({ onDispatchStopChanged });
    const message = {
      kind: 'STOPPED',
      stopId: 'stop-1',
      message: 'Dispatch is stopped until 17:00 (heat).',
      messageCode: 'DISPATCH_STOPPED_RIDER',
      messageParams: { reason: 'HEAT', until: '2026-07-15T14:00:00Z' },
      sentAt: '2026-07-15T10:00:00Z',
    };

    socket.emit(DISPATCH_STOP_CHANGED_EVENT, message);

    expect(onDispatchStopChanged).toHaveBeenCalledTimes(1);
    expect(onDispatchStopChanged).toHaveBeenCalledWith(message);
  });

  it('does not throw when onDispatchStopChanged is not provided', () => {
    const socket = open({});

    expect(() =>
      socket.emit(DISPATCH_STOP_CHANGED_EVENT, {
        kind: 'RESTARTED',
        stopId: 'stop-1',
      }),
    ).not.toThrow();
  });

  it('does not call onDispatchStopChanged for an unrelated socket event', () => {
    const onDispatchStopChanged = jest.fn();
    const socket = open({ onDispatchStopChanged });

    socket.emit('SPLIT_REQUEST_DECIDED', { deliveryId: 'del-1' });

    expect(onDispatchStopChanged).not.toHaveBeenCalled();
  });
});
