import React from 'react';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { act, render, screen } from '@testing-library/react-native';
import { MainStack } from './MainNavigation';
import { MainScreens, MainStackParamList } from './types';
import { markJustLoggedIn, takeJustLoggedIn } from '@app/services/afterLogin';

jest.mock('../tabs/TabNavigation', () => {
  const { View } = require('react-native');
  return {
    Tabs: () => <View testID="mock-tabs" />,
  };
});

jest.mock('@app/screens/Permissions/Permissions', () => {
  const { View } = require('react-native');
  return {
    Permissions: () => <View testID="mock-permissions-screen" />,
  };
});

jest.mock('@app/screens/ComplaintPage/ComplaintPage', () => {
  const { View } = require('react-native');
  return {
    ComplaintPage: ({ route }: any) => (
      <View testID={`mock-complaint-page-${route.params.complaintId}`} />
    ),
  };
});

// Stands in for the screen, so that this test needs no server. It draws only when the stack opens it.
jest.mock('@app/screens/SettingsStack/SignedInPhones/SignedInPhones', () => {
  const { View } = require('react-native');
  return {
    SignedInPhones: () => <View testID="mock-signed-in-phones-screen" />,
  };
});

// Spec 0117 (AC-1): the Account row's route leads to the screen.
describe('MainNavigation: Signed in phones (spec 0117, AC-1)', () => {
  it('has a route that opens the screen, and it is not open before', () => {
    takeJustLoggedIn();
    const ref = createNavigationContainerRef<MainStackParamList>();
    render(
      <NavigationContainer ref={ref}>
        <MainStack />
      </NavigationContainer>,
    );
    expect(screen.queryByTestId('mock-signed-in-phones-screen')).toBeNull();

    act(() => ref.navigate(MainScreens.SignedInPhones));

    expect(screen.getByTestId('mock-signed-in-phones-screen')).toBeTruthy();
  });
});

describe('MainNavigation: the page of one complaint (spec 0092)', () => {
  it('has a route that opens it with the complaint id', () => {
    takeJustLoggedIn();
    const ref = createNavigationContainerRef<MainStackParamList>();
    render(
      <NavigationContainer ref={ref}>
        <MainStack />
      </NavigationContainer>,
    );

    act(() =>
      ref.navigate(MainScreens.ComplaintPage, { complaintId: 'comp-7' }),
    );

    expect(screen.getByTestId('mock-complaint-page-comp-7')).toBeTruthy();
  });
});

describe('MainNavigation initial route decision (spec 0039, AC-15)', () => {
  beforeEach(() => {
    // Clear the in-memory flag
    takeJustLoggedIn();
  });

  it('on an app restart while logged in (no in-memory flag), Permissions is not shown and the tabs are the initial route', () => {
    render(
      <NavigationContainer>
        <MainStack />
      </NavigationContainer>,
    );

    expect(screen.getByTestId('mock-tabs')).toBeTruthy();
    expect(screen.queryByTestId('mock-permissions-screen')).toBeNull();
  });

  it('after a login or reset (in-memory flag set), Permissions is the first screen', () => {
    markJustLoggedIn();

    render(
      <NavigationContainer>
        <MainStack />
      </NavigationContainer>,
    );

    expect(screen.getByTestId('mock-permissions-screen')).toBeTruthy();
  });

  it('mount the stack after a login, unmount, mount again: the tabs, not Permissions, the second time', () => {
    markJustLoggedIn();

    const { unmount } = render(
      <NavigationContainer>
        <MainStack />
      </NavigationContainer>,
    );

    expect(screen.getByTestId('mock-permissions-screen')).toBeTruthy();

    unmount();

    render(
      <NavigationContainer>
        <MainStack />
      </NavigationContainer>,
    );

    expect(screen.getByTestId('mock-tabs')).toBeTruthy();
    expect(screen.queryByTestId('mock-permissions-screen')).toBeNull();
  });
});
