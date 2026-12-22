import {
  FOOD_OUTCOME_BY_DISPATCH_EVENT,
  LiveConnection,
  LiveConnectionHandlers,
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

// Spec 0081 (AC-13): LiveConnection forwards FOOD_OUTCOME_BY_DISPATCH to onFoodOutcomeByDispatch.
describe('liveConnection FOOD_OUTCOME_BY_DISPATCH (spec 0081, AC-13)', () => {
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
    expect(FOOD_OUTCOME_BY_DISPATCH_EVENT).toBe('FOOD_OUTCOME_BY_DISPATCH');
  });

  it('forwards the raw FOOD_OUTCOME_BY_DISPATCH message to onFoodOutcomeByDispatch', () => {
    const onFoodOutcomeByDispatch = jest.fn();
    const socket = open({ onFoodOutcomeByDispatch });
    const message = {
      deliveryId: '1a2b3c4d-0000-0000-0000-000000000000',
      shortId: '1a2b3c4d',
      outcome: 'RETURNED',
    };

    socket.emit(FOOD_OUTCOME_BY_DISPATCH_EVENT, message);

    expect(onFoodOutcomeByDispatch).toHaveBeenCalledTimes(1);
    expect(onFoodOutcomeByDispatch).toHaveBeenCalledWith(message);
  });

  it('does not throw when no onFoodOutcomeByDispatch handler is registered', () => {
    const socket = open({});
    expect(() =>
      socket.emit(FOOD_OUTCOME_BY_DISPATCH_EVENT, {
        deliveryId: 'del-1',
        outcome: 'RETURNED',
      }),
    ).not.toThrow();
  });

  it('does not call onFoodOutcomeByDispatch for other socket events', () => {
    const onFoodOutcomeByDispatch = jest.fn();
    const socket = open({ onFoodOutcomeByDispatch });

    socket.emit('JOB_FINISHED_BY_DISPATCH', { deliveryId: 'del-1' });
    socket.emit('DELIVERY_STATUS_UPDATED', { deliveryId: 'del-1' });

    expect(onFoodOutcomeByDispatch).not.toHaveBeenCalled();
  });
});
