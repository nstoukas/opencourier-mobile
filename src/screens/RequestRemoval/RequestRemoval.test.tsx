import React from 'react';
import { Alert, Keyboard, ScrollView } from 'react-native';
import { AxiosError } from 'axios';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RequestRemoval } from './RequestRemoval';
import { useJobContact } from '@app/hooks/useJobContact';
import {
  useRemovalBusy,
  useRemovalReasons,
  useSendRemovalRequest,
} from '@app/hooks/useRemovalRequest';
import * as dialog from '@app/services/dialog';
import { services } from '@app/services/service';
import { RemovalReason } from '@app/types/types';
import i18n from '@app/localization/i18n';

const actual = jest.requireActual('@app/hooks/useRemovalRequest');
jest.mock('@app/hooks/useRemovalRequest', () => ({
  ...jest.requireActual('@app/hooks/useRemovalRequest'),
  useRemovalBusy: jest.fn(),
  useSendRemovalRequest: jest.fn(),
  useRemovalReasons: jest.fn(),
}));
jest.mock('@app/hooks/useJobContact', () => ({ useJobContact: jest.fn() }));

const tr = (key: string) => i18n.t(`translations:${key}`);

const reasons: RemovalReason[] = [
  { id: 'z', label: 'Zebra crossing', paid: true, needsNote: false },
  { id: 'a', label: 'Apple fallen', paid: false, needsNote: false },
  { id: 'other', label: 'Something', paid: false, needsNote: true },
];

// Spec 0091 (AC-9, AC-10), spec 0035 (AC-3), row 234.
describe('RequestRemoval screen', () => {
  const navigation: any = { goBack: jest.fn() };
  const order: any = { id: 'del-removal-1', pickupBusinessName: 'Alkyoni' };
  const mockSend = jest.fn();
  const refetch = jest.fn();
  let client: QueryClient;

  const element = () => (
    <QueryClientProvider client={client}>
      <RequestRemoval
        navigation={navigation}
        route={{ params: { order } } as any}
      />
    </QueryClientProvider>
  );
  const open = () => render(element());
  const row = (id: string) => screen.getByTestId(`removal-reason-${id}`);
  const pick = async (id: string) => {
    await act(async () => {
      fireEvent.press(row(id));
    });
  };
  const sendButton = () =>
    screen.UNSAFE_getByProps({ title: tr('removal_send') });
  const send = async () => {
    await act(async () => {
      fireEvent.press(screen.getByLabelText(tr('removal_send')));
    });
  };
  const note = () => screen.getByTestId('removal-note');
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
  const answer = (data: any, isError = false) =>
    (useRemovalReasons as jest.Mock).mockReturnValue({
      data,
      isError,
      refetch,
    });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    (useRemovalBusy as jest.Mock).mockReturnValue(false);
    (useSendRemovalRequest as jest.Mock).mockReturnValue({ send: mockSend });
    answer(reasons);
    (useJobContact as jest.Mock).mockReturnValue({
      data: { dispatchPhoneNumber: '+302421011111' },
    });
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    act(() => {
      jest.runOnlyPendingTimers();
    });
    client.clear();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('every reason says whether it pays (AC-9)', () => {
    it('in the order the server gave, in view and to a screen reader, before and after it is chosen', async () => {
      open();
      const said = () =>
        screen.getAllByRole('radio').map(item => item.props.accessibilityLabel);
      const expected = [
        `Zebra crossing, ${tr('removal_paid')}`,
        `Apple fallen, ${tr('removal_not_paid')}`,
        `Something, ${tr('removal_not_paid')}`,
      ];
      expect(said()).toEqual(expected);
      expect(screen.getAllByText(tr('removal_paid'))).toHaveLength(1);
      expect(screen.getAllByText(tr('removal_not_paid'))).toHaveLength(2);

      await pick('a');
      expect(said()).toEqual(expected);
      expect(screen.getAllByText(tr('removal_not_paid'))).toHaveLength(2);
    });

    it('nothing is chosen at first: no note, Send off', async () => {
      open();

      screen
        .getAllByRole('radio')
        .forEach(item =>
          expect(item.props.accessibilityState.checked).toBe(false),
        );
      expect(screen.queryByTestId('removal-note')).toBeNull();
      expect(sendButton().props.disabled).toBe(true);
      await send();
      expect(mockSend).not.toHaveBeenCalled();
    });

    it('one reason is checked at a time, in a group that says the question', async () => {
      open();
      expect(
        screen.getByLabelText(tr('removal_intro')).props.accessibilityRole,
      ).toBe('radiogroup');

      await pick('z');
      await pick('a');
      expect(row('a').props.accessibilityState.checked).toBe(true);
      expect(row('z').props.accessibilityState.checked).toBe(false);
    });
  });

  describe('the note', () => {
    it('appears with a reason, optional and of 500 characters; Send sends without it', async () => {
      open();
      await pick('z');

      expect(note().props.accessibilityLabel).toBe(tr('note_optional'));
      expect(screen.queryByText(tr('removal_note_needed'))).toBeNull();
      expect(note().props.maxLength).toBe(500);
      expect(note().props.autoFocus).toBe(false);
      await send();
      expect(mockSend).toHaveBeenCalledWith(
        { orderId: 'del-removal-1', reasonId: 'z', note: undefined },
        expect.any(Function),
      );
    });

    it('a reason that needs one says so, opens the keyboard, and cannot go without it', async () => {
      open();
      await pick('other');

      expect(note().props.accessibilityLabel).toBe(
        `${tr('report_what_happened')}, ${tr('removal_note_needed')}`,
      );
      expect(screen.getByText(tr('removal_note_needed'))).toBeTruthy();
      expect(note().props.autoFocus).toBe(true);
      expect(sendButton().props.disabled).toBe(true);
      await type('   ');
      await send();
      expect(mockSend).not.toHaveBeenCalled();

      await type('  Flat tyre ');
      await send();
      expect(mockSend).toHaveBeenCalledWith(
        { orderId: 'del-removal-1', reasonId: 'other', note: 'Flat tyre' },
        expect.any(Function),
      );
    });

    it('keeps the words when another reason is chosen', async () => {
      open();
      await pick('z');
      await type('Flat tyre');
      await pick('a');

      expect(note().props.value).toBe('Flat tyre');
    });
  });

  describe('the choice while writing (AC-10, row 234)', () => {
    it('stands above the note with paid or not paid, only while writing', async () => {
      open();
      await pick('z');
      expect(screen.queryByTestId('chosen-line')).toBeNull();

      await focus('focus');
      const line = screen.getByTestId('chosen-line');
      expect(line.props.children).toBe(
        `Zebra crossing · ${tr('removal_paid')}`,
      );
      // Nothing may cut "Paid / Not paid" off a long reason.
      expect(line.props.numberOfLines).toBeUndefined();
      await focus('blur');
      expect(screen.queryByTestId('chosen-line')).toBeNull();

      await pick('a');
      await focus('focus');
      expect(screen.getByTestId('chosen-line').props.children).toBe(
        `Apple fallen · ${tr('removal_not_paid')}`,
      );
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
      await pick('z');
      await focus('focus');
      await act(async () => {
        hide!();
      });

      expect(screen.queryByTestId('chosen-line')).toBeNull();
    });
  });

  it('while it goes: spinner, no second send, nothing can be changed', async () => {
    const view = open();
    await pick('z');
    (useRemovalBusy as jest.Mock).mockReturnValue(true);
    view.rerender(element());

    expect(sendButton().props.isLoading).toBe(true);
    expect(sendButton().props.disabled).toBe(true);
    expect(row('a').props.accessibilityState.disabled).toBe(true);
    expect(note().props.editable).toBe(false);
    await send();
    expect(mockSend).not.toHaveBeenCalled();
    expect(useRemovalBusy).toHaveBeenCalledWith('del-removal-1');
  });

  describe('reasons that are not there (AC-9)', () => {
    it('did not load: Try again and Call dispatch, and no Send', async () => {
      answer(undefined, true);
      open();

      expect(screen.getByText(tr('removal_reasons_failed'))).toBeTruthy();
      expect(screen.getByText(tr('removal_reasons_failed_line'))).toBeTruthy();
      expect(screen.queryByText(tr('removal_send'))).toBeNull();
      expect(screen.getByText(tr('call_dispatch'))).toBeTruthy();
      await act(async () => {
        fireEvent.press(screen.getByText(tr('removal_try_again')));
      });
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    // Large letters make this page taller than the screen.
    it('did not load: the whole page scrolls, both buttons with it', () => {
      answer(undefined, true);
      open();

      const page = screen.UNSAFE_getByType(ScrollView);
      expect(within(page).getByText(tr('removal_try_again'))).toBeTruthy();
      expect(within(page).getByText(tr('call_dispatch'))).toBeTruthy();
      expect(page.props.contentContainerStyle).toEqual({ flexGrow: 1 });
    });

    it('did not load and no number is set: no Call dispatch', () => {
      (useJobContact as jest.Mock).mockReturnValue({
        data: { dispatchPhoneNumber: null },
      });
      answer(undefined, true);
      open();

      expect(screen.getByText(tr('removal_try_again'))).toBeTruthy();
      expect(screen.queryByText(tr('call_dispatch'))).toBeNull();
    });

    it('loading: grey blocks, no Send and no reasons', () => {
      answer(undefined);
      open();

      expect(screen.getByTestId('loading-blocks')).toBeTruthy();
      expect(screen.queryByText(tr('removal_send'))).toBeNull();
      expect(screen.queryAllByRole('radio')).toHaveLength(0);
    });

    it('a list already read stays when a later read fails', () => {
      answer(reasons, true);
      open();

      expect(screen.getAllByRole('radio')).toHaveLength(3);
      expect(screen.queryByText(tr('removal_reasons_failed'))).toBeNull();
    });

    it('is read again each time the page opens, so an old Paid mark is never shown (decision 24.50)', async () => {
      (useRemovalReasons as jest.Mock).mockImplementation(
        actual.useRemovalReasons,
      );
      const fetch = jest
        .spyOn(services.orderService, 'getRemovalReasons')
        .mockResolvedValueOnce([reasons[0]]);
      // The default gcTime, so only the hook's own `gcTime: 0` forgets the list.
      client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const view = open();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10);
      });
      expect(screen.getByText(tr('removal_paid'))).toBeTruthy();
      view.unmount();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });

      fetch.mockReturnValueOnce(new Promise(() => {}));
      open();
      expect(screen.queryByText(tr('removal_paid'))).toBeNull();
      expect(screen.queryByText('Zebra crossing')).toBeNull();
      expect(fetch).toHaveBeenCalledTimes(2);
    });
  });

  // The real sending hook, with only the server faked.
  describe('what comes of a send (AC-5, AC-6)', () => {
    let server: jest.SpyInstance;
    let openDialog: jest.SpyInstance;
    let alert: jest.SpyInstance;
    let settle: { resolve: (v: any) => void; reject: (e: unknown) => void };

    beforeEach(() => {
      (useSendRemovalRequest as jest.Mock).mockImplementation(
        actual.useSendRemovalRequest,
      );
      (useRemovalBusy as jest.Mock).mockImplementation(actual.useRemovalBusy);
      server = jest
        .spyOn(services.orderService, 'sendRemovalRequest')
        .mockImplementation(
          () =>
            new Promise((resolve, reject) => {
              settle = { resolve, reject };
            }) as any,
        );
      openDialog = jest
        .spyOn(dialog, 'showDialog')
        .mockImplementation(() => {});
      alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });

    const chooseAndSend = async () => {
      await pick('other');
      await type('Flat tyre');
      await send();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1);
      });
    };
    const finish = async (run: () => void) => {
      await act(async () => {
        run();
        await jest.advanceTimersByTimeAsync(1);
      });
    };

    it('not sent: the red box, everything stays, and the next send sends the same', async () => {
      open();
      await chooseAndSend();
      await finish(() => settle.reject(new AxiosError('Network')));

      expect(screen.getByTestId('form-failure').props.accessibilityLabel).toBe(
        `${tr('removal_send_failed_title')}. ${tr(
          'removal_send_no_connection',
        )}`,
      );
      expect(openDialog).not.toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(row('other').props.accessibilityState.checked).toBe(true);
      expect(note().props.value).toBe('Flat tyre');

      await send();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1);
      });
      expect(screen.queryByTestId('form-failure')).toBeNull();
      expect(server.mock.calls[1]).toEqual(server.mock.calls[0]);
    });

    it.each(['reason', 'note'])(
      'the box goes when the %s is changed',
      async changed => {
        open();
        await chooseAndSend();
        await finish(() => settle.reject(new AxiosError('Network')));
        expect(screen.getByTestId('form-failure')).toBeTruthy();

        if (changed === 'reason') {
          await pick('a');
        } else {
          await type('Flat tyre now');
        }
        expect(screen.queryByTestId('form-failure')).toBeNull();
      },
    );

    it('sent: goes back once, with no sent page and no pop up', async () => {
      open();
      await chooseAndSend();
      await finish(() => settle.resolve({ id: 'request' }));

      expect(navigation.goBack).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('form-sent')).toBeNull();
      expect(openDialog).not.toHaveBeenCalled();
    });

    it('two taps send once', async () => {
      open();
      await chooseAndSend();
      await send();

      expect(server).toHaveBeenCalledTimes(1);
    });

    it('refused after the rider left: the dialog says it, and nothing goes back', async () => {
      const view = open();
      await chooseAndSend();
      view.rerender(
        <QueryClientProvider client={client}>{null}</QueryClientProvider>,
      );
      await finish(() => settle.reject(new AxiosError('Network')));

      expect(openDialog.mock.calls).toEqual([
        [
          {
            title: tr('removal_send_failed_title'),
            body: tr('removal_send_no_connection'),
          },
        ],
      ]);
      expect(navigation.goBack).not.toHaveBeenCalled();
    });

    it('sent after the rider left: nothing goes back a second time', async () => {
      const view = open();
      await chooseAndSend();
      view.rerender(
        <QueryClientProvider client={client}>{null}</QueryClientProvider>,
      );
      await finish(() => settle.resolve({ id: 'request' }));

      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(openDialog).not.toHaveBeenCalled();
    });
  });

  it('Back leaves without sending', () => {
    open();
    fireEvent.press(screen.getByTestId('screen-back'));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(mockSend).not.toHaveBeenCalled();
  });
});
