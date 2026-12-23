import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { EarningsDelivery } from './EarningsDelivery';
import { useEarningsDelivery } from '@app/hooks/useEarnings';
import {
  EarningsCompensationLine,
  EarningsDeliveryDetail,
  EarningsTimelineLine,
} from '@app/types/earnings';

jest.mock('@app/hooks/useEarnings', () => {
  const actual = jest.requireActual('@app/hooks/useEarnings');
  return {
    ...actual,
    useEarningsDelivery: jest.fn(),
  };
});

// Row 229: EarningsDelivery reads the rider's review request through React Query; these tests
// render the screen without a QueryClientProvider.
jest.mock('@app/hooks/useReviewRequests', () => ({
  useReviewOf: jest.fn(() => ({
    data: null,
    isLoading: false,
    refetch: jest.fn(),
  })),
  useWithdrawReviewRequest: jest.fn(() => ({
    confirmWithdraw: jest.fn(),
    isPending: false,
  })),
}));

// Spec 0068 (AC-4, AC-5, AC-6): dispatch stop payout label, settled payouts at 0,
// backward compatibility with older servers lacking settledAmountCents, and new pay timeline events.
describe('EarningsDelivery stop and settled payouts (spec 0068, AC-4, AC-5, AC-6)', () => {
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  const defaultProps: any = {
    navigation: mockNavigation,
    route: { params: { deliveryId: 'del-stop-1' } },
  };

  // Switch both i18next translations and Intl/moment currency formatting together.
  const useLanguage = async (lang: 'el' | 'en') => {
    await i18n.changeLanguage(lang);
    setAppLocale(lang);
  };

  const makeDelivery = (
    compensations: EarningsCompensationLine[],
    options?: {
      totalCents?: number;
      deliveryPayCents?: number;
      timeline?: EarningsTimelineLine[];
    },
  ): EarningsDeliveryDetail => {
    const deliveryPayCents = options?.deliveryPayCents ?? 450;
    const totalCents =
      options?.totalCents ??
      compensations.reduce((sum, c) => sum + c.amountCents, deliveryPayCents);
    return {
      deliveryId: 'del-stop-1',
      currencyCode: 'EUR',
      pickupName: 'Souvlaki Bar',
      dropoffArea: 'Dimitriadis',
      paidKm: 2.0,
      jobs: [
        {
          acceptedAt: '2026-12-11T12:00:00.000Z',
          endedAt: '2026-12-11T12:20:00.000Z',
          endLabel: null,
          minutes: 20,
          pickupWaitSeconds: 60,
        },
      ],
      breakdown: {
        baseFeeCents: null,
        distanceFeeCents: null,
        deliveryPayCents,
        tipsCents: 0,
        compensations,
        totalCents,
      },
      timeline: options?.timeline ?? [],
    };
  };

  const mockDeliveryData = (data: EarningsDeliveryDetail) => {
    (useEarningsDelivery as jest.Mock).mockReturnValue({
      data,
      isLoading: false,
      isError: false,
      isRefetching: false,
      failureCount: 0,
      refetch: jest.fn(),
      dataUpdatedAt: Date.parse('2026-12-11T12:25:00.000Z'),
    });
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await useLanguage('en');
  });

  afterEach(async () => {
    // Unmount before changing language so mounted useTranslation hooks do not update outside act().
    cleanup();
    // Always leave tests in English, matching jest.setup.js.
    await useLanguage('en');
  });

  describe('DISPATCH_STOP payout label (AC-5)', () => {
    it('labels an unsettled DISPATCH_STOP payout "Παύση διανομών" in Greek with its amount and no settled words', async () => {
      await useLanguage('el');
      mockDeliveryData(
        makeDelivery(
          [
            {
              reason: 'DISPATCH_STOP',
              amountCents: 307,
              settledAmountCents: null,
              waitMinutes: null,
              createdAt: '2026-12-11T11:30:00.000Z',
              addedLater: false,
            },
          ],
          { deliveryPayCents: 0, totalCents: 307 },
        ),
      );

      render(<EarningsDelivery {...defaultProps} />);

      const breakdown = screen.getByTestId('earnings-breakdown');
      expect(within(breakdown).getByText('Παύση διανομών')).toBeTruthy();
      expect(within(breakdown).getAllByText(/3,07[\s\u00A0]€/).length).toBe(2);
      // Never labelled as given to another rider, and never marked settled.
      expect(
        within(breakdown).queryByText(/Δόθηκε σε άλλον διανομέα/),
      ).toBeNull();
      expect(within(breakdown).queryByText(/μετρήθηκε στη διανομή/)).toBeNull();
    });

    it('labels an unsettled DISPATCH_STOP payout "Dispatch stop" in English with its amount and no settled words', async () => {
      await useLanguage('en');
      mockDeliveryData(
        makeDelivery(
          [
            {
              reason: 'DISPATCH_STOP',
              amountCents: 307,
              settledAmountCents: null,
              waitMinutes: null,
              createdAt: '2026-12-11T11:30:00.000Z',
              addedLater: false,
            },
          ],
          { deliveryPayCents: 0, totalCents: 307 },
        ),
      );

      render(<EarningsDelivery {...defaultProps} />);

      const breakdown = screen.getByTestId('earnings-breakdown');
      expect(within(breakdown).getByText('Dispatch stop')).toBeTruthy();
      expect(within(breakdown).getAllByText('€3.07').length).toBe(2);
      expect(within(breakdown).queryByText(/Reassigned job/)).toBeNull();
      expect(
        within(breakdown).queryByText(/counted in the delivery/),
      ).toBeNull();
    });
  });

  describe('Settled payouts (AC-4, AC-5)', () => {
    it('shows a settled DISPATCH_STOP payout in Greek as "Παύση διανομών · μετρήθηκε στη διανομή" at 0,00 €', async () => {
      await useLanguage('el');
      mockDeliveryData(
        makeDelivery(
          [
            {
              reason: 'DISPATCH_STOP',
              amountCents: 0,
              settledAmountCents: 307,
              waitMinutes: null,
              createdAt: '2026-12-11T11:30:00.000Z',
              addedLater: false,
            },
          ],
          { deliveryPayCents: 450, totalCents: 450 },
        ),
      );

      render(<EarningsDelivery {...defaultProps} />);

      const breakdown = screen.getByTestId('earnings-breakdown');
      expect(
        within(breakdown).getByText('Παύση διανομών · μετρήθηκε στη διανομή'),
      ).toBeTruthy();
      // Tips (0,00 €) + settled stop payout (0,00 €) both show 0,00 €; 3,07 € is never displayed.
      expect(
        within(breakdown).getAllByText(/0,00[\s\u00A0]€/).length,
      ).toBeGreaterThanOrEqual(1);
      expect(within(breakdown).queryByText(/3,07[\s\u00A0]€/)).toBeNull();
      // Delivery total matches what the API returned (delivery pay alone: 4,50 €).
      expect(screen.getAllByText(/4,50[\s\u00A0]€/).length).toBe(3);
    });

    it('shows a settled DISPATCH_STOP payout in English as "Dispatch stop · counted in the delivery" at €0.00', async () => {
      await useLanguage('en');
      mockDeliveryData(
        makeDelivery(
          [
            {
              reason: 'DISPATCH_STOP',
              amountCents: 0,
              settledAmountCents: 307,
              waitMinutes: null,
              createdAt: '2026-12-11T11:30:00.000Z',
              addedLater: false,
            },
          ],
          { deliveryPayCents: 450, totalCents: 450 },
        ),
      );

      render(<EarningsDelivery {...defaultProps} />);

      const breakdown = screen.getByTestId('earnings-breakdown');
      expect(
        within(breakdown).getByText('Dispatch stop · counted in the delivery'),
      ).toBeTruthy();
      expect(
        within(breakdown).getAllByText('€0.00').length,
      ).toBeGreaterThanOrEqual(1);
      expect(within(breakdown).queryByText('€3.07')).toBeNull();
      expect(screen.getAllByText('€4.50').length).toBe(3);
    });

    it('shows a settled REASSIGNMENT payout with its own label and settled words in Greek and English', async () => {
      await useLanguage('el');
      mockDeliveryData(
        makeDelivery(
          [
            {
              reason: 'REASSIGNMENT',
              amountCents: 0,
              settledAmountCents: 250,
              waitMinutes: null,
              createdAt: '2026-12-11T11:30:00.000Z',
              addedLater: false,
            },
          ],
          { deliveryPayCents: 450, totalCents: 450 },
        ),
      );

      const { unmount } = render(<EarningsDelivery {...defaultProps} />);
      expect(
        screen.getByText('Δόθηκε σε άλλον διανομέα · μετρήθηκε στη διανομή'),
      ).toBeTruthy();
      expect(screen.queryByText(/2,50[\s\u00A0]€/)).toBeNull();
      unmount();

      await useLanguage('en');
      render(<EarningsDelivery {...defaultProps} />);
      expect(
        screen.getByText('Reassigned job · counted in the delivery'),
      ).toBeTruthy();
      expect(screen.queryByText('€2.50')).toBeNull();
    });

    it('treats settledAmountCents: 0 (non-null number) as settled', async () => {
      await useLanguage('en');
      mockDeliveryData(
        makeDelivery([
          {
            reason: 'DISPATCH_STOP',
            amountCents: 0,
            settledAmountCents: 0,
            waitMinutes: null,
            createdAt: '2026-12-11T11:30:00.000Z',
            addedLater: false,
          },
        ]),
      );

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText('Dispatch stop · counted in the delivery'),
      ).toBeTruthy();
    });

    it('wraps a settled payout in "added later" wording when addedLater is true', async () => {
      await useLanguage('en');
      mockDeliveryData(
        makeDelivery([
          {
            reason: 'DISPATCH_STOP',
            amountCents: 0,
            settledAmountCents: 307,
            waitMinutes: null,
            createdAt: '2026-12-12T10:00:00.000Z',
            addedLater: true,
          },
        ]),
      );

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(
          'Dispatch stop · counted in the delivery, added later on 12 Dec',
        ),
      ).toBeTruthy();
    });
  });

  describe('Backward compatibility and edge cases', () => {
    it('renders an older server answer without settledAmountCents as before (Greek and English)', async () => {
      // Simulate an older backend payload that omits settledAmountCents completely.
      const legacyCompensation: EarningsCompensationLine = {
        reason: 'DISPATCH_STOP',
        amountCents: 307,
        waitMinutes: null,
        createdAt: '2026-12-11T11:30:00.000Z',
        addedLater: false,
      };
      mockDeliveryData(
        makeDelivery([legacyCompensation], {
          deliveryPayCents: 0,
          totalCents: 307,
        }),
      );

      await useLanguage('el');
      const { unmount } = render(<EarningsDelivery {...defaultProps} />);
      expect(screen.getByText('Παύση διανομών')).toBeTruthy();
      expect(
        screen.getAllByText(/3,07[\s\u00A0]€/).length,
      ).toBeGreaterThanOrEqual(2);
      expect(screen.queryByText(/μετρήθηκε στη διανομή/)).toBeNull();
      unmount();

      await useLanguage('en');
      render(<EarningsDelivery {...defaultProps} />);
      expect(screen.getByText('Dispatch stop')).toBeTruthy();
      expect(screen.getAllByText('€3.07').length).toBeGreaterThanOrEqual(2);
      expect(screen.queryByText(/counted in the delivery/)).toBeNull();
    });

    it('falls back to the raw reason string for an unknown compensation reason without crashing', async () => {
      await useLanguage('en');
      mockDeliveryData(
        makeDelivery([
          {
            reason: 'FUTURE_COMPENSATION_REASON',
            amountCents: 0,
            settledAmountCents: 120,
            waitMinutes: null,
            createdAt: '2026-12-11T11:30:00.000Z',
            addedLater: false,
          },
        ]),
      );

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(
          'FUTURE_COMPENSATION_REASON · counted in the delivery',
        ),
      ).toBeTruthy();
    });
  });

  describe('Timeline labels for spec 0068 pay events (AC-6)', () => {
    const payTimeline: EarningsTimelineLine[] = [
      {
        type: 'COURIER_PAID_FOR_DISPATCH_STOP',
        at: '2026-12-11T11:30:00.000Z',
        who: 'SYSTEM',
        anotherRider: false,
      },
      {
        type: 'COURIER_PAID_FOR_REASSIGNMENT',
        at: '2026-12-11T11:40:00.000Z',
        who: 'DISPATCH',
        anotherRider: false,
      },
      {
        type: 'COURIER_PAY_SETTLED',
        at: '2026-12-11T12:20:00.000Z',
        who: 'SYSTEM',
        anotherRider: false,
      },
    ];

    it('renders the three new pay events in Greek without falling back to "Ενημέρωση"', async () => {
      await useLanguage('el');
      mockDeliveryData(makeDelivery([], { timeline: payTimeline }));

      render(<EarningsDelivery {...defaultProps} />);

      const timeline = screen.getByTestId('earnings-timeline');
      expect(
        within(timeline).getByText(/Αμοιβή για παύση διανομών/),
      ).toBeTruthy();
      expect(
        within(timeline).getByText(/Αμοιβή για αλλαγή διανομέα/),
      ).toBeTruthy();
      expect(within(timeline).getByText(/Μετρήθηκε στη διανομή/)).toBeTruthy();
      expect(within(timeline).queryByText(/Ενημέρωση/)).toBeNull();
    });

    it('renders the three new pay events in English without falling back to "Update"', async () => {
      await useLanguage('en');
      mockDeliveryData(makeDelivery([], { timeline: payTimeline }));

      render(<EarningsDelivery {...defaultProps} />);

      const timeline = screen.getByTestId('earnings-timeline');
      expect(
        within(timeline).getByText(/Paid for a dispatch stop/),
      ).toBeTruthy();
      expect(
        within(timeline).getByText(/Paid for a reassignment/),
      ).toBeTruthy();
      expect(
        within(timeline).getByText(/Counted in the delivery/),
      ).toBeTruthy();
      expect(within(timeline).queryByText(/Update/)).toBeNull();
    });
  });
});
