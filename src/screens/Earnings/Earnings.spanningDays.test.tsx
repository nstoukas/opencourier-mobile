import React from 'react';
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { Earnings } from './Earnings';
import { useEarningsMonth, useEarningsMonths } from '@app/hooks/useEarnings';
import { useCoopTotals } from '@app/hooks/useTimeWorked';
import { useReviewRequests } from '@app/hooks/useReviewRequests';
import { useReviewSeen } from '@app/services/reviewSeen';
import { queryClient } from '@app/services/queryClient';
import {
  EarningsJob,
  EarningsMonth,
  EarningsShift,
  EarningsWeek,
} from '@app/types/earnings';

// Row 231: in the week list a shift that spans days is drawn whole once, on the earliest shown day it
// touches; each later day says only "Continues from <start day>" and lists that day's own jobs. The
// day view still draws the whole shift with its "Continues from" line. All days are the co-op's
// (Europe/Athens, UTC+2 in November). "Today" is Fri 20 Nov, so the week is Mon 16 to Sun 22 Nov.

jest.mock('@app/hooks/useEarnings', () => {
  const actual = jest.requireActual('@app/hooks/useEarnings');
  return {
    ...actual,
    useEarningsMonth: jest.fn(),
    useEarningsMonths: jest.fn(),
  };
});
jest.mock('@app/hooks/useTimeWorked');
jest.mock('@app/hooks/useReviewRequests');
jest.mock('@app/services/reviewSeen');
jest.mock('@app/components/StatementsSection/StatementsSection', () => {
  const ReactLocal = require('react');
  const { View } = require('react-native');
  return {
    StatementsSection: () =>
      ReactLocal.createElement(View, { testID: 'statements' }),
  };
});

const job = (
  id: string,
  acceptedAt: string,
  pickupName: string,
): EarningsJob => ({
  deliveryId: id,
  acceptedAt,
  endedAt: new Date(Date.parse(acceptedAt) + 20 * 60 * 1000).toISOString(),
  endEventType: 'DROPPED_OFF',
  droppedOff: true,
  deliveryMoneyCents: 400,
  paidWaitSeconds: 0,
  compensations: [],
  paidKm: 2,
  dropoffArea: 'Area',
  pickupWaitSeconds: null,
  cancelledAfterPickup: false,
  endLabel: null,
  pickupName,
});

const shiftOf = (
  startedAt: string,
  endedAt: string | null,
  jobs: EarningsJob[],
): EarningsShift => ({
  startedAt,
  startedBeforeRange: false,
  endedAt,
  onBreakSince: null,
  workSeconds: 3 * 3600,
  jobSeconds: 3600,
  paidWaitSeconds: 0,
  unpaidSeconds: 2 * 3600,
  breaks: [],
  // A figure no job row shows, so it can be counted on screen.
  moneyCents: 4321,
  lateMoneyCents: 0,
  centsPerHour: 1440,
  currencyCode: 'EUR',
  statusChanges: [],
  jobs,
});

// Mon 16 Nov 22:00 to Wed 18 Nov 03:00 Athens, a job on each of the three days.
const monToWed = shiftOf(
  '2026-11-16T20:00:00.000Z',
  '2026-11-18T01:00:00.000Z',
  [
    job('mon', '2026-11-16T20:30:00.000Z', 'Monday Grill'), // Mon 22:30
    job('tue', '2026-11-17T10:00:00.000Z', 'Tuesday Pita'), // Tue 12:00
    job('wed', '2026-11-18T00:30:00.000Z', 'Wednesday Pie'), // Wed 02:30
  ],
);

// Sun 15 Nov 22:00 (the week before) to Tue 17 Nov 03:00 Athens.
const sunToTue = shiftOf(
  '2026-11-15T20:00:00.000Z',
  '2026-11-17T01:00:00.000Z',
  [
    job('sun', '2026-11-15T21:00:00.000Z', 'Sunday Souvlaki'), // Sun 23:00
    job('mon2', '2026-11-16T09:00:00.000Z', 'Monday Grill'), // Mon 11:00
    job('tue2', '2026-11-17T00:00:00.000Z', 'Tuesday Pita'), // Tue 02:00
  ],
);

const week: EarningsWeek = {
  weekStart: '2026-11-16',
  soFar: true,
  cutAtReach: false,
  workSeconds: 10800,
  jobSeconds: 3600,
  paidWaitSeconds: 0,
  unpaidSeconds: 7200,
  moneyCents: 4321,
  unlinkedMoneyCents: 0,
  noJobMoneyCents: 0,
  centsPerHour: 1440,
  activeCentsPerHour: null,
  paidKm: 6,
  centsPerPaidKm: null,
  medianPickupWaitSeconds: null,
  pickupWaitCount: 0,
  dropOffCount: 3,
};

const monthWith = (shifts: EarningsShift[]): EarningsMonth => ({
  month: '2026-11',
  from: '2026-11-01',
  to: '2026-11-20',
  reachFrom: '2026-09-20',
  recordedFrom: '2026-10-01T00:00:00.000Z',
  currencyCode: 'EUR',
  days: [],
  weeks: [week],
  shifts,
  jobsInNoShift: [],
});

const serve = (month: EarningsMonth) => {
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
  (useEarningsMonth as jest.Mock).mockReturnValue({
    data: month,
    isLoading: false,
  });
};

const navigation: any = {
  navigate: jest.fn(),
  toggleDrawer: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

// The week list as read top to bottom: day titles, "SHIFT" for a whole shift row, the continues
// lines, and each job's restaurant.
const DAY_TITLE =
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Δευ|Τρι|Τετ|Πεμ|Παρ|Σαβ|Κυρ) \d+ \S+$/;
const readList = (): string[] => {
  const out: string[] = [];
  const walk = (node: any) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!node || typeof node !== 'object') {
      return;
    }
    const id = node.props?.testID;
    if (id === 'time-worked-shift') {
      out.push('SHIFT');
    } else if (id === 'earnings-shift-continues') {
      out.push(`CONTINUES ${textOf(node)}`);
      return;
    } else if (id === 'earnings-job') {
      const places = textOf(node).match(
        /(Monday Grill|Tuesday Pita|Wednesday Pie|Sunday Souvlaki) →/,
      );
      out.push(`JOB ${places ? places[1] : '?'}`);
      return;
    } else if (node.type === 'Text') {
      const text = textOf(node);
      if (DAY_TITLE.test(text)) {
        out.push(text);
      }
    }
    walk(node.children);
  };
  walk(screen.toJSON());
  return out;
};
const textOf = (node: any): string =>
  typeof node === 'string'
    ? node
    : Array.isArray(node)
    ? node.map(textOf).join('')
    : node && typeof node === 'object'
    ? textOf(node.children ?? [])
    : '';

describe('Row 231: a shift spanning days in the Earnings list', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-20T12:00:00.000Z')); // Fri 20 Nov 14:00 Athens
    jest.clearAllMocks();
    queryClient.clear();
    (useCoopTotals as jest.Mock).mockReturnValue({
      data: null,
      refetch: jest.fn(),
    });
    (useReviewRequests as jest.Mock).mockReturnValue({ data: { pages: [] } });
    (useReviewSeen as jest.Mock).mockReturnValue([]);
  });

  afterEach(async () => {
    cleanup();
    jest.useRealTimers();
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  const openWeek = () => {
    render(<Earnings navigation={navigation} {...({} as any)} />);
    fireEvent.press(screen.getByTestId('earnings-mode-week'));
  };

  describe('week list', () => {
    it('a shift over Mon, Tue and Wed is drawn whole once, under Monday; Tue and Wed say "Continues from"', () => {
      serve(monthWith([monToWed]));
      openWeek();

      expect(screen.getAllByTestId('time-worked-shift')).toHaveLength(1);
      expect(screen.getAllByTestId('earnings-shift-continues')).toHaveLength(2);
      // Newest day first; the whole row sits under Monday, the earliest shown day it touches.
      expect(readList()).toEqual([
        'Wed 18 Nov',
        'CONTINUES Continues from Mon 16 Nov',
        'JOB Wednesday Pie',
        'Tue 17 Nov',
        'CONTINUES Continues from Mon 16 Nov',
        'JOB Tuesday Pita',
        'Mon 16 Nov',
        'SHIFT',
        'JOB Monday Grill',
      ]);
    });

    it("the shift's own figures show once in the week, never once per day", () => {
      serve(monthWith([monToWed]));
      openWeek();

      // The week figures card shows the same total once; the shift head shows it once more.
      const totals = screen.getAllByText(/€43\.21/);
      const inShiftHead = totals.filter(node =>
        /^Mon 16 Nov 22:00 to Wed 18 Nov 03:00 · /.test(textOf(node.props)),
      );
      expect(inShiftHead).toHaveLength(1);
      expect(totals).toHaveLength(2);
    });

    it('a shift that began the Sunday before is drawn whole once, under Monday, with its "Continues from" line', () => {
      serve(monthWith([sunToTue]));
      openWeek();

      expect(screen.getAllByTestId('time-worked-shift')).toHaveLength(1);
      expect(readList()).toEqual([
        'Tue 17 Nov',
        'CONTINUES Continues from Sun 15 Nov',
        'JOB Tuesday Pita',
        'Mon 16 Nov',
        'SHIFT',
        'JOB Monday Grill',
      ]);
      // Inside the whole row, the shift says where it began (AC-6's line).
      expect(
        screen.getAllByText('Continues from Sun 15 Nov').length,
      ).toBeGreaterThanOrEqual(1);
      // The Sunday job belongs to the week before and is not listed here.
      expect(screen.queryByText(/Sunday Souvlaki/)).toBeNull();
    });

    it('each day lists only its own jobs under a spanning shift', () => {
      serve(monthWith([monToWed]));
      openWeek();

      expect(screen.getAllByText(/Monday Grill/)).toHaveLength(1);
      expect(screen.getAllByText(/Tuesday Pita/)).toHaveLength(1);
      expect(screen.getAllByText(/Wednesday Pie/)).toHaveLength(1);
      expect(screen.getAllByTestId('earnings-job')).toHaveLength(3);
    });

    it('reads the same in Greek: one whole row under Monday, «Συνέχεια από» on the later days', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');
      serve(monthWith([monToWed]));
      openWeek();

      expect(screen.getAllByTestId('time-worked-shift')).toHaveLength(1);
      expect(readList()).toEqual([
        'Τετ 18 Νοε',
        'CONTINUES Συνέχεια από Δευ 16 Νοε',
        'JOB Wednesday Pie',
        'Τρι 17 Νοε',
        'CONTINUES Συνέχεια από Δευ 16 Νοε',
        'JOB Tuesday Pita',
        'Δευ 16 Νοε',
        'SHIFT',
        'JOB Monday Grill',
      ]);
      expect(
        screen.getByText(/^Δευ 16 Νοε 22:00 – Τετ 18 Νοε 03:00 · /),
      ).toBeTruthy();
    });
  });

  describe('day view', () => {
    it('on the second day of a spanning shift the whole row shows, with "Continues from", and only that day\'s job', () => {
      jest.setSystemTime(new Date('2026-11-17T12:00:00.000Z')); // Tue 17 Nov
      serve(monthWith([monToWed]));
      render(<Earnings navigation={navigation} {...({} as any)} />);

      expect(screen.getAllByTestId('time-worked-shift')).toHaveLength(1);
      expect(screen.queryByTestId('earnings-shift-continues')).toBeNull();
      expect(screen.getByText('Continues from Mon 16 Nov')).toBeTruthy();
      expect(
        screen.getByText(/^Mon 16 Nov 22:00 to Wed 18 Nov 03:00 · /),
      ).toBeTruthy();
      expect(screen.getAllByTestId('earnings-job')).toHaveLength(1);
      expect(screen.getByText(/Tuesday Pita/)).toBeTruthy();
    });

    it('in Greek, the day view of the second day shows the whole row with «Συνέχεια από»', async () => {
      jest.setSystemTime(new Date('2026-11-17T12:00:00.000Z'));
      await i18n.changeLanguage('el');
      setAppLocale('el');
      serve(monthWith([monToWed]));
      render(<Earnings navigation={navigation} {...({} as any)} />);

      expect(screen.getAllByTestId('time-worked-shift')).toHaveLength(1);
      expect(screen.getByText('Συνέχεια από Δευ 16 Νοε')).toBeTruthy();
    });
  });
});
