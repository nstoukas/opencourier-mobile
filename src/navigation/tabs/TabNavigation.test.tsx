import React from 'react';
import fs from 'fs';
import path from 'path';
import { AppState, Platform, StyleSheet } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { CurrencyEurIcon } from 'phosphor-react-native/src/icons/CurrencyEur';
import { DotsThreeIcon } from 'phosphor-react-native/src/icons/DotsThree';
import { GearSixIcon } from 'phosphor-react-native/src/icons/GearSix';
import { MapTrifoldIcon } from 'phosphor-react-native/src/icons/MapTrifold';
import i18n from '@app/localization/i18n';
import { Icon } from '@app/components/Icon/Icon';
import { MainStack } from '@app/navigation/main/MainNavigation';
import { MainScreens } from '@app/navigation/main/types';
import { isHomeInFront, navigationRef } from '@app/navigation/navigationRef';
import { color } from '@app/styles/theme';
import { TabScreens } from './types';

// Spec 0088 (AC-1, AC-3 to AC-6, AC-11): the real main stack, tabs and bar; the screens are stand ins.

let mockUnseen = false;
jest.mock('@app/hooks/useChat', () => ({ useChatUnseen: () => mockUnseen }));

let mockBottom = 0;
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: mockBottom }),
}));

jest.mock('@app/services/offerPush/phone', () => ({
  isAlertScreenInFront: () => Promise.resolve(false),
}));

// A `function` declaration is hoisted above the imports, where the mocks below need it.
function mockScreen(name: string) {
  const { Text: MockText } = require('react-native');
  return () => <MockText>{`screen:${name}`}</MockText>;
}
jest.mock('@app/screens/Home/Home', () => ({ HomeScreen: mockScreen('Home') }));
jest.mock('@app/screens/Earnings/Earnings', () => ({
  Earnings: mockScreen('Earnings'),
}));
jest.mock('@app/screens/Settings/Settings', () => ({
  SettingsScreen: mockScreen('Settings'),
}));
jest.mock('@app/screens/More/More', () => ({ More: mockScreen('More') }));
jest.mock('@app/screens/Shifts/Shifts', () => ({
  ShiftsScreen: mockScreen('Shifts'),
}));
jest.mock('@app/screens/Complaints/Complaints', () => ({
  Complaints: mockScreen('Complaints'),
}));
jest.mock('@app/screens/Account/Account', () => ({
  Account: mockScreen('Account'),
}));
jest.mock('@app/screens/Chat/Chat', () => ({ Chat: mockScreen('Chat') }));

const TABS = ['Home', 'Earnings', 'Settings', 'More'];

const draw = () =>
  render(
    <NavigationContainer ref={navigationRef}>
      <MainStack />
    </NavigationContainer>,
  );

const current = () => navigationRef.getCurrentRoute()?.name;
const go = (name: string) =>
  act(() => {
    navigationRef.navigate(name as never);
  });
const press = (tab: string) =>
  fireEvent.press(screen.getByTestId(`tab-${tab}`));
const goBack = () =>
  act(() => {
    navigationRef.goBack();
  });
const style = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style);

const appState = AppState.currentState;
const platform = Platform.OS;

beforeEach(() => {
  mockUnseen = false;
  mockBottom = 0;
  AppState.currentState = 'active';
});

afterEach(async () => {
  cleanup();
  AppState.currentState = appState;
  Platform.OS = platform;
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('the four tabs (AC-1)', () => {
  it('draws Map, Earnings, Settings, More in that order, with their icons', () => {
    draw();
    const tabs = screen.getAllByTestId(/^tab-(Home|Earnings|Settings|More)$/);
    expect(tabs.map(t => t.props.testID)).toEqual(TABS.map(n => `tab-${n}`));
    expect(tabs.map(t => t.props.accessibilityLabel)).toEqual([
      'Map',
      'Earnings',
      'Settings',
      'More',
    ]);
    expect(screen.UNSAFE_getAllByType(Icon).map(i => i.props.icon)).toEqual([
      MapTrifoldIcon,
      CurrencyEurIcon,
      GearSixIcon,
      DotsThreeIcon,
    ]);
  });

  it.each([
    ['ios', 'button'],
    ['android', 'tab'],
  ] as const)('says each tab to a screen reader on %s as a %s', (os, role) => {
    Platform.OS = os;
    draw();
    for (const tab of TABS) {
      expect(screen.getByTestId(`tab-${tab}`).props.accessibilityRole).toBe(
        role,
      );
    }
  });

  it('opens on Map', () => {
    draw();
    expect(current()).toBe(TabScreens.Home);
    expect(screen.getByTestId('tab-Home').props.accessibilityState).toEqual({
      selected: true,
    });
  });

  it('a tap opens that tab; the open one is ink with a 2 px line on top, the rest grey', () => {
    draw();
    press('Earnings');
    expect(current()).toBe(TabScreens.Earnings);

    for (const tab of TABS) {
      const open = tab === 'Earnings';
      const s = style(`tab-${tab}`);
      expect(s.borderTopWidth).toBe(2);
      expect(s.borderTopColor).toBe(open ? color.foreground : 'transparent');
      expect(screen.getByTestId(`tab-${tab}`).props.accessibilityState).toEqual(
        { selected: open },
      );
    }
    const icons = screen.UNSAFE_getAllByType(Icon);
    expect(icons.map(i => i.props.tone)).toEqual([
      'muted-foreground',
      'foreground',
      'muted-foreground',
      'muted-foreground',
    ]);
    expect(
      StyleSheet.flatten(screen.getByText('Earnings').props.style).color,
    ).toBe(color.foreground);
    expect(StyleSheet.flatten(screen.getByText('Map').props.style).color).toBe(
      color['muted-foreground'],
    );
  });

  it('is 56 high above the phone strip, which it pads', () => {
    mockBottom = 34;
    draw();
    expect(style('tab-bar').paddingBottom).toBe(34);
    for (const tab of TABS) {
      expect(style(`tab-${tab}`).height).toBe(56);
    }
  });
});

describe('the words at large letters (AC-6)', () => {
  it.each([
    ['en', ['Map', 'Earnings', 'Settings', 'More']],
    ['el', ['Χάρτης', 'Αποδοχές', 'Ρυθμίσεις', 'Περισσότερα']],
  ])(
    'grow to 1.2 times at most, stay on one line and shrink to fit (%s)',
    async (language, words) => {
      await act(async () => {
        await i18n.changeLanguage(language);
      });
      draw();
      words.forEach((word, i) => {
        const text = screen.getByText(word);
        expect(text.props.maxFontSizeMultiplier).toBe(1.2);
        expect(text.props.numberOfLines).toBe(1);
        expect(text.props.adjustsFontSizeToFit).toBe(true);
        expect(
          screen.getByTestId(`tab-${TABS[i]}`).props.accessibilityLabel,
        ).toBe(word);
      });
    },
  );
});

describe('the unread dot (AC-5)', () => {
  it('is a red dot, 10 round, 6 from the top, on More only, said as "New message"', () => {
    mockUnseen = true;
    draw();
    const dot = style('tab-more-dot');
    expect([dot.width, dot.height]).toEqual([10, 10]);
    expect(dot.borderRadius).toBeGreaterThanOrEqual(5);
    expect(dot.backgroundColor).toBe(color.destructive);
    // The icon starts 9 under the bar's edge, so 3 above it is the design's 6 from the top.
    expect(dot.top).toBe(-3);
    expect(screen.getByTestId('tab-More').props.accessibilityLabel).toBe(
      'More, New message',
    );
    for (const tab of ['Home', 'Earnings', 'Settings']) {
      expect(
        screen.getByTestId(`tab-${tab}`).props.accessibilityLabel,
      ).not.toMatch(/message/);
    }
    // Never a count.
    expect(screen.queryByText(/^\d+$/)).toBeNull();
  });

  it('is absent with nothing unread', () => {
    draw();
    expect(screen.queryByTestId('tab-more-dot')).toBeNull();
    expect(screen.getByTestId('tab-More').props.accessibilityLabel).toBe(
      'More',
    );
  });
});

describe('screens over the tabs, and back (AC-3, AC-4)', () => {
  it.each(['Earnings', 'Settings', 'More'])(
    'back from %s goes to Map, and from Map out of the app',
    tab => {
      draw();
      press(tab);
      expect(navigationRef.canGoBack()).toBe(true);
      goBack();
      expect(current()).toBe(TabScreens.Home);
      // Nothing left to go back to: Android then leaves the app.
      expect(navigationRef.canGoBack()).toBe(false);
    },
  );

  it('back from Earnings goes to Map even after other tabs', () => {
    draw();
    press('More');
    press('Settings');
    press('Earnings');
    goBack();
    expect(current()).toBe(TabScreens.Home);
  });

  it.each([
    MainScreens.Shifts,
    MainScreens.Complaints,
    MainScreens.Account,
    MainScreens.Chat,
  ])('%s opens over the tabs, and back returns to More', name => {
    draw();
    press('More');
    go(name);
    expect(current()).toBe(name);
    // It sits in the Main stack above the tabs, not inside them.
    expect(navigationRef.getRootState().routes.map(r => r.name)).toEqual([
      MainScreens.Tabs,
      name,
    ]);
    goBack();
    expect(current()).toBe(TabScreens.More);
  });
});

describe('isHomeInFront, which decides whether an offer rings (AC-11)', () => {
  it('is true on Map, false on every other tab, and true again on return', async () => {
    draw();
    await expect(isHomeInFront()).resolves.toBe(true);
    for (const tab of ['Earnings', 'Settings', 'More']) {
      press(tab);
      await expect(isHomeInFront()).resolves.toBe(false);
    }
    press('Home');
    await expect(isHomeInFront()).resolves.toBe(true);
  });

  it('is false with Shifts or Chat over Map', async () => {
    draw();
    for (const name of [MainScreens.Shifts, MainScreens.Chat]) {
      go(name);
      await expect(isHomeInFront()).resolves.toBe(false);
      goBack();
      await expect(isHomeInFront()).resolves.toBe(true);
    }
  });
});

// Scope row 223 (was DrawerNavigation.test.tsx): no route for a payout or payment screen.
describe('the tab routes', () => {
  it('are exactly Home, Earnings, Settings and More', () => {
    expect(Object.values(TabScreens)).toEqual(TABS);
    draw();
    const tabs = navigationRef.getRootState().routes[0].state as {
      routeNames: string[];
    };
    expect(tabs.routeNames).toEqual(TABS);
  });

  it('types.ts defines no PaymentMethods or Payout route', () => {
    const code = fs
      .readFileSync(path.join(__dirname, 'types.ts'), 'utf-8')
      .replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/\bPaymentMethods\b/i);
    expect(code).not.toMatch(/\bPayout\b/i);
  });
});
