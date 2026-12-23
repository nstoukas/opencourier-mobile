import React from 'react';
import { ActivityIndicator, Image } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StackActions } from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import { RootScreen } from '@app/navigation/types';
import { services } from '@app/services/service';
import { LoadingScreen } from './Loading';

// Specs 0039 (AC-1) and 0093 (AC-7): the first thing the app draws.
describe('LoadingScreen', () => {
  const navigation: any = { dispatch: jest.fn() };
  let queryClient: QueryClient;
  let getUser: jest.SpyInstance;

  const failed = (status?: number) => {
    const error: any = new Error('failed');
    if (status) {
      error.response = { status, data: {} };
    }
    return error;
  };
  const draw = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <LoadingScreen navigation={navigation} route={{} as any} />
      </QueryClientProvider>,
    );
  const spinner = () => screen.UNSAFE_queryByType(ActivityIndicator);

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0, gcTime: Infinity } },
    });
    getUser = jest
      .spyOn(services.userService, 'getUser')
      .mockImplementation(() => new Promise(() => {}) as any);
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    jest.restoreAllMocks();
  });

  it('shows the sign, a spinner and "Loading…"', async () => {
    await AsyncStorage.setItem('token', 'saved');
    draw();

    expect(screen.UNSAFE_getByType(Image)).toBeTruthy();
    expect(spinner()).toBeTruthy();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    await act(async () => {});
  });

  it('with no saved token, replaces itself with sign in and reads no rider', async () => {
    draw();

    await waitFor(() =>
      expect(navigation.dispatch).toHaveBeenCalledWith(
        StackActions.replace(RootScreen.Auth),
      ),
    );
    expect(getUser).not.toHaveBeenCalled();
  });

  it('with a saved token, reads the rider and stays', async () => {
    await AsyncStorage.setItem('token', 'saved');
    draw();

    await waitFor(() => expect(getUser).toHaveBeenCalled());
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it.each<[string, number | undefined, string]>([
    ['no signal', undefined, 'No connection. Check your signal and try again.'],
    [
      'a login that could not be renewed',
      401,
      'No connection. Check your signal and try again.',
    ],
    ['a server error', 500, 'Something went wrong. Try again in a minute.'],
  ])(
    '%s: after two reads says so with Try again, and stops spinning',
    async (_name, status, words) => {
      await AsyncStorage.setItem('token', 'saved');
      getUser.mockRejectedValue(failed(status));
      draw();

      await waitFor(() =>
        expect(screen.queryByTestId('auth-failure')).toBeTruthy(),
      );
      expect(screen.getByTestId('auth-failure').props.accessibilityLabel).toBe(
        words,
      );
      expect(getUser).toHaveBeenCalledTimes(2);
      expect(spinner()).toBeNull();
      expect(screen.queryByText('Loading…')).toBeNull();

      fireEvent.press(screen.getByText('Try again'));
      await waitFor(() => expect(getUser.mock.calls.length).toBeGreaterThan(2));
    },
  );
});
