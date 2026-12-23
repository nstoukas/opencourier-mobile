import React from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  TextInput,
} from 'react-native';
import { AxiosError } from 'axios';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { services } from '@app/services/service';
import { QueryKeys } from '@app/utilities/queryKeys';
import {
  hasSeenAddressNotesRules,
  markAddressNotesRulesSeen,
} from '@app/services/addressNotesRules';
import { PERSONAL_DATA_WARNING_CODE } from '@app/hooks/useAddressNotes';
import {
  DialogHost,
  DIALOG_GUARD_MS,
} from '@app/components/DialogHost/DialogHost';
import { ButtonType } from '@app/components/Button/Button';
import { clearDialogs } from '@app/services/dialog';
import { Note } from '@app/types/types';
import { ADDRESS_NOTE_MAX_LENGTH, AddNote } from './AddNote';

jest.mock('@app/services/addressNotesRules', () => ({
  hasSeenAddressNotesRules: jest.fn(),
  markAddressNotesRulesSeen: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@app/services/service', () => ({
  services: {
    commentService: { createComment: jest.fn(), updateComment: jest.fn() },
  },
}));
jest.mock('@app/hooks/useJobContact', () => ({
  useJobContact: () => ({ data: { addressNoteRetentionDays: 182 } }),
}));

const tr = (key: string) => i18n.t(`translations:${key}`);
const create = services.commentService.createComment as jest.Mock;
const update = services.commentService.updateComment as jest.Mock;
const seen = hasSeenAddressNotesRules as jest.Mock;

const mine: Note = {
  id: 'note-88',
  note: 'Bell broken',
  upvotes: 0,
  upvotedByMe: false,
  flaggedByMe: false,
  mine: true,
};

const failureWith = (status: number, result: object[] = []) =>
  new AxiosError('no', 'x', undefined, undefined, {
    status,
    data: { error: true, result },
  } as any);
const warning = () =>
  failureWith(422, [{ code: PERSONAL_DATA_WARNING_CODE, statusCode: 422 }]);

// Spec 0091 (AC-14), spec 0053 (AC-2, AC-4, AC-8).
describe('AddNote screen', () => {
  const navigation: any = { goBack: jest.fn() };
  let client: QueryClient;
  let invalidate: jest.SpyInstance;
  let alert: jest.SpyInstance;

  const element = (params: any) => (
    <QueryClientProvider client={client}>
      <AddNote navigation={navigation} route={{ params } as any} />
      <DialogHost />
    </QueryClientProvider>
  );
  const open = async (
    params: any = { deliveryId: 'del-101', stop: 'DROPOFF' },
  ) => {
    const view = render(element(params));
    await act(async () => {});
    return view;
  };
  const leave = (view: ReturnType<typeof render>) =>
    view.rerender(
      <QueryClientProvider client={client}>
        <DialogHost />
      </QueryClientProvider>,
    );
  const box = () => screen.getByTestId('address-note-input');
  const type = async (text: string) => {
    await act(async () => {
      fireEvent.changeText(box(), text);
    });
  };
  const saveButton = () => screen.UNSAFE_getByProps({ title: tr('save') });
  const save = async () => {
    await act(async () => {
      fireEvent.press(screen.getByLabelText(tr('save')));
      await jest.advanceTimersByTimeAsync(1);
    });
  };
  const answerDialog = async (key: string) => {
    await act(async () => {
      jest.advanceTimersByTime(DIALOG_GUARD_MS + 1);
    });
    await act(async () => {
      fireEvent.press(screen.getByText(tr(key)));
      await jest.advanceTimersByTimeAsync(1);
    });
  };
  const dialogShown = () => screen.queryByTestId('dialog');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    invalidate = jest.spyOn(client, 'invalidateQueries');
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    seen.mockResolvedValue(true);
    create.mockResolvedValue({});
    update.mockResolvedValue({});
  });

  afterEach(() => {
    cleanup();
    act(() => {
      clearDialogs();
      jest.runOnlyPendingTimers();
    });
    client.clear();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('the rules first (AC-8)', () => {
    it('shows "How notes work" with "Got it" the first time, then the note', async () => {
      seen.mockResolvedValue(false);
      await open();

      expect(screen.getByText(tr('address_note_rules_title'))).toBeTruthy();
      expect(screen.getByTestId('address-notes-rules')).toBeTruthy();
      expect(screen.queryByTestId('address-note-input')).toBeNull();

      await act(async () => {
        fireEvent.press(screen.getByText(tr('address_note_rules_ok')));
      });
      expect(markAddressNotesRulesSeen).toHaveBeenCalledTimes(1);
      expect(box()).toBeTruthy();
      expect(screen.getByText(tr('address_note_title'))).toBeTruthy();
    });

    it('afterwards they are a link under the note, which opens in place and keeps the words', async () => {
      await open();
      await type('Side door');
      expect(screen.queryByTestId('address-notes-rules')).toBeNull();

      await act(async () => {
        fireEvent.press(screen.getByTestId('address-note-rules-part'));
      });
      expect(screen.getByTestId('address-notes-rules')).toBeTruthy();
      expect(box().props.value).toBe('Side door');
    });

    it('are skipped for an edit', async () => {
      seen.mockResolvedValue(false);
      await open({ noteToEdit: mine });

      expect(box().props.value).toBe('Bell broken');
      expect(screen.getByText(tr('address_note_title_edit'))).toBeTruthy();
    });
  });

  describe('the page', () => {
    it.each([
      ['a new note', { deliveryId: 'd', stop: 'PICKUP' }],
      ['an edit', { noteToEdit: mine }],
    ])('says which place %s is about', async (_name, params) => {
      await open({ ...params, place: 'Taverna Alkyoni' });
      expect(screen.getByText('Taverna Alkyoni')).toBeTruthy();
    });

    it('has the label, the hint with its example, and no words inside the box', async () => {
      await open();

      expect(box().props.accessibilityLabel).toBe(
        `${tr('address_note_label')}, ${tr('address_note_hint')}`,
      );
      expect(tr('address_note_hint')).toContain('For example');
      expect(box().props.placeholder).toBeUndefined();
      expect(box().props.multiline).toBe(true);
    });

    it('opens the keyboard once the sheet behind has closed', async () => {
      const focus = (TextInput as any).prototype.focus as jest.Mock;
      await open();
      expect(focus).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      expect(focus).toHaveBeenCalledTimes(1);
    });

    it('takes 255 characters and counts them down near the end', async () => {
      await open();
      expect(ADDRESS_NOTE_MAX_LENGTH).toBe(255);
      expect(box().props.maxLength).toBe(255);
      await type('a'.repeat(203));
      expect(screen.queryByText(/left$/)).toBeNull();
      await type('a'.repeat(204));
      expect(screen.getByText('51 characters left')).toBeTruthy();
    });

    it('cannot save nothing', async () => {
      await open();
      expect(saveButton().props.disabled).toBe(true);
      await type('     ');
      expect(saveButton().props.disabled).toBe(true);
      await save();
      expect(create).not.toHaveBeenCalled();
    });

    it('stays above the keyboard, and the first tap on Save counts', async () => {
      await open();

      expect(screen.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe(
        'padding',
      );
      expect(
        screen.UNSAFE_getByType(ScrollView).props.keyboardShouldPersistTaps,
      ).toBe('handled');
    });

    it('Back leaves without sending', async () => {
      await open();
      await type('words');
      fireEvent.press(screen.getByTestId('screen-back'));

      expect(navigation.goBack).toHaveBeenCalledTimes(1);
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('saving', () => {
    it.each(['PICKUP', 'DROPOFF'])(
      'creates the trimmed note on the %s stop, without "confirmed", and goes back to the job',
      async stop => {
        await open({ deliveryId: 'del-1', stop, place: 'x' });
        await type('  Behind the bakery  ');
        await save();

        expect(create.mock.calls).toEqual([
          [{ deliveryId: 'del-1', stop, note: 'Behind the bakery' }],
        ]);
        expect(invalidate).toHaveBeenCalledWith({
          queryKey: [QueryKeys.inProgressOrders],
        });
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
        expect(dialogShown()).toBeNull();
      },
    );

    it("updates the rider's own note with confirmed false", async () => {
      await open({ noteToEdit: mine });
      await type('Bell broken, knock');
      await save();

      expect(update.mock.calls).toEqual([
        [{ id: 'note-88', note: 'Bell broken, knock', confirmed: false }],
      ]);
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('takes no second tap while saving, and the box cannot be changed', async () => {
      create.mockReturnValue(new Promise(() => {}));
      await open();
      await type('words');
      await save();
      await save();

      expect(create).toHaveBeenCalledTimes(1);
      expect(saveButton().props.isLoading).toBe(true);
      expect(box().props.editable).toBe(false);
    });
  });

  describe('a note that names a person (AC-4)', () => {
    it.each([
      'Call 6912345678 on arrival',
      'Key is with Maria on 2nd floor',
      'mail a@b.gr',
    ])('%j is not sent; it asks Edit or Save anyway', async text => {
      await open();
      await type(text);
      await save();

      expect(create).not.toHaveBeenCalled();
      expect(dialogShown()).toBeTruthy();
      expect(screen.getByText(tr('address_note_warning_title'))).toBeTruthy();
      expect(screen.getByText(tr('address_note_warning'))).toBeTruthy();
      expect(alert).not.toHaveBeenCalled();
      // Save anyway is the quiet one of the two.
      expect(
        screen.UNSAFE_getByProps({ title: tr('address_note_warning_save') })
          .props.type,
      ).toBe(ButtonType.white);
      expect(
        screen.UNSAFE_getByProps({ title: tr('address_note_warning_edit') })
          .props.type,
      ).toBe(ButtonType.black);
    });

    it.each(['edit', 'tap outside', 'back'])(
      '%s closes it, keeps the words and sends nothing',
      async way => {
        await open();
        await type('Call 6912345678');
        await save();
        await act(async () => {
          jest.advanceTimersByTime(DIALOG_GUARD_MS + 1);
        });
        await act(async () => {
          if (way === 'edit') {
            fireEvent.press(screen.getByText(tr('address_note_warning_edit')));
          } else if (way === 'tap outside') {
            fireEvent.press(
              screen.getByTestId('dialog-outside', {
                includeHiddenElements: true,
              }),
            );
          } else {
            fireEvent(screen.getByTestId('dialog'), 'requestClose');
          }
        });

        expect(dialogShown()).toBeNull();
        expect(create).not.toHaveBeenCalled();
        expect(box().props.value).toBe('Call 6912345678');
        expect(navigation.goBack).not.toHaveBeenCalled();
      },
    );

    it('only Save anyway sends it, with confirmed true', async () => {
      await open();
      await type('Call 6912345678');
      await save();
      await answerDialog('address_note_warning_save');

      expect(create.mock.calls).toEqual([
        [
          {
            deliveryId: 'del-101',
            stop: 'DROPOFF',
            note: 'Call 6912345678',
            confirmed: true,
          },
        ],
      ]);
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it.each(['create', 'update'])(
      "the server's 422 on %s asks the same, and only then sends confirmed true",
      async kind => {
        const call = kind === 'create' ? create : update;
        call.mockRejectedValueOnce(warning());
        await open(
          kind === 'create'
            ? { deliveryId: 'del-101', stop: 'DROPOFF' }
            : { noteToEdit: mine },
        );
        await type('Ask at the kiosk');
        await save();

        expect(call).toHaveBeenCalledTimes(1);
        expect(call.mock.calls[0][0].confirmed || false).toBe(false);
        expect(screen.getByText(tr('address_note_warning'))).toBeTruthy();
        expect(screen.queryByTestId('form-failure')).toBeNull();
        expect(navigation.goBack).not.toHaveBeenCalled();

        await answerDialog('address_note_warning_save');
        expect(call).toHaveBeenCalledTimes(2);
        expect(call.mock.calls[1][0].confirmed).toBe(true);
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe('not saved (AC-5)', () => {
    it.each([
      [
        'no connection',
        () => new AxiosError('Network'),
        {},
        'address_note_save_failed',
      ],
      [
        'a server error',
        () => failureWith(500),
        {},
        'address_note_failed_server',
      ],
      ['the job gone', () => failureWith(404), {}, 'address_note_job_gone'],
      [
        'the note gone',
        () => failureWith(404),
        { noteToEdit: mine },
        'address_note_gone',
      ],
    ])(
      '%s: a red box, no pop up, the words stay and the next Save sends the same',
      async (_name, error, params, line) => {
        const call = 'noteToEdit' in params ? update : create;
        call.mockRejectedValueOnce(error());
        await open({ deliveryId: 'del-101', stop: 'DROPOFF', ...params });
        await type('Ring the lower bell');
        await save();

        expect(
          screen.getByTestId('form-failure').props.accessibilityLabel,
        ).toBe(`${tr('address_note_failed_title')}. ${tr(line)}`);
        expect(dialogShown()).toBeNull();
        expect(alert).not.toHaveBeenCalled();
        expect(navigation.goBack).not.toHaveBeenCalled();
        expect(box().props.value).toBe('Ring the lower bell');

        await save();
        expect(call.mock.calls[1]).toEqual(call.mock.calls[0]);
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
      },
    );

    it('the box goes when the words change', async () => {
      create.mockRejectedValueOnce(new AxiosError('Network'));
      await open();
      await type('one');
      await save();
      await type('one two');

      expect(screen.queryByTestId('form-failure')).toBeNull();
    });

    // The server's 422 question would have nothing left to edit.
    it("the server's personal data warning after the rider left: no Save anyway, only that it was not saved", async () => {
      let reject!: (e: unknown) => void;
      create.mockReturnValue(
        new Promise((_resolve, rej) => {
          reject = rej;
        }),
      );
      const view = await open();
      await type('words');
      await save();
      leave(view);
      await act(async () => {
        reject(warning());
        await jest.advanceTimersByTimeAsync(1);
      });

      expect(screen.getByText(tr('address_note_failed_title'))).toBeTruthy();
      expect(screen.getByText(tr('address_note_warning'))).toBeTruthy();
      expect(screen.queryByText(tr('address_note_warning_title'))).toBeNull();
      expect(screen.queryByText(tr('address_note_warning_save'))).toBeNull();
      expect(create).toHaveBeenCalledTimes(1);
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it.each(['saved', 'not saved'])(
      '%s after the rider left: nothing goes back',
      async outcome => {
        let settle!: {
          resolve: (v: any) => void;
          reject: (e: unknown) => void;
        };
        create.mockReturnValue(
          new Promise((resolve, reject) => {
            settle = { resolve, reject };
          }),
        );
        const view = await open();
        await type('words');
        await save();
        leave(view);
        await act(async () => {
          if (outcome === 'saved') {
            settle.resolve({});
          } else {
            settle.reject(new AxiosError('Network'));
          }
          await jest.advanceTimersByTimeAsync(1);
        });

        expect(navigation.goBack).not.toHaveBeenCalled();
        if (outcome === 'saved') {
          expect(dialogShown()).toBeNull();
        } else {
          expect(
            screen.getByText(tr('address_note_failed_title')),
          ).toBeTruthy();
          expect(screen.getByText(tr('address_note_save_failed'))).toBeTruthy();
        }
      },
    );
  });
});
