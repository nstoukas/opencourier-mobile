import enTranslations from '@app/localization/en/translations';
import elTranslations from '@app/localization/el/translations';
import { setAppLocale } from './locale';
import {
  addMonths,
  asOfLabel,
  END_LABEL_KEYS,
  endLabelKey,
  formatKm,
  jobDate,
  jobMinutes,
  jobMoneyCents,
  mergeMonths,
  monthGrid,
  monthOf,
  monthsOfPeriod,
  noShiftJobOn,
  payDayOf,
  periodDates,
  shiftsOnDay,
  waitMinutes,
  weekStartOf,
} from './earnings';
import {
  EarningsDay,
  EarningsJob,
  EarningsMonth,
  EarningsShift,
  EarningsWeek,
  JobEndLabel,
} from '@app/types/earnings';

describe('earnings pure helpers (spec 0042 AC-1, AC-2, AC-5, AC-7, AC-8)', () => {
  describe('monthOf', () => {
    it('returns YYYY-MM prefix from YYYY-MM-DD date', () => {
      expect(monthOf('2026-11-20')).toBe('2026-11');
      expect(monthOf('2026-01-01')).toBe('2026-01');
    });
  });

  describe('weekStartOf (AC-5: Monday first)', () => {
    it('returns Monday for any day of the week', () => {
      // 2026-11-20 is a Friday -> Monday is 2026-11-16
      expect(weekStartOf('2026-11-20')).toBe('2026-11-16');
      // 2026-11-16 is Monday -> returns 2026-11-16
      expect(weekStartOf('2026-11-16')).toBe('2026-11-16');
      // 2026-11-22 is Sunday -> returns 2026-11-16
      expect(weekStartOf('2026-11-22')).toBe('2026-11-16');
      // 2026-11-18 is Wednesday -> returns 2026-11-16
      expect(weekStartOf('2026-11-18')).toBe('2026-11-16');
    });

    it('handles week crossing month boundary', () => {
      // 2026-12-02 is Wednesday -> Monday is 2026-11-30
      expect(weekStartOf('2026-12-02')).toBe('2026-11-30');
    });
  });

  describe('periodDates', () => {
    it('returns single date in day mode', () => {
      expect(periodDates('day', '2026-11-20')).toEqual(['2026-11-20']);
    });

    it('returns all 7 days of the week Monday to Sunday in week mode', () => {
      expect(periodDates('week', '2026-11-20')).toEqual([
        '2026-11-16',
        '2026-11-17',
        '2026-11-18',
        '2026-11-19',
        '2026-11-20',
        '2026-11-21',
        '2026-11-22',
      ]);
    });
  });

  describe('monthsOfPeriod', () => {
    it('returns one month when period is within a single month', () => {
      expect(monthsOfPeriod('day', '2026-11-20')).toEqual(['2026-11']);
      expect(monthsOfPeriod('week', '2026-11-20')).toEqual(['2026-11']);
    });

    it('returns two months when a week crosses a month boundary', () => {
      // Week of 2026-11-30 runs Mon Nov 30 to Sun Dec 6
      expect(monthsOfPeriod('week', '2026-12-01')).toEqual([
        '2026-11',
        '2026-12',
      ]);
      expect(monthsOfPeriod('week', '2026-11-30')).toEqual([
        '2026-11',
        '2026-12',
      ]);
    });
  });

  describe('mergeMonths', () => {
    const makeDay = (date: string): EarningsDay => ({
      date,
      workSeconds: 3600,
      jobSeconds: 2400,
      paidWaitSeconds: 300,
      unpaidSeconds: 900,
      moneyCents: 1500,
      unlinkedMoneyCents: 0,
      noJobMoneyCents: 0,
      centsPerHour: 1500,
      activeCentsPerHour: 2000,
      paidKm: 3.5,
      centsPerPaidKm: 429,
      medianPickupWaitSeconds: 120,
      pickupWaitCount: 1,
      dropOffCount: 1,
    });

    const makeWeek = (weekStart: string): EarningsWeek => ({
      weekStart,
      soFar: false,
      cutAtReach: false,
      workSeconds: 3600,
      jobSeconds: 2400,
      paidWaitSeconds: 300,
      unpaidSeconds: 900,
      moneyCents: 1500,
      unlinkedMoneyCents: 0,
      noJobMoneyCents: 0,
      centsPerHour: 1500,
      activeCentsPerHour: 2000,
      paidKm: 3.5,
      centsPerPaidKm: 429,
      medianPickupWaitSeconds: 120,
      pickupWaitCount: 1,
      dropOffCount: 1,
    });

    const jobA: EarningsJob = {
      deliveryId: 'del-A',
      acceptedAt: '2026-11-30T21:00:00.000Z',
      endedAt: '2026-11-30T21:30:00.000Z',
      endEventType: 'DROPPED_OFF',
      droppedOff: true,
      paidWaitSeconds: 60,
      deliveryMoneyCents: 500,
      compensations: [],
      paidKm: 2.1,
      dropoffArea: 'Center',
      pickupWaitSeconds: 60,
      cancelledAfterPickup: false,
      endLabel: null,
      pickupName: 'Taverna',
    };

    const jobB: EarningsJob = {
      deliveryId: 'del-B',
      acceptedAt: '2026-12-01T00:30:00.000Z',
      endedAt: '2026-12-01T01:00:00.000Z',
      endEventType: 'DROPPED_OFF',
      droppedOff: true,
      paidWaitSeconds: 90,
      deliveryMoneyCents: 600,
      compensations: [],
      paidKm: 3.0,
      dropoffArea: 'Port',
      pickupWaitSeconds: 90,
      cancelledAfterPickup: false,
      endLabel: null,
      pickupName: 'Pizza',
    };

    const shiftCrossing: EarningsShift = {
      startedAt: '2026-11-30T20:00:00.000Z',
      startedBeforeRange: false,
      endedAt: '2026-12-01T02:00:00.000Z',
      onBreakSince: null,
      workSeconds: 21600,
      jobSeconds: 3600,
      paidWaitSeconds: 0,
      unpaidSeconds: 18000,
      breaks: [],
      moneyCents: 1100,
      lateMoneyCents: 0,
      centsPerHour: null,
      currencyCode: 'EUR',
      statusChanges: [],
      jobs: [jobA],
    };

    it('joins days, weeks, and dedupes shifts keeping jobs of each once', () => {
      const month1: EarningsMonth = {
        month: '2026-11',
        from: '2026-11-01',
        to: '2026-11-30',
        reachFrom: '2026-09-20',
        recordedFrom: '2026-09-01T00:00:00.000Z',
        currencyCode: 'EUR',
        days: [makeDay('2026-11-30')],
        weeks: [makeWeek('2026-11-30')],
        shifts: [shiftCrossing],
        jobsInNoShift: [],
      };

      const month2: EarningsMonth = {
        month: '2026-12',
        from: '2026-12-01',
        to: '2026-12-31',
        reachFrom: '2026-09-20',
        recordedFrom: '2026-09-01T00:00:00.000Z',
        currencyCode: 'EUR',
        days: [makeDay('2026-12-01')],
        weeks: [makeWeek('2026-11-30')],
        shifts: [{ ...shiftCrossing, jobs: [jobB] }],
        jobsInNoShift: [],
      };

      const merged = mergeMonths([month1, month2]);

      expect(merged.days).toHaveLength(2);
      expect(merged.weeks).toHaveLength(1); // Deduped same weekStart
      expect(merged.shifts).toHaveLength(1);
      // The merged shift has both jobs!
      expect(merged.shifts[0].jobs).toHaveLength(2);
      expect(merged.shifts[0].jobs.map(j => j.deliveryId)).toEqual([
        'del-A',
        'del-B',
      ]);
      expect(merged.reachFrom).toBe('2026-09-20');
      expect(merged.recordedFrom).toBe('2026-09-01T00:00:00.000Z');
      expect(merged.currencyCode).toBe('EUR');
    });

    it('handles empty input gracefully', () => {
      const merged = mergeMonths([]);
      expect(merged.reachFrom).toBeNull();
      expect(merged.recordedFrom).toBeNull();
      expect(merged.currencyCode).toBe('EUR');
      expect(merged.days).toEqual([]);
      expect(merged.weeks).toEqual([]);
      expect(merged.shifts).toEqual([]);
      expect(merged.jobsInNoShift).toEqual([]);
    });

    describe('open shifts across a month boundary (row 226)', () => {
      // Partial<T> lets each test pass only the fields it cares about and fill the rest with defaults.
      const makeJob = (
        overrides: Partial<EarningsJob> &
          Pick<EarningsJob, 'deliveryId' | 'acceptedAt'>,
      ): EarningsJob => ({
        ...jobA,
        endedAt: overrides.acceptedAt,
        ...overrides,
      });

      const makeShift = (
        overrides: Partial<EarningsShift> & Pick<EarningsShift, 'startedAt'>,
      ): EarningsShift => ({
        ...shiftCrossing,
        endedAt: null,
        jobs: [],
        ...overrides,
      });

      const makeMonth = (
        overrides: Partial<EarningsMonth> &
          Pick<EarningsMonth, 'month' | 'from' | 'to'>,
      ): EarningsMonth => ({
        reachFrom: '2026-09-20',
        recordedFrom: '2026-09-01T00:00:00.000Z',
        currencyCode: 'EUR',
        days: [],
        weeks: [],
        shifts: [],
        jobsInNoShift: [],
        ...overrides,
      });

      // Review example: rider went Online on 20 Nov 10:00 Athens (08:00 UTC) and stayed Online into
      // December's first week (Mon 30 Nov to Sun 6 Dec). November reports the full 12-day shift;
      // December cuts it at its read start (Sun 29 Nov 00:00 Athens = 28 Nov 22:00 UTC), which is the
      // same window Home's hours chip uses.
      const buildOpenShiftCrossingMonths = () => {
        const novEarlyJob = makeJob({
          deliveryId: 'del-nov-20',
          acceptedAt: '2026-11-20T10:00:00.000Z',
          endedAt: '2026-11-20T10:30:00.000Z',
        });
        const nov30Job = makeJob({
          deliveryId: 'del-nov-30',
          acceptedAt: '2026-11-30T10:00:00.000Z',
          endedAt: '2026-11-30T10:30:00.000Z',
        });
        const dec1AthensJob = makeJob({
          deliveryId: 'del-dec-01-athens',
          // 22:30 UTC on 30 Nov is 00:30 on 1 Dec in Europe/Athens (UTC+2).
          acceptedAt: '2026-11-30T22:30:00.000Z',
          endedAt: '2026-11-30T23:00:00.000Z',
        });
        const dec2Job = makeJob({
          deliveryId: 'del-dec-02',
          acceptedAt: '2026-12-02T09:00:00.000Z',
          endedAt: '2026-12-02T09:30:00.000Z',
        });

        const nov = makeMonth({
          month: '2026-11',
          from: '2026-11-01',
          to: '2026-11-30',
          days: [makeDay('2026-11-30')],
          weeks: [makeWeek('2026-11-30')],
          shifts: [
            makeShift({
              startedAt: '2026-11-20T08:00:00.000Z',
              startedBeforeRange: false,
              endedAt: null,
              workSeconds: 1036800, // 12 days
              jobSeconds: 7200,
              unpaidSeconds: 1029600,
              moneyCents: 18500,
              jobs: [novEarlyJob, nov30Job],
            }),
          ],
        });

        const dec = makeMonth({
          month: '2026-12',
          from: '2026-12-01',
          to: '2026-12-02',
          days: [makeDay('2026-12-01'), makeDay('2026-12-02')],
          weeks: [makeWeek('2026-11-30')],
          shifts: [
            makeShift({
              startedAt: '2026-11-28T22:00:00.000Z', // Sun 29 Nov 00:00 Athens
              startedBeforeRange: true,
              endedAt: null,
              workSeconds: 259200, // 3 days, matching the Home chip
              jobSeconds: 1800,
              unpaidSeconds: 257400,
              moneyCents: 4200,
              jobs: [dec1AthensJob, dec2Job],
            }),
          ],
        });

        return { nov, dec };
      };

      it('lists a shift open over 24 h across the month read edge once with December figures and both jobs', () => {
        const { nov, dec } = buildOpenShiftCrossingMonths();

        const merged = mergeMonths([nov, dec]);

        expect(merged.shifts).toHaveLength(1);
        const [only] = merged.shifts;
        expect(only.startedAt).toBe('2026-11-28T22:00:00.000Z');
        expect(only.startedBeforeRange).toBe(true);
        expect(only.endedAt).toBeNull();
        expect(only.workSeconds).toBe(259200);
        expect(only.jobSeconds).toBe(1800);
        expect(only.moneyCents).toBe(4200);
        expect(only.jobs.map(j => j.deliveryId)).toEqual([
          'del-nov-20',
          'del-nov-30',
          'del-dec-01-athens',
          'del-dec-02',
        ]);
      });

      it('returns the same single shift with December figures when months arrive newer first, without mutating input', () => {
        const { nov, dec } = buildOpenShiftCrossingMonths();
        const input = [dec, nov];

        const merged = mergeMonths(input);

        // Input order must stay untouched (React Query caches may share the array).
        expect(input).toEqual([dec, nov]);
        expect(merged.shifts).toHaveLength(1);
        const [only] = merged.shifts;
        expect(only.startedAt).toBe('2026-11-28T22:00:00.000Z');
        expect(only.startedBeforeRange).toBe(true);
        expect(only.workSeconds).toBe(259200);
        expect(only.moneyCents).toBe(4200);
        expect(only.jobs.map(j => j.deliveryId)).toEqual([
          'del-nov-20',
          'del-nov-30',
          'del-dec-01-athens',
          'del-dec-02',
        ]);
        expect(merged).toEqual(mergeMonths([nov, dec]));
      });

      it('keeps the newer month figures when both months share the same startedAt', () => {
        const nov = makeMonth({
          month: '2026-11',
          from: '2026-11-01',
          to: '2026-11-30',
          shifts: [
            makeShift({
              startedAt: '2026-11-30T20:00:00.000Z',
              startedBeforeRange: false,
              endedAt: null,
              workSeconds: 7200,
              moneyCents: 500,
              jobs: [jobA],
            }),
          ],
        });

        const dec = makeMonth({
          month: '2026-12',
          from: '2026-12-01',
          to: '2026-12-31',
          shifts: [
            makeShift({
              startedAt: '2026-11-30T20:00:00.000Z',
              startedBeforeRange: false,
              endedAt: '2026-12-01T02:00:00.000Z',
              workSeconds: 21600,
              moneyCents: 1100,
              jobs: [jobB],
            }),
          ],
        });

        const merged = mergeMonths([nov, dec]);

        expect(merged.shifts).toHaveLength(1);
        expect(merged.shifts[0].startedAt).toBe('2026-11-30T20:00:00.000Z');
        expect(merged.shifts[0].endedAt).toBe('2026-12-01T02:00:00.000Z');
        expect(merged.shifts[0].workSeconds).toBe(21600);
        expect(merged.shifts[0].moneyCents).toBe(1100);
        expect(merged.shifts[0].jobs.map(j => j.deliveryId)).toEqual([
          'del-A',
          'del-B',
        ]);
      });

      it('dedupes a job that appears in both months copies of the same shift', () => {
        const sharedJob = makeJob({
          deliveryId: 'del-shared',
          acceptedAt: '2026-11-30T21:00:00.000Z',
          endedAt: '2026-11-30T21:30:00.000Z',
        });

        const nov = makeMonth({
          month: '2026-11',
          from: '2026-11-01',
          to: '2026-11-30',
          shifts: [
            makeShift({
              startedAt: '2026-11-20T08:00:00.000Z',
              endedAt: null,
              workSeconds: 900000,
              moneyCents: 12000,
              jobs: [sharedJob],
            }),
          ],
        });

        const dec = makeMonth({
          month: '2026-12',
          from: '2026-12-01',
          to: '2026-12-02',
          shifts: [
            makeShift({
              startedAt: '2026-11-28T22:00:00.000Z',
              startedBeforeRange: true,
              endedAt: null,
              workSeconds: 200000,
              moneyCents: 3000,
              jobs: [sharedJob, jobB],
            }),
          ],
        });

        const merged = mergeMonths([nov, dec]);

        expect(merged.shifts).toHaveLength(1);
        expect(merged.shifts[0].jobs.map(j => j.deliveryId)).toEqual([
          'del-shared',
          'del-B',
        ]);
      });

      it('keeps both December shifts when a stale November answer still shows the first shift open', () => {
        const novStaleJob = makeJob({
          deliveryId: 'del-nov-stale',
          acceptedAt: '2026-11-30T10:00:00.000Z',
          endedAt: '2026-11-30T10:30:00.000Z',
        });
        const decShift1Job = makeJob({
          deliveryId: 'del-dec-shift-1',
          acceptedAt: '2026-12-01T08:00:00.000Z',
          endedAt: '2026-12-01T08:30:00.000Z',
        });
        const decShift2Job = makeJob({
          deliveryId: 'del-dec-shift-2',
          acceptedAt: '2026-12-01T17:00:00.000Z',
          endedAt: '2026-12-01T17:30:00.000Z',
        });

        // Stale cached November answer: shift 1 is still open (endedAt: null), so its span reaches
        // Infinity and would overlap December's second shift too if matched a second time.
        const novStale = makeMonth({
          month: '2026-11',
          from: '2026-11-01',
          to: '2026-11-30',
          shifts: [
            makeShift({
              startedAt: '2026-11-20T08:00:00.000Z',
              startedBeforeRange: false,
              endedAt: null,
              workSeconds: 950000,
              moneyCents: 15000,
              jobs: [novStaleJob],
            }),
          ],
        });

        const decFresh = makeMonth({
          month: '2026-12',
          from: '2026-12-01',
          to: '2026-12-02',
          shifts: [
            makeShift({
              startedAt: '2026-11-28T22:00:00.000Z',
              startedBeforeRange: true,
              endedAt: '2026-12-01T10:00:00.000Z',
              workSeconds: 216000,
              moneyCents: 3600,
              jobs: [decShift1Job],
            }),
            makeShift({
              startedAt: '2026-12-01T16:00:00.000Z',
              startedBeforeRange: false,
              endedAt: null,
              workSeconds: 7200,
              moneyCents: 900,
              jobs: [decShift2Job],
            }),
          ],
        });

        const merged = mergeMonths([novStale, decFresh]);

        expect(merged.shifts).toHaveLength(2);
        expect(merged.shifts[0].startedAt).toBe('2026-11-28T22:00:00.000Z');
        expect(merged.shifts[0].endedAt).toBe('2026-12-01T10:00:00.000Z');
        expect(merged.shifts[0].workSeconds).toBe(216000);
        expect(merged.shifts[0].moneyCents).toBe(3600);
        expect(merged.shifts[0].jobs.map(j => j.deliveryId)).toEqual([
          'del-nov-stale',
          'del-dec-shift-1',
        ]);

        expect(merged.shifts[1].startedAt).toBe('2026-12-01T16:00:00.000Z');
        expect(merged.shifts[1].endedAt).toBeNull();
        expect(merged.shifts[1].workSeconds).toBe(7200);
        expect(merged.shifts[1].moneyCents).toBe(900);
        expect(merged.shifts[1].jobs.map(j => j.deliveryId)).toEqual([
          'del-dec-shift-2',
        ]);
      });

      it('keeps two non-overlapping shifts, one per month, as two separate shifts', () => {
        const novShift = makeShift({
          startedAt: '2026-11-30T08:00:00.000Z',
          endedAt: '2026-11-30T12:00:00.000Z',
          workSeconds: 14400,
          moneyCents: 2000,
          jobs: [jobA],
        });
        const decShift = makeShift({
          startedAt: '2026-12-01T08:00:00.000Z',
          endedAt: '2026-12-01T12:00:00.000Z',
          workSeconds: 14400,
          moneyCents: 2500,
          jobs: [jobB],
        });

        const nov = makeMonth({
          month: '2026-11',
          from: '2026-11-01',
          to: '2026-11-30',
          shifts: [novShift],
        });
        const dec = makeMonth({
          month: '2026-12',
          from: '2026-12-01',
          to: '2026-12-31',
          shifts: [decShift],
        });

        const merged = mergeMonths([nov, dec]);

        expect(merged.shifts).toHaveLength(2);
        expect(merged.shifts[0].startedAt).toBe('2026-11-30T08:00:00.000Z');
        expect(merged.shifts[0].moneyCents).toBe(2000);
        expect(merged.shifts[0].jobs.map(j => j.deliveryId)).toEqual(['del-A']);
        expect(merged.shifts[1].startedAt).toBe('2026-12-01T08:00:00.000Z');
        expect(merged.shifts[1].moneyCents).toBe(2500);
        expect(merged.shifts[1].jobs.map(j => j.deliveryId)).toEqual(['del-B']);
      });

      it('keeps back-to-back shifts touching at the exact same timestamp as two separate shifts', () => {
        const nov = makeMonth({
          month: '2026-11',
          from: '2026-11-01',
          to: '2026-11-30',
          shifts: [
            makeShift({
              startedAt: '2026-11-30T18:00:00.000Z',
              endedAt: '2026-11-30T22:00:00.000Z',
              workSeconds: 14400,
              moneyCents: 1800,
              jobs: [jobA],
            }),
          ],
        });
        const dec = makeMonth({
          month: '2026-12',
          from: '2026-12-01',
          to: '2026-12-31',
          shifts: [
            makeShift({
              startedAt: '2026-11-30T22:00:00.000Z',
              endedAt: '2026-12-01T02:00:00.000Z',
              workSeconds: 14400,
              moneyCents: 2200,
              jobs: [jobB],
            }),
          ],
        });

        const merged = mergeMonths([nov, dec]);

        expect(merged.shifts).toHaveLength(2);
        expect(merged.shifts[0].startedAt).toBe('2026-11-30T18:00:00.000Z');
        expect(merged.shifts[1].startedAt).toBe('2026-11-30T22:00:00.000Z');
      });

      it('keeps an earlier November shift intact when replacing a later crossing open shift', () => {
        const earlierShift = makeShift({
          startedAt: '2026-11-10T08:00:00.000Z',
          endedAt: '2026-11-10T12:00:00.000Z',
          workSeconds: 14400,
          moneyCents: 1600,
          jobs: [],
        });
        const { nov, dec } = buildOpenShiftCrossingMonths();
        nov.shifts = [earlierShift, ...nov.shifts];

        const merged = mergeMonths([nov, dec]);

        expect(merged.shifts).toHaveLength(2);
        expect(merged.shifts[0].startedAt).toBe('2026-11-10T08:00:00.000Z');
        expect(merged.shifts[1].startedAt).toBe('2026-11-28T22:00:00.000Z');
        expect(merged.shifts[1].moneyCents).toBe(4200);
      });

      it('shiftsOnDay over the merged result lists the open crossing shift once on each day in the crossing week', () => {
        const { nov, dec } = buildOpenShiftCrossingMonths();
        const merged = mergeMonths([nov, dec]);
        // Wednesday 2 Dec 2026 14:00 Athens (12:00 UTC)
        const nowMs = Date.parse('2026-12-02T12:00:00.000Z');

        const onWedDec2 = shiftsOnDay(merged.shifts, '2026-12-02', nowMs);
        expect(onWedDec2).toHaveLength(1);
        expect(onWedDec2[0].startedAt).toBe('2026-11-28T22:00:00.000Z');
        expect(onWedDec2[0].workSeconds).toBe(259200);
        expect(onWedDec2[0].moneyCents).toBe(4200);
        expect(onWedDec2[0].jobs.map(j => j.deliveryId)).toEqual([
          'del-dec-02',
        ]);

        // 22:30 UTC on 30 Nov belongs to 1 Dec on the Europe/Athens clock.
        const onTueDec1 = shiftsOnDay(merged.shifts, '2026-12-01', nowMs);
        expect(onTueDec1).toHaveLength(1);
        expect(onTueDec1[0].jobs.map(j => j.deliveryId)).toEqual([
          'del-dec-01-athens',
        ]);

        // Monday 30 Nov is inside the crossing week too and keeps only its own Athens day's job.
        const onMonNov30 = shiftsOnDay(merged.shifts, '2026-11-30', nowMs);
        expect(onMonNov30).toHaveLength(1);
        expect(onMonNov30[0].jobs.map(j => j.deliveryId)).toEqual([
          'del-nov-30',
        ]);
      });
    });
  });

  describe('jobDate (AC-2: Europe/Athens timezone)', () => {
    it('uses Athens date for accept timestamp regardless of local zone', () => {
      // 2026-11-20T22:30:00Z in Athens (UTC+2) is 2026-11-21 00:30
      expect(jobDate({ acceptedAt: '2026-11-20T22:30:00.000Z' })).toBe(
        '2026-11-21',
      );
      // 2026-11-20T21:30:00Z in Athens is 2026-11-20 23:30
      expect(jobDate({ acceptedAt: '2026-11-20T21:30:00.000Z' })).toBe(
        '2026-11-20',
      );
    });
  });

  describe('jobMoneyCents (AC-8, spec 0040 AC-6)', () => {
    it('adds deliveryMoneyCents plus all linked compensation amounts', () => {
      const job: EarningsJob = {
        deliveryId: 'del-1',
        acceptedAt: '2026-11-20T12:00:00.000Z',
        endedAt: '2026-11-20T12:20:00.000Z',
        endEventType: 'DROPPED_OFF',
        droppedOff: true,
        paidWaitSeconds: 120,
        deliveryMoneyCents: 350,
        compensations: [
          {
            id: 'c1',
            reason: 'WAITING',
            amountCents: 150,
            createdAt: '2026-11-20T12:15:00.000Z',
            addedLater: false,
          },
          {
            id: 'c2',
            reason: 'REVIEW',
            amountCents: 50,
            createdAt: '2026-11-21T10:00:00.000Z',
            addedLater: true,
          },
        ],
        paidKm: 2.0,
        dropoffArea: 'Center',
        pickupWaitSeconds: 120,
        cancelledAfterPickup: false,
        endLabel: null,
        pickupName: 'Souvlaki',
      };

      expect(jobMoneyCents(job)).toBe(350 + 150 + 50); // 550 cents
    });

    // Spec 0068 (AC-4): the server sends amountCents as 0 once a stop or Reassign payout is
    // settled into the same rider's delivery pay, and puts the original amount in settledAmountCents.
    it('equals delivery money alone when a stop payout is settled (amountCents 0, settledAmountCents set)', () => {
      const job: EarningsJob = {
        deliveryId: 'del-settled-stop',
        acceptedAt: '2026-12-11T12:00:00.000Z',
        endedAt: '2026-12-11T12:20:00.000Z',
        endEventType: 'DROPPED_OFF',
        droppedOff: true,
        paidWaitSeconds: 0,
        deliveryMoneyCents: 450,
        compensations: [
          {
            id: 'comp-stop-1',
            reason: 'DISPATCH_STOP',
            amountCents: 0,
            settledAmountCents: 307,
            createdAt: '2026-12-11T11:30:00.000Z',
            addedLater: false,
          },
        ],
        paidKm: 2.0,
        dropoffArea: 'Center',
        pickupWaitSeconds: 60,
        cancelledAfterPickup: false,
        endLabel: null,
        pickupName: 'Souvlaki',
      };

      expect(jobMoneyCents(job)).toBe(450);
    });

    it('equals delivery money alone when multiple settled stop payouts exist on the same job', () => {
      const job: EarningsJob = {
        deliveryId: 'del-two-stops',
        acceptedAt: '2026-12-11T13:00:00.000Z',
        endedAt: '2026-12-11T13:20:00.000Z',
        endEventType: 'DROPPED_OFF',
        droppedOff: true,
        paidWaitSeconds: 0,
        deliveryMoneyCents: 450,
        compensations: [
          {
            id: 'comp-stop-1',
            reason: 'DISPATCH_STOP',
            amountCents: 0,
            settledAmountCents: 307,
            createdAt: '2026-12-11T11:00:00.000Z',
            addedLater: false,
          },
          {
            id: 'comp-stop-2',
            reason: 'DISPATCH_STOP',
            amountCents: 0,
            settledAmountCents: 307,
            createdAt: '2026-12-11T12:00:00.000Z',
            addedLater: false,
          },
        ],
        paidKm: 2.0,
        dropoffArea: 'Center',
        pickupWaitSeconds: 60,
        cancelledAfterPickup: false,
        endLabel: null,
        pickupName: 'Souvlaki',
      };

      expect(jobMoneyCents(job)).toBe(450);
    });

    it('counts unsettled payouts while ignoring settledAmountCents on settled ones', () => {
      const job: EarningsJob = {
        deliveryId: 'del-mixed',
        acceptedAt: '2026-12-11T12:00:00.000Z',
        endedAt: '2026-12-11T12:25:00.000Z',
        endEventType: 'DROPPED_OFF',
        droppedOff: true,
        paidWaitSeconds: 300,
        deliveryMoneyCents: 450,
        compensations: [
          {
            id: 'comp-reassigned',
            reason: 'REASSIGNMENT',
            amountCents: 0,
            settledAmountCents: 250,
            createdAt: '2026-12-11T11:30:00.000Z',
            addedLater: false,
          },
          {
            id: 'comp-wait',
            reason: 'WAITING',
            amountCents: 80,
            settledAmountCents: null,
            createdAt: '2026-12-11T12:15:00.000Z',
            addedLater: false,
          },
        ],
        paidKm: 2.0,
        dropoffArea: 'Center',
        pickupWaitSeconds: 300,
        cancelledAfterPickup: false,
        endLabel: null,
        pickupName: 'Souvlaki',
      };

      expect(jobMoneyCents(job)).toBe(530);
    });

    it('counts an unsettled stop payout when the rider did not deliver the job', () => {
      const job: EarningsJob = {
        deliveryId: 'del-stop-only',
        acceptedAt: '2026-12-11T11:00:00.000Z',
        endedAt: '2026-12-11T11:10:00.000Z',
        endEventType: 'RETURNED_TO_WAITING',
        droppedOff: false,
        paidWaitSeconds: 0,
        deliveryMoneyCents: 0,
        compensations: [
          {
            id: 'comp-stop-unsettled',
            reason: 'DISPATCH_STOP',
            amountCents: 307,
            settledAmountCents: null,
            createdAt: '2026-12-11T11:10:00.000Z',
            addedLater: false,
          },
        ],
        paidKm: 2.0,
        dropoffArea: 'Center',
        pickupWaitSeconds: 0,
        cancelledAfterPickup: false,
        endLabel: 'ENDED',
        pickupName: 'Souvlaki',
      };

      expect(jobMoneyCents(job)).toBe(307);
    });

    it('handles an older server answer without settledAmountCents unchanged', () => {
      const job: EarningsJob = {
        deliveryId: 'del-older-server',
        acceptedAt: '2026-12-11T12:00:00.000Z',
        endedAt: '2026-12-11T12:20:00.000Z',
        endEventType: 'DROPPED_OFF',
        droppedOff: true,
        paidWaitSeconds: 0,
        deliveryMoneyCents: 450,
        compensations: [
          {
            id: 'comp-legacy',
            reason: 'DISPATCH_STOP',
            amountCents: 307,
            createdAt: '2026-12-11T11:30:00.000Z',
            addedLater: false,
          },
        ],
        paidKm: 2.0,
        dropoffArea: 'Center',
        pickupWaitSeconds: 0,
        cancelledAfterPickup: false,
        endLabel: null,
        pickupName: 'Souvlaki',
      };

      expect(jobMoneyCents(job)).toBe(757);
    });
  });

  describe('jobMinutes', () => {
    it('calculates duration from accept to end in rounded whole minutes', () => {
      expect(
        jobMinutes(
          {
            acceptedAt: '2026-11-20T12:00:00.000Z',
            endedAt: '2026-11-20T12:14:35.000Z',
          },
          0,
        ),
      ).toBe(15); // 14 min 35 sec rounds to 15 min

      expect(
        jobMinutes(
          {
            acceptedAt: '2026-11-20T12:00:00.000Z',
            endedAt: '2026-11-20T12:14:15.000Z',
          },
          0,
        ),
      ).toBe(14); // 14 min 15 sec rounds to 14 min
    });

    it('uses nowMs when job is still held (endedAt is null)', () => {
      const acceptedAt = '2026-11-20T12:00:00.000Z';
      const nowMs = Date.parse('2026-11-20T12:22:10.000Z');
      expect(jobMinutes({ acceptedAt, endedAt: null }, nowMs)).toBe(22);
    });
  });

  describe('shiftsOnDay (AC-6)', () => {
    const shift1: EarningsShift = {
      startedAt: '2026-11-19T21:00:00.000Z', // In Athens: Nov 19 23:00
      startedBeforeRange: false,
      endedAt: '2026-11-20T03:00:00.000Z', // In Athens: Nov 20 05:00
      onBreakSince: null,
      workSeconds: 21600,
      jobSeconds: 3600,
      paidWaitSeconds: 0,
      unpaidSeconds: 18000,
      breaks: [],
      moneyCents: 500,
      lateMoneyCents: 0,
      centsPerHour: null,
      currencyCode: 'EUR',
      statusChanges: [],
      jobs: [
        {
          deliveryId: 'j1',
          acceptedAt: '2026-11-19T21:30:00.000Z', // Nov 19
          endedAt: '2026-11-19T22:00:00.000Z',
          endEventType: 'DROPPED_OFF',
          droppedOff: true,
          paidWaitSeconds: 0,
          deliveryMoneyCents: 250,
          compensations: [],
          paidKm: 1.0,
          dropoffArea: 'A',
          pickupWaitSeconds: 0,
          cancelledAfterPickup: false,
          endLabel: null,
          pickupName: 'P1',
        },
        {
          deliveryId: 'j2',
          acceptedAt: '2026-11-20T01:00:00.000Z', // Nov 20
          endedAt: '2026-11-20T01:30:00.000Z',
          endEventType: 'DROPPED_OFF',
          droppedOff: true,
          paidWaitSeconds: 0,
          deliveryMoneyCents: 250,
          compensations: [],
          paidKm: 1.0,
          dropoffArea: 'B',
          pickupWaitSeconds: 0,
          cancelledAfterPickup: false,
          endLabel: null,
          pickupName: 'P2',
        },
      ],
    };

    it('returns shifts touching the day, filtering jobs to only those accepted on that day', () => {
      const resultNov20 = shiftsOnDay([shift1], '2026-11-20', 0);
      expect(resultNov20).toHaveLength(1);
      // Only j2 was accepted on Nov 20 in Athens time!
      expect(resultNov20[0].jobs).toHaveLength(1);
      expect(resultNov20[0].jobs[0].deliveryId).toBe('j2');

      const resultNov19 = shiftsOnDay([shift1], '2026-11-19', 0);
      expect(resultNov19).toHaveLength(1);
      // Only j1 was accepted on Nov 19
      expect(resultNov19[0].jobs).toHaveLength(1);
      expect(resultNov19[0].jobs[0].deliveryId).toBe('j1');
    });

    it('excludes shifts that do not touch the day', () => {
      const resultNov21 = shiftsOnDay([shift1], '2026-11-21', 0);
      expect(resultNov21).toEqual([]);
    });
  });

  describe('formatKm (AC-1, AC-8)', () => {
    it('formats km with one decimal place', () => {
      expect(formatKm(2.482)).toBe('2.5 km');
      expect(formatKm(1)).toBe('1.0 km');
      expect(formatKm(0)).toBe('0.0 km');
      expect(formatKm(0.04)).toBe('0.0 km');
      expect(formatKm(0.06)).toBe('0.1 km');
    });
  });

  describe('waitMinutes (AC-1)', () => {
    it('rounds seconds to whole minutes', () => {
      expect(waitMinutes(66)).toBe(1);
      expect(waitMinutes(119)).toBe(2);
      expect(waitMinutes(30)).toBe(1);
      expect(waitMinutes(29)).toBe(0);
      expect(waitMinutes(0)).toBe(0);
    });
  });

  describe('addMonths', () => {
    it('adds or subtracts calendar months from YYYY-MM', () => {
      expect(addMonths('2026-11', 1)).toBe('2026-12');
      expect(addMonths('2026-11', -1)).toBe('2026-10');
      expect(addMonths('2026-12', 1)).toBe('2027-01');
      expect(addMonths('2026-01', -1)).toBe('2025-12');
    });
  });

  describe('monthGrid (AC-7: Monday first, 7 cells per row)', () => {
    it('generates grid of weeks with null padding where every row has 7 cells', () => {
      const grid = monthGrid('2026-11');
      // Nov 2026 starts on Sunday (day 7 of week, so 6 nulls in first week)
      expect(grid.length).toBeGreaterThanOrEqual(4);
      for (const week of grid) {
        expect(week).toHaveLength(7);
      }

      // First week has null padding before Nov 1
      const firstWeek = grid[0];
      expect(firstWeek[0]).toBeNull(); // Monday is not Nov 1
      expect(firstWeek[6]).toBe('2026-11-01'); // Sunday is Nov 1

      // Last day of Nov 2026 is Monday Nov 30
      const lastWeek = grid[grid.length - 1];
      expect(lastWeek[0]).toBe('2026-11-30');
      expect(lastWeek[1]).toBeNull();
      expect(lastWeek[6]).toBeNull();
    });
  });

  describe('END_LABEL_KEYS (AC-8)', () => {
    it('maps all non-delivered end labels to their translation keys', () => {
      expect(END_LABEL_KEYS.CANCELLED_AFTER_PICKUP).toBe(
        'earnings_end_cancelled_after_pickup',
      );
      expect(END_LABEL_KEYS.CANCELLED).toBe('earnings_end_cancelled');
      expect(END_LABEL_KEYS.REMOVED).toBe('earnings_end_removed');
      expect(END_LABEL_KEYS.HANDED_BACK).toBe('earnings_end_handed_back');
      expect(END_LABEL_KEYS.REASSIGNED).toBe('earnings_end_reassigned');
      expect(END_LABEL_KEYS.FAILED).toBe('earnings_end_failed');
      expect(END_LABEL_KEYS.ENDED).toBe('earnings_end_ended');
      expect(END_LABEL_KEYS.IN_PROGRESS).toBe('earnings_end_in_progress');
    });
  });

  describe('endLabelKey (spec 0042 AC-8, row 299)', () => {
    const knownLabels: [JobEndLabel, string][] = [
      ['CANCELLED_AFTER_PICKUP', 'earnings_end_cancelled_after_pickup'],
      ['CANCELLED', 'earnings_end_cancelled'],
      ['REMOVED', 'earnings_end_removed'],
      ['HANDED_BACK', 'earnings_end_handed_back'],
      ['REASSIGNED', 'earnings_end_reassigned'],
      ['FAILED', 'earnings_end_failed'],
      ['ENDED', 'earnings_end_ended'],
      ['IN_PROGRESS', 'earnings_end_in_progress'],
    ];

    it('returns the back-to-waiting key when backToWaiting is true on an ENDED job', () => {
      // The server sends ENDED + backToWaiting: true so older apps still read "Ended".
      expect(endLabelKey({ endLabel: 'ENDED', backToWaiting: true })).toBe(
        'earnings_end_back_to_waiting',
      );
    });

    it.each<JobEndLabel | null>([
      null,
      'CANCELLED_AFTER_PICKUP',
      'CANCELLED',
      'REMOVED',
      'HANDED_BACK',
      'REASSIGNED',
      'FAILED',
      'ENDED',
      'IN_PROGRESS',
      // Cast simulates a label a newer server sends that this build does not know yet.
      'FUTURE_END_LABEL' as unknown as JobEndLabel,
    ])('backToWaiting: true wins over any endLabel (%s)', label => {
      expect(endLabelKey({ endLabel: label, backToWaiting: true })).toBe(
        'earnings_end_back_to_waiting',
      );
    });

    it('returns the delivered key when endLabel is null and backToWaiting is absent or false', () => {
      expect(endLabelKey({ endLabel: null })).toBe('earnings_end_delivered');
      expect(endLabelKey({ endLabel: null, backToWaiting: false })).toBe(
        'earnings_end_delivered',
      );
    });

    it.each(knownLabels)(
      'maps known label %s to %s when backToWaiting is absent or false',
      (label, expectedKey) => {
        expect(endLabelKey({ endLabel: label })).toBe(expectedKey);
        expect(endLabelKey({ endLabel: label, backToWaiting: false })).toBe(
          expectedKey,
        );
      },
    );

    it.each(['BACK_TO_WAITING', 'SOME_FUTURE_LABEL', ''])(
      'falls back to the ended key (never undefined) for unknown label %j',
      unknownLabel => {
        const label = unknownLabel as unknown as JobEndLabel;
        expect(endLabelKey({ endLabel: label })).toBe('earnings_end_ended');
        expect(endLabelKey({ endLabel: label, backToWaiting: false })).toBe(
          'earnings_end_ended',
        );
      },
    );

    it('every key endLabelKey can return exists in both English and Greek translations', () => {
      const inputs: {
        endLabel: JobEndLabel | null;
        backToWaiting?: boolean;
      }[] = [
        { endLabel: null },
        { endLabel: 'ENDED', backToWaiting: true },
        ...knownLabels.map(([endLabel]) => ({ endLabel })),
        { endLabel: 'UNKNOWN_LABEL' as unknown as JobEndLabel },
      ];

      const returnedKeys = [...new Set(inputs.map(endLabelKey))];
      // 8 known labels + delivered + backToWaiting = 10 distinct translation keys.
      expect(returnedKeys).toHaveLength(10);

      const enRecord = enTranslations as Record<string, string>;
      const elRecord = elTranslations as Record<string, string>;

      for (const key of returnedKeys) {
        expect(typeof enRecord[key]).toBe('string');
        expect(enRecord[key].trim().length).toBeGreaterThan(0);
        expect(typeof elRecord[key]).toBe('string');
        expect(elRecord[key].trim().length).toBeGreaterThan(0);
      }

      // Pin exact wording for row 299's endings in both languages.
      expect(enRecord.earnings_end_back_to_waiting).toBe('Back to waiting');
      expect(elRecord.earnings_end_back_to_waiting).toBe('Ξανά σε αναμονή');
      expect(enRecord.earnings_end_reassigned).toBe('Reassigned');
      expect(elRecord.earnings_end_reassigned).toBe('Ανατέθηκε αλλού');
      expect(enRecord.earnings_end_ended).toBe('Ended');
      expect(elRecord.earnings_end_ended).toBe('Τελείωσε');
      expect(enRecord.earnings_end_delivered).toBe('Delivered');
      expect(elRecord.earnings_end_delivered).toBe('Παραδόθηκε');
    });
  });

  describe('noShiftJobOn (AC-8: Week view keeps day with job in no shift)', () => {
    it('matches a job to its Athens day (22:30 UTC belongs to the next Athens day)', () => {
      // 2026-11-19 22:30 UTC is 2026-11-20 00:30 in Athens (UTC+2 in November)
      const job: EarningsJob = {
        deliveryId: 'del-no-shift',
        acceptedAt: '2026-11-19T22:30:00.000Z',
        endedAt: '2026-11-19T23:00:00.000Z',
        endEventType: 'DROPPED_OFF',
        droppedOff: true,
        deliveryMoneyCents: 0,
        paidWaitSeconds: 0,
        compensations: [],
        paidKm: 2.0,
        dropoffArea: 'Exarcheia',
        pickupWaitSeconds: 60,
        cancelledAfterPickup: false,
        endLabel: null,
        pickupName: 'Test Resto',
      };

      expect(noShiftJobOn([job], '2026-11-20')).toBe(true);
      expect(noShiftJobOn([job], '2026-11-19')).toBe(false);
      expect(noShiftJobOn([job], '2026-11-21')).toBe(false);
    });

    it('returns false when no jobs fall on the given date', () => {
      expect(noShiftJobOn([], '2026-11-20')).toBe(false);
    });
  });

  describe('asOfLabel (AC-13)', () => {
    it('returns "HH:mm" when savedAt is on the same Athens day as now', () => {
      // Both on 2026-11-20 in Athens (UTC+2)
      // savedAt: 11:46 UTC = 13:46 Athens
      const savedAt = Date.parse('2026-11-20T11:46:00.000Z');
      const now = Date.parse('2026-11-20T14:00:00.000Z');

      expect(asOfLabel(savedAt, now)).toBe('13:46');
    });

    it('returns "D MMM, HH:mm" when savedAt is on an earlier Athens day than now', () => {
      // savedAt: 2026-11-19 21:00 UTC = 2026-11-19 23:00 Athens
      // now: 2026-11-20 08:00 UTC = 2026-11-20 10:00 Athens
      const savedAt = Date.parse('2026-11-19T21:00:00.000Z');
      const now = Date.parse('2026-11-20T08:00:00.000Z');

      expect(asOfLabel(savedAt, now)).toBe('19 Nov, 23:00');
    });
  });

  describe('payDayOf (row 230: one job, one date and one code)', () => {
    it('returns the accept day ("D MMM") of a single delivering job', () => {
      expect(
        payDayOf([{ acceptedAt: '2026-12-04T08:43:00.000Z', endLabel: null }]),
      ).toBe('4 Dec');
    });

    it('picks the delivering job (endLabel null) even when it is neither first nor last', () => {
      const jobs = [
        {
          acceptedAt: '2026-12-02T10:00:00.000Z',
          endLabel: 'HANDED_BACK' as const,
        },
        { acceptedAt: '2026-12-04T10:43:00.000Z', endLabel: null },
        {
          acceptedAt: '2026-12-06T12:00:00.000Z',
          endLabel: 'REMOVED' as const,
        },
      ];

      expect(payDayOf(jobs)).toBe('4 Dec');
    });

    it('picks the delivering job when earlier holds were handed back on an earlier day', () => {
      // Mirrors rider finding F8: handed back on 3 Dec and 4 Dec, then delivered from a 4 Dec accept.
      const jobs = [
        {
          acceptedAt: '2026-12-03T21:51:00.000Z',
          endLabel: 'HANDED_BACK' as const,
        },
        {
          acceptedAt: '2026-12-04T08:23:00.000Z',
          endLabel: 'HANDED_BACK' as const,
        },
        { acceptedAt: '2026-12-04T08:43:00.000Z', endLabel: null },
      ];

      expect(payDayOf(jobs)).toBe('4 Dec');
    });

    it('falls back to the last job held when no job delivered the order', () => {
      const jobs = [
        {
          acceptedAt: '2026-12-02T10:00:00.000Z',
          endLabel: 'HANDED_BACK' as const,
        },
        {
          acceptedAt: '2026-12-03T10:00:00.000Z',
          endLabel: 'REASSIGNED' as const,
        },
        {
          acceptedAt: '2026-12-05T10:00:00.000Z',
          endLabel: 'CANCELLED_AFTER_PICKUP' as const,
        },
      ];

      expect(payDayOf(jobs)).toBe('5 Dec');
    });

    it('returns null when the delivery has no jobs', () => {
      expect(payDayOf([])).toBeNull();
    });

    it('uses co-op time (Europe/Athens) rather than the machine timezone', () => {
      // 2026-12-03T22:30:00Z is 2026-12-04 00:30 in Athens (UTC+2), but 3 Dec in UTC.
      expect(
        payDayOf([{ acceptedAt: '2026-12-03T22:30:00.000Z', endLabel: null }]),
      ).toBe('4 Dec');

      // 2026-12-03T21:30:00Z is 2026-12-03 23:30 in Athens (still 3 Dec).
      expect(
        payDayOf([{ acceptedAt: '2026-12-03T21:30:00.000Z', endLabel: null }]),
      ).toBe('3 Dec');
    });

    it('formats the 1st of a month with the Greek month name under Greek locale', () => {
      // 2026-11-30T22:30:00Z is 2026-12-01 00:30 in Europe/Athens (1st of December), 30 Nov in UTC.
      setAppLocale('el');
      try {
        expect(
          payDayOf([
            { acceptedAt: '2026-11-30T22:30:00.000Z', endLabel: null },
          ]),
        ).toBe('1 Δεκ');
      } finally {
        setAppLocale('en');
      }
    });

    it('treats a back-to-waiting job (ENDED + backToWaiting) the same as ENDED for pay day', () => {
      // A job put back to waiting is not a delivering job: a later delivering job still wins.
      expect(
        payDayOf([
          {
            acceptedAt: '2026-12-03T10:00:00.000Z',
            endLabel: 'ENDED',
            backToWaiting: true,
          } as { acceptedAt: string; endLabel: JobEndLabel | null },
          {
            acceptedAt: '2026-12-04T10:00:00.000Z',
            endLabel: null,
          },
        ]),
      ).toBe('4 Dec');

      // When no job delivered the order, it falls back to the last job held (matching ENDED without the flag).
      const withoutFlag = payDayOf([
        { acceptedAt: '2026-12-03T10:00:00.000Z', endLabel: 'ENDED' },
      ]);
      const withFlag = payDayOf([
        {
          acceptedAt: '2026-12-03T10:00:00.000Z',
          endLabel: 'ENDED',
          backToWaiting: true,
        } as { acceptedAt: string; endLabel: JobEndLabel | null },
      ]);
      expect(withFlag).toBe('3 Dec');
      expect(withFlag).toBe(withoutFlag);
    });
  });
});
