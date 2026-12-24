import React from 'react';
import { Alert, Platform, StyleSheet } from 'react-native';
import { AxiosError } from 'axios';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import i18n from '@app/localization/i18n';
import { useSendSplitRequest, useSplitBusy } from '@app/hooks/useSplitRequest';
import * as dialog from '@app/services/dialog';
import { client as api } from '@app/services/Client';
import { services } from '@app/services/service';
import { space } from '@app/styles/theme';
import { QueryKeys } from '@app/utilities/queryKeys';
import { RequestSplit } from './RequestSplit';

const actual = jest.requireActual('@app/hooks/useSplitRequest');
jest.mock('@app/hooks/useSplitRequest', () => ({
  ...jest.requireActual('@app/hooks/useSplitRequest'),
  useSplitBusy: jest.fn(),
  useSendSplitRequest: jest.fn(),
}));

const tr = (key: string) => i18n.t(`translations:${key}`);

// Spec 0091 (AC-11), spec 0047 (AC-1).
describe('RequestSplit screen', () => {
  const navigation: any = { goBack: jest.fn() };
  const props: any = {
    navigation,
    route: {
      params: {
        order: { id: 'del-split-1', pickupBusinessName: 'Alkyoni' },
      },
    },
  };
  const mockSend = jest.fn();
  let client: QueryClient;
  let contact: jest.SpyInstance;

  const element = () => (
    <QueryClientProvider client={client}>
      <RequestSplit {...props} />
    </QueryClientProvider>
  );
  const open = () => render(element());
  const checked = (testID: string) =>
    screen.getByTestId(testID).props.accessibilityState.checked;
  const tap = async (testID: string) => {
    await act(async () => {
      fireEvent.press(screen.getByTestId(testID));
    });
  };
  const sendButton = () =>
    screen.UNSAFE_getByProps({ title: tr('split_send') });
  const send = async () => {
    await act(async () => {
      fireEvent.press(screen.getByLabelText(tr('split_send')));
    });
  };
  const sizeBoth = async () => {
    await tap('split-box-1-LARGE');
    await tap('split-box-2-SMALL');
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    (useSplitBusy as jest.Mock).mockReturnValue(false);
    (useSendSplitRequest as jest.Mock).mockReturnValue({ send: mockSend });
    jest.spyOn(console, 'log').mockImplementation(() => {});
    // The contact answer has not come yet, unless a test gives one.
    contact = jest
      .spyOn(api, 'get')
      .mockImplementation(() => new Promise(() => {}));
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

  it('starts with 2 boxes, none with a size, and Send off', () => {
    open();

    expect(screen.getByTestId('order-line')).toBeTruthy();
    expect(checked('split-count-2')).toBe(true);
    expect(screen.getByText('Box 1 (yours)')).toBeTruthy();
    expect(screen.getByText('Box 2')).toBeTruthy();
    expect(screen.queryByText('Box 3')).toBeNull();
    for (const size of ['SMALL', 'MEDIUM', 'LARGE']) {
      expect(checked(`split-box-1-${size}`)).toBe(false);
      expect(checked(`split-box-2-${size}`)).toBe(false);
    }
    expect(sendButton().props.disabled).toBe(true);
  });

  it('offers 2, 3 or 4 boxes, never 1 or 5, and three sizes for each', () => {
    open();

    expect(
      [1, 2, 3, 4, 5].map(n => !!screen.queryByTestId(`split-count-${n}`)),
    ).toEqual([false, true, true, true, false]);
    for (const word of ['Small', 'Medium', 'Large']) {
      expect(screen.getAllByText(word)).toHaveLength(2);
    }
  });

  it('cannot go before every box has a size', async () => {
    open();
    await tap('split-box-1-LARGE');
    expect(sendButton().props.disabled).toBe(true);
    await send();
    expect(mockSend).not.toHaveBeenCalled();

    await tap('split-box-2-SMALL');
    expect(sendButton().props.disabled).toBe(false);
  });

  it('sends the boxes in order, box 1 first, and goes back only once it was sent', async () => {
    open();
    await sizeBoth();
    await tap('split-box-1-MEDIUM');
    expect(checked('split-box-1-LARGE')).toBe(false);
    expect(checked('split-box-1-MEDIUM')).toBe(true);
    await send();

    expect(mockSend.mock.calls).toEqual([
      [
        {
          orderId: 'del-split-1',
          legs: [{ boxSize: 'MEDIUM' }, { boxSize: 'SMALL' }],
        },
        expect.any(Function),
      ],
    ]);
    expect(navigation.goBack).not.toHaveBeenCalled();
    mockSend.mock.calls[0][1]();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('keeps the sizes picked when the count goes up, and drops the extra ones when it goes down', async () => {
    open();
    await sizeBoth();
    await tap('split-count-3');
    expect(screen.getByText('Box 3')).toBeTruthy();
    expect(checked('split-box-1-LARGE')).toBe(true);
    expect(checked('split-box-2-SMALL')).toBe(true);
    expect(sendButton().props.disabled).toBe(true);

    await tap('split-box-3-MEDIUM');
    await tap('split-count-4');
    await tap('split-box-4-SMALL');
    await send();
    expect(mockSend.mock.calls[0][0].legs).toHaveLength(4);

    await tap('split-count-2');
    expect(screen.queryByText('Box 3')).toBeNull();
    await send();
    expect(mockSend.mock.calls[1][0].legs).toEqual([
      { boxSize: 'LARGE' },
      { boxSize: 'SMALL' },
    ]);
  });

  it('while a send is on its way: spinner, and the boxes cannot be changed', async () => {
    (useSplitBusy as jest.Mock).mockReturnValue(true);
    open();

    expect(useSplitBusy).toHaveBeenCalledWith('del-split-1');
    expect(sendButton().props.disabled).toBe(true);
    expect(sendButton().props.isLoading).toBe(true);
    expect(
      screen.getByTestId('split-count-3').props.accessibilityState.disabled,
    ).toBe(true);
    await tap('split-count-3');
    expect(screen.queryByText('Box 3')).toBeNull();
  });

  // Row 363: the screen says whether the wait is paid, and nothing about it when the phone does not know.
  describe('the line about the other boxes and the wait', () => {
    const LINES = {
      en: {
        paid: 'Each other box goes to another rider. You are paid while you wait for the answer.',
        unpaid:
          'Each other box goes to another rider. The wait is not paid now.',
        unknown: 'Each other box goes to another rider.',
      },
      el: {
        paid: 'Κάθε άλλο κουτί πηγαίνει σε άλλον διανομέα. Πληρώνεστε όσο περιμένετε την απάντηση.',
        unpaid:
          'Κάθε άλλο κουτί πηγαίνει σε άλλον διανομέα. Η αναμονή δεν πληρώνεται τώρα.',
        unknown: 'Κάθε άλλο κουτί πηγαίνει σε άλλον διανομέα.',
      },
    };
    const settled = () =>
      act(async () => {
        await jest.advanceTimersByTimeAsync(1);
      });
    const answers = (more: object) =>
      contact.mockResolvedValue({
        data: { result: { dispatchPhoneNumber: null, ...more } },
      });

    afterEach(async () => {
      await i18n.changeLanguage('en');
    });

    // Whole texts, so the short line never matches a longer one; the other two must be absent.
    const expectLine = (
      language: 'en' | 'el',
      wanted: 'paid' | 'unpaid' | 'unknown',
    ) => {
      const shown = Object.entries(LINES[language])
        .filter(([, line]) => screen.queryByText(line))
        .map(([name]) => name);
      expect(shown).toEqual([wanted]);
    };

    describe.each(['en', 'el'] as const)('in %s', language => {
      beforeEach(async () => {
        await i18n.changeLanguage(language);
      });

      it('says the wait is paid when the answer says so', async () => {
        answers({ waitPayOn: true });
        open();
        await settled();

        expect(contact).toHaveBeenCalledWith('config/contact');
        expectLine(language, 'paid');
      });

      it.each([
        ['says it is not paid', { waitPayOn: false }, 'unpaid'],
        ['is an older one, without it', {}, 'unknown'],
      ] as const)('when the answer %s', async (_, more, line) => {
        answers(more);
        open();
        await settled();

        // The answer did arrive: this is not the line of a screen still waiting for it.
        expect(client.getQueryData([QueryKeys.jobContact])).toEqual({
          dispatchPhoneNumber: null,
          ...more,
        });
        expectLine(language, line);
      });

      it('says neither before an answer, or when none comes', async () => {
        contact.mockRejectedValue(new AxiosError('Network'));
        open();
        expectLine(language, 'unknown');
        await settled();
        expect(client.getQueryState([QueryKeys.jobContact])?.status).toBe(
          'error',
        );
        expectLine(language, 'unknown');
      });
    });
  });

  it('keeps Send above the Android navigation bar (row 11, OR.10)', () => {
    const os = Platform.OS;
    try {
      Platform.OS = 'android';
      render(
        <SafeAreaInsetsContext.Provider
          value={{ top: 24, bottom: 48, left: 0, right: 0 }}>
          {element()}
        </SafeAreaInsetsContext.Provider>,
      );
      expect(
        StyleSheet.flatten(screen.getByTestId('form-footer').props.style)
          .paddingBottom,
      ).toBe(48 + space['3']);
    } finally {
      Platform.OS = os;
    }
  });

  // The real sending hook, with only the server faked.
  describe('what comes of a send (AC-5, AC-6)', () => {
    let server: jest.SpyInstance;
    let openDialog: jest.SpyInstance;
    let alert: jest.SpyInstance;
    let settle: { resolve: (v: any) => void; reject: (e: unknown) => void };

    beforeEach(() => {
      (useSendSplitRequest as jest.Mock).mockImplementation(
        actual.useSendSplitRequest,
      );
      (useSplitBusy as jest.Mock).mockImplementation(actual.useSplitBusy);
      server = jest
        .spyOn(services.orderService, 'sendSplitRequest')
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

    const tick = async (run: () => void = () => {}) => {
      await act(async () => {
        run();
        await jest.advanceTimersByTimeAsync(1);
      });
    };

    it('not sent: the red box, the sizes stay, and the next send sends the same', async () => {
      open();
      await sizeBoth();
      await send();
      await tick();
      await send();
      expect(server).toHaveBeenCalledTimes(1);
      await tick(() => settle.reject(new AxiosError('Network')));

      expect(screen.getByTestId('form-failure').props.accessibilityLabel).toBe(
        `${tr('split_send_failed_title')}. ${tr('split_send_no_connection')}`,
      );
      expect(openDialog).not.toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(checked('split-box-1-LARGE')).toBe(true);
      expect(checked('split-box-2-SMALL')).toBe(true);

      await send();
      await tick();
      expect(screen.queryByTestId('form-failure')).toBeNull();
      expect(server.mock.calls[1]).toEqual(server.mock.calls[0]);
    });

    it('the box goes when a size is changed', async () => {
      open();
      await sizeBoth();
      await send();
      await tick();
      await tick(() => settle.reject(new AxiosError('Network')));
      await tap('split-box-2-LARGE');

      expect(screen.queryByTestId('form-failure')).toBeNull();
    });

    it('refused after the rider left: said in the dialog, nothing goes back', async () => {
      const view = open();
      await sizeBoth();
      await send();
      await tick();
      view.rerender(
        <QueryClientProvider client={client}>{null}</QueryClientProvider>,
      );
      await tick(() => settle.reject(new AxiosError('Network')));

      expect(openDialog.mock.calls).toEqual([
        [
          {
            title: tr('split_send_failed_title'),
            body: tr('split_send_no_connection'),
          },
        ],
      ]);
      expect(navigation.goBack).not.toHaveBeenCalled();
    });
  });

  it('Back leaves without sending', () => {
    open();
    fireEvent.press(screen.getByTestId('screen-back'));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(mockSend).not.toHaveBeenCalled();
  });
});
