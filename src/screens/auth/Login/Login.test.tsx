import React from 'react';
import { Alert, NativeModules, Text } from 'react-native';
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Login } from './Login';
import { Button } from '@app/components/Button/Button';
import { services } from '@app/services/service';
import * as afterLogin from '@app/services/afterLogin';
import * as languageApi from '@app/localization/languageApi';
import * as config from '@app/utilities/config';
import { AuthScreen } from '@app/navigation/auth/types';
import i18n from '@app/localization/i18n';

describe('Login screen (specs 0039, AC-4, AC-5; 0093, AC-8 to AC-10)', () => {
  let queryClient: QueryClient;
  let alertSpy: jest.SpyInstance;
  let markJustLoggedInSpy: jest.SpyInstance;
  let sendLanguageSpy: jest.SpyInstance;

  const mockNavigation: any = {
    navigate: jest.fn(),
    goBack: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        // The hook asks for one retry of reading the rider; no wait before it here.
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

  afterEach(() => {
    cleanup();
    alertSpy.mockRestore();
    markJustLoggedInSpy.mockRestore();
    sendLanguageSpy.mockRestore();
    queryClient.clear();
  });

  const renderScreen = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <Login navigation={mockNavigation} route={{} as any} />
      </QueryClientProvider>,
    );

  const type = (email: string, password: string) => {
    fireEvent.changeText(
      screen.getByLabelText(i18n.t('translations:email')),
      email,
    );
    fireEvent.changeText(
      screen.getByLabelText(i18n.t('translations:password')),
      password,
    );
  };
  const tryToLogIn = () => {
    type('rider@example.com', 'password123');
    fireEvent.press(screen.getByText(i18n.t('translations:log_in')));
  };
  const box = () => screen.queryByTestId('auth-failure');
  const refused = (status?: number, code?: string, message?: string) => {
    const error: any = new Error('refused');
    if (status !== undefined) {
      error.response = {
        status,
        data: code ? { result: [{ code, message }] } : {},
      };
    }
    return error;
  };

  it('no error is shown before an attempt (AC-5)', () => {
    renderScreen();
    expect(box()).toBeNull();
  });

  it("shows the sign's title and the co-op's name, with no pop up (AC-8)", () => {
    renderScreen();

    expect(screen.getByText('Log in to start riding')).toBeTruthy();
    expect(screen.getByText('Volos Couriers Co-op')).toBeTruthy();
    expect(screen.queryByTestId('screen-back')).toBeNull();
  });

  describe('Form validation and submission state (AC-5)', () => {
    it('Log in is disabled while email or password is empty, and enabled when both are filled', () => {
      renderScreen();

      const getButton = () => screen.UNSAFE_getByType(Button);
      const emailField = screen.getByLabelText(i18n.t('translations:email'));
      const passwordField = screen.getByLabelText(
        i18n.t('translations:password'),
      );

      // Both empty
      expect(getButton().props.disabled).toBe(true);

      // Only email filled
      fireEvent.changeText(emailField, 'rider@example.com');
      expect(getButton().props.disabled).toBe(true);

      // Both filled
      fireEvent.changeText(passwordField, 'secret123');
      expect(getButton().props.disabled).toBe(false);

      // Password cleared
      fireEvent.changeText(passwordField, '');
      expect(getButton().props.disabled).toBe(true);
    });

    it('Log in is disabled while the request runs (AC-5)', async () => {
      let resolveLogin: (res: any) => void = () => {};
      const loginPromise = new Promise(resolve => {
        resolveLogin = resolve;
      });
      jest
        .spyOn(services.userService, 'login')
        .mockImplementation(() => loginPromise as any);

      renderScreen();

      fireEvent.changeText(
        screen.getByLabelText(i18n.t('translations:email')),
        'rider@example.com',
      );
      fireEvent.changeText(
        screen.getByLabelText(i18n.t('translations:password')),
        'secret123',
      );

      const button = screen.UNSAFE_getByType(Button);
      expect(button.props.disabled).toBe(false);

      fireEvent.press(screen.getByText(i18n.t('translations:log_in')));

      // While pending, button is disabled
      await waitFor(() => {
        expect(screen.UNSAFE_getByType(Button).props.disabled).toBe(true);
      });

      resolveLogin({
        result: { session: { accessToken: 'tok', refreshToken: 'ref' } },
      });
      await waitFor(() => {
        expect(markJustLoggedInSpy).toHaveBeenCalled();
        expect(sendLanguageSpy).toHaveBeenCalled();
      });
    });
  });

  describe('what went wrong is a box over the form (AC-9)', () => {
    it.each<[string, any, string, string]>([
      [
        '403',
        refused(403),
        "That email and password don't match",
        'Try again, or reset your password.',
      ],
      ['429', refused(429), 'Too many tries', 'Wait a minute and try again.'],
      [
        'no response',
        refused(),
        'No connection',
        'Check your signal and try again.',
      ],
      [
        'another error',
        refused(500),
        'Something went wrong',
        'Try again in a minute.',
      ],
      [
        'a deactivated account',
        refused(401, 'ACCOUNT_DEACTIVATED', 'Call the co-op on 24210.'),
        'Your account was deactivated',
        'Call the co-op on 24210.',
      ],
    ])(
      '%s: names itself, keeps what was typed, and opens no pop up',
      async (_name, error, title, line) => {
        jest.spyOn(services.userService, 'login').mockRejectedValue(error);
        renderScreen();

        tryToLogIn();

        await waitFor(() => expect(box()).toBeTruthy());
        expect(box()!.props.accessibilityLabel).toBe(`${title}. ${line}`);
        expect(
          screen.getByLabelText(i18n.t('translations:email')).props.value,
        ).toBe('rider@example.com');
        expect(
          screen.getByLabelText(i18n.t('translations:password')).props.value,
        ).toBe('password123');
        // Over what was typed.
        const texts = screen
          .UNSAFE_getAllByType(Text)
          .map(t => String(t.props.children));
        expect(texts.indexOf(title)).toBeGreaterThanOrEqual(0);
        expect(texts.indexOf(title)).toBeLessThan(
          texts.indexOf(i18n.t('translations:email')),
        );
        expect(alertSpy).not.toHaveBeenCalled();
      },
    );

    it('goes with the next try', async () => {
      const login = jest
        .spyOn(services.userService, 'login')
        .mockRejectedValueOnce(refused(403))
        .mockImplementation(() => new Promise(() => {}) as any);
      renderScreen();
      tryToLogIn();
      await waitFor(() => expect(box()).toBeTruthy());

      fireEvent.press(screen.getByText(i18n.t('translations:log_in')));

      await waitFor(() => expect(box()).toBeNull());
      expect(login).toHaveBeenCalledTimes(2);
    });
  });

  describe('after a good log in (AC-8)', () => {
    const goodLogin = () =>
      jest.spyOn(services.userService, 'login').mockResolvedValue({
        result: { session: { accessToken: 'a', refreshToken: 'r' } },
      } as any);
    const button = () => screen.UNSAFE_getByType(Button);

    it('the button stays busy while the rider is loaded', async () => {
      goodLogin();
      jest
        .spyOn(services.userService, 'getUser')
        .mockImplementation(() => new Promise(() => {}) as any);
      renderScreen();

      tryToLogIn();

      await waitFor(() => expect(markJustLoggedInSpy).toHaveBeenCalledTimes(1));
      expect(button().props.isLoading).toBe(true);
      expect(button().props.disabled).toBe(true);
      expect(box()).toBeNull();
    });

    it('when the rider cannot be loaded: the box says it, and the button logs in again', async () => {
      const login = goodLogin();
      const getUser = jest
        .spyOn(services.userService, 'getUser')
        .mockRejectedValue(refused());
      renderScreen();

      tryToLogIn();

      await waitFor(() => expect(box()).toBeTruthy());
      expect(box()!.props.accessibilityLabel).toBe(
        'No connection. Check your signal and try again.',
      );
      // Read once more, and no more.
      expect(getUser).toHaveBeenCalledTimes(2);
      expect(button().props.isLoading).toBe(false);
      expect(button().props.disabled).toBe(false);

      fireEvent.press(screen.getByText(i18n.t('translations:log_in')));
      await waitFor(() => expect(login).toHaveBeenCalledTimes(2));
    });
  });

  it('any 2xx is success and marks just logged in (AC-5)', async () => {
    jest.spyOn(services.userService, 'login').mockResolvedValue({
      result: { session: { accessToken: 'a', refreshToken: 'r' } },
    } as any);

    renderScreen();

    fireEvent.changeText(
      screen.getByLabelText(i18n.t('translations:email')),
      'rider@example.com',
    );
    fireEvent.changeText(
      screen.getByLabelText(i18n.t('translations:password')),
      'goodpassword',
    );
    fireEvent.press(screen.getByText(i18n.t('translations:log_in')));

    await waitFor(() => {
      expect(markJustLoggedInSpy).toHaveBeenCalledTimes(1);
    });
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('navigates to ForgotPassword with trimmed email when link is tapped (AC-6)', () => {
    renderScreen();

    fireEvent.changeText(
      screen.getByLabelText(i18n.t('translations:email')),
      '  rider@example.com  ',
    );
    fireEvent.press(screen.getByText(i18n.t('translations:forgot_password')));

    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      AuthScreen.ForgotPassword,
      {
        email: 'rider@example.com',
      },
    );
  });

  // Spec 0078, AC-25: the riders' privacy notice is readable from the sign in screen, signed out.
  it('has a privacy notice link that opens the Privacy notice screen without any token (AC-25)', () => {
    renderScreen();

    fireEvent.press(screen.getByText(i18n.t('translations:privacy_notice')));

    expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      AuthScreen.PrivacyNotice,
    );
  });

  describe('Release build without a safe address (AC-4)', () => {
    it('shows warning sentence, disables form, and pressing Log in sends no request', () => {
      // Mock hasUsableAddress as false
      const origHasUsable = config.hasUsableAddress;
      (config as any).hasUsableAddress = false;

      const loginSpy = jest.spyOn(services.userService, 'login');

      try {
        renderScreen();

        expect(
          screen.getByText(
            "This app was built without the co-op's address. Tell the co-op.",
          ),
        ).toBeTruthy();
        // A red box (AC-10), and neither way on to a send works.
        fireEvent.press(
          screen.getByText(i18n.t('translations:forgot_password')),
        );
        expect(mockNavigation.navigate).not.toHaveBeenCalled();

        const emailField = screen.getByLabelText(i18n.t('translations:email'));
        const passwordField = screen.getByLabelText(
          i18n.t('translations:password'),
        );
        expect(emailField.props.editable).toBe(false);
        expect(passwordField.props.editable).toBe(false);

        const button = screen.UNSAFE_getByType(Button);
        expect(button.props.disabled).toBe(true);

        fireEvent.press(screen.getByText(i18n.t('translations:log_in')));
        expect(loginSpy).not.toHaveBeenCalled();
      } finally {
        (config as any).hasUsableAddress = origHasUsable;
      }
    });
  });

  // Scope row 433: Login tells Android once that the screen is up, never repeats on redraw,
  // and still renders cleanly when NativeModules.Measure is missing (iPhone).
  describe('reports ready to Android (scope row 433)', () => {
    let originalMeasure: unknown;

    beforeEach(() => {
      jest.useFakeTimers();
      originalMeasure = NativeModules.Measure;
    });

    afterEach(() => {
      cleanup();
      NativeModules.Measure = originalMeasure;
      jest.clearAllTimers();
      jest.useRealTimers();
    });

    it('calls NativeModules.Measure.reportReady() once on mount and not again when the screen redraws', () => {
      const reportReady = jest.fn();
      NativeModules.Measure = { reportReady };

      renderScreen();
      expect(reportReady).toHaveBeenCalledTimes(1);

      // Typing updates Login state and forces a redraw without unmounting.
      fireEvent.changeText(
        screen.getByLabelText(i18n.t('translations:email')),
        'rider@example.com',
      );
      fireEvent.changeText(
        screen.getByLabelText(i18n.t('translations:password')),
        'secret123',
      );
      expect(reportReady).toHaveBeenCalledTimes(1);
    });

    it('renders cleanly when NativeModules.Measure is missing (iPhone)', () => {
      NativeModules.Measure = undefined;

      expect(() => renderScreen()).not.toThrow();
      expect(screen.getByText('Log in to start riding')).toBeTruthy();
    });
  });
});
