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

// Spec 0078 (AC-5): a past job whose customer was erased, in the list of jobs: its row keeps the
// neighbourhood, the pay, the km and the minutes. Only the job's details say the customer was erased: the
// list is kept short (decision 46.29).
describe('Earnings, a job whose customer was erased (spec 0078, AC-5)', () => {
  const navigation: any = {
    navigate: jest.fn(),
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

  it.each([
    ['in a shift', 'en', '2.5 km · 20 min', '€4.00'],
    ['in no shift', 'en', '2.5 km · 20 min', '€4.00'],
    ['in a shift', 'el', '2,5 km · 20 λ.', '4,00 €'],
    ['in no shift', 'el', '2,5 km · 20 λ.', '4,00 €'],
  ] as const)(
    'the row of a job %s (%s) keeps the neighbourhood and the pay, and has no line about the customer',
    async (place, language, distanceAndTime, pay) => {
      await speak(language);
      showJobs([{ ...job, customerErasedAt: erasedAt }], place);

      expect(rowTexts()).toEqual([
        'Souvlaki House → Νέα Ιωνία',
        `10:00 · ${distanceAndTime}`,
        pay,
      ]);
    },
  );

  it('still says how the job ended, when it was not delivered', () => {
    showJobs([
      {
        ...job,
        customerErasedAt: erasedAt,
        endLabel: 'CANCELLED_AFTER_PICKUP',
      },
    ]);

    expect(rowTexts()[1]).toBe(
      `10:00 · 2.5 km · 20 min · ${i18n.t(
        'translations:earnings_end_cancelled_after_pickup',
      )}`,
    );
  });

  it('a job with no area and no km shows dashes, never "null" or "undefined"', () => {
    showJobs([
      { ...job, customerErasedAt: erasedAt, dropoffArea: null, paidKm: null },
    ]);

    expect(rowTexts()[0]).toBe('Souvlaki House → —');
    expect(rowTexts()[1]).toBe('10:00 · — · 20 min');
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
      'Souvlaki House → Νέα Ιωνία',
      '10:00 · 2.5 km · 20 min',
      '€4.00',
    ]);
  });
});
