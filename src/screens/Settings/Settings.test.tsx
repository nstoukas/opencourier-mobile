import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState } from 'react';
import { Platform, Switch } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render as renderBare,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SettingsScreen, SETTINGS_ROWS } from './Settings';
import { fetchEmergencyContact } from '@app/services/account/accountApi';
import { MainScreens } from '@app/navigation/main/types';
import i18n from '@app/localization/i18n';
import { MapLinkingOptions, SettingsOptions } from '@app/types/types';
import { OrderSetting } from '@app/types/enums';
import * as mapPreferences from '@app/services/mapPreferences';
import useUser from '@app/hooks/useUser';
import { useRingCheck } from '@app/hooks/useRingCheck';

jest.mock('@app/hooks/useUser');
jest.mock('@app/hooks/useRingCheck');
jest.mock('@app/services/account/accountApi', () => ({
  fetchEmergencyContact: jest.fn(),
}));

const mockFetchContact = fetchEmergencyContact as jest.Mock;
const AUTO_ROW = `setting-${SettingsOptions.autoAccept}`;
const CONTACT_ROW = `setting-${SettingsOptions.emergencyContact}`;

let queryClient: QueryClient;
const render = (ui: React.ReactElement) =>
  renderBare(ui, {
    // The contact is read with React Query, so the screen needs a client.
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });

describe('SettingsScreen (Row 84: settings trimmed to six, wishlist item 35)', () => {
  let focusListeners: Array<() => void> = [];
  const mockNavigation: any = {
    navigate: jest.fn(),
    addListener: jest.fn((event: string, callback: () => void) => {
      if (event === 'focus') {
        focusListeners.push(callback);
      }
      return () => {
        focusListeners = focusListeners.filter(cb => cb !== callback);
      };
    }),
  };

  const mockUpdateDeliverySettings = jest.fn();
  let mockUser: any;
  let mockIsSavingDeliverySetting = false;
  let mockRingCheckItems: any = null;

  beforeEach(() => {
    jest.clearAllMocks();
    focusListeners = [];
    mockUser = {
      id: 'rider-1',
      deliverySetting: OrderSetting.manual,
    };
    mockIsSavingDeliverySetting = false;
    mockRingCheckItems = [
      { id: 'notifications', problem: null },
      { id: 'offer_alerts', problem: null },
      { id: 'full_screen', problem: null },
      { id: 'sound', problem: null },
      { id: 'battery', problem: null },
    ];

    (useUser as jest.Mock).mockImplementation(() => ({
      user: mockUser,
      updateDeliverySettings: mockUpdateDeliverySettings,
      isSavingDeliverySetting: mockIsSavingDeliverySetting,
    }));

    (useRingCheck as jest.Mock).mockImplementation(() => ({
      items: mockRingCheckItems,
      recheck: jest.fn(),
    }));

    jest.spyOn(mapPreferences, 'getNavigationApp').mockResolvedValue(null);
    // Never answers, unless a test says otherwise.
    mockFetchContact.mockReturnValue(new Promise(() => {}));
    queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    jest.restoreAllMocks();
  });

  it('SETTINGS_ROWS contains exactly six rows in order', () => {
    expect(SETTINGS_ROWS).toEqual([
      SettingsOptions.language,
      SettingsOptions.navigation,
      SettingsOptions.offerSound,
      SettingsOptions.autoAccept,
      SettingsOptions.emergencyContact,
      SettingsOptions.ringCheck,
    ]);
    expect(SETTINGS_ROWS.length).toBe(6);
  });

  it('draws the six rows in order (AC-8)', () => {
    render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);

    const ids = screen.getAllByTestId(/^setting-/).map(row => row.props.testID);
    expect(Array.from(new Set(ids))).toEqual(
      SETTINGS_ROWS.map(row => `setting-${row}`),
    );
  });

  it('renders all six settings rows and none of the removed ones', () => {
    render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);

    // Only the six SETTINGS_ROWS are drawn.
    const rowIds = screen
      .getAllByTestId(/^setting-/)
      .map(row => row.props.testID);
    expect(Array.from(new Set(rowIds))).toEqual(
      SETTINGS_ROWS.map(row => `setting-${row}`),
    );

    // The six kept settings titles
    for (const row of SETTINGS_ROWS) {
      const translated = i18n.t(`translations:${row}`);
      expect(screen.getByText(translated)).toBeTruthy();
    }

    // Removed upstream settings must not render (checked as literals because their
    // translation keys were deleted in Row 436).
    const removedLabels = [
      'Specify Operating',
      'Vehicle Type',
      'Verification',
      'Notifications',
      'Ειδοποιήσεις',
      'Cash on Delivery',
      'Shift Availability',
      'Account Information',
      'Theme',
      'Θέμα',
      'Cuisine Types',
      'Είδη κουζίνας',
      'Restaurant Types',
      'Είδη καταστημάτων',
      'Order Types',
      'Είδη παραγγελιών',
      'Weight Order',
      'Βάρος παραγγελίας',
    ];
    for (const label of removedLabels) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });

  describe('navigation row', () => {
    it('shows "Ask every time" when no app is saved', async () => {
      jest.spyOn(mapPreferences, 'getNavigationApp').mockResolvedValue(null);
      const { findByText } = render(
        <SettingsScreen navigation={mockNavigation} route={{} as any} />,
      );
      expect(await findByText('Ask every time')).toBeTruthy();
    });

    it('shows "Google Maps" when Google Maps is saved', async () => {
      jest
        .spyOn(mapPreferences, 'getNavigationApp')
        .mockResolvedValue(MapLinkingOptions.google);
      const { findByText } = render(
        <SettingsScreen navigation={mockNavigation} route={{} as any} />,
      );
      expect(await findByText('Google Maps')).toBeTruthy();
    });

    it('shows "Waze" when Waze is saved', async () => {
      jest
        .spyOn(mapPreferences, 'getNavigationApp')
        .mockResolvedValue(MapLinkingOptions.waze);
      const { findByText } = render(
        <SettingsScreen navigation={mockNavigation} route={{} as any} />,
      );
      expect(await findByText('Waze')).toBeTruthy();
    });

    it('re-reads navigation app on focus event', async () => {
      const getAppSpy = jest
        .spyOn(mapPreferences, 'getNavigationApp')
        .mockResolvedValue(null);

      const { findByText, queryByText } = render(
        <SettingsScreen navigation={mockNavigation} route={{} as any} />,
      );
      expect(await findByText('Ask every time')).toBeTruthy();

      getAppSpy.mockResolvedValue(MapLinkingOptions.google);
      await act(async () => {
        focusListeners.forEach(listener => listener());
      });

      expect(await findByText('Google Maps')).toBeTruthy();
      expect(queryByText('Ask every time')).toBeNull();
    });
  });

  describe('row navigation', () => {
    it('navigates to LanguageScreen on language tap', () => {
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      fireEvent.press(screen.getByText(i18n.t('translations:language')));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.LanguageScreen,
      );
    });

    it('navigates to NavigationScreen on navigation tap', () => {
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      fireEvent.press(
        screen.getByText(i18n.t(`translations:${SettingsOptions.navigation}`)),
      );
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.NavigationScreen,
      );
    });

    it('navigates to OfferSound on offer sound tap', () => {
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      fireEvent.press(screen.getByText(i18n.t('translations:offer_sound')));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.OfferSound,
      );
    });

    it('navigates to EmergencyContact on emergency contact tap', () => {
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      fireEvent.press(
        screen.getByText(i18n.t('translations:emergency_contact')),
      );
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.EmergencyContact,
      );
    });

    it('navigates to RingCheck on ring check tap', () => {
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      fireEvent.press(screen.getByText(i18n.t('translations:ring_check')));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RingCheck,
      );
    });

    it('leaves the bottom edge to the tabs under it (spec 0088)', () => {
      const { UNSAFE_getByType } = render(
        <SettingsScreen navigation={mockNavigation} route={{} as any} />,
      );
      expect(UNSAFE_getByType(SafeAreaView).props.edges).toEqual([
        'top',
        'right',
        'left',
      ]);
    });

    it('has no back button, being a tab (spec 0088, AC-10)', () => {
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      expect(screen.queryByTestId('screen-back')).toBeNull();
    });
  });

  describe('auto accept setting', () => {
    const show = () =>
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
    const row = () => screen.getByTestId(AUTO_ROW);
    const knob = () => screen.UNSAFE_getByType(Switch);

    it('shows switch reflecting server state (off when manual)', () => {
      show();
      expect(row().props.accessibilityRole).toBe('switch');
      expect(row().props.accessibilityState.checked).toBe(false);
      expect(knob().props.value).toBe(false);
    });

    it('shows switch reflecting server state (on when auto_accept)', () => {
      mockUser.deliverySetting = OrderSetting.auto_accept;
      show();
      expect(row().props.accessibilityState.checked).toBe(true);
      expect(knob().props.value).toBe(true);
    });

    it('a tap on the row calls updateDeliverySettings with the new setting, and opens no screen', () => {
      show();
      fireEvent.press(row());

      expect(mockUpdateDeliverySettings).toHaveBeenCalledWith(
        OrderSetting.auto_accept,
      );
      expect(mockNavigation.navigate).not.toHaveBeenCalled();
    });

    it('turns it off again from on', () => {
      mockUser.deliverySetting = OrderSetting.auto_accept;
      show();
      fireEvent.press(row());
      expect(mockUpdateDeliverySettings).toHaveBeenCalledWith(
        OrderSetting.manual,
      );
    });

    it('two quick taps send one change, and the switch shows the choice while it is on its way (AC-8)', () => {
      (useUser as jest.Mock).mockImplementation(() => {
        const [saving, setSaving] = useState(false);
        return {
          user: mockUser,
          updateDeliverySettings: (value: OrderSetting) => {
            mockUpdateDeliverySettings(value);
            setSaving(true);
          },
          isSavingDeliverySetting: saving,
        };
      });
      show();

      fireEvent.press(row());
      fireEvent.press(row());

      expect(mockUpdateDeliverySettings).toHaveBeenCalledTimes(1);
      expect(knob().props.value).toBe(true);
      expect(row().props.accessibilityState).toEqual({
        disabled: true,
        checked: true,
      });
    });

    it('ignores taps and disables switch while save is in flight (isSavingDeliverySetting)', () => {
      mockIsSavingDeliverySetting = true;
      show();
      expect(row().props.accessibilityState.disabled).toBe(true);
      expect(knob().props.disabled).toBe(true);

      fireEvent.press(row());
      expect(mockUpdateDeliverySettings).not.toHaveBeenCalled();
    });

    it('disables switch when no user is loaded', () => {
      mockUser = undefined;
      show();
      expect(row().props.accessibilityState.disabled).toBe(true);
      fireEvent.press(row());
      expect(mockUpdateDeliverySettings).not.toHaveBeenCalled();
    });
  });

  describe('emergency contact line (spec 0089, AC-9)', () => {
    const show = () =>
      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
    const spoken = () =>
      screen.getByTestId(CONTACT_ROW).props.accessibilityLabel;
    const title = () => i18n.t('translations:emergency_contact');
    const todaysLine = () => i18n.t('translations:emergency_contact_more');
    const focus = () =>
      act(async () => {
        focusListeners.forEach(listener => listener());
      });

    it("shows the contact's name", async () => {
      mockFetchContact.mockResolvedValue({
        name: 'Maria Rider',
        phone: '+306922222222',
      });
      show();
      await screen.findByText('Maria Rider');
      expect(spoken()).toBe(`${title()}, Maria Rider`);
      expect(screen.queryByText(/6922222222/)).toBeNull();
    });

    it('says "Set" for a phone with no name, and never shows the number', async () => {
      mockFetchContact.mockResolvedValue({
        name: null,
        phone: '+306922222222',
      });
      show();
      await screen.findByText('Set');
      expect(spoken()).toBe(`${title()}, Set`);
      expect(screen.queryByText(/6922222222/)).toBeNull();
    });

    it('says "Not set" when nobody is stored', async () => {
      mockFetchContact.mockResolvedValue({ name: null, phone: null });
      show();
      await screen.findByText('Not set');
    });

    it("shows today's line while it has never been read", () => {
      show();
      expect(spoken()).toBe(`${title()}, ${todaysLine()}`);
    });

    it("shows today's line when the read fails", async () => {
      mockFetchContact.mockRejectedValue(new Error('offline'));
      show();
      // One try and one retry.
      await waitFor(() => expect(mockFetchContact).toHaveBeenCalledTimes(2));
      await act(async () => {});
      expect(spoken()).toBe(`${title()}, ${todaysLine()}`);
    });

    it('reads again each time Settings comes to the front, and a failed read keeps the last answer', async () => {
      mockFetchContact.mockResolvedValueOnce({
        name: 'Maria Rider',
        phone: null,
      });
      show();
      await screen.findByText('Maria Rider');

      mockFetchContact.mockResolvedValueOnce({
        name: 'Eleni Rider',
        phone: null,
      });
      await focus();
      await screen.findByText('Eleni Rider');

      mockFetchContact.mockRejectedValue(new Error('offline'));
      await focus();
      await waitFor(() => expect(mockFetchContact).toHaveBeenCalledTimes(4));
      await act(async () => {});
      expect(screen.getByText('Eleni Rider')).toBeTruthy();
    });

    it('keeps the contact under its own key only', async () => {
      mockFetchContact.mockResolvedValue({ name: 'Maria Rider', phone: null });
      show();
      await screen.findByText('Maria Rider');
      expect(
        queryClient
          .getQueryCache()
          .getAll()
          .map(query => query.queryKey),
      ).toEqual([['emergencyContact']]);
    });
  });

  describe('ring check subtitle', () => {
    const setAndroidMaker = (manufacturer: string) => {
      jest.replaceProperty(Platform, 'OS', 'android');
      jest.spyOn(Platform, 'constants', 'get').mockReturnValue({
        Manufacturer: manufacturer,
      } as typeof Platform.constants);
    };

    it('shows "Checking..." when ring check items is null', () => {
      (useRingCheck as jest.Mock).mockImplementation(() => ({
        items: null,
        recheck: jest.fn(),
      }));

      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      expect(
        screen.getByText(i18n.t('translations:ring_check_checking')),
      ).toBeTruthy();
    });

    it('shows "Ready to ring" on a Google phone when all checks pass (Row 437)', () => {
      setAndroidMaker('Google');
      (useRingCheck as jest.Mock).mockImplementation(() => ({
        items: [
          { id: 'notifications', problem: null },
          { id: 'sound', problem: null },
        ],
        recheck: jest.fn(),
      }));

      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      expect(
        screen.getByText(i18n.t('translations:ring_check_all_good')),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_we_can')),
      ).toBeNull();
    });

    it('shows ring_check_all_we_can and never ring_check_all_good on a Xiaomi with all fine (Row 437)', () => {
      setAndroidMaker('Xiaomi');
      (useRingCheck as jest.Mock).mockImplementation(() => ({
        items: [
          { id: 'notifications', problem: null },
          { id: 'offer_alerts', problem: null },
          { id: 'full_screen', problem: null },
          { id: 'sound', problem: null },
          { id: 'battery', problem: null },
        ],
        recheck: jest.fn(),
      }));

      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      expect(
        screen.getByText(i18n.t('translations:ring_check_all_we_can')),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_good')),
      ).toBeNull();
    });

    it('shows "Needs fixing" on a Xiaomi when at least one check finds a problem (Row 437)', () => {
      setAndroidMaker('Xiaomi');
      (useRingCheck as jest.Mock).mockImplementation(() => ({
        items: [
          { id: 'notifications', problem: 'notifications_off' },
          { id: 'sound', problem: null },
        ],
        recheck: jest.fn(),
      }));

      render(<SettingsScreen navigation={mockNavigation} route={{} as any} />);
      expect(
        screen.getByText(i18n.t('translations:ring_check_needs_fixing')),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_we_can')),
      ).toBeNull();
    });
  });
});
