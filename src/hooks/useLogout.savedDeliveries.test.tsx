import React from 'react';
import { NativeModules } from 'react-native';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '@app/localization/i18n';
import * as dialog from '@app/services/dialog';
import * as jobStepOutbox from '@app/services/jobStepOutbox';
import { lockedQueryStorage } from '@app/services/lockedQueryStorage';
import * as sosStore from '@app/services/sosStore';
import { useLogout } from './useLogout';

// Row 431: a rider who logs out while their deliveries are being saved (locked) leaves nothing saved on the phone,
// so the next rider on it never sees them. The lock is Kotlin; a pretend `NativeModules.SessionLock` stands in.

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

const CUSTOMER_NAME = 'Eleni Papadopoulou';
const SAVED_TEXT = JSON.stringify({
  clientState: {
    queries: [{ state: { data: [{ dropoffName: CUSTOMER_NAME }] } }],
  },
});
const lockedTextOf = (text: string) =>
  `v1:${Buffer.from(text, 'utf8').toString('base64')}`;

const lockSaved = jest.fn<Promise<string>, [string]>();

describe('useLogout and the saved deliveries (row 431)', () => {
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
    await act(async () => {
      await asked
        .buttons!.find(button => button.text === 'Log out')!
        .onPress?.();
    });
  };
  const everythingStored = async () => {
    const pairs = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    return pairs.map(([, value]) => value ?? '').join('\n');
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    dialog.clearDialogs();
    await AsyncStorage.clear();
    lockSaved.mockReset().mockImplementation(async text => lockedTextOf(text));
    NativeModules.SessionLock = {
      lock: jest.fn(async (text: string) => lockedTextOf(text)),
      unlock: jest.fn(),
      lockSaved,
      unlockSaved: jest.fn(),
    };
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    mockUnregister.mockResolvedValue(undefined);
    mockSetUserStatus.mockResolvedValue(undefined);
    mockPost.mockResolvedValue({ status: 204, data: '' });
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
    jest.spyOn(sosStore, 'loadSosRecord').mockResolvedValue(undefined);
    jest.spyOn(sosStore, 'stopSosForLogout').mockResolvedValue(undefined);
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
    delete NativeModules.SessionLock;
  });

  it('a copy already saved is removed', async () => {
    await lockedQueryStorage.setItem('queryCache', SAVED_TEXT);
    expect(await AsyncStorage.getItem('queryCache')).toMatch(/^v1:/);

    await logOut();

    expect(await AsyncStorage.getItem('queryCache')).toBeNull();
  });

  it('a save whose lock answers only after the log out is thrown away', async () => {
    let finishLocking: (locked: string) => void = () => {};
    lockSaved.mockReturnValueOnce(
      new Promise<string>(resolve => {
        finishLocking = resolve;
      }),
    );
    // The app's once a second save is waiting for the lock.
    const saving = lockedQueryStorage.setItem('queryCache', SAVED_TEXT);

    await logOut();
    finishLocking(lockedTextOf(SAVED_TEXT));
    await saving;

    expect(await AsyncStorage.getItem('queryCache')).toBeNull();
    expect(await everythingStored()).not.toContain(CUSTOMER_NAME);
  });

  it('a save whose lock fails after the log out is not written readable either', async () => {
    let failLocking: (reason: unknown) => void = () => {};
    lockSaved.mockReturnValueOnce(
      new Promise<string>((_, reject) => {
        failLocking = reject;
      }),
    );
    const saving = lockedQueryStorage.setItem('queryCache', SAVED_TEXT);

    await logOut();
    failLocking(
      Object.assign(new Error('KeyStoreException'), { code: 'LOCK_FAILED' }),
    );
    await saving;

    expect(await AsyncStorage.getItem('queryCache')).toBeNull();
    expect(await everythingStored()).not.toContain(CUSTOMER_NAME);
  });
});
