import React from 'react';
// @ts-expect-error React Native ships no types for this file.
import * as dimensions from 'react-native/Libraries/Utilities/useWindowDimensions';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import '@app/localization/i18n';
import { services } from '@app/services/service';
import * as dialog from '@app/services/dialog';
import { clearComplaintNotice } from '@app/services/complaintNotice';
import { MainScreens } from '@app/navigation/main/types';
import { QueryKeys } from '@app/utilities/queryKeys';
import { Complaint } from '@app/types/types';
import * as complaintHooks from '@app/hooks/useComplaints';
import { ComplaintPage } from './ComplaintPage';

jest.mock('@app/services/service', () => ({
  services: {
    complaintService: {
      getComplaints: jest.fn(),
      replyToComplaint: jest.fn(),
    },
  },
}));

jest.mock('@app/services/complaintNotice', () => ({
  clearComplaintNotice: jest.fn(),
}));

// Spec 0052 (AC-4, AC-5, AC-7) and spec 0092 (AC-15 to AC-17): the page of one complaint and the reply to it.
const complaint = (over: Partial<Complaint> = {}): Complaint => ({
  id: 'c-1',
  role: 'ABOUT_YOU',
  delivery: {
    id: 'del-1',
    pickupName: 'Pizza Bistro',
    createdAt: '2026-11-20T10:00:00.000Z',
  },
  filedBy: 'RESTAURANT',
  about: 'RIDER',
  category: 'LATE',
  text: 'Courier arrived 40 minutes late.',
  hasPhoto: false,
  status: 'AWAITING_REPLY',
  createdAt: '2026-11-20T11:00:00.000Z',
  riderReply: null,
  repliedAt: null,
  replyEnteredForRider: false,
  finding: null,
  outcome: null,
  decidedAt: null,
  withdrawnReason: null,
  withdrawnAt: null,
  ...over,
});

const filed = (over: Partial<Complaint> = {}) =>
  complaint({
    role: 'FILED_BY_YOU',
    filedBy: 'RIDER',
    about: 'CUSTOMER',
    category: 'ABUSE_OR_THREAT',
    text: 'Customer threatened me at the door.',
    status: 'OPEN',
    ...over,
  });

const page = (data: Complaint[]) => ({
  data,
  pagination: { currentPage: 1, nextPage: null },
});

const refused = (status: number) =>
  new AxiosError('refused', String(status), undefined, undefined, {
    status,
    data: {},
  } as any);

const textOf = (node: ReactTestInstance): string =>
  node.children
    .map(child => (typeof child === 'string' ? child : textOf(child)))
    .join('');

describe('ComplaintPage', () => {
  const getComplaints = services.complaintService.getComplaints as jest.Mock;
  const replyToComplaint = services.complaintService
    .replyToComplaint as jest.Mock;
  let queryClient: QueryClient;
  let dialogSpy: jest.SpyInstance;
  let windowSpy: jest.SpyInstance;
  let focus: () => void;
  const navigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
    addListener: jest.fn((_event: string, listener: () => void) => {
      focus = listener;
      return jest.fn();
    }),
  };

  const show = (complaintId = 'c-1') =>
    render(
      <QueryClientProvider client={queryClient}>
        <ComplaintPage
          navigation={navigation}
          route={{ params: { complaintId } } as any}
        />
      </QueryClientProvider>,
    );
  // The page with the list answering these.
  const showWith = async (...list: Complaint[]) => {
    getComplaints.mockResolvedValue(page(list));
    const view = show();
    await screen.findByText('What happened?');
    return view;
  };
  const texts = () =>
    screen.UNSAFE_root.findAll(node => (node.type as unknown) === 'Text').map(
      textOf,
    );
  const field = () => screen.getByTestId('complaint-reply-c-1');
  const sendButton = () => screen.getByText('Send reply');
  const question = () => dialogSpy.mock.calls[0][0] as dialog.Dialog;
  const sayYes = () =>
    act(async () => {
      question().buttons!.find(button => button.text === 'Send reply')!
        .onPress!();
    });
  const write = async (text: string) => {
    fireEvent.changeText(field(), text);
    fireEvent.press(sendButton());
    await sayYes();
  };
  // The list is read again, and the page drawn with it: TanStack Query tells the page on a timer.
  const readAgain = async () => {
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: [QueryKeys.complaints],
      });
    });
    await act(
      () => new Promise<void>(resolve => setTimeout(() => resolve(), 10)),
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    getComplaints.mockReset();
    replyToComplaint.mockReset();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    dialogSpy = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    windowSpy = jest
      .spyOn(dimensions, 'default')
      .mockReturnValue({ width: 360, height: 640, scale: 2, fontScale: 1 });
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    dialogSpy.mockRestore();
    windowSpy.mockRestore();
  });

  describe('what it says (AC-15)', () => {
    it('one that needs a reply: all of it, in order, under "Complaint"', async () => {
      await showWith(complaint());

      expect(texts().slice(0, 8)).toEqual([
        'Complaint',
        'About you, from the restaurant',
        'Pizza Bistro, 20 Nov',
        'Made 20 Nov, 13:00',
        'Needs your reply',
        'What happened?',
        'Late',
        'Courier arrived 40 minutes late.',
      ]);
    });

    it.each([
      [complaint({ filedBy: 'ADMIN' }), 'About you, from the co-op'],
      [filed(), 'Your complaint about the customer'],
      [
        filed({ about: 'RESTAURANT', category: 'RUDE_STAFF' }),
        'Your complaint about the restaurant',
      ],
    ])('says who it is about and never a name (%#)', async (one, who) => {
      await showWith(one);
      expect(screen.getByText(who)).toBeTruthy();
    });

    it('an unknown category reads "Other"', async () => {
      await showWith(filed({ category: 'SOMETHING_NEW' as any }));

      expect(
        screen.getByText(
          require('@app/localization/en/translations').default
            .complaint_category_OTHER,
        ),
      ).toBeTruthy();
      expect(texts().join()).not.toContain('SOMETHING_NEW');
    });

    it.each([
      [true, 1],
      [false, 0],
    ])('with hasPhoto %s it says so %s times', async (hasPhoto, times) => {
      await showWith(filed({ hasPhoto }));
      expect(screen.queryAllByText('Photo attached')).toHaveLength(times);
    });

    it("the rider's reply, and that the co-op wrote it for them", async () => {
      await showWith(
        complaint({
          status: 'OPEN',
          riderReply: 'A flat tyre.',
          replyEnteredForRider: true,
        }),
      );

      expect(texts().slice(-4)).toEqual([
        'Your reply',
        'A flat tyre.',
        'The co-op wrote this down for you from a phone call.',
        'Your reply is with the co-op. A person decides.',
      ]);
    });

    it('does not say the co-op wrote a reply the rider wrote', async () => {
      await showWith(complaint({ status: 'OPEN', riderReply: 'A flat tyre.' }));
      expect(texts().join()).not.toMatch(/wrote this down/);
    });

    it('open: "With the co-op", and what happens next', async () => {
      await showWith(filed());

      expect(screen.getByText('With the co-op')).toBeTruthy();
      expect(
        screen.getByText('With the co-op. A person decides.'),
      ).toBeTruthy();
    });

    it("decided: the heading, the note and its date on the co-op's clock", async () => {
      await showWith(
        complaint({
          status: 'DECIDED',
          outcome: 'Roadworks; no fault.',
          decidedAt: '2026-11-21T16:00:00.000Z',
        }),
      );

      expect(texts().slice(-3)).toEqual([
        'Outcome',
        'Roadworks; no fault.',
        'On 21 Nov, 18:00',
      ]);
      expect(screen.queryByText('Needs your reply')).toBeNull();
      expect(screen.queryByText('With the co-op')).toBeNull();
    });

    it.each([
      [complaint(), 'No finding against you.'],
      [filed(), 'By the co-op.'],
    ])(
      'withdrawn: who it spares, the reason and the date (%#)',
      async (one, line) => {
        await showWith({
          ...one,
          status: 'WITHDRAWN',
          withdrawnReason: 'Resolved by phone.',
          withdrawnAt: '2026-11-21T12:00:00.000Z',
        });

        expect(texts().slice(-4)).toEqual([
          'Withdrawn',
          line,
          'Resolved by phone.',
          'On 21 Nov, 14:00',
        ]);
      },
    );

    it('has no pull to refresh, and a Back button', async () => {
      await showWith(filed());

      expect(
        screen.UNSAFE_queryByType(require('react-native').RefreshControl),
      ).toBeNull();
      fireEvent.press(screen.getByLabelText('Back'));
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });
  });

  describe('reading it (AC-17)', () => {
    it('coming into view reads the list again and takes the notice away', async () => {
      await showWith(filed());
      expect(getComplaints).toHaveBeenCalledTimes(1);

      await act(async () => focus());

      expect(clearComplaintNotice).toHaveBeenCalledTimes(1);
      expect(getComplaints).toHaveBeenCalledTimes(2);
    });

    it('loading: grey blocks', () => {
      getComplaints.mockReturnValue(new Promise(() => {}));
      show();

      expect(screen.getByTestId('loading-blocks')).toBeTruthy();
      expect(screen.queryByText('This complaint is no longer here')).toBeNull();
    });

    it('did not load: Try again, and never "no longer here"', async () => {
      getComplaints.mockRejectedValue(new Error('No signal'));
      show();

      expect(
        await screen.findByText('Complaints could not be loaded'),
      ).toBeTruthy();
      expect(screen.queryByText('This complaint is no longer here')).toBeNull();
      getComplaints.mockResolvedValue(page([filed()]));
      await act(async () => {
        fireEvent.press(screen.getByText('Try again'));
      });
      expect(await screen.findByText('What happened?')).toBeTruthy();
    });

    it('not in the list: an empty page with a way back to it', async () => {
      getComplaints.mockResolvedValue(page([filed()]));
      show('c-gone');

      expect(
        await screen.findByText('This complaint is no longer here'),
      ).toBeTruthy();
      fireEvent.press(screen.getByText('See all complaints'));
      expect(navigation.navigate).toHaveBeenCalledWith(MainScreens.Complaints);
    });

    it('one pushed past the pages that were read stays, with its text and what was typed', async () => {
      await showWith(complaint());
      fireEvent.changeText(field(), 'Half a sentence');

      getComplaints.mockResolvedValue(page([complaint({ id: 'c-newer' })]));
      await readAgain();

      expect(getComplaints).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Courier arrived 40 minutes late.')).toBeTruthy();
      expect(field().props.value).toBe('Half a sentence');
      expect(screen.queryByText('This complaint is no longer here')).toBeNull();
    });
  });

  describe('the reply (AC-16)', () => {
    it('is a field and one button, and says nothing is decided before it', async () => {
      await showWith(complaint());

      expect(
        screen.getByText(
          'Nothing is decided before you reply, and there is no deadline.',
        ),
      ).toBeTruthy();
      expect(field().props.maxLength).toBe(1000);
      expect(field().props.multiline).toBe(true);
      expect(screen.getAllByRole('button')).toHaveLength(2); // Back and Send.
    });

    it('counts the characters left only near the end', async () => {
      await showWith(complaint());
      fireEvent.changeText(field(), 'a'.repeat(100));
      expect(screen.queryByText(/characters left/)).toBeNull();

      fireEvent.changeText(field(), 'a'.repeat(900));
      expect(screen.getByText('100 characters left')).toBeTruthy();
    });

    it.each([
      ['the rider filed it', filed({ status: 'AWAITING_REPLY' })],
      ['its words were erased', complaint({ textErasedAt: '2026-12-01' })],
      ['it is open', complaint({ status: 'OPEN' })],
    ])('there is no field when %s', async (_name, one) => {
      await showWith(one);

      expect(screen.queryByTestId('complaint-reply-c-1')).toBeNull();
      expect(screen.queryByText('Send reply')).toBeNull();
    });

    it('asks nothing while the field is empty', async () => {
      await showWith(complaint());
      fireEvent.press(sendButton());
      fireEvent.changeText(field(), '   ');
      fireEvent.press(sendButton());

      expect(dialogSpy).not.toHaveBeenCalled();
    });

    it('goes only after the dialog, trimmed', async () => {
      replyToComplaint.mockReturnValue(new Promise(() => {}));
      await showWith(complaint());
      fireEvent.changeText(field(), '   Heavy rain.   ');
      fireEvent.press(sendButton());

      expect(question().title).toBe('Send your reply?');
      expect(question().body).toBe(
        require('@app/localization/en/translations').default
          .complaint_reply_confirm_body,
      );
      expect(replyToComplaint).not.toHaveBeenCalled();
      await sayYes();
      expect(replyToComplaint.mock.calls).toEqual([['c-1', 'Heavy rain.']]);
    });

    it('sends nothing when the rider cancels', async () => {
      await showWith(complaint());
      fireEvent.changeText(field(), 'Heavy rain.');
      fireEvent.press(sendButton());

      const cancel = question().buttons!.find(b => b.tone === 'cancel')!;
      expect(cancel.text).toBe('Cancel');
      act(() => cancel.onPress?.());
      expect(replyToComplaint).not.toHaveBeenCalled();
      expect(field().props.value).toBe('Heavy rain.');
    });

    it('goes once: the button and the field are off while it is on its way', async () => {
      replyToComplaint.mockReturnValue(new Promise(() => {}));
      await showWith(complaint());
      await write('Heavy rain.');
      await waitFor(() => expect(field().props.editable).toBe(false));

      dialogSpy.mockClear();
      fireEvent.press(screen.getByLabelText('Send reply'));
      expect(dialogSpy).not.toHaveBeenCalled();
      expect(replyToComplaint).toHaveBeenCalledTimes(1);
    });

    it('not sent: a red box over what was typed, which stays', async () => {
      replyToComplaint.mockRejectedValue(new AxiosError('Network Error'));
      await showWith(complaint());
      await write('Heavy rain.');

      expect(await screen.findByTestId('form-failure')).toBeTruthy();
      expect(
        screen.getByText('No connection. Try again when you have signal.'),
      ).toBeTruthy();
      expect(field().props.value).toBe('Heavy rain.');
      // Over it.
      expect(
        screen
          .getAllByTestId(/^(form-failure|complaint-reply-c-1)$/)
          .filter(node => typeof node.type === 'string')
          .map(node => node.props.testID),
      ).toEqual(['form-failure', 'complaint-reply-c-1']);
    });

    it('the box goes with the next try', async () => {
      replyToComplaint.mockRejectedValueOnce(new AxiosError('Network Error'));
      replyToComplaint.mockReturnValue(new Promise(() => {}));
      await showWith(complaint());
      await write('Heavy rain.');
      await screen.findByTestId('form-failure');

      dialogSpy.mockClear();
      fireEvent.press(sendButton());
      await sayYes();
      expect(screen.queryByTestId('form-failure')).toBeNull();
    });

    it('not sent after the rider left: the dialog says it', async () => {
      let fail: (error: unknown) => void = () => {};
      replyToComplaint.mockReturnValue(
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
      );
      const view = await showWith(complaint());
      await write('Heavy rain.');
      dialogSpy.mockClear();
      view.unmount();

      await act(async () => fail(new AxiosError('Network Error')));

      expect(dialogSpy.mock.calls).toEqual([
        [
          {
            title: 'Not sent',
            body: 'No connection. Try again when you have signal.',
          },
        ],
      ]);
    });

    it('sent: the page shows the reply and a green box says it went', async () => {
      const answered = complaint({
        status: 'OPEN',
        riderReply: 'Heavy rain.',
        repliedAt: '2026-11-20T12:00:00.000Z',
      });
      replyToComplaint.mockResolvedValue(answered);
      await showWith(complaint());
      getComplaints.mockResolvedValue(page([answered]));
      await write('Heavy rain.');

      expect(await screen.findByTestId('reply-sent')).toBeTruthy();
      expect(screen.getByText('Reply sent')).toBeTruthy();
      expect(screen.getByText('Heavy rain.')).toBeTruthy();
      expect(screen.queryByTestId('complaint-reply-c-1')).toBeNull();
    });

    it('sent for one pushed past the pages read: the page shows the reply and the field goes', async () => {
      replyToComplaint.mockResolvedValue(
        complaint({
          status: 'OPEN',
          riderReply: 'Heavy rain.',
          repliedAt: '2026-11-20T12:00:00.000Z',
        }),
      );
      await showWith(complaint());
      getComplaints.mockResolvedValue(page([complaint({ id: 'c-newer' })]));
      await readAgain();
      await write('Heavy rain.');

      expect(await screen.findByTestId('reply-sent')).toBeTruthy();
      expect(screen.queryByTestId('complaint-reply-c-1')).toBeNull();
      expect(screen.getByText('Heavy rain.')).toBeTruthy();
      expect(screen.getByText('With the co-op')).toBeTruthy();
    });

    it.each([
      {
        name: 'with no answer (no signal)',
        error: new AxiosError('Network Error'),
        open: true,
      },
      { name: 'refused by the server', error: refused(409), open: false },
    ])('$name, while the list is still being read', async ({ error, open }) => {
      replyToComplaint.mockRejectedValue(error);
      await showWith(complaint());
      let readDone: (value: unknown) => void = () => {};
      getComplaints.mockReturnValue(
        new Promise(resolve => {
          readDone = resolve;
        }),
      );
      await write('Heavy rain.');
      await screen.findByTestId('form-failure');
      await act(async () => {});

      expect(getComplaints).toHaveBeenCalledTimes(2);
      expect(field().props.editable).toBe(open);
      expect(
        !!screen.getByLabelText('Send reply').props.accessibilityState
          ?.disabled,
      ).toBe(!open);

      await act(async () => readDone(page([complaint()])));
      await waitFor(() => expect(field().props.editable).toBe(true));
    });

    it('409 because the co-op closed it: the box stays when the field has gone', async () => {
      replyToComplaint.mockRejectedValue(refused(409));
      await showWith(complaint());
      getComplaints.mockResolvedValue(
        page([
          complaint({
            status: 'DECIDED',
            finding: 'UNCLEAR',
            decidedAt: '2026-11-21T16:00:00.000Z',
          }),
        ]),
      );
      await write('Too late.');

      expect(await screen.findByText('Unclear')).toBeTruthy();
      expect(screen.queryByTestId('complaint-reply-c-1')).toBeNull();
      expect(screen.getByTestId('form-failure')).toBeTruthy();
      expect(
        screen.getByText(
          'This complaint already has a reply, or the co-op has closed it.',
        ),
      ).toBeTruthy();
    });

    it("409 that only follows the rider's own stored reply says nothing", async () => {
      let fail: (error: unknown) => void = () => {};
      replyToComplaint.mockReturnValue(
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
      );
      await showWith(complaint());
      await write('Heavy rain.');
      getComplaints.mockResolvedValue(
        page([complaint({ status: 'OPEN', riderReply: 'Heavy rain.' })]),
      );
      await readAgain();

      await act(async () => fail(refused(409)));

      expect(await screen.findByText('Heavy rain.')).toBeTruthy();
      expect(screen.queryByTestId('form-failure')).toBeNull();
      expect(screen.queryByText('Not sent')).toBeNull();
    });
  });

  describe('Try again on a page that did not load', () => {
    it('two taps read once more, not twice', async () => {
      getComplaints.mockRejectedValueOnce(new Error('No signal'));
      getComplaints.mockReturnValue(new Promise(() => {}));
      show();
      const button = await screen.findByText('Try again');

      await act(async () => {
        fireEvent.press(button);
        fireEvent.press(button);
      });
      expect(getComplaints).toHaveBeenCalledTimes(2);
    });
  });
});
