import React from 'react';
import { Alert, Keyboard } from 'react-native';
import { AxiosError } from 'axios';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { ReportProduct } from './ReportProduct';
import * as dialog from '@app/services/dialog';
import { services } from '@app/services/service';

jest.mock('@app/services/service', () => ({
  services: { orderService: { reportProduct: jest.fn() } },
}));

const reportProduct = services.orderService.reportProduct as jest.Mock;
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

// Spec 0091 (AC-8), spec 0032, rows 159 and 234.
describe('ReportProduct screen', () => {
  const navigation: any = { goBack: jest.fn() };
  const order: any = {
    id: 'del-prod-101',
    pickupBusinessName: 'Alkyoni',
    orderItems: [
      { name: 'Pork Gyros Pita', quantity: 2 },
      { name: 'Greek Salad', quantity: 1 },
      { name: 'Greek Salad', quantity: 3 },
      { name: 'Coca Cola 330ml', quantity: 1 },
    ],
  };
  let openDialog: jest.SpyInstance;
  let alert: jest.SpyInstance;

  const open = (shown: any = order) =>
    render(
      <ReportProduct
        navigation={navigation}
        route={{ params: { order: shown } } as any}
      />,
    );
  const radio = (name: string) => screen.getByRole('radio', { name });
  const pick = async (name: string) => {
    await act(async () => {
      fireEvent.press(radio(name));
    });
  };
  const wrong = () => tr('report_product_wrong');
  const missing = () => tr('report_product_missing');
  const somethingElse = () => tr('report_product_something_else');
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
  const focus = async (event: 'focus' | 'blur') => {
    await act(async () => {
      fireEvent(note(), event);
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    reportProduct.mockResolvedValue({ data: {} });
    openDialog = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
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

  // Row 403: a required box opens the keyboard. `autoFocus` only counts when a box is first drawn, so
  // the box must be a new one once the note becomes required.
  describe('the keyboard and the required note', () => {
    // The native box itself: the same object for as long as it stays drawn.
    const box = () => (note() as any)._fiber.stateNode;

    it('does not take focus when the note is optional, and draws a new box that does when it is required', async () => {
      open();
      await pick(wrong());
      await pick('Greek Salad');
      expect(note().props.autoFocus).toBe(false);
      const optional = box();

      await type('cold');
      expect(box()).toBe(optional);

      await pick(somethingElse());

      expect(note().props.autoFocus).toBe(true);
      expect(box()).not.toBe(optional);
      expect(note().props.value).toBe('cold');
    });
  });

  describe('one question at a time', () => {
    it('opens on "What went wrong?" alone, nothing chosen, Send off', () => {
      open();

      expect(screen.getByTestId('order-line')).toBeTruthy();
      expect(screen.getByLabelText(tr('report_what_wrong'))).toBeTruthy();
      expect(screen.queryByText(tr('report_product_which'))).toBeNull();
      expect(screen.queryByTestId('report-note')).toBeNull();
      expect(screen.getAllByRole('radio')).toHaveLength(2);
      screen
        .getAllByRole('radio')
        .forEach(row =>
          expect(row.props.accessibilityState.checked).toBe(false),
        );
      expect(sendButton().props.disabled).toBe(true);
    });

    it('then "Which product?": each different name once, and "Something else"; then the note', async () => {
      open();
      await pick(wrong());

      const which = screen.getByLabelText(tr('report_product_which'));
      expect(which.props.accessibilityRole).toBe('radiogroup');
      expect(
        within(which)
          .getAllByRole('radio')
          .map(row => row.props.accessibilityLabel),
      ).toEqual([
        'Pork Gyros Pita',
        'Greek Salad',
        'Coca Cola 330ml',
        somethingElse(),
      ]);
      expect(screen.queryByTestId('report-note')).toBeNull();
      expect(sendButton().props.disabled).toBe(true);

      await pick('Greek Salad');
      expect(note().props.maxLength).toBe(500);
      expect(note().props.placeholder).toBeUndefined();
      expect(note().props.accessibilityLabel).toBe(
        `${tr('note_optional')}, ${tr('report_note_hint')}`,
      );
      expect(screen.getByText(tr('report_note_hint'))).toBeTruthy();
      expect(sendButton().props.disabled).toBe(false);
    });

    it.each([undefined, null, [], {}])(
      'offers only "Something else" when the order items are %j (row 159)',
      async orderItems => {
        open({ ...order, orderItems });
        await pick(missing());

        expect(screen.getAllByRole('radio')).toHaveLength(3);
        expect(radio(somethingElse())).toBeTruthy();
        expect(screen.queryByText(/NaN/)).toBeNull();
      },
    );

    it('leaves junk entries of the items out (row 159)', async () => {
      open({
        ...order,
        orderItems: [
          null,
          123,
          'junk',
          { price: 15 },
          { name: '' },
          { name: '   ' },
          { name: 'Cola Zero', quantity: 'x' },
        ],
      });
      await pick(missing());

      expect(screen.getAllByRole('radio')).toHaveLength(4);
      expect(radio('Cola Zero')).toBeTruthy();
      expect(screen.queryByText('junk')).toBeNull();
    });
  });

  describe('what is sent', () => {
    it('the name as on the order, the kind picked, and no note when none was typed', async () => {
      open();
      await pick(wrong());
      await pick('Pork Gyros Pita');
      await send();

      expect(reportProduct.mock.calls).toEqual([
        [
          {
            id: 'del-prod-101',
            kind: 'WRONG_ITEM',
            itemName: 'Pork Gyros Pita',
            note: undefined,
          },
        ],
      ]);
    });

    it('the other kind, with a trimmed note', async () => {
      open();
      await pick(missing());
      await pick('Greek Salad');
      await type('  not in the bag  ');
      await send();

      expect(reportProduct).toHaveBeenCalledWith({
        id: 'del-prod-101',
        kind: 'MISSING_ITEM',
        itemName: 'Greek Salad',
        note: 'not in the bag',
      });
    });

    it('"Something else" cannot go without a note, and sends no item name', async () => {
      open();
      await pick(wrong());
      await pick(somethingElse());
      expect(note().props.accessibilityLabel).toBe(
        `${tr('report_what_happened')}, ${tr('report_note_hint')}`,
      );
      expect(sendButton().props.disabled).toBe(true);
      await send();
      await type('    ');
      expect(sendButton().props.disabled).toBe(true);
      await send();
      expect(reportProduct).not.toHaveBeenCalled();

      await type('Sauce was left out');
      await send();
      expect(reportProduct).toHaveBeenCalledWith({
        id: 'del-prod-101',
        kind: 'WRONG_ITEM',
        itemName: undefined,
        note: 'Sauce was left out',
      });
    });
  });

  describe('the choice while writing (AC-10, row 234)', () => {
    it('stands above the note while it has focus, and follows the choice', async () => {
      open();
      await pick(wrong());
      await pick('Greek Salad');
      expect(screen.queryByTestId('chosen-line')).toBeNull();

      await focus('focus');
      expect(screen.getByTestId('chosen-line').props.children).toBe(
        `${wrong()} · Greek Salad`,
      );
      await pick(somethingElse());
      expect(screen.getByTestId('chosen-line').props.children).toBe(
        `${wrong()} · ${somethingElse()}`,
      );
      await focus('blur');
      expect(screen.queryByTestId('chosen-line')).toBeNull();
    });

    it('goes when the keyboard hides though the box keeps the focus', async () => {
      let hide: (() => void) | undefined;
      jest.spyOn(Keyboard, 'addListener').mockImplementation(((
        name: string,
        handler: () => void,
      ) => {
        if (name === 'keyboardDidHide') {
          hide = handler;
        }
        return { remove: jest.fn() };
      }) as any);
      open();
      await pick(wrong());
      await pick('Greek Salad');
      await focus('focus');
      expect(screen.getByTestId('chosen-line')).toBeTruthy();

      await act(async () => {
        hide!();
      });
      expect(screen.queryByTestId('chosen-line')).toBeNull();
    });
  });

  describe('while it goes (AC-2, AC-4)', () => {
    it('shows a spinner, takes no second tap, and nothing can be changed', async () => {
      reportProduct.mockReturnValue(deferred().promise);
      open();
      await pick(wrong());
      await pick('Greek Salad');
      await send();
      await send();

      expect(reportProduct).toHaveBeenCalledTimes(1);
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

  describe('not sent (AC-5)', () => {
    const refused = () =>
      new AxiosError('Conflict', 'x', undefined, undefined, {
        status: 409,
        data: {},
      } as any);

    it.each([
      ['a refusal', refused, 'report_product_refused_body'],
      ['no answer', () => new AxiosError('Network'), 'report_failed_body'],
    ])(
      '%s: the red box, everything stays, and the next send sends the same',
      async (_name, error, body) => {
        reportProduct.mockRejectedValueOnce(error());
        open();
        await pick(missing());
        await pick(somethingElse());
        await type('Napkins');
        await send();

        expect(
          screen.getByTestId('form-failure').props.accessibilityLabel,
        ).toBe(`${tr('report_failed_title')}. ${tr(body)}`);
        expect(alert).not.toHaveBeenCalled();
        expect(radio(missing()).props.accessibilityState.checked).toBe(true);
        expect(radio(somethingElse()).props.accessibilityState.checked).toBe(
          true,
        );
        expect(note().props.value).toBe('Napkins');

        await send();
        expect(reportProduct.mock.calls[1]).toEqual(
          reportProduct.mock.calls[0],
        );
      },
    );

    it.each(['kind', 'product', 'note'])(
      'the box goes when the %s is changed',
      async changed => {
        reportProduct.mockRejectedValueOnce(new Error('offline'));
        open();
        await pick(missing());
        await pick('Greek Salad');
        await send();
        expect(screen.getByTestId('form-failure')).toBeTruthy();

        if (changed === 'kind') {
          await pick(wrong());
        } else if (changed === 'product') {
          await pick('Pork Gyros Pita');
        } else {
          await type('x');
        }
        expect(screen.queryByTestId('form-failure')).toBeNull();
      },
    );
  });

  describe('sent (AC-6)', () => {
    it.each(['en', 'el'])(
      'ends on the sent page, with one button back (%s)',
      async language => {
        await i18n.changeLanguage(language);
        open();
        await pick(wrong());
        await pick('Greek Salad');
        await send();

        expect(screen.getByTestId('form-sent')).toBeTruthy();
        expect(screen.getByText(tr('report_issue_sent_title'))).toBeTruthy();
        expect(screen.getByText(tr('report_issue_sent_body'))).toBeTruthy();
        expect(screen.queryByText(tr('call_dispatch'))).toBeNull();
        expect(alert).not.toHaveBeenCalled();
        expect(openDialog).not.toHaveBeenCalled();
        await act(async () => {
          fireEvent.press(screen.getByLabelText(tr('report_sent_back')));
        });
        expect(navigation.goBack).toHaveBeenCalledTimes(1);
      },
    );

    it.each([
      ['sent', 'report_issue_sent_title', 'report_issue_sent_body'],
      ['not sent', 'report_failed_title', 'report_failed_body'],
    ])(
      '%s after the rider left: said once in the dialog',
      async (outcome, title, body) => {
        const answer = deferred();
        reportProduct.mockReturnValue(answer.promise);
        const view = open();
        await pick(wrong());
        await pick('Greek Salad');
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
      },
    );
  });

  it('Back leaves without sending', () => {
    open();
    fireEvent.press(screen.getByTestId('screen-back'));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(reportProduct).not.toHaveBeenCalled();
  });
});
