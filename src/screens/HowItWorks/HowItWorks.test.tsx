import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import {
  render,
  screen,
  fireEvent,
  act,
  within,
  cleanup,
} from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { HowItWorks } from './HowItWorks';
import {
  useHowItWorks,
  useReviewRequests,
  useSettingChanges,
  useWithdrawReviewRequest,
} from '@app/hooks/useReviewRequests';
import { markReviewsSeen, useReviewSeen } from '@app/services/reviewSeen';
import { clearReviewNotice } from '@app/services/reviewNotice';
import { color } from '@app/styles/theme';
import { MainScreens } from '@app/navigation/main/types';
import { ReviewRequest, SettingChangeLine } from '@app/types/types';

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

// Mock useFocusEffect to capture the cleanup (blur) function
let focusEffectCleanup: (() => void) | undefined;
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useFocusEffect: (cb: () => (() => void) | void) => {
      const cleanup = cb();
      if (typeof cleanup === 'function') {
        focusEffectCleanup = cleanup;
      }
    },
  };
});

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

describe('HowItWorks screen (spec 0038, AC-7, AC-8, AC-9, AC-11, AC-13)', () => {
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  const defaultProps: any = {
    navigation: mockNavigation,
  };

  const mockConfirmWithdraw = jest.fn();
  const mockRefetchHow = jest.fn();
  const mockRefetchRequests = jest.fn();
  const mockRefetchChanges = jest.fn();
  const mockFetchNextRequests = jest.fn();
  const mockFetchNextChanges = jest.fn();

  const sampleHowItWorks = {
    offers: [
      'Each order is offered to the nearest free rider who is Online.',
      'A rider already on a job gets no second offer.',
    ],
    pay: [
      'Base fee is €2.00 plus €0.50 per km.',
      'Waiting pay begins after 5 minutes at €0.15/min.',
    ],
    personDecides: [
      'Removals, reassignments and review answers are decided by a person.',
    ],
    appRecords: [
      'A position only while Online or on a job, erased when you go Offline.',
    ],
    reviewAnswerDays: 14,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    focusEffectCleanup = undefined;

    (useHowItWorks as jest.Mock).mockReturnValue({
      data: sampleHowItWorks,
      isLoading: false,
      isError: false,
      isRefetching: false,
      refetch: mockRefetchHow,
    });

    (useReviewRequests as jest.Mock).mockReturnValue({
      data: { pages: [{ data: [] }] },
      isLoading: false,
      isError: false,
      isRefetching: false,
      hasNextPage: false,
      fetchNextPage: mockFetchNextRequests,
      refetch: mockRefetchRequests,
    });

    (useSettingChanges as jest.Mock).mockReturnValue({
      data: { pages: [{ data: [] }] },
      isLoading: false,
      isError: false,
      isRefetching: false,
      hasNextPage: false,
      fetchNextPage: mockFetchNextChanges,
      refetch: mockRefetchChanges,
    });

    (useWithdrawReviewRequest as jest.Mock).mockReturnValue({
      confirmWithdraw: mockConfirmWithdraw,
      isPending: false,
    });

    (useReviewSeen as jest.Mock).mockReturnValue([]);
    (markReviewsSeen as jest.Mock).mockResolvedValue(undefined);
  });

  describe('Server explanation sections (AC-11)', () => {
    it('renders the 4 server sections verbatim from howItWorks data', () => {
      render(<HowItWorks {...defaultProps} />);
      openParts();

      // Section titles
      expect(screen.getByText(i18n.t('translations:how_offers'))).toBeTruthy();
      expect(screen.getByText(i18n.t('translations:how_pay'))).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:how_person_decides')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:how_app_records')),
      ).toBeTruthy();

      // Sentences from the server
      expect(
        screen.getByText(
          'Each order is offered to the nearest free rider who is Online.',
        ),
      ).toBeTruthy();
      expect(
        screen.getByText('Base fee is €2.00 plus €0.50 per km.'),
      ).toBeTruthy();
      expect(
        screen.getByText(
          'Removals, reassignments and review answers are decided by a person.',
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(
          'A position only while Online or on a job, erased when you go Offline.',
        ),
      ).toBeTruthy();

      // Ask review explanation mentions reviewAnswerDays
      expect(
        screen.getByText(
          i18n.t('translations:how_ask_review_body', { days: 14 }),
        ),
      ).toBeTruthy();
    });

    it('shows no time worked card and no spinner when howItWorks answer has no timeWorked field (older server) (AC-13)', () => {
      const olderServerData = {
        ...sampleHowItWorks,
      };
      delete (olderServerData as any).timeWorked;

      (useHowItWorks as jest.Mock).mockReturnValue({
        data: olderServerData,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      // Section title must not be present, and no spinner
      expect(
        screen.queryByText(i18n.t('translations:how_time_worked')),
      ).toBeNull();
    });

    it('shows one spinner and no part of the sentences while they load (spec 0089, AC-19)', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: undefined,
        isLoading: true,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);

      expect(screen.UNSAFE_getAllByType(ActivityIndicator)).toHaveLength(1);
      expect(screen.queryByTestId('how_time_worked')).toBeNull();
      expect(screen.queryByTestId('how_offers')).toBeNull();
    });

    it('renders the "How your time worked is counted" section from howItWorks.timeWorked (spec 0040, AC-13)', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: {
          ...sampleHowItWorks,
          timeWorked: [
            'Breaks under 30 minutes count as part of the same shift.',
            'Admins can see your time worked on your page to answer questions and reviews.',
            'No one ranks or compares riders by time worked.',
          ],
        },
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      // Section title
      expect(
        screen.getByText(i18n.t('translations:how_time_worked')),
      ).toBeTruthy();

      // Content lines
      expect(
        screen.getByText(
          'Breaks under 30 minutes count as part of the same shift.',
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(
          'Admins can see your time worked on your page to answer questions and reviews.',
        ),
      ).toBeTruthy();
      expect(
        screen.getByText('No one ranks or compares riders by time worked.'),
      ).toBeTruthy();
    });

    it('pressing "Ask for a review" button navigates to RequestReview with empty params', () => {
      render(<HowItWorks {...defaultProps} />);
      openParts();

      // The card header and the button both say "Ask for a review"
      const askElements = screen.getAllByText(
        i18n.t('translations:review_ask'),
      );
      const askButton = askElements[askElements.length - 1];
      fireEvent.press(askButton);

      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {},
      );
    });

    it('shows "may be out of date" line when howItWorks has data but isError is true', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: sampleHowItWorks,
        isLoading: false,
        isError: true,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(i18n.t('translations:how_maybe_stale')),
      ).toBeTruthy();
    });

    it('hides "may be out of date" line when isError is false', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: sampleHowItWorks,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.queryByText(i18n.t('translations:how_maybe_stale')),
      ).toBeNull();
    });
  });

  describe('Review requests list (AC-7, AC-8, AC-9)', () => {
    it('renders OPEN request with due date and Withdraw button', () => {
      const openRequest: ReviewRequest = {
        id: 'rev-open',
        topic: 'PAY',
        note: 'Where is my wait fee?',
        status: 'OPEN',
        createdAt: '2026-11-19T08:00:00Z',
        dueAt: '2026-12-03T08:00:00Z',
        overdue: false,
        outcome: null,
        answer: null,
        answeredAt: null,
        withdrawnAt: null,
        correctionCents: null,
        correctionCurrency: null,
        delivery: {
          id: 'del-1',
          pickupName: 'Pizza Bistro',
          createdAt: '2026-11-19T07:30:00Z',
        },
      };

      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [openRequest] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(screen.getByText('Pay, Pizza Bistro')).toBeTruthy();
      expect(screen.getByText('Where is my wait fee?')).toBeTruthy();
      expect(
        screen.getByText(
          new RegExp(i18n.t('translations:review_due', { when: '.*' })),
        ),
      ).toBeTruthy();

      // Withdraw button calls confirmWithdraw
      const withdrawButton = screen.getByText(
        i18n.t('translations:review_withdraw'),
      );
      fireEvent.press(withdrawButton);
      expect(mockConfirmWithdraw).toHaveBeenCalledWith('rev-open');
    });

    it('renders OPEN request with Overdue flag when overdue: true', () => {
      const overdueRequest: ReviewRequest = {
        id: 'rev-overdue',
        topic: 'OFFER',
        note: 'Missed offer question',
        status: 'OPEN',
        createdAt: '2026-11-01T08:00:00Z',
        dueAt: '2026-11-15T08:00:00Z',
        overdue: true,
        outcome: null,
        answer: null,
        answeredAt: null,
        withdrawnAt: null,
        correctionCents: null,
        correctionCurrency: null,
        delivery: null, // general request
      };

      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [overdueRequest] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(`An offer, ${i18n.t('translations:review_general')}`),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:review_overdue')),
      ).toBeTruthy();
    });

    it('renders ANSWERED request with outcome CHANGED and correction in correctionCurrency (never assumed EUR)', () => {
      const answeredRequest: ReviewRequest = {
        id: 'rev-answered-usd',
        topic: 'PAY',
        note: 'Please correct payment in dollars',
        status: 'ANSWERED',
        createdAt: '2026-11-18T10:00:00Z',
        dueAt: '2026-12-02T10:00:00Z',
        overdue: false,
        outcome: 'CHANGED',
        answer: 'We adjusted your pay by $2.50.',
        answeredAt: '2026-11-19T10:00:00Z',
        withdrawnAt: null,
        correctionCents: 250,
        correctionCurrency: 'USD',
        delivery: {
          id: 'del-usd',
          pickupName: 'American Diner',
          createdAt: '2026-11-18T09:00:00Z',
        },
      };

      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [answeredRequest] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(i18n.t('translations:review_outcome_changed')),
      ).toBeTruthy();
      expect(screen.getByText('We adjusted your pay by $2.50.')).toBeTruthy();

      // Formatted in USD (US$2.50), NEVER assumed EUR (€2.50)
      expect(
        screen.getByText(
          i18n.t('translations:review_correction', { amount: 'US$2.50' }),
        ),
      ).toBeTruthy();
      expect(
        screen.queryByText(
          i18n.t('translations:review_correction', { amount: '€2.50' }),
        ),
      ).toBeNull();
    });

    it('shows no correction line when an answered request has correctionCents undefined', () => {
      const answeredWithoutCorrection: ReviewRequest = {
        id: 'rev-no-corr',
        topic: 'PAY',
        note: 'Check pay amount',
        status: 'ANSWERED',
        createdAt: '2026-11-18T10:00:00Z',
        dueAt: '2026-12-02T10:00:00Z',
        overdue: false,
        outcome: 'STANDS',
        answer: 'Decision stands, pay was calculated accurately.',
        answeredAt: '2026-11-19T09:00:00Z',
        withdrawnAt: null,
        correctionCents: undefined as any,
        correctionCurrency: null,
        delivery: null,
      };

      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [answeredWithoutCorrection] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(i18n.t('translations:review_outcome_stands')),
      ).toBeTruthy();
      expect(
        screen.getByText('Decision stands, pay was calculated accurately.'),
      ).toBeTruthy();
      expect(
        screen.queryByText(new RegExp('added to your pay', 'i')),
      ).toBeNull();
    });

    it('renders WITHDRAWN request with Withdrawn status label', () => {
      const withdrawnRequest: ReviewRequest = {
        id: 'rev-withdrawn',
        topic: 'OTHER',
        note: 'Withdrawn note',
        status: 'WITHDRAWN',
        createdAt: '2026-11-18T10:00:00Z',
        dueAt: '2026-12-02T10:00:00Z',
        overdue: false,
        outcome: null,
        answer: null,
        answeredAt: null,
        withdrawnAt: '2026-11-18T11:00:00Z',
        correctionCents: null,
        correctionCurrency: null,
        delivery: null,
      };

      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [withdrawnRequest] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(i18n.t('translations:review_withdrawn')),
      ).toBeTruthy();
    });

    it('clears answer notice when the screen is focused (opened)', () => {
      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(clearReviewNotice).toHaveBeenCalledTimes(1);
    });

    it('shows "New answer" mark when answered request is not in seen, and marks seen on blur (leaving page)', () => {
      const answeredRequest: ReviewRequest = {
        id: 'rev-unseen',
        topic: 'PAY',
        note: 'Check pay',
        status: 'ANSWERED',
        createdAt: '2026-11-18T10:00:00Z',
        dueAt: '2026-12-02T10:00:00Z',
        overdue: false,
        outcome: 'STANDS',
        answer: 'The pay calculation was correct.',
        answeredAt: '2026-11-19T09:00:00Z',
        withdrawnAt: null,
        correctionCents: null,
        correctionCurrency: null,
        delivery: null,
      };

      // Not in seen list
      (useReviewSeen as jest.Mock).mockReturnValue([]);
      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [answeredRequest] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      // Shows "New" badge
      expect(
        screen.getByText(i18n.t('translations:review_new_answer')),
      ).toBeTruthy();

      // Leaving the screen triggers focus effect cleanup
      expect(focusEffectCleanup).toBeDefined();
      act(() => {
        focusEffectCleanup!();
      });

      expect(markReviewsSeen).toHaveBeenCalledWith(['rev-unseen']);
    });

    it('hides "New answer" mark when answered request is already in seen', () => {
      const answeredRequest: ReviewRequest = {
        id: 'rev-already-seen',
        topic: 'PAY',
        note: 'Check pay',
        status: 'ANSWERED',
        createdAt: '2026-11-18T10:00:00Z',
        dueAt: '2026-12-02T10:00:00Z',
        overdue: false,
        outcome: 'STANDS',
        answer: 'Decision stands.',
        answeredAt: '2026-11-19T09:00:00Z',
        withdrawnAt: null,
        correctionCents: null,
        correctionCurrency: null,
        delivery: null,
      };

      // Already seen
      (useReviewSeen as jest.Mock).mockReturnValue(['rev-already-seen']);
      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [answeredRequest] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.queryByText(i18n.t('translations:review_new_answer')),
      ).toBeNull();
    });

    it('shows "Show older" button when hasNextPage is true and calls fetchNextPage on press', () => {
      (useReviewRequests as jest.Mock).mockReturnValue({
        data: {
          pages: [
            {
              data: [
                {
                  id: 'rev-1',
                  topic: 'PAY',
                  note: 'Request 1',
                  status: 'OPEN',
                  createdAt: '2026-11-19T00:00:00Z',
                  dueAt: '2026-12-03T00:00:00Z',
                  overdue: false,
                  outcome: null,
                  answer: null,
                  answeredAt: null,
                  withdrawnAt: null,
                  correctionCents: null,
                  correctionCurrency: null,
                  delivery: null,
                },
              ],
            },
          ],
        },
        hasNextPage: true,
        fetchNextPage: mockFetchNextRequests,
        refetch: mockRefetchRequests,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      const showOlderButtons = screen.getAllByText(
        i18n.t('translations:show_older'),
      );
      fireEvent.press(showOlderButtons[0]);

      expect(mockFetchNextRequests).toHaveBeenCalledTimes(1);
    });
  });

  describe('What changed section (AC-13)', () => {
    it('renders change lines credited to "a representative"', () => {
      const sampleChanges: SettingChangeLine[] = [
        {
          at: '2026-11-18T14:30:00Z',
          label: 'Base fee',
          oldText: '€1.80',
          newText: '€2.00',
        },
      ];

      (useSettingChanges as jest.Mock).mockReturnValue({
        data: { pages: [{ data: sampleChanges }] },
        hasNextPage: false,
        refetch: mockRefetchChanges,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(i18n.t('translations:how_what_changed')),
      ).toBeTruthy();
      expect(screen.getByText('Base fee')).toBeTruthy();
      expect(
        screen.getByText(
          i18n.t('translations:how_change_line', {
            from: '€1.80',
            to: '€2.00',
          }),
        ),
      ).toBeTruthy();

      // Credited to "a representative"
      expect(screen.getByText(new RegExp('by a representative'))).toBeTruthy();
    });

    it('renders "No changes recorded yet" when change list is empty and not loading', () => {
      (useSettingChanges as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [] }] },
        isLoading: false,
        isError: false,
        hasNextPage: false,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(i18n.t('translations:how_no_changes')),
      ).toBeTruthy();
    });
  });

  describe('How your earnings figures are counted section (spec 0042, AC-14)', () => {
    it('shows the earnings figures section with the server sentences when present', () => {
      const earningsLines = [
        '€ per hour worked divides money by work time.',
        'Paid km leaves out the ride to the restaurant.',
        'You can reach back 2 calendar months; for older work ask the co-op.',
      ];

      (useHowItWorks as jest.Mock).mockReturnValue({
        data: {
          ...sampleHowItWorks,
          earningsFigures: earningsLines,
        },
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.getByText(i18n.t('translations:how_earnings_figures')),
      ).toBeTruthy();
      for (const line of earningsLines) {
        expect(screen.getByText(line)).toBeTruthy();
      }
    });

    it('leaves out the earnings figures section when the server sends no earningsFigures', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: {
          ...sampleHowItWorks,
          earningsFigures: undefined,
        },
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);
      openParts();

      expect(
        screen.queryByText(i18n.t('translations:how_earnings_figures')),
      ).toBeNull();
    });
  });

  describe('the folded parts (spec 0089, AC-19)', () => {
    const answered = {
      id: 'rev-a',
      topic: 'PAY',
      note: 'Check pay',
      status: 'ANSWERED',
      createdAt: '2026-11-18T10:00:00Z',
      dueAt: '2026-12-02T10:00:00Z',
      overdue: false,
      outcome: 'STANDS',
      answer: 'Decision stands.',
      answeredAt: '2026-11-19T09:00:00Z',
      withdrawnAt: null,
      correctionCents: null,
      correctionCurrency: null,
      delivery: null,
    };
    const withRequests = () =>
      (useReviewRequests as jest.Mock).mockReturnValue({
        data: { pages: [{ data: [answered] }] },
        hasNextPage: false,
        refetch: mockRefetchRequests,
      });
    const expanded = (id: string) =>
      screen.getByTestId(id).props.accessibilityState.expanded;

    it('has every part of the old screen, each folded', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: {
          ...sampleHowItWorks,
          timeWorked: ['Time line'],
          earningsFigures: ['Figure line'],
        },
        isError: false,
        refetch: mockRefetchHow,
      });
      withRequests();
      // The answer has been read, so nothing opens by itself.
      (useReviewSeen as jest.Mock).mockReturnValue(['rev-a']);
      render(<HowItWorks {...defaultProps} />);

      const ids = [
        'how_offers',
        'how_pay',
        'how_person_decides',
        'how_app_records',
        'how_time_worked',
        'how_earnings_figures',
        'how_what_changed',
        'how_your_reviews',
      ];
      for (const id of ids) {
        expect([id, expanded(id)]).toEqual([id, false]);
      }
      expect(screen.queryByText('Time line')).toBeNull();
      expect(screen.queryByText('Decision stands.')).toBeNull();
      // Asking for a review is not folded away.
      expect(screen.getByText('Ask for a review')).toBeTruthy();
    });

    it('leaves out time worked and the Earnings figures when an older server sends neither', () => {
      render(<HowItWorks {...defaultProps} />);

      expect(screen.queryByTestId('how_time_worked')).toBeNull();
      expect(screen.queryByTestId('how_earnings_figures')).toBeNull();
      expect(screen.getByTestId('how_app_records')).toBeTruthy();
    });

    it('opens the requests by itself only when an answer is new', () => {
      (useReviewSeen as jest.Mock).mockReturnValue(['rev-a']);
      withRequests();
      const view = render(<HowItWorks {...defaultProps} />);
      expect(expanded('how_your_reviews')).toBe(false);
      view.unmount();

      (useReviewSeen as jest.Mock).mockReturnValue([]);
      render(<HowItWorks {...defaultProps} />);

      expect(expanded('how_your_reviews')).toBe(true);
      expect(screen.getByText('Decision stands.')).toBeTruthy();
      expect(expanded('how_offers')).toBe(false);
    });

    it('What changed carries the day of its newest change on the folded title', () => {
      (useSettingChanges as jest.Mock).mockReturnValue({
        data: {
          pages: [
            {
              data: [
                {
                  at: '2026-11-18T12:00:00Z',
                  label: 'Base fee',
                  oldText: '1',
                  newText: '2',
                },
                {
                  at: '2026-10-02T12:00:00Z',
                  label: 'Km fee',
                  oldText: '1',
                  newText: '2',
                },
              ],
            },
          ],
        },
        hasNextPage: false,
      });
      render(<HowItWorks {...defaultProps} />);

      const title = within(screen.getByTestId('how_what_changed'));
      expect(expanded('how_what_changed')).toBe(false);
      expect(title.getByText('18 Nov 2026')).toBeTruthy();
      expect(title.queryByText('2 Oct 2026')).toBeNull();
    });

    it('a list of changes that did not load opens its part and says so', () => {
      (useSettingChanges as jest.Mock).mockReturnValue({
        data: undefined,
        isError: true,
        hasNextPage: false,
      });
      render(<HowItWorks {...defaultProps} />);

      expect(expanded('how_what_changed')).toBe(true);
      expect(
        screen.getByText(i18n.t('translations:how_changes_failed')),
      ).toBeTruthy();
    });

    it('when the sentences did not load: one page with Try again, above the requests and the changes', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: undefined,
        isError: true,
        refetch: mockRefetchHow,
      });
      withRequests();
      render(<HowItWorks {...defaultProps} />);

      expect(screen.getByTestId('how-failed')).toBeTruthy();
      expect(screen.queryByTestId('how_offers')).toBeNull();
      expect(screen.getByTestId('how_what_changed')).toBeTruthy();
      expect(screen.getByTestId('how_your_reviews')).toBeTruthy();

      fireEvent.press(screen.getByText('Try again'));
      expect(mockRefetchHow).toHaveBeenCalledTimes(1);
      expect(mockRefetchRequests).toHaveBeenCalledTimes(1);
      expect(mockRefetchChanges).toHaveBeenCalledTimes(1);
    });

    it('older figures are said in a yellow box', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: sampleHowItWorks,
        isError: true,
        refetch: mockRefetchHow,
      });
      render(<HowItWorks {...defaultProps} />);

      expect(
        StyleSheet.flatten(screen.getByTestId('how-stale').props.style)
          .backgroundColor,
      ).toBe(color['warning-soft']);
    });

    it('a list of requests that failed opens its part and says so', () => {
      (useReviewRequests as jest.Mock).mockReturnValue({
        data: undefined,
        isError: true,
        hasNextPage: false,
      });
      render(<HowItWorks {...defaultProps} />);

      expect(expanded('how_your_reviews')).toBe(true);
      expect(
        screen.getByText(i18n.t('translations:review_list_failed')),
      ).toBeTruthy();
    });
  });

  describe('Harsh weather periods (spec 0112, AC-7, AC-18, AC-21)', () => {
    afterEach(async () => {
      cleanup();
      await i18n.changeLanguage('en');
      setAppLocale('en');
    });

    it('renders the folded list with from, to, weather, percentage, "on now", "other" without weather word, and midnight-spanning dates', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: {
          ...sampleHowItWorks,
          pay: [
            ...sampleHowItWorks.pay,
            'In harsh weather a representative may switch on a supplement: 20% more on every order priced while it is on.',
          ],
          weatherPeriods: [
            {
              from: '2026-12-26T13:00:00.000Z',
              to: null,
              weather: 'RAIN',
              percent: 20,
            },
            {
              from: '2026-12-25T20:00:00.000Z', // 22:00 Athens on Fri 25 Dec
              to: '2026-12-25T23:30:00.000Z', // 01:30 Athens on Sat 26 Dec
              weather: 'WIND',
              percent: 15,
            },
            {
              from: '2026-12-20T10:00:00.000Z', // 12:00 Athens on Sun 20 Dec
              to: '2026-12-20T12:00:00.000Z', // 14:00 Athens on Sun 20 Dec
              weather: 'OTHER',
              percent: 25,
            },
          ],
        },
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);

      const part = screen.getByTestId('how_weather_periods');
      expect(screen.getByText('Harsh weather periods')).toBeTruthy();
      expect(screen.getByText('Last 2 months')).toBeTruthy();

      fireEvent.press(part);

      expect(
        screen.getByText('Sat 26 Dec 15:00, on now · rain · +20%'),
      ).toBeTruthy();
      expect(
        screen.getByText('Fri 25 Dec 22:00 to Sat 26 Dec 01:30 · wind · +15%'),
      ).toBeTruthy();
      expect(
        screen.getByText('Sun 20 Dec 12:00 to 14:00 · +25%'),
      ).toBeTruthy();
      expect(screen.queryByText(/other/i)).toBeNull();
    });

    it('renders the periods heading, note and entries in Greek', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      (useHowItWorks as jest.Mock).mockReturnValue({
        data: {
          ...sampleHowItWorks,
          weatherPeriods: [
            {
              from: '2026-12-26T13:00:00.000Z',
              to: null,
              weather: 'RAIN',
              percent: 20,
            },
          ],
        },
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);

      expect(screen.getByText('Περίοδοι κακοκαιρίας')).toBeTruthy();
      expect(screen.getByText('Τελευταίοι 2 μήνες')).toBeTruthy();

      fireEvent.press(screen.getByTestId('how_weather_periods'));
      expect(screen.getByText(/15:00, ισχύει τώρα · βροχή · \+20%/)).toBeTruthy();
    });

    it('renders no Harsh weather periods part at all when the list is empty or missing (older server)', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: { ...sampleHowItWorks, weatherPeriods: [] },
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });
      const { rerender } = render(<HowItWorks {...defaultProps} />);
      expect(screen.queryByTestId('how_weather_periods')).toBeNull();
      expect(screen.queryByText('Harsh weather periods')).toBeNull();

      // Missing field (older server / saved answer).
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: sampleHowItWorks,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });
      rerender(<HowItWorks {...defaultProps} />);
      expect(screen.queryByTestId('how_weather_periods')).toBeNull();
    });

    it('never renders any admin name or id even if the answer held them (AC-7, AC-18)', () => {
      (useHowItWorks as jest.Mock).mockReturnValue({
        data: {
          ...sampleHowItWorks,
          weatherPeriods: [
            {
              from: '2026-12-26T13:00:00.000Z',
              to: '2026-12-26T15:00:00.000Z',
              weather: 'RAIN',
              percent: 20,
              // Extra fields that must never appear on a rider screen even if sent.
              startedBy: 'Eleni Papadopoulou',
              startedByUserId: 'admin-secret-1',
              endedBy: 'Nikos Georgiou',
              endedByUserId: 'admin-secret-2',
            } as any,
          ],
        },
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: mockRefetchHow,
      });

      render(<HowItWorks {...defaultProps} />);
      fireEvent.press(screen.getByTestId('how_weather_periods'));

      expect(
        screen.getByText('Sat 26 Dec 15:00 to 17:00 · rain · +20%'),
      ).toBeTruthy();

      for (const forbidden of [
        'Eleni Papadopoulou',
        'admin-secret-1',
        'Nikos Georgiou',
        'admin-secret-2',
      ]) {
        expect(screen.queryByText(new RegExp(forbidden))).toBeNull();
      }
    });
  });
});
