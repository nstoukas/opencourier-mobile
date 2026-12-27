import { io, Socket } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserStatus } from '@app/types/types';

// What the dot on the home screen shows (row 57).
// - 'off': the app is not trying to connect (logged out, or Offline with no job).
// - 'connecting': a connection is being opened.
// - 'connected': the server can reach this phone right now.
// - 'disconnected': the connection dropped; socket.io keeps retrying on its own.
// - 'refused': the server turned the login down; socket.io does not retry this
//   on its own, so the app tries again when it comes back to the foreground.
export type ConnectionStatus =
  | 'off'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'refused';

// Event names the backend sends (backend `NotificationEventType`).
export const OFFER_EVENT = 'NEW_DELIVERY_OFFER';
export const DELIVERY_STATUS_UPDATED_EVENT = 'DELIVERY_STATUS_UPDATED';
// An offer this rider held ended on the server (spec 0002): it expired, the
// rider went Offline, or an admin gave it to another rider.
export const OFFER_ENDED_EVENT = 'OFFER_ENDED';
// The restaurant moved a held job's ready time or marked the food ready (spec 0023).
export const JOB_READY_UPDATED_EVENT = 'JOB_READY_UPDATED';
// The restaurant changed a held job's notes or times (row 164).
export const JOB_EDITED_EVENT = 'JOB_EDITED';
// Dispatch accepted this rider's open offer for them (row 368).
export const JOB_ACCEPTED_BY_DISPATCH_EVENT = 'JOB_ACCEPTED_BY_DISPATCH';
// Dispatch marked a job this rider held delivered for them (spec 0055).
export const JOB_FINISHED_BY_DISPATCH_EVENT = 'JOB_FINISHED_BY_DISPATCH';
// Dispatch recorded for this rider what happened to cancelled food (spec 0081).
export const FOOD_OUTCOME_BY_DISPATCH_EVENT = 'FOOD_OUTCOME_BY_DISPATCH';
// Dispatch answered this rider's removal request (spec 0035).
export const REMOVAL_REQUEST_DECIDED_EVENT = 'REMOVAL_REQUEST_DECIDED';
// Dispatch answered this rider's split request (spec 0047).
export const SPLIT_REQUEST_DECIDED_EVENT = 'SPLIT_REQUEST_DECIDED';
// Dispatch stopped (heat, a storm) or restarted (row 207).
export const DISPATCH_STOP_CHANGED_EVENT = 'DISPATCH_STOP_CHANGED';
// The server or an admin changed this rider's status (spec 0066, row 209).
export const COURIER_STATUS_CHANGED_EVENT = 'COURIER_STATUS_CHANGED';
// Chat (spec 0034): a message in the rider's thread, and dispatch reading it.
export const CHAT_MESSAGE_EVENT = 'CHAT_MESSAGE';
export const CHAT_READ_BY_DISPATCH_EVENT = 'CHAT_READ_BY_DISPATCH';

// What the backend sends with OFFER_ENDED (backend `OfferEndedMessage`).
export type OfferEndedMessage = {
  deliveryId: string;
  // STOPPED: dispatch was stopped for heat or a storm (spec 0014). ANSWERED
  // (row 154): the rider answered it, maybe on another of their phones.
  // WITHDRAWN (spec 0058): an admin withdrew it; the card goes away quietly like the others.
  reason:
    | 'EXPIRED'
    | 'OFFLINE'
    | 'MOVED'
    | 'STOPPED'
    | 'ANSWERED'
    | 'WITHDRAWN';
  // Row 155: when the ended offer was made (ISO text); null or missing from
  // an older server.
  offeredAt?: string | null;
};

// Row 155: the `offeredAt` of an OFFER_ENDED message, or null.
export const endedOfferedAt = (message: unknown): string | null => {
  const offeredAt = (message as Partial<OfferEndedMessage> | null)?.offeredAt;
  return typeof offeredAt === 'string' && offeredAt !== '' ? offeredAt : null;
};

// The delivery id from an OFFER_ENDED message, or null if it is missing.
export const endedDeliveryId = (message: unknown): string | null => {
  // `as Partial<...>` reads the message as "maybe some of these fields",
  // because what comes over the network is never guaranteed.
  const deliveryId = (message as Partial<OfferEndedMessage> | null)?.deliveryId;
  return typeof deliveryId === 'string' && deliveryId !== ''
    ? deliveryId
    : null;
};

// The backend only accepts couriers on this socket.io namespace
// (`SOCKET_GATEWAY_NAMESPACE` in the backend). Connecting to the bare URL lands
// on the default namespace, which has no login and never receives an offer.
export const COURIER_NAMESPACE = '/couriers';

// Builds the address to connect to: the co-op's socket address (`socketUrl`) plus the
// courier namespace, without doubling slashes or the namespace.
export const courierSocketUrl = (baseUrl: string): string => {
  const trimmed = baseUrl.replace(/\/+$/, '');
  return trimmed.endsWith(COURIER_NAMESPACE)
    ? trimmed
    : `${trimmed}${COURIER_NAMESPACE}`;
};

// Opens the real socket. socket.io reconnects on its own after a network drop
// (its default), so nothing here schedules retries by hand.
export const createCourierSocket = (url: string, token: string): Socket =>
  io(courierSocketUrl(url), {
    transports: ['websocket'],
    // `auth` as a function is asked again on every connection attempt, so a
    // reconnect after the login was renewed (row 66) sends the current token,
    // not the one this socket was first opened with: the backend checks the
    // token on every handshake.
    auth: callback => {
      AsyncStorage.getItem('token')
        .then(current =>
          callback({ authorization: `Bearer ${current ?? token}` }),
        )
        .catch(() => callback({ authorization: `Bearer ${token}` }));
    },
  });

// Should the app hold a live connection? Only while logged in, and either not
// Offline or still carrying a job. A rider on Last call is switched to Offline
// by the server once they accept, and must still hear that job get canceled.
export const shouldBeConnected = (
  userStatus: UserStatus | undefined,
  activeJobCount: number,
): boolean => {
  if (userStatus === undefined) {
    return false;
  }
  return userStatus !== UserStatus.Offline || activeJobCount > 0;
};

export type LiveConnectionHandlers = {
  onStatus: (status: ConnectionStatus) => void;
  onOffer: () => void;
  onDeliveryStatusUpdated: () => void;
  // An offer ended on the server; null when the message named no delivery.
  // Optional (the `?`) so a caller that shows no offers can leave it out.
  onOfferEnded?: (deliveryId: string | null, offeredAt: string | null) => void;
  // A held job's ready time changed (spec 0023); the raw message, read by `parseJobReadyUpdate`.
  onJobReadyUpdated?: (message: unknown) => void;
  // A held job's notes or times changed (row 164); the raw message, read by `parseJobEdited`.
  onJobEdited?: (message: unknown) => void;
  // Dispatch finished a held job for the rider (spec 0055); the raw message, read by `parseJobFinished`.
  onJobFinishedByDispatch?: (message: unknown) => void;
  // Dispatch accepted an offer for the rider (row 368); the raw message, read by `parseJobAccepted`.
  onJobAcceptedByDispatch?: (message: unknown) => void;
  // Dispatch recorded what happened to cancelled food (spec 0081); the raw message, read by `parseFoodOutcomeRecorded`.
  onFoodOutcomeByDispatch?: (message: unknown) => void;
  // Dispatch answered a removal request (spec 0035); the raw message, read by `parseRemovalDecision`.
  onRemovalRequestDecided?: (message: unknown) => void;
  onSplitRequestDecided?: (message: unknown) => void;
  // Dispatch stopped or restarted (row 207); the raw message, read by `parseDispatchStopNotice`.
  onDispatchStopChanged?: (message: unknown) => void;
  // The server or an admin changed this rider's status (spec 0066): the app reads the rider again.
  onCourierStatusChanged?: () => void;
  // Chat (spec 0034, AC-8): a message in the rider's thread (the raw message, read by
  // `isFromDispatch`), or dispatch reading it.
  onChatMessage?: (message: unknown) => void;
  onChatReadByDispatch?: () => void;
  // Spec 0051: the server refused the connection and named why (its error's data.code), with its sentence.
  onRefusedWithCode?: (code: string, message: string | undefined) => void;
  // Spec 0117 (AC-9): the server closed the connection on purpose, as when this phone is signed out from another one.
  onClosedByServer?: () => void;
  // Runs on every (re)connect, so anything sent while the phone was away is
  // fetched again.
  onConnected: () => void;
};

// Owns at most one socket at a time. Plain class with no React in it, so the
// rules (one socket, close on logout, retry on foreground) can be tested alone.
export class LiveConnection {
  private socket: Socket | null = null;
  // The url and token the current socket was opened with.
  private openedWith: string | null = null;
  private status: ConnectionStatus = 'off';

  constructor(
    // Passed in rather than imported, so a test can hand in a fake socket.
    private readonly makeSocket: (url: string, token: string) => Socket,
    private readonly handlers: LiveConnectionHandlers,
  ) {}

  getStatus(): ConnectionStatus {
    return this.status;
  }

  // Connect with this url and token. Calling it again with the same values
  // keeps the existing socket; a new token (another login) replaces it.
  open(url: string, token: string): void {
    const key = `${url} ${token}`;
    if (this.socket && this.openedWith === key) {
      return;
    }
    this.close();

    const socket = this.makeSocket(url, token);
    this.socket = socket;
    this.openedWith = key;
    this.setStatus(socket.connected ? 'connected' : 'connecting');

    socket.on('connect', () => {
      this.setStatus('connected');
      this.handlers.onConnected();
    });
    // socket.io names why the connection ended. Only this reason means the server closed it; a lost signal has another
    // one, and socket.io reconnects after it by itself.
    socket.on('disconnect', (reason?: string) => {
      this.setStatus('disconnected');
      if (reason === 'io server disconnect') {
        this.handlers.onClosedByServer?.();
      }
    });
    // `socket.active` is false when socket.io has given up retrying (a refused
    // login); true while it is still retrying a dropped connection.
    socket.on(
      'connect_error',
      (error?: { message?: string; data?: { code?: unknown } }) => {
        this.setStatus(socket.active ? 'disconnected' : 'refused');
        const code = error?.data?.code;
        if (typeof code === 'string') {
          this.handlers.onRefusedWithCode?.(code, error?.message);
        }
      },
    );
    socket.on(OFFER_EVENT, () => this.handlers.onOffer());
    socket.on(DELIVERY_STATUS_UPDATED_EVENT, () =>
      this.handlers.onDeliveryStatusUpdated(),
    );
    socket.on(OFFER_ENDED_EVENT, (message: unknown) =>
      this.handlers.onOfferEnded?.(
        endedDeliveryId(message),
        endedOfferedAt(message),
      ),
    );
    socket.on(JOB_READY_UPDATED_EVENT, (message: unknown) =>
      this.handlers.onJobReadyUpdated?.(message),
    );
    socket.on(JOB_EDITED_EVENT, (message: unknown) =>
      this.handlers.onJobEdited?.(message),
    );
    socket.on(JOB_ACCEPTED_BY_DISPATCH_EVENT, (message: unknown) =>
      this.handlers.onJobAcceptedByDispatch?.(message),
    );
    socket.on(JOB_FINISHED_BY_DISPATCH_EVENT, (message: unknown) =>
      this.handlers.onJobFinishedByDispatch?.(message),
    );
    socket.on(FOOD_OUTCOME_BY_DISPATCH_EVENT, (message: unknown) =>
      this.handlers.onFoodOutcomeByDispatch?.(message),
    );
    socket.on(REMOVAL_REQUEST_DECIDED_EVENT, (message: unknown) =>
      this.handlers.onRemovalRequestDecided?.(message),
    );
    socket.on(SPLIT_REQUEST_DECIDED_EVENT, (message: unknown) =>
      this.handlers.onSplitRequestDecided?.(message),
    );
    socket.on(DISPATCH_STOP_CHANGED_EVENT, (message: unknown) =>
      this.handlers.onDispatchStopChanged?.(message),
    );
    socket.on(COURIER_STATUS_CHANGED_EVENT, () =>
      this.handlers.onCourierStatusChanged?.(),
    );
    socket.on(CHAT_MESSAGE_EVENT, (message: unknown) =>
      this.handlers.onChatMessage?.(message),
    );
    socket.on(CHAT_READ_BY_DISPATCH_EVENT, () =>
      this.handlers.onChatReadByDispatch?.(),
    );
  }

  // The app came back to the foreground. If the socket is down (for example
  // the server refused it, which socket.io does not retry), try again now.
  resume(): void {
    if (this.socket && !this.socket.connected) {
      this.setStatus('connecting');
      this.socket.connect();
    }
  }

  // Close the socket for good (logout, going Offline). Safe to call twice.
  close(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.openedWith = null;
    }
    this.setStatus('off');
  }

  private setStatus(status: ConnectionStatus): void {
    if (status !== this.status) {
      this.status = status;
      this.handlers.onStatus(status);
    }
  }
}
