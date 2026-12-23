import React from 'react';
import { ActivityIndicator, RefreshControl } from 'react-native';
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
import { clearComplaintNotice } from '@app/services/complaintNotice';
import { MainScreens } from '@app/navigation/main/types';
import { Complaint } from '@app/types/types';
import * as complaintHooks from '@app/hooks/useComplaints';
import { Complaints } from './Complaints';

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

// Spec 0052 (AC-4, AC-7), and spec 0092 (AC-14, AC-17): the list of complaints. What a complaint says is on its page
// (ComplaintPage).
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
  status: 'OPEN',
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

const page = (data: Complaint[], nextPage: number | null = null) => ({
  data,
  pagination: { currentPage: 1, nextPage },
});

describe('Complaints screen: the list (spec 0092, AC-14)', () => {
  const getComplaints = services.complaintService.getComplaints as jest.Mock;
  let queryClient: QueryClient;
  let focus: () => void;
  const navigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
    addListener: jest.fn((_event: string, listener: () => void) => {
      focus = listener;
      return jest.fn();
    }),
  };

  const show = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <Complaints navigation={navigation} route={{} as any} />
      </QueryClientProvider>,
    );
  // The box and the rows, as they stand from the top.
  const order = () =>
    screen
      .getAllByTestId(/^(complaints-old|complaint-c-)/)
      .filter(node => typeof node.type === 'string')
      .map(node => node.props.testID);
  // The rows in the order they stand.
  const rows = () =>
    screen
      .getAllByTestId(/^complaint-c-/)
      .filter(node => typeof node.type === 'string')
      .map(node => node.props.testID);

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
  });

  afterEach(async () => {
    cleanup();
    queryClient.clear();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it('has a Back button that goes back to More (spec 0088, AC-10)', () => {
    getComplaints.mockResolvedValue(page([]));
    show();

    fireEvent.press(screen.getByLabelText('Back'));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('each time it comes into view it reads the list again and takes the notice away (AC-17)', async () => {
    getComplaints.mockResolvedValue(page([complaint()]));
    show();
    await screen.findByTestId('complaint-c-1');
    expect(getComplaints).toHaveBeenCalledTimes(1);

    await act(async () => focus());

    expect(clearComplaintNotice).toHaveBeenCalledTimes(1);
    expect(getComplaints).toHaveBeenCalledTimes(2);
  });

  it('pull to refresh reads it again', async () => {
    getComplaints.mockResolvedValue(page([complaint()]));
    show();
    await screen.findByTestId('complaint-c-1');

    await act(async () => {
      screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
    });
    expect(getComplaints).toHaveBeenCalledTimes(2);
  });

  it('a row for each, with who, the job and the state in words', async () => {
    getComplaints.mockResolvedValue(
      page([
        complaint({ id: 'c-1', status: 'AWAITING_REPLY' }),
        complaint({ id: 'c-2', role: 'FILED_BY_YOU', about: 'CUSTOMER' }),
        complaint({ id: 'c-3', status: 'DECIDED', finding: 'UPHELD' }),
        complaint({ id: 'c-4', status: 'WITHDRAWN' }),
      ]),
    );
    show();

    await screen.findByTestId('complaint-c-1');
    expect(screen.getByText('Needs your reply')).toBeTruthy();
    expect(screen.getByText('With the co-op')).toBeTruthy();
    expect(screen.getByText('Outcome')).toBeTruthy();
    expect(screen.getByText('Withdrawn')).toBeTruthy();
    expect(screen.getByText('Your complaint about the customer')).toBeTruthy();
    expect(screen.getAllByText('Pizza Bistro, 20 Nov')).toHaveLength(4);
    // The words, the finding and the reply are on the page.
    expect(screen.queryByText('Courier arrived 40 minutes late.')).toBeNull();
    expect(screen.queryByText('Upheld')).toBeNull();
    expect(screen.queryByText('Send reply')).toBeNull();
  });

  it('those that need a reply stand first, the rest as sent', async () => {
    getComplaints.mockResolvedValue(
      page([
        complaint({ id: 'c-new', status: 'DECIDED' }),
        complaint({ id: 'c-mid' }),
        complaint({ id: 'c-reply', status: 'AWAITING_REPLY' }),
        complaint({ id: 'c-old', status: 'WITHDRAWN' }),
      ]),
    );
    show();

    await screen.findByTestId('complaint-c-new');
    expect(rows()).toEqual([
      'complaint-c-reply',
      'complaint-c-new',
      'complaint-c-mid',
      'complaint-c-old',
    ]);
  });

  it('a row opens that complaint', async () => {
    getComplaints.mockResolvedValue(
      page([complaint({ id: 'c-1' }), complaint({ id: 'c-2' })]),
    );
    show();

    fireEvent.press(await screen.findByTestId('complaint-c-2'));
    expect(navigation.navigate).toHaveBeenCalledWith(
      MainScreens.ComplaintPage,
      { complaintId: 'c-2' },
    );
  });

  it('one that needs a reply, brought by Show older, stands first', async () => {
    getComplaints.mockImplementation((n: number) =>
      Promise.resolve(
        n === 1
          ? page([complaint({ id: 'c-1' })], 2)
          : page([complaint({ id: 'c-2', status: 'AWAITING_REPLY' })]),
      ),
    );
    show();
    await screen.findByTestId('complaint-c-1');

    fireEvent.press(screen.getByText('Show older'));
    await screen.findByTestId('complaint-c-2');

    expect(getComplaints).toHaveBeenLastCalledWith(2);
    expect(rows()).toEqual(['complaint-c-2', 'complaint-c-1']);
    expect(screen.queryByText('Show older')).toBeNull();
  });

  it('older ones that did not load are said by their button, under the rows', async () => {
    getComplaints.mockImplementation((n: number) =>
      n === 1
        ? Promise.resolve(page([complaint()], 2))
        : Promise.reject(new Error('No signal')),
    );
    show();
    await screen.findByTestId('complaint-c-1');

    fireEvent.press(screen.getByText('Show older'));
    await screen.findByTestId('complaints-old');

    expect(screen.getByTestId('complaint-c-1')).toBeTruthy();
    expect(screen.getByText('Show older')).toBeTruthy();
    expect(order()).toEqual(['complaint-c-1', 'complaints-old']);
    // Beside the button that tries again.
    expect(screen.getByText('Try again.')).toBeTruthy();
  });

  it('a read that fails keeps the rows, and says so over them', async () => {
    getComplaints
      .mockResolvedValueOnce(page([complaint()]))
      .mockRejectedValue(new Error('No signal'));
    show();
    await screen.findByTestId('complaint-c-1');

    await act(async () => focus());
    await screen.findByTestId('complaints-old');

    expect(order()).toEqual(['complaints-old', 'complaint-c-1']);
    // No button there, only the pull: no words that ask for one.
    expect(screen.queryByText('Try again.')).toBeNull();
  });

  it('loading: grey blocks', () => {
    getComplaints.mockReturnValue(new Promise(() => {}));
    show();

    expect(screen.getByTestId('loading-blocks')).toBeTruthy();
    expect(screen.queryByText('No complaints')).toBeNull();
    expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
  });

  it('none: the empty page', async () => {
    getComplaints.mockResolvedValue(page([]));
    show();

    expect(await screen.findByText('No complaints')).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:complaint_none_body')),
    ).toBeTruthy();
  });

  it.each(['en', 'el'])(
    'did not load, in %s: says so, with Try again, and never "No complaints"',
    async language => {
      await act(async () => {
        await i18n.changeLanguage(language);
      });
      const title = i18n.t('translations:complaint_list_failed');
      getComplaints.mockRejectedValue(new Error('No signal'));
      show();

      await screen.findByTestId('complaints-failed');
      expect(screen.getByText(title)).toBeTruthy();
      // The words themselves: a missing key would draw its own name, and match itself.
      expect(title).not.toContain('complaint_list_failed');
      expect(screen.queryByTestId('complaints-none')).toBeNull();

      getComplaints.mockResolvedValue(page([complaint()]));
      await act(async () => {
        fireEvent.press(
          screen.getByText(i18n.t('translations:removal_try_again')),
        );
      });
      expect(await screen.findByTestId('complaint-c-1')).toBeTruthy();
    },
  );

  it('two taps on Try again read once more, not twice', async () => {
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
