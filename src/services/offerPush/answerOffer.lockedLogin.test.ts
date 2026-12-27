import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import notifee from '@notifee/react-native';
import '@app/localization/i18n';
import * as dialog from '@app/services/dialog';
import { resetSessionStoreForTests } from '@app/services/sessionStore';
import { apiUrl } from '@app/utilities/config';
import { answerOffer } from './answerOffer';
import {
  clearDeclineFailed,
  isDeclineFailed,
  isOfferAnswered,
  offerKeyOf,
} from './answeredOffers';

// The alert's own HTTP client: `axios.create` hands back this pretend one, and the tests decide what `post` answers.
jest.mock('axios', () => {
  const pretendClient: any = {
    interceptors: {
      request: { use: jest.fn() },
      response: { use: jest.fn() },
    },
    defaults: { headers: { common: {} } },
    post: jest.fn(),
  };
  return {
    create: jest.fn(() => pretendClient),
    post: jest.fn(),
    isAxiosError: jest.fn(() => true),
  };
});
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Spec 0118 (AC-4, AC-6, AC-7): an answer from the alert, which Android may run with no screen on a locked phone,
// when the login is stored locked. The lock is Kotlin, so a pretend `NativeModules.SessionLock` stands in for it.

// Tokens that look like real ones, so searching the log for them means something.
const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';

const lockedTextOf = (text: string) =>
  `v1:${Buffer.from(text, 'utf8').toString('base64')}`;
const unlockedTextOf = (locked: string) =>
  Buffer.from(locked.slice(3), 'base64').toString('utf8');
const LOCKED_LOGIN = lockedTextOf(
  JSON.stringify({ accessToken: ACCESS, refreshToken: REFRESH }),
);
// The Kotlin module refuses with a code and the name of what went wrong.
const broken = () =>
  Object.assign(new Error('AEADBadTagException'), { code: 'BROKEN' });
const noAnswer = () =>
  Object.assign(new Error('KeyStoreException'), { code: 'NO_ANSWER' });

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();

const settle = () => new Promise(resolve => setImmediate(resolve));

const NOTICE = 'Could not send your answer. Open the app to try again.';

describe('answerOffer with a locked login (spec 0118)', () => {
  let post: jest.Mock;
  let logged: jest.SpyInstance;
  let showDialog: jest.SpyInstance;
  // A new offer for each test: the list of answered offers lives in memory for the whole file.
  let offersMade = 0;
  let offer: { deliveryId: string; offeredAt: string };
  let key: string;

  const storedLogin = async () => ({
    session: (await AsyncStorage.getItem('session')) || null,
    token: (await AsyncStorage.getItem('token')) || null,
    refreshToken: (await AsyncStorage.getItem('refreshToken')) || null,
  });
  // Every key a call removed from storage since the mocks were last cleared.
  const removedKeys = () => [
    ...(AsyncStorage.multiRemove as jest.Mock).mock.calls.flatMap(
      call => call[0],
    ),
    ...(AsyncStorage.removeItem as jest.Mock).mock.calls.map(call => call[0]),
  ];
  const failureNotices = () =>
    (notifee.displayNotification as jest.Mock).mock.calls
      .map(call => call[0])
      .filter(notice => notice.title === NOTICE);
  const expectNoSecretLogged = () => {
    const text = logged.mock.calls
      .flat()
      .map(part => `${String(part)} ${JSON.stringify(part) ?? ''}`)
      .join('\n');
    for (const secret of [ACCESS, REFRESH, LOCKED_LOGIN]) {
      expect(text).not.toContain(secret);
      expect(text).not.toContain(secret.slice(-20));
    }
  };

  beforeEach(async () => {
    offersMade += 1;
    offer = {
      deliveryId: `delivery-${offersMade}`,
      offeredAt: '2026-12-28T10:00:00.000Z',
    };
    key = offerKeyOf(offer.deliveryId, offer.offeredAt);
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await clearDeclineFailed();
    lock.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlock
      .mockReset()
      .mockImplementation(async locked => unlockedTextOf(locked));
    NativeModules.SessionLock = { lock, unlock };
    // The phone as Android finds it when it wakes the app for a button press: a locked login stored, nothing in
    // memory.
    await AsyncStorage.setItem('session', LOCKED_LOGIN);
    resetSessionStoreForTests();
    jest.clearAllMocks();

    post = (mockedAxios.create() as any).post;
    post.mockReset().mockResolvedValue({ status: 200, data: {} });
    mockedAxios.create.mockClear();
    logged = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    showDialog = jest.spyOn(dialog, 'showDialog');
  });

  afterEach(() => {
    logged.mockRestore();
    showDialog.mockRestore();
    delete NativeModules.SessionLock;
  });

  describe('a login that unlocks (AC-6)', () => {
    it('Accept is sent with the unlocked token, to the co-op address', async () => {
      await expect(answerOffer(offer, 'accept')).resolves.toBe('sent');

      expect(unlock).toHaveBeenCalledWith(LOCKED_LOGIN);
      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: apiUrl,
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${ACCESS}`,
          },
        }),
      );
      expect(post.mock.calls.map(call => call[0])).toEqual([
        `deliveries/${offer.deliveryId}/accept`,
        `deliveries/${offer.deliveryId}/mark-as-dispatched`,
      ]);
      expect(failureNotices()).toEqual([]);
    });

    it('Decline is sent the same way', async () => {
      await expect(answerOffer(offer, 'decline')).resolves.toBe('sent');

      expect(post.mock.calls.map(call => call[0])).toEqual([
        `deliveries/${offer.deliveryId}/reject`,
      ]);
      expect(isDeclineFailed(key)).toBe(false);
    });
  });

  describe("the alert's button starts an app that was just updated (AC-4)", () => {
    it('the answer goes out with the readable token before the lock has answered, and the login is locked after', async () => {
      await AsyncStorage.multiSet([
        ['session', ''],
        ['token', ACCESS],
        ['refreshToken', REFRESH],
      ]);
      let finishLocking: (locked: string) => void = () => {};
      lock.mockReturnValue(
        new Promise<string>(resolve => {
          finishLocking = resolve;
        }),
      );

      // The lock is still busy and the answer does not wait for it.
      await expect(answerOffer(offer, 'accept')).resolves.toBe('sent');
      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Bearer ${ACCESS}`,
          }),
        }),
      );

      finishLocking(LOCKED_LOGIN);
      await settle();
      expect(await storedLogin()).toEqual({
        session: LOCKED_LOGIN,
        token: null,
        refreshToken: null,
      });
    });
  });

  describe.each([
    ['broken', broken],
    ['giving no answer', noAnswer],
  ])('a login that can not be unlocked: %s (AC-7)', (_name, failure) => {
    beforeEach(() => {
      unlock.mockRejectedValue(failure());
    });

    it('Accept: the rider gets the notice, nothing is sent, and the offer can be answered again', async () => {
      await expect(answerOffer(offer, 'accept')).resolves.toBe('failed');

      expect(failureNotices()).toHaveLength(1);
      expect(failureNotices()[0]).toEqual(
        expect.objectContaining({ id: `offer-notice-${offer.deliveryId}` }),
      );
      expect(post).not.toHaveBeenCalled();
      expect(mockedAxios.create).not.toHaveBeenCalled();
      // Not marked as answered, in memory or in storage, so the app still offers it.
      expect(isOfferAnswered(key)).toBe(false);
      await settle();
      const storedAnswered = await AsyncStorage.getItem('answered_offer_ids');
      expect(storedAnswered ? JSON.parse(storedAnswered) : []).not.toContain(
        key,
      );
      expect(isDeclineFailed(key)).toBe(false);
    });

    it('Decline: the notice, and the Decline is remembered as failed, in memory and in storage', async () => {
      await expect(answerOffer(offer, 'decline')).resolves.toBe('failed');

      expect(failureNotices()).toHaveLength(1);
      expect(post).not.toHaveBeenCalled();
      expect(isOfferAnswered(key)).toBe(false);
      expect(isDeclineFailed(key)).toBe(true);
      await settle();
      const storedMarks = await AsyncStorage.getItem(
        'decline_failed_offer_ids',
      );
      expect(JSON.parse(storedMarks!)).toContain(key);
    });

    it('nothing is deleted in the background: the stored login is unchanged and no session end is said', async () => {
      await answerOffer(offer, 'decline');
      await settle();

      expect(await storedLogin()).toEqual({
        session: LOCKED_LOGIN,
        token: null,
        refreshToken: null,
      });
      // The upgrade gate drops the old address keys of the app's first start (spec 0039), and nothing else goes.
      const gateKeys = ['BASE_URL', 'SOCKET_BASE_URL', 'selected_org_key'];
      expect(removedKeys().filter(name => !gateKeys.includes(name))).toEqual(
        [],
      );
      expect(AsyncStorage.clear).not.toHaveBeenCalled();
      // The login keys were not written either.
      const writtenKeys = [
        ...(AsyncStorage.multiSet as jest.Mock).mock.calls.flatMap(call =>
          call[0].map((pair: [string, string]) => pair[0]),
        ),
        ...(AsyncStorage.setItem as jest.Mock).mock.calls.map(call => call[0]),
      ];
      expect(writtenKeys).not.toContain('session');
      expect(writtenKeys).not.toContain('token');
      expect(writtenKeys).not.toContain('refreshToken');
      expect(showDialog).not.toHaveBeenCalled();
    });

    it('once the phone can unlock again, the same offer is answered', async () => {
      await expect(answerOffer(offer, 'accept')).resolves.toBe('failed');
      unlock.mockImplementation(async locked => unlockedTextOf(locked));

      await expect(answerOffer(offer, 'accept')).resolves.toBe('sent');

      expect(post.mock.calls.map(call => call[0])).toEqual([
        `deliveries/${offer.deliveryId}/accept`,
        `deliveries/${offer.deliveryId}/mark-as-dispatched`,
      ]);
      expect(isOfferAnswered(key)).toBe(true);
    });

    it('no log line holds a token or the locked text (AC-14)', async () => {
      await answerOffer(offer, 'accept');
      await answerOffer(offer, 'decline');

      expect(logged).toHaveBeenCalled();
      expectNoSecretLogged();
    });
  });

  it('with nobody signed in, the answer fails with no notice, as before', async () => {
    await AsyncStorage.clear();
    resetSessionStoreForTests();

    await expect(answerOffer(offer, 'decline')).resolves.toBe('failed');

    expect(failureNotices()).toEqual([]);
    expect(post).not.toHaveBeenCalled();
    expect(unlock).not.toHaveBeenCalled();
  });
});
