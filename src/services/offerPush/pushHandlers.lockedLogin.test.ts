import { AppState, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { resetSessionStoreForTests } from '@app/services/sessionStore';
import { receiveJobFinished } from '@app/services/jobFinished/jobFinished';
import { receiveJobAccepted } from '@app/services/jobAccepted/jobAccepted';
import { receiveFoodOutcome } from '@app/services/foodOutcomeNotice/foodOutcomeNotice';
import { receiveDispatchStopNotice } from '@app/services/dispatchStopNotice/dispatchStopNotice';
import {
  showJobEditedNotice,
  showReadyNotice,
} from '@app/services/readyNotice/readyNotice';
import { receiveRemovalDecision } from '@app/services/removalNotice/removalNotice';
import { receiveSplitDecision } from '@app/services/splitNotice/splitNotice';
import { refreshJobsThenRider } from '@app/services/refreshRiderAndJobs';
import { alertNewCancelledJobs } from '@app/services/cancelledJobs/cancelledJobs';
import { alertNewTakenAway } from '@app/services/takenAwayJobs/takenAwayJobs';
import { noticeChatMessage } from '@app/services/chat/chatNotice';
import {
  REVIEW_ANSWERED_TYPE,
  receiveReviewAnswer,
} from '@app/services/reviewNotice';
import {
  COMPLAINT_NEEDS_REPLY_TYPE,
  receiveComplaintNeedsReply,
} from '@app/services/complaintNotice';
import { showOfferAlert } from './offerAlert';
import { onRemoteMessage } from './pushHandlers';

// Everything a push can set off is a pretend here: these tests only ask whether the handler went on or stopped.
jest.mock('@app/services/jobFinished/jobFinished', () => ({
  receiveJobFinished: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/services/jobAccepted/jobAccepted', () => ({
  receiveJobAccepted: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/services/foodOutcomeNotice/foodOutcomeNotice', () => ({
  receiveFoodOutcome: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/services/dispatchStopNotice/dispatchStopNotice', () => ({
  receiveDispatchStopNotice: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/services/readyNotice/readyNotice', () => ({
  showReadyNotice: jest.fn(() => Promise.resolve()),
  showJobEditedNotice: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/utilities/readySignals', () => ({
  parseJobReadyUpdate: jest.fn(() => ({ deliveryId: 'delivery-1' })),
}));
jest.mock('@app/utilities/jobEdits', () => ({
  parseJobEdited: jest.fn(() => ({ deliveryId: 'delivery-1' })),
}));
jest.mock('@app/services/jobEdits/jobEditMarks', () => ({
  markJobEdited: jest.fn(),
}));
jest.mock('@app/services/removalNotice/removalNotice', () => ({
  receiveRemovalDecision: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/services/splitNotice/splitNotice', () => ({
  receiveSplitDecision: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/services/refreshRiderAndJobs', () => ({
  refreshJobsThenRider: jest.fn(() => Promise.resolve()),
}));
jest.mock('@app/services/cancelledJobs/cancelledJobs', () => ({
  alertNewCancelledJobs: jest.fn(() => Promise.resolve([])),
}));
jest.mock('@app/services/takenAwayJobs/takenAwayJobs', () => ({
  alertNewTakenAway: jest.fn(() => Promise.resolve()),
  fetchTakenAwayJobs: jest.fn(() => Promise.resolve([])),
}));
jest.mock('@app/services/chat/chatNotice', () => ({
  noticeChatMessage: jest.fn(() => Promise.resolve()),
  openChatFromNotice: jest.fn(),
}));
jest.mock('@app/services/reviewNotice', () => ({
  ...jest.requireActual('@app/services/reviewNotice'),
  receiveReviewAnswer: jest.fn(() => Promise.resolve()),
  openReviewsFromNotice: jest.fn(),
}));
jest.mock('@app/services/complaintNotice', () => ({
  ...jest.requireActual('@app/services/complaintNotice'),
  receiveComplaintNeedsReply: jest.fn(() => Promise.resolve()),
  openComplaintsFromNotice: jest.fn(),
}));
jest.mock('@app/navigation/navigationRef', () => ({
  isHomeInFront: jest.fn(() => Promise.resolve(false)),
}));
jest.mock('@app/services/onlineService', () => ({
  onOnlineSignDismissed: jest.fn(),
}));
jest.mock('./offerAlert', () => ({
  cancelEndedOfferAlert: jest.fn(),
  cancelOfferAlert: jest.fn(),
  showOfferAlert: jest.fn(() => Promise.resolve()),
  ACCEPT_ACTION: 'accept',
  DECLINE_ACTION: 'decline',
}));
jest.mock('./answerOffer', () => ({
  answerOffer: jest.fn(),
}));

// Spec 0118 (AC-5): a push asks "is somebody signed in?" and gets its answer without the key, so an offer rings
// even when the login can't be unlocked. The lock is Kotlin; a pretend `NativeModules.SessionLock` stands in.

const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';
const LOCKED_LOGIN = `v1:${Buffer.from(
  JSON.stringify({ accessToken: ACCESS, refreshToken: REFRESH }),
  'utf8',
).toString('base64')}`;

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();

// A new offer each time: the list of answered and ended offers lives in memory for the whole file.
let offersMade = 0;
const newOffer = () => {
  offersMade += 1;
  return {
    type: 'NEW_DELIVERY_OFFER',
    deliveryId: `delivery-${offersMade}`,
    offeredAt: '2026-12-28T10:00:00.000Z',
    offerExpiresAt: '2026-12-28T10:01:00.000Z',
    serverNow: '2026-12-28T10:00:10.000Z',
    payTotal: '500',
    currencyCode: 'EUR',
    restaurantName: 'Gyros Express',
    dropoffArea: 'Center',
    distanceKm: '2.0',
    minutes: '10',
    insistent: '0',
  };
};

// Every kind of push that only a signed in phone acts on, and what it sets off.
const PUSHES: [string, () => Record<string, string>, jest.Mock][] = [
  ['a new offer', newOffer, showOfferAlert as jest.Mock],
  [
    'JOB_CANCELLED',
    () => ({ type: 'JOB_CANCELLED', deliveryId: 'delivery-1' }),
    alertNewCancelledJobs as jest.Mock,
  ],
  [
    'JOB_TAKEN_AWAY',
    () => ({ type: 'JOB_TAKEN_AWAY' }),
    alertNewTakenAway as jest.Mock,
  ],
  [
    'JOB_READY_UPDATED',
    () => ({ type: 'JOB_READY_UPDATED' }),
    showReadyNotice as jest.Mock,
  ],
  [
    'JOB_EDITED',
    () => ({ type: 'JOB_EDITED' }),
    showJobEditedNotice as jest.Mock,
  ],
  [
    'JOB_ACCEPTED_BY_DISPATCH',
    () => ({ type: 'JOB_ACCEPTED_BY_DISPATCH' }),
    receiveJobAccepted as jest.Mock,
  ],
  [
    'JOB_FINISHED_BY_DISPATCH',
    () => ({ type: 'JOB_FINISHED_BY_DISPATCH' }),
    receiveJobFinished as jest.Mock,
  ],
  [
    'FOOD_OUTCOME_BY_DISPATCH',
    () => ({ type: 'FOOD_OUTCOME_BY_DISPATCH' }),
    receiveFoodOutcome as jest.Mock,
  ],
  [
    'DISPATCH_STOP_CHANGED',
    () => ({ type: 'DISPATCH_STOP_CHANGED' }),
    receiveDispatchStopNotice as jest.Mock,
  ],
  [
    'COURIER_STATUS_CHANGED',
    () => ({ type: 'COURIER_STATUS_CHANGED' }),
    refreshJobsThenRider as jest.Mock,
  ],
  [
    'REMOVAL_REQUEST_DECIDED',
    () => ({ type: 'REMOVAL_REQUEST_DECIDED' }),
    receiveRemovalDecision as jest.Mock,
  ],
  [
    'SPLIT_REQUEST_DECIDED',
    () => ({ type: 'SPLIT_REQUEST_DECIDED' }),
    receiveSplitDecision as jest.Mock,
  ],
  [
    'CHAT_MESSAGE',
    () => ({ type: 'CHAT_MESSAGE' }),
    noticeChatMessage as jest.Mock,
  ],
  [
    'a review answer',
    () => ({ type: REVIEW_ANSWERED_TYPE }),
    receiveReviewAnswer as jest.Mock,
  ],
  [
    'a complaint that needs a reply',
    () => ({ type: COMPLAINT_NEEDS_REPLY_TYPE }),
    receiveComplaintNeedsReply as jest.Mock,
  ],
];

describe('push handlers ask "is somebody signed in?" without the key (spec 0118, AC-5)', () => {
  // The app closed or the phone locked: Android runs the handler in the background.
  const receive = (data: Record<string, string>) =>
    onRemoteMessage({ data } as any, 'background');

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    resetSessionStoreForTests();
    lock.mockReset().mockResolvedValue(LOCKED_LOGIN);
    // The phone can't unlock the login, whoever asks.
    unlock
      .mockReset()
      .mockRejectedValue(
        Object.assign(new Error('AEADBadTagException'), { code: 'BROKEN' }),
      );
    NativeModules.SessionLock = { lock, unlock };
    AppState.currentState = 'background';
    jest.clearAllMocks();
  });

  afterEach(() => {
    delete NativeModules.SessionLock;
  });

  it('the list covers the offer and every other kind of push', () => {
    expect(PUSHES).toHaveLength(15);
    expect(new Set(PUSHES.map(([, , effect]) => effect)).size).toBe(15);
  });

  describe.each(PUSHES)('%s', (_name, data, effect) => {
    it('acts with a locked login the phone can not unlock, and never asks for the key', async () => {
      await AsyncStorage.setItem('session', LOCKED_LOGIN);
      jest.clearAllMocks();

      await receive(data());

      expect(effect).toHaveBeenCalledTimes(1);
      expect(unlock).not.toHaveBeenCalled();
      expect(lock).not.toHaveBeenCalled();
    });

    it('acts with the readable login of an app just updated, without locking it', async () => {
      await AsyncStorage.multiSet([
        ['token', ACCESS],
        ['refreshToken', REFRESH],
      ]);
      jest.clearAllMocks();

      await receive(data());

      expect(effect).toHaveBeenCalledTimes(1);
      expect(unlock).not.toHaveBeenCalled();
      expect(lock).not.toHaveBeenCalled();
    });

    it('does nothing when nobody is signed in', async () => {
      await receive(data());

      expect(effect).not.toHaveBeenCalled();
    });

    it('does nothing when only empty texts are stored (a login that was moved or removed)', async () => {
      await AsyncStorage.multiSet([
        ['session', ''],
        ['token', ''],
        ['refreshToken', REFRESH],
      ]);

      await receive(data());

      expect(effect).not.toHaveBeenCalled();
    });

    it('does nothing when storage itself fails', async () => {
      await AsyncStorage.setItem('session', LOCKED_LOGIN);
      // The first read of storage in a handler is the question "is somebody signed in?".
      (AsyncStorage.multiGet as jest.Mock).mockImplementationOnce(() =>
        Promise.reject(new Error('database is locked')),
      );

      await receive(data()).catch(() => undefined);

      expect(effect).not.toHaveBeenCalled();
    });
  });

  it('an offer rings full screen with a login that can not be unlocked', async () => {
    await AsyncStorage.setItem('session', LOCKED_LOGIN);
    const offer = newOffer();

    await receive(offer);

    expect(showOfferAlert).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryId: offer.deliveryId }),
      expect.any(Number),
      'full-screen',
    );
    expect(unlock).not.toHaveBeenCalled();
  });
});
