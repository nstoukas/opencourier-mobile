import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import i18n from '@app/localization/i18n';
import { HowItWorks } from './HowItWorks';
import {
  useHowItWorks,
  useReviewRequests,
  useSettingChanges,
  useWithdrawReviewRequest,
} from '@app/hooks/useReviewRequests';
import { markReviewsSeen, useReviewSeen } from '@app/services/reviewSeen';
import { ReviewRequest } from '@app/types/types';

// The hooks are stand ins; `isNewAnswer`, a plain rule, stays the real one.
jest.mock('@app/hooks/useReviewRequests', () => ({
  useHowItWorks: jest.fn(),
  useReviewRequests: jest.fn(),
  useSettingChanges: jest.fn(),
  useWithdrawReviewRequest: jest.fn(),
  isNewAnswer: jest.requireActual('@app/hooks/useReviewRequests').isNewAnswer,
}));
jest.mock('@app/services/reviewSeen');
jest.mock('@app/services/reviewNotice', () => ({
  clearReviewNotice: jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (cb: () => void) => cb(),
}));

// Spec 0078 (AC-7): on "How offers and pay work", a review request whose words the co-op erased says
// "(text erased)" / «(το κείμενο διαγράφηκε)» in place of the rider's note and of the answer. The outcome
// ("Changed and put right"), the amount and the dates stay. A request with no `textErasedAt` (an older
// server) shows its words as before.
// Spec 0089 (AC-19): every part is folded until its title is tapped.
const openParts = () =>
  [
    'how_offers',
    'how_pay',
    'how_person_decides',
    'how_app_records',
    'how_time_worked',
    'how_earnings_figures',
    'how_what_changed',
    'how_your_reviews',
  ].forEach(id => {
    const part = screen.queryByTestId(id);
    if (part && !part.props.accessibilityState.expanded) {
      fireEvent.press(part);
    }
  });

describe('HowItWorks: erased review requests (spec 0078, AC-7)', () => {
  const ERASED = { en: '(text erased)', el: '(το κείμενο διαγράφηκε)' };
  const navigation: any = { goBack: jest.fn(), navigate: jest.fn() };

  // November dates, when Athens is UTC+2.
  const answered: ReviewRequest = {
    id: 'rev-1',
    topic: 'PAY',
    note: '',
    status: 'ANSWERED',
    createdAt: '2024-11-18T10:00:00Z',
    dueAt: '2024-12-02T10:00:00Z',
    overdue: false,
    outcome: 'CHANGED',
    answer: '',
    answeredAt: '2024-11-19T10:00:00Z',
    withdrawnAt: null,
    textErasedAt: '2026-12-01T03:40:00.000Z',
    correctionCents: 150,
    correctionCurrency: 'EUR',
    delivery: {
      id: 'del-1',
      pickupName: 'Souvlaki House',
      createdAt: '2024-11-18T09:00:00Z',
    },
  };

  const show = (requests: ReviewRequest[]) =>
    (useReviewRequests as jest.Mock).mockReturnValue({
      data: { pages: [{ data: requests }] },
      isLoading: false,
      isError: false,
      isRefetching: false,
      hasNextPage: false,
      fetchNextPage: jest.fn(),
      refetch: jest.fn(),
    });

  const textOf = (node: ReactTestInstance): string =>
    node.children
      .map(child => (typeof child === 'string' ? child : textOf(child)))
      .join('');
  const requestTexts = (id: string): string[] =>
    screen
      .getByTestId(`review-${id}`)
      .findAll(node => (node.type as unknown) === 'Text')
      .map(textOf);

  beforeEach(() => {
    jest.clearAllMocks();
    (useHowItWorks as jest.Mock).mockReturnValue({
      data: {
        offers: [],
        pay: [],
        personDecides: [],
        appRecords: [],
        reviewAnswerDays: 14,
      },
      isLoading: false,
      isError: false,
      isRefetching: false,
      refetch: jest.fn(),
    });
    (useSettingChanges as jest.Mock).mockReturnValue({
      data: { pages: [{ data: [] }] },
      isLoading: false,
      isError: false,
      isRefetching: false,
      hasNextPage: false,
      fetchNextPage: jest.fn(),
      refetch: jest.fn(),
    });
    (useWithdrawReviewRequest as jest.Mock).mockReturnValue({
      confirmWithdraw: jest.fn(),
      isPending: false,
    });
    // Already seen, so no "New answer" mark joins the lines.
    (useReviewSeen as jest.Mock).mockReturnValue(['rev-1']);
    (markReviewsSeen as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(async () => {
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  it('the note and the answer read "(text erased)"; the outcome, the amount and the dates stay', () => {
    show([answered]);
    render(<HowItWorks navigation={navigation} {...({} as any)} />);
    openParts();

    const texts = requestTexts('rev-1');
    expect(texts).toEqual([
      'Pay, Souvlaki House',
      expect.stringMatching(/^Sent .*18.*12:00$/),
      '(text erased)',
      'Changed and put right',
      '(text erased)',
      '€1.50 added to your pay',
      expect.stringMatching(/^Answered .*19.*12:00$/),
    ]);
  });

  it('in Greek the lines read «(το κείμενο διαγράφηκε)», and the outcome stays', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    show([answered]);
    render(<HowItWorks navigation={navigation} {...({} as any)} />);
    openParts();

    const texts = requestTexts('rev-1');
    expect(texts.filter(text => text === ERASED.el)).toHaveLength(2);
    expect(texts).toContain('Άλλαξε και διορθώθηκε');
    expect(texts.some(text => /1[.,]50/.test(text))).toBe(true);
    expect(texts).not.toContain(ERASED.en);
  });

  it('a withdrawn erased request says erased for the note only (it has no answer)', () => {
    show([{ ...answered, id: 'rev-w', status: 'WITHDRAWN', outcome: null }]);
    render(<HowItWorks navigation={navigation} {...({} as any)} />);
    openParts();

    expect(
      requestTexts('rev-w').filter(text => text === ERASED.en),
    ).toHaveLength(1);
  });

  it('a request whose words are kept shows its note and the answer as before', () => {
    show([
      {
        ...answered,
        note: 'The waiting pay is missing.',
        answer: 'Added the 8 minutes you waited.',
        textErasedAt: null,
      },
    ]);
    render(<HowItWorks navigation={navigation} {...({} as any)} />);
    openParts();

    expect(screen.getByText('The waiting pay is missing.')).toBeTruthy();
    expect(screen.getByText('Added the 8 minutes you waited.')).toBeTruthy();
    expect(screen.queryByText(ERASED.en)).toBeNull();
  });

  it('an older server that sends no textErasedAt field shows the words as before', () => {
    const older: ReviewRequest = {
      ...answered,
      note: 'The waiting pay is missing.',
      answer: 'Added the 8 minutes you waited.',
    };
    delete older.textErasedAt;
    show([older]);
    render(<HowItWorks navigation={navigation} {...({} as any)} />);
    openParts();

    expect(screen.getByText('The waiting pay is missing.')).toBeTruthy();
    expect(screen.getByText('Added the 8 minutes you waited.')).toBeTruthy();
    expect(screen.queryByText(ERASED.en)).toBeNull();
  });

  it('an answer with no words that was never erased leaves no line (nothing to say was erased)', () => {
    show([
      {
        ...answered,
        note: 'Please look again.',
        answer: null,
        textErasedAt: null,
      },
    ]);
    render(<HowItWorks navigation={navigation} {...({} as any)} />);
    openParts();

    expect(screen.queryByText(ERASED.en)).toBeNull();
    expect(requestTexts('rev-1')).not.toContain('');
  });
});
