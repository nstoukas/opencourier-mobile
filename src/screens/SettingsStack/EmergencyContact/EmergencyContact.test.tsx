import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { AxiosError } from 'axios';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { Button } from '@app/components/Button/Button';
import {
  fetchEmergencyContact,
  saveEmergencyContact,
} from '@app/services/account/accountApi';
import * as dialog from '@app/services/dialog';
import { color } from '@app/styles/theme';
import { EmergencyContact } from './EmergencyContact';

jest.mock('@app/services/account/accountApi', () => ({
  fetchEmergencyContact: jest.fn(),
  saveEmergencyContact: jest.fn(),
}));

const mockFetch = fetchEmergencyContact as jest.Mock;
const mockSave = saveEmergencyContact as jest.Mock;

// Spec 0051 (AC-4, cross check 12): the rider's emergency contact is kept on the server. The screen loads
// the stored name and phone and saves both there.
describe('EmergencyContact screen (spec 0051, AC-4, cross check 12)', () => {
  let dialogSpy: jest.SpyInstance;
  const navigation: any = { goBack: jest.fn() };

  const box = (key: string) => () =>
    screen.getByLabelText(new RegExp(`^${i18n.t(key)}(,|$)`));
  const nameBox = box('translations:emergency_contact_name');
  const phoneBox = box('translations:emergency_contact_phone');
  const saveButton = () =>
    screen
      .UNSAFE_getAllByType(Button)
      .find(b => b.props.title === i18n.t('translations:save'))!;
  const change = (name?: string, phone?: string) => {
    if (name !== undefined) {
      fireEvent.changeText(nameBox(), name);
    }
    if (phone !== undefined) {
      fireEvent.changeText(phoneBox(), phone);
    }
  };
  const outcome = (name: 'saved' | 'removed' | 'failed') =>
    screen.findByTestId(`emergency-contact-${name}`);
  const noOutcome = () =>
    expect(
      screen.queryByTestId(/^emergency-contact-(saved|removed|failed)$/),
    ).toBeNull();
  const renderScreen = () =>
    render(<EmergencyContact navigation={navigation} route={{} as any} />);
  const loaded = async (name: string, phone: string) => {
    await waitFor(() => {
      expect(nameBox().props.value).toBe(name);
      expect(phoneBox().props.value).toBe(phone);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockResolvedValue({
      name: 'Maria Rider',
      phone: '+306922222222',
    });
    mockSave.mockImplementation(async contact => contact);
    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
  });

  afterEach(async () => {
    // Unmount before resetting i18n so a mounted useTranslation hook does not update outside act().
    cleanup();
    dialogSpy.mockRestore();
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
  });

  it('loads the name and phone stored on the server into the two boxes', async () => {
    renderScreen();

    expect(mockFetch).toHaveBeenCalledTimes(1);
    await loaded('Maria Rider', '+306922222222');
  });

  it('a rider with none stored sees two empty boxes, not "null"', async () => {
    mockFetch.mockResolvedValue({ name: null, phone: null });

    renderScreen();

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    await loaded('', '');
  });

  it('saves the name and the phone the rider typed, trimmed, to the server', async () => {
    renderScreen();
    await loaded('Maria Rider', '+306922222222');

    fireEvent.changeText(nameBox(), '  Eleni Rider ');
    fireEvent.changeText(phoneBox(), ' +306933333333 ');
    fireEvent(saveButton(), 'press');

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith({
      name: 'Eleni Rider',
      phone: '+306933333333',
    });
  });

  it('Save is off while nothing changed, and off again when the change is undone (AC-13)', async () => {
    renderScreen();
    await loaded('Maria Rider', '+306922222222');
    expect(saveButton().props.disabled).toBe(true);
    fireEvent.press(screen.getByText('Save'));
    expect(mockSave).not.toHaveBeenCalled();

    change('Eleni Rider');
    expect(saveButton().props.disabled).toBe(false);
    change('  Maria Rider  ');
    expect(saveButton().props.disabled).toBe(true);
  });

  it('says who sees it, keeps the country code hint, and lets the name start with a capital', async () => {
    renderScreen();
    await loaded('Maria Rider', '+306922222222');

    expect(
      screen.getByText(
        'The co-op sees it on your page and when you send an SOS.',
      ),
    ).toBeTruthy();
    expect(screen.getByText(i18n.t('translations:include_code'))).toBeTruthy();
    expect(nameBox().props.autoCapitalize).toBe('words');
    expect(phoneBox().props.keyboardType).toBe('phone-pad');
  });

  it('an emptied box is saved as null: both parts are optional', async () => {
    renderScreen();
    await loaded('Maria Rider', '+306922222222');

    fireEvent.changeText(nameBox(), '   ');
    fireEvent.changeText(phoneBox(), '');
    fireEvent(saveButton(), 'press');

    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith({ name: null, phone: null });
  });

  it('after a save the screen stays and says it is saved, promising nothing more (AC-13)', async () => {
    renderScreen();
    await loaded('Maria Rider', '+306922222222');
    change('Eleni Rider');

    fireEvent(saveButton(), 'press');

    const message = within(await outcome('saved'));
    expect(message.getByText('Saved')).toBeTruthy();
    expect(message.getByText('The co-op can see it.')).toBeTruthy();
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(nameBox().props.value).toBe('Eleni Rider');
    // What the server holds is now what is shown, so there is nothing to save.
    expect(saveButton().props.disabled).toBe(true);
  });

  it('typing again takes the saved message away', async () => {
    renderScreen();
    await loaded('Maria Rider', '+306922222222');
    change('Eleni Rider');
    fireEvent(saveButton(), 'press');
    await outcome('saved');

    change('Eleni R');
    noOutcome();
  });

  it('a double tap on Save sends once, with a spinner while it is on its way (AC-5)', async () => {
    let finish: () => void = () => {};
    mockSave.mockImplementation(
      () => new Promise<void>(resolve => (finish = resolve)),
    );
    renderScreen();
    await loaded('Maria Rider', '+306922222222');
    change('Eleni Rider');

    fireEvent.press(screen.getByText('Save'));
    expect(saveButton().props.isLoading).toBe(true);
    fireEvent.press(screen.getByLabelText('Save'));

    await act(async () => {
      finish();
    });
    expect(mockSave).toHaveBeenCalledTimes(1);
  });

  it('when the save fails, says so in a red box and stays, keeping what was typed', async () => {
    mockSave.mockRejectedValue(new Error('Network Error'));
    renderScreen();
    await loaded('Maria Rider', '+306922222222');
    change('Eleni Rider');

    fireEvent(saveButton(), 'press');

    const message = within(await outcome('failed'));
    const words = message.getByText('Could not save');
    expect(StyleSheet.flatten(words.props.style).color).toBe(color.destructive);
    expect(message.getByText('Try again.')).toBeTruthy();
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(nameBox().props.value).toBe('Eleni Rider');
    // The rider can try again.
    expect(saveButton().props.disabled).toBe(false);
  });

  describe('Remove contact (spec 0089, AC-13)', () => {
    const remove = () => screen.getByText('Remove contact');
    const question = () => dialogSpy.mock.calls[0][0];
    const press = (text: string) =>
      act(async () => {
        question()
          .buttons.find((b: any) => b.text === text)
          .onPress?.();
      });

    it('is not drawn when nothing is stored', async () => {
      mockFetch.mockResolvedValue({ name: null, phone: null });
      renderScreen();
      await loaded('', '');
      expect(screen.queryByText('Remove contact')).toBeNull();
    });

    it('asks first, and Cancel sends nothing', async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      fireEvent.press(remove());

      expect(question().title).toBe('Remove contact?');
      expect(mockSave).not.toHaveBeenCalled();
      await press('Cancel');
      expect(mockSave).not.toHaveBeenCalled();
      expect(nameBox().props.value).toBe('Maria Rider');
    });

    it.each([
      ['a name and a phone', { name: 'Maria Rider', phone: '+306922222222' }],
      ['only a name', { name: 'Maria Rider', phone: null }],
      ['only a phone', { name: null, phone: '+306922222222' }],
    ])(
      'with %s stored, confirm sends both empty, clears both fields and says Removed',
      async (_label, contact) => {
        mockFetch.mockResolvedValue(contact);
        renderScreen();
        await loaded(contact.name ?? '', contact.phone ?? '');

        fireEvent.press(remove());
        await press('Remove contact');

        expect(mockSave).toHaveBeenCalledTimes(1);
        expect(mockSave).toHaveBeenCalledWith({ name: null, phone: null });
        const message = within(await outcome('removed'));
        expect(message.getByText('Removed')).toBeTruthy();
        expect(
          message.getByText('The co-op has no number to call.'),
        ).toBeTruthy();
        await loaded('', '');
        expect(screen.queryByText('Remove contact')).toBeNull();
        expect(saveButton().props.disabled).toBe(true);
        expect(navigation.goBack).not.toHaveBeenCalled();
      },
    );

    it('a removal that fails keeps the fields and the button', async () => {
      mockSave.mockRejectedValue(new Error('Network Error'));
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      fireEvent.press(remove());
      await press('Remove contact');

      await outcome('failed');
      expect(nameBox().props.value).toBe('Maria Rider');
      expect(remove()).toBeTruthy();
    });
  });

  it('the boxes take what the server takes: a name up to 120 characters, a phone up to 32', async () => {
    renderScreen();
    await loaded('Maria Rider', '+306922222222');

    expect(nameBox().props.maxLength).toBe(120);
    expect(phoneBox().props.maxLength).toBe(32);
  });

  // Row 108 review (ruling: "Save can blank a stored contact"), spec 0089 (AC-13): there is no form, so no
  // Save, until the stored contact has loaded.
  describe('Save waits for the stored contact (row 108 review)', () => {
    const LOAD_FAILED = 'Your contact did not load';
    const noForm = () => {
      expect(screen.queryByText('Save')).toBeNull();
      expect(screen.UNSAFE_queryByType(Button)?.props.title).not.toBe('Save');
    };
    // A load the test finishes by hand.
    const pendingLoad = () => {
      let resolve!: (contact: {
        name: string | null;
        phone: string | null;
      }) => void;
      const promise = new Promise<{
        name: string | null;
        phone: string | null;
      }>(res => {
        resolve = res;
      });
      return { promise, resolve };
    };

    it('has no Save while the contact is loading', async () => {
      const load = pendingLoad();
      mockFetch.mockReturnValue(load.promise);

      renderScreen();

      noForm();
      expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
      expect(screen.queryByText(LOAD_FAILED)).toBeNull();

      await act(async () => {
        load.resolve({ name: 'Maria Rider', phone: '+306922222222' });
      });

      await loaded('Maria Rider', '+306922222222');
      expect(saveButton()).toBeTruthy();
    });

    it('a failed load says so, offers Try again, and nothing can be saved', async () => {
      mockFetch.mockRejectedValue(new Error('Network Error'));

      renderScreen();

      expect(await screen.findByText(LOAD_FAILED)).toBeTruthy();
      expect(screen.getByText('Try again')).toBeTruthy();
      noForm();
      expect(mockSave).not.toHaveBeenCalled();
      expect(dialogSpy).not.toHaveBeenCalled();
    });

    it('Try again reads it again, and the stored contact fills the boxes', async () => {
      const second = pendingLoad();
      mockFetch
        .mockRejectedValueOnce(new Error('Network Error'))
        .mockReturnValueOnce(second.promise);
      renderScreen();
      await screen.findByText(LOAD_FAILED);

      fireEvent.press(screen.getByText('Try again'));

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(screen.queryByText(LOAD_FAILED)).toBeNull();
      noForm();

      await act(async () => {
        second.resolve({ name: 'Maria Rider', phone: '+306922222222' });
      });
      await loaded('Maria Rider', '+306922222222');
      expect(saveButton().props.disabled).toBe(true);
    });

    it('a retry that fails too shows the page again', async () => {
      mockFetch.mockRejectedValue(new Error('Network Error'));
      renderScreen();
      await screen.findByText(LOAD_FAILED);

      fireEvent.press(screen.getByText('Try again'));

      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
      expect(await screen.findByText(LOAD_FAILED)).toBeTruthy();
      noForm();
    });
  });

  // Row 227: the emergency contact must be a callable international number; invalid numbers are
  // refused in the rider's language on the phone and from the server, and clearing says so plainly.
  describe('callable international phone (row 227)', () => {
    const EN_REFUSAL =
      'Write the number with + and the country code, for example +30 691 234 5678.';
    const EL_REFUSAL =
      'Γράψτε τον αριθμό με + και τον κωδικό χώρας, για παράδειγμα +30 691 234 5678.';

    // Builds an AxiosError with the backend's ResponseFormatMiddleware shape ({ error, result }).
    const serverRefusal = (
      status: number,
      item: { code?: string; message?: string },
    ) => {
      const error = new AxiosError('Request failed');
      error.response = {
        status,
        statusText: String(status),
        headers: {},
        config: {} as any,
        data: { error: true, result: [{ ...item, statusCode: status }] },
      };
      return error;
    };

    const phoneErrorLine = () => screen.getByRole('alert');
    const noPhoneError = () => expect(screen.queryByRole('alert')).toBeNull();

    it('refuses "123" on the phone without sending and shows the English sentence', async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      fireEvent.changeText(phoneBox(), '123');
      fireEvent(saveButton(), 'press');

      expect(mockSave).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(phoneErrorLine().props.children).toBe(EN_REFUSAL);
    });

    it('shows the phone refusal in Greek when the rider uses Greek', async () => {
      await i18n.changeLanguage('el');
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      fireEvent.changeText(phoneBox(), '123');
      fireEvent(saveButton(), 'press');

      expect(mockSave).not.toHaveBeenCalled();
      expect(phoneErrorLine().props.children).toBe(EL_REFUSAL);
    });

    it('takes a Greek number typed with an extra 0, and refuses any other +30 0… without sending (row 349)', async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      change(undefined, '+30 (0)691 234 567');
      fireEvent(saveButton(), 'press');
      expect(phoneErrorLine().props.children).toBe(EN_REFUSAL);
      expect(mockSave).not.toHaveBeenCalled();

      change(undefined, '+30 (0)691 234 5678');
      fireEvent(saveButton(), 'press');
      await outcome('saved');
      // As typed: the server takes the 0 out, by the same rule.
      expect(mockSave).toHaveBeenCalledWith({
        name: 'Maria Rider',
        phone: '+30 (0)691 234 5678',
      });
      noPhoneError();
    });

    it('sends a valid number typed with spaces as typed and trimmed (not compact) and says Saved', async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      change(undefined, '  +30 691 234 5678  ');
      fireEvent(saveButton(), 'press');

      await outcome('saved');
      expect(mockSave).toHaveBeenCalledWith({
        name: 'Maria Rider',
        phone: '+30 691 234 5678',
      });
      noPhoneError();
    });

    it.each([
      ['en', 'Removed', 'The co-op has no number to call.'],
      ['el', 'Αφαιρέθηκε', 'Ο συνεταιρισμός δεν έχει αριθμό για κλήση.'],
    ])(
      'emptying a stored phone says it was removed (%s)',
      async (language, title, line) => {
        await i18n.changeLanguage(language);
        renderScreen();
        await loaded('Maria Rider', '+306922222222');

        change(undefined, '');
        fireEvent(saveButton(), 'press');

        const message = within(await outcome('removed'));
        expect(mockSave).toHaveBeenCalledWith({
          name: 'Maria Rider',
          phone: null,
        });
        expect(message.getByText(title)).toBeTruthy();
        expect(message.getByText(line)).toBeTruthy();
      },
    );

    it.each([
      ['only spaces', '   ', null],
      ['only dashes', ' - - ', '- -'],
    ])(
      'replacing a stored phone with %s also says it was removed',
      async (_label, typed, expectedSent) => {
        renderScreen();
        await loaded('Maria Rider', '+306922222222');

        change(undefined, typed);
        fireEvent(saveButton(), 'press');

        await outcome('removed');
        expect(mockSave).toHaveBeenCalledWith({
          name: 'Maria Rider',
          phone: expectedSent,
        });
        // The field shows the number as kept: none.
        expect(phoneBox().props.value).toBe('');
      },
    );

    it('a rider with no stored phone who saves a new name sees Saved, not Removed', async () => {
      mockFetch.mockResolvedValue({ name: 'Maria Rider', phone: null });
      renderScreen();
      await loaded('Maria Rider', '');

      change('Eleni Rider');
      fireEvent(saveButton(), 'press');

      await outcome('saved');
      expect(mockSave).toHaveBeenCalledWith({
        name: 'Eleni Rider',
        phone: null,
      });
      expect(screen.queryByTestId('emergency-contact-removed')).toBeNull();
    });

    it('a server 400 with EMERGENCY_PHONE_NOT_INTERNATIONAL puts the refusal under the field, with no message box', async () => {
      mockSave.mockRejectedValueOnce(
        serverRefusal(400, {
          code: 'EMERGENCY_PHONE_NOT_INTERNATIONAL',
          message: 'Server fallback text',
        }),
      );
      renderScreen();
      await loaded('Maria Rider', '+306922222222');
      change('Eleni Rider');

      fireEvent(saveButton(), 'press');

      await waitFor(() =>
        expect(phoneErrorLine().props.children).toBe(EN_REFUSAL),
      );
      noOutcome();
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('a server 400 with EMERGENCY_PHONE_NOT_INTERNATIONAL renders in Greek under el', async () => {
      await i18n.changeLanguage('el');
      mockSave.mockRejectedValueOnce(
        serverRefusal(400, {
          code: 'EMERGENCY_PHONE_NOT_INTERNATIONAL',
          message: 'Server English fallback',
        }),
      );
      renderScreen();
      await loaded('Maria Rider', '+306922222222');
      change('Eleni Rider');

      fireEvent(saveButton(), 'press');

      await waitFor(() =>
        expect(phoneErrorLine().props.children).toBe(EL_REFUSAL),
      );
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('a server 400 with another code shows its message in the red box, not under the field', async () => {
      mockSave.mockRejectedValueOnce(
        serverRefusal(400, {
          code: 'OTHER_REFUSAL_CODE',
          message: 'Contact updates are paused right now.',
        }),
      );
      renderScreen();
      await loaded('Maria Rider', '+306922222222');
      change('Eleni Rider');

      fireEvent(saveButton(), 'press');

      const message = within(await outcome('failed'));
      expect(
        message.getByText('Contact updates are paused right now.'),
      ).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('a server 500 with the same refusal body shape shows Could not save instead of the phone line', async () => {
      mockSave.mockRejectedValueOnce(
        serverRefusal(500, {
          code: 'EMERGENCY_PHONE_NOT_INTERNATIONAL',
          message: 'Unexpected server failure',
        }),
      );
      renderScreen();
      await loaded('Maria Rider', '+306922222222');
      change('Eleni Rider');

      fireEvent(saveButton(), 'press');

      const message = within(await outcome('failed'));
      expect(message.getByText('Try again.')).toBeTruthy();
      expect(message.queryByText('Unexpected server failure')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('typing in the phone box clears the error line, while typing in the name box does not', async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      fireEvent.changeText(phoneBox(), '123');
      fireEvent(saveButton(), 'press');
      expect(phoneErrorLine().props.children).toBe(EN_REFUSAL);

      fireEvent.changeText(nameBox(), 'Eleni Rider');
      expect(phoneErrorLine().props.children).toBe(EN_REFUSAL);

      fireEvent.changeText(phoneBox(), '+306912345678');
      expect(screen.queryByRole('alert')).toBeNull();
    });

    // Review ruling (c2131af): an old uncallable number stored before row 227 is flagged on load.
    it('loading an already uncallable stored number ("123") shows the error line at once, and Save sends nothing', async () => {
      mockFetch.mockResolvedValue({ name: 'Maria Rider', phone: '123' });
      renderScreen();

      await loaded('Maria Rider', '123');
      expect(phoneErrorLine().props.children).toBe(EN_REFUSAL);
      expect(phoneBox().props.accessibilityLabel).toBe(`Phone, ${EN_REFUSAL}`);

      change('Eleni Rider');
      fireEvent(saveButton(), 'press');
      expect(mockSave).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(phoneErrorLine().props.children).toBe(EN_REFUSAL);
    });

    // Review ruling (c2131af): Android TalkBack needs accessibilityLiveRegion="polite" alongside role="alert".
    it('marks the phone error line as a polite live alert for screen readers', async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      fireEvent.changeText(phoneBox(), '123');
      fireEvent(saveButton(), 'press');

      const line = phoneErrorLine();
      expect(line.props.accessibilityRole).toBe('alert');
      expect(line.props.accessibilityLiveRegion).toBe('polite');
    });
  });

  describe('after a save (review of spec 0089)', () => {
    it('the phone field shows the number as the co-op keeps it, with nothing left to save', async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');
      change(undefined, '+30 691 234 5678');

      fireEvent(saveButton(), 'press');
      await outcome('saved');

      expect(phoneBox().props.value).toBe('+306912345678');
      expect(saveButton().props.disabled).toBe(true);
    });

    it('but leaves what the rider typed on while it was saving', async () => {
      let finish: () => void = () => {};
      mockSave.mockImplementation(
        () => new Promise<void>(resolve => (finish = resolve)),
      );
      renderScreen();
      await loaded('Maria Rider', '+306922222222');
      change(undefined, '+30 691 234 5678');
      fireEvent(saveButton(), 'press');

      change(undefined, '+30 691 234 56789');
      await act(async () => finish());

      expect(phoneBox().props.value).toBe('+30 691 234 56789');
      expect(saveButton().props.disabled).toBe(false);
    });

    it("both fields refuse the phone's autofill: they hold another person's details", async () => {
      renderScreen();
      await loaded('Maria Rider', '+306922222222');

      for (const field of [nameBox(), phoneBox()]) {
        expect(field.props.autoComplete).toBe('off');
        expect(field.props.importantForAutofill).toBe('no');
      }
    });
  });

  describe('the rider went back while it was saving', () => {
    const sendAndLeave = async (send: () => void) => {
      let finish: () => void = () => {};
      let fail: (error: unknown) => void = () => {};
      mockSave.mockImplementation(
        () =>
          new Promise<void>((resolve, reject) => {
            finish = resolve;
            fail = reject;
          }),
      );
      const view = renderScreen();
      await loaded('Maria Rider', '+306922222222');
      send();
      await waitFor(() => expect(mockSave).toHaveBeenCalled());
      dialogSpy.mockClear();
      view.unmount();
      return { finish: () => finish(), fail: (e: unknown) => fail(e) };
    };
    const rename = () => {
      change('Eleni Rider');
      fireEvent(saveButton(), 'press');
    };

    it('says in a dialog that it was saved', async () => {
      const save = await sendAndLeave(rename);

      await act(async () => save.finish());

      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'Saved',
        body: 'The co-op can see it.',
      });
    });

    it('says in a dialog that it was removed', async () => {
      const save = await sendAndLeave(() => {
        change(undefined, '');
        fireEvent(saveButton(), 'press');
      });

      await act(async () => save.finish());

      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'Removed',
        body: 'The co-op has no number to call.',
      });
    });

    it('says in a dialog that it could not be saved', async () => {
      const save = await sendAndLeave(rename);

      await act(async () => save.fail(new Error('Network Error')));

      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'Could not save',
        body: 'Try again.',
      });
    });

    it("says the server's refusal of the phone in the dialog, since its field is gone", async () => {
      const save = await sendAndLeave(rename);
      const error = new AxiosError('Request failed');
      error.response = {
        status: 400,
        statusText: '400',
        headers: {},
        config: {} as any,
        data: {
          error: true,
          result: [{ code: 'EMERGENCY_PHONE_NOT_INTERNATIONAL' }],
        },
      };

      await act(async () => save.fail(error));

      expect(dialogSpy).toHaveBeenCalledWith({
        title: 'Could not save',
        body: expect.stringContaining('country code'),
      });
    });
  });
});
