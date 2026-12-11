import React from 'react';
import fs from 'fs';
import path from 'path';
import { render } from '@testing-library/react-native';
import { DrawerScreens } from './types';

// Captures every Screen registered inside DrawerStack without booting real screens.
const registeredScreens: string[] = [];

jest.mock('@react-navigation/drawer', () => {
  const ReactMock = require('react');
  const { View } = require('react-native');
  return {
    createDrawerNavigator: () => ({
      Navigator: ({ children }: { children: React.ReactNode }) =>
        ReactMock.createElement(View, { testID: 'drawer-navigator' }, children),
      Screen: ({ name }: { name: string }) => {
        registeredScreens.push(name);
        return ReactMock.createElement(View, {
          testID: `drawer-screen-${name}`,
        });
      },
    }),
  };
});

jest.mock('@app/screens/Home/Home', () => ({ HomeScreen: () => null }));
jest.mock('@app/screens/SideMenu/SideMenu', () => ({ SideMenu: () => null }));
jest.mock('@app/screens/Earnings/Earnings', () => ({ Earnings: () => null }));
jest.mock('@app/screens/Settings/Settings', () => ({
  SettingsScreen: () => null,
}));
jest.mock('@app/screens/Shifts/Shifts', () => ({ ShiftsScreen: () => null }));
jest.mock('@app/screens/Complaints/Complaints', () => ({
  Complaints: () => null,
}));

import { DrawerStack } from './DrawerNavigation';

// Scope row 223: no drawer route exists for a payout or payment screen.
describe('DrawerNavigation routes (scope row 223)', () => {
  beforeEach(() => {
    registeredScreens.length = 0;
  });

  it('DrawerScreens enum has no PaymentMethods, Payout, or payment route', () => {
    expect(
      (DrawerScreens as Record<string, unknown>).PaymentMethods,
    ).toBeUndefined();
    expect((DrawerScreens as Record<string, unknown>).Payout).toBeUndefined();
    const forbidden = Object.entries(DrawerScreens).filter(([key, value]) =>
      /payment|payout/i.test(`${key} ${value}`),
    );
    expect(forbidden).toEqual([]);
  });

  it('DrawerScreens retains only the expected drawer routes', () => {
    expect(Object.values(DrawerScreens)).toEqual([
      'Home',
      'Earnings',
      'Shifts',
      'Complaints',
      'Settings',
    ]);
  });

  it('DrawerStack registers no payout or payment screen', () => {
    render(<DrawerStack />);

    expect(registeredScreens).toEqual([
      DrawerScreens.Home,
      DrawerScreens.Earnings,
      DrawerScreens.Shifts,
      DrawerScreens.Complaints,
      DrawerScreens.Settings,
    ]);
    for (const screenName of registeredScreens) {
      expect(screenName).not.toMatch(/payment|payout/i);
    }
  });

  it('drawer/types.ts defines no PaymentMethods or Payout route in DrawerStackParamList', () => {
    const typesSource = fs.readFileSync(
      path.join(__dirname, 'types.ts'),
      'utf-8',
    );
    // Strip comments so the JSDoc note about MainScreens.PayoutActivity does not interfere.
    const codeOnly = typesSource.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
    expect(codeOnly).not.toMatch(/\bPaymentMethods\b/i);
    expect(codeOnly).not.toMatch(/\bPayout\b/i);
  });
});
