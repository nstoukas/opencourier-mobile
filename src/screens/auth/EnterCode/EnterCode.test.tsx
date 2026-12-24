import React from 'react';
import { Alert } from 'react-native';
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  EnterCode,
  isCodeComplete,
  isNewPasswordLongEnough,
} from './EnterCode';
import { services } from '@app/services/service';
import * as afterLogin from '@app/services/afterLogin';
import * as languageApi from '@app/localization/languageApi';
import { Button, ButtonType } from '@app/components/Button/Button';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import i18n from '@app/localization/i18n';

describe('EnterCode screen (specs 0039, AC-6, AC-10, AC-11; 0093, AC-9, AC-12)', () => {
  let queryClient: QueryClient;
  let alertSpy: jest.SpyInstance;
  let markJustLoggedInSpy: jest.SpyInstance;
  let sendLanguageSpy: jest.SpyInstance;

  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  const testEmail = 'rider@example.com';

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, retryDelay: 0, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    alertSpy = jest.spyOn(Alert, 'alert');
    markJustLoggedInSpy = jest.spyOn(afterLogin, 'markJustLoggedIn');
    sendLanguageSpy = jest
      .spyOn(languageApi, 'sendLanguageToServer')
      .mockImplementation();
  });

  afterEach(async () => {
    cleanup();
    alertSpy.mockRestore();
    markJustLoggedInSpy.mockRestore();
    sendLanguageSpy.mockRestore();
    queryClient.clear();
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  const renderScreen = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <EnterCode
          navigation={mockNavigation}
          route={{ params: { email: testEmail } } as any}
        />
      </QueryClientProvider>,
    );

  describe('Pure validation helpers (AC-10, AC-11)', () => {
    it('isCodeComplete requires exactly 6 digits', () => {
      expect(isCodeComplete('004219')).toBe(true);
      expect(isCodeComplete('123456')).toBe(true);
      expect(isCodeComplete('12345')).toBe(false);
      expect(isCodeComplete('1234567')).toBe(false);
      expect(isCodeComplete('abcdef')).toBe(false);
      expect(isCodeComplete('')).toBe(false);
    });

    it('isNewPasswordLongEnough requires between 8 and 72 characters inclusive', () => {
      expect(isNewPasswordLongEnough('1234567')).toBe(false);
      expect(isNewPasswordLongEnough('12345678')).toBe(true);
      expect(isNewPasswordLongEnough('a'.repeat(72))).toBe(true);
      expect(isNewPasswordLongEnough('a'.repeat(73))).toBe(false);
    });
  });

  const box = () => screen.queryByTestId('auth-failure');
  const code = () => screen.getByLabelText(i18n.t('translations:code_label'));
  const password = () =>
    screen.getByLabelText(
      new RegExp(`^${i18n.t('translations:new_password')}(,|$)`),
    );
  const submitButton = () =>
    screen.queryByText(i18n.t('translations:set_password_and_log_in'));
  const fill = () => {
    fireEvent.changeText(code(), '123456');
    fireEvent.changeText(password(), 'new-password-123');
  };
  const refused = (status: number) => {
    const error: any = new Error('refused');
    error.response = { status, data: {} };
    return error;
  };
  const goodReset = () =>
    jest.spyOn(services.userService, 'resetPassword').mockResolvedValue({
      result: { session: { accessToken: 'a', refreshToken: 'r' } },
    } as any);
  // A second more than the wait: the screen's clock ticks once a second, not from the last ask.
  const waitOutCountdown = () =>
    act(() => {
      jest.advanceTimersByTime(61000);
    });

  it('has a header with Back, one line with the email, the password rule and "No mail?" (AC-12)', () => {
    renderScreen();

    expect(screen.getByText('Enter the code')).toBeTruthy();
    expect(
      screen.getByText(
        `If ${testEmail} is a rider's login, a code is on its way. It works for 15 minutes.`,
      ),
    ).toBeTruthy();
    expect(screen.getByText('8 to 72 characters')).toBeTruthy();
    expect(screen.getByText('No mail? Ask the co-op.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('screen-back'));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('"Send a new code" is an outline button (AC-12)', () => {
    renderScreen();
    const resend = screen
      .UNSAFE_getAllByType(Button)
      .find(b => b.props.title.startsWith('Send a new code'))!;
    expect(resend.props.type).toBe(ButtonType.white);
    expect(resend.props.disabled).toBe(true);
  });

  it('a code pasted as "407 188" is sent as six digits (AC-12)', async () => {
    const reset = goodReset();
    jest
      .spyOn(services.userService, 'getUser')
      .mockImplementation(() => new Promise(() => {}) as any);
    renderScreen();

    fireEvent.changeText(code(), '407 188');
    fireEvent.changeText(password(), 'new-password-123');
    fireEvent.press(submitButton()!);

    await waitFor(() => expect(reset).toHaveBeenCalled());
    expect(reset.mock.calls[0][0]).toEqual({
      email: testEmail,
      code: '407188',
      password: 'new-password-123',
    });
  });

  it('a new code sent: a green box (AC-12)', async () => {
    const forgot = jest
      .spyOn(services.userService, 'forgotPassword')
      .mockResolvedValue(undefined);
    renderScreen();
    waitOutCountdown();

    fireEvent.press(screen.getByText(i18n.t('translations:send_new_code')));

    await waitFor(() =>
      expect(screen.getByText('A new code is on its way.')).toBeTruthy(),
    );
    expect(forgot).toHaveBeenCalledWith(testEmail, expect.anything());
    expect(screen.UNSAFE_getByType(StatusBox).props.tone).toBe('green');
    expect(box()).toBeNull();
  });

  it('the green box goes as soon as the code is tried, before any answer (AC-12)', async () => {
    jest
      .spyOn(services.userService, 'forgotPassword')
      .mockResolvedValue(undefined);
    jest
      .spyOn(services.userService, 'resetPassword')
      .mockImplementation(() => new Promise(() => {}) as any);
    renderScreen();
    fill();
    waitOutCountdown();
    fireEvent.press(screen.getByText(i18n.t('translations:send_new_code')));
    await waitFor(() =>
      expect(screen.getByText('A new code is on its way.')).toBeTruthy(),
    );

    fireEvent.press(submitButton()!);

    await waitFor(() =>
      expect(screen.queryByText('A new code is on its way.')).toBeNull(),
    );
    expect(box()).toBeNull();
  });

  it('the box at the top is about the newest try only, whichever button it was (AC-9)', async () => {
    jest
      .spyOn(services.userService, 'resetPassword')
      .mockRejectedValue(refused(400));
    jest
      .spyOn(services.userService, 'forgotPassword')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(refused(429));
    renderScreen();
    fill();

    // A refused code, then a new code asked for: the refusal goes, the green box comes.
    fireEvent.press(submitButton()!);
    await waitFor(() => expect(box()).toBeTruthy());
    waitOutCountdown();
    fireEvent.press(screen.getByText(i18n.t('translations:send_new_code')));
    await waitFor(() =>
      expect(screen.getByText('A new code is on its way.')).toBeTruthy(),
    );
    expect(box()).toBeNull();

    // Another try of the code: the green box goes.
    fireEvent.press(submitButton()!);
    await waitFor(() => expect(box()).toBeTruthy());
    expect(screen.queryByText('A new code is on its way.')).toBeNull();

    // A refused ask for a code says its own words, not the code's.
    waitOutCountdown();
    fireEvent.press(screen.getByText(i18n.t('translations:send_new_code')));
    await waitFor(() =>
      expect(box()!.props.accessibilityLabel).toBe(
        'Too many tries. Wait a minute and try again.',
      ),
    );
  });

  describe('60 second countdown for resending code (AC-6)', () => {
    it('initially disables "Send a new code" with countdown, and enables it only after 60 seconds', () => {
      renderScreen();

      // At 0s: button shows countdown and is disabled
      expect(
        screen.getByText(
          i18n.t('translations:send_new_code_in', { seconds: 60 }),
        ),
      ).toBeTruthy();

      // Advance by 30s
      act(() => {
        jest.advanceTimersByTime(30000);
      });
      expect(
        screen.getByText(
          i18n.t('translations:send_new_code_in', { seconds: 30 }),
        ),
      ).toBeTruthy();

      // Advance another 30s (total 60s)
      act(() => {
        jest.advanceTimersByTime(30000);
      });

      // Now wait has reached 0: shows "Send a new code"
      const resendButton = screen.getByText(
        i18n.t('translations:send_new_code'),
      );
      expect(resendButton).toBeTruthy();
    });
  });

  describe('Form submission and validation (AC-10, AC-11)', () => {
    it('"Set password and log in" is disabled until code is 6 digits and password is 8 to 72 characters', () => {
      renderScreen();

      const codeField = screen.getByLabelText(
        i18n.t('translations:code_label'),
      );
      const passwordField = screen.getByLabelText(
        new RegExp(`^${i18n.t('translations:new_password')}(,|$)`),
      );
      const getSubmitButton = () =>
        screen
          .UNSAFE_getAllByType(Button)
          .find(
            b =>
              b.props.title === i18n.t('translations:set_password_and_log_in'),
          )!;

      // Initially disabled
      expect(getSubmitButton().props.disabled).toBe(true);

      // 5-digit code with valid password -> disabled
      fireEvent.changeText(codeField, '00421');
      fireEvent.changeText(passwordField, 'validpassword1');
      expect(getSubmitButton().props.disabled).toBe(true);

      // 6-digit code with 7-character password -> disabled
      fireEvent.changeText(codeField, '004219');
      fireEvent.changeText(passwordField, 'short12');
      expect(getSubmitButton().props.disabled).toBe(true);

      // 6-digit code with 8-character password -> enabled!
      fireEvent.changeText(passwordField, 'validpassword1');
      expect(getSubmitButton().props.disabled).toBe(false);
    });

    it('sends email, code as a string preserving leading zeros, and password (AC-10, AC-11)', async () => {
      const resetSpy = jest
        .spyOn(services.userService, 'resetPassword')
        .mockResolvedValue({
          result: { session: { accessToken: 'a', refreshToken: 'r' } },
        } as any);

      renderScreen();

      fireEvent.changeText(
        screen.getByLabelText(i18n.t('translations:code_label')),
        '004219',
      );
      fireEvent.changeText(
        screen.getByLabelText(
          new RegExp(`^${i18n.t('translations:new_password')}(,|$)`),
        ),
        'my-new-password-123',
      );

      fireEvent.press(
        screen.getByText(i18n.t('translations:set_password_and_log_in')),
      );

      await waitFor(() => {
        expect(resetSpy).toHaveBeenCalledWith(
          {
            email: testEmail,
            code: '004219',
            password: 'my-new-password-123',
          },
          expect.anything(),
        );
        expect(markJustLoggedInSpy).toHaveBeenCalledTimes(1);
        expect(sendLanguageSpy).toHaveBeenCalledTimes(1);
      });
      expect(alertSpy).not.toHaveBeenCalled();
    });

    it('after successful reset, button never resends reset, and if loading user fails, shows retry button that refetches user (Clause 8)', async () => {
      const resetSpy = jest
        .spyOn(services.userService, 'resetPassword')
        .mockResolvedValue({
          result: { session: { accessToken: 'a', refreshToken: 'r' } },
        } as any);

      const getUserSpy = jest
        .spyOn(services.userService, 'getUser')
        .mockRejectedValue(new Error('User fetch network error'));

      renderScreen();

      fireEvent.changeText(
        screen.getByLabelText(i18n.t('translations:code_label')),
        '004219',
      );
      fireEvent.changeText(
        screen.getByLabelText(
          new RegExp(`^${i18n.t('translations:new_password')}(,|$)`),
        ),
        'my-new-password-123',
      );

      const mainButton = screen.getByText(
        i18n.t('translations:set_password_and_log_in'),
      );
      fireEvent.press(mainButton);

      await waitFor(() => {
        expect(resetSpy).toHaveBeenCalledTimes(1);
      });

      // Pressing again or submitting via keyboard does NOT call resetPassword a second time
      fireEvent.press(mainButton);
      const passwordField = screen.getByLabelText(
        new RegExp(`^${i18n.t('translations:new_password')}(,|$)`),
      );
      fireEvent(passwordField, 'submitEditing');
      expect(resetSpy).toHaveBeenCalledTimes(1);

      // The rider could not be loaded: a yellow box says the password is set, and the button is Try again.
      await waitFor(() =>
        expect(screen.getByText('Your new password is set')).toBeTruthy(),
      );
      expect(
        screen.getByText('The login did not finish. Try again.'),
      ).toBeTruthy();
      expect(screen.UNSAFE_getByType(StatusBox).props.tone).toBe('yellow');
      expect(box()).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:set_password_and_log_in')),
      ).toBeNull();
      const loads = getUserSpy.mock.calls.length;

      // The keyboard's own "done" never sends the code again either.
      fireEvent(password(), 'submitEditing');

      // Try again loads the rider and never sends the code again.
      fireEvent.press(screen.getByText('Try again'));
      await waitFor(() =>
        expect(getUserSpy.mock.calls.length).toBeGreaterThan(loads),
      );
      expect(resetSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Error handling (AC-10, AC-11; 0093, AC-9)', () => {
    it.each<[number, string]>([
      [400, 'That code is wrong or has expired. Ask for a new one.'],
      [429, 'Too many tries. Wait a minute and try again.'],
    ])(
      '%d: a box says so, and the code and password stay',
      async (status, words) => {
        jest
          .spyOn(services.userService, 'resetPassword')
          .mockRejectedValue(refused(status));
        renderScreen();
        fill();

        fireEvent.press(submitButton()!);

        await waitFor(() => expect(box()).toBeTruthy());
        expect(box()!.props.accessibilityLabel).toBe(words);
        expect(code().props.value).toBe('123456');
        expect(password().props.value).toBe('new-password-123');
        expect(alertSpy).not.toHaveBeenCalled();
      },
    );
  });
  // Row 382: a try that got no answer may have changed the password, and then the code is spent.
  describe('a reset whose answer was lost (row 382)', () => {
    const MAYBE = 'Your new password may already be set';
    const lost = () => new Error('Network Error');
    const tries = (...errors: Error[]) => {
      const spy = jest.spyOn(services.userService, 'resetPassword');
      errors.forEach(error => spy.mockRejectedValueOnce(error));
      return spy;
    };
    const press = async (spy: jest.SpyInstance, times: number) => {
      fireEvent.press(submitButton()!);
      await waitFor(() => expect(spy).toHaveBeenCalledTimes(times));
      await act(async () => {
        jest.advanceTimersByTime(10);
      });
    };

    it('a lost try, then a 400 for the same code: says it may be set, not a wrong code', async () => {
      const spy = tries(lost(), refused(400));
      renderScreen();
      fill();

      await press(spy, 1);
      expect(screen.queryByText(MAYBE)).toBeNull();
      await press(spy, 2);

      expect(screen.getByText(MAYBE)).toBeTruthy();
      expect(
        screen.getByText('Try logging in with it, or ask for a new code.'),
      ).toBeTruthy();
      expect(box()).toBeNull();
    });

    it('a 400 with no lost try is still the wrong code', async () => {
      const spy = tries(refused(400));
      renderScreen();
      fill();

      await press(spy, 1);

      expect(box()).toBeTruthy();
      expect(screen.queryByText(MAYBE)).toBeNull();
    });

    it('a 400 for another code than the lost one is still the wrong code', async () => {
      const spy = tries(lost(), refused(400));
      renderScreen();
      fill();
      await press(spy, 1);

      fireEvent.changeText(code(), '654321');
      await press(spy, 2);

      expect(box()).toBeTruthy();
      expect(screen.queryByText(MAYBE)).toBeNull();
    });

    it('asking for a new code clears it', async () => {
      const spy = tries(lost(), refused(400));
      jest
        .spyOn(services.userService, 'forgotPassword')
        .mockResolvedValue(undefined);
      renderScreen();
      fill();
      await press(spy, 1);
      await press(spy, 2);
      expect(screen.getByText(MAYBE)).toBeTruthy();

      waitOutCountdown();
      fireEvent.press(screen.getByText(i18n.t('translations:send_new_code')));

      await waitFor(() =>
        expect(screen.getByText('A new code is on its way.')).toBeTruthy(),
      );
      expect(screen.queryByText(MAYBE)).toBeNull();
    });

    it('has its words in Greek', () => {
      expect(i18n.t('translations:reset_maybe_title', { lng: 'el' })).toBe(
        'Ο νέος κωδικός πρόσβασης ίσως έχει ήδη οριστεί',
      );
    });
  });
});
