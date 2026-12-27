import { LiveConnection, LiveConnectionHandlers } from './liveConnection';

// A fake socket. Like socket.io's, closing it from the app's side fires `disconnect` with the
// reason `io client disconnect`.
class FakeSocket {
  connected = false;
  active = true;
  events = new Map<string, Array<(...args: any[]) => void>>();
  connectCalls = 0;
  disconnectCalls = 0;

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

  connect() {
    this.connectCalls++;
  }

  disconnect() {
    this.disconnectCalls++;
    this.emit('disconnect', 'io client disconnect');
  }

  removeAllListeners() {
    this.events.clear();
  }
}

const SERVER_CLOSED = 'io server disconnect';

// Spec 0117 (AC-9, operator's decision of 27 December): the server closing the live connection is told
// apart from a lost signal, so the app can read the rider at once and learn it was signed out.
describe('LiveConnection: the server closed the connection (spec 0117, AC-9)', () => {
  let socket: FakeSocket;
  let handlers: { [K in keyof LiveConnectionHandlers]-?: jest.Mock };
  let connection: LiveConnection;

  beforeEach(() => {
    socket = new FakeSocket();
    handlers = {
      onStatus: jest.fn(),
      onOffer: jest.fn(),
      onOfferEnded: jest.fn(),
      onDeliveryStatusUpdated: jest.fn(),
      onJobReadyUpdated: jest.fn(),
      onJobEdited: jest.fn(),
      onJobFinishedByDispatch: jest.fn(),
      onJobAcceptedByDispatch: jest.fn(),
      onFoodOutcomeByDispatch: jest.fn(),
      onRemovalRequestDecided: jest.fn(),
      onSplitRequestDecided: jest.fn(),
      onDispatchStopChanged: jest.fn(),
      onCourierStatusChanged: jest.fn(),
      onChatMessage: jest.fn(),
      onChatReadByDispatch: jest.fn(),
      onRefusedWithCode: jest.fn(),
      onClosedByServer: jest.fn(),
      onConnected: jest.fn(),
    };
    connection = new LiveConnection(() => socket as unknown as any, handlers);
    connection.open('http://localhost:3000', 'token-1');
    socket.emit('connect');
    expect(connection.getStatus()).toBe('connected');
  });

  it('the server closes it: onClosedByServer is called once, and the status is disconnected', () => {
    socket.emit('disconnect', SERVER_CLOSED);

    expect(handlers.onClosedByServer).toHaveBeenCalledTimes(1);
    expect(connection.getStatus()).toBe('disconnected');
    expect(handlers.onStatus).toHaveBeenLastCalledWith('disconnected');
  });

  it.each([
    ['transport close'],
    ['transport error'],
    ['ping timeout'],
    ['parse error'],
    ['io client disconnect'],
    [undefined],
  ])(
    'a lost signal (reason %s): onClosedByServer is not called, and the status is still disconnected',
    reason => {
      socket.emit('disconnect', reason);

      expect(handlers.onClosedByServer).not.toHaveBeenCalled();
      expect(connection.getStatus()).toBe('disconnected');
      expect(handlers.onStatus).toHaveBeenLastCalledWith('disconnected');
    },
  );

  it.each([
    [SERVER_CLOSED],
    ['transport close'],
    ['ping timeout'],
    [undefined],
  ])(
    'reconnecting is left to socket.io (reason %s): the socket is neither closed nor connected again here, and stays the same one',
    reason => {
      const makeSocket = jest.fn(() => socket as unknown as any);
      const watched = new LiveConnection(makeSocket, handlers);
      watched.open('http://localhost:3000', 'token-1');
      socket.connectCalls = 0;
      socket.disconnectCalls = 0;

      socket.emit('disconnect', reason);

      expect(socket.connectCalls).toBe(0);
      expect(socket.disconnectCalls).toBe(0);
      expect(makeSocket).toHaveBeenCalledTimes(1);
      // Still listening: socket.io's own reconnect is seen.
      socket.emit('connect');
      expect(watched.getStatus()).toBe('connected');
    },
  );

  it('the app closing it itself (log out, going Offline) does not call onClosedByServer', () => {
    connection.close();

    expect(socket.disconnectCalls).toBe(1);
    expect(handlers.onClosedByServer).not.toHaveBeenCalled();
    expect(connection.getStatus()).toBe('off');
  });

  it('a new login replacing the socket does not call onClosedByServer', () => {
    const next = new FakeSocket();
    const sockets = [socket, next];
    const replaced = new LiveConnection(
      () => sockets.shift() as unknown as any,
      handlers,
    );
    replaced.open('http://localhost:3000', 'token-1');

    replaced.open('http://localhost:3000', 'token-2');

    expect(socket.disconnectCalls).toBe(1);
    expect(handlers.onClosedByServer).not.toHaveBeenCalled();
  });

  it('a signal lost and found again, then closed by the server: told once, for the server close', () => {
    socket.emit('disconnect', 'transport close');
    socket.emit('connect');
    expect(handlers.onClosedByServer).not.toHaveBeenCalled();

    socket.emit('disconnect', SERVER_CLOSED);

    expect(handlers.onClosedByServer).toHaveBeenCalledTimes(1);
    expect(connection.getStatus()).toBe('disconnected');
  });

  it('a refused connection and the other events never call it', () => {
    socket.active = false;
    socket.emit(
      'connect_error',
      Object.assign(new Error('You were signed out. Log in again.'), {
        data: { code: 'SIGNED_OUT' },
      }),
    );
    socket.emit('connect');

    expect(handlers.onClosedByServer).not.toHaveBeenCalled();
  });

  it('a connection with no onClosedByServer handler does not throw, and is still disconnected', () => {
    const bare = new FakeSocket();
    const withoutHandler = new LiveConnection(() => bare as unknown as any, {
      onStatus: jest.fn(),
      onOffer: jest.fn(),
      onDeliveryStatusUpdated: jest.fn(),
      onConnected: jest.fn(),
    });
    withoutHandler.open('http://localhost:3000', 'token-1');
    bare.emit('connect');

    expect(() => bare.emit('disconnect', SERVER_CLOSED)).not.toThrow();
    expect(withoutHandler.getStatus()).toBe('disconnected');
  });
});
