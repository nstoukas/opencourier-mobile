import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { waitFor } from '@testing-library/react-native';
import { Alert, Linking, Text, TouchableOpacity } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Geolocation from 'react-native-geolocation-service';
import { SideMenuItem, UserStatus } from '@app/types/types';
import { RootScreen } from '@app/navigation/types';
import {
  resetModalCallbacksForTests,
  runStatusConfirm,
} from '@app/navigation/modalCallbacks';
import * as locationForOnline from '@app/services/locationForOnline';
import { DrawerScreens } from '@app/navigation/drawer/types';
import { LOGOUT_OFFLINE_TIMEOUT_MS } from '@app/utilities/constants';
import * as jobStepOutbox from '@app/services/jobStepOutbox';
import * as queryPersistence from '@app/services/queryPersistence';
import * as sosStore from '@app/services/sosStore';
import i18n from '@app/localization/i18n';

// Mock dependencies of SideMenu
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@react-navigation/drawer', () => {
  const { View } = require('react-native');
  return {
    DrawerContentScrollView: ({ children }: { children: React.ReactNode }) => (
      <View testID="drawer-scroll">{children}</View>
    ),
  };
});

const mockSetUserStatus = jest.fn();
const mockLogout = jest.fn();
const mockUnregisterThisPhone = jest.fn();
const mockDefaultUserData = {
  id: 'courier-1',
  status: 'ONLINE',
  deliverySetting: 'MANUAL',
  name: 'Courier User',
  firstName: 'Testing',
};
let mockUserData: any = mockDefaultUserData;

jest.mock('@app/services/offerPush/registration', () => ({
  unregisterThisPhone: (...args: any[]) => mockUnregisterThisPhone(...args),
}));

jest.mock('@app/services/service', () => ({
  services: {
    userService: {
      setUserStatus: (...args: any[]) => mockSetUserStatus(...args),
    },
    logout: () => mockLogout(),
  },
}));

const mockUpdateStatus = jest.fn();
jest.mock('@app/hooks/useUser', () => () => ({
  user: mockUserData,
  updateStatus: (...args: any[]) => mockUpdateStatus(...args),
  updateDeliverySettings: jest.fn(),
}));

const mockRequestLocationPermission = jest.fn();
let mockLocationPermission = false;
jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: mockLocationPermission,
    requestLocationPermission: () => mockRequestLocationPermission(),
  }),
}));

import { SideMenu } from './SideMenu';
import { SideMenuItemPlain } from '@app/components/SideMenuItemPlain/SideMenuItemPlain';
import { SideMenuItemSwitch } from '@app/components/SideMenuItemSwitch/SideMenuItemSwitch';
import { UserStatusSelector } from '@app/components/UserStatusSelector/UserStatusSelector';

describe('SideMenu logout (spec 0002, AC-6; spec 0009, AC-8, AC-11)', () => {
  let queryClient: QueryClient;
  let alertSpy: jest.SpyInstance;
  let resetQueriesSpy: jest.SpyInstance;
  let multiRemoveSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUnregisterThisPhone.mockResolvedValue(undefined);
    mockSetUserStatus.mockResolvedValue({});
    mockLogout.mockReturnValue(undefined);

    // Row 158: gcTime Infinity, so no garbage collection timer outlives the test and the Jest worker can exit.

    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
      },
    });

    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    resetQueriesSpy = jest.spyOn(queryClient, 'resetQueries');
    multiRemoveSpy = jest.spyOn(AsyncStorage, 'multiRemove');
  });

  let renderedComponents: renderer.ReactTestRenderer[] = [];

  afterEach(async () => {
    alertSpy.mockRestore();
    act(() => {
      while (renderedComponents.length) {
        renderedComponents.pop()?.unmount();
      }
    });
    await act(async () => {});
    queryClient.clear();
  });

  const renderSideMenu = (nav?: any) => {
    const mockNavigation: any = nav ?? {
      navigate: jest.fn(),
      closeDrawer: jest.fn(),
    };

    const tree = renderer.create(
      <QueryClientProvider client={queryClient}>
        <SideMenu {...({ navigation: mockNavigation } as any)} />
      </QueryClientProvider>,
    );
    renderedComponents.push(tree);
    return tree;
  };

  it('refuses logout with an alert naming the count when rider has waiting steps, and does not call logout (AC-8)', async () => {
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(3);

    const component = renderSideMenu();

    const plainItems = component.root.findAllByType(SideMenuItemPlain);
    const logoutItem = plainItems.find(
      item => item.props.item === SideMenuItem.Logout,
    );
    expect(logoutItem).toBeDefined();

    act(() => {
      logoutItem!.props.onPress(SideMenuItem.Logout);
    });

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });
    expect(alertSpy).toHaveBeenCalledWith(
      i18n.t('translations:logout_waiting_title'),
      i18n.t('translations:logout_waiting_body', { count: 3 }),
    );

    expect(mockUnregisterThisPhone).not.toHaveBeenCalled();
    expect(mockSetUserStatus).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();
    expect(multiRemoveSpy).not.toHaveBeenCalled();
  });

  it('fails closed when waitingCount rejects: shows alert that phone could not check, logout is not called, and no confirmation is offered (AC-8)', async () => {
    jest
      .spyOn(jobStepOutbox, 'waitingCount')
      .mockRejectedValue(new Error('Storage failure'));

    const component = renderSideMenu();

    const plainItems = component.root.findAllByType(SideMenuItemPlain);
    const logoutItem = plainItems.find(
      item => item.props.item === SideMenuItem.Logout,
    );
    expect(logoutItem).toBeDefined();

    act(() => {
      logoutItem!.props.onPress(SideMenuItem.Logout);
    });

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });
    expect(alertSpy).toHaveBeenCalledWith(
      i18n.t('translations:logout_waiting_title'),
      i18n.t('translations:logout_outbox_unreadable'),
    );
    // No confirmation buttons offered (alert called with title and message only)
    expect(alertSpy.mock.calls[0][2]).toBeUndefined();

    expect(mockUnregisterThisPhone).not.toHaveBeenCalled();
    expect(mockSetUserStatus).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();
    expect(multiRemoveSpy).not.toHaveBeenCalled();
  });

  it('sets rider Offline before clearing session on logout and calls clearSavedQueries when no steps wait (AC-8, AC-11)', async () => {
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
    const clearSavedQueriesSpy = jest.spyOn(
      queryPersistence,
      'clearSavedQueries',
    );

    const executionOrder: string[] = [];

    mockUnregisterThisPhone.mockImplementation(async () => {
      executionOrder.push('unregisterThisPhone');
    });

    mockSetUserStatus.mockImplementation(async (status: UserStatus) => {
      executionOrder.push(`setUserStatus:${status}`);
      return {};
    });

    multiRemoveSpy.mockImplementation(async (keys: string[]) => {
      executionOrder.push(`multiRemove:${keys.join(',')}`);
    });

    mockLogout.mockImplementation(() => {
      executionOrder.push('logout');
    });

    resetQueriesSpy.mockImplementation(async () => {
      executionOrder.push('resetQueries');
    });

    const component = renderSideMenu();

    // Find the Logout item
    const plainItems = component.root.findAllByType(SideMenuItemPlain);
    const logoutItem = plainItems.find(
      item => item.props.item === SideMenuItem.Logout,
    );
    expect(logoutItem).toBeDefined();

    // Press Logout
    act(() => {
      logoutItem!.props.onPress(SideMenuItem.Logout);
    });

    // Confirmation Alert shown (row 237: title, body and button say what logging out does, not "Yes").
    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });
    expect(alertSpy.mock.calls[0][0]).toBe('Log out?');
    expect(alertSpy.mock.calls[0][1]).toBe(
      'You go Offline and this phone gets no offers until you log in again.',
    );
    const alertButtons = alertSpy.mock.calls[0][2];
    const logoutButton = alertButtons.find(
      (btn: any) => btn.text === 'Log out',
    );
    expect(logoutButton).toBeDefined();
    expect(alertButtons.find((btn: any) => btn.text === 'Yes')).toBeUndefined();

    // Confirm logout
    await act(async () => {
      await logoutButton.onPress();
    });

    // 1. Unregisters phone first with 3s timeout (AC-1)
    expect(mockUnregisterThisPhone).toHaveBeenCalledTimes(1);
    expect(mockUnregisterThisPhone).toHaveBeenCalledWith(
      LOGOUT_OFFLINE_TIMEOUT_MS,
    );

    // 2. Sets status Offline first with 3s timeout (M5)
    expect(mockSetUserStatus).toHaveBeenCalledTimes(1);
    expect(mockSetUserStatus).toHaveBeenCalledWith(UserStatus.Offline, {
      timeoutMs: LOGOUT_OFFLINE_TIMEOUT_MS,
    });

    // 3. Clears storage (including refreshToken, row 66), logs out, and resets queries
    expect(multiRemoveSpy).toHaveBeenCalledWith(['token', 'refreshToken']);
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(resetQueriesSpy).toHaveBeenCalledTimes(1);
    expect(clearSavedQueriesSpy).toHaveBeenCalledTimes(1);

    // Verify strict order: unregister and Offline occur BEFORE storage clearance, logout and query cache clearance
    expect(executionOrder).toEqual([
      'unregisterThisPhone',
      'setUserStatus:OFFLINE',
      'multiRemove:token,refreshToken',
      'logout',
      'resetQueries',
      'multiRemove:queryCache',
    ]);
  });

  it('still logs out and clears session when setUserStatus fails (e.g. no network)', async () => {
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
    const clearSavedQueriesSpy = jest.spyOn(
      queryPersistence,
      'clearSavedQueries',
    );
    // Network error when attempting to go Offline
    mockSetUserStatus.mockRejectedValueOnce(
      new Error('Network request failed'),
    );

    const component = renderSideMenu();

    const plainItems = component.root.findAllByType(SideMenuItemPlain);
    const logoutItem = plainItems.find(
      item => item.props.item === SideMenuItem.Logout,
    );

    act(() => {
      logoutItem!.props.onPress(SideMenuItem.Logout);
    });

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    const alertButtons = alertSpy.mock.calls[0][2];
    const logoutButton = alertButtons.find(
      (btn: any) => btn.text === 'Log out',
    );
    expect(logoutButton).toBeDefined();

    // Confirm logout despite error
    await act(async () => {
      await logoutButton.onPress();
    });

    expect(mockSetUserStatus).toHaveBeenCalledWith(UserStatus.Offline, {
      timeoutMs: LOGOUT_OFFLINE_TIMEOUT_MS,
    });

    // AsyncStorage, logout, query reset and queryCache clear MUST still happen so user is not stuck logged in
    expect(multiRemoveSpy).toHaveBeenCalledWith(['token', 'refreshToken']);
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(resetQueriesSpy).toHaveBeenCalledTimes(1);
    expect(clearSavedQueriesSpy).toHaveBeenCalledTimes(1);
  });

  it('with a shared SOS shows "Your SOS is active" prompt first, and calls stopSosForLogout before services.logout only after "Log out anyway" (spec 0022, AC-12)', async () => {
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
    const stopSosSpy = jest
      .spyOn(sosStore, 'stopSosForLogout')
      .mockResolvedValue(undefined);
    jest.spyOn(sosStore, 'loadSosRecord').mockResolvedValue({
      clientId: 'c1',
      heldAt: 1000,
      points: [],
    });

    const executionOrder: string[] = [];
    stopSosSpy.mockImplementation(async (id: string) => {
      executionOrder.push(`stopSosForLogout:${id}`);
    });
    mockLogout.mockImplementation(() => {
      executionOrder.push('logout');
    });

    const component = renderSideMenu();
    const plainItems = component.root.findAllByType(SideMenuItemPlain);
    const logoutItem = plainItems.find(
      item => item.props.item === SideMenuItem.Logout,
    );

    act(() => {
      logoutItem!.props.onPress(SideMenuItem.Logout);
    });

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    expect(alertSpy.mock.calls[0][0]).toBe('Your SOS is active');
    expect(alertSpy.mock.calls[0][1]).toBe(
      'If you log out, your position stops being shared. The co-op still sees your SOS until they close it.',
    );

    const buttons = alertSpy.mock.calls[0][2];
    const cancelBtn = buttons.find((b: any) => b.text === 'Cancel');
    const confirmBtn = buttons.find((b: any) => b.text === 'Log out anyway');
    expect(confirmBtn).toBeDefined();

    // Cancel does not call stopSos or logout
    act(() => {
      cancelBtn.onPress?.();
    });
    expect(stopSosSpy).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();

    // Confirm calls stopSosForLogout before services.logout
    await act(async () => {
      await confirmBtn.onPress();
    });

    expect(stopSosSpy).toHaveBeenCalledWith('courier-1');
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(executionOrder).toEqual(['stopSosForLogout:courier-1', 'logout']);
  });

  it('in Greek, logout confirm says «Αποσύνδεση;», explains going offline, and labels the button «Αποσύνδεση» instead of «Ναι» (row 237)', async () => {
    jest.spyOn(jobStepOutbox, 'waitingCount').mockResolvedValue(0);
    // The SOS test above spied on loadSosRecord with a shared SOS; no SOS is active here.
    jest.spyOn(sosStore, 'loadSosRecord').mockResolvedValue(undefined);
    await act(async () => {
      await i18n.changeLanguage('el');
    });

    try {
      const component = renderSideMenu();
      const plainItems = component.root.findAllByType(SideMenuItemPlain);
      const logoutItem = plainItems.find(
        item => item.props.item === SideMenuItem.Logout,
      );

      act(() => {
        logoutItem!.props.onPress(SideMenuItem.Logout);
      });

      await waitFor(() => {
        expect(alertSpy).toHaveBeenCalledTimes(1);
      });

      expect(alertSpy.mock.calls[0][0]).toBe('Αποσύνδεση;');
      expect(alertSpy.mock.calls[0][1]).toBe(
        'Περνάτε εκτός σύνδεσης και το κινητό δεν λαμβάνει προτάσεις μέχρι να συνδεθείτε ξανά.',
      );
      const buttons = alertSpy.mock.calls[0][2];
      expect(buttons.find((b: any) => b.text === 'Αποσύνδεση')).toBeDefined();
      expect(buttons.find((b: any) => b.text === 'Ναι')).toBeUndefined();
    } finally {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });
});

describe('SideMenu Location switch (Row 67, Clause 3)', () => {
  let queryClient: QueryClient;
  let openSettingsSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
      },
    });
    openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockImplementation(() => Promise.resolve() as any);
  });

  let locationRenderedComponents: renderer.ReactTestRenderer[] = [];

  afterEach(async () => {
    openSettingsSpy.mockRestore();
    act(() => {
      while (locationRenderedComponents.length) {
        locationRenderedComponents.pop()?.unmount();
      }
    });
    await act(async () => {});
    queryClient.clear();
  });

  const renderSideMenu = (nav?: any) => {
    const mockNavigation: any = nav ?? {
      navigate: jest.fn(),
      closeDrawer: jest.fn(),
    };

    const tree = renderer.create(
      <QueryClientProvider client={queryClient}>
        <SideMenu {...({ navigation: mockNavigation } as any)} />
      </QueryClientProvider>,
    );
    locationRenderedComponents.push(tree);
    return tree;
  };

  it('switching Location switch on calls requestLocationPermission and never calls watchPosition', () => {
    const component = renderSideMenu();
    const switches = component.root.findAllByType(SideMenuItemSwitch);
    const locationSwitch = switches.find(
      s => s.props.item === SideMenuItem.Location,
    );
    expect(locationSwitch).toBeDefined();

    act(() => {
      locationSwitch!.props.onValueChange(true);
    });

    expect(mockRequestLocationPermission).toHaveBeenCalledTimes(1);
    expect(Geolocation.watchPosition).not.toHaveBeenCalled();
    expect(openSettingsSpy).not.toHaveBeenCalled();
  });

  it('switching Location switch off calls Linking.openSettings and never calls watchPosition', () => {
    const component = renderSideMenu();
    const switches = component.root.findAllByType(SideMenuItemSwitch);
    const locationSwitch = switches.find(
      s => s.props.item === SideMenuItem.Location,
    );
    expect(locationSwitch).toBeDefined();

    act(() => {
      locationSwitch!.props.onValueChange(false);
    });

    expect(openSettingsSpy).toHaveBeenCalledTimes(1);
    expect(Geolocation.watchPosition).not.toHaveBeenCalled();
    expect(mockRequestLocationPermission).not.toHaveBeenCalled();
  });

  describe('SideMenu navigation items (spec 0018, AC-13, spec 0042 AC-6)', () => {
    it('has Earnings item and pressing it navigates to DrawerScreens.Earnings, and History is gone', () => {
      const mockNav = {
        navigate: jest.fn(),
        closeDrawer: jest.fn(),
      } as any;

      const component = renderSideMenu(mockNav);
      const plainItems = component.root.findAllByType(SideMenuItemPlain);
      const itemKeys = plainItems.map(item => item.props.item);
      expect(itemKeys).not.toContain('History');

      const earningsItem = plainItems.find(
        item => item.props.item === SideMenuItem.Earnings,
      );
      expect(earningsItem).toBeDefined();

      act(() => {
        earningsItem!.props.onPress(SideMenuItem.Earnings);
      });

      expect(mockNav.navigate).toHaveBeenCalledWith(DrawerScreens.Earnings);
    });
  });
});

describe('Going Online from SideMenu status select (spec 0039, AC-16)', () => {
  let queryClient: QueryClient;
  let onlineGateComponents: renderer.ReactTestRenderer[] = [];

  beforeEach(() => {
    jest.clearAllMocks();
    mockUserData = { ...mockDefaultUserData, status: UserStatus.Offline };
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
      },
    });
  });

  afterEach(async () => {
    resetModalCallbacksForTests();
    act(() => {
      while (onlineGateComponents.length) {
        onlineGateComponents.pop()?.unmount();
      }
    });
    await act(async () => {});
    queryClient.clear();
  });

  const renderSideMenu = (nav?: any) => {
    const mockNav = nav ?? {
      navigate: jest.fn(),
      closeDrawer: jest.fn(),
    };
    const tree = renderer.create(
      <QueryClientProvider client={queryClient}>
        <SideMenu {...({ navigation: mockNav } as any)} />
      </QueryClientProvider>,
    );
    onlineGateComponents.push(tree);
    return tree;
  };

  it('status change to Online with location refused keeps the rider Offline', async () => {
    jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(false);

    const mockNav = { navigate: jest.fn(), closeDrawer: jest.fn() } as any;
    const component = renderSideMenu(mockNav);
    const statusSelect = component.root.findByType(UserStatusSelector);

    act(() => {
      statusSelect.props.onPress(UserStatus.Online);
    });

    // Row 237: navigation params carry plain data only; no functions (modalCallbacks holds the action).
    expect(mockNav.navigate).toHaveBeenCalledWith(RootScreen.UserStatusModal, {
      status: UserStatus.Online,
    });
    const modalCall = mockNav.navigate.mock.calls.find(
      (call: any[]) => call[0] === RootScreen.UserStatusModal,
    );
    expect(
      Object.values(modalCall[1]).some(value => typeof value === 'function'),
    ).toBe(false);

    await act(async () => {
      runStatusConfirm(UserStatus.Online);
    });

    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it('status change to Online with location granted updates status to Online', async () => {
    jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(true);

    const mockNav = { navigate: jest.fn(), closeDrawer: jest.fn() } as any;
    const component = renderSideMenu(mockNav);
    const statusSelect = component.root.findByType(UserStatusSelector);

    act(() => {
      statusSelect.props.onPress(UserStatus.Online);
    });

    expect(mockNav.navigate).toHaveBeenCalledWith(RootScreen.UserStatusModal, {
      status: UserStatus.Online,
    });
    await act(async () => {
      runStatusConfirm(UserStatus.Online);
    });

    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Online);
  });
});

describe('SideMenu greeting (row 116)', () => {
  let queryClient: QueryClient;
  let greetingRenderedComponents: renderer.ReactTestRenderer[] = [];

  beforeEach(() => {
    jest.clearAllMocks();
    mockUserData = mockDefaultUserData;
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
      },
    });
  });

  afterEach(async () => {
    mockUserData = mockDefaultUserData;
    act(() => {
      while (greetingRenderedComponents.length) {
        greetingRenderedComponents.pop()?.unmount();
      }
    });
    await act(async () => {});
    queryClient.clear();
  });

  const renderSideMenu = async (nav?: any) => {
    const mockNavigation: any = nav ?? {
      navigate: jest.fn(),
      closeDrawer: jest.fn(),
    };

    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <QueryClientProvider client={queryClient}>
          <SideMenu {...({ navigation: mockNavigation } as any)} />
        </QueryClientProvider>,
      );
    });
    greetingRenderedComponents.push(tree!);
    return tree!;
  };

  it('shows personalized greeting "Hi Testing!" when user is present with a firstName', async () => {
    mockUserData = {
      ...mockDefaultUserData,
      firstName: 'Testing',
    };

    const component = await renderSideMenu();
    const greetingNode = component.root.findAllByType(Text).find(node => {
      const content = Array.isArray(node.props.children)
        ? node.props.children.join('')
        : node.props.children;
      return (
        typeof content === 'string' &&
        content.startsWith(i18n.t('translations:hi'))
      );
    });

    expect(greetingNode).toBeDefined();
    expect(greetingNode!.props.children).toBe(
      `${i18n.t('translations:hi')} Testing!`,
    );
  });

  it('renders without throwing and shows plain greeting "Hi!" when user is undefined (row 116)', async () => {
    // When queryClient.resetQueries() runs on logout, useUser returns undefined for user
    mockUserData = undefined;

    const component = await renderSideMenu();
    const greetingNode = component.root.findAllByType(Text).find(node => {
      const content = Array.isArray(node.props.children)
        ? node.props.children.join('')
        : node.props.children;
      return (
        typeof content === 'string' &&
        content.startsWith(i18n.t('translations:hi'))
      );
    });

    expect(greetingNode).toBeDefined();
    expect(greetingNode!.props.children).toBe(`${i18n.t('translations:hi')}!`);
  });

  it('updates to plain greeting "Hi!" without throwing when user becomes undefined on logout', async () => {
    mockUserData = {
      ...mockDefaultUserData,
      firstName: 'Testing',
    };

    const component = await renderSideMenu();
    const findGreeting = () =>
      component.root.findAllByType(Text).find(node => {
        const content = Array.isArray(node.props.children)
          ? node.props.children.join('')
          : node.props.children;
        return (
          typeof content === 'string' &&
          content.startsWith(i18n.t('translations:hi'))
        );
      });

    expect(findGreeting()?.props.children).toBe(
      `${i18n.t('translations:hi')} Testing!`,
    );

    // Simulate queryClient.resetQueries() clearing the user during logout
    mockUserData = undefined;
    await act(async () => {
      component.update(
        <QueryClientProvider client={queryClient}>
          <SideMenu
            {...({
              navigation: { navigate: jest.fn(), closeDrawer: jest.fn() },
            } as any)}
          />
        </QueryClientProvider>,
      );
    });

    expect(findGreeting()?.props.children).toBe(
      `${i18n.t('translations:hi')}!`,
    );
  });
});

describe('SideMenu location switch wording (row 233)', () => {
  let queryClient: QueryClient;
  let openSettingsSpy: jest.SpyInstance;
  let wordingRenderedComponents: renderer.ReactTestRenderer[] = [];

  beforeEach(async () => {
    jest.clearAllMocks();
    mockUserData = mockDefaultUserData;
    mockLocationPermission = false;
    await i18n.changeLanguage('en');
    // Row 158: gcTime Infinity keeps React Query timers from holding the Jest worker open.
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
      },
    });
    openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockImplementation(() => Promise.resolve() as any);
  });

  afterEach(async () => {
    openSettingsSpy.mockRestore();
    mockLocationPermission = false;
    act(() => {
      while (wordingRenderedComponents.length) {
        wordingRenderedComponents.pop()?.unmount();
      }
    });
    await act(async () => {});
    queryClient.clear();
    await i18n.changeLanguage('en');
  });

  const renderSideMenu = async () => {
    const mockNavigation: any = {
      navigate: jest.fn(),
      closeDrawer: jest.fn(),
    };
    let tree: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(
        <QueryClientProvider client={queryClient}>
          <SideMenu {...({ navigation: mockNavigation } as any)} />
        </QueryClientProvider>,
      );
    });
    wordingRenderedComponents.push(tree!);
    return tree!;
  };

  // Collect every rendered Text string in a tree so we can check all visible menu copy.
  const allTextStrings = (root: renderer.ReactTestInstance): string[] =>
    root.findAllByType(Text).map(node => {
      const children = node.props.children;
      return Array.isArray(children) ? children.join('') : String(children);
    });

  it('shows "Location permission" with the SOS-inclusive hint and no "real time" wording anywhere in English', async () => {
    const component = await renderSideMenu();
    const texts = allTextStrings(component.root);

    expect(texts).toContain('Location permission');
    expect(texts).toContain('For dispatch, delivery and SOS');
    expect(texts).not.toContain('Used only to dispatch and deliver');
    for (const line of texts) {
      expect(line).not.toMatch(/real[- ]?time/i);
    }

    // The old translation key must be gone from the English bundle too.
    expect(i18n.exists('translations:real_time_location', { lng: 'en' })).toBe(
      false,
    );
  });

  it('shows "Άδεια τοποθεσίας" with the Greek hint and no "πραγματικό χρόνο" wording anywhere in Greek', async () => {
    await i18n.changeLanguage('el');
    const component = await renderSideMenu();
    const texts = allTextStrings(component.root);

    expect(texts).toContain('Άδεια τοποθεσίας');
    expect(texts).toContain('Για προτάσεις, παράδοση και SOS');
    expect(texts).not.toContain('Μόνο για ανάθεση και παράδοση');
    for (const line of texts) {
      expect(line).not.toMatch(/πραγματικό χρόνο/i);
      expect(line).not.toMatch(/real[- ]?time/i);
    }

    expect(i18n.exists('translations:real_time_location', { lng: 'el' })).toBe(
      false,
    );
  });

  it('only the location switch row carries the hint, and pressing the row flips the switch', async () => {
    mockLocationPermission = false;
    const offTree = await renderSideMenu();
    const switchesOff = offTree.root.findAllByType(SideMenuItemSwitch);
    const locationSwitchOff = switchesOff.find(
      s => s.props.item === SideMenuItem.Location,
    );
    expect(locationSwitchOff).toBeDefined();
    expect(allTextStrings(locationSwitchOff!)).toEqual([
      'Location permission',
      'For dispatch, delivery and SOS',
    ]);

    // Pressing the whole TouchableOpacity row flips off -> on (requests permission).
    const rowOff = locationSwitchOff!.findByType(TouchableOpacity);
    act(() => {
      rowOff.props.onPress();
    });
    expect(mockRequestLocationPermission).toHaveBeenCalledTimes(1);
    expect(openSettingsSpy).not.toHaveBeenCalled();

    // Pressing the row when already on flips on -> off (opens phone settings).
    mockLocationPermission = true;
    const onTree = await renderSideMenu();
    const locationSwitchOn = onTree.root
      .findAllByType(SideMenuItemSwitch)
      .find(s => s.props.item === SideMenuItem.Location);
    const rowOn = locationSwitchOn!.findByType(TouchableOpacity);
    act(() => {
      rowOn.props.onPress();
    });
    expect(openSettingsSpy).toHaveBeenCalledTimes(1);
  });
});
