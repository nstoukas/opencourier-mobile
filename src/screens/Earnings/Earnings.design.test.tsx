import React from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { AxiosError } from 'axios';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { Earnings } from './Earnings';
import { useEarningsMonth, useEarningsMonths } from '@app/hooks/useEarnings';
import { useCoopTotals } from '@app/hooks/useTimeWorked';
import { useHasNewReviewAnswer } from '@app/hooks/useReviewRequests';
import { queryClient } from '@app/services/queryClient';
import { QueryKeys } from '@app/utilities/queryKeys';
import { MainScreens } from '@app/navigation/main/types';
import {
  EarningsDay,
  EarningsJob,
  EarningsMonth,
  EarningsShift,
  EarningsWeek,
} from '@app/types/earnings';

// Spec 0090: Earnings in the new design. The clock is Friday 20 Nov 2026, 14:00 in Athens.

// The screen is drawn alone, with no navigator around it.
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));
jest.mock('@app/hooks/useEarnings', () => ({
  ...jest.requireActual('@app/hooks/useEarnings'),
  useEarningsMonth: jest.fn(),
  useEarningsMonths: jest.fn(),
}));
jest.mock('@app/hooks/useTimeWorked');
jest.mock('@app/hooks/useReviewRequests');

const figures = {
  workSeconds: 11520, // 3 h 12 min
  jobSeconds: 7200,
  paidWaitSeconds: 0,
  unpaidSeconds: 4320,
  moneyCents: 3200,
  unlinkedMoneyCents: 0,
  noJobMoneyCents: 0,
  centsPerHour: 1000,
  activeCentsPerHour: 1600,
  paidKm: 10,
  centsPerPaidKm: 320,
  medianPickupWaitSeconds: 120,
  pickupWaitCount: 8,
  dropOffCount: 8,
};
const nothing = {
  ...figures,
  workSeconds: 0,
  jobSeconds: 0,
  unpaidSeconds: 0,
  moneyCents: 0,
  centsPerHour: null,
  activeCentsPerHour: null,
  paidKm: 0,
  centsPerPaidKm: null,
  medianPickupWaitSeconds: null,
  pickupWaitCount: 0,
  dropOffCount: 0,
};
const day = (date: string, over: Partial<EarningsDay> = {}): EarningsDay => ({
  ...figures,
  date,
  ...over,
});
const week = (over: Partial<EarningsWeek> = {}): EarningsWeek => ({
  ...figures,
  weekStart: '2026-11-16',
  soFar: false,
  cutAtReach: false,
  ...over,
});
const job = (
  id: string,
  acceptedAt: string,
  pickupName: string,
): EarningsJob => ({
  deliveryId: id,
  acceptedAt,
  endedAt: new Date(Date.parse(acceptedAt) + 15 * 60_000).toISOString(),
  endEventType: 'DROPPED_OFF',
  droppedOff: true,
  deliveryMoneyCents: 400,
  paidWaitSeconds: 0,
  compensations: [],
  paidKm: 1,
  dropoffArea: 'Area',
  pickupWaitSeconds: null,
  cancelledAfterPickup: false,
  endLabel: null,
  pickupName,
});
const shift = (
  startedAt: string,
  endedAt: string | null,
  jobs: EarningsJob[] = [],
  over: Partial<EarningsShift> = {},
): EarningsShift => ({
  startedAt,
  startedBeforeRange: false,
  endedAt,
  onBreakSince: null,
  workSeconds: 3600,
  jobSeconds: 0,
  paidWaitSeconds: 0,
  unpaidSeconds: 3600,
  breaks: [],
  moneyCents: 0,
  lateMoneyCents: 0,
  centsPerHour: null,
  currencyCode: 'EUR',
  statusChanges: [],
  jobs,
  ...over,
});
const month = (over: Partial<EarningsMonth> = {}): EarningsMonth => ({
  month: '2026-11',
  from: '2026-11-01',
  to: '2026-11-20',
  reachFrom: '2026-09-20',
  recordedFrom: '2026-01-01T00:00:00.000Z',
  currencyCode: 'EUR',
  days: [day('2026-11-20')],
  weeks: [week()],
  shifts: [],
  jobsInNoShift: [],
  ...over,
});

const query = (data: EarningsMonth | undefined, over: object = {}) => ({
  data,
  isLoading: false,
  isFetching: false,
  isError: false,
  failureCount: 0,
  errorUpdateCount: 0,
  refetch: jest.fn().mockResolvedValue(undefined),
  dataUpdatedAt: Date.parse('2026-11-20T11:46:00.000Z'),
  ...over,
});
const offline = () => new AxiosError('Network Error', 'ERR_NETWORK');
// As React Query leaves a month whose read failed.
const failed = (over: object = {}) =>
  query(undefined, {
    isError: true,
    error: offline(),
    failureCount: 1,
    errorUpdateCount: 1,
    ...over,
  });

const serve = (...queries: object[]) =>
  (useEarningsMonths as jest.Mock).mockReturnValue(queries);

const navigation: any = {
  navigate: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};
const show = () =>
  render(<Earnings navigation={navigation} {...({} as any)} />);
const showWeek = () => {
  show();
  fireEvent.press(screen.getByTestId('earnings-mode-week'));
};

// Every Text on the screen, top to bottom, with Intl's special spaces made plain.
const texts = (): string[] =>
  screen.getAllByText(/.*/s).map(node =>
    [node.props.children]
      .flat()
      .join('')
      .replace(/[\u00a0\u202f]/g, ' ')
      .replace(/\u200a/g, ''),
  );

const greek = async () => {
  await act(async () => {
    await i18n.changeLanguage('el');
  });
  setAppLocale('el');
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-20T12:00:00.000Z'));
  jest.clearAllMocks();
  queryClient.clear();
  serve(query(month()));
  (useEarningsMonth as jest.Mock).mockReturnValue({ data: month() });
  (useCoopTotals as jest.Mock).mockReturnValue({
    data: null,
    refetch: jest.fn().mockResolvedValue(undefined),
  });
  (useHasNewReviewAnswer as jest.Mock).mockReturnValue(false);
});

afterEach(async () => {
  cleanup();
  jest.restoreAllMocks();
  jest.useRealTimers();
  await i18n.changeLanguage('en');
  setAppLocale('en');
});

describe('AC-1: the switch and the period', () => {
  it('Day and Week are tabs that say which one is chosen', () => {
    show();

    const tab = (name: string) => screen.getByRole('tab', { name });
    expect(tab('Day').props.accessibilityState.selected).toBe(true);
    expect(tab('Week').props.accessibilityState.selected).toBe(false);
    for (const name of ['Day', 'Week']) {
      expect(
        StyleSheet.flatten(tab(name).props.style).minHeight,
      ).toBeGreaterThanOrEqual(48);
    }
    fireEvent.press(tab('Week'));
    expect(tab('Week').props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('16 Nov to 22 Nov')).toBeTruthy();
  });

  it('in Greek reads «Σήμερα», «Ημέρα» and «Εβδομάδα»', async () => {
    await greek();
    show();

    expect(screen.getByText('Ημέρα')).toBeTruthy();
    expect(screen.getByText('Εβδομάδα')).toBeTruthy();
    expect(screen.getByText(/^Σήμερα, Παρασκευή 20 Νοε/)).toBeTruthy();
  });
});

describe('AC-2: a day with work has a dot in the calendar', () => {
  it('dots a day with time or money, and no other', () => {
    (useEarningsMonth as jest.Mock).mockReturnValue({
      data: month({
        days: [
          day('2026-11-17', { workSeconds: 60, moneyCents: 0 }),
          day('2026-11-18', { workSeconds: 0, moneyCents: 100 }),
          day('2026-11-19', nothing),
        ],
      }),
    });
    show();
    fireEvent.press(screen.getByTestId('earnings-period'));

    const dot = (date: string) =>
      StyleSheet.flatten(
        screen.getByTestId(`calendar-day-${date}`).findByType(View).props.style,
      ).backgroundColor;
    expect(dot('2026-11-17')).not.toBe('transparent');
    expect(dot('2026-11-18')).not.toBe('transparent');
    expect(dot('2026-11-19')).toBe('transparent');
  });
});

describe('AC-3: the total', () => {
  it('reads the money, then drop offs and time worked', () => {
    show();

    expect(screen.getByText('€32.00')).toBeTruthy();
    expect(screen.getByText('8 drop offs · 3 h 12 min worked')).toBeTruthy();
  });

  it('a week says "so far" and where it is counted from', () => {
    serve(
      query(
        month({
          reachFrom: '2026-11-18',
          weeks: [week({ soFar: true, cutAtReach: true })],
        }),
      ),
    );
    showWeek();

    expect(
      screen.getByText(
        '8 drop offs · 3 h 12 min worked · so far · counted from 18 Nov',
      ),
    ).toBeTruthy();
  });

  const otherWork = { dropOffCount: 0, noJobMoneyCents: 3200 };

  it.each([
    [
      'with time worked',
      11520,
      'Paid for other work, no deliveries · 3 h 12 min',
    ],
    ['with none', 0, 'Paid for other work, no deliveries'],
  ])(
    'money with no drop off, %s, is said as such and is never "No work"',
    (_name, workSeconds, words) => {
      serve(
        query(
          month({ days: [day('2026-11-20', { ...otherWork, workSeconds })] }),
        ),
      );
      show();

      expect(screen.getByText(words)).toBeTruthy();
      expect(screen.queryByText(/drop off|No work/)).toBeNull();
      expect(
        screen.getByText('€32.00 paid that is not linked to a job'),
      ).toBeTruthy();
    },
  );

  it('says it in Greek', async () => {
    await greek();
    serve(query(month({ days: [day('2026-11-20', otherWork)] })));
    show();

    expect(
      screen.getByText(
        /^Αμοιβή για άλλη εργασία, χωρίς παραδόσεις · 3 ώρ\. 12 λ\./,
      ),
    ).toBeTruthy();
  });
});

describe('AC-4: the four figures', () => {
  const widths = () =>
    [
      'figure-per-hour',
      'figure-per-hour-on-job',
      'figure-per-km',
      'figure-pickup-wait',
    ].map(id => StyleSheet.flatten(screen.getByTestId(id).props.style).width);

  it.each([
    [1, '50%'],
    [1.3, '50%'],
    [1.31, '100%'],
    [2, '100%'],
  ])('at letters of %s each is %s wide', (fontScale, width) => {
    jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 360, height: 800, scale: 1, fontScale });
    show();

    expect(widths()).toEqual([width, width, width, width]);
  });
});

describe('AC-4: "No work" is said only when the entry of the server is there and empty', () => {
  const noWork = () => screen.queryByText(/No work|Καμία εργασία/);
  const couldNot = () => screen.getByTestId('earnings-could-not-load');

  it.each(['day', 'week'])(
    'a %s the loaded copy does not reach is "could not be loaded", never "No work"',
    mode => {
      serve(query(month({ days: [], weeks: [] })));
      show();
      if (mode === 'week') {
        fireEvent.press(screen.getByTestId('earnings-mode-week'));
      }

      expect(noWork()).toBeNull();
      expect(
        within(couldNot()).getByText('These days could not be loaded'),
      ).toBeTruthy();
      expect(screen.queryByTestId('earnings-figures')).toBeNull();
    },
  );

  it('yesterday\'s copy, after midnight, with no signal: not "No work"', () => {
    jest.setSystemTime(new Date('2026-11-20T23:00:00.000Z')); // 21 Nov, 01:00
    serve(query(month(), { isError: true, error: offline(), failureCount: 4 }));
    show();

    expect(screen.getByText(/^Today, Saturday 21 Nov$/)).toBeTruthy();
    expect(noWork()).toBeNull();
    expect(screen.queryByTestId('earnings-figures')).toBeNull();
    expect(screen.getByTestId('earnings-needs-connection')).toBeTruthy();
    expect(
      screen.getByText('These days have not been opened on this phone yet.'),
    ).toBeTruthy();
    expect(screen.getByTestId('earnings-as-of')).toBeTruthy();
  });

  it('while that day is still being read, the grey blocks stand there', () => {
    serve(query(month({ days: [] }), { isFetching: true }));
    show();

    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(noWork()).toBeNull();
    expect(screen.queryByTestId('earnings-could-not-load')).toBeNull();
  });

  it('an empty entry reads "No work this day" in place of total and figures', () => {
    serve(query(month({ days: [day('2026-11-20', nothing)] })));
    show();

    expect(screen.getByText('No work this day')).toBeTruthy();
    expect(screen.queryByTestId('earnings-figures')).toBeNull();
    expect(screen.queryByText('€0.00')).toBeNull();
  });

  it('in Greek too', async () => {
    await greek();
    serve(query(month({ days: [] })));
    show();

    expect(noWork()).toBeNull();
    expect(
      screen.getByText(i18n.t('translations:earnings_could_not_load_days')),
    ).toBeTruthy();
  });

  it.each([
    ['there and empty', [day('2026-11-20', nothing)]],
    ['missing', [] as EarningsDay[]],
  ])(
    'with the entry %s, a shift is listed with no total above it and no "No work"',
    (_name, days) => {
      serve(
        query(
          month({ days, shifts: [shift('2026-11-20T10:00:00.000Z', null)] }),
        ),
      );
      show();

      expect(screen.getByText('Shift from 12:00, so far')).toBeTruthy();
      expect(noWork()).toBeNull();
      expect(screen.queryByTestId('earnings-figures')).toBeNull();
      expect(screen.queryByTestId('earnings-could-not-load')).toBeNull();
    },
  );

  it.each([
    ['there and empty', [day('2026-11-20', nothing)]],
    ['missing', [] as EarningsDay[]],
  ])(
    'with the entry %s, a job in no shift is listed with no total above it',
    (_name, days) => {
      serve(
        query(
          month({
            days,
            jobsInNoShift: [job('j', '2026-11-20T09:00:00.000Z', 'Loose Pita')],
          }),
        ),
      );
      show();

      expect(screen.getByText('Not in a recorded shift')).toBeTruthy();
      expect(screen.getByText('Loose Pita → Area')).toBeTruthy();
      expect(noWork()).toBeNull();
      expect(screen.queryByTestId('earnings-figures')).toBeNull();
    },
  );
});

describe('AC-5: shifts and jobs, newest first', () => {
  it('lists the later shift first, its later job first, then the jobs in no shift', () => {
    serve(
      query(
        month({
          // Oldest first, as the server sends them.
          shifts: [
            shift('2026-11-20T06:00:00.000Z', '2026-11-20T08:00:00.000Z', [
              job('a', '2026-11-20T06:10:00.000Z', 'First'),
              job('b', '2026-11-20T07:10:00.000Z', 'Second'),
            ]),
            shift('2026-11-20T09:00:00.000Z', '2026-11-20T11:00:00.000Z', [
              job('c', '2026-11-20T09:10:00.000Z', 'Third'),
            ]),
          ],
          jobsInNoShift: [
            job('d', '2026-11-20T04:00:00.000Z', 'Loose early'),
            job('e', '2026-11-20T05:00:00.000Z', 'Loose late'),
          ],
        }),
      ),
    );
    show();

    expect(
      texts().filter(text => /^Shift |→|^Not in a recorded/.test(text)),
    ).toEqual([
      'Shift 11:00 to 13:00',
      'Third → Area',
      'Shift 08:00 to 10:00',
      'Second → Area',
      'First → Area',
      'Not in a recorded shift',
      'Loose late → Area',
      'Loose early → Area',
    ]);
  });

  it('says "Started before these days" with the title closed', () => {
    serve(
      query(
        month({
          shifts: [
            shift('2026-11-20T06:00:00.000Z', '2026-11-20T08:00:00.000Z', [], {
              startedBeforeRange: true,
            }),
          ],
        }),
      ),
    );
    show();

    expect(screen.getByText('Started before these days')).toBeTruthy();
    expect(screen.queryByTestId('time-worked-shift-details')).toBeNull();
  });
});

describe('AC-6: a job row', () => {
  it('is 56 or higher and its words are not cut', () => {
    serve(
      query(
        month({
          jobsInNoShift: [job('j', '2026-11-20T09:00:00.000Z', 'Long Name')],
        }),
      ),
    );
    show();

    const row = screen.getByTestId('earnings-job');
    expect(
      StyleSheet.flatten(row.props.style).minHeight,
    ).toBeGreaterThanOrEqual(56);
    within(row)
      .getAllByText(/.*/s)
      .forEach(text => expect(text.props.numberOfLines).toBeUndefined());
  });
});

describe('AC-7: Week lists the days', () => {
  const rows = () =>
    screen.queryAllByTestId(/^earnings-day-/).map(row =>
      within(row)
        .getAllByText(/.*/s)
        .map(node => [node.props.children].flat().join('')),
    );
  const boxShown = () => screen.queryByTestId('earnings-days-missing');

  it('one row per day with work, money, a shift or a job, newest first, under "Days"', () => {
    serve(
      query(
        month({
          days: [
            day('2026-11-16', nothing),
            day('2026-11-17'),
            day('2026-11-18', { dropOffCount: 0, workSeconds: 0 }),
          ],
          shifts: [
            shift('2026-11-19T10:00:00.000Z', '2026-11-19T11:00:00.000Z'),
          ],
          jobsInNoShift: [],
        }),
      ),
    );
    showWeek();

    expect(screen.getByText('Days')).toBeTruthy();
    expect(rows()).toEqual([
      // A shift on a day with no entry has no figures to say.
      ['Thursday 19 Nov', '—', '—'],
      ['Wednesday 18 Nov', 'Paid for other work, no deliveries', '€32.00'],
      ['Tuesday 17 Nov', '8 drop offs · 3 h 12 min worked', '€32.00'],
    ]);
    // The jobs are listed in Day only, and no shift either.
    expect(screen.queryByTestId('earnings-job')).toBeNull();
    expect(screen.queryByTestId('time-worked-shift')).toBeNull();
  });

  it('lists no day before the reach, whatever the copy holds', () => {
    serve(
      query(
        month({
          reachFrom: '2026-11-18',
          days: [day('2026-11-17'), day('2026-11-18')],
        }),
      ),
    );
    showWeek();

    expect(rows().map(row => row[0])).toEqual(['Wednesday 18 Nov']);
  });

  it('a tap on a day opens that day', () => {
    serve(
      query(
        month({
          days: [day('2026-11-17', { moneyCents: 1700 })],
        }),
      ),
    );
    showWeek();

    fireEvent.press(screen.getByTestId('earnings-day-2026-11-17'));

    expect(screen.getByText('Tuesday 17 Nov')).toBeTruthy();
    expect(screen.getByText('€17.00')).toBeTruthy();
    expect(
      screen.getByRole('tab', { name: 'Day' }).props.accessibilityState
        .selected,
    ).toBe(true);
    expect(screen.queryByText('Days')).toBeNull();
  });

  // Mon 30 Nov to Sun 6 Dec; today is Thu 3 Dec.
  const november = () =>
    month({
      days: [day('2026-11-30')],
      weeks: [week({ weekStart: '2026-11-30' })],
    });
  const december = () =>
    month({
      month: '2026-12',
      days: [day('2026-12-02')],
      weeks: [week({ weekStart: '2026-11-30' })],
    });

  describe('a week over the end of a month', () => {
    beforeEach(() => {
      jest.setSystemTime(new Date('2026-12-03T10:00:00.000Z'));
    });

    it('with both months lists both and says nothing is missing', () => {
      serve(query(november()), query(december()));
      showWeek();

      expect(rows().map(row => row[0])).toEqual([
        'Wednesday 2 Dec',
        'Monday 30 Nov',
      ]);
      expect(boxShown()).toBeNull();
    });

    it('with one month not loaded: a yellow box above the days, the total still shown', () => {
      (useEarningsMonths as jest.Mock).mockImplementation((months: string[]) =>
        months.length === 2
          ? [failed(), query(december())]
          : [query(december())],
      );
      showWeek();

      const box = within(screen.getByTestId('earnings-days-missing'));
      expect(
        box.getByText('Some days of this week could not be loaded'),
      ).toBeTruthy();
      expect(box.getByText('The total includes them.')).toBeTruthy();
      expect(screen.getByTestId('earnings-figures')).toBeTruthy();
      expect(rows().map(row => row[0])).toEqual(['Wednesday 2 Dec']);
      const all = texts();
      expect(
        all.indexOf('Some days of this week could not be loaded'),
      ).toBeLessThan(all.indexOf('Days'));
      expect(
        StyleSheet.flatten(
          screen.getByTestId('earnings-days-missing').props.style,
        ).borderColor,
      ).toBe(require('@app/styles/theme').color.warning);
    });

    it('the box is in Greek in Greek', async () => {
      await greek();
      (useEarningsMonths as jest.Mock).mockImplementation((months: string[]) =>
        months.length === 2
          ? [failed(), query(december())]
          : [query(december())],
      );
      showWeek();

      expect(
        screen.getByText('Κάποιες ημέρες της εβδομάδας δεν φορτώθηκαν'),
      ).toBeTruthy();
      expect(screen.getByText('Το σύνολο τις περιλαμβάνει.')).toBeTruthy();
    });

    // November is in the state given; December is there.
    const oneMonth = (state: object) => {
      (useEarningsMonths as jest.Mock).mockImplementation((months: string[]) =>
        months.length === 2
          ? [query(undefined, state), query(december())]
          : [query(december())],
      );
      showWeek();
    };

    it.each([
      [
        'at the first failure, while it is being tried again',
        { isFetching: true, isLoading: true, failureCount: 1 },
      ],
      [
        'during a later refetch after it failed',
        { isFetching: true, isLoading: true, errorUpdateCount: 1 },
      ],
    ])('the box is shown %s', (_name, state) => {
      oneMonth(state);

      expect(boxShown()).toBeTruthy();
    });

    it('the box is not shown while the month is only loading', () => {
      oneMonth({ isFetching: true, isLoading: true });

      expect(boxShown()).toBeNull();
    });

    it('is not drawn in Day', () => {
      serve(failed(), query(december()));
      show();

      expect(boxShown()).toBeNull();
    });

    it('with both months not loaded: the page that says why, and Try again', () => {
      const first = failed();
      const second = failed();
      serve(first, second);
      showWeek();

      expect(screen.getByTestId('earnings-needs-connection')).toBeTruthy();
      expect(screen.queryByText(/No work/)).toBeNull();
      expect(boxShown()).toBeNull();
      fireEvent.press(screen.getByText('Try again'));
      expect(first.refetch).toHaveBeenCalled();
      expect(second.refetch).toHaveBeenCalled();
    });

    it('the older figures box says the time of the oldest saved month (AC-9)', () => {
      serve(
        query(november(), {
          dataUpdatedAt: Date.parse('2026-12-03T06:00:00.000Z'),
        }),
        query(december(), {
          dataUpdatedAt: Date.parse('2026-12-03T09:00:00.000Z'),
          isError: true,
          error: offline(),
        }),
      );
      showWeek();

      expect(screen.getByText('As of 08:00')).toBeTruthy();
    });
  });

  it('draws the co-op week in Week only, after the days', () => {
    (useCoopTotals as jest.Mock).mockReturnValue({
      data: {
        thisWeek: { weekStart: '2026-11-16', tooFewRiders: true },
        lastWeek: { weekStart: '2026-11-09', tooFewRiders: true },
      },
      refetch: jest.fn(),
    });
    show();

    expect(screen.queryByTestId('coop-week-card')).toBeNull();
    fireEvent.press(screen.getByTestId('earnings-mode-week'));
    const all = texts();
    expect(all.indexOf('Co-op this week')).toBeGreaterThan(
      all.indexOf('Friday 20 Nov'),
    );
  });
});

describe('AC-2: a day left on screen that falls out of reach', () => {
  const previous = () => screen.getByTestId('earnings-previous');
  const holding = (reachFrom: string) => {
    const data = month({
      reachFrom,
      days: [
        day('2026-11-17', { moneyCents: 1700 }),
        day('2026-11-18', { moneyCents: 1800 }),
        day('2026-11-20'),
      ],
    });
    queryClient.setQueryData([QueryKeys.earningsMonth, '2026-11'], data);
    serve(query(data));
  };

  it('becomes the earliest day in reach', () => {
    holding('2026-11-16');
    show();
    for (let i = 0; i < 3; i++) {
      fireEvent.press(previous());
    }
    expect(screen.getByText('Tuesday 17 Nov')).toBeTruthy();

    holding('2026-11-18');
    screen.rerender(<Earnings navigation={navigation} {...({} as any)} />);

    expect(screen.getByText('Wednesday 18 Nov')).toBeTruthy();
    expect(screen.queryByText('Tuesday 17 Nov')).toBeNull();
    expect(screen.getByText('€18.00')).toBeTruthy();
    expect(previous().props.accessibilityState.disabled).toBe(true);
  });
});

describe("AC-7: the co-op's week is drawn only with the figures", () => {
  it.each([
    ['not loaded', () => failed()],
    ['still being read', () => query(undefined, { isLoading: true })],
  ])('not while the week is %s', (_name, make) => {
    (useCoopTotals as jest.Mock).mockReturnValue({
      data: {
        thisWeek: { weekStart: '2026-11-16', tooFewRiders: true },
        lastWeek: { weekStart: '2026-11-09', tooFewRiders: true },
      },
      refetch: jest.fn(),
    });
    serve(make());
    showWeek();

    expect(screen.queryByTestId('coop-week-card')).toBeNull();
  });
});

describe('AC-8: a review request answered and not read yet', () => {
  it('a blue box above the figures opens How offers and pay work', () => {
    (useHasNewReviewAnswer as jest.Mock).mockReturnValue(true);
    show();

    const box = screen.getByTestId('earnings-new-answer');
    const all = texts();
    expect(all.indexOf('Your review request has an answer')).toBeLessThan(
      all.indexOf('€32.00'),
    );
    fireEvent.press(box);
    expect(navigation.navigate).toHaveBeenCalledWith(MainScreens.HowItWorks);
  });

  it('is not drawn when there is none', () => {
    show();
    expect(screen.queryByTestId('earnings-new-answer')).toBeNull();
  });
});

describe('AC-9: what is always drawn', () => {
  it.each([
    [
      'being read',
      () => query(undefined, { isLoading: true }),
      'loading-blocks',
    ],
    ['not loaded', () => failed(), 'earnings-needs-connection'],
  ])(
    'while the figures are %s, the header, switch, period and both end rows stand',
    (_name, make, shown) => {
      serve(make());
      show();

      expect(screen.getByTestId(shown)).toBeTruthy();
      for (const id of [
        'earnings-mode-day',
        'earnings-mode-week',
        'earnings-previous',
        'earnings-period',
        'earnings-next',
        'earnings-statements',
        'how-it-works-link',
      ]) {
        expect(screen.getByTestId(id)).toBeTruthy();
      }
      expect(screen.queryByText(/No work/)).toBeNull();
    },
  );

  it('the first read shows five grey blocks, said as "Loading"', () => {
    serve(query(undefined, { isLoading: true }));
    show();

    const blocks = screen.getByLabelText('Loading');
    expect(
      blocks.findAll(
        node =>
          typeof node.type === 'string' && node.props.style?.height === 48,
      ),
    ).toHaveLength(5);
  });

  it('an error that is not "no signal" says these days could not be loaded, with Try again', () => {
    const q = failed({ error: new Error('boom') });
    serve(q);
    show();

    fireEvent.press(
      within(screen.getByTestId('earnings-could-not-load')).getByText(
        'Try again',
      ),
    );
    expect(q.refetch).toHaveBeenCalled();
  });

  it('pulling down reads again', () => {
    const q = query(month());
    serve(q);
    show();

    act(() => {
      screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
    });
    expect(q.refetch).toHaveBeenCalled();
  });
});
