import React from 'react';
import {
  render,
  screen,
  fireEvent,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { Earnings } from './Earnings';
import { useEarningsMonths } from '@app/hooks/useEarnings';
import { MainScreens } from '@app/navigation/main/types';
import { EarningsJob, EarningsMonth } from '@app/types/earnings';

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
}));
jest.mock('@app/services/reviewSeen', () => ({
  useReviewSeen: jest.fn(() => []),
}));
jest.mock('@app/components/StatementsSection/StatementsSection', () => ({
  StatementsSection: () => null,
}));

// Spec 0078 (AC-5): a past job whose customer was erased, in the list of jobs: its row says so and
// keeps the neighbourhood, the pay, the km and the minutes.
describe('Earnings, a job whose customer was erased (spec 0078, AC-5)', () => {
  const navigation: any = {
    navigate: jest.fn(),
    toggleDrawer: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
  };

  const job: EarningsJob = {
    deliveryId: 'del-1',
    acceptedAt: '2026-11-20T08:00:00.000Z', // 10:00 in Athens
    endedAt: '2026-11-20T08:20:00.000Z',
    endEventType: 'DROPPED_OFF',
    droppedOff: true,
    deliveryMoneyCents: 400,
    paidWaitSeconds: 0,
    compensations: [],
    paidKm: 2.482,
    dropoffArea: 'Νέα Ιωνία',
    pickupWaitSeconds: null,
    cancelledAfterPickup: false,
    endLabel: null,
    pickupName: 'Souvlaki House',
  };

  const erasedAt = '2026-11-20T09:00:00.000Z';

  // The job can sit under a shift or in no recorded shift; both lists draw it.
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
                jobSeconds: 1200,
                paidWaitSeconds: 0,
                unpaidSeconds: 13200,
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

  // Every text of one job's row, top to bottom, with Intl's special spaces made plain.
  const rowTexts = (index = 0): string[] =>
    within(screen.getAllByTestId('earnings-job')[index])
      .getAllByText(/.*/s)
      .map(node => [node.props.children].flat().join(''))
      .map(text => text.replace(/[  ]/g, ' '));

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

  it.each(['in a shift', 'in no shift'] as const)(
    'in English the row of a job %s keeps the neighbourhood and the pay, and says the customer is erased',
    place => {
      showJobs([{ ...job, customerErasedAt: erasedAt }], place);

      expect(rowTexts()).toEqual([
        '10:00',
        'Souvlaki House → Νέα Ιωνία',
        '2.5 km · 20 min · Customer details erased',
        '€4.00',
      ]);
    },
  );

  it('in Greek too', async () => {
    await speak('el');
    showJobs([{ ...job, customerErasedAt: erasedAt }]);

    expect(rowTexts()).toEqual([
      '10:00',
      'Souvlaki House → Νέα Ιωνία',
      '2,5 km · 20 λ. · Τα στοιχεία του πελάτη διαγράφηκαν',
      '4,00 €',
    ]);
  });

  it('says how the job ended as well, when it was not delivered', () => {
    showJobs([
      {
        ...job,
        customerErasedAt: erasedAt,
        endLabel: 'CANCELLED_AFTER_PICKUP',
      },
    ]);

    expect(rowTexts()[2]).toBe(
      `2.5 km · 20 min · ${i18n.t(
        'translations:earnings_end_cancelled_after_pickup',
      )} · Customer details erased`,
    );
  });

  it('a job with no area and no km shows dashes, never "null" or "undefined"', () => {
    showJobs([
      { ...job, customerErasedAt: erasedAt, dropoffArea: null, paidKm: null },
    ]);

    expect(rowTexts()[1]).toBe('Souvlaki House → —');
    expect(rowTexts()[2]).toBe('— · 20 min · Customer details erased');
  });

  it('the row still opens the delivery, whose pay and record are kept', () => {
    showJobs([{ ...job, customerErasedAt: erasedAt }]);
    fireEvent.press(screen.getByTestId('earnings-job'));

    expect(navigation.navigate).toHaveBeenCalledWith(
      MainScreens.EarningsDelivery,
      { deliveryId: 'del-1' },
    );
  });

  // null: the customer is still held. Absent: an older server, or an answer saved on the phone before.
  it.each([
    ['customerErasedAt null', { customerErasedAt: null }],
    ['no customerErasedAt (older server)', {}],
  ])('a job with %s looks as before', (_name, field) => {
    showJobs([{ ...job, ...field }]);

    expect(rowTexts()).toEqual([
      '10:00',
      'Souvlaki House → Νέα Ιωνία',
      '2.5 km · 20 min',
      '€4.00',
    ]);
  });

  it('only the erased job of a day says so', () => {
    showJobs([
      { ...job, customerErasedAt: erasedAt },
      {
        ...job,
        deliveryId: 'del-2',
        acceptedAt: '2026-11-20T09:00:00.000Z',
        endedAt: '2026-11-20T09:20:00.000Z',
        customerErasedAt: null,
      },
    ]);

    expect(rowTexts(0)[2]).toContain('Customer details erased');
    expect(rowTexts(1)[2]).not.toContain('Customer details erased');
  });
});
