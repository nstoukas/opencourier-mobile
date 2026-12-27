import React from 'react';
import { ActivityIndicator, NativeModules } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StackActions } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import { client } from '@app/services/Client';
import * as dialog from '@app/services/dialog';
import {
  addJobSteps,
  resetOutboxForTests,
  waitingCount,
} from '@app/services/jobStepOutbox';
import {
  clearDeclineFailed,
  isDeclineFailed,
  markDeclineFailed,
  offerKeyOf,
} from '@app/services/offerPush/answeredOffers';
import { queryClient as appQueryClient } from '@app/services/queryClient';
import * as queryPersistence from '@app/services/queryPersistence';
import { services } from '@app/services/service';
import { saveSession } from '@app/services/session';
import {
  hasSession,
  isLoginUnanswered,
  readSession,
  resetSessionStoreForTests,
} from '@app/services/sessionStore';
import { LoadingScreen } from './Loading';

jest.mock('@app/services/offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));

// Spec 0118 (AC-8, AC-16): what the first screen does with a saved login that is locked, broken, or that the phone
// gives no answer for. The lock is Kotlin, so a pretend `NativeModules.SessionLock` stands in for it.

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

const GENERAL_FAILURE = 'Something went wrong. Try again in a minute.';
const LOG_IN_AGAIN = {
  title: 'Please log in again',
  body: 'Log in again to get orders.',
};

describe('LoadingScreen with a saved login (spec 0118)', () => {
  const navigation: any = { dispatch: jest.fn() };
  let queryClient: QueryClient;
  let getUser: jest.SpyInstance;
  let showDialog: jest.SpyInstance;
  let logged: jest.SpyInstance;
  let toLogIn: jest.SpyInstance;

  const draw = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <LoadingScreen navigation={navigation} route={{} as any} />
      </QueryClientProvider>,
    );
  const spinner = () => screen.UNSAFE_queryByType(ActivityIndicator);
  const failureWords = () =>
    screen.queryByTestId('auth-failure')?.props.accessibilityLabel;
  const said = () =>
    showDialog.mock.calls.map(([{ title, body }]) => ({ title, body }));
  const storedSession = () => AsyncStorage.getItem('session');
  const expectNothingRemoved = async () => {
    expect(await storedSession()).toBe(LOCKED_LOGIN);
    expect(AsyncStorage.multiRemove).not.toHaveBeenCalled();
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
    expect(AsyncStorage.clear).not.toHaveBeenCalled();
  };
  const expectWentToLogIn = () =>
    waitFor(() =>
      expect(toLogIn).toHaveBeenCalledWith(
        StackActions.replace(RootScreen.Auth),
      ),
    );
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
  const declined = offerKeyOf('delivery-9', '2026-12-28T10:00:00.000Z');
  // What must outlive a login the phone can't unlock: a job step waiting to be sent, and a failed Decline's mark.
  const leaveWorkOnThePhone = async () => {
    await addJobSteps([
      {
        courierId: 'courier-1',
        deliveryId: 'delivery-1',
        step: 'delivered',
        tappedAt: 1_800_000_000_000,
        restaurantName: 'Volos Test Kitchen',
      },
    ]);
    markDeclineFailed(declined);
  };
  const expectWorkStillOnThePhone = async () => {
    expect(await waitingCount('courier-1')).toBe(1);
    expect(isDeclineFailed(declined)).toBe(true);
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    dialog.clearDialogs();
    resetOutboxForTests();
    await AsyncStorage.clear();
    lock.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlock
      .mockReset()
      .mockImplementation(async locked => unlockedTextOf(locked));
    NativeModules.SessionLock = { lock, unlock };
    // A login, so what an earlier test was told does not silence this one. Then the phone is as a new start of
    // the app finds it: one locked login stored, nothing in memory.
    await saveSession('a', 'r', {
      defaults: { headers: { common: {} } },
    } as any);
    await AsyncStorage.clear();
    await clearDeclineFailed();
    await AsyncStorage.setItem('session', LOCKED_LOGIN);
    resetSessionStoreForTests();
    jest.clearAllMocks();

    queryClient = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } },
    });
    getUser = jest
      .spyOn(services.userService, 'getUser')
      .mockImplementation(() => new Promise(() => {}) as any);
    showDialog = jest.spyOn(dialog, 'showDialog');
    logged = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest
      .spyOn(appQueryClient, 'resetQueries')
      .mockImplementation(() => Promise.resolve());
    // The app is on this first screen; `endExpiredSession` leaves it through the app's own navigation ref.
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
    cleanup();
    queryClient.clear();
    dialog.clearDialogs();
    jest.restoreAllMocks();
    delete NativeModules.SessionLock;
    client.defaults.headers.common.Authorization = undefined;
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
  });

  it('a locked login that unlocks: reads the rider and stays, with no message', async () => {
    draw();

    await waitFor(() => expect(getUser).toHaveBeenCalled());
    expect(unlock).toHaveBeenCalledWith(LOCKED_LOGIN);
    expect(navigation.dispatch).not.toHaveBeenCalled();
    expect(toLogIn).not.toHaveBeenCalled();
    expect(showDialog).not.toHaveBeenCalled();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(await storedSession()).toBe(LOCKED_LOGIN);
  });

  describe('a broken login (AC-8)', () => {
    beforeEach(() => {
      unlock.mockRejectedValue(broken());
    });

    it('forgets the login, opens Log in and says once "Please log in again", "Log in again to get orders."', async () => {
      draw();

      await expectWentToLogIn();
      expect(said()).toEqual([LOG_IN_AGAIN]);
      expect(await hasSession()).toBe(false);
      expect(await storedSession()).toBeNull();
      // No "Try again" for a login that can never be unlocked, and no rider is read with it.
      expect(screen.queryByText('Try again')).toBeNull();
      expect(getUser).not.toHaveBeenCalled();
      expect(unlock).toHaveBeenCalledTimes(1);
      expectNoSecretLogged();
    });

    it('says it in Greek', async () => {
      await i18n.changeLanguage('el');
      draw();

      await expectWentToLogIn();
      expect(said()).toEqual([
        {
          title: 'Συνδεθείτε ξανά',
          body: 'Συνδεθείτε ξανά για να λαμβάνετε παραγγελίες.',
        },
      ]);
    });

    it('keeps the job steps waiting to be sent and the marks of failed Declines', async () => {
      await leaveWorkOnThePhone();
      draw();

      await expectWentToLogIn();
      await waitFor(() => expect(said()).toEqual([LOG_IN_AGAIN]));
      await expectWorkStillOnThePhone();
    });

    it('reaches Log in and speaks even when a clean up step throws', async () => {
      await leaveWorkOnThePhone();
      jest
        .spyOn(queryPersistence, 'clearSavedQueries')
        .mockRejectedValueOnce(new Error('could not clear the saved jobs'));
      draw();

      await expectWentToLogIn();
      await waitFor(() => expect(said()).toEqual([LOG_IN_AGAIN]));
      await expectWorkStillOnThePhone();
      expectNoSecretLogged();
    });

    it('reaches Log in and speaks even when removing the login itself fails', async () => {
      (AsyncStorage.multiRemove as jest.Mock).mockImplementationOnce(() =>
        Promise.reject(new Error('database is locked')),
      );
      draw();

      await expectWentToLogIn();
      await waitFor(() => expect(said()).toEqual([LOG_IN_AGAIN]));
      expectNoSecretLogged();
    });
  });

  describe('a phone that gives no answer (AC-16)', () => {
    beforeEach(() => {
      unlock.mockRejectedValue(noAnswer());
    });

    it('shows the general failure words with "Try again", stops spinning, and deletes nothing', async () => {
      await leaveWorkOnThePhone();
      jest.clearAllMocks();
      draw();

      await waitFor(() => expect(failureWords()).toBe(GENERAL_FAILURE));
      expect(screen.getByText('Try again')).toBeTruthy();
      expect(spinner()).toBeNull();
      // Not "No connection": the phone failed, not the network.
      expect(failureWords()).not.toContain('connection');
      await expectNothingRemoved();
      await expectWorkStillOnThePhone();
      expect(showDialog).not.toHaveBeenCalled();
      expect(toLogIn).not.toHaveBeenCalled();
      expect(navigation.dispatch).not.toHaveBeenCalled();
      expect(getUser).not.toHaveBeenCalled();
      expect(isLoginUnanswered()).toBe(true);
      // Two tries at the key before giving up.
      expect(unlock).toHaveBeenCalledTimes(2);
      expectNoSecretLogged();
    });

    it('says it in Greek', async () => {
      await i18n.changeLanguage('el');
      draw();

      await waitFor(() =>
        expect(failureWords()).toBe(
          'Κάτι πήγε στραβά. Δοκιμάστε ξανά σε ένα λεπτό.',
        ),
      );
      expect(screen.getByText('Δοκιμάστε ξανά')).toBeTruthy();
    });

    it('a good second try opens the app: the rider is read, nothing is deleted and nothing is said', async () => {
      draw();
      await waitFor(() => expect(screen.queryByText('Try again')).toBeTruthy());
      unlock.mockImplementation(async locked => unlockedTextOf(locked));

      fireEvent.press(screen.getByText('Try again'));

      await waitFor(() => expect(getUser).toHaveBeenCalled());
      expect(screen.queryByText('Try again')).toBeNull();
      expect(spinner()).toBeTruthy();
      await expectNothingRemoved();
      expect(showDialog).not.toHaveBeenCalled();
      expect(toLogIn).not.toHaveBeenCalled();
      expect(isLoginUnanswered()).toBe(false);
    });

    it('a second try with no answer either goes to Log in, with the notice, and forgets the login', async () => {
      await leaveWorkOnThePhone();
      draw();
      await waitFor(() => expect(screen.queryByText('Try again')).toBeTruthy());
      expect(toLogIn).not.toHaveBeenCalled();

      fireEvent.press(screen.getByText('Try again'));

      await expectWentToLogIn();
      await waitFor(() => expect(said()).toEqual([LOG_IN_AGAIN]));
      expect(await hasSession()).toBe(false);
      await expectWorkStillOnThePhone();
      expectNoSecretLogged();
    });

    it('a second try that finds the login broken goes to Log in the same way', async () => {
      draw();
      await waitFor(() => expect(screen.queryByText('Try again')).toBeTruthy());
      unlock.mockRejectedValue(broken());

      fireEvent.press(screen.getByText('Try again'));

      await expectWentToLogIn();
      await waitFor(() => expect(said()).toEqual([LOG_IN_AGAIN]));
      expect(await hasSession()).toBe(false);
    });

    // Review, finding 3: Android can start the app with no screen for an alert's button. If the phone gives no
    // answer then, the mark is set hours before the rider opens the app.
    describe('the login went unanswered before the screen was drawn (a failed answer from the alert)', () => {
      beforeEach(async () => {
        await readSession();
        expect(isLoginUnanswered()).toBe(true);
        unlock.mockClear();
      });

      it('reads the login by itself first, and opens the app with no "Try again" when the phone answers now', async () => {
        unlock.mockImplementation(async locked => unlockedTextOf(locked));
        // Every word the screen shows, from its first draw on.
        const shown: string[] = [];
        const noteWhatShows = () =>
          shown.push(
            failureWords() ?? '',
            ...screen.queryAllByText('Try again').map(() => 'Try again'),
          );

        draw();
        noteWhatShows();
        await waitFor(() => {
          noteWhatShows();
          expect(getUser).toHaveBeenCalled();
        });
        noteWhatShows();

        expect(shown.filter(words => words !== '')).toEqual([]);
        expect(spinner()).toBeTruthy();
        expect(unlock).toHaveBeenCalledTimes(1);
        expect(isLoginUnanswered()).toBe(false);
        await expectNothingRemoved();
        expect(showDialog).not.toHaveBeenCalled();
      });

      it('still no answer: "Try again" shows only after its own read, and that press is the second try, not the last word', async () => {
        draw();
        // Its own read is under way: it spins and offers nothing yet.
        expect(screen.queryByText('Try again')).toBeNull();
        expect(spinner()).toBeTruthy();

        await waitFor(() => expect(failureWords()).toBe(GENERAL_FAILURE));
        expect(unlock).toHaveBeenCalledTimes(2);
        await expectNothingRemoved();
        expect(toLogIn).not.toHaveBeenCalled();

        // The rider gets the same two tries as after any other opening.
        unlock.mockImplementation(async locked => unlockedTextOf(locked));
        fireEvent.press(screen.getByText('Try again'));
        await waitFor(() => expect(getUser).toHaveBeenCalled());
        await expectNothingRemoved();
        expect(showDialog).not.toHaveBeenCalled();
      });
    });
  });

  describe("the app's own storage fails (night run of 28 December, point 5)", () => {
    const storageFails = () =>
      (AsyncStorage.multiGet as jest.Mock).mockImplementationOnce(() =>
        Promise.reject(new Error('database is locked')),
      );

    it('offers "Try again" instead of spinning for ever, and clears nothing', async () => {
      storageFails();
      draw();

      await waitFor(() => expect(failureWords()).toBe(GENERAL_FAILURE));
      expect(screen.getByText('Try again')).toBeTruthy();
      expect(spinner()).toBeNull();
      await expectNothingRemoved();
      expect(showDialog).not.toHaveBeenCalled();
      expect(toLogIn).not.toHaveBeenCalled();
    });

    it('a second failure offers "Try again" once more and still clears nothing', async () => {
      storageFails();
      draw();
      await waitFor(() => expect(screen.queryByText('Try again')).toBeTruthy());
      storageFails();

      fireEvent.press(screen.getByText('Try again'));
      await act(async () => {});

      await waitFor(() => expect(failureWords()).toBe(GENERAL_FAILURE));
      await expectNothingRemoved();
      expect(showDialog).not.toHaveBeenCalled();
      expect(toLogIn).not.toHaveBeenCalled();
    });

    it('a good second try opens the app', async () => {
      storageFails();
      draw();
      await waitFor(() => expect(screen.queryByText('Try again')).toBeTruthy());

      fireEvent.press(screen.getByText('Try again'));

      await waitFor(() => expect(getUser).toHaveBeenCalled());
      await expectNothingRemoved();
    });
  });
});
