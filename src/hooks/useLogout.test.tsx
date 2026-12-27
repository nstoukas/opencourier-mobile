import React from 'react';
import { AxiosError } from 'axios';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '@app/localization/i18n';
import * as dialog from '@app/services/dialog';
import * as jobStepOutbox from '@app/services/jobStepOutbox';
import * as queryPersistence from '@app/services/queryPersistence';
import * as sosStore from '@app/services/sosStore';
import { UserStatus } from '@app/types/types';
import { LOGOUT_OFFLINE_TIMEOUT_MS } from '@app/utilities/constants';
import { useLogout } from './useLogout';

// Spec 0117 (AC-11, "Logging out in the app"): unregister this phone's address and go Offline, as before,
// then POST auth/logout, which deletes this phone's line on the server. Each waits at most 3 seconds and
// none stops the logout; when going Offline got no answer, POST auth/logout is skipped.

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The steps of one logout, in the order they ran.
let mockSteps: string[] = [];
const mockUnregister = jest.fn();
const mockSetUserStatus = jest.fn();
const mockServicesLogout = jest.fn();
// Every POST the app's own client is asked to send: the real `endThisSignIn` goes through it.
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

// No answer at all: no signal, or the 3 second wait ran out.
const noSignal = () => new AxiosError('Network Error', 'ERR_NETWORK');
const timedOut = () =>
  new AxiosError('timeout of 3000ms exceeded', 'ECONNABORTED');
// The server answered, and said no.
const answered = (status: number) =>
  new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    undefined,
    undefined,
    { status, data: {}, statusText: '', headers: {}, config: {} as any },
  );

describe('useLogout: ending this sign in (spec 0117, AC-11)', () => {
  let queryClient: QueryClient;
  let showDialog: jest.SpyInstance;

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
    expect(asked.title).toBe('Log out?');
    await act(async () => {
      await asked
        .buttons!.find(button => button.text === 'Log out')!
        .onPress?.();
    });
  };

  const calledLogoutRoute = () =>
    mockPost.mock.calls.filter(([url]) => url === 'auth/logout');

  const expectLoggedOut = async () => {
    expect(await AsyncStorage.getItem('token')).toBeNull();
    expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
    expect(mockServicesLogout).toHaveBeenCalledTimes(1);
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    dialog.clearDialogs();
    mockSteps = [];
    await AsyncStorage.clear();
    await AsyncStorage.setItem('token', 'this-phone-access');
    await AsyncStorage.setItem('refreshToken', 'this-phone-refresh');
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    // Each stand in notes when it ran, and whether the phone still had its token then.
    const note = async (step: string) => {
      const token = await AsyncStorage.getItem('token');
      mockSteps.push(`${step} (${token ? 'token kept' : 'token gone'})`);
    };
    mockUnregister.mockImplementation(() => note('unregister this phone'));
    mockSetUserStatus.mockImplementation((status: UserStatus) =>
      note(`status ${status}`),
    );
    mockPost.mockImplementation(async (url: string) => {
      await note(`POST ${url}`);
      return { status: 204, data: '' };
    });
    mockServicesLogout.mockImplementation(() => {
      mockSteps.push('forget the rider on this phone');
    });
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
    jest.spyOn(sosStore, 'loadSosRecord').mockResolvedValue(undefined);
    jest.spyOn(sosStore, 'stopSosForLogout').mockResolvedValue(undefined);
    jest
      .spyOn(queryPersistence, 'clearSavedQueries')
      .mockResolvedValue(undefined);
    jest.spyOn(console, 'log').mockImplementation(() => {});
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
  });

  it('unregisters this phone, goes Offline, then POSTs auth/logout, and only then removes the tokens', async () => {
    await logOut();

    expect(mockSteps).toEqual([
      'unregister this phone (token kept)',
      'status OFFLINE (token kept)',
      'POST auth/logout (token kept)',
      'forget the rider on this phone',
    ]);
    expect(calledLogoutRoute()).toHaveLength(1);
    await expectLoggedOut();
  });

  it('each of the three waits at most LOGOUT_OFFLINE_TIMEOUT_MS (3 seconds), and auth/logout sends no body', async () => {
    await logOut();

    expect(LOGOUT_OFFLINE_TIMEOUT_MS).toBe(3000);
    expect(mockUnregister).toHaveBeenCalledWith(LOGOUT_OFFLINE_TIMEOUT_MS);
    expect(mockSetUserStatus).toHaveBeenCalledWith(UserStatus.Offline, {
      timeoutMs: LOGOUT_OFFLINE_TIMEOUT_MS,
    });
    expect(mockPost).toHaveBeenCalledWith('auth/logout', undefined, {
      timeout: LOGOUT_OFFLINE_TIMEOUT_MS,
    });
  });

  it.each([
    ['no signal', noSignal],
    ['no answer within the wait', timedOut],
  ])(
    'when going Offline got no answer (%s), auth/logout is not called, and the phone still logs out',
    async (_name, failure) => {
      mockSetUserStatus.mockImplementation(async () => {
        throw failure();
      });

      await logOut();

      expect(mockSetUserStatus).toHaveBeenCalledTimes(1);
      expect(calledLogoutRoute()).toHaveLength(0);
      expect(mockPost).not.toHaveBeenCalled();
      await expectLoggedOut();
    },
  );

  it.each([409, 401, 500])(
    'when the server answered going Offline with a refusal (%i), auth/logout is still called',
    async status => {
      mockSetUserStatus.mockImplementation(async () => {
        mockSteps.push('status refused');
        throw answered(status);
      });

      await logOut();

      expect(mockSteps).toEqual([
        'unregister this phone (token kept)',
        'status refused',
        'POST auth/logout (token kept)',
        'forget the rider on this phone',
      ]);
      await expectLoggedOut();
    },
  );

  it.each([
    ['no signal', noSignal],
    ['no answer within the wait', timedOut],
    ['a 401', () => answered(401)],
    ['a 500', () => answered(500)],
  ])(
    'auth/logout failing with %s never stops the logout, and tells the rider nothing',
    async (_name, failure) => {
      mockPost.mockImplementation(async () => {
        throw failure();
      });

      await logOut();

      expect(calledLogoutRoute()).toHaveLength(1);
      await expectLoggedOut();
      // Only the "Log out?" question was ever a dialog.
      expect(showDialog).toHaveBeenCalledTimes(1);
    },
  );

  it('auth/logout is sent once, not tried again after a failure', async () => {
    mockPost.mockRejectedValue(noSignal());

    await logOut();

    expect(mockPost).toHaveBeenCalledTimes(1);
  });
});
