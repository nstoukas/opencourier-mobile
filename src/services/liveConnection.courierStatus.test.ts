import {
  COURIER_STATUS_CHANGED_EVENT,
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

describe('liveConnection COURIER_STATUS_CHANGED (spec 0066, row 209, AC-6)', () => {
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
    expect(COURIER_STATUS_CHANGED_EVENT).toBe('COURIER_STATUS_CHANGED');
  });

  it('calls handlers.onCourierStatusChanged when COURIER_STATUS_CHANGED arrives', () => {
    const onCourierStatusChanged = jest.fn();
    const socket = open({ onCourierStatusChanged });

    socket.emit(COURIER_STATUS_CHANGED_EVENT, {
      status: 'OFFLINE',
      changedAt: '2026-12-04T04:00:00.000Z',
    });

    expect(onCourierStatusChanged).toHaveBeenCalledTimes(1);
  });

  it('does not throw when onCourierStatusChanged is not provided', () => {
    const socket = open({});

    expect(() =>
      socket.emit(COURIER_STATUS_CHANGED_EVENT, {
        status: 'ONLINE',
        changedAt: '2026-12-04T04:00:00.000Z',
      }),
    ).not.toThrow();
  });

  it('does not call onCourierStatusChanged for an unrelated socket event', () => {
    const onCourierStatusChanged = jest.fn();
    const socket = open({ onCourierStatusChanged });

    socket.emit('DISPATCH_STOP_CHANGED', { kind: 'STOPPED' });

    expect(onCourierStatusChanged).not.toHaveBeenCalled();
  });
});
