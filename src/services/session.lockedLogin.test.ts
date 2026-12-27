import { NativeModules } from 'react-native';
import axios, {
  AxiosError,
  AxiosHeaders,
  InternalAxiosRequestConfig,
} from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StackActions } from '@react-navigation/native';
import i18n from '@app/localization/i18n';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import * as dialog from './dialog';
import {
  addJobSteps,
  getOutboxItems,
  resetOutboxForTests,
  waitingCount,
} from './jobStepOutbox';
import {
  clearDeclineFailed,
  isDeclineFailed,
  markDeclineFailed,
  offerKeyOf,
} from './offerPush/answeredOffers';
import { queryClient } from './queryClient';
import * as queryPersistence from './queryPersistence';
import {
  endExpiredSession,
  markLoggingOut,
  onResponseError,
  refreshSession,
  saveSession,
} from './session';
import {
  clearSession,
  hasSession,
  isLoginUnanswered,
  readSession,
  resetSessionStoreForTests,
  subscribeLoginUnanswered,
} from './sessionStore';
import { QueryKeys } from '@app/utilities/queryKeys';

// Only the renewal goes through `axios.post`; the tests decide what the server answers to it.
jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return { ...actual, post: jest.fn() };
});
jest.mock('./offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0118: what `session.ts` does with a login that is stored locked, and with one the phone can't unlock.
// The lock is Kotlin, so a pretend `NativeModules.SessionLock` stands in for it.

// Tokens that look like real ones, so searching storage and the log for them means something.
const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';
const NEW_ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjozfQ.renewed-access-RXZlRnJhbms';
const NEW_REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjo0fQ.renewed-refresh-R3JhY2VIZWlkaQ';

const lockedTextOf = (text: string) =>
  `v1:${Buffer.from(text, 'utf8').toString('base64')}`;
const unlockedTextOf = (locked: string) =>
  Buffer.from(locked.slice(3), 'base64').toString('utf8');
const lockedLogin = (accessToken: string, refreshToken: string | null) =>
  lockedTextOf(JSON.stringify({ accessToken, refreshToken }));
// The Kotlin module refuses with a code and the name of what went wrong.
const refusal = (code: 'BROKEN' | 'NO_ANSWER' | 'LOCK_FAILED', name: string) =>
  Object.assign(new Error(name), { code });

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();

const settle = () => new Promise(resolve => setImmediate(resolve));

describe('session with a locked login (spec 0118)', () => {
  let mockHttp: any;
  let showDialog: jest.SpyInstance;
  let logged: jest.SpyInstance;
  let toLogIn: jest.SpyInstance;
  const renewal = axios.post as jest.Mock;

  // The dialogs asked for, as title and body.
  const said = () =>
    showDialog.mock.calls.map(([{ title, body }]) => ({ title, body }));
  // The rider presses OK on the newest dialog.
  const pressOk = () => {
    const [newest] = showDialog.mock.calls[showDialog.mock.calls.length - 1];
    newest.buttons[0].onPress();
  };
  const storedLogin = async () => ({
    session: (await AsyncStorage.getItem('session')) || null,
    token: (await AsyncStorage.getItem('token')) || null,
    refreshToken: (await AsyncStorage.getItem('refreshToken')) || null,
  });
  const everythingStored = async () => {
    const pairs = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    return pairs.map(([, value]) => value ?? '').join('\n');
  };
  const everythingLogged = () =>
    logged.mock.calls
      .flat()
      .map(part => `${String(part)} ${JSON.stringify(part) ?? ''}`)
      .join('\n');
  const expectNoSecretLogged = () => {
    const text = everythingLogged();
    for (const secret of [
      ACCESS,
      REFRESH,
      NEW_ACCESS,
      NEW_REFRESH,
      lockedLogin(ACCESS, REFRESH),
    ]) {
      expect(text).not.toContain(secret);
      expect(text).not.toContain(secret.slice(-20));
    }
  };
  // A request the server refused with 401, sent with the given token.
  const refusedRequest = (token = ACCESS): AxiosError => {
    const error = new Error('Request failed with status code 401') as any;
    error.config = {
      url: 'deliveries',
      headers: new AxiosHeaders({ Authorization: `Bearer ${token}` }),
    } as InternalAxiosRequestConfig;
    error.response = { status: 401, data: {} };
    return error;
  };
  const renewedAnswer = () => ({
    data: {
      result: {
        session: { accessToken: NEW_ACCESS, refreshToken: NEW_REFRESH },
      },
    },
  });
  // The phone as a new start of the app finds it: this locked text stored, nothing in memory.
  const startWithLockedLogin = async (
    refreshToken: string | null = REFRESH,
  ) => {
    await AsyncStorage.setItem('session', lockedLogin(ACCESS, refreshToken));
    resetSessionStoreForTests();
  };
  const twoJobSteps = () =>
    addJobSteps([
      {
        courierId: 'courier-1',
        deliveryId: 'delivery-1',
        step: 'picked_up',
        tappedAt: 1_800_000_000_000,
        restaurantName: 'Volos Test Kitchen',
      },
      {
        courierId: 'courier-1',
        deliveryId: 'delivery-1',
        step: 'delivered',
        tappedAt: 1_800_000_060_000,
        restaurantName: 'Volos Test Kitchen',
      },
    ]);

  beforeEach(async () => {
    jest.clearAllMocks();
    renewal.mockReset();
    dialog.clearDialogs();
    resetOutboxForTests();
    await AsyncStorage.clear();
    lock.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlock
      .mockReset()
      .mockImplementation(async locked => unlockedTextOf(locked));
    NativeModules.SessionLock = { lock, unlock };
    // A login, so what an earlier test was told does not silence this one. Then the phone is emptied again.
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await AsyncStorage.clear();
    resetSessionStoreForTests();
    await clearDeclineFailed();
    jest.clearAllMocks();

    mockHttp = jest.fn().mockResolvedValue({ status: 200, data: 'retried' });
    mockHttp.defaults = {
      baseURL: 'http://localhost:3000/api/courier/v1/',
      headers: {
        common: { Authorization: `Bearer ${ACCESS}` } as Record<
          string,
          string | undefined
        >,
      },
    };
    showDialog = jest.spyOn(dialog, 'showDialog');
    logged = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest
      .spyOn(queryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
    // The app is on its first screen, where a login that can't be unlocked is found.
    jest.spyOn(navigationRef, 'isReady').mockReturnValue(true);
    jest.spyOn(navigationRef, 'getCurrentRoute').mockReturnValue({
      name: RootScreen.Loading,
      key: 'loading-key',
    });
    toLogIn = jest
      .spyOn(navigationRef, 'dispatch')
      .mockImplementation(() => {});
  });

  afterEach(async () => {
    dialog.clearDialogs();
    jest.restoreAllMocks();
    delete NativeModules.SessionLock;
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
  });

  describe('a sign in and a renewal (AC-1, AC-13)', () => {
    it('saveSession stores the login locked: no readable token is in storage', async () => {
      await saveSession(ACCESS, REFRESH, mockHttp);

      expect((await storedLogin()).session).toBe(lockedLogin(ACCESS, REFRESH));
      const all = await everythingStored();
      expect(all).not.toContain(ACCESS);
      expect(all).not.toContain(REFRESH);
      expect(mockHttp.defaults.headers.common.Authorization).toBe(
        `Bearer ${ACCESS}`,
      );
    });

    it('a renewal after a new start unlocks the refresh token, sends it, and stores the new pair locked', async () => {
      await startWithLockedLogin();
      renewal.mockResolvedValueOnce(renewedAnswer());

      await expect(refreshSession(mockHttp)).resolves.toBe(NEW_ACCESS);

      expect(renewal).toHaveBeenCalledTimes(1);
      expect(renewal).toHaveBeenCalledWith(
        'http://localhost:3000/api/courier/v1/auth/refresh-tokens',
        undefined,
        { headers: { 'x-refresh-token': REFRESH }, timeout: 10000 },
      );
      expect((await storedLogin()).session).toBe(
        lockedLogin(NEW_ACCESS, NEW_REFRESH),
      );
      const all = await everythingStored();
      for (const token of [ACCESS, REFRESH, NEW_ACCESS, NEW_REFRESH]) {
        expect(all).not.toContain(token);
      }
    });

    it('a refused request is renewed and sent again with the new token, as before', async () => {
      await startWithLockedLogin();
      renewal.mockResolvedValueOnce(renewedAnswer());

      await expect(
        onResponseError(mockHttp)(refusedRequest()),
      ).resolves.toEqual({ status: 200, data: 'retried' });

      expect(mockHttp.mock.calls[0][0].headers.Authorization).toBe(
        `Bearer ${NEW_ACCESS}`,
      );
      expect(showDialog).not.toHaveBeenCalled();
    });

    it('a locked login with no refresh token ends as before: "No refresh token saved", and the session ends', async () => {
      await startWithLockedLogin(null);

      await expect(refreshSession(mockHttp)).rejects.toThrow(
        'No refresh token saved',
      );
      expect(renewal).not.toHaveBeenCalled();

      const request = refusedRequest();
      await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);
      expect(said()).toEqual([
        {
          title: 'Please log in again',
          body: 'Your login has expired, so the app logged you out. Log in again to get orders.',
        },
      ]);
      expect(await hasSession()).toBe(false);
    });
  });

  describe('a renewal that meets a login the phone can not unlock (AC-7: nothing is deleted in the background)', () => {
    it.each([
      ['broken', () => refusal('BROKEN', 'AEADBadTagException')],
      ['no answer', () => refusal('NO_ANSWER', 'KeyStoreException')],
    ])(
      '%s: the renewal fails, nothing is sent, nothing is cleared and nothing is said',
      async (_name, failure) => {
        await startWithLockedLogin();
        await twoJobSteps();
        const declined = offerKeyOf('delivery-9', '2026-12-28T10:00:00.000Z');
        markDeclineFailed(declined);
        unlock.mockRejectedValue(failure());
        jest.clearAllMocks();

        await expect(refreshSession(mockHttp)).rejects.toThrow();
        const request = refusedRequest();
        await expect(onResponseError(mockHttp)(request)).rejects.toBe(request);

        expect(renewal).not.toHaveBeenCalled();
        expect(mockHttp).not.toHaveBeenCalled();
        expect(showDialog).not.toHaveBeenCalled();
        expect(toLogIn).not.toHaveBeenCalled();
        // The stored login is exactly as it was, and no call removed anything.
        expect(await storedLogin()).toEqual({
          session: lockedLogin(ACCESS, REFRESH),
          token: null,
          refreshToken: null,
        });
        expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
        expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
        expect(AsyncStorage.clear).not.toHaveBeenCalled();
        expect(mockHttp.defaults.headers.common.Authorization).toBe(
          `Bearer ${ACCESS}`,
        );
        expect(await waitingCount('courier-1')).toBe(2);
        expect(isDeclineFailed(declined)).toBe(true);
        expectNoSecretLogged();
      },
    );

    it('once the phone answers again, the next renewal works', async () => {
      await startWithLockedLogin();
      unlock.mockRejectedValueOnce(refusal('BROKEN', 'AEADBadTagException'));
      await expect(refreshSession(mockHttp)).rejects.toThrow();

      renewal.mockResolvedValueOnce(renewedAnswer());
      await expect(refreshSession(mockHttp)).resolves.toBe(NEW_ACCESS);
    });
  });

  describe('the first screen gives up on a login that can not be unlocked (AC-8)', () => {
    const unreadable = { kind: 'unreadable' as const, message: null };

    it('forgets the login, opens Log in and says "Please log in again", "Log in again to get orders."', async () => {
      await startWithLockedLogin();

      await endExpiredSession(mockHttp, unreadable);

      expect(await storedLogin()).toEqual({
        session: null,
        token: null,
        refreshToken: null,
      });
      expect(await readSession()).toEqual({ state: 'none' });
      expect(mockHttp.defaults.headers.common.Authorization).toBeUndefined();
      expect(toLogIn).toHaveBeenCalledWith(
        StackActions.replace(RootScreen.Auth),
      );
      expect(said()).toEqual([
        { title: 'Please log in again', body: 'Log in again to get orders.' },
      ]);
    });

    it('says it in Greek', async () => {
      await i18n.changeLanguage('el');
      await startWithLockedLogin();

      await endExpiredSession(mockHttp, unreadable);

      expect(said()).toEqual([
        {
          title: 'Συνδεθείτε ξανά',
          body: 'Συνδεθείτε ξανά για να λαμβάνετε παραγγελίες.',
        },
      ]);
    });

    it('does not say the words of an expired login or of a changed password', async () => {
      await startWithLockedLogin();

      await endExpiredSession(mockHttp, unreadable);

      const words = said()
        .map(({ title, body }) => `${title} ${body}`)
        .join(' ');
      expect(words).not.toContain('expired');
      expect(words).not.toContain(i18n.t('translations:session_ended_body'));
      expect(words).not.toContain(
        i18n.t('translations:session_credentials_body'),
      );
    });

    it('says it once: after the rider pressed OK, a second end tells nothing more', async () => {
      await startWithLockedLogin();

      await endExpiredSession(mockHttp, unreadable);
      pressOk();
      await endExpiredSession(mockHttp, unreadable);

      expect(said()).toHaveLength(1);
    });

    it('the job steps waiting to be sent stay on the phone (spec 0009)', async () => {
      await startWithLockedLogin();
      await twoJobSteps();

      await endExpiredSession(mockHttp, unreadable);

      expect(await waitingCount('courier-1')).toBe(2);
      expect(getOutboxItems().map(item => [item.step, item.state])).toEqual([
        ['picked_up', 'waiting'],
        ['delivered', 'waiting'],
      ]);
      // Also in what the phone stores, so they are there at the next login.
      resetOutboxForTests();
      expect(await waitingCount('courier-1')).toBe(2);
    });

    it('the marks of failed Declines stay, in memory and in storage, so auto accept never takes those offers', async () => {
      await startWithLockedLogin();
      const declined = offerKeyOf('delivery-9', '2026-12-28T10:00:00.000Z');
      markDeclineFailed(declined);
      await settle();
      const storedMarks = await AsyncStorage.getItem(
        'decline_failed_offer_ids',
      );
      expect(storedMarks).toContain(declined);

      await endExpiredSession(mockHttp, unreadable);

      expect(isDeclineFailed(declined)).toBe(true);
      expect(await AsyncStorage.getItem('decline_failed_offer_ids')).toBe(
        storedMarks,
      );
    });

    it('any other end of a session still clears those marks, as before', async () => {
      await startWithLockedLogin();
      const declined = offerKeyOf('delivery-9', '2026-12-28T10:00:00.000Z');
      markDeclineFailed(declined);

      await endExpiredSession(mockHttp, {
        kind: 'credentials',
        message: null,
      });

      expect(isDeclineFailed(declined)).toBe(false);
    });

    it('reaches Log in and speaks even when removing the login itself fails, and keeps the marks and the steps', async () => {
      await startWithLockedLogin();
      await twoJobSteps();
      const declined = offerKeyOf('delivery-9', '2026-12-28T10:00:00.000Z');
      markDeclineFailed(declined);
      (AsyncStorage.multiRemove as jest.Mock).mockImplementationOnce(() =>
        Promise.reject(new Error('database is locked')),
      );

      await expect(
        endExpiredSession(mockHttp, unreadable),
      ).resolves.toBeUndefined();

      expect(toLogIn).toHaveBeenCalledWith(
        StackActions.replace(RootScreen.Auth),
      );
      expect(said()).toEqual([
        { title: 'Please log in again', body: 'Log in again to get orders.' },
      ]);
      expect(isDeclineFailed(declined)).toBe(true);
      expect(await waitingCount('courier-1')).toBe(2);
      // The failure is logged as text only.
      expect(everythingLogged()).toContain('database is locked');
      expectNoSecretLogged();
    });

    it('reaches Log in and speaks even when a later clean up step throws', async () => {
      await startWithLockedLogin();
      await twoJobSteps();
      const declined = offerKeyOf('delivery-9', '2026-12-28T10:00:00.000Z');
      markDeclineFailed(declined);
      jest
        .spyOn(queryPersistence, 'clearSavedQueries')
        .mockRejectedValueOnce(new Error('could not clear the saved jobs'));

      await expect(
        endExpiredSession(mockHttp, unreadable),
      ).resolves.toBeUndefined();

      expect(toLogIn).toHaveBeenCalledWith(
        StackActions.replace(RootScreen.Auth),
      );
      expect(said()).toEqual([
        { title: 'Please log in again', body: 'Log in again to get orders.' },
      ]);
      // The login went before the step that failed.
      expect(await hasSession()).toBe(false);
      expect(isDeclineFailed(declined)).toBe(true);
      expect(await waitingCount('courier-1')).toBe(2);
      expectNoSecretLogged();
    });

    it('an unanswered login: the "no answer" mark goes off only once the saved rider is gone, so the map is never drawn meanwhile (review, finding 4)', async () => {
      await startWithLockedLogin();
      // The rider's details from the last 24 hours are in the app's cache, and this time it is really emptied.
      (queryClient.resetQueries as jest.Mock).mockRestore();
      queryClient.setQueryData([QueryKeys.user], { id: 'courier-1' });
      unlock.mockRejectedValue(refusal('NO_ANSWER', 'KeyStoreException'));
      await readSession();
      expect(isLoginUnanswered()).toBe(true);
      // The router draws the map when the mark is off and a rider is known. Noted at every change of the mark.
      const mapWouldShow: boolean[] = [];
      const stopListening = subscribeLoginUnanswered(() =>
        mapWouldShow.push(
          !isLoginUnanswered() &&
            queryClient.getQueryData([QueryKeys.user]) !== undefined,
        ),
      );

      await endExpiredSession(mockHttp, unreadable);
      stopListening();

      expect(isLoginUnanswered()).toBe(false);
      expect(mapWouldShow).toEqual([false]);
      expect(queryClient.getQueryData([QueryKeys.user])).toBeUndefined();
    });

    it('a new sign in after it works and is said again the next time (AC-9)', async () => {
      await startWithLockedLogin();
      await endExpiredSession(mockHttp, unreadable);
      pressOk();

      await saveSession(NEW_ACCESS, NEW_REFRESH, mockHttp);
      resetSessionStoreForTests();

      expect(await readSession()).toEqual({
        state: 'signedIn',
        accessToken: NEW_ACCESS,
        refreshToken: NEW_REFRESH,
      });
      await endExpiredSession(mockHttp, unreadable);
      expect(said()).toHaveLength(2);
    });
  });

  describe('log out while a renewal is under way (AC-12)', () => {
    it('a log out while the renewed login is being locked ends signed out', async () => {
      await startWithLockedLogin();
      renewal.mockResolvedValueOnce(renewedAnswer());
      let finishLocking: (locked: string) => void = () => {};
      lock.mockReturnValueOnce(
        new Promise<string>(resolve => {
          finishLocking = resolve;
        }),
      );

      const renewing = refreshSession(mockHttp);
      await settle();
      // The server has answered and the new pair is waiting for the lock.
      expect(lock).toHaveBeenCalledTimes(1);
      const leaving = clearSession();
      finishLocking(lockedLogin(NEW_ACCESS, NEW_REFRESH));
      await Promise.all([renewing.catch(() => undefined), leaving]);

      expect(await storedLogin()).toEqual({
        session: null,
        token: null,
        refreshToken: null,
      });
      expect(await readSession()).toEqual({ state: 'none' });
      expect(await hasSession()).toBe(false);
    });

    it('a log out while the server is still answering the renewal ends signed out', async () => {
      await startWithLockedLogin();
      let answer: (value: unknown) => void = () => {};
      renewal.mockReturnValueOnce(
        new Promise(resolve => {
          answer = resolve;
        }),
      );

      const renewing = refreshSession(mockHttp);
      await settle();
      markLoggingOut();
      await clearSession();
      answer(renewedAnswer());

      await expect(renewing).rejects.toThrow();
      expect(await storedLogin()).toEqual({
        session: null,
        token: null,
        refreshToken: null,
      });
      expect(await readSession()).toEqual({ state: 'none' });
    });
  });
});
