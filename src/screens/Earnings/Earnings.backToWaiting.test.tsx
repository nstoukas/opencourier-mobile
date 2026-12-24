import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { Earnings } from './Earnings';
import { useEarningsMonths } from '@app/hooks/useEarnings';
import { EarningsJob, EarningsMonth, JobEndLabel } from '@app/types/earnings';

// The screen is drawn alone, with no navigator around it.
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));
jest.mock('@app/hooks/useEarnings', () => ({
  ...jest.requireActual('@app/hooks/useEarnings'),
  useEarningsMonth: jest.fn(() => ({ data: undefined, isLoading: false })),
  useEarningsMonths: jest.fn(),
}));
jest.mock('@app/hooks/useTimeWorked', () => ({
  useCoopTotals: jest.fn(() => ({ data: null, refetch: jest.fn() })),
}));
jest.mock('@app/hooks/useReviewRequests', () => ({
  useReviewRequests: jest.fn(() => ({ data: { pages: [] } })),
  useHasNewReviewAnswer: jest.fn(() => false),
}));
jest.mock('@app/services/reviewSeen', () => ({
  useReviewSeen: jest.fn(() => []),
}));

// Row 299 & spec 0042 (AC-8): a job put back to waiting by a dispatch stop or a long wait arrives as
// endLabel 'ENDED' with backToWaiting: true. The Earnings list row must say "Back to waiting"
// («Ξανά σε αναμονή») for it, keep "Reassigned" for a real reassign, say nothing for a delivered job,
// and cope cleanly with an older saved answer (no backToWaiting) or an unknown label.
describe('Earnings, job end labels and backToWaiting (spec 0042 AC-8, row 299)', () => {
  const navigation: any = {
    navigate: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
  };

  const baseJob: EarningsJob = {
    deliveryId: 'del-1',
    acceptedAt: '2026-11-20T08:00:00.000Z', // 10:00 in Athens
    endedAt: '2026-11-20T08:12:00.000Z', // 12 min
    endEventType: 'DROPPED_OFF',
    droppedOff: true,
    deliveryMoneyCents: 400,
    paidWaitSeconds: 0,
    compensations: [],
    paidKm: 2.5,
    dropoffArea: 'Νέα Ιωνία',
    pickupWaitSeconds: null,
    cancelledAfterPickup: false,
    endLabel: null,
    pickupName: 'Souvlaki House',
  };

  // Renders the Earnings screen with the given jobs either inside a shift or in no recorded shift.
  const showJobs = (
    jobs: EarningsJob[],
    place: 'in a shift' | 'in no shift' = 'in a shift',
  ) => {
    const month: EarningsMonth = {
      month: '2026-11',
      from: '2026-11-01',
      to: '2026-11-20',
      reachFrom: '2026-09-01',
      recordedFrom: '2026-01-01T00:00:00.000Z',
      currencyCode: 'EUR',
      days: [],
      weeks: [],
      shifts:
        place === 'in a shift'
          ? [
              {
                startedAt: '2026-11-20T07:00:00.000Z',
                startedBeforeRange: false,
                endedAt: '2026-11-20T11:00:00.000Z',
                onBreakSince: null,
                workSeconds: 14400,
                jobSeconds: 720,
                paidWaitSeconds: 0,
                unpaidSeconds: 13680,
                breaks: [],
                moneyCents: 400,
                lateMoneyCents: 0,
                centsPerHour: 100,
                currencyCode: 'EUR',
                statusChanges: [],
                jobs,
              },
            ]
          : [],
      jobsInNoShift: place === 'in no shift' ? jobs : [],
    };
    (useEarningsMonths as jest.Mock).mockReturnValue([
      {
        data: month,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
        dataUpdatedAt: Date.now(),
      },
    ]);
    return render(<Earnings navigation={navigation} {...({} as any)} />);
  };

  // Every text node of one job's row, with Intl's non-breaking spaces normalised to plain spaces.
  const rowTexts = (index = 0): string[] =>
    within(screen.getAllByTestId('earnings-job')[index])
      .getAllByText(/.*/s)
      .map(node => [node.props.children].flat().join(''))
      .map(text => text.replace(/[\u00a0\u202f]/g, ' '));

  const allScreenText = (): string =>
    screen
      .getAllByText(/.*/s)
      .map(node => [node.props.children].flat().join(''))
      .join('\n');

  const speak = async (language: 'en' | 'el') => {
    await i18n.changeLanguage(language);
    setAppLocale(language);
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-20T12:00:00.000Z'));
    navigation.navigate.mockClear();
    await speak('en');
  });

  afterEach(async () => {
    screen.unmount();
    await speak('en');
    jest.useRealTimers();
  });

  it.each([
    ['in a shift', 'en', '10:00 · 2.5 km · 12 min · Back to waiting', '€3.07'],
    ['in no shift', 'en', '10:00 · 2.5 km · 12 min · Back to waiting', '€3.07'],
    ['in a shift', 'el', '10:00 · 2,5 km · 12 λ. · Ξανά σε αναμονή', '3,07 €'],
    ['in no shift', 'el', '10:00 · 2,5 km · 12 λ. · Ξανά σε αναμονή', '3,07 €'],
  ] as const)(
    'shows "Back to waiting" / «Ξανά σε αναμονή» and the API pay for an ENDED + backToWaiting job %s (%s)',
    async (place, language, expectedMeta, expectedPay) => {
      await speak(language);
      showJobs(
        [
          {
            ...baseJob,
            endEventType: 'RETURNED_TO_WAITING',
            droppedOff: false,
            deliveryMoneyCents: 0,
            compensations: [
              {
                id: 'comp-stop',
                reason: 'DISPATCH_STOP',
                amountCents: 307,
                createdAt: '2026-11-20T08:12:00.000Z',
                addedLater: false,
              },
            ],
            endLabel: 'ENDED',
            backToWaiting: true,
          },
        ],
        place,
      );

      const texts = rowTexts();
      expect(texts[1]).toBe(expectedMeta);
      expect(texts[2]).toBe(expectedPay);
      expect(texts[1]).not.toMatch(/Ended|Τελείωσε|Reassigned|Ανατέθηκε αλλού/);
    },
  );

  it.each([
    ['en', '10:00 · 2.5 km · 12 min · Reassigned'],
    ['el', '10:00 · 2,5 km · 12 λ. · Ανατέθηκε αλλού'],
  ] as const)(
    'shows "Reassigned" / «Ανατέθηκε αλλού» for a real reassign (%s)',
    async (language, expectedMeta) => {
      await speak(language);
      showJobs([
        {
          ...baseJob,
          droppedOff: false,
          deliveryMoneyCents: 0,
          endLabel: 'REASSIGNED',
          backToWaiting: false,
        },
      ]);

      expect(rowTexts()[1]).toBe(expectedMeta);
    },
  );

  it.each([
    ['en', '10:00 · 2.5 km · 12 min'],
    ['el', '10:00 · 2,5 km · 12 λ.'],
  ] as const)(
    'shows no end label in the list for a delivered job (%s)',
    async (language, expectedMeta) => {
      await speak(language);
      showJobs([{ ...baseJob, endLabel: null }]);

      const texts = rowTexts();
      expect(texts[1]).toBe(expectedMeta);
      expect(texts[1]).not.toMatch(/Delivered|Παραδόθηκε|undefined/);
    },
  );

  it.each([
    ['en', '10:00 · 2.5 km · 12 min · Back to waiting'],
    ['el', '10:00 · 2,5 km · 12 λ. · Ξανά σε αναμονή'],
  ] as const)(
    'shows "Back to waiting" even if backToWaiting is true with endLabel null (%s)',
    async (language, expectedMeta) => {
      // Review ruling #2: the list row asks endLabelKey directly rather than gating on job.endLabel.
      await speak(language);
      showJobs([{ ...baseJob, endLabel: null, backToWaiting: true }]);

      expect(rowTexts()[1]).toBe(expectedMeta);
    },
  );

  it('draws cleanly with no "undefined" for an older saved answer that has no backToWaiting key', () => {
    // Strip backToWaiting completely to match an answer cached by an older app build or older server.
    const olderReassigned: EarningsJob = {
      ...baseJob,
      deliveryId: 'del-old-reassigned',
      acceptedAt: '2026-11-20T08:00:00.000Z',
      endedAt: '2026-11-20T08:12:00.000Z',
      droppedOff: false,
      deliveryMoneyCents: 0,
      endLabel: 'REASSIGNED',
    };
    const olderEnded: EarningsJob = {
      ...baseJob,
      deliveryId: 'del-old-ended',
      acceptedAt: '2026-11-20T09:00:00.000Z',
      endedAt: '2026-11-20T09:12:00.000Z',
      droppedOff: false,
      deliveryMoneyCents: 0,
      endLabel: 'ENDED',
    };
    const olderDelivered: EarningsJob = {
      ...baseJob,
      deliveryId: 'del-old-delivered',
      acceptedAt: '2026-11-20T10:00:00.000Z',
      endedAt: '2026-11-20T10:12:00.000Z',
      endLabel: null,
    };

    expect('backToWaiting' in olderReassigned).toBe(false);
    expect('backToWaiting' in olderEnded).toBe(false);
    expect('backToWaiting' in olderDelivered).toBe(false);

    showJobs([olderReassigned, olderEnded, olderDelivered]);

    // Newest first (spec 0090, AC-5).
    expect(rowTexts(0)[1]).toBe('12:00 · 2.5 km · 12 min');
    expect(rowTexts(1)[1]).toBe('11:00 · 2.5 km · 12 min · Ended');
    expect(rowTexts(2)[1]).toBe('10:00 · 2.5 km · 12 min · Reassigned');
    expect(allScreenText()).not.toMatch(/undefined/i);
  });

  it.each([
    ['en', '10:00 · 2.5 km · 12 min · Ended'],
    ['el', '10:00 · 2,5 km · 12 λ. · Τελείωσε'],
  ] as const)(
    'falls back to "Ended" / «Τελείωσε» with no "undefined" for an unknown label from a newer server (%s)',
    async (language, expectedMeta) => {
      await speak(language);
      showJobs([
        {
          ...baseJob,
          droppedOff: false,
          deliveryMoneyCents: 0,
          // Cast simulates a future server label unknown to this app build.
          endLabel: 'FUTURE_END_LABEL' as unknown as JobEndLabel,
        },
      ]);

      expect(rowTexts()[1]).toBe(expectedMeta);
      expect(allScreenText()).not.toMatch(/undefined/i);
    },
  );
});
