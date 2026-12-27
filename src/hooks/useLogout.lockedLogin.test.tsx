import React from 'react';
import { inspect } from 'util';
import { NativeModules } from 'react-native';
import { AxiosError, AxiosHeaders } from 'axios';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '@app/localization/i18n';
import * as dialog from '@app/services/dialog';
import * as jobStepOutbox from '@app/services/jobStepOutbox';
import * as queryPersistence from '@app/services/queryPersistence';
import {
  hasSession,
  readSession,
  resetSessionStoreForTests,
  writeSession,
} from '@app/services/sessionStore';
import * as sosStore from '@app/services/sosStore';
import { useLogout } from './useLogout';

// Spec 0118 (AC-12, AC-14): Log out removes the login in both forms, a write still under way can't put it back,
// and the log never holds a token. The lock is Kotlin, so a pretend `NativeModules.SessionLock` stands in for it.

const mockUnregister = jest.fn();
const mockSetUserStatus = jest.fn();
const mockServicesLogout = jest.fn();
const mockPost = jest.fn();

jest.mock('@app/services/Client', () => ({
  client: {
    post: (...args: unknown[]) => mockPost(...args),
    get: jest.fn(),
    put: jest.fn(),
    defaults: { headers: { common: {} } },
  },
}));
jest.mock('@app/services/offerPush/registration', () => ({
  unregisterThisPhone: (...args: unknown[]) => mockUnregister(...args),
}));
jest.mock('@app/services/offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@app/services/shifts/shiftReminder', () => ({
  syncShiftReminders: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@app/services/service', () => ({
  services: {
    userService: {
      setUserStatus: (...args: unknown[]) => mockSetUserStatus(...args),
    },
    logout: () => mockServicesLogout(),
  },
}));
jest.mock('@app/hooks/useUser', () => () => ({
  user: { id: 'courier-1', firstName: 'Testing', lastName: 'Courier' },
}));

// Tokens that look like real ones, so searching the log for them means something.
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
const lockedLogin = (accessToken: string, refreshToken: string) =>
  lockedTextOf(JSON.stringify({ accessToken, refreshToken }));

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();

// What axios really throws: the error carries the whole request, with the token it was sent with.
const requestFailure = (status?: number) => {
  const config: any = {
    url: 'couriers/status',
    headers: new AxiosHeaders({ Authorization: `Bearer ${ACCESS}` }),
  };
  return new AxiosError(
    status ? `Request failed with status code ${status}` : 'Network Error',
    status ? 'ERR_BAD_RESPONSE' : 'ERR_NETWORK',
    config,
    { headers: { Authorization: `Bearer ${ACCESS}` } },
    status
      ? { status, data: {}, statusText: '', headers: {}, config }
      : undefined,
  );
};

describe('useLogout with a locked login (spec 0118)', () => {
  let queryClient: QueryClient;
  let showDialog: jest.SpyInstance;
  let logged: jest.SpyInstance;

  // Taps Log out and confirms, then waits for the whole logout.
  const logOut = async () => {
    const { result } = renderHook(() => useLogout(), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    });
    await act(async () => {
      await result.current();
    });
    const asked: dialog.Dialog = showDialog.mock.calls[0][0];
    await act(async () => {
      await asked
        .buttons!.find(button => button.text === 'Log out')!
        .onPress?.();
    });
  };
  const expectSignedOut = async () => {
    expect((await AsyncStorage.getItem('session')) || null).toBeNull();
    expect((await AsyncStorage.getItem('token')) || null).toBeNull();
    expect((await AsyncStorage.getItem('refreshToken')) || null).toBeNull();
    expect(await hasSession()).toBe(false);
    expect(await readSession()).toEqual({ state: 'none' });
    expect(mockServicesLogout).toHaveBeenCalledTimes(1);
  };
  // Everything written to the console, looked at every way a log viewer could show it: as text, as JSON, and
  // opened up with all its parts (which is how an error object given whole is printed).
  const everythingLogged = () =>
    logged.mock.calls
      .flat()
      .map(
        part =>
          `${String(part)} ${JSON.stringify(part) ?? ''} ${inspect(part, {
            depth: 8,
          })}`,
      )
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

  beforeEach(async () => {
    jest.clearAllMocks();
    dialog.clearDialogs();
    await AsyncStorage.clear();
    resetSessionStoreForTests();
    lock.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlock
      .mockReset()
      .mockImplementation(async locked =>
        Buffer.from(locked.slice(3), 'base64').toString('utf8'),
      );
    NativeModules.SessionLock = { lock, unlock };
    // The rider signed in on this phone, so the login is stored locked and is in memory.
    await writeSession(ACCESS, REFRESH);

    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    mockUnregister.mockResolvedValue(undefined);
    mockSetUserStatus.mockResolvedValue(undefined);
    mockPost.mockResolvedValue({ status: 204, data: '' });
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
    jest.spyOn(sosStore, 'loadSosRecord').mockResolvedValue(undefined);
    jest.spyOn(sosStore, 'stopSosForLogout').mockResolvedValue(undefined);
    jest
      .spyOn(queryPersistence, 'clearSavedQueries')
      .mockResolvedValue(undefined);
    logged = jest.spyOn(console, 'log').mockImplementation(() => {});
    showDialog = jest.spyOn(dialog, 'showDialog');
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  afterEach(() => {
    cleanup();
    dialog.clearDialogs();
    jest.restoreAllMocks();
    queryClient.clear();
    delete NativeModules.SessionLock;
  });

  describe('Log out removes the login in both forms (AC-12)', () => {
    it('a locked login is gone from storage and from memory', async () => {
      expect(await AsyncStorage.getItem('session')).toBe(
        lockedLogin(ACCESS, REFRESH),
      );

      await logOut();

      await expectSignedOut();
    });

    it('a readable login is gone too (a phone that can not lock, or an iPhone)', async () => {
      await AsyncStorage.multiSet([
        ['session', ''],
        ['token', ACCESS],
        ['refreshToken', REFRESH],
      ]);
      resetSessionStoreForTests();
      delete NativeModules.SessionLock;

      await logOut();

      await expectSignedOut();
    });

    it('both forms at once are both removed', async () => {
      await AsyncStorage.multiSet([
        ['token', ACCESS],
        ['refreshToken', REFRESH],
      ]);

      await logOut();

      await expectSignedOut();
    });

    it('the login is still there while the phone says goodbye to the server, and goes only after', async () => {
      const seen: boolean[] = [];
      mockPost.mockImplementation(async () => {
        seen.push(await hasSession());
        return { status: 204, data: '' };
      });

      await logOut();

      expect(seen).toEqual([true]);
      await expectSignedOut();
    });

    it('a renewal that was still being locked when the rider logged out can not sign them back in', async () => {
      let finishLocking: (locked: string) => void = () => {};
      lock.mockReturnValueOnce(
        new Promise<string>(resolve => {
          finishLocking = resolve;
        }),
      );
      // A renewal has its new pair and waits for the lock.
      const renewing = writeSession(NEW_ACCESS, NEW_REFRESH);
      // The lock answers in the middle of the log out, after its last call to the server.
      mockPost.mockImplementation(async () => {
        finishLocking(lockedLogin(NEW_ACCESS, NEW_REFRESH));
        return { status: 204, data: '' };
      });

      await logOut();
      await renewing;

      await expectSignedOut();
    });

    it('a log out that has to wait behind the write of a renewal still ends signed out', async () => {
      let finishLocking: (locked: string) => void = () => {};
      lock.mockReturnValueOnce(
        new Promise<string>(resolve => {
          finishLocking = resolve;
        }),
      );
      const renewing = writeSession(NEW_ACCESS, NEW_REFRESH);
      let loggedOut = false;
      const leaving = logOut().then(() => {
        loggedOut = true;
      });
      // The log out waits for its turn behind the write. Give it a moment, then let the lock answer.
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
      });
      expect(loggedOut).toBe(false);
      finishLocking(lockedLogin(NEW_ACCESS, NEW_REFRESH));
      await leaving;
      await renewing;

      await expectSignedOut();
    });
  });

  describe('the log holds no token (AC-14)', () => {
    it.each([
      ['no signal', undefined],
      ['a refusal', 401],
      ['a server error', 500],
    ])(
      'going Offline fails with %s: only the text of the error is logged, never the request it carries',
      async (_name, status) => {
        const failure = requestFailure(status);
        // The test means something only if the error does carry the token.
        expect(inspect(failure, { depth: 8 })).toContain(ACCESS);
        mockSetUserStatus.mockRejectedValue(failure);

        await logOut();

        const offlineLine = logged.mock.calls.find(
          ([words]) => words === 'Could not go Offline before logging out',
        );
        expect(offlineLine).toEqual([
          'Could not go Offline before logging out',
          String(failure),
        ]);
        expectNoSecretLogged();
        await expectSignedOut();
      },
    );

    it('ending this sign in fails: the same', async () => {
      const failure = requestFailure(500);
      mockPost.mockRejectedValue(failure);

      await logOut();

      expect(everythingLogged()).toContain('Could not end this sign in');
      expectNoSecretLogged();
      await expectSignedOut();
    });

    it('every call to the server fails at once: still no token in the log, and the rider is logged out', async () => {
      mockUnregister.mockResolvedValue(undefined);
      mockSetUserStatus.mockRejectedValue(requestFailure(500));
      mockPost.mockRejectedValue(requestFailure(500));

      await logOut();

      expect(logged).toHaveBeenCalled();
      expectNoSecretLogged();
      await expectSignedOut();
    });

    it('the search above would find a token in an error logged whole', () => {
      console.log('Could not go Offline before logging out', requestFailure());
      expect(() => expectNoSecretLogged()).toThrow();
    });
  });
});
