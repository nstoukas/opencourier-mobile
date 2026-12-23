import React from 'react';
import { Linking, Platform } from 'react-native';
import {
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

  it('on Android "never_ask_again" (blocked) Allow opens settings via Linking.openSettings (AC-15)', async () => {
    jest.spyOn(permissionsUtil, 'isLocationGranted').mockResolvedValue(false);
    jest
      .spyOn(permissionsUtil, 'isNotificationsGranted')
      .mockResolvedValue(false);

    Platform.OS = 'android';
    jest
      .spyOn(permissionsUtil, 'requestAndroidLocation')
      .mockResolvedValue('blocked');

    render(<Permissions navigation={mockNavigation} route={{} as any} />);

    const allowButtons = await screen.findAllByText(
      i18n.t('translations:allow'),
    );
    fireEvent.press(allowButtons[0]);

    await waitFor(() => {
      expect(openSettingsSpy).toHaveBeenCalledTimes(1);
    });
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
        .mockResolvedValue(false);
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
