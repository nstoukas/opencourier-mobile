import React from 'react';
import { ScrollView } from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { StackActions } from '@react-navigation/native';
import '@app/localization/i18n';
import { UserStatus } from '@app/types/types';
import { RootScreen } from '@app/navigation/types';
import {
  resetModalCallbacksForTests,
  runStatusConfirm,
} from '@app/navigation/modalCallbacks';
import * as locationForOnline from '@app/services/locationForOnline';
import * as goOnlineChecks from '@app/services/offerPush/goOnlineChecks';
import { StatusSheetScreen } from './StatusSheetScreen';

let mockUserStatus: UserStatus = UserStatus.Online;
const mockUpdateStatus = jest.fn();
const mockRequestLocationPermission = jest.fn();
const mockGoBack = jest.fn();
const mockDispatch = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useNavigation: () => ({
      goBack: mockGoBack,
      dispatch: mockDispatch,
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

// Spec 0084 (AC-5, AC-10): status sheet choices, ticked current status, StackActions.replace to
// UserStatusModal, same location & silent-phone checks as SideMenu, works while holding a job.
describe('StatusSheetScreen (spec 0084 AC-5, AC-10)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetModalCallbacksForTests();
    mockUserStatus = UserStatus.Online;
  });

  afterEach(() => {
    cleanup();
    resetModalCallbacksForTests();
    jest.restoreAllMocks();
  });

  it('offers Online, Last call and Offline while Online, ticks Online, and tapping Online only closes the sheet', () => {
    mockUserStatus = UserStatus.Online;
    const { getByTestId } = render(<StatusSheetScreen />);

    const onlineChoice = getByTestId(`status-choice-${UserStatus.Online}`);
    const lastCallChoice = getByTestId(`status-choice-${UserStatus.LastCall}`);
    const offlineChoice = getByTestId(`status-choice-${UserStatus.Offline}`);

    expect(onlineChoice.props.accessibilityState).toEqual({ checked: true });
    expect(lastCallChoice.props.accessibilityState).toEqual({ checked: false });
    expect(offlineChoice.props.accessibilityState).toEqual({ checked: false });

    // Tapping the current status only closes the sheet without opening confirm.
    fireEvent.press(onlineChoice);
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('offers Online, Last call and Offline while on Last call, ticking Last call', () => {
    mockUserStatus = UserStatus.LastCall;
    const { getByTestId } = render(<StatusSheetScreen />);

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
    const { getByTestId, queryByTestId } = render(<StatusSheetScreen />);

    expect(getByTestId(`status-choice-${UserStatus.Online}`)).toBeTruthy();
    expect(getByTestId(`status-choice-${UserStatus.Offline}`)).toBeTruthy();
    expect(queryByTestId(`status-choice-${UserStatus.LastCall}`)).toBeNull();
    expect(
      getByTestId(`status-choice-${UserStatus.Offline}`).props
        .accessibilityState,
    ).toEqual({ checked: true });
  });

  it('Critical scenario (AC-5): choosing Last call, Offline, and Online replaces the sheet with UserStatusModal and runs the exact checks before Online', async () => {
    const confirmLocSpy = jest
      .spyOn(locationForOnline, 'confirmLocationForOnline')
      .mockResolvedValue(true);
    const prepareSpy = jest
      .spyOn(goOnlineChecks, 'prepareToGoOnline')
      .mockResolvedValue(undefined);

    // 1. Online -> Last call
    mockUserStatus = UserStatus.Online;
    const { getByTestId, rerender } = render(<StatusSheetScreen />);
    fireEvent.press(getByTestId(`status-choice-${UserStatus.LastCall}`));
    expect(mockDispatch).toHaveBeenCalledWith(
      StackActions.replace(RootScreen.UserStatusModal, {
        status: UserStatus.LastCall,
      }),
    );
    await act(async () => {
      runStatusConfirm(UserStatus.LastCall);
    });
    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.LastCall);

    // 2. Last call -> Offline
    mockDispatch.mockClear();
    mockUpdateStatus.mockClear();
    mockUserStatus = UserStatus.LastCall;
    rerender(<StatusSheetScreen />);
    fireEvent.press(getByTestId(`status-choice-${UserStatus.Offline}`));
    expect(mockDispatch).toHaveBeenCalledWith(
      StackActions.replace(RootScreen.UserStatusModal, {
        status: UserStatus.Offline,
      }),
    );
    await act(async () => {
      runStatusConfirm(UserStatus.Offline);
    });
    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Offline);
    expect(confirmLocSpy).not.toHaveBeenCalled();

    // 3. Offline -> Online (runs confirmLocationForOnline + prepareToGoOnline)
    mockDispatch.mockClear();
    mockUpdateStatus.mockClear();
    mockUserStatus = UserStatus.Offline;
    rerender(<StatusSheetScreen />);
    fireEvent.press(getByTestId(`status-choice-${UserStatus.Online}`));
    expect(mockDispatch).toHaveBeenCalledWith(
      StackActions.replace(RootScreen.UserStatusModal, {
        status: UserStatus.Online,
      }),
    );
    await act(async () => {
      runStatusConfirm(UserStatus.Online);
    });
    expect(confirmLocSpy).toHaveBeenCalledTimes(1);
    expect(prepareSpy).toHaveBeenCalledTimes(1);
    expect(mockUpdateStatus).toHaveBeenCalledWith(UserStatus.Online);
  });

  it('closes on close button and on tapping outside the sheet, and wraps choices in a ScrollView for large letters (AC-10)', () => {
    const { getByTestId, UNSAFE_getByType } = render(<StatusSheetScreen />);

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
