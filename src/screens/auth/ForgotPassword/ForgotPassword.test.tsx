import React from 'react';
import { Alert } from 'react-native';
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ForgotPassword } from './ForgotPassword';
import { services } from '@app/services/service';
import { Button } from '@app/components/Button/Button';
import { AuthScreen } from '@app/navigation/auth/types';
import i18n from '@app/localization/i18n';

describe('ForgotPassword screen (specs 0039, AC-6; 0093, AC-9, AC-11)', () => {
  let queryClient: QueryClient;
  let alertSpy: jest.SpyInstance;

  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    alertSpy = jest.spyOn(Alert, 'alert');
  });

  afterEach(() => {
    cleanup();
    alertSpy.mockRestore();
    queryClient.clear();
  });

  const renderScreen = (emailParam: string = '') =>
    render(
      <QueryClientProvider client={queryClient}>
        <ForgotPassword
          navigation={mockNavigation}
          route={{ params: { email: emailParam } } as any}
        />
      </QueryClientProvider>,
    );

  const box = () => screen.queryByTestId('auth-failure');

  it('has a header with Back, one line, and Send code (AC-11)', () => {
    renderScreen();

    expect(screen.getByText('Reset your password')).toBeTruthy();
    expect(
      screen.getByText("Type your login email. We'll send you a 6 digit code."),
    ).toBeTruthy();
    expect(screen.getByTestId('form-footer')).toBeTruthy();
    fireEvent.press(screen.getByTestId('screen-back'));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('opens with the typed email filled in from navigation params (AC-6)', () => {
    renderScreen('typed-rider@example.com');

    const emailField = screen.getByLabelText(i18n.t('translations:email'));
    expect(emailField.props.value).toBe('typed-rider@example.com');
  });

  it('Send code is disabled until the email looks like a valid email (AC-6)', () => {
    renderScreen('');

    const emailField = screen.getByLabelText(i18n.t('translations:email'));
    const getButton = () => screen.UNSAFE_getByType(Button);

    // Empty
    expect(getButton().props.disabled).toBe(true);

    // Invalid email
    fireEvent.changeText(emailField, 'notanemail');
    expect(getButton().props.disabled).toBe(true);

    fireEvent.changeText(emailField, 'missingatsign.com');
    expect(getButton().props.disabled).toBe(true);

    // Valid email
    fireEvent.changeText(emailField, 'rider@example.com');
    expect(getButton().props.disabled).toBe(false);
  });

  it('any 2xx opens Enter code screen with the email (AC-6)', async () => {
    const forgotSpy = jest
      .spyOn(services.userService, 'forgotPassword')
      .mockResolvedValue(undefined);

    renderScreen('rider@example.com');

    const sendButton = screen.getByText(i18n.t('translations:send_code'));
    fireEvent.press(sendButton);

    await waitFor(() => {
      expect(forgotSpy).toHaveBeenCalledWith(
        'rider@example.com',
        expect.anything(),
      );
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        AuthScreen.EnterCode,
        {
          email: 'rider@example.com',
        },
      );
    });
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it.each<[string, number | undefined, string]>([
    [
      '503',
      503,
      "Reset by email isn't set up yet. Ask the co-op to set a new password.",
    ],
    ['429', 429, 'Too many tries. Wait a minute and try again.'],
    [
      'no response',
      undefined,
      'No connection. Check your signal and try again.',
    ],
  ])(
    '%s: a box says so, the email stays, and so does the screen (AC-9)',
    async (_name, status, words) => {
      const error: any = new Error('refused');
      if (status) {
        error.response = { status, data: {} };
      }
      jest
        .spyOn(services.userService, 'forgotPassword')
        .mockRejectedValue(error);
      renderScreen('rider@example.com');

      fireEvent.press(screen.getByText(i18n.t('translations:send_code')));

      await waitFor(() => expect(box()).toBeTruthy());
      expect(box()!.props.accessibilityLabel).toBe(words);
      expect(
        screen.getByLabelText(i18n.t('translations:email')).props.value,
      ).toBe('rider@example.com');
      expect(mockNavigation.navigate).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
    },
  );
});
