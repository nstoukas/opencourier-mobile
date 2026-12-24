import React from 'react';
import { Linking, Platform } from 'react-native';
import {
  act,
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react-native';
import { StackActions } from '@react-navigation/native';
import { Permissions } from './Permissions';
import * as permissionsUtil from '@app/utilities/permissions';
import * as ringCheck from '@app/services/ringCheck';
import { MainScreens } from '@app/navigation/main/types';
import i18n from '@app/localization/i18n';

describe('Permissions screen (spec 0039, AC-15, decision 17.22, Clause 4)', () => {
  let openSettingsSpy: jest.SpyInstance;
  const originalPlatform = Platform.OS;

  const mockNavigation: any = {
    dispatch: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockImplementation(() => Promise.resolve() as any);
    jest
      .spyOn(permissionsUtil, 'isApproximateLocationOnly')
      .mockResolvedValue(false);
  });

  afterEach(() => {
    cleanup();
    openSettingsSpy.mockRestore();
    Platform.OS = originalPlatform;
  });

  it('if both location and notifications are already granted, immediately navigates to Home (AC-15)', async () => {
    jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(true);
    jest
      .spyOn(permissionsUtil, 'isNotificationsGranted')
      .mockResolvedValue(true);

    render(<Permissions navigation={mockNavigation} route={{} as any} />);

    await waitFor(() => {
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(
        StackActions.replace(MainScreens.Tabs),
      );
    });
  });

  it('renders permission cards when at least one permission is not granted', async () => {
    jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(false);
    jest
      .spyOn(permissionsUtil, 'isNotificationsGranted')
      .mockResolvedValue(true);

    render(<Permissions navigation={mockNavigation} route={{} as any} />);

    await waitFor(() => {
      expect(
        screen.getByText(i18n.t('translations:permission_location_title')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:permission_notifications_title')),
      ).toBeTruthy();
    });

    // Continue button is present
    expect(screen.getByText(i18n.t('translations:continue'))).toBeTruthy();
  });

  it('Continue always navigates to Home (AC-15)', async () => {
    jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(false);
    jest
      .spyOn(permissionsUtil, 'isNotificationsGranted')
      .mockResolvedValue(false);

    render(<Permissions navigation={mockNavigation} route={{} as any} />);

    const continueButton = await screen.findByText(
      i18n.t('translations:continue'),
    );
    fireEvent.press(continueButton);

    expect(mockNavigation.dispatch).toHaveBeenCalledWith(
      StackActions.replace(MainScreens.Tabs),
    );
  });

  it('Allow shows "Allowed" once permission is granted (AC-15)', async () => {
    jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(false);
    jest
      .spyOn(permissionsUtil, 'isNotificationsGranted')
      .mockResolvedValue(false);

    Platform.OS = 'android';
    jest
      .spyOn(permissionsUtil, 'requestAndroidLocation')
      .mockResolvedValue('granted');

    render(<Permissions navigation={mockNavigation} route={{} as any} />);

    // Initially "Allow" buttons are shown
    const allowButtons = await screen.findAllByText(
      i18n.t('translations:allow'),
    );
    expect(allowButtons.length).toBeGreaterThanOrEqual(1);

    // Tap Allow on location
    fireEvent.press(allowButtons[0]);

    // Shows "Allowed"
    await waitFor(() => {
      expect(screen.getByText(i18n.t('translations:allowed'))).toBeTruthy();
    });
  });

  // Row 381: after "don't ask again" the card says how, and the settings open only on a tap.
  describe('a permission Android asks no more about (row 381)', () => {
    const LOCATION = "Allow location in the phone's settings.";
    const NOTIFICATIONS = "Allow notifications in the phone's settings.";
    const ASKS = {
      location: () => jest.spyOn(permissionsUtil, 'requestAndroidLocation'),
      notifications: () => jest.spyOn(permissionsUtil, 'requestNotifications'),
    };

    const draw = async () => {
      Platform.OS = 'android';
      jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(false);
      jest
        .spyOn(permissionsUtil, 'isNotificationsGranted')
        .mockResolvedValue(false);
      render(<Permissions navigation={mockNavigation} route={{} as any} />);
      await screen.findByText(i18n.t('translations:continue'));
    };
    const block = (id: 'location' | 'notifications') =>
      within(screen.getByTestId(`permission-${id}`));

    it.each([
      ['location', LOCATION],
      ['notifications', NOTIFICATIONS],
    ] as const)(
      '%s blocked: says how, and opens the settings only on a tap',
      async (id, sentence) => {
        const openFix = jest.spyOn(ringCheck, 'openFixFor').mockResolvedValue();
        const asked = ASKS[id]().mockResolvedValue('blocked');
        await draw();

        fireEvent.press(block(id).getByText('Allow'));

        expect(await block(id).findByText(sentence)).toBeTruthy();
        expect(block(id).queryByText('Allow')).toBeNull();
        expect(openSettingsSpy).not.toHaveBeenCalled();
        expect(openFix).not.toHaveBeenCalled();

        fireEvent.press(block(id).getByText('Open settings'));

        if (id === 'location') {
          expect(openSettingsSpy).toHaveBeenCalledTimes(1);
        } else {
          expect(openFix).toHaveBeenCalledWith('notifications_off');
        }
        expect(asked).toHaveBeenCalledTimes(1);
      },
    );

    it.each([
      ['location', LOCATION],
      ['notifications', NOTIFICATIONS],
    ] as const)(
      '%s refused in the ordinary way can be asked again',
      async (id, sentence) => {
        const asked = ASKS[id]().mockResolvedValue('denied');
        await draw();

        await act(async () => {
          fireEvent.press(block(id).getByText('Allow'));
        });
        await act(async () => {
          fireEvent.press(block(id).getByText('Allow'));
        });

        expect(asked).toHaveBeenCalledTimes(2);
        expect(block(id).queryByText(sentence)).toBeNull();
        expect(block(id).queryByText('Open settings')).toBeNull();
        expect(openSettingsSpy).not.toHaveBeenCalled();
      },
    );
  });

  describe('precise location sentence under location card (decision 17.22, Clause 4)', () => {
    it('shows the precise sentence under location card when only approximate is allowed', async () => {
      jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(false);
      jest
        .spyOn(permissionsUtil, 'isNotificationsGranted')
        .mockResolvedValue(false);
      jest
        .spyOn(permissionsUtil, 'isApproximateLocationOnly')
        .mockResolvedValue(true);

      render(<Permissions navigation={mockNavigation} route={{} as any} />);

      await waitFor(() => {
        expect(
          screen.getByText(
            'Choose Precise location: dispatch and arrival need it.',
          ),
        ).toBeTruthy();
      });
    });

    it('does NOT show the precise sentence when location is allowed', async () => {
      jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(true);
      jest
        .spyOn(permissionsUtil, 'isNotificationsGranted')
        .mockResolvedValue(false);
      jest
        .spyOn(permissionsUtil, 'isApproximateLocationOnly')
        .mockResolvedValue(false);

      render(<Permissions navigation={mockNavigation} route={{} as any} />);

      await waitFor(() => {
        expect(
          screen.getByText(i18n.t('translations:permission_location_title')),
        ).toBeTruthy();
      });

      expect(
        screen.queryByText(
          'Choose Precise location: dispatch and arrival need it.',
        ),
      ).toBeNull();
    });
  });
  describe('the new page (spec 0093, AC-14)', () => {
    const PRECISE = 'Choose Precise location: dispatch and arrival need it.';
    const draw = async (
      location: boolean,
      notifications: boolean,
      approximate = false,
    ) => {
      jest
        .spyOn(permissionsUtil, 'isLocationGranted')
        .mockResolvedValue(location);
      jest
        .spyOn(permissionsUtil, 'isNotificationsGranted')
        .mockResolvedValue(notifications);
      jest
        .spyOn(permissionsUtil, 'isApproximateLocationOnly')
        .mockResolvedValue(approximate);
      render(<Permissions navigation={mockNavigation} route={{} as any} />);
      await screen.findByText(i18n.t('translations:continue'));
    };
    const block = (id: 'location' | 'notifications') =>
      within(screen.getByTestId(`permission-${id}`));

    it('has a header with no Back, one line, and for each a name, one reason and Allow', async () => {
      await draw(false, false);

      expect(screen.getByText('Before you ride')).toBeTruthy();
      expect(screen.queryByTestId('screen-back')).toBeNull();
      expect(screen.getByText('Two things the app needs.')).toBeTruthy();
      expect(block('location').getByText('Location')).toBeTruthy();
      expect(block('location').getByText(/never to watch you\.$/)).toBeTruthy();
      expect(
        block('notifications').getByText(
          'New offers ring even when the app is closed.',
        ),
      ).toBeTruthy();
      // Two buttons say "Allow": a screen reader hears which is which.
      expect(screen.getByLabelText('Allow, Location')).toBeTruthy();
      expect(screen.getByLabelText('Allow, Notifications')).toBeTruthy();
    });

    it('allowed: a green tag in place of the reason and the button', async () => {
      await draw(true, false);

      expect(block('location').getByText('Allowed')).toBeTruthy();
      expect(block('location').queryByText(/never to watch you/)).toBeNull();
      expect(block('location').queryByText('Allow')).toBeNull();
      expect(block('notifications').getByText('Allow')).toBeTruthy();
    });

    it('only Approximate: the yellow box stands in place of the reason, with Allow still there', async () => {
      await draw(false, false, true);

      expect(block('location').getByText(PRECISE)).toBeTruthy();
      expect(block('location').queryByText(/never to watch you/)).toBeNull();
      expect(block('location').getByText('Allow')).toBeTruthy();
      // The box is location's alone.
      expect(block('notifications').queryByText(PRECISE)).toBeNull();
    });

    it('Continue works when both Allows were refused', async () => {
      Platform.OS = 'android';
      const askLocation = jest
        .spyOn(permissionsUtil, 'requestAndroidLocation')
        .mockResolvedValue('denied');
      const askNotifications = jest
        .spyOn(permissionsUtil, 'requestNotifications')
        .mockResolvedValue('denied');
      await draw(false, false);

      fireEvent.press(screen.getByLabelText('Allow, Location'));
      fireEvent.press(screen.getByLabelText('Allow, Notifications'));
      await waitFor(() => {
        expect(askLocation).toHaveBeenCalled();
        expect(askNotifications).toHaveBeenCalled();
      });
      expect(screen.queryByText('Allowed')).toBeNull();

      fireEvent.press(screen.getByText(i18n.t('translations:continue')));
      expect(mockNavigation.dispatch).toHaveBeenCalledWith(
        StackActions.replace(MainScreens.Tabs),
      );
    });
  });
});
