import React from 'react';
import { RefreshControl } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { AxiosError } from 'axios';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import elTranslations from '@app/localization/el/translations';
import { setAppLocale } from '@app/utilities/locale';
import { EarningsDelivery } from './EarningsDelivery';
import { useEarningsDelivery } from '@app/hooks/useEarnings';
import { MainScreens } from '@app/navigation/main/types';
import { EarningsDeliveryDetail } from '@app/types/earnings';

jest.mock('@app/hooks/useEarnings', () => {
  const actual = jest.requireActual('@app/hooks/useEarnings');
  return {
    ...actual,
    useEarningsDelivery: jest.fn(),
  };
});

// Row 229: EarningsDelivery reads the rider's open review request through React Query; these tests
// render the screen without a QueryClientProvider and assume no open review is blocking Ask.
jest.mock('@app/hooks/useReviewRequests', () => ({
  useOpenReview: jest.fn(() => ({
    data: null,
    isLoading: false,
    refetch: jest.fn(),
  })),
  useWithdrawReviewRequest: jest.fn(() => ({
    confirmWithdraw: jest.fn(),
    isPending: false,
  })),
}));

describe('EarningsDelivery (spec 0042, AC-10, AC-11, AC-13)', () => {
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  const defaultProps: any = {
    navigation: mockNavigation,
    route: { params: { deliveryId: 'del-123' } },
  };

  const sampleDelivery: EarningsDeliveryDetail = {
    deliveryId: 'del-123',
    currencyCode: 'EUR',
    pickupName: 'Souvlaki Bar',
    dropoffArea: 'Dimitriadis',
    paidKm: 2.5,
    jobs: [
      {
        acceptedAt: '2026-11-20T12:00:00.000Z',
        endedAt: '2026-11-20T12:20:00.000Z',
        endLabel: null, // Delivered
        minutes: 20,
        pickupWaitSeconds: 120, // 2 min
      },
    ],
    breakdown: {
      baseFeeCents: 200,
      distanceFeeCents: 150,
      deliveryPayCents: 350,
      tipsCents: 100,
      compensations: [
        {
          reason: 'WAITING',
          amountCents: 80,
          waitMinutes: 5,
          createdAt: '2026-11-20T12:10:00.000Z',
          addedLater: false,
        },
        {
          reason: 'REVIEW',
          amountCents: 50,
          waitMinutes: null,
          createdAt: '2026-11-21T10:00:00.000Z',
          addedLater: true,
        },
      ],
      totalCents: 580,
    },
    timeline: [
      {
        type: 'ACCEPTED',
        at: '2026-11-20T12:00:00.000Z',
        who: 'YOU',
        anotherRider: false,
      },
      {
        type: 'ARRIVED_AT_PICKUP_LOCATION',
        at: '2026-11-20T12:08:00.000Z',
        who: 'YOU',
        anotherRider: false,
      },
      {
        type: 'FOOD_READY',
        at: '2026-11-20T12:10:00.000Z',
        who: 'RESTAURANT',
        anotherRider: false,
      },
      {
        type: 'PICKED_UP',
        at: '2026-11-20T12:10:00.000Z',
        who: 'YOU',
        anotherRider: false,
      },
      {
        type: 'DISPATCH_CALL',
        at: '2026-11-20T12:15:00.000Z',
        who: 'DISPATCH',
        anotherRider: false,
      },
      {
        type: 'SYSTEM_EVENT',
        at: '2026-11-20T12:16:00.000Z',
        who: 'SYSTEM',
        anotherRider: false,
      },
      {
        type: 'DROPPED_OFF',
        at: '2026-11-20T12:20:00.000Z',
        who: 'YOU',
        anotherRider: false,
      },
      {
        type: 'ACCEPTED',
        at: '2026-11-20T11:50:00.000Z',
        who: null,
        anotherRider: true,
      },
      {
        type: 'SOME_NEW_FUTURE_EVENT_TYPE',
        at: '2026-11-20T12:25:00.000Z',
        who: null,
        anotherRider: false,
      },
    ],
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-20T12:00:00.000Z'));
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('Pay breakdown (AC-10)', () => {
    it('shows base fee and distance fee when both are present and not null', () => {
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(i18n.t('translations:earnings_base_fee')),
      ).toBeTruthy();
      expect(screen.getByText('€2.00')).toBeTruthy();

      expect(
        screen.getByText(i18n.t('translations:earnings_distance_fee')),
      ).toBeTruthy();
      expect(screen.getByText('€1.50')).toBeTruthy();

      // Does not show single Delivery pay line
      expect(
        screen.queryByText(i18n.t('translations:earnings_delivery_pay')),
      ).toBeNull();
    });

    it('shows one "Delivery pay" line when baseFeeCents or distanceFeeCents is null', () => {
      const deliveryWithNullBase: EarningsDeliveryDetail = {
        ...sampleDelivery,
        breakdown: {
          ...sampleDelivery.breakdown,
          baseFeeCents: null,
          distanceFeeCents: null,
          deliveryPayCents: 350,
        },
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithNullBase,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(i18n.t('translations:earnings_delivery_pay')),
      ).toBeTruthy();
      expect(screen.getByText('€3.50')).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:earnings_base_fee')),
      ).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:earnings_distance_fee')),
      ).toBeNull();
    });

    it('shows tips, compensations with minutes, and "added later on <day>" for late payments', () => {
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      // Tips
      expect(screen.getByText(i18n.t('translations:tips'))).toBeTruthy();
      expect(screen.getByText('€1.00')).toBeTruthy();

      // Waiting with minutes
      expect(
        screen.getByText(
          i18n.t('translations:earnings_reason_minutes', {
            reason: i18n.t('translations:earnings_waiting'),
            minutes: 5,
          }),
        ),
      ).toBeTruthy();
      expect(screen.getByText('€0.80')).toBeTruthy();

      // Added later compensation
      expect(
        screen.getByText(
          i18n.t('translations:earnings_added_later', {
            what: i18n.t('translations:earnings_review_correction'),
            day: '21 Nov',
          }),
        ),
      ).toBeTruthy();
      expect(screen.getByText('€0.50')).toBeTruthy();

      // Total money
      expect(
        screen.getByText(i18n.t('translations:total_earned')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:earnings_total')),
      ).toBeTruthy();
      expect(screen.getAllByText('€5.80')).toHaveLength(2); // In total card and in breakdown
    });

    it('shows order code (never full delivery id), pickup business, dropoff area ("—" if null), paid km, and rider job holds', () => {
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(screen.getByText('Order code')).toBeTruthy();
      expect(screen.getByText('#el-123')).toBeTruthy();
      expect(screen.queryByText('del-123')).toBeNull();
      expect(screen.getByText('Souvlaki Bar')).toBeTruthy();
      expect(screen.getByText('Dimitriadis')).toBeTruthy();
      expect(screen.getByText('2.5 km')).toBeTruthy();

      // Rider job line
      expect(
        screen.getByText('20 min · pickup wait 2 min · Delivered'),
      ).toBeTruthy();
    });

    it('shows "—" when dropoffArea is null', () => {
      const deliveryNullArea: EarningsDeliveryDetail = {
        ...sampleDelivery,
        dropoffArea: null,
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryNullArea,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(screen.getByText('—')).toBeTruthy();
    });
  });

  describe('Timeline (AC-11)', () => {
    it('lists timeline events with tap time, who acted, another rider, and falls back to Update for unknown types', () => {
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(i18n.t('translations:earnings_timeline')),
      ).toBeTruthy();

      const lines = screen.getAllByTestId('earnings-timeline-line');
      expect(lines.length).toBe(sampleDelivery.timeline.length);

      // "You" actor
      expect(screen.getByText('Accepted · You')).toBeTruthy();

      // "Restaurant" actor
      expect(
        screen.getByText('Restaurant marked the food ready · Restaurant'),
      ).toBeTruthy();

      // "Dispatch" actor
      expect(screen.getByText('Update · Dispatch')).toBeTruthy();

      // "System" actor
      expect(screen.getByText('Update · System')).toBeTruthy();

      // "Another rider took it"
      expect(
        screen.getByText(i18n.t('translations:earnings_event_another_rider')),
      ).toBeTruthy();

      // Unknown event type falls back to "Update"
      expect(
        screen.getByText(i18n.t('translations:earnings_event_update')),
      ).toBeTruthy();
    });

    it('words a BOX_OVER_CAPACITY_CONFIRMED line as "Given to you past a full box" (not the generic update text)', () => {
      const deliveryWithOverCapacityEvent: EarningsDeliveryDetail = {
        ...sampleDelivery,
        timeline: [
          {
            type: 'BOX_OVER_CAPACITY_CONFIRMED',
            at: '2026-11-20T12:05:00.000Z',
            who: 'DISPATCH',
            anotherRider: false,
          },
          {
            type: 'BOX_OVER_CAPACITY_CONFIRMED',
            at: '2026-11-20T12:06:00.000Z',
            who: null,
            anotherRider: false,
          },
        ],
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithOverCapacityEvent,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      // Words "Given to you past a full box · Dispatch" when actor is DISPATCH
      expect(
        screen.getByText('Given to you past a full box · Dispatch'),
      ).toBeTruthy();

      // Words "Given to you past a full box" when actor is null
      expect(screen.getByText('Given to you past a full box')).toBeTruthy();

      // Never shows the fallback "Update" or "Update · Dispatch"
      expect(screen.queryByText('Update · Dispatch')).toBeNull();
      expect(screen.queryByText('Update')).toBeNull();
    });

    it('words an ADD_ON_JOINED line as "Another order added · System" (en) and never Update (row 146)', () => {
      const deliveryWithAddOnJoined: EarningsDeliveryDetail = {
        ...sampleDelivery,
        timeline: [
          {
            type: 'ADD_ON_JOINED',
            at: '2026-11-20T12:05:00.000Z',
            who: 'SYSTEM',
            anotherRider: false,
          },
          {
            type: 'ADD_ON_JOINED',
            at: '2026-11-20T12:06:00.000Z',
            who: null,
            anotherRider: false,
          },
        ],
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithAddOnJoined,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      // Words "Another order added · System" when actor is SYSTEM
      expect(screen.getByText('Another order added · System')).toBeTruthy();

      // Words "Another order added" when actor is null
      expect(screen.getByText('Another order added')).toBeTruthy();

      // Never shows the fallback "Update · System" or "Update"
      expect(screen.queryByText('Update · System')).toBeNull();
      expect(screen.queryByText('Update')).toBeNull();
    });

    it('words an ADD_ON_JOINED line as "Προστέθηκε παραγγελία · Σύστημα" (el) and never Ενημέρωση (row 146)', async () => {
      const deliveryWithAddOnJoined: EarningsDeliveryDetail = {
        ...sampleDelivery,
        timeline: [
          {
            type: 'ADD_ON_JOINED',
            at: '2026-11-20T12:05:00.000Z',
            who: 'SYSTEM',
            anotherRider: false,
          },
          {
            type: 'ADD_ON_JOINED',
            at: '2026-11-20T12:06:00.000Z',
            who: null,
            anotherRider: false,
          },
        ],
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithAddOnJoined,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      await act(async () => {
        await i18n.changeLanguage('el');
      });
      try {
        const { unmount } = render(<EarningsDelivery {...defaultProps} />);

        // Words "Προστέθηκε παραγγελία · Σύστημα" when actor is SYSTEM
        expect(
          screen.getByText('Προστέθηκε παραγγελία · Σύστημα'),
        ).toBeTruthy();

        // Words "Προστέθηκε παραγγελία" when actor is null
        expect(screen.getByText('Προστέθηκε παραγγελία')).toBeTruthy();

        // Never shows fallback "Ενημέρωση · Σύστημα" or "Ενημέρωση"
        expect(screen.queryByText('Ενημέρωση · Σύστημα')).toBeNull();
        expect(screen.queryByText('Ενημέρωση')).toBeNull();
        expect(screen.queryByText('Update · System')).toBeNull();
        expect(screen.queryByText('Update')).toBeNull();

        unmount();
      } finally {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it('Spec 0058 (AC-4, AC-10): words an OFFER_WITHDRAWN line as "Offer withdrawn · Dispatch" (en) and never Update', () => {
      const deliveryWithWithdrawnOffer: EarningsDeliveryDetail = {
        ...sampleDelivery,
        timeline: [
          {
            type: 'OFFER_WITHDRAWN',
            at: '2026-11-20T12:05:00.000Z',
            who: 'DISPATCH',
            anotherRider: false,
          },
          {
            type: 'OFFER_WITHDRAWN',
            at: '2026-11-20T12:06:00.000Z',
            who: null,
            anotherRider: false,
          },
          // Privacy rule: another rider's event never reveals the specific event label
          {
            type: 'OFFER_WITHDRAWN',
            at: '2026-11-20T12:07:00.000Z',
            who: null,
            anotherRider: true,
          },
        ],
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithWithdrawnOffer,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(screen.getByText('Offer withdrawn · Dispatch')).toBeTruthy();
      expect(screen.getByText('Offer withdrawn')).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:earnings_event_another_rider')),
      ).toBeTruthy();

      // Never falls back to the generic Update label
      expect(screen.queryByText('Update · Dispatch')).toBeNull();
      expect(screen.queryByText('Update')).toBeNull();
    });

    it('Spec 0058 (AC-4, AC-10): words an OFFER_WITHDRAWN line as "Απόσυρση πρότασης · Συντονισμός" (el) and never Ενημέρωση', async () => {
      const deliveryWithWithdrawnOffer: EarningsDeliveryDetail = {
        ...sampleDelivery,
        timeline: [
          {
            type: 'OFFER_WITHDRAWN',
            at: '2026-11-20T12:05:00.000Z',
            who: 'DISPATCH',
            anotherRider: false,
          },
          {
            type: 'OFFER_WITHDRAWN',
            at: '2026-11-20T12:06:00.000Z',
            who: null,
            anotherRider: false,
          },
        ],
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithWithdrawnOffer,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      await act(async () => {
        await i18n.changeLanguage('el');
      });
      try {
        const { unmount } = render(<EarningsDelivery {...defaultProps} />);

        expect(
          screen.getByText('Απόσυρση πρότασης · Συντονισμός'),
        ).toBeTruthy();
        expect(screen.getByText('Απόσυρση πρότασης')).toBeTruthy();

        // Never falls back to the generic Greek or English update label
        expect(screen.queryByText('Ενημέρωση · Συντονισμός')).toBeNull();
        expect(screen.queryByText('Ενημέρωση')).toBeNull();
        expect(screen.queryByText('Update · Dispatch')).toBeNull();
        expect(screen.queryByText('Update')).toBeNull();

        unmount();
      } finally {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    describe('Split event labels (row 194, decision 194.1)', () => {
      // All six split events plus BOX_SIZE_CHANGED (written when dispatch confirms a split).
      const splitTimelineCases: Array<{
        type: string;
        who: 'YOU' | 'DISPATCH' | 'SYSTEM';
        enLabel: string;
        enActor: string;
        elLabel: string;
        elActor: string;
      }> = [
        {
          type: 'SPLIT_REQUESTED',
          who: 'YOU',
          enLabel: 'Split asked for',
          enActor: 'You',
          elLabel: 'Αίτημα διαχωρισμού',
          elActor: 'Εσείς',
        },
        {
          type: 'SPLIT_CONFIRMED',
          who: 'DISPATCH',
          enLabel: 'Order split',
          enActor: 'Dispatch',
          elLabel: 'Διαχωρισμός',
          elActor: 'Συντονισμός',
        },
        {
          type: 'SPLIT_REFUSED',
          who: 'DISPATCH',
          enLabel: 'Split refused',
          enActor: 'Dispatch',
          elLabel: 'Απόρριψη διαχωρισμού',
          elActor: 'Συντονισμός',
        },
        {
          type: 'SPLIT_CLOSED',
          who: 'SYSTEM',
          enLabel: 'Split request closed',
          enActor: 'System',
          elLabel: 'Κλείσιμο αιτήματος διαχωρισμού',
          elActor: 'Σύστημα',
        },
        {
          type: 'PARTNER_CHARGED_FOR_SPLIT',
          who: 'SYSTEM',
          enLabel: 'Restaurant charged',
          enActor: 'System',
          elLabel: 'Χρέωση καταστήματος',
          elActor: 'Σύστημα',
        },
        {
          type: 'PARTNER_SPLIT_CHARGE_VOIDED',
          who: 'DISPATCH',
          enLabel: 'Restaurant charge cancelled',
          enActor: 'Dispatch',
          elLabel: 'Ακύρωση χρέωσης',
          elActor: 'Συντονισμός',
        },
        {
          type: 'BOX_SIZE_CHANGED',
          who: 'DISPATCH',
          enLabel: 'Size changed',
          enActor: 'Dispatch',
          elLabel: 'Αλλαγή μεγέθους',
          elActor: 'Συντονισμός',
        },
      ];

      it.each(splitTimelineCases)(
        'renders $type as "$enLabel" in English (with and without actor) and never "Update"',
        ({ type, who, enLabel, enActor }) => {
          const deliveryWithSplitEvent: EarningsDeliveryDetail = {
            ...sampleDelivery,
            timeline: [
              {
                type,
                at: '2026-11-20T12:05:00.000Z',
                who,
                anotherRider: false,
              },
              {
                type,
                at: '2026-11-20T12:06:00.000Z',
                who: null,
                anotherRider: false,
              },
            ],
          };

          (useEarningsDelivery as jest.Mock).mockReturnValue({
            data: deliveryWithSplitEvent,
            isLoading: false,
            isError: false,
            isRefetching: false,
            refetch: jest.fn(),
          });

          render(<EarningsDelivery {...defaultProps} />);

          expect(screen.getByText(`${enLabel} · ${enActor}`)).toBeTruthy();
          expect(screen.getByText(enLabel)).toBeTruthy();

          // Never falls back to the generic "Update" label
          expect(screen.queryByText(`Update · ${enActor}`)).toBeNull();
          expect(screen.queryByText('Update')).toBeNull();
        },
      );

      it.each(splitTimelineCases)(
        'renders $type as "$elLabel" in Greek (with and without actor) and never "Ενημέρωση"',
        async ({ type, who, elLabel, elActor, enActor }) => {
          const deliveryWithSplitEvent: EarningsDeliveryDetail = {
            ...sampleDelivery,
            timeline: [
              {
                type,
                at: '2026-11-20T12:05:00.000Z',
                who,
                anotherRider: false,
              },
              {
                type,
                at: '2026-11-20T12:06:00.000Z',
                who: null,
                anotherRider: false,
              },
            ],
          };

          (useEarningsDelivery as jest.Mock).mockReturnValue({
            data: deliveryWithSplitEvent,
            isLoading: false,
            isError: false,
            isRefetching: false,
            refetch: jest.fn(),
          });

          // Switch language to Greek for this test and always restore English afterward
          await act(async () => {
            await i18n.changeLanguage('el');
          });
          try {
            const { unmount } = render(<EarningsDelivery {...defaultProps} />);

            expect(screen.getByText(`${elLabel} · ${elActor}`)).toBeTruthy();
            expect(screen.getByText(elLabel)).toBeTruthy();

            // Never falls back to Greek or English generic update text
            expect(screen.queryByText(`Ενημέρωση · ${elActor}`)).toBeNull();
            expect(screen.queryByText('Ενημέρωση')).toBeNull();
            expect(screen.queryByText(`Update · ${enActor}`)).toBeNull();
            expect(screen.queryByText('Update')).toBeNull();

            unmount();
          } finally {
            await act(async () => {
              await i18n.changeLanguage('en');
            });
          }
        },
      );

      it('hides a split event label behind "Another rider took it" when anotherRider is true (en and el)', async () => {
        const deliveryWithOtherRiderSplit: EarningsDeliveryDetail = {
          ...sampleDelivery,
          timeline: [
            {
              type: 'SPLIT_REQUESTED',
              at: '2026-11-20T12:05:00.000Z',
              who: null,
              anotherRider: true,
            },
          ],
        };

        (useEarningsDelivery as jest.Mock).mockReturnValue({
          data: deliveryWithOtherRiderSplit,
          isLoading: false,
          isError: false,
          isRefetching: false,
          refetch: jest.fn(),
        });

        // English: shows generic another-rider text, never the split label or Update
        const firstRender = render(<EarningsDelivery {...defaultProps} />);
        expect(screen.getByText('Another rider took it')).toBeTruthy();
        expect(screen.queryByText('Split asked for')).toBeNull();
        expect(screen.queryByText('Update')).toBeNull();
        firstRender.unmount();

        // Greek: shows Greek another-rider text, never the split label or Ενημέρωση
        await act(async () => {
          await i18n.changeLanguage('el');
        });
        try {
          const secondRender = render(<EarningsDelivery {...defaultProps} />);
          expect(screen.getByText('Την πήρε άλλος διανομέας')).toBeTruthy();
          expect(screen.queryByText('Αίτημα διαχωρισμού')).toBeNull();
          expect(screen.queryByText('Ενημέρωση')).toBeNull();
          secondRender.unmount();
        } finally {
          await act(async () => {
            await i18n.changeLanguage('en');
          });
        }
      });

      it('still falls back to "Update" / "Ενημέρωση" when an event type has no label', async () => {
        const deliveryWithUnlabelledSplit: EarningsDeliveryDetail = {
          ...sampleDelivery,
          timeline: [
            {
              type: 'SPLIT_UNLABELLED_FUTURE_EVENT',
              at: '2026-11-20T12:05:00.000Z',
              who: 'DISPATCH',
              anotherRider: false,
            },
          ],
        };

        (useEarningsDelivery as jest.Mock).mockReturnValue({
          data: deliveryWithUnlabelledSplit,
          isLoading: false,
          isError: false,
          isRefetching: false,
          refetch: jest.fn(),
        });

        const firstRender = render(<EarningsDelivery {...defaultProps} />);
        expect(screen.getByText('Update · Dispatch')).toBeTruthy();
        firstRender.unmount();

        await act(async () => {
          await i18n.changeLanguage('el');
        });
        try {
          const secondRender = render(<EarningsDelivery {...defaultProps} />);
          expect(screen.getByText('Ενημέρωση · Συντονισμός')).toBeTruthy();
          secondRender.unmount();
        } finally {
          await act(async () => {
            await i18n.changeLanguage('en');
          });
        }
      });
    });

    it('shows "D MMM, HH:mm" on another Athens day than line before, clock only on same day, and first line shows day when differing from first job accept day (AC-11)', () => {
      // First job accepted on 2026-11-20T12:00:00Z (Athens day: 20 Nov)
      const deliveryWithMultiDayTimeline: EarningsDeliveryDetail = {
        ...sampleDelivery,
        jobs: [
          {
            acceptedAt: '2026-11-20T12:00:00.000Z',
            endedAt: '2026-11-20T12:20:00.000Z',
            endLabel: null,
            minutes: 20,
            pickupWaitSeconds: 120,
          },
        ],
        timeline: [
          // Line 0: same day as firstJob.acceptedAt (20 Nov) -> clock only
          {
            type: 'ACCEPTED',
            at: '2026-11-20T12:05:00.000Z', // 14:05 Athens
            who: 'YOU',
            anotherRider: false,
          },
          // Line 1: same day as line 0 (20 Nov) -> clock only
          {
            type: 'PICKED_UP',
            at: '2026-11-20T12:15:00.000Z', // 14:15 Athens
            who: 'YOU',
            anotherRider: false,
          },
          // Line 2: another Athens day than line 1 (23 Nov !== 20 Nov) -> "D MMM, HH:mm"
          {
            type: 'REVIEW',
            at: '2026-11-23T09:30:00.000Z', // 11:30 Athens
            who: 'DISPATCH',
            anotherRider: false,
          },
          // Line 3: same day as line 2 (23 Nov) -> clock only
          {
            type: 'DROPPED_OFF',
            at: '2026-11-23T10:00:00.000Z', // 12:00 Athens
            who: 'YOU',
            anotherRider: false,
          },
        ],
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithMultiDayTimeline,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      // Line 0 (same day as accept): clock only
      expect(screen.getByText('14:05')).toBeTruthy();
      expect(screen.queryByText('20 Nov, 14:05')).toBeNull();

      // Line 1 (same day as line 0): clock only
      expect(screen.getByText('14:15')).toBeTruthy();

      // Line 2 (another day than line 1): "D MMM, HH:mm"
      expect(screen.getByText('23 Nov, 11:30')).toBeTruthy();

      // Line 3 (same day as line 2): clock only
      expect(screen.getByText('12:00')).toBeTruthy();
      expect(screen.queryByText('23 Nov, 12:00')).toBeNull();
    });

    it('first timeline line shows its day when it is not the first job accept day (AC-11)', () => {
      // First job accepted on 2026-11-19T21:00:00Z (Athens: 23:00 Nov 19)
      // First timeline event at 2026-11-20T00:30:00Z (Athens: 02:30 Nov 20)
      const deliveryWithLateEvent: EarningsDeliveryDetail = {
        ...sampleDelivery,
        jobs: [
          {
            acceptedAt: '2026-11-19T21:00:00.000Z',
            endedAt: '2026-11-20T01:00:00.000Z',
            endLabel: null,
            minutes: 120,
            pickupWaitSeconds: 120,
          },
        ],
        timeline: [
          {
            type: 'PICKED_UP',
            at: '2026-11-20T00:30:00.000Z', // 02:30 Athens Nov 20
            who: 'YOU',
            anotherRider: false,
          },
        ],
      };

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: deliveryWithLateEvent,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      // First line differs from firstJob accept day (20 Nov vs 19 Nov): shows "D MMM, HH:mm"
      expect(screen.getByText('20 Nov, 02:30')).toBeTruthy();
    });
  });

  describe('Review button navigation (AC-10)', () => {
    it('navigates to RequestReview with deliveryId, order-code deliveryLabel, and payDay', () => {
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      const reviewButton = screen.getByText(i18n.t('translations:review_ask'));
      fireEvent.press(reviewButton);

      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: 'del-123',
          deliveryLabel: 'Souvlaki Bar · #el-123',
          payDay: '20 Nov',
        },
      );
    });
  });

  describe('One job, one date and one code (row 230)', () => {
    const fullDeliveryId = 'cmx6u22gz000mnpz3m7tz8n38';

    // Mirrors F8: handed back first, delivered on a late-night UTC accept that is 4 Dec in Athens,
    // and followed by another non-delivering hold so the delivering job is neither first nor last.
    const multiJobDelivery: EarningsDeliveryDetail = {
      ...sampleDelivery,
      deliveryId: fullDeliveryId,
      pickupName: 'R101 Kitchen',
      jobs: [
        {
          acceptedAt: '2026-12-03T10:00:00.000Z',
          endedAt: '2026-12-03T10:05:00.000Z',
          endLabel: 'HANDED_BACK',
          minutes: 5,
          pickupWaitSeconds: null,
        },
        {
          // 2026-12-03T22:30:00Z is 2026-12-04 00:30 in Athens (UTC+2), 3 Dec in UTC.
          acceptedAt: '2026-12-03T22:30:00.000Z',
          endedAt: '2026-12-03T22:55:00.000Z',
          endLabel: null,
          minutes: 25,
          pickupWaitSeconds: 60,
        },
        {
          acceptedAt: '2026-12-06T12:00:00.000Z',
          endedAt: '2026-12-06T12:10:00.000Z',
          endLabel: 'REMOVED',
          minutes: 10,
          pickupWaitSeconds: null,
        },
      ],
    };

    const renderDelivery = (data: EarningsDeliveryDetail) => {
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });
      return render(
        <EarningsDelivery
          navigation={mockNavigation}
          route={{ params: { deliveryId: data.deliveryId } } as any}
        />,
      );
    };

    it('shows "Order code" with "#" plus the last 6 chars and never the full internal id', () => {
      renderDelivery(multiJobDelivery);

      expect(screen.getByText('Order code')).toBeTruthy();
      expect(screen.getByText('#tz8n38')).toBeTruthy();
      // The full internal id must never appear anywhere on the page.
      expect(screen.queryByText(fullDeliveryId)).toBeNull();
      expect(screen.queryByText(new RegExp(fullDeliveryId))).toBeNull();
    });

    it('shows the pay day and reason for the delivering job in co-op time', () => {
      renderDelivery(multiJobDelivery);

      const payDayLine = screen.getByTestId('earnings-pay-day');
      expect(payDayLine.props.children).toBe(
        'Pay counts on the day you accepted it: 4 Dec',
      );
    });

    it('uses the last held job for the pay day when no job delivered the order', () => {
      renderDelivery({
        ...multiJobDelivery,
        jobs: [
          {
            acceptedAt: '2026-12-02T10:00:00.000Z',
            endedAt: '2026-12-02T10:05:00.000Z',
            endLabel: 'HANDED_BACK',
            minutes: 5,
            pickupWaitSeconds: null,
          },
          {
            acceptedAt: '2026-12-05T10:00:00.000Z',
            endedAt: '2026-12-05T10:15:00.000Z',
            endLabel: 'CANCELLED_AFTER_PICKUP',
            minutes: 15,
            pickupWaitSeconds: 120,
          },
        ],
      });

      const payDayLine = screen.getByTestId('earnings-pay-day');
      expect(payDayLine.props.children).toBe(
        'Pay counts on the day you accepted it: 5 Dec',
      );
    });

    it('hides the pay day line when the delivery has no jobs', () => {
      renderDelivery({
        ...multiJobDelivery,
        jobs: [],
      });

      expect(screen.queryByTestId('earnings-pay-day')).toBeNull();
      expect(screen.queryByText(/Pay counts on/)).toBeNull();
    });

    it('hides the pay day line and passes undefined payDay to RequestReview when breakdown total is 0', () => {
      // Ended job (not IN_PROGRESS) with zero earned total: only totalCents === 0 should hide the line.
      renderDelivery({
        ...multiJobDelivery,
        jobs: [
          {
            acceptedAt: '2026-12-03T10:00:00.000Z',
            endedAt: '2026-12-03T10:05:00.000Z',
            endLabel: 'HANDED_BACK',
            minutes: 5,
            pickupWaitSeconds: null,
          },
        ],
        breakdown: {
          baseFeeCents: 0,
          distanceFeeCents: 0,
          deliveryPayCents: 0,
          tipsCents: 0,
          compensations: [],
          totalCents: 0,
        },
      });

      expect(screen.queryByTestId('earnings-pay-day')).toBeNull();
      expect(screen.queryByText(/Pay counts on/)).toBeNull();

      fireEvent.press(screen.getByText(i18n.t('translations:review_ask')));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: fullDeliveryId,
          deliveryLabel: 'R101 Kitchen · #tz8n38',
          payDay: undefined,
        },
      );
    });

    it('hides the pay day line and passes undefined payDay to RequestReview when a job is still in progress', () => {
      // Positive total with an earlier ended hold and a current IN_PROGRESS hold: only stillHeld hides the line.
      renderDelivery({
        ...multiJobDelivery,
        jobs: [
          {
            acceptedAt: '2026-12-03T10:00:00.000Z',
            endedAt: '2026-12-03T10:05:00.000Z',
            endLabel: 'HANDED_BACK',
            minutes: 5,
            pickupWaitSeconds: null,
          },
          {
            acceptedAt: '2026-12-04T10:00:00.000Z',
            endedAt: null,
            endLabel: 'IN_PROGRESS',
            minutes: 10,
            pickupWaitSeconds: null,
          },
        ],
      });

      expect(screen.queryByTestId('earnings-pay-day')).toBeNull();
      expect(screen.queryByText(/Pay counts on/)).toBeNull();

      fireEvent.press(screen.getByText(i18n.t('translations:review_ask')));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: fullDeliveryId,
          deliveryLabel: 'R101 Kitchen · #tz8n38',
          payDay: undefined,
        },
      );
    });

    it('shows the pay day line and passes payDay for a delivered job with total above 0', () => {
      // Confirms hiding on zero total / IN_PROGRESS is conditional, not unconditional.
      renderDelivery({
        ...multiJobDelivery,
        jobs: [
          {
            acceptedAt: '2026-12-04T10:00:00.000Z',
            endedAt: '2026-12-04T10:20:00.000Z',
            endLabel: null,
            minutes: 20,
            pickupWaitSeconds: 60,
          },
        ],
      });

      expect(screen.getByTestId('earnings-pay-day').props.children).toBe(
        'Pay counts on the day you accepted it: 4 Dec',
      );

      fireEvent.press(screen.getByText(i18n.t('translations:review_ask')));
      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: fullDeliveryId,
          deliveryLabel: 'R101 Kitchen · #tz8n38',
          payDay: '4 Dec',
        },
      );
    });

    it('passes "<pickupName> · #<last 6>" (no date) and payDay when navigating to RequestReview', () => {
      renderDelivery(multiJobDelivery);

      fireEvent.press(screen.getByText(i18n.t('translations:review_ask')));

      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: fullDeliveryId,
          deliveryLabel: 'R101 Kitchen · #tz8n38',
          payDay: '4 Dec',
        },
      );
    });

    it('still passes "<pickupName> · #<last 6>" and undefined payDay to RequestReview when there are no jobs', () => {
      renderDelivery({
        ...multiJobDelivery,
        jobs: [],
      });

      fireEvent.press(screen.getByText(i18n.t('translations:review_ask')));

      expect(mockNavigation.navigate).toHaveBeenCalledWith(
        MainScreens.RequestReview,
        {
          deliveryId: fullDeliveryId,
          deliveryLabel: 'R101 Kitchen · #tz8n38',
          payDay: undefined,
        },
      );
    });

    it('renders the Greek order code label and Greek pay day line with {{day}} interpolated', async () => {
      // Pin the Greek translation template directly so a missing placeholder is caught.
      expect(elTranslations.earnings_pay_day).toContain('{{day}}');

      await act(async () => {
        await i18n.changeLanguage('el');
        setAppLocale('el');
      });
      try {
        const { unmount } = renderDelivery(multiJobDelivery);

        expect(screen.getByText('Κωδικός παραγγελίας')).toBeTruthy();
        expect(screen.getByText('#tz8n38')).toBeTruthy();
        expect(screen.getByTestId('earnings-pay-day').props.children).toBe(
          'Η αμοιβή μετρά στη μέρα που αποδεχτήκατε: 4 Δεκ',
        );

        unmount();
      } finally {
        await act(async () => {
          await i18n.changeLanguage('en');
          setAppLocale('en');
        });
      }
    });

    it('renders the Greek pay day line on the 1st of a month with Greek month and no "στις 1"', async () => {
      // 2026-11-30T22:30:00Z is 2026-12-01 00:30 in Europe/Athens (1st of the month), 30 Nov in UTC.
      const firstOfMonthDelivery: EarningsDeliveryDetail = {
        ...multiJobDelivery,
        jobs: [
          {
            acceptedAt: '2026-11-30T22:30:00.000Z',
            endedAt: '2026-11-30T22:55:00.000Z',
            endLabel: null,
            minutes: 25,
            pickupWaitSeconds: 60,
          },
        ],
      };

      await act(async () => {
        await i18n.changeLanguage('el');
        setAppLocale('el');
      });
      try {
        const { unmount } = renderDelivery(firstOfMonthDelivery);

        const payDayText: string =
          screen.getByTestId('earnings-pay-day').props.children;
        expect(payDayText).toBe(
          'Η αμοιβή μετρά στη μέρα που αποδεχτήκατε: 1 Δεκ',
        );
        expect(payDayText).not.toContain('στις 1');

        fireEvent.press(screen.getByText(i18n.t('translations:review_ask')));
        expect(mockNavigation.navigate).toHaveBeenCalledWith(
          MainScreens.RequestReview,
          {
            deliveryId: fullDeliveryId,
            deliveryLabel: 'R101 Kitchen · #tz8n38',
            payDay: '1 Δεκ',
          },
        );

        unmount();
      } finally {
        await act(async () => {
          await i18n.changeLanguage('en');
          setAppLocale('en');
        });
      }
    });
  });

  describe('Back navigation button', () => {
    it('calls navigation.goBack() when back button is pressed', () => {
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      const backNav = screen.getByTestId(
        'phosphor-react-native-arrow-left-bold',
      );
      fireEvent.press(backNav);

      expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    });
  });

  describe('Offline and error states (AC-10, AC-13)', () => {
    it('shows "No connection" and needs connection text (not "Delivery not found") when network error with no response', () => {
      const networkError = new AxiosError('Network Error', 'ERR_NETWORK');
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: null,
        error: networkError,
        isLoading: false,
        isError: true,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(i18n.t('translations:earnings_no_connection')),
      ).toBeTruthy();
      expect(
        screen.getByText(
          i18n.t('translations:earnings_detail_needs_connection'),
        ),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:delivery_not_found')),
      ).toBeNull();
    });

    it('shows "Delivery not found" and 2 months sentence when server answers 404', () => {
      const notFoundError = new AxiosError(
        'Not Found',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        { status: 404 } as any,
      );
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: null,
        error: notFoundError,
        isLoading: false,
        isError: true,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(i18n.t('translations:delivery_not_found')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:earnings_detail_not_found')),
      ).toBeTruthy();
    });

    it('shows "Could not load this job" and pull down to retry when server answers 500', () => {
      const serverError = new AxiosError(
        'Internal Server Error',
        'ERR_BAD_RESPONSE',
        undefined,
        undefined,
        { status: 500 } as any,
      );
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: null,
        error: serverError,
        isLoading: false,
        isError: true,
        isRefetching: false,
        refetch: jest.fn(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(
        screen.getByText(i18n.t('translations:earnings_detail_could_not_load')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:earnings_pull_to_retry')),
      ).toBeTruthy();
    });

    it('shows "No connection. As of <time>" when refetch fails over cached data', () => {
      const updatedAt = Date.parse('2026-11-20T11:46:00.000Z');
      const networkError = new AxiosError('Network Error', 'ERR_NETWORK');
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        error: networkError,
        isLoading: false,
        isError: true,
        isRefetching: false,
        refetch: jest.fn(),
        dataUpdatedAt: updatedAt,
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(screen.getByTestId('earnings-as-of')).toBeTruthy();
      expect(
        screen.getByText(
          i18n.t('translations:earnings_as_of', { time: '13:46' }),
        ),
      ).toBeTruthy();

      // Screen still shows the cached delivery details!
      expect(screen.getByText('Souvlaki Bar')).toBeTruthy();
      expect(screen.getAllByText('€5.80').length).toBeGreaterThanOrEqual(1);
    });

    it('shows "No connection. As of <time>." on first failed try (isError: false, failureCount: 1, network error)', () => {
      const updatedAt = Date.parse('2026-11-20T11:46:00.000Z');
      const networkError = new AxiosError('Network Error', 'ERR_NETWORK');
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        error: undefined,
        failureReason: networkError,
        failureCount: 1,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
        dataUpdatedAt: updatedAt,
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(screen.getByTestId('earnings-as-of')).toBeTruthy();
      expect(
        screen.getByText(
          i18n.t('translations:earnings_as_of', { time: '13:46' }),
        ),
      ).toBeTruthy();
    });

    it('shows "Could not refresh. As of <time>." when server answered 500 (isError: false, failureCount: 1)', () => {
      const updatedAt = Date.parse('2026-11-20T11:46:00.000Z');
      const serverError = new AxiosError(
        'Internal Server Error',
        'ERR_BAD_RESPONSE',
        undefined,
        undefined,
        { status: 500 } as any,
      );
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        error: undefined,
        failureReason: serverError,
        failureCount: 1,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
        dataUpdatedAt: updatedAt,
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(screen.getByTestId('earnings-as-of')).toBeTruthy();
      expect(
        screen.getByText(
          i18n.t('translations:earnings_refresh_failed_as_of', {
            time: '13:46',
          }),
        ),
      ).toBeTruthy();
    });

    it('shows no "As of" note when failureCount is 0 and isError is false', () => {
      const updatedAt = Date.parse('2026-11-20T11:46:00.000Z');
      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        error: undefined,
        failureReason: undefined,
        failureCount: 0,
        isLoading: false,
        isError: false,
        isRefetching: false,
        refetch: jest.fn(),
        dataUpdatedAt: updatedAt,
      });

      render(<EarningsDelivery {...defaultProps} />);

      expect(screen.queryByTestId('earnings-as-of')).toBeNull();
    });
  });

  describe('Pull to refresh (decision 75.43)', () => {
    it('refreshing prop is false during background refetch, true after onRefresh, and false after refetch resolves', async () => {
      let resolveRefetch!: (value?: any) => void;
      const refetchPromise = new Promise<any>(resolve => {
        resolveRefetch = resolve;
      });
      const mockRefetch = jest.fn().mockReturnValue(refetchPromise);

      (useEarningsDelivery as jest.Mock).mockReturnValue({
        data: sampleDelivery,
        isLoading: false,
        isError: false,
        isRefetching: true, // background refetch running
        refetch: mockRefetch,
        dataUpdatedAt: Date.now(),
      });

      render(<EarningsDelivery {...defaultProps} />);

      const refreshControl = screen.UNSAFE_getByType(RefreshControl);
      expect(refreshControl).toBeTruthy();
      // refreshing is false during background refetch
      expect(refreshControl.props.refreshing).toBe(false);

      // Trigger onRefresh
      act(() => {
        refreshControl.props.onRefresh();
      });

      expect(mockRefetch).toHaveBeenCalledTimes(1);
      // refreshing turns true immediately after onRefresh
      expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(
        true,
      );

      // Resolve refetch
      await act(async () => {
        resolveRefetch();
      });

      // refreshing turns false again after resolving
      expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(
        false,
      );
    });
  });
});
