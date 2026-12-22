import {
  formatWorkDuration,
  centsPerHourOf,
  counterView,
  coopClock,
  coopDate,
  coopWhen,
  addDays,
  formatShare,
} from './timeWorked';
import { CurrentTimeWorked } from '@app/types/timeWorked';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';

describe('timeWorked utilities (spec 0040, AC-10, AC-7, AC-6)', () => {
  describe('formatWorkDuration (AC-10)', () => {
    it('returns "0 min" for 0 and negative values', () => {
      expect(formatWorkDuration(0)).toBe('0 min');
      expect(formatWorkDuration(-10)).toBe('0 min');
      expect(formatWorkDuration(-3600)).toBe('0 min');
    });

    it('returns "<m> min" under an hour', () => {
      expect(formatWorkDuration(45)).toBe('0 min');
      expect(formatWorkDuration(60)).toBe('1 min');
      expect(formatWorkDuration(48 * 60)).toBe('48 min');
      expect(formatWorkDuration(48 * 60 + 35)).toBe('48 min');
      expect(formatWorkDuration(59 * 60 + 59)).toBe('59 min');
    });

    it('returns "<h> h <m> min" from an hour with no leading zero (spec 0084, AC-4)', () => {
      expect(formatWorkDuration(3600)).toBe('1 h 0 min');
      expect(formatWorkDuration(3600 + 5 * 60)).toBe('1 h 5 min');
      // 3 h 12 min = 3 * 3600 + 12 * 60 = 11520 s
      expect(formatWorkDuration(11520)).toBe('3 h 12 min');
      expect(formatWorkDuration(10 * 3600 + 45 * 60)).toBe('10 h 45 min');
    });
  });

  // Row 137: the minutes are worded in the app's language; they said "min" in Greek too.
  describe('formatWorkDuration in Greek (row 137)', () => {
    beforeEach(async () => {
      await i18n.changeLanguage('el');
    });

    afterEach(async () => {
      // jest.setup.js pins English; hand it back.
      await i18n.changeLanguage('en');
    });

    it('returns "<m> λ." under an hour, never "min"', () => {
      expect(formatWorkDuration(48 * 60)).toBe('48 λ.');
      expect(formatWorkDuration(0)).toBe('0 λ.');
      expect(formatWorkDuration(-10)).toBe('0 λ.');
      expect(formatWorkDuration(60)).toBe('1 λ.');
      expect(formatWorkDuration(59 * 60 + 59)).toBe('59 λ.');
      expect(formatWorkDuration(48 * 60)).not.toContain('min');
    });

    it('returns "<h> ώρ. <m> λ." from an hour in Greek with no leading zero (spec 0084, AC-4)', () => {
      expect(formatWorkDuration(3600)).toBe('1 ώρ. 0 λ.');
      expect(formatWorkDuration(3600 + 5 * 60)).toBe('1 ώρ. 5 λ.');
      expect(formatWorkDuration(11520)).toBe('3 ώρ. 12 λ.');
      expect(formatWorkDuration(10 * 3600 + 45 * 60)).toBe('10 ώρ. 45 λ.');
    });

    it('follows a language switch: "48 min" and "3 h 12 min" again once the app is back in English', async () => {
      expect(formatWorkDuration(48 * 60)).toBe('48 λ.');
      await i18n.changeLanguage('en');
      expect(formatWorkDuration(48 * 60)).toBe('48 min');
      expect(formatWorkDuration(11520)).toBe('3 h 12 min');
    });
  });

  describe('centsPerHourOf (AC-6, AC-10)', () => {
    it('returns null when workSeconds is under 60 s (under a minute)', () => {
      expect(centsPerHourOf(1000, 0)).toBeNull();
      expect(centsPerHourOf(1000, 59)).toBeNull();
      expect(centsPerHourOf(1000, -10)).toBeNull();
    });

    it('returns rounded cents per hour for 60 s or more', () => {
      // €38.50 (3850 cents) in 3h12 (11520 s) -> (3850 * 3600) / 11520 = 1203.125 -> 1203 cents/h
      expect(centsPerHourOf(3850, 11520)).toBe(1203);
      // €10.00 in 1 hour (3600 s) -> 1000 cents/h
      expect(centsPerHourOf(1000, 3600)).toBe(1000);
      // €0.00 in 2 minutes (120 s) -> 0 cents/h
      expect(centsPerHourOf(0, 120)).toBe(0);
      // Rounding check: 100 cents in 120 s -> (100 * 3600) / 120 = 3000
      expect(centsPerHourOf(100, 120)).toBe(3000);
    });
  });

  describe('counterView (AC-10)', () => {
    it('returns { kind: "none" } when snapshot is undefined or shift is null', () => {
      expect(counterView(undefined, 1000, 2000)).toEqual({ kind: 'none' });

      const snapshotNoShift: CurrentTimeWorked = {
        asOf: '2026-11-20T10:00:00.000Z',
        shiftBreakMinutes: 30,
        shift: null,
      };
      expect(counterView(snapshotNoShift, 1000, 2000)).toEqual({
        kind: 'none',
      });
    });

    it('for a working shift, adds phone elapsed time since fetch (fetchedAtMs to nowMs) to workSeconds and recomputes centsPerHour', () => {
      const snapshot: CurrentTimeWorked = {
        asOf: '2026-11-20T10:00:00.000Z',
        shiftBreakMinutes: 30,
        shift: {
          startedAt: '2026-11-20T07:00:00.000Z',
          onBreakSince: null,
          workSeconds: 10800, // 3 hours
          jobSeconds: 7200,
          paidWaitSeconds: 600,
          unpaidSeconds: 3000,
          moneyCents: 3850,
          centsPerHour: 1283,
          currencyCode: 'EUR',
        },
      };

      const fetchedAtMs = 1_000_000;
      // 12 minutes (720 seconds) passed on the phone since fetch
      const nowMs = fetchedAtMs + 720_000;

      const view = counterView(snapshot, fetchedAtMs, nowMs);

      expect(view).toEqual({
        kind: 'working',
        workSeconds: 10800 + 720, // 11520 (3h12)
        moneyCents: 3850,
        centsPerHour: centsPerHourOf(3850, 11520), // 1203
        currencyCode: 'EUR',
      });
    });

    it('never uses the phone clock against the server asOf (phone set wrong does not shift workSeconds)', () => {
      const snapshot: CurrentTimeWorked = {
        asOf: '2026-11-20T10:00:00.000Z',
        shiftBreakMinutes: 30,
        shift: {
          startedAt: '2026-11-20T07:00:00.000Z',
          onBreakSince: null,
          workSeconds: 3600,
          jobSeconds: 1800,
          paidWaitSeconds: 0,
          unpaidSeconds: 1800,
          moneyCents: 1500,
          centsPerHour: 1500,
          currencyCode: 'EUR',
        },
      };

      // Even if phone clock nowMs is years in the future or past relative to asOf:
      const fetchedAtMs = Date.parse('2030-01-01T00:00:00.000Z');
      const nowMs = fetchedAtMs + 60_000; // 60s elapsed on phone

      const view = counterView(snapshot, fetchedAtMs, nowMs);
      expect(view).toEqual({
        kind: 'working',
        workSeconds: 3660,
        moneyCents: 1500,
        centsPerHour: centsPerHourOf(1500, 3660),
        currencyCode: 'EUR',
      });
    });

    it('clamps negative elapsed time (phone clock set backwards after fetch) to 0', () => {
      const snapshot: CurrentTimeWorked = {
        asOf: '2026-11-20T10:00:00.000Z',
        shiftBreakMinutes: 30,
        shift: {
          startedAt: '2026-11-20T07:00:00.000Z',
          onBreakSince: null,
          workSeconds: 3600,
          jobSeconds: 1800,
          paidWaitSeconds: 0,
          unpaidSeconds: 1800,
          moneyCents: 1500,
          centsPerHour: 1500,
          currencyCode: 'EUR',
        },
      };

      const fetchedAtMs = 5000;
      const nowMs = 2000; // time jumped backwards

      const view = counterView(snapshot, fetchedAtMs, nowMs);
      expect(view).toEqual({
        kind: 'working',
        workSeconds: 3600,
        moneyCents: 1500,
        centsPerHour: 1500,
        currencyCode: 'EUR',
      });
    });

    it('on a break, computes break minutes as (asOf - onBreakSince) + elapsed since fetch', () => {
      const snapshot: CurrentTimeWorked = {
        asOf: '2026-11-20T10:05:00.000Z',
        shiftBreakMinutes: 30,
        shift: {
          startedAt: '2026-11-20T07:00:00.000Z',
          onBreakSince: '2026-11-20T10:00:00.000Z', // 5 min break at asOf
          workSeconds: 10800,
          jobSeconds: 7200,
          paidWaitSeconds: 600,
          unpaidSeconds: 3000,
          moneyCents: 3850,
          centsPerHour: 1283,
          currencyCode: 'EUR',
        },
      };

      const fetchedAtMs = 1_000_000;
      // 7 minutes (420,000 ms) passed on phone since fetch -> total break 5 + 7 = 12 minutes
      const nowMs = fetchedAtMs + 7 * 60 * 1000;

      const view = counterView(snapshot, fetchedAtMs, nowMs);
      expect(view).toEqual({
        kind: 'break',
        breakMinutes: 12,
      });
    });

    it('returns { kind: "none" } once break reaches shiftBreakMinutes', () => {
      const snapshot: CurrentTimeWorked = {
        asOf: '2026-11-20T10:05:00.000Z',
        shiftBreakMinutes: 30,
        shift: {
          startedAt: '2026-11-20T07:00:00.000Z',
          onBreakSince: '2026-11-20T10:00:00.000Z', // 5 min break at asOf
          workSeconds: 10800,
          jobSeconds: 7200,
          paidWaitSeconds: 600,
          unpaidSeconds: 3000,
          moneyCents: 3850,
          centsPerHour: 1283,
          currencyCode: 'EUR',
        },
      };

      const fetchedAtMs = 1_000_000;
      // 25 minutes passed on phone -> 5 + 25 = 30 min (limit reached)
      const nowMsLimit = fetchedAtMs + 25 * 60 * 1000;
      expect(counterView(snapshot, fetchedAtMs, nowMsLimit)).toEqual({
        kind: 'none',
      });

      // 26 minutes passed -> over limit
      const nowMsOver = fetchedAtMs + 26 * 60 * 1000;
      expect(counterView(snapshot, fetchedAtMs, nowMsOver)).toEqual({
        kind: 'none',
      });
    });
  });

  describe('coopDate (AC-7, AC-11)', () => {
    it('gives the Europe/Athens day (e.g. 23:30 UTC in winter is next day in Athens)', () => {
      // Winter: Athens is UTC+2 (EET). 2026-01-15T23:30:00Z -> 2026-01-16 01:30 in Athens.
      const winterUtc = Date.parse('2026-01-15T23:30:00.000Z');
      expect(coopDate(winterUtc)).toBe('2026-01-16');

      // Noon UTC on Jan 15 is Jan 15 in Athens.
      const winterNoonUtc = Date.parse('2026-01-15T12:00:00.000Z');
      expect(coopDate(winterNoonUtc)).toBe('2026-01-15');

      // Summer: Athens is UTC+3 (EEST). 2026-07-15T21:30:00Z -> 2026-07-16 00:30 in Athens.
      const summerUtc = Date.parse('2026-07-15T21:30:00.000Z');
      expect(coopDate(summerUtc)).toBe('2026-07-16');
    });
  });

  describe('coopClock (decision 36.48)', () => {
    it('formats a timestamp into HH:mm in Europe/Athens time, regardless of local timezone', () => {
      // 2026-11-18T22:30:00Z in winter (EET = UTC+2) is 2026-11-19 00:30 in Athens
      expect(coopClock(Date.parse('2026-11-18T22:30:00Z'))).toBe('00:30');

      // Summer: Athens is UTC+3 (EEST). 2026-07-15T21:30:00Z -> 2026-07-16 00:30 in Athens
      expect(coopClock(Date.parse('2026-07-15T21:30:00Z'))).toBe('00:30');
    });
  });

  // Row 231: a moment of a shift that may span days carries its day only when it differs.
  describe('coopWhen (row 231)', () => {
    // 2026-12-02 22:10 UTC is Thu 3 Dec 00:10 in Athens (UTC+2 in winter).
    const afterMidnight = Date.parse('2026-12-02T22:10:00Z');

    afterEach(async () => {
      // jest.setup.js pins English; hand it back after the Greek cases.
      await i18n.changeLanguage('en');
      setAppLocale('en');
    });

    it('gives the plain co-op clock time when the moment falls on sameDayAs', () => {
      expect(coopWhen(afterMidnight, '2026-12-03')).toBe('00:10');
      expect(coopWhen(Date.parse('2026-12-02T10:00:00Z'), '2026-12-02')).toBe(
        '12:00',
      );
    });

    it('puts the short day in front when the moment falls on another day', () => {
      expect(coopWhen(afterMidnight, '2026-12-02')).toBe('Thu 3 Dec 00:10');
    });

    it('always gives the day when sameDayAs is null', () => {
      expect(coopWhen(afterMidnight, null)).toBe('Thu 3 Dec 00:10');
      expect(coopWhen(Date.parse('2026-12-02T10:00:00Z'), null)).toBe(
        'Wed 2 Dec 12:00',
      );
    });

    it("uses the co-op's day (Europe/Athens), not UTC's: 22:30 UTC in winter is the next day", () => {
      const lateUtc = Date.parse('2026-01-15T22:30:00Z'); // Fri 16 Jan 00:30 in Athens
      // Same co-op day as the 16th: no day shown, though UTC still says the 15th.
      expect(coopWhen(lateUtc, '2026-01-16')).toBe('00:30');
      // Against the UTC day it is another day, and the day named is the co-op's.
      expect(coopWhen(lateUtc, '2026-01-15')).toBe('Fri 16 Jan 00:30');
    });

    it('names the day in Greek when the app speaks Greek', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');
      expect(coopWhen(afterMidnight, '2026-12-02')).toBe('Πεμ 3 Δεκ 00:10');
      expect(coopWhen(afterMidnight, '2026-12-03')).toBe('00:10');
    });
  });

  describe('addDays', () => {
    it('addDays shifts a YYYY-MM-DD date by whole days without timezone shift', () => {
      expect(addDays('2026-11-20', 0)).toBe('2026-11-20');
      expect(addDays('2026-11-20', 1)).toBe('2026-11-21');
      expect(addDays('2026-11-20', -6)).toBe('2026-11-14');
      expect(addDays('2026-11-20', -7)).toBe('2026-11-13');
    });
  });

  describe('formatShare', () => {
    it('formats a share ratio as a percentage or dash when null', () => {
      expect(formatShare(0.38)).toBe('38%');
      expect(formatShare(0.246)).toBe('25%');
      expect(formatShare(0)).toBe('0%');
      expect(formatShare(1)).toBe('100%');
      expect(formatShare(null)).toBe('—');
    });
  });
});
