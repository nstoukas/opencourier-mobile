import React from 'react';
import { ScrollView } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import '@app/localization/i18n';
import { UserStatus } from '@app/types/types';
import * as dialog from '@app/services/dialog';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QueryKeys } from '@app/utilities/queryKeys';
import * as locationForOnline from '@app/services/locationForOnline';
import * as goOnlineChecks from '@app/services/offerPush/goOnlineChecks';
import { StatusSheetScreen } from './StatusSheetScreen';

let mockUserStatus: UserStatus = UserStatus.Online;
const mockUpdateStatus = jest.fn();
const mockRequestLocationPermission = jest.fn();
const mockGoBack = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({
      goBack: mockGoBack,
    }),
  };
});

jest.mock('@app/hooks/useUser', () => () => ({
  user: { id: 'rider-1', status: mockUserStatus },
  updateStatus: (...args: any[]) => mockUpdateStatus(...args),
}));

jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    requestLocationPermission: () => mockRequestLocationPermission(),
  }),
}));

// Specs 0084 (AC-5, AC-10) and 0093 (AC-15): status sheet choices, the current one ticked; the sheet
// closes and the question is the app's dialog, with the same location and silent phone checks.
describe('StatusSheetScreen (spec 0084 AC-5, AC-10)', () => {
  let queryClient: QueryClient;
  let ask: jest.SpyInstance;
  const tree = () => (
    <QueryClientProvider client={queryClient}>
      <StatusSheetScreen />
    </QueryClientProvider>
  );
  const draw = () => render(tree());
  // Presses the confirm button of the newest question.
  const confirm = () =>
    act(async () => {
      ask.mock.calls[ask.mock.calls.length - 1][0].buttons[0].onPress();
    });

  beforeEach(() => {
    jest.clearAllMocks();
    mockUserStatus = UserStatus.Online;
    queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    queryClient.setQueryData([QueryKeys.user], { id: 'rider-1' });
    ask = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    jest.restoreAllMocks();
  });

  it('offers Online, Last call and Offline while Online, ticks Online, and tapping Online only closes the sheet', () => {
    mockUserStatus = UserStatus.Online;
    const { getByTestId } = draw();

    const onlineChoice = getByTestId(`status-choice-${UserStatus.Online}`);
    const lastCallChoice = getByTestId(`status-choice-${UserStatus.LastCall}`);
    const offlineChoice = getByTestId(`status-choice-${UserStatus.Offline}`);

    expect(onlineChoice.props.accessibilityState).toEqual({ checked: true });
    expect(lastCallChoice.props.accessibilityState).toEqual({ checked: false });
    expect(offlineChoice.props.accessibilityState).toEqual({ checked: false });

    // Tapping the current status only closes the sheet without opening confirm.
    fireEvent.press(onlineChoice);
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(ask).not.toHaveBeenCalled();
  });

  it('offers Online, Last call and Offline while on Last call, ticking Last call', () => {
    mockUserStatus = UserStatus.LastCall;
    const { getByTestId } = draw();

    expect(
      getByTestId(`status-choice-${UserStatus.Online}`).props
        .accessibilityState,
    ).toEqual({ checked: false });
    expect(
      getByTestId(`status-choice-${UserStatus.LastCall}`).props
        .accessibilityState,
    ).toEqual({ checked: true });
    expect(
      getByTestId(`status-choice-${UserStatus.Offline}`).props
        .accessibilityState,
    ).toEqual({ checked: false });
  });

  it('offers ONLY Online and Offline while Offline (never Last call)', () => {
    mockUserStatus = UserStatus.Offline;
    const { getByTestId, queryByTestId } = draw();

    expect(getByTestId(`status-choice-${UserStatus.Online}`)).toBeTruthy();
    expect(getByTestId(`status-choice-${UserStatus.Offline}`)).toBeTruthy();
    expect(queryByTestId(`status-choice-${UserStatus.LastCall}`)).toBeNull();
    expect(
      getByTestId(`status-choice-${UserStatus.Offline}`).props
        .accessibilityState,
    ).toEqual({ checked: true });
  });

  it('Critical scenario (AC-5): each choice closes the sheet first, asks, and Online runs the exact checks', async () => {
    const confirmLocSpy = jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(true);
    const prepareSpy = jest
      .spyOn(goOnlineChecks, 'prepareToGoOnline')
      .mockResolvedValue(undefined);
    const closedFirst = () =>
      expect(mockGoBack.mock.invocationCallOrder[0]).toBeLessThan(
        ask.mock.invocationCallOrder[0],
      );

    // 1. Online -> Last call
    const { getByTestId, rerender } = draw();
    fireEvent.press(getByTestId(`status-choice-${UserStatus.LastCall}`));
    closedFirst();
    expect(ask.mock.calls[0][0].title).toBe('Setting to Last Call?');
    expect(mockUpdateStatus).not.toHaveBeenCalled();
    await confirm();
    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.LastCall);

    // 2. Last call -> Offline
    jest.clearAllMocks();
    mockUserStatus = UserStatus.LastCall;
    rerender(tree());
    fireEvent.press(getByTestId(`status-choice-${UserStatus.Offline}`));
    closedFirst();
    expect(ask.mock.calls[0][0].title).toBe('Going Offline?');
    await confirm();
    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Offline);
    expect(confirmLocSpy).not.toHaveBeenCalled();

    // 3. Offline -> Online (runs confirmLocationForOnline + prepareToGoOnline)
    jest.clearAllMocks();
    mockUserStatus = UserStatus.Offline;
    rerender(tree());
    fireEvent.press(getByTestId(`status-choice-${UserStatus.Online}`));
    closedFirst();
    expect(ask.mock.calls[0][0].title).toBe('Going Online?');
    await confirm();
    expect(confirmLocSpy).toHaveBeenCalledTimes(1);
    expect(prepareSpy).toHaveBeenCalledTimes(1);
    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Online);
  });

  it('closes on close button and on tapping outside the sheet, and wraps choices in a ScrollView for large letters (AC-10)', () => {
    const { getByTestId, UNSAFE_getByType } = draw();

    expect(UNSAFE_getByType(ScrollView)).toBeTruthy();

    fireEvent.press(getByTestId('status-sheet-close'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    fireEvent.press(
      getByTestId('status-sheet-outside', { includeHiddenElements: true }),
    );
    expect(mockGoBack).toHaveBeenCalledTimes(2);
  });
});

// Sanity pin for RootStack StatusSheet presentation (AC-5).
describe('RootStack StatusSheet presentation (spec 0084 AC-5)', () => {
  it('registers RootScreen.StatusSheet in router.tsx as transparentModal', () => {
    const fs = require('fs');
    const path = require('path');
    const routerSrc = fs.readFileSync(
      path.resolve(__dirname, '../../navigation/router.tsx'),
      'utf-8',
    );
    expect(routerSrc).toMatch(
      /name=\{RootScreen\.StatusSheet\}[\s\S]*?presentation:\s*'transparentModal'/,
    );
  });
});
