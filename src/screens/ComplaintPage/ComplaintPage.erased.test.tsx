import React from 'react';
import { act, render } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import i18n from '@app/localization/i18n';
import { ComplaintPage } from './ComplaintPage';
import {
  useComplaintsInView,
  useReplyToComplaint,
} from '@app/hooks/useComplaints';
import { Complaint } from '@app/types/types';

jest.mock('@app/hooks/useComplaints', () => ({
  useComplaintsInView: jest.fn(),
  useReplyToComplaint: jest.fn(),
}));

jest.mock('@app/services/complaintNotice', () => ({
  clearComplaintNotice: jest.fn(),
}));

// Spec 0078 (AC-7), decisions 46.50 and 46.60, moved to the complaint's page by spec 0092 (AC-15): there, a complaint whose words the co-op
// erased says "(text erased)" / «(το κείμενο διαγράφηκε)» only where there surely were words: the complaint
// itself, a reply that has a reply date, the note of an upheld complaint, an old decision (only text) and
// the reason of a withdrawal. A "No fault" decision gets no erased line. The photo line is gone. The
// category, the finding and the dates stay. A complaint with no `textErasedAt` (an older server) shows its
// words and its photo line as before.

const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' } as const;
type Lang = keyof typeof ERASED;
const ERASED_AT = '2026-12-01T03:40:00.000Z';

const navigation: any = {
  goBack: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

// All dates in November, when Athens is UTC+2.
const aboutYou: Complaint = {
  id: 'about-1',
  role: 'ABOUT_YOU',
  delivery: {
    id: 'del-1',
    pickupName: 'Pizza Bistro',
    createdAt: '2024-11-20T10:00:00.000Z',
  },
  filedBy: 'RESTAURANT',
  about: 'RIDER',
  category: 'LATE',
  text: '',
  hasPhoto: false,
  status: 'DECIDED',
  createdAt: '2024-11-20T11:00:00.000Z',
  riderReply: null,
  repliedAt: '2024-11-20T12:00:00.000Z',
  replyEnteredForRider: false,
  finding: 'UPHELD',
  outcome: null,
  decidedAt: '2024-11-21T16:00:00.000Z',
  withdrawnReason: null,
  withdrawnAt: null,
  textErasedAt: ERASED_AT,
};

const filedByYou: Complaint = {
  ...aboutYou,
  id: 'filed-1',
  role: 'FILED_BY_YOU',
  filedBy: 'RIDER',
  about: 'RESTAURANT',
  category: 'LONG_WAIT',
  hasPhoto: true,
  repliedAt: null,
};

const showList = (list: Complaint[]) => {
  (useComplaintsInView as jest.Mock).mockReturnValue({
    data: { pages: [{ data: list }] },
    isLoading: false,
    isError: false,
    hasNextPage: false,
    refetch: jest.fn().mockResolvedValue(undefined),
    fetchNextPage: jest.fn(),
  });
};

const renderIn = async (lang: Lang, list: Complaint[]) => {
  showList(list);
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  list.forEach(({ id }) => {
    const view = render(
      <ComplaintPage
        navigation={navigation}
        route={{ params: { complaintId: id } } as any}
      />,
    );
    pages.set(id, view);
  });
};

// One page is rendered for each complaint of the list; each is read on its own.
const pages = new Map<string, ReturnType<typeof render>>();

// The words of every Text inside one card, top to bottom.
const textOf = (node: ReactTestInstance): string =>
  node.children
    .map(child => (typeof child === 'string' ? child : textOf(child)))
    .join('');
// The words of every Text under the header, top to bottom.
const cardTexts = (complaintId: string): string[] =>
  pages
    .get(complaintId)!
    .UNSAFE_root.findAll(node => (node.type as unknown) === 'Text')
    .map(textOf)
    .slice(1);
const erasedLines = (complaintId: string, lang: Lang) =>
  cardTexts(complaintId).filter(text => text === ERASED[lang]);

describe('Complaint page: erased words (spec 0078, AC-7, decision 46.60)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    pages.clear();
    (useReplyToComplaint as jest.Mock).mockReturnValue({
      mutate: jest.fn(),
      isPending: false,
    });
  });

  afterAll(async () => {
    await i18n.changeLanguage('el');
  });

  it('an upheld complaint about the rider with a reply: the complaint, the reply and the note read as erased; category, finding and dates stay', async () => {
    await renderIn('en', [aboutYou]);

    expect(cardTexts('about-1')).toEqual([
      'About you, from the restaurant',
      'Pizza Bistro, 20 Nov',
      'Made 20 Nov, 13:00',
      'What happened?',
      'Late',
      '(text erased)',
      'Your reply',
      '(text erased)',
      'Outcome',
      'Upheld',
      '(text erased)',
      'On 21 Nov, 18:00',
    ]);
  });

  it('a "No fault" decision gets no erased line for its note (decision 46.60)', async () => {
    await renderIn('en', [{ ...aboutYou, finding: 'NO_FAULT' }]);

    const texts = cardTexts('about-1');
    // The finding is followed straight by its date: no erased line between them.
    expect(texts.slice(-2)).toEqual(['No fault', 'On 21 Nov, 18:00']);
    // Only the complaint and the reply say erased.
    expect(erasedLines('about-1', 'en')).toHaveLength(2);
  });

  it('an old decision, made before findings (only text), reads as erased under "Outcome"', async () => {
    await renderIn('en', [{ ...aboutYou, finding: null }]);

    expect(cardTexts('about-1').slice(-3)).toEqual([
      'Outcome',
      '(text erased)',
      'On 21 Nov, 18:00',
    ]);
  });

  it('no reply date: no reply block and no erased line for it', async () => {
    await renderIn('en', [
      { ...aboutYou, repliedAt: null, finding: 'NO_FAULT' },
    ]);

    expect(cardTexts('about-1')).not.toContain('Your reply');
    expect(erasedLines('about-1', 'en')).toHaveLength(1);
  });

  it("the rider's own complaint: its words read as erased and the photo line is gone", async () => {
    await renderIn('en', [filedByYou]);

    const texts = cardTexts('filed-1');
    expect(texts).toContain('Long wait');
    expect(texts.slice(0, 6)).toEqual([
      'Your complaint about the restaurant',
      'Pizza Bistro, 20 Nov',
      'Made 20 Nov, 13:00',
      'What happened?',
      'Long wait',
      '(text erased)',
    ]);
    expect(texts).not.toContain('Photo attached');
  });

  it('a withdrawn complaint: the reason reads as erased, the date stays', async () => {
    await renderIn('en', [
      {
        ...filedByYou,
        status: 'WITHDRAWN',
        finding: null,
        decidedAt: null,
        withdrawnAt: '2024-11-22T08:00:00.000Z',
      },
    ]);

    expect(cardTexts('filed-1').slice(-4)).toEqual([
      'Withdrawn',
      'By the co-op.',
      '(text erased)',
      'On 22 Nov, 10:00',
    ]);
  });

  it('an erased complaint that was still marked as waiting for a reply shows no reply box', async () => {
    await renderIn('en', [
      {
        ...aboutYou,
        status: 'AWAITING_REPLY',
        repliedAt: null,
        finding: null,
        decidedAt: null,
      },
    ]);

    const view = pages.get('about-1')!;
    expect(view.queryByTestId('complaint-reply-about-1')).toBeNull();
    expect(view.queryByText('Send reply')).toBeNull();
  });

  it('in Greek the erased line reads «(το κείμενο διαγράφηκε)», never the English words', async () => {
    await renderIn('el', [aboutYou, { ...filedByYou, finding: 'NO_FAULT' }]);

    expect(erasedLines('about-1', 'el')).toHaveLength(3);
    // The rider's own complaint, decided "No fault": only the complaint itself says erased.
    expect(erasedLines('filed-1', 'el')).toHaveLength(1);
    expect(cardTexts('about-1')).toContain('Βάσιμη');
    expect(cardTexts('filed-1')).toContain('Χωρίς υπαιτιότητα');
    const all = [...cardTexts('about-1'), ...cardTexts('filed-1')];
    expect(all).not.toContain('Η φωτογραφία επισυνάφθηκε');
    expect(all).not.toContain(ERASED.en);
  });

  describe('a complaint whose words are kept', () => {
    const kept: Complaint = {
      ...filedByYou,
      text: 'Waited 25 minutes at the counter.',
      finding: 'NO_FAULT',
      outcome: 'The kitchen had a power cut.',
      textErasedAt: null,
    };

    it('shows its words, its note and its photo line as before', async () => {
      await renderIn('en', [kept]);

      const texts = cardTexts('filed-1');
      expect(texts).toContain('Waited 25 minutes at the counter.');
      expect(texts).toContain('Photo attached');
      expect(texts.slice(-3)).toEqual([
        'No fault',
        'The kitchen had a power cut.',
        'On 21 Nov, 18:00',
      ]);
      expect(pages.get('filed-1')!.queryByText(ERASED.en)).toBeNull();
    });

    it('an older server that sends no textErasedAt field shows them the same way', async () => {
      const older: Complaint = { ...kept };
      delete older.textErasedAt;
      await renderIn('en', [older]);

      expect(cardTexts('filed-1')).toContain(
        'Waited 25 minutes at the counter.',
      );
      expect(cardTexts('filed-1')).toContain('Photo attached');
      expect(pages.get('filed-1')!.queryByText(ERASED.en)).toBeNull();
    });
  });
});
