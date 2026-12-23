import React from 'react';
import { Alert, Linking } from 'react-native';
import { AxiosError } from 'axios';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { ReportIssue } from './ReportIssue';
import { useJobContact } from '@app/hooks/useJobContact';
import * as dialog from '@app/services/dialog';
import { services } from '@app/services/service';
import { DeliveryIssueReason } from '@app/types/enums';
import i18n from '@app/localization/i18n';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';

jest.mock('@app/services/service', () => ({
  services: { orderService: { reportIssue: jest.fn() } },
}));
jest.mock('@app/hooks/useJobContact', () => ({ useJobContact: jest.fn() }));

const reportIssue = services.orderService.reportIssue as jest.Mock;
const tr = (key: string) => i18n.t(`translations:${key}`);

const deferred = () => {
  let resolve!: (value?: unknown) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const refusal = () =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 404,
    data: {},
  } as any);

// Spec 0091 (AC-7), row 228, spec 0033 (AC-9), decision 66.11.
describe('ReportIssue screen', () => {
  const navigation: any = { goBack: jest.fn() };
  const order: any = {
    id: 'test-order-456',
    pickupBusinessName: 'Alkyoni',
    dropoffArea: 'Kentro',
  };
  const ready = { ...order, foodReadyAt: '2026-11-09T12:00:00.000Z' };
  let openDialog: jest.SpyInstance;
  let alert: jest.SpyInstance;
  let log: jest.SpyInstance;

  const open = (shown: any = order) =>
    render(
      <ReportIssue
        navigation={navigation}
        route={{ params: { order: shown } } as any}
      />,
    );
  const radio = (key: string) => screen.getByRole('radio', { name: tr(key) });
  const pick = async (key: string) => {
    await act(async () => {
      fireEvent.press(radio(key));
    });
  };
  const sendButton = () =>
    screen.UNSAFE_getByProps({ title: tr('report_send') });
  const send = async () => {
    await act(async () => {
      fireEvent.press(screen.getByLabelText(tr('report_send')));
    });
  };
  const note = () => screen.getByTestId('report-note');
  const type = async (text: string) => {
    await act(async () => {
      fireEvent.changeText(note(), text);
    });
  };
  const failureBox = () => screen.queryByTestId('form-failure');

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    await i18n.changeLanguage('en');
    (useJobContact as jest.Mock).mockReturnValue({
      data: { dispatchPhoneNumber: null },
    });
    reportIssue.mockResolvedValue({ data: {} });
    openDialog = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    cleanup();
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    jest.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  it('shows the order at the top and asks the question as a group of radio buttons', () => {
    open();

    expect(screen.getByText('Alkyoni → Kentro, #er-456')).toBeTruthy();
    expect(
      screen.getByLabelText(tr('report_what_wrong')).props.accessibilityRole,
    ).toBe('radiogroup');
    expect(screen.getAllByRole('radio')).toHaveLength(4);
  });

  it('nothing is chosen and Send report is off until a reason is picked', async () => {
    open();

    screen
      .getAllByRole('radio')
      .forEach(row => expect(row.props.accessibilityState.checked).toBe(false));
    expect(sendButton().props.disabled).toBe(true);
    await send();
    expect(reportIssue).not.toHaveBeenCalled();
  });

  it.each([
    ['wrong_address', DeliveryIssueReason.WrongAddress],
    ['no_signal', DeliveryIssueReason.NoSignal],
    ['order_handed', DeliveryIssueReason.OrderHanded],
    ['food_not_ready', DeliveryIssueReason.FoodNotReady],
  ])(
    'a tap on %s only picks it; Send report sends it with no note',
    async (key, reason) => {
      open(ready);

      await pick(key);
      expect(radio(key).props.accessibilityState.checked).toBe(true);
      expect(screen.queryByTestId('report-note')).toBeNull();
      expect(reportIssue).not.toHaveBeenCalled();

      await send();
      expect(reportIssue.mock.calls).toEqual([
        [{ id: 'test-order-456', reason, note: undefined }],
      ]);
    },
  );

  it('sends the last reason tapped', async () => {
    open(ready);
    await pick('wrong_address');
    await pick('no_signal');
    await pick('order_handed');
    await send();

    expect(reportIssue.mock.calls[0][0].reason).toBe(
      DeliveryIssueReason.OrderHanded,
    );
  });

  it.each([undefined, null])(
    'leaves out "Marked ready, but not ready" while foodReadyAt is %s',
    foodReadyAt => {
      open({ ...order, foodReadyAt });
      expect(screen.queryByText(tr('food_not_ready'))).toBeNull();
    },
  );

  it('offers "Marked ready, but not ready" once the food is marked ready', () => {
    open(ready);
    expect(radio('food_not_ready')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });

  describe('"Other" (AC-7, decision 66.16)', () => {
    it('opens a note with the keyboard, its label, hint and 500 character limit', async () => {
      open();
      await pick('other');

      expect(note().props.autoFocus).toBe(true);
      expect(note().props.maxLength).toBe(500);
      expect(note().props.multiline).toBe(true);
      expect(note().props.placeholder).toBeUndefined();
      expect(note().props.autoCapitalize).toBe('sentences');
      // The box says its label and hint itself; the drawn label is hidden from a screen reader.
      expect(note().props.accessibilityLabel).toBe(
        `${tr('report_what_happened')}, ${tr('report_note_hint')}`,
      );
      expect(screen.getByText(tr('report_note_hint'))).toBeTruthy();
    });

    it.each(['', '    ', '\t\t', '\n\n', '  \t \n '])(
      'cannot go with the note %j',
      async text => {
        open();
        await pick('other');
        await type('x');
        await type(text);

        expect(sendButton().props.disabled).toBe(true);
        await send();
        expect(reportIssue).not.toHaveBeenCalled();
      },
    );

    it('sends the trimmed note', async () => {
      open();
      await pick('other');
      await type('  Rear gate only \n ');
      await send();

      expect(reportIssue).toHaveBeenCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.Other,
        note: 'Rear gate only',
      });
    });

    it('a typed note does not go with another reason, and is still there on coming back', async () => {
      reportIssue.mockRejectedValueOnce(new Error('offline'));
      open();
      await pick('other');
      await type('Gate is locked');

      await pick('wrong_address');
      expect(screen.queryByTestId('report-note')).toBeNull();
      await send();
      expect(reportIssue).toHaveBeenLastCalledWith({
        id: 'test-order-456',
        reason: DeliveryIssueReason.WrongAddress,
        note: undefined,
      });

      await pick('other');
      expect(note().props.value).toBe('Gate is locked');
    });

    it('counts the characters left only from four fifths of the limit', async () => {
      open();
      await pick('other');
      await type('a'.repeat(399));
      expect(screen.queryByText(/left$/)).toBeNull();

      await type('a'.repeat(400));
      expect(screen.getByText('100 characters left')).toBeTruthy();
      await type('a'.repeat(499));
      expect(screen.getByText('1 character left')).toBeTruthy();
    });
  });

  describe('not sent (AC-5)', () => {
    it.each([
      ['no answer', () => new Error('offline'), 'report_failed_body'],
      ['a refusal', refusal, 'report_refused_body'],
    ])(
      '%s: a red box with its sentence, no pop up, and everything stays',
      async (_name, error, body) => {
        reportIssue.mockRejectedValueOnce(error());
        open();
        await pick('other');
        await type('Gate is locked');
        await send();

        expect(failureBox()!.props.accessibilityLabel).toBe(
          `${tr('report_failed_title')}. ${tr(body)}`,
        );
        expect(alert).not.toHaveBeenCalled();
        expect(openDialog).not.toHaveBeenCalled();
        expect(screen.queryByTestId('form-sent')).toBeNull();
        expect(radio('other').props.accessibilityState.checked).toBe(true);
        expect(note().props.value).toBe('Gate is locked');
        expect(sendButton().props.disabled).toBe(false);

        // The next send sends the same.
        await send();
        expect(reportIssue).toHaveBeenCalledTimes(2);
        expect(reportIssue.mock.calls[1]).toEqual(reportIssue.mock.calls[0]);
        expect(screen.getByTestId('form-sent')).toBeTruthy();
      },
    );

    it('the box goes when the next send starts', async () => {
      reportIssue.mockRejectedValueOnce(new Error('offline'));
      open();
      await pick('no_signal');
      await send();
      reportIssue.mockReturnValueOnce(deferred().promise);
      await send();

      expect(failureBox()).toBeNull();
    });

    it('the box goes when the rider picks another reason', async () => {
      reportIssue.mockRejectedValueOnce(new Error('offline'));
      open();
      await pick('no_signal');
      await send();
      await pick('wrong_address');

      expect(failureBox()).toBeNull();
    });

    it('the box goes when the rider changes the note', async () => {
      reportIssue.mockRejectedValueOnce(new Error('offline'));
      open();
      await pick('other');
      await type('one');
      await send();
      await type('one two');

      expect(failureBox()).toBeNull();
    });

    it('logs the message only, never the error with its request', async () => {
      const error = new AxiosError('Request failed', 'x', {
        headers: { Authorization: 'Bearer secret' },
      } as any);
      reportIssue.mockRejectedValueOnce(error);
      open();
      await pick('no_signal');
      await send();

      expect(log.mock.calls).toEqual([
        ['Could not send the report', 'Request failed'],
      ]);
    });
  });

  describe('while it goes (AC-2, AC-4)', () => {
    it('shows a spinner, takes no second tap, and nothing can be changed', async () => {
      reportIssue.mockReturnValue(deferred().promise);
      open();
      await pick('other');
      await type('Gate is locked');
      await send();
      await send();

      expect(reportIssue).toHaveBeenCalledTimes(1);
      expect(sendButton().props.disabled).toBe(true);
      expect(sendButton().props.isLoading).toBe(true);
      screen
        .getAllByRole('radio')
        .forEach(row =>
          expect(row.props.accessibilityState.disabled).toBe(true),
        );
      expect(note().props.editable).toBe(false);
    });
  });

  describe('sent (AC-6)', () => {
    it.each([
      ['en', en],
      ['el', el],
    ])(
      'ends on a page in the form place, naming dispatch (%s)',
      async (language, words) => {
        await i18n.changeLanguage(language);
        open();
        await pick('no_signal');
        await send();

        expect(screen.getByTestId('form-sent')).toBeTruthy();
        expect(screen.getByText(words.report_issue_sent_title)).toBeTruthy();
        expect(screen.getByText(words.report_issue_sent_body)).toBeTruthy();
        expect(screen.queryAllByRole('radio')).toHaveLength(0);
        expect(alert).not.toHaveBeenCalled();
        expect(openDialog).not.toHaveBeenCalled();

        await act(async () => {
          fireEvent.press(screen.getByLabelText(words.report_sent_back));
        });
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
      },
    );

    it('offers Call dispatch only there, and opens the dialer with the co-op number', async () => {
      (useJobContact as jest.Mock).mockReturnValue({
        data: { dispatchPhoneNumber: '+302421011111' },
      });
      const openURL = jest
        .spyOn(Linking, 'openURL')
        .mockRejectedValue(new Error('no dialer'));
      open();
      expect(screen.queryByText(tr('call_dispatch'))).toBeNull();
      await pick('no_signal');
      await send();

      await act(async () => {
        fireEvent.press(screen.getByText(tr('call_dispatch')));
      });
      expect(openURL).toHaveBeenCalledWith('tel:+302421011111');
      expect(screen.getByTestId('form-sent')).toBeTruthy();
      // No polling timer for a page open this briefly (row 228 review).
      expect(useJobContact).toHaveBeenCalledWith(false);
    });

    it.each([{ dispatchPhoneNumber: null }, undefined])(
      'has no Call dispatch when the contact is %j',
      async data => {
        (useJobContact as jest.Mock).mockReturnValue({ data });
        open();
        await pick('no_signal');
        await send();

        expect(screen.getByTestId('form-sent')).toBeTruthy();
        expect(screen.queryByText(tr('call_dispatch'))).toBeNull();
      },
    );
  });

  describe('left before the answer (AC-5, AC-6)', () => {
    it.each([
      ['sent', 'report_issue_sent_title', 'report_issue_sent_body'],
      ['not sent', 'report_failed_title', 'report_failed_body'],
    ])(
      '%s: the same words come in the dialog, once, and nothing goes back',
      async (outcome, title, body) => {
        const answer = deferred();
        reportIssue.mockReturnValue(answer.promise);
        const view = open();
        await pick('no_signal');
        await send();
        view.unmount();

        await act(async () => {
          if (outcome === 'sent') {
            answer.resolve({});
          } else {
            answer.reject(new Error('offline'));
          }
        });

        expect(openDialog.mock.calls).toEqual([
          [{ title: tr(title), body: tr(body) }],
        ]);
        expect(navigation.goBack).not.toHaveBeenCalled();
        expect(alert).not.toHaveBeenCalled();
      },
    );
  });

  it('Back leaves without sending', () => {
    open();
    fireEvent.press(screen.getByTestId('screen-back'));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(reportIssue).not.toHaveBeenCalled();
  });

  it('words the reasons as problems in both languages (row 228)', () => {
    const keys = [
      'wrong_address',
      'no_signal',
      'order_handed',
      'food_not_ready',
    ] as const;
    expect(keys.map(key => en[key])).toEqual([
      'Wrong address',
      'No signal or GPS',
      'Already handed to the customer',
      'Marked ready, but not ready',
    ]);
    expect(keys.map(key => el[key])).toEqual([
      'Λάθος διεύθυνση',
      'Χωρίς σήμα ή GPS',
      'Δόθηκε ήδη στον πελάτη',
      'Σημειώθηκε έτοιμη, αλλά δεν ήταν',
    ]);
  });

  it('says who sees it and promises no call (row 228)', () => {
    expect([en.report_issue_sent_title, en.report_issue_sent_body]).toEqual([
      'Report sent',
      'Dispatch sees it.',
    ]);
    expect([el.report_issue_sent_title, el.report_issue_sent_body]).toEqual([
      'Η αναφορά στάλθηκε',
      'Τη βλέπει ο συντονισμός.',
    ]);
  });

  it('says dispatch, never the co-op, in every string of this form (row 228 review N1)', () => {
    const keys = [
      'report_issue',
      'report_what_wrong',
      'report_what_happened',
      'report_note_hint',
      'report_send',
      'report_failed_title',
      'report_failed_body',
      'report_refused_body',
      'report_issue_sent_title',
      'report_issue_sent_body',
      'call_dispatch',
      'report_sent_back',
    ] as const;
    for (const key of keys) {
      expect(en[key]).toBeTruthy();
      expect(en[key]).not.toMatch(/co-op/i);
      expect(el[key]).not.toMatch(/συνεταιρισμ/i);
    }
    for (const key of [
      'report_note_hint',
      'report_failed_body',
      'report_refused_body',
      'report_issue_sent_body',
      'call_dispatch',
    ] as const) {
      expect(en[key]).toMatch(/dispatch/i);
      expect(el[key]).toMatch(/συντονισμ/i);
    }
  });
});
