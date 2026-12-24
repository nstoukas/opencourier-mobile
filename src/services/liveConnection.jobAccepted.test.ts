import {
  LiveConnection,
  LiveConnectionHandlers,
  JOB_ACCEPTED_BY_DISPATCH_EVENT,
} from './liveConnection';

// Stand-in for Socket.IO socket: records listeners so tests can fire events directly.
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

// Row 368: LiveConnection forwards JOB_ACCEPTED_BY_DISPATCH to onJobAcceptedByDispatch.
describe('liveConnection JOB_ACCEPTED_BY_DISPATCH (row 368)', () => {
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
    connection.open('http://localhost:3000', 'token-xyz');
    return socket! as FakeSocket;
  };

  it('uses the exact event name the server sends', () => {
    expect(JOB_ACCEPTED_BY_DISPATCH_EVENT).toBe('JOB_ACCEPTED_BY_DISPATCH');
  });

  it('forwards the raw JOB_ACCEPTED_BY_DISPATCH message to onJobAcceptedByDispatch', () => {
    const onJobAcceptedByDispatch = jest.fn();
    const socket = open({ onJobAcceptedByDispatch });
    const message = {
      deliveryId: '1a2b3c4d-0000-0000-0000-000000000000',
      shortId: '1a2b3c4d',
      acceptedAt: '2026-12-24T12:00:00.000Z',
      handBackUntil: null,
    };

    socket.emit(JOB_ACCEPTED_BY_DISPATCH_EVENT, message);

    expect(onJobAcceptedByDispatch).toHaveBeenCalledTimes(1);
    expect(onJobAcceptedByDispatch).toHaveBeenCalledWith(message);
  });

  it('does not throw when no onJobAcceptedByDispatch handler is registered', () => {
    const socket = open({});
    expect(() =>
      socket.emit(JOB_ACCEPTED_BY_DISPATCH_EVENT, { deliveryId: 'del-1' }),
    ).not.toThrow();
  });

  it('does not call onJobAcceptedByDispatch for other socket events', () => {
    const onJobAcceptedByDispatch = jest.fn();
    const socket = open({ onJobAcceptedByDispatch });

    socket.emit('JOB_EDITED', { deliveryId: 'del-1' });
    socket.emit('DELIVERY_STATUS_UPDATED', { deliveryId: 'del-1' });

    expect(onJobAcceptedByDispatch).not.toHaveBeenCalled();
  });
});
