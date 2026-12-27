import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '@app/localization/i18n';
import { Button, ButtonType } from '@app/components/Button/Button';
import { DialogHost } from '@app/components/DialogHost/DialogHost';
import * as dialog from '@app/services/dialog';
import * as jobStepOutbox from '@app/services/jobStepOutbox';
import * as queryPersistence from '@app/services/queryPersistence';
import * as sosStore from '@app/services/sosStore';
import { UserStatus } from '@app/types/types';
import { LOGOUT_OFFLINE_TIMEOUT_MS } from '@app/utilities/constants';
import { More } from './More';

// Spec 0088 (AC-9): Log out on More does what the side menu's did, in the same order (spec 0002 AC-6,
// spec 0009 AC-8 and AC-11, spec 0022 AC-12, spec 0027, row 78, row 116, row 237).

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let mockOrder: string[] = [];
const mockSetUserStatus = jest.fn();
const mockLogout = jest.fn();
const mockUnregister = jest.fn();
const mockCancelAlerts = jest.fn();
const mockSyncReminders = jest.fn();
const mockEndThisSignIn = jest.fn();

jest.mock('@app/services/offerPush/registration', () => ({
  unregisterThisPhone: (...args: unknown[]) => mockUnregister(...args),
}));
jest.mock('@app/services/offerPush/offerAlert', () => ({
  cancelAllOfferAlerts: () => mockCancelAlerts(),
}));
jest.mock('@app/services/shifts/shiftReminder', () => ({
  syncShiftReminders: (...args: unknown[]) => mockSyncReminders(...args),
}));
// Spec 0117 (AC-11): the last call to the server, POST auth/logout. Stood in for, so no test reaches a server.
jest.mock('@app/services/account/accountApi', () => ({
  endThisSignIn: (...args: unknown[]) => mockEndThisSignIn(...args),
}));
jest.mock('@app/services/service', () => ({
  services: {
    userService: {
      setUserStatus: (...args: unknown[]) => mockSetUserStatus(...args),
    },
    logout: () => mockLogout(),
  },
}));

let mockUser: { id: string; firstName: string; lastName: string } | undefined;
jest.mock('@app/hooks/useUser', () => () => ({ user: mockUser }));
jest.mock('@app/hooks/useChat', () => ({ useChatUnseen: () => false }));
jest.mock('@app/hooks/useJobContact', () => ({
  useJobContact: () => ({ data: { shiftsEnabled: false } }),
}));
jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: true,
    requestLocationPermission: jest.fn(),
  }),
}));

let queryClient: QueryClient;
let showDialog: jest.SpyInstance;
let waiting: jest.SpyInstance;
let sosRecord: jest.SpyInstance;
let stopSos: jest.SpyInstance;

const note = (step: string) => {
  mockOrder.push(step);
};

const tree = () => (
  <QueryClientProvider client={queryClient}>
    <More navigation={{ navigate: jest.fn() } as any} route={{} as any} />
    <DialogHost />
  </QueryClientProvider>
);

const draw = () => render(tree());

const pressLogOut = async (view: ReturnType<typeof draw>) => {
  fireEvent.press(view.getByTestId('more-logout'));
  await waitFor(() => expect(showDialog).toHaveBeenCalled());
};

const asked = (): dialog.Dialog => showDialog.mock.calls[0][0];

const press = async (text: string) => {
  const button = asked().buttons!.find(b => b.text === text)!;
  await act(async () => {
    await button.onPress?.();
  });
};

const nothingLoggedOut = () => {
  expect(mockOrder).toEqual([]);
};

beforeEach(async () => {
  jest.clearAllMocks();
  dialog.clearDialogs();
  mockOrder = [];
  mockUser = { id: 'courier-1', firstName: 'Testing', lastName: 'Courier' };
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  mockUnregister.mockImplementation(async () => note('unregister'));
  mockSetUserStatus.mockImplementation(async (status: UserStatus) =>
    note(`status:${status}`),
  );
  (AsyncStorage.multiRemove as jest.Mock).mockImplementation(
    async (keys: string[]) => note(`remove:${keys.join(',')}`),
  );
  mockEndThisSignIn.mockImplementation(async (timeoutMs: number) =>
    note(`endSignIn:${timeoutMs}`),
  );
  mockCancelAlerts.mockImplementation(async () => note('cancelAlerts'));
  mockSyncReminders.mockImplementation(
    async (bookings: unknown[], offset: number) =>
      note(`reminders:${JSON.stringify(bookings)}:${offset}`),
  );
  mockLogout.mockImplementation(() => note('logout'));
  jest.spyOn(queryClient, 'resetQueries').mockImplementation(async () => {
    note('resetQueries');
  });
  jest
    .spyOn(queryPersistence, 'clearSavedQueries')
    .mockImplementation(async () => note('clearSaved'));
  waiting = jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
  sosRecord = jest
    .spyOn(sosStore, 'loadSosRecord')
    .mockResolvedValue(undefined);
  stopSos = jest
    .spyOn(sosStore, 'stopSosForLogout')
    .mockImplementation(async (id: string) => note(`stopSos:${id}`));
  showDialog = jest.spyOn(dialog, 'showDialog');
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

afterEach(async () => {
  cleanup();
  dialog.clearDialogs();
  jest.restoreAllMocks();
  queryClient.clear();
  await i18n.changeLanguage('en');
});

const FULL_ORDER = [
  'unregister',
  'status:OFFLINE',
  // Spec 0117 (AC-11): this phone's sign in is ended on the server before its login is removed, in both forms: the
  // locked text and the two readable tokens (spec 0118, AC-12).
  'endSignIn:3000',
  'remove:session,token,refreshToken',
  'cancelAlerts',
  'reminders:[]:0',
  'stopSos:courier-1',
  'logout',
  'resetQueries',
  'clearSaved',
];

describe('the refusals', () => {
  it('refuses while steps wait to be sent, naming the count, and does nothing else', async () => {
    waiting.mockResolvedValue(3);
    await pressLogOut(draw());

    expect(waiting).toHaveBeenCalledWith('courier-1');
    expect(asked().title).toBe(i18n.t('translations:logout_waiting_title'));
    expect(asked().body).toBe(
      i18n.t('translations:logout_waiting_body', { count: 3 }),
    );
    // Only an OK: there is no way on from here.
    expect(asked().buttons).toBeUndefined();
    expect(showDialog).toHaveBeenCalledTimes(1);
    nothingLoggedOut();
  });

  it('refuses when the waiting steps cannot be counted (fails closed)', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    waiting.mockRejectedValue(new Error('storage'));
    await pressLogOut(draw());

    expect(asked().title).toBe(i18n.t('translations:logout_waiting_title'));
    expect(asked().body).toBe(i18n.t('translations:logout_outbox_unreadable'));
    expect(asked().buttons).toBeUndefined();
    expect(showDialog).toHaveBeenCalledTimes(1);
    nothingLoggedOut();
  });

  it('refuses for waiting steps before it warns about an SOS', async () => {
    waiting.mockResolvedValue(1);
    sosRecord.mockResolvedValue({ clientId: 'c', heldAt: 1, points: [] });
    await pressLogOut(draw());
    expect(asked().title).toBe(i18n.t('translations:logout_waiting_title'));
    expect(showDialog).toHaveBeenCalledTimes(1);
  });
});

describe('the question and what follows it', () => {
  it('asks once, in the words of row 237, and Cancel does nothing', async () => {
    const view = draw();
    await pressLogOut(view);
    // A second tap while the question is up asks nothing more.
    await act(async () => {
      fireEvent.press(view.getByTestId('more-logout'));
    });

    expect(asked().title).toBe('Log out?');
    expect(asked().body).toBe(
      'You go Offline and this phone gets no offers until you log in again.',
    );
    expect(asked().buttons!.map(b => b.text)).toEqual(['Log out', 'Cancel']);
    expect(view.getAllByText('Log out?')).toHaveLength(1);

    // The dialog ignores a tap in its first 300 ms (spec 0086).
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 1000);
    fireEvent.press(view.getByText('Cancel'));
    expect(view.queryByText('Log out?')).toBeNull();
    nothingLoggedOut();
  });

  it('logs out in the old order once confirmed', async () => {
    await pressLogOut(draw());
    await press('Log out');

    expect(mockOrder).toEqual(FULL_ORDER);
    expect(mockUnregister).toHaveBeenCalledWith(LOGOUT_OFFLINE_TIMEOUT_MS);
    expect(mockSetUserStatus).toHaveBeenCalledWith(UserStatus.Offline, {
      timeoutMs: LOGOUT_OFFLINE_TIMEOUT_MS,
    });
    expect(LOGOUT_OFFLINE_TIMEOUT_MS).toBe(3000);
  });

  it('still logs out when going Offline, the reminders and the SOS stop all fail', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockSetUserStatus.mockRejectedValue(new Error('no network'));
    mockSyncReminders.mockRejectedValue(new Error('notifee'));
    stopSos.mockRejectedValue(new Error('storage'));
    await pressLogOut(draw());
    await press('Log out');

    expect(mockOrder).toEqual([
      'unregister',
      'remove:session,token,refreshToken',
      'cancelAlerts',
      'logout',
      'resetQueries',
      'clearSaved',
    ]);
  });

  it('warns during an SOS first, with a red button, and stops sharing only after "Log out anyway"', async () => {
    sosRecord.mockResolvedValue({ clientId: 'c1', heldAt: 1000, points: [] });
    const view = draw();
    await pressLogOut(view);

    expect(sosRecord).toHaveBeenCalledWith('courier-1');
    expect(asked().title).toBe('Your SOS is active');
    expect(asked().body).toBe(
      'If you log out, your position stops being shared. The co-op still sees your SOS until they close it.',
    );
    expect(asked().buttons!.map(b => [b.text, b.tone])).toEqual([
      ['Log out anyway', 'destructive'],
      ['Cancel', 'cancel'],
    ]);
    expect(
      view
        .UNSAFE_getAllByType(Button)
        .find(b => b.props.title === 'Log out anyway')!.props.type,
    ).toBe(ButtonType.red);

    await press('Cancel');
    nothingLoggedOut();
    await press('Log out anyway');
    expect(mockOrder).toEqual(FULL_ORDER);
    expect(showDialog).toHaveBeenCalledTimes(1);
  });

  it('asks in Greek', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    await pressLogOut(draw());
    expect(asked().title).toBe('Αποσύνδεση;');
    expect(asked().body).toBe(
      'Περνάτε εκτός σύνδεσης και το κινητό δεν λαμβάνει προτάσεις μέχρι να συνδεθείτε ξανά.',
    );
    expect(asked().buttons!.map(b => b.text)).toContain('Αποσύνδεση');
    expect(asked().buttons!.map(b => b.text)).not.toContain('Ναι');
  });

  // Row 116: resetQueries empties the user while More is still drawn.
  it('does not crash when the user goes away during logout, and finishes', async () => {
    const view = draw();
    await pressLogOut(view);
    mockSetUserStatus.mockImplementation(async () => {
      mockUser = undefined;
      view.rerender(tree());
      note('status:OFFLINE');
    });
    await press('Log out');

    expect(view.getByTestId('more-logout')).toBeTruthy();
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(mockOrder[mockOrder.length - 1]).toBe('clearSaved');
  });

  it('with no user at all, asks without counting steps or reading an SOS, and logs out', async () => {
    mockUser = undefined;
    await pressLogOut(draw());
    await press('Log out');

    expect(waiting).not.toHaveBeenCalled();
    expect(sosRecord).not.toHaveBeenCalled();
    expect(stopSos).not.toHaveBeenCalled();
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});

// Spec 0089 (AC-9): the emergency contact is another person's name and phone.
describe('More: Log out drops the emergency contact (spec 0089, AC-9)', () => {
  it('takes the contact out of the cache, not only back to empty', async () => {
    queryClient.setQueryData(['emergencyContact'], {
      name: 'Maria Rider',
      phone: '+306922222222',
    });
    const view = draw();

    await pressLogOut(view);
    await press(i18n.t('translations:logout_confirm_button'));

    await waitFor(() => expect(mockLogout).toHaveBeenCalled());
    expect(
      queryClient.getQueryCache().find({ queryKey: ['emergencyContact'] }),
    ).toBeUndefined();
    view.unmount();
  });
});
