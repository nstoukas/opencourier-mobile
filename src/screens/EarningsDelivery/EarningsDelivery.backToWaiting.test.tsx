import React from 'react';
import { render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { EarningsDelivery } from './EarningsDelivery';
import { useEarningsDelivery } from '@app/hooks/useEarnings';
import { EarningsDeliveryDetail, JobEndLabel } from '@app/types/earnings';

jest.mock('@app/hooks/useEarnings', () => ({
  ...jest.requireActual('@app/hooks/useEarnings'),
  useEarningsDelivery: jest.fn(),
}));
jest.mock('@app/hooks/useReviewRequests', () => ({
  useReviewOf: jest.fn(() => ({ data: null, isLoading: false })),
  useWithdrawReviewRequest: jest.fn(() => ({
    confirmWithdraw: jest.fn(),
    isPending: false,
  })),
}));

// Row 299 & spec 0042 (AC-8): on the job details screen, a job put back to waiting (endLabel 'ENDED',
// backToWaiting: true) says "Back to waiting" («Ξανά σε αναμονή»), a real reassign says "Reassigned",
// a delivered job says "Delivered", older cached answers and unknown labels render without "undefined",
// and the pay day line and stillHeld check stay unchanged.
describe('EarningsDelivery, job end labels and backToWaiting (spec 0042 AC-8, row 299)', () => {
  const baseDetail: EarningsDeliveryDetail = {
    deliveryId: 'del-1',
    currencyCode: 'EUR',
    pickupName: 'Souvlaki Bar',
    dropoffArea: 'Νέα Ιωνία',
    paidKm: 2.5,
    jobs: [
      {
        acceptedAt: '2026-11-20T08:00:00.000Z', // 10:00 in Athens
        endedAt: '2026-11-20T08:12:00.000Z',
        endLabel: null,
        minutes: 12,
        pickupWaitSeconds: 300, // 5 min wait
      },
    ],
    breakdown: {
      baseFeeCents: 200,
      distanceFeeCents: 150,
      deliveryPayCents: 350,
      tipsCents: 0,
      compensations: [],
      totalCents: 350,
    },
    timeline: [
      {
        type: 'ACCEPTED',
        at: '2026-11-20T08:00:00.000Z',
        who: 'YOU',
        anotherRider: false,
      },
    ],
  };

  const show = (data: EarningsDeliveryDetail) => {
    (useEarningsDelivery as jest.Mock).mockReturnValue({
      data,
      isLoading: false,
      isError: false,
      isRefetching: false,
      failureCount: 0,
      refetch: jest.fn(),
    });
    render(
      <EarningsDelivery
        {...({
          navigation: { goBack: jest.fn(), navigate: jest.fn() },
          route: { params: { deliveryId: 'del-1' } },
        } as any)}
      />,
    );
  };

  // Every text of the page in drawn order, with Intl's special spaces normalised to plain spaces.
  const pageTexts = (): string[] =>
    screen
      .getAllByText(/.*/s)
      .map(node => [node.props.children].flat().join(''))
      .map(text => text.replace(/[\u00a0\u202f]/g, ' '));

  const speak = async (language: 'en' | 'el') => {
    await i18n.changeLanguage(language);
    setAppLocale(language);
  };

  beforeEach(() => speak('en'));
  afterEach(async () => {
    screen.unmount();
    await speak('en');
  });

  it.each([
    ['en', '12 min · pickup wait 5 min · Back to waiting', '€3.07'],
    ['el', '12 λ. · αναμονή παραλαβής 5 λ. · Ξανά σε αναμονή', '3,07 €'],
  ] as const)(
    'shows "Back to waiting" / «Ξανά σε αναμονή» and the API total for an ENDED + backToWaiting job (%s)',
    async (language, expectedJobValue, expectedTotal) => {
      await speak(language);
      show({
        ...baseDetail,
        jobs: [
          {
            ...baseDetail.jobs[0],
            endLabel: 'ENDED',
            backToWaiting: true,
          },
        ],
        breakdown: {
          baseFeeCents: null,
          distanceFeeCents: null,
          deliveryPayCents: 0,
          tipsCents: 0,
          compensations: [
            {
              reason: 'DISPATCH_STOP',
              amountCents: 307,
              waitMinutes: null,
              createdAt: '2026-11-20T08:12:00.000Z',
              addedLater: false,
            },
          ],
          totalCents: 307,
        },
      });

      const texts = pageTexts();
      const jobLine = texts.find(line => line.startsWith('12 '));
      expect(jobLine).toBe(expectedJobValue);
      expect(texts).toContain(expectedTotal);
      expect(jobLine).not.toMatch(/Ended|Τελείωσε|Reassigned|Ανατέθηκε αλλού/);
      expect(texts.join('\n')).not.toMatch(/undefined/i);
    },
  );

  it.each([
    ['en', '12 min · pickup wait 5 min · Reassigned'],
    ['el', '12 λ. · αναμονή παραλαβής 5 λ. · Ανατέθηκε αλλού'],
  ] as const)(
    'shows "Reassigned" / «Ανατέθηκε αλλού» for a real reassign (%s)',
    async (language, expectedJobValue) => {
      await speak(language);
      show({
        ...baseDetail,
        jobs: [
          {
            ...baseDetail.jobs[0],
            endLabel: 'REASSIGNED',
            backToWaiting: false,
          },
        ],
      });

      expect(pageTexts()).toContain(expectedJobValue);
    },
  );

  it.each([
    ['en', '12 min · pickup wait 5 min · Delivered'],
    ['el', '12 λ. · αναμονή παραλαβής 5 λ. · Παραδόθηκε'],
  ] as const)(
    'shows "Delivered" / «Παραδόθηκε» in the details for a delivered job (%s)',
    async (language, expectedJobValue) => {
      await speak(language);
      show({
        ...baseDetail,
        jobs: [{ ...baseDetail.jobs[0], endLabel: null }],
      });

      expect(pageTexts()).toContain(expectedJobValue);
    },
  );

  it.each([
    ['en', '12 min · pickup wait 5 min · Back to waiting'],
    ['el', '12 λ. · αναμονή παραλαβής 5 λ. · Ξανά σε αναμονή'],
  ] as const)(
    'shows "Back to waiting" even if backToWaiting is true with endLabel null (%s)',
    async (language, expectedJobValue) => {
      await speak(language);
      show({
        ...baseDetail,
        jobs: [{ ...baseDetail.jobs[0], endLabel: null, backToWaiting: true }],
      });

      expect(pageTexts()).toContain(expectedJobValue);
    },
  );

  it('draws cleanly with no "undefined" for an older saved answer that omits backToWaiting', () => {
    const olderReassignedJob = {
      acceptedAt: '2026-11-20T08:00:00.000Z',
      endedAt: '2026-11-20T08:12:00.000Z',
      endLabel: 'REASSIGNED' as JobEndLabel,
      minutes: 12,
      pickupWaitSeconds: null,
    };
    const olderEndedJob = {
      acceptedAt: '2026-11-20T09:00:00.000Z',
      endedAt: '2026-11-20T09:10:00.000Z',
      endLabel: 'ENDED' as JobEndLabel,
      minutes: 10,
      pickupWaitSeconds: null,
    };

    expect('backToWaiting' in olderReassignedJob).toBe(false);
    expect('backToWaiting' in olderEndedJob).toBe(false);

    show({
      ...baseDetail,
      jobs: [olderReassignedJob, olderEndedJob],
    });

    const texts = pageTexts();
    expect(texts).toContain('12 min · Reassigned');
    expect(texts).toContain('10 min · Ended');
    expect(texts.join('\n')).not.toMatch(/undefined/i);
  });

  it.each([
    ['en', '12 min · Ended'],
    ['el', '12 λ. · Τελείωσε'],
  ] as const)(
    'falls back to "Ended" / «Τελείωσε» with no "undefined" for an unknown label from a newer server (%s)',
    async (language, expectedJobValue) => {
      await speak(language);
      show({
        ...baseDetail,
        jobs: [
          {
            ...baseDetail.jobs[0],
            pickupWaitSeconds: null,
            // Cast simulates a future label unknown to this app build.
            endLabel: 'FUTURE_END_LABEL' as unknown as JobEndLabel,
          },
        ],
      });

      const texts = pageTexts();
      expect(texts).toContain(expectedJobValue);
      expect(texts.join('\n')).not.toMatch(/undefined/i);
    },
  );

  describe('pay day line and stillHeld are unchanged for a back-to-waiting job', () => {
    // Spec 0090 (AC-13): the line is drawn only when there is more than one day to choose from, so the
    // cases about it hold the order twice.
    const earlier = {
      acceptedAt: '2026-11-19T18:00:00.000Z',
      endedAt: '2026-11-19T18:10:00.000Z',
      endLabel: 'HANDED_BACK' as JobEndLabel,
      minutes: 10,
      pickupWaitSeconds: null,
    };
    it('shows the same pay day line for a paid back-to-waiting job as for a plain ENDED job (not treated as stillHeld)', () => {
      const paidBreakdown = {
        baseFeeCents: null,
        distanceFeeCents: null,
        deliveryPayCents: 0,
        tipsCents: 0,
        compensations: [
          {
            reason: 'DISPATCH_STOP',
            amountCents: 307,
            waitMinutes: null,
            createdAt: '2026-11-20T08:12:00.000Z',
            addedLater: false,
          },
        ],
        totalCents: 307,
      };

      show({
        ...baseDetail,
        jobs: [earlier, { ...baseDetail.jobs[0], endLabel: 'ENDED' }],
        breakdown: paidBreakdown,
      });
      const plainEndedPayDay =
        screen.getByTestId('earnings-pay-day').props.children;
      screen.unmount();

      show({
        ...baseDetail,
        jobs: [
          earlier,
          { ...baseDetail.jobs[0], endLabel: 'ENDED', backToWaiting: true },
        ],
        breakdown: paidBreakdown,
      });
      const backToWaitingPayDay =
        screen.getByTestId('earnings-pay-day').props.children;

      expect(backToWaitingPayDay).toBe(
        'Pay counts on the day you accepted it: 20 Nov',
      );
      expect(backToWaitingPayDay).toBe(plainEndedPayDay);
    });

    it('hides the pay day line when a back-to-waiting job earned nothing', () => {
      show({
        ...baseDetail,
        jobs: [
          earlier,
          { ...baseDetail.jobs[0], endLabel: 'ENDED', backToWaiting: true },
        ],
        breakdown: {
          baseFeeCents: null,
          distanceFeeCents: null,
          deliveryPayCents: 0,
          tipsCents: 0,
          compensations: [],
          totalCents: 0,
        },
      });

      expect(screen.queryByTestId('earnings-pay-day')).toBeNull();
    });

    it('counts pay on the delivering hold when an earlier hold on the same delivery was put back to waiting', () => {
      show({
        ...baseDetail,
        jobs: [
          {
            acceptedAt: '2026-11-19T18:00:00.000Z', // 19 Nov in Athens
            endedAt: '2026-11-19T18:10:00.000Z',
            endLabel: 'ENDED',
            backToWaiting: true,
            minutes: 10,
            pickupWaitSeconds: null,
          },
          {
            acceptedAt: '2026-11-20T08:00:00.000Z', // 20 Nov in Athens
            endedAt: '2026-11-20T08:15:00.000Z',
            endLabel: null,
            minutes: 15,
            pickupWaitSeconds: null,
          },
        ],
      });

      const texts = pageTexts();
      expect(texts).toContain('10 min · Back to waiting');
      expect(texts).toContain('15 min · Delivered');
      expect(screen.getByTestId('earnings-pay-day').props.children).toBe(
        'Pay counts on the day you accepted it: 20 Nov',
      );
    });

    it('still hides the pay day line when a later hold is IN_PROGRESS (stillHeld stays true)', () => {
      show({
        ...baseDetail,
        jobs: [
          {
            acceptedAt: '2026-11-20T08:00:00.000Z',
            endedAt: '2026-11-20T08:10:00.000Z',
            endLabel: 'ENDED',
            backToWaiting: true,
            minutes: 10,
            pickupWaitSeconds: null,
          },
          {
            acceptedAt: '2026-11-20T09:00:00.000Z',
            endedAt: null,
            endLabel: 'IN_PROGRESS',
            minutes: 5,
            pickupWaitSeconds: null,
          },
        ],
      });

      expect(screen.queryByTestId('earnings-pay-day')).toBeNull();
    });
  });
});
