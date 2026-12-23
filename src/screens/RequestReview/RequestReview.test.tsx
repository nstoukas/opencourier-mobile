import React from 'react';
import { Alert } from 'react-native';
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
import el from '@app/localization/el/translations';
import { setAppLocale } from '@app/utilities/locale';
import { coopDayAndClock } from '@app/utilities/dateLabels';
import { color } from '@app/styles/theme';
import * as dialog from '@app/services/dialog';
import { services } from '@app/services/service';
import { RequestReview, REVIEW_NOTE_MAX_LENGTH } from './RequestReview';

const tr = (key: string, values?: Record<string, string>) =>
  i18n.t(`translations:${key}`, values ?? {});

// Spec 0091 (AC-12), spec 0038 (AC-1, AC-2), row 230. The real hook, with only the server faked.
describe('RequestReview screen', () => {
  const navigation: any = { goBack: jest.fn() };
  const fromJob = {
    deliveryId: 'cmx6u22gz000mnpz3m7tz8n38',
    deliveryLabel: 'R101 Kitchen · #tz8n38',
  };
  let client: QueryClient;
  let server: jest.SpyInstance;
  let openDialog: jest.SpyInstance;
  let alert: jest.SpyInstance;
  let settle: { resolve: (v: any) => void; reject: (e: unknown) => void };

  const element = (params: any) => (
    <QueryClientProvider client={client}>
      <RequestReview navigation={navigation} route={{ params } as any} />
    </QueryClientProvider>
  );
  const open = (params: any = {}) => render(element(params));
  const topic = (code: string) => screen.getByTestId(`review-topic-${code}`);
  const checked = (code: string) =>
    topic(code).props.accessibilityState.checked;
  const note = () => screen.getByTestId('review-note');
  const pick = async (code: string) => {
    await act(async () => {
      fireEvent.press(topic(code));
    });
  };
  const type = async (text: string) => {
    await act(async () => {
      fireEvent.changeText(note(), text);
    });
  };
  const sendButton = () =>
    screen.UNSAFE_getByProps({ title: tr('review_send') });
  const tick = async (run: () => void = () => {}) => {
    await act(async () => {
      run();
      await jest.advanceTimersByTimeAsync(1);
    });
  };
  const send = async () => {
    await act(async () => {
      fireEvent.press(screen.getByLabelText(tr('review_send')));
    });
    await tick();
  };
  const failure = () => screen.getByTestId('form-failure');
  const refused = (status: number, message?: string) =>
    new AxiosError('no', 'x', undefined, undefined, {
      status,
      data: { result: message ? [{ message }] : [] },
    } as any);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    server = jest
      .spyOn(services.reviewService, 'sendReviewRequest')
      .mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            settle = { resolve, reject };
          }) as any,
      );
    openDialog = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    cleanup();
    act(() => {
      jest.runOnlyPendingTimers();
    });
    client.clear();
    jest.useRealTimers();
    jest.restoreAllMocks();
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  describe('the form', () => {
    it('asks what to look again at, nothing picked, no order line on a general request', () => {
      open();

      expect(
        screen.getByLabelText(tr('review_question')).props.accessibilityRole,
      ).toBe('radiogroup');
      expect(['OFFER', 'PAY', 'OTHER'].map(checked)).toEqual([
        false,
        false,
        false,
      ]);
      expect(screen.queryByTestId('order-line')).toBeNull();
      expect(screen.queryByTestId('review-pay-day')).toBeNull();
      expect(note().props.accessibilityLabel).toBe(
        `${tr('review_note_label')}, ${tr('review_note_hint')}`,
      );
      expect(screen.getByText(tr('review_note_hint'))).toBeTruthy();
      expect(note().props.placeholder).toBeUndefined();
      expect(sendButton().props.disabled).toBe(true);
    });

    it('from a job picks Pay and shows the label Earnings hands over, never the full id', () => {
      open(fromJob);

      expect(checked('PAY')).toBe(true);
      expect(screen.getByText('R101 Kitchen · #tz8n38')).toBeTruthy();
      expect(screen.queryByText(new RegExp(fromJob.deliveryId))).toBeNull();
      expect(screen.queryByTestId('review-pay-day')).toBeNull();
    });

    it('takes 1000 characters and counts them down only near the end', async () => {
      open();
      expect(REVIEW_NOTE_MAX_LENGTH).toBe(1000);
      expect(note().props.maxLength).toBe(1000);
      await type('a'.repeat(799));
      expect(screen.queryByText(/left$/)).toBeNull();
      await type('a'.repeat(800));
      expect(screen.getByText('200 characters left')).toBeTruthy();
    });

    it('needs both a topic and words', async () => {
      open();
      await type('Why?');
      expect(sendButton().props.disabled).toBe(true);
      await send();
      await pick('OFFER');
      await type('     ');
      expect(sendButton().props.disabled).toBe(true);
      await send();

      expect(server).not.toHaveBeenCalled();
    });

    it.each<['en' | 'el', string]>([
      ['en', 'Pay counts on the day you accepted it: 1 Dec'],
      ['el', 'Η αμοιβή μετρά στη μέρα που αποδεχτήκατε: 1 Δεκ'],
    ])(
      'says the day the pay counts on, when Earnings sends it (row 230, %s)',
      async (language, line) => {
        await i18n.changeLanguage(language);
        setAppLocale(language);
        open({ ...fromJob, payDay: language === 'en' ? '1 Dec' : '1 Δεκ' });

        expect(screen.getByTestId('review-pay-day').props.children).toBe(line);
        expect(el.earnings_pay_day).toContain('{{day}}');
      },
    );
  });

  describe('sending', () => {
    it('sends the topic and the trimmed words, with no delivery on a general request', async () => {
      open();
      await pick('OFFER');
      await type('   Why no offers?   ');
      await send();

      expect(server.mock.calls[0][0]).toStrictEqual({
        topic: 'OFFER',
        note: 'Why no offers?',
      });
    });

    it('sends the delivery it is about', async () => {
      open(fromJob);
      await type('Wait pay is missing');
      await send();

      expect(server.mock.calls[0][0]).toStrictEqual({
        topic: 'PAY',
        note: 'Wait pay is missing',
        deliveryId: fromJob.deliveryId,
      });
    });

    it('while it goes: spinner, no second send, nothing can be changed', async () => {
      open(fromJob);
      await type('words');
      await send();
      await send();

      expect(server).toHaveBeenCalledTimes(1);
      expect(sendButton().props.isLoading).toBe(true);
      expect(topic('OFFER').props.accessibilityState.disabled).toBe(true);
      expect(note().props.editable).toBe(false);
    });
  });

  describe('not sent (AC-5, AC-12)', () => {
    it.each([
      [
        'no signal',
        () => new AxiosError('Network'),
        'review_send_no_connection',
      ],
      ['a refusal with no sentence', () => refused(500), 'review_send_failed'],
    ])(
      '%s: a red box, everything stays, and the next send sends the same',
      async (_name, error, body) => {
        open(fromJob);
        await pick('OTHER');
        await type('words');
        await send();
        await tick(() => settle.reject(error()));

        expect(failure().props.accessibilityLabel).toBe(
          `${tr('review_send_failed_title')}. ${tr(body)}`,
        );
        expect(alert).not.toHaveBeenCalled();
        expect(openDialog).not.toHaveBeenCalled();
        expect(checked('OTHER')).toBe(true);
        expect(note().props.value).toBe('words');

        await send();
        expect(screen.queryByTestId('form-failure')).toBeNull();
        expect(server.mock.calls[1][0]).toEqual(server.mock.calls[0][0]);
      },
    );

    it('one already open about this order (409): a blue box saying where to follow it, over the words', async () => {
      open(fromJob);
      await type('my words');
      await send();
      await tick(() => settle.reject(refused(409, 'rev-open-1 is open')));

      expect(failure().props.accessibilityLabel).toBe(
        `${tr('review_already_open')}. ${tr('review_send_already_open')}`,
      );
      expect(screen.queryByText(/rev-open-1/)).toBeNull();
      const flat = [failure().props.style].flat(3);
      expect(flat).toContainEqual(
        expect.objectContaining({ borderColor: color.info }),
      );
      expect(note().props.value).toBe('my words');
    });

    it.each(['topic', 'words'])(
      'the box goes when the %s change',
      async changed => {
        open(fromJob);
        await type('words');
        await send();
        await tick(() => settle.reject(new AxiosError('Network')));
        expect(failure()).toBeTruthy();

        if (changed === 'topic') {
          await pick('OFFER');
        } else {
          await type('words and more');
        }
        expect(screen.queryByTestId('form-failure')).toBeNull();
      },
    );
  });

  describe('sent (AC-6, AC-12)', () => {
    it('ends on a page that says by when a representative answers, with one button back', async () => {
      const dueAt = '2026-11-26T12:00:00.000Z';
      open(fromJob);
      await type('words');
      await send();
      await tick(() => settle.resolve({ id: 'r', dueAt }));

      expect(screen.getByTestId('form-sent')).toBeTruthy();
      expect(screen.getByText(tr('review_sent_title'))).toBeTruthy();
      expect(
        screen.getByText(
          tr('review_due', { when: coopDayAndClock(Date.parse(dueAt)) }),
        ),
      ).toBeTruthy();
      expect(screen.queryByTestId('review-note')).toBeNull();
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(openDialog).not.toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.press(screen.getByLabelText(tr('session_notice_ok')));
      });
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('says only that it was sent when the answer has no due date', async () => {
      open(fromJob);
      await type('words');
      await send();
      await tick(() => settle.resolve({ id: 'r' }));

      expect(screen.getByText(tr('review_sent_title'))).toBeTruthy();
      expect(screen.queryByText(/undefined|Invalid/)).toBeNull();
    });

    it.each(['sent', 'not sent'])(
      '%s after the rider left: said once in the dialog',
      async outcome => {
        const view = open(fromJob);
        await type('words');
        await send();
        view.rerender(
          <QueryClientProvider client={client}>{null}</QueryClientProvider>,
        );
        await tick(() =>
          outcome === 'sent'
            ? settle.resolve({ id: 'r' })
            : settle.reject(new AxiosError('Network')),
        );

        expect(openDialog.mock.calls).toEqual([
          [
            outcome === 'sent'
              ? { title: tr('review_sent_title'), body: undefined }
              : {
                  title: tr('review_send_failed_title'),
                  body: tr('review_send_no_connection'),
                },
          ],
        ]);
        expect(navigation.goBack).not.toHaveBeenCalled();
      },
    );
  });
});
