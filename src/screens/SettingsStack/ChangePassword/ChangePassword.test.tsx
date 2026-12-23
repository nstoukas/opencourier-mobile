import React from 'react';
import { StyleSheet } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import messaging from '@react-native-firebase/messaging';
import i18n from '@app/localization/i18n';
import { Button } from '@app/components/Button/Button';
import * as dialog from '@app/services/dialog';
import { changePassword } from '@app/services/account/accountApi';
import { renderServerText } from '@app/localization/serverText';
import { color } from '@app/styles/theme';
import { ChangePassword, PASSWORD_MAX, PASSWORD_MIN } from './ChangePassword';

jest.mock('@app/services/account/accountApi', () => ({
  changePassword: jest.fn(),
}));

const mockChangePassword = changePassword as jest.Mock;

// Spec 0051 (AC-8, cross check 13): the rider changes their own password after giving the current one.
// The new one follows the existing rules (8 to 72 characters); a refusal is shown in the server's own
// sentence; this phone's push token goes along so it keeps its offer pushes.
describe('ChangePassword screen (spec 0051, AC-8)', () => {
  const navigation: any = { goBack: jest.fn() };

  const refusal = (message: string, status = 400, code = 'BAD_REQUEST') => ({
    response: {
      status,
      data: {
        error: true,
        result: [{ code, message, statusCode: status }],
      },
    },
  });

  const fieldBox = (key: string) => () =>
    screen.getByLabelText(new RegExp(`^${i18n.t(key)}(,|$)`));
  const currentBox = fieldBox('translations:password_current');
  const newBox = fieldBox('translations:password_new');
  const againBox = fieldBox('translations:password_new_again');
  const errorText = () => screen.getByTestId('change-password-error');
  const saveButton = () => screen.UNSAFE_getByType(Button);
  const fill = (current: string, next: string, again: string) => {
    fireEvent.changeText(currentBox(), current);
    fireEvent.changeText(newBox(), next);
    fireEvent.changeText(againBox(), again);
  };
  const renderScreen = () =>
    render(<ChangePassword navigation={navigation} route={{} as any} />);
  const done = () => screen.findByTestId('password-changed');

  beforeEach(() => {
    jest.clearAllMocks();
    mockChangePassword.mockResolvedValue(undefined);
    (messaging().getToken as jest.Mock).mockResolvedValue('token-this-phone');
  });

  afterEach(async () => {
    cleanup();
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  describe('the length rule: 8 to 72 characters', () => {
    it('the rule is 8 to 72', () => {
      expect(PASSWORD_MIN).toBe(8);
      expect(PASSWORD_MAX).toBe(72);
    });

    it('the rule stands under the new password before anything is typed (AC-17)', () => {
      renderScreen();

      expect(screen.getByText('8 to 72 characters')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('says too short, as an error, only after the rider leaves the field', () => {
      renderScreen();

      fireEvent.changeText(newBox(), '1234567');
      expect(screen.queryByRole('alert')).toBeNull();

      fireEvent(newBox(), 'blur', {});
      expect(screen.getByRole('alert').props.children).toBe(
        '8 to 72 characters',
      );

      // Back in the field, it is the quiet hint again.
      fireEvent(newBox(), 'focus', {});
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('a new password of 7 characters cannot be saved', () => {
      renderScreen();

      fill('current-password', '1234567', '1234567');

      expect(saveButton().props.disabled).toBe(true);
      fireEvent(saveButton(), 'press');
      expect(mockChangePassword).not.toHaveBeenCalled();
    });

    it('8 characters and 72 characters can be saved, with no error', () => {
      renderScreen();

      fill('current-password', '12345678', '12345678');
      expect(saveButton().props.disabled).toBe(false);
      fireEvent(newBox(), 'blur', {});
      expect(screen.queryByRole('alert')).toBeNull();

      fill('current-password', 'x'.repeat(72), 'x'.repeat(72));
      expect(saveButton().props.disabled).toBe(false);
    });

    it('73 characters cannot be saved', () => {
      renderScreen();

      fill('current-password', 'x'.repeat(73), 'x'.repeat(73));

      expect(saveButton().props.disabled).toBe(true);
      expect(newBox().props.maxLength).toBe(72);
    });

    it('nothing is shown as wrong before the rider types', () => {
      renderScreen();

      expect(saveButton().props.disabled).toBe(true);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(
        screen.queryByText('The two new passwords are not the same.'),
      ).toBeNull();
      expect(screen.queryByTestId('change-password-error')).toBeNull();
    });
  });

  describe('the two new passwords must match', () => {
    it('a mismatch cannot be saved and says so', () => {
      renderScreen();

      fill('current-password', 'a-new-password', 'a-new-passwore');

      expect(saveButton().props.disabled).toBe(true);
      expect(
        screen.getByText('The two new passwords are not the same.'),
      ).toBeTruthy();
      fireEvent(saveButton(), 'press');
      expect(mockChangePassword).not.toHaveBeenCalled();
    });

    it('a shorter repeat is not called wrong until it is as long, or the rider leaves it (AC-17)', () => {
      renderScreen();
      const words = 'The two new passwords are not the same.';

      fill('current-password', 'a-new-password', 'a-new-passwor');
      expect(screen.queryByText(words)).toBeNull();

      fireEvent(againBox(), 'blur', {});
      expect(screen.getByText(words)).toBeTruthy();
    });

    it('once they match, the words go and it can be saved', () => {
      renderScreen();

      fill('current-password', 'a-new-password', 'a-new-passwore');
      fireEvent.changeText(againBox(), 'a-new-password');

      expect(
        screen.queryByText('The two new passwords are not the same.'),
      ).toBeNull();
      expect(saveButton().props.disabled).toBe(false);
    });

    it('the second box left empty cannot be saved', () => {
      renderScreen();

      fill('current-password', 'a-new-password', '');

      expect(saveButton().props.disabled).toBe(true);
    });
  });

  it('the current password is needed', () => {
    renderScreen();

    fill('', 'a-new-password', 'a-new-password');

    expect(saveButton().props.disabled).toBe(true);
  });

  it('all three boxes hide what is typed', () => {
    renderScreen();

    for (const box of [currentBox(), newBox(), againBox()]) {
      expect(box.props.secureTextEntry).toBe(true);
    }
  });

  describe('saving', () => {
    it("sends the current password, the new one and this phone's push token, once", async () => {
      renderScreen();
      fill('current-password', 'a-new-password', 'a-new-password');

      fireEvent(saveButton(), 'press');

      await waitFor(() => expect(mockChangePassword).toHaveBeenCalledTimes(1));
      expect(mockChangePassword).toHaveBeenCalledWith({
        currentPassword: 'current-password',
        newPassword: 'a-new-password',
        pushToken: 'token-this-phone',
      });
    });

    it('on success says so on a page of its own, and OK goes back (AC-17)', async () => {
      renderScreen();
      fill('current-password', 'a-new-password', 'a-new-password');

      fireEvent(saveButton(), 'press');

      const page = within(await done());
      expect(page.getByText('Your password is changed')).toBeTruthy();
      expect(page.getByText('Your other phones are signed out.')).toBeTruthy();
      expect(screen.queryByTestId('change-password-error')).toBeNull();
      expect(navigation.goBack).not.toHaveBeenCalled();

      fireEvent.press(screen.getByText('OK'));
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('a phone with no push token still changes the password, sending none', async () => {
      (messaging().getToken as jest.Mock).mockRejectedValue(
        new Error('no firebase'),
      );
      renderScreen();
      fill('current-password', 'a-new-password', 'a-new-password');

      fireEvent(saveButton(), 'press');

      await waitFor(() => expect(mockChangePassword).toHaveBeenCalledTimes(1));
      expect(mockChangePassword.mock.calls[0][0]).toEqual({
        currentPassword: 'current-password',
        newPassword: 'a-new-password',
        pushToken: undefined,
      });
    });

    it.each([
      'Your current password is not right.',
      'Your new password must be different from the current one.',
      'Too many wrong passwords. Try again in an hour.',
    ])(
      'a refusal shows the server\'s own sentence ("%s") and stays on the screen',
      async sentence => {
        mockChangePassword.mockRejectedValue(refusal(sentence));
        renderScreen();
        fill('current-password', 'a-new-password', 'a-new-password');

        fireEvent(saveButton(), 'press');

        await screen.findByTestId('change-password-error');
        expect(within(errorText()).getByText(sentence)).toBeTruthy();
        expect(screen.queryByTestId('password-changed')).toBeNull();
        // What was typed stays.
        expect(currentBox().props.value).toBe('current-password');
        // The rider can try again.
        await waitFor(() => expect(saveButton().props.disabled).toBe(false));
      },
    );

    it('a failure with no sentence from the server (no signal) says so in words', async () => {
      mockChangePassword.mockRejectedValue(new Error('Network Error'));
      renderScreen();
      fill('current-password', 'a-new-password', 'a-new-password');

      fireEvent(saveButton(), 'press');

      await screen.findByTestId('change-password-error');
      expect(errorText().props.accessibilityLabel).toBe(
        'The password could not be changed. Try again.',
      );
      expect(screen.queryByTestId('password-changed')).toBeNull();
    });

    it('a refusal with a code the app knows is worded in Greek when the app is Greek', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      mockChangePassword.mockRejectedValue(
        refusal(
          'Your current password is not right.',
          400,
          'ACCOUNT_WRONG_CURRENT_PASSWORD',
        ),
      );
      renderScreen();
      fill('not-it', 'a-new-password', 'a-new-password');

      fireEvent(saveButton(), 'press');

      await screen.findByTestId('change-password-error');
      expect(errorText().props.accessibilityLabel).toContain(
        renderServerText('server.error.ACCOUNT_WRONG_CURRENT_PASSWORD'),
      );
      expect(errorText().props.accessibilityLabel).not.toContain(
        'Your current password',
      );
      // Read words, not the key.
      expect(errorText().props.accessibilityLabel).toMatch(/[Α-Ωα-ω]/);
    });

    it('the failure box has red words', async () => {
      mockChangePassword.mockRejectedValue(new Error('Network Error'));
      renderScreen();
      fill('current-password', 'a-new-password', 'a-new-password');
      fireEvent(saveButton(), 'press');

      const words = await screen.findByText(
        'The password could not be changed',
      );
      expect(StyleSheet.flatten(words.props.style).color).toBe(
        color.destructive,
      );
    });

    it('an old refusal is cleared when the rider saves again and it works', async () => {
      mockChangePassword.mockRejectedValueOnce(
        refusal('Your current password is not right.'),
      );
      renderScreen();
      fill('not-it', 'a-new-password', 'a-new-password');
      fireEvent(saveButton(), 'press');
      await screen.findByTestId('change-password-error');

      fireEvent.changeText(currentBox(), 'current-password');
      await waitFor(() => expect(saveButton().props.disabled).toBe(false));
      fireEvent(saveButton(), 'press');

      await done();
      expect(screen.queryByTestId('change-password-error')).toBeNull();
      expect(mockChangePassword).toHaveBeenCalledTimes(2);
    });

    it('while the request runs the button is off, so it is not sent twice', async () => {
      let finish: () => void = () => {};
      mockChangePassword.mockImplementation(
        () => new Promise<void>(resolve => (finish = resolve)),
      );
      renderScreen();
      fill('current-password', 'a-new-password', 'a-new-password');

      fireEvent(saveButton(), 'press');

      await waitFor(() => expect(saveButton().props.disabled).toBe(true));
      expect(saveButton().props.isLoading).toBe(true);
      fireEvent.press(screen.getByLabelText('Change password'));
      await act(async () => {
        finish();
      });
      await done();
      expect(mockChangePassword).toHaveBeenCalledTimes(1);
    });
  });

  describe('the rider went back while it was saving', () => {
    let dialogSpy: jest.SpyInstance;

    beforeEach(() => {
      dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    });

    afterEach(() => {
      dialogSpy.mockRestore();
    });

    const sendAndLeave = async () => {
      let finish: () => void = () => {};
      let fail: (error: unknown) => void = () => {};
      mockChangePassword.mockImplementation(
        () =>
          new Promise<void>((resolve, reject) => {
            finish = resolve;
            fail = reject;
          }),
      );
      const view = renderScreen();
      fill('current-password', 'a-new-password', 'a-new-password');
      fireEvent(saveButton(), 'press');
      await waitFor(() => expect(mockChangePassword).toHaveBeenCalled());
      expect(dialogSpy).not.toHaveBeenCalled();
      view.unmount();
      return { finish: () => finish(), fail: (e: unknown) => fail(e) };
    };

    it('says in a dialog that the password changed', async () => {
      const save = await sendAndLeave();

      await act(async () => save.finish());

      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'Your password is changed',
        body: 'Your other phones are signed out.',
      });
    });

    it('says in a dialog that it was not changed, and why', async () => {
      const save = await sendAndLeave();

      await act(async () =>
        save.fail(refusal('Your current password is not right.')),
      );

      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'The password could not be changed',
        body: 'Your current password is not right.',
      });
    });
  });
});
