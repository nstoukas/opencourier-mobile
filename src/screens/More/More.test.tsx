import React from 'react';
import { Linking, StyleSheet, Switch } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  within,
} from '@testing-library/react-native';
import Geolocation from 'react-native-geolocation-service';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CalendarCheckIcon } from 'phosphor-react-native/src/icons/CalendarCheck';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { ChatCircleIcon } from 'phosphor-react-native/src/icons/ChatCircle';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { ScalesIcon } from 'phosphor-react-native/src/icons/Scales';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { UserCircleIcon } from 'phosphor-react-native/src/icons/UserCircle';
import i18n from '@app/localization/i18n';
import { Icon } from '@app/components/Icon/Icon';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { MainScreens } from '@app/navigation/main/types';
import { useJobContact } from '@app/hooks/useJobContact';
import { color } from '@app/styles/theme';
import { More } from './More';
import { SettingRow } from '@app/components/SettingRow/SettingRow';

// Spec 0088 (AC-5, AC-7, AC-8, AC-10): the More tab. These checks were on the side menu before
// (SideMenu.*.test.tsx and SideMenuItemSwitch.test.tsx).

let mockUser: { id: string; firstName: string; lastName: string } | undefined;
jest.mock('@app/hooks/useUser', () => () => ({ user: mockUser }));

let mockUnseen = false;
jest.mock('@app/hooks/useChat', () => ({ useChatUnseen: () => mockUnseen }));

jest.mock('@app/hooks/useJobContact', () => ({ useJobContact: jest.fn() }));

const mockRequestPermission = jest.fn();
let mockPermission = false;
jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: mockPermission,
    requestLocationPermission: () => mockRequestPermission(),
  }),
}));

const navigation = { navigate: jest.fn() };
let queryClient: QueryClient;
let openSettings: jest.SpyInstance;

const shifts = (data: unknown) =>
  (useJobContact as jest.Mock).mockReturnValue({ data });

const tree = () => (
  <QueryClientProvider client={queryClient}>
    <More navigation={navigation as any} route={{} as any} />
  </QueryClientProvider>
);

const rowTitles = (view: ReturnType<typeof render>) =>
  view.UNSAFE_getAllByType(SettingRow).map(row => row.props.title);

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { id: 'courier-1', firstName: 'Testing', lastName: 'Courier' };
  mockUnseen = false;
  mockPermission = false;
  shifts({ shiftsEnabled: false });
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  openSettings = jest
    .spyOn(Linking, 'openSettings')
    .mockImplementation(() => Promise.resolve() as any);
});

afterEach(async () => {
  cleanup();
  openSettings.mockRestore();
  queryClient.clear();
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('the rows (AC-7)', () => {
  it('lists Chat, Complaints, Account, Location permission and Log out, in that order, without shifts', () => {
    expect(rowTitles(render(tree()))).toEqual([
      'Chat',
      'Complaints',
      'Account',
      'Location permission',
      'Log out',
    ]);
  });

  it('puts Shifts right after Chat while the co-op runs shifts, and keeps every other row', () => {
    shifts({ shiftsEnabled: true });
    expect(rowTitles(render(tree()))).toEqual([
      'Chat',
      'Shifts',
      'Complaints',
      'Account',
      'Location permission',
      'Log out',
    ]);
  });

  it.each([
    ['an older saved answer without the field', { dispatchPhoneNumber: null }],
    ['no answer yet', undefined],
  ])('has no Shifts row with %s', (_case, data) => {
    shifts(data);
    expect(render(tree()).queryByTestId('more-shifts')).toBeNull();
  });

  it('reads the last shifts switch without polling', () => {
    render(tree());
    expect(useJobContact).toHaveBeenCalledWith(false);
  });

  it('gives each row its icon, and only rows that open a screen an arrow', () => {
    shifts({ shiftsEnabled: true });
    const view = render(tree());
    const icons = (id: string) =>
      within(view.getByTestId(id))
        .UNSAFE_getAllByType(Icon)
        .map(icon => icon.props.icon);

    expect(icons('more-chat')).toEqual([ChatCircleIcon, CaretRightIcon]);
    expect(icons('more-shifts')).toEqual([CalendarCheckIcon, CaretRightIcon]);
    expect(icons('more-complaints')).toEqual([ScalesIcon, CaretRightIcon]);
    expect(icons('more-account')).toEqual([UserCircleIcon, CaretRightIcon]);
    expect(icons('more-location')).toEqual([MapPinIcon]);
    expect(icons('more-logout')).toEqual([SignOutIcon]);
  });

  it('makes every row 56 or more high', () => {
    shifts({ shiftsEnabled: true });
    const view = render(tree());
    for (const id of [
      'more-chat',
      'more-shifts',
      'more-complaints',
      'more-account',
      'more-location',
      'more-logout',
    ]) {
      expect(
        StyleSheet.flatten(view.getByTestId(id).props.style).minHeight,
      ).toBeGreaterThanOrEqual(56);
    }
  });

  it('writes Log out in red', () => {
    const view = render(tree());
    const row = within(view.getByTestId('more-logout'));
    expect(StyleSheet.flatten(row.getByText('Log out').props.style).color).toBe(
      color.destructive,
    );
    expect(row.UNSAFE_getByType(Icon).props.tone).toBe('destructive');
  });

  it("shows the rider's name under Account", () => {
    const view = render(tree());
    expect(
      within(view.getByTestId('more-account')).getByText('Testing Courier'),
    ).toBeTruthy();
  });

  it('opens each screen, with no params (a chat from More carries no delivery)', () => {
    shifts({ shiftsEnabled: true });
    const view = render(tree());
    for (const [id, screenName] of [
      ['more-chat', MainScreens.Chat],
      ['more-shifts', MainScreens.Shifts],
      ['more-complaints', MainScreens.Complaints],
      ['more-account', MainScreens.Account],
    ]) {
      navigation.navigate.mockClear();
      fireEvent.press(view.getByTestId(id));
      expect(navigation.navigate.mock.calls).toEqual([[screenName]]);
    }
  });

  it('leaves the bottom edge to the tabs under it', () => {
    const edges = render(tree()).UNSAFE_getByType(SafeAreaView).props.edges;
    expect(edges).toEqual(['top', 'right', 'left']);
  });

  it('has no Back button, being a tab (AC-10)', () => {
    expect(render(tree()).UNSAFE_queryByType(BackNavButton)).toBeNull();
  });

  // Row 116: logout empties the user query while More is still drawn.
  it('draws every row, with nothing under Account, when there is no user', () => {
    mockUser = undefined;
    const view = render(tree());
    expect(rowTitles(view)).toHaveLength(5);
    expect(view.getByTestId('more-account').props.accessibilityLabel).toBe(
      'Account',
    );
  });

  it('copes with the user going away while it is on screen', () => {
    const view = render(tree());
    expect(view.getByText('Testing Courier')).toBeTruthy();
    mockUser = undefined;
    view.rerender(tree());
    expect(view.queryByText('Testing Courier')).toBeNull();
    expect(view.getByTestId('more-logout')).toBeTruthy();
  });

  // Rows 137, 223 and spec 0042: entries that went from the menu stay gone.
  it.each(['en', 'el'])(
    'has no payout, support or history entry and never opens one (%s)',
    async language => {
      await act(async () => {
        await i18n.changeLanguage(language);
      });
      shifts({ shiftsEnabled: true });
      const view = render(tree());
      expect(JSON.stringify(view.toJSON())).not.toMatch(
        /payout|payment\s*methods?|support|history|Τρόπο[ςι]\s+πληρωμής|Υποστήριξη|Ιστορικό/i,
      );
      for (const id of [
        'more-chat',
        'more-shifts',
        'more-complaints',
        'more-account',
      ]) {
        fireEvent.press(view.getByTestId(id));
      }
      expect(navigation.navigate).toHaveBeenCalledTimes(4);
      for (const [name] of navigation.navigate.mock.calls) {
        expect(name).not.toMatch(/payout|payment/i);
      }
    },
  );
});

describe('the dots (AC-5)', () => {
  it('shows a red dot, 10 round, on Chat for an unread message and says "New message"', () => {
    mockUnseen = true;
    const view = render(tree());
    const style = StyleSheet.flatten(
      view.getByTestId('more-chat-dot').props.style,
    );
    expect(style.width).toBe(10);
    expect(style.height).toBe(10);
    expect(style.borderRadius).toBeGreaterThanOrEqual(5);
    expect(style.backgroundColor).toBe(color.destructive);
    expect(view.getByTestId('more-chat').props.accessibilityLabel).toBe(
      'Chat, New message',
    );
    expect(within(view.getByTestId('more-chat')).queryByText(/\d/)).toBeNull();
  });

  it('shows none without one', () => {
    const view = render(tree());
    expect(view.queryByTestId('more-chat-dot')).toBeNull();
    expect(view.getByTestId('more-chat').props.accessibilityLabel).toBe('Chat');
  });

  it('never puts a dot or a count on Complaints, unread chat or not (value 5)', () => {
    mockUnseen = true;
    shifts({ shiftsEnabled: true });
    const view = render(tree());
    expect(view.queryByTestId('more-complaints-dot')).toBeNull();
    const row = view.getByTestId('more-complaints');
    expect(row.props.accessibilityLabel).toBe('Complaints');
    expect(within(row).queryByText(/\d/)).toBeNull();
    // Chat's is the only dot on the page.
    expect(view.queryAllByTestId(/-dot$/).map(n => n.props.testID)).toEqual([
      'more-chat-dot',
    ]);
  });
});

describe('the location row (AC-8, rows 67 and 233)', () => {
  it('off: says so under the title, and a tap on the row asks for the permission', () => {
    const view = render(tree());
    const row = view.getByTestId('more-location');
    expect(within(row).getByText('Off. You get no offers.')).toBeTruthy();
    expect(row.props.accessibilityRole).toBe('switch');
    expect(row.props.accessibilityState).toEqual({
      checked: false,
      disabled: false,
    });
    expect(view.UNSAFE_getByType(Switch).props.value).toBe(false);

    fireEvent.press(within(row).getByText('Location permission'));
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
    expect(openSettings).not.toHaveBeenCalled();
    expect(Geolocation.watchPosition).not.toHaveBeenCalled();
  });

  it("on: shows today's line, and a tap on the row opens the phone's settings", () => {
    mockPermission = true;
    const view = render(tree());
    const row = view.getByTestId('more-location');
    expect(
      within(row).getByText('For dispatch, delivery and SOS'),
    ).toBeTruthy();
    expect(within(row).queryByText('Off. You get no offers.')).toBeNull();
    expect(row.props.accessibilityState).toEqual({
      checked: true,
      disabled: false,
    });
    expect(view.UNSAFE_getByType(Switch).props.value).toBe(true);

    fireEvent.press(row);
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(mockRequestPermission).not.toHaveBeenCalled();
    expect(Geolocation.watchPosition).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'Άδεια τοποθεσίας', 'Για προτάσεις, παράδοση και SOS'],
    [false, 'Άδεια τοποθεσίας', 'Κλειστή. Δεν λαμβάνετε προτάσεις.'],
  ])('is worded in Greek (permission %s)', async (on, title, line) => {
    mockPermission = on;
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    const view = render(tree());
    expect(view.getByText(title)).toBeTruthy();
    expect(view.getByText(line)).toBeTruthy();
    expect(view.queryByText(/πραγματικό χρόνο|real[- ]?time/i)).toBeNull();
  });
});
