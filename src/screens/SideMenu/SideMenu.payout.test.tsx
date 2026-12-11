import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { SideMenuItem } from '@app/types/types';
import { useJobContact } from '@app/hooks/useJobContact';
import { SideMenu } from './SideMenu';
import { SideMenuItemPlain } from '@app/components/SideMenuItemPlain/SideMenuItemPlain';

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

jest.mock('@app/hooks/useUser', () => () => ({
  user: { id: 'courier-payout-1', firstName: 'Nikos', status: 'ONLINE' },
  updateStatus: jest.fn(),
  updateDeliverySettings: jest.fn(),
}));

jest.mock('@app/hooks/useJobContact', () => ({
  useJobContact: jest.fn(),
}));

jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: false,
    requestLocationPermission: jest.fn(),
  }),
}));

jest.mock('@app/hooks/useChat', () => ({
  useChatUnseen: () => false,
}));

// Scope row 223: the payout method screen is gone from the side menu until row 38
// builds real payout details.
describe('SideMenu has no payout entry (scope row 223)', () => {
  let queryClient: QueryClient;
  let renderedComponents: renderer.ReactTestRenderer[] = [];
  let navigation: { navigate: jest.Mock; closeDrawer: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();
    navigation = { navigate: jest.fn(), closeDrawer: jest.fn() };
    // Row 158: gcTime Infinity keeps React Query from scheduling cleanup timers that keep Jest alive.
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
  });

  afterEach(async () => {
    act(() => {
      while (renderedComponents.length) {
        renderedComponents.pop()?.unmount();
      }
    });
    await act(async () => {});
    queryClient.clear();
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  const setContact = (data: unknown) => {
    (useJobContact as jest.Mock).mockReturnValue({ data });
  };

  const renderSideMenu = () => {
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <QueryClientProvider client={queryClient}>
          <SideMenu {...({ navigation } as any)} />
        </QueryClientProvider>,
      );
    });
    renderedComponents.push(tree);
    return tree;
  };

  it('SideMenuItem enum defines no Payout or payment member', () => {
    expect(Object.keys(SideMenuItem)).not.toContain('Payout');
    expect(Object.values(SideMenuItem)).not.toContain('payout_method');
    const matching = Object.entries(SideMenuItem).filter(([name, value]) =>
      /payout|payment/i.test(`${name} ${value}`),
    );
    expect(matching).toEqual([]);
  });

  it.each([
    ['without shifts', { dispatchPhoneNumber: null, shiftsEnabled: false }],
    ['with shifts', { dispatchPhoneNumber: null, shiftsEnabled: true }],
    ['before co-op settings load', undefined],
  ])(
    '%s: side menu has no payout or payment entry and shows no payout label',
    (_label, contactData) => {
      setContact(contactData);
      const tree = renderSideMenu();

      const entries = tree.root.findAllByType(SideMenuItemPlain);
      expect(entries.length).toBeGreaterThan(0);

      for (const entry of entries) {
        // Guard against a list referencing a deleted enum member (which evaluates to undefined).
        expect(entry.props.item).toBeDefined();
        expect(Object.values(SideMenuItem)).toContain(entry.props.item);
        expect(String(entry.props.item)).not.toMatch(/payout|payment/i);
      }

      const rendered = JSON.stringify(tree.toJSON());
      expect(rendered).not.toMatch(/payout\s*method/i);
      expect(rendered).not.toMatch(/payment\s*methods?/i);
      expect(rendered).not.toMatch(/Τρόπος\s+πληρωμής/i);
      expect(rendered).not.toMatch(/Τρόποι\s+πληρωμής/i);
    },
  );

  it('without shifts, lists the expected menu items in order with no Payout entry', () => {
    setContact({ dispatchPhoneNumber: null, shiftsEnabled: false });
    const tree = renderSideMenu();
    const itemKeys = tree.root
      .findAllByType(SideMenuItemPlain)
      .map(entry => entry.props.item);

    expect(itemKeys).toEqual([
      SideMenuItem.Orders,
      SideMenuItem.Chat,
      SideMenuItem.Earnings,
      SideMenuItem.Complaints,
      SideMenuItem.Account,
      SideMenuItem.Settings,
      SideMenuItem.Logout,
    ]);
  });

  it('with shifts, lists the expected menu items in order with no Payout entry', () => {
    setContact({ dispatchPhoneNumber: null, shiftsEnabled: true });
    const tree = renderSideMenu();
    const itemKeys = tree.root
      .findAllByType(SideMenuItemPlain)
      .map(entry => entry.props.item);

    expect(itemKeys).toEqual([
      SideMenuItem.Orders,
      SideMenuItem.Chat,
      SideMenuItem.Shifts,
      SideMenuItem.Earnings,
      SideMenuItem.Complaints,
      SideMenuItem.Account,
      SideMenuItem.Settings,
      SideMenuItem.Logout,
    ]);
  });

  it('shows no Greek payout method label when language is Greek (with and without shifts)', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });

    for (const shiftsEnabled of [false, true]) {
      setContact({ dispatchPhoneNumber: null, shiftsEnabled });
      const tree = renderSideMenu();
      const rendered = JSON.stringify(tree.toJSON());
      expect(rendered).not.toMatch(/Τρόπος\s+πληρωμής/i);
      expect(rendered).not.toMatch(/Τρόποι\s+πληρωμής/i);
      expect(rendered).not.toMatch(/payout_method/i);
    }
  });

  it('pressing every non-logout menu entry never navigates to a payout or payment route', () => {
    setContact({ dispatchPhoneNumber: null, shiftsEnabled: true });
    const tree = renderSideMenu();
    const entries = tree.root.findAllByType(SideMenuItemPlain);

    for (const entry of entries) {
      if (entry.props.item === SideMenuItem.Logout) {
        continue;
      }
      act(() => {
        entry.props.onPress(entry.props.item);
      });
    }

    expect(navigation.navigate).toHaveBeenCalled();
    for (const [routeName] of navigation.navigate.mock.calls) {
      expect(String(routeName)).not.toMatch(/payout|payment/i);
    }
  });
});
