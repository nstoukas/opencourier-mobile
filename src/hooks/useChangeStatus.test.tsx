import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FlagCheckeredIcon } from 'phosphor-react-native/src/icons/FlagCheckered';
import { MopedIcon } from 'phosphor-react-native/src/icons/Moped';
import { PowerIcon } from 'phosphor-react-native/src/icons/Power';
import i18n from '@app/localization/i18n';
import { Button, ButtonType } from '@app/components/Button/Button';
import {
  DIALOG_GUARD_MS,
  DialogHost,
} from '@app/components/DialogHost/DialogHost';
import { Icon } from '@app/components/Icon/Icon';
import { clearDialogs } from '@app/services/dialog';
import * as locationForOnline from '@app/services/locationForOnline';
import * as goOnlineChecks from '@app/services/offerPush/goOnlineChecks';
import { UserStatus } from '@app/types/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { canChangeStatus, useChangeStatus } from './useChangeStatus';

let mockUserStatus: UserStatus = UserStatus.Offline;
const mockUpdateStatus = jest.fn();
const mockRequestLocationPermission = jest.fn();

jest.mock('@app/hooks/useUser', () => () => ({
  user: { id: 'rider-1', status: mockUserStatus },
  updateStatus: (...args: any[]) => mockUpdateStatus(...args),
}));

jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    requestLocationPermission: () => mockRequestLocationPermission(),
  }),
}));

// Specs 0084 (AC-5, AC-9) and 0093 (AC-15): the one way to ask for a new status, in the app's dialog.
describe('useChangeStatus and canChangeStatus', () => {
  let queryClient: QueryClient;
  const order: string[] = [];

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(1_800_000_000_000);
    jest.clearAllMocks();
    order.length = 0;
    clearDialogs();
    mockUserStatus = UserStatus.Offline;
    await i18n.changeLanguage('en');
    queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    queryClient.setQueryData([QueryKeys.user], { id: 'rider-1' });
    jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockImplementation(async request => {
        order.push('location');
        request();
        return true;
      });
    jest
      .spyOn(goOnlineChecks, 'prepareToGoOnline')
      .mockImplementation(async () => {
        order.push('alerts');
      });
    mockUpdateStatus.mockImplementation(status => order.push(`set:${status}`));
  });

  afterEach(async () => {
    cleanup();
    clearDialogs();
    queryClient.clear();
    jest.restoreAllMocks();
    jest.useRealTimers();
    await i18n.changeLanguage('en');
  });

  const draw = () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const hook = renderHook(() => useChangeStatus(), { wrapper });
    const host = render(<DialogHost />);
    const ask = (status: UserStatus) => act(() => hook.result.current(status));
    const press = async (name: string) => {
      await act(async () => {
        jest.advanceTimersByTime(DIALOG_GUARD_MS);
      });
      await act(async () => {
        fireEvent.press(within(host.getByTestId('dialog')).getByText(name));
      });
    };
    return { host, ask, press };
  };

  describe('canChangeStatus', () => {
    it('never to the same status, and no Last call from Offline', () => {
      for (const status of Object.values(UserStatus)) {
        expect(canChangeStatus(status, status)).toBe(false);
      }
      expect(canChangeStatus(UserStatus.Offline, UserStatus.LastCall)).toBe(
        false,
      );
      expect(canChangeStatus(UserStatus.Online, UserStatus.LastCall)).toBe(
        true,
      );
      expect(canChangeStatus(UserStatus.Offline, UserStatus.Online)).toBe(true);
      expect(canChangeStatus(UserStatus.LastCall, UserStatus.Online)).toBe(
        true,
      );
      expect(canChangeStatus(UserStatus.Online, UserStatus.Offline)).toBe(true);
      expect(canChangeStatus(UserStatus.LastCall, UserStatus.Offline)).toBe(
        true,
      );
    });
  });

  describe('the question (AC-15; 0084 AC-9; rows 224 and 237)', () => {
    const QUESTIONS = [
      {
        from: UserStatus.Offline,
        to: UserStatus.Online,
        icon: MopedIcon,
        type: ButtonType.green,
        en: [
          'Going Online?',
          'Start receiving new orders and earning money.',
          'Go Online',
          'Cancel',
        ],
      },
      {
        from: UserStatus.Online,
        to: UserStatus.LastCall,
        icon: FlagCheckeredIcon,
        type: ButtonType.yellow,
        en: [
          'Setting to Last Call?',
          'You go Offline once you accept your next order.',
          'Confirm Last Call',
          'Cancel',
        ],
      },
      {
        from: UserStatus.Online,
        to: UserStatus.Offline,
        icon: PowerIcon,
        type: ButtonType.black,
        en: [
          'Going Offline?',
          "You won't get new offers.",
          'Go offline',
          'Cancel',
        ],
      },
    ];

    it.each(QUESTIONS)(
      '$to: the sign, the words and the button colour',
      ({ from, to, icon, type, en }) => {
        mockUserStatus = from;
        const { host, ask } = draw();

        ask(to);

        const dialog = within(host.getByTestId('dialog'));
        expect(dialog.getByRole('header').props.children).toContain(en[0]);
        expect(dialog.getByText(en[1])).toBeTruthy();
        expect(host.UNSAFE_getByType(Icon).props.icon).toBe(icon);
        const buttons = host.UNSAFE_getAllByType(Button);
        expect(buttons.map(b => b.props.title)).toEqual([en[2], en[3]]);
        expect(buttons.map(b => b.props.type)).toEqual([
          type,
          ButtonType.white,
        ]);
        // Asking changes nothing.
        expect(mockUpdateStatus).not.toHaveBeenCalled();
      },
    );

    it('going Offline says only what it does, in Greek, with nothing that asks the rider to stay', async () => {
      await i18n.changeLanguage('el');
      mockUserStatus = UserStatus.Online;
      const { host, ask } = draw();

      ask(UserStatus.Offline);

      expect(host.getByText('Δεν θα λαμβάνετε νέες προτάσεις.')).toBeTruthy();
      expect(host.getByText('Θέλετε να περάσετε εκτός σύνδεσης;')).toBeTruthy();
      expect(host.queryByText(/μείνε|παραμείνε|διαταράσσ/iu)).toBeNull();
    });

    it('Last call in Greek (row 237)', async () => {
      await i18n.changeLanguage('el');
      mockUserStatus = UserStatus.Online;
      const { host, ask } = draw();

      ask(UserStatus.LastCall);

      expect(
        host.getByText(
          'Περνάτε εκτός σύνδεσης μόλις αποδεχτείτε την επόμενη παραγγελία.',
        ),
      ).toBeTruthy();
    });

    it('asks nothing for the current status, or for Last call from Offline', () => {
      const { host, ask } = draw();

      ask(UserStatus.Offline);
      ask(UserStatus.LastCall);

      expect(host.queryByTestId('dialog')).toBeNull();
    });
  });

  describe('the answer', () => {
    it('Cancel changes nothing and checks nothing', async () => {
      const { host, ask, press } = draw();
      ask(UserStatus.Online);

      await press('Cancel');

      expect(order).toEqual([]);
      expect(mockUpdateStatus).not.toHaveBeenCalled();
      expect(host.queryByTestId('dialog')).toBeNull();
    });

    it("Android's back changes nothing", async () => {
      const { host, ask } = draw();
      ask(UserStatus.Online);
      await act(async () => {
        jest.advanceTimersByTime(DIALOG_GUARD_MS);
      });
      await act(async () => {
        host
          .UNSAFE_getByType(require('react-native').Modal)
          .props.onRequestClose();
      });

      expect(order).toEqual([]);
      expect(host.queryByTestId('dialog')).toBeNull();
    });

    it('Online checks the location first, then the alert permissions, then sets it', async () => {
      const { ask, press } = draw();
      ask(UserStatus.Online);

      await press('Go Online');

      expect(order).toEqual(['location', 'alerts', 'set:ONLINE']);
      expect(mockRequestLocationPermission).toHaveBeenCalledTimes(1);
    });

    it('location refused: nothing else is asked and the status stays', async () => {
      jest
        .spyOn(locationForOnline, 'confirmLocationForOnline')
        .mockResolvedValue(false);
      const { ask, press } = draw();
      ask(UserStatus.Online);

      await press('Go Online');

      expect(order).toEqual([]);
      expect(mockUpdateStatus).not.toHaveBeenCalled();
    });

    it.each([
      [UserStatus.LastCall, 'Confirm Last Call'],
      [UserStatus.Offline, 'Go offline'],
    ])('%s is set at once, with no Online checks', async (status, yes) => {
      mockUserStatus = UserStatus.Online;
      const { ask, press } = draw();
      ask(status);

      await press(yes);

      expect(order).toEqual([`set:${status}`]);
    });

    it('a rider who logged out while the question was open is not put Online', async () => {
      const { ask, press } = draw();
      ask(UserStatus.Online);
      queryClient.removeQueries({ queryKey: [QueryKeys.user] });

      await press('Go Online');

      expect(mockUpdateStatus).not.toHaveBeenCalled();
    });

    it('nor one who logs out while the location question of going Online is open', async () => {
      jest
        .spyOn(goOnlineChecks, 'prepareToGoOnline')
        .mockImplementation(async () => {
          queryClient.removeQueries({ queryKey: [QueryKeys.user] });
        });
      const { ask, press } = draw();
      ask(UserStatus.Online);

      await press('Go Online');

      expect(mockUpdateStatus).not.toHaveBeenCalled();
    });

    it('a location check that throws is caught and logged, and the status stays', async () => {
      const broken = new Error('no location service');
      jest
        .spyOn(locationForOnline, 'confirmLocationForOnline')
        .mockRejectedValue(broken);
      const log = jest.spyOn(console, 'log').mockImplementation(() => {});
      const { ask, press } = draw();
      ask(UserStatus.Online);

      await press('Go Online');

      expect(log).toHaveBeenCalledWith('Could not change the status', broken);
      expect(mockUpdateStatus).not.toHaveBeenCalled();
    });
  });
});
