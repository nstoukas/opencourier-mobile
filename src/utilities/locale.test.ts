import moment from 'moment';
import { appLocale, setAppLocale, FALLBACK_CURRENCY, kmNumber } from './locale';
import { formatShift } from './dates';
import { coopClock } from './timeWorked';

describe('Locale and dates formatting (Row 66, Clause 4)', () => {
  describe('locale settings', () => {
    it('uses en-GB as appLocale in English and EUR as FALLBACK_CURRENCY', () => {
      setAppLocale('en');
      expect(appLocale()).toBe('en-GB');
      expect(FALLBACK_CURRENCY).toBe('EUR');
    });

    it('uses el-GR as appLocale in Greek', () => {
      setAppLocale('el');
      expect(appLocale()).toBe('el-GR');
      setAppLocale('en');
    });

    it('sets moment locale to en-gb so weeks start on Monday (not US Sunday)', () => {
      setAppLocale('en');
      expect(moment.locale()).toBe('en-gb');
      // In en-gb locale, Monday is the start of the week (day 1)
      const weekStart = moment('2026-10-27').startOf('week'); // Tuesday Oct 27
      expect(weekStart.format('dddd')).toBe('Monday');
      expect(weekStart.day()).toBe(1);
    });
  });

  describe('dates formatting', () => {
    it('formats dates with day first as "D MMM" (e.g. 27 Oct, not US Oct 27)', () => {
      setAppLocale('en');
      const formatted = moment('2026-10-27T14:30:00Z').format('D MMM');
      expect(formatted).toBe('27 Oct');
    });

    it('formatShift uses 24-hour time "HH:mm" (e.g. 14:30, not US 02:30 PM)', () => {
      expect(formatShift).toBe('HH:mm');
      const formatted = moment.utc('2026-10-27T14:30:00Z').format(formatShift);
      expect(formatted).toBe('14:30');
    });

    it('coopClock formats times in 24-hour style without AM/PM in Europe/Athens (e.g. 14:30, never 2:30 PM)', () => {
      // 12:30 UTC is 14:30 in Athens (winter time UTC+2)
      const timeMs = Date.parse('2026-10-27T12:30:00Z');
      const formatted = coopClock(timeMs);
      expect(formatted).not.toMatch(/AM|PM|am|pm/);
      expect(formatted).toBe('14:30');
    });
  });

  describe('kmNumber (Row 436)', () => {
    afterEach(() => {
      setAppLocale('en');
    });

    it('formats kilometres with a full stop and one decimal in English', () => {
      setAppLocale('en');
      expect(kmNumber(3.1)).toBe('3.1');
      expect(kmNumber(0.3)).toBe('0.3');
      expect(kmNumber(1)).toBe('1.0');
      expect(kmNumber(12.5)).toBe('12.5');
      expect(kmNumber(2.482)).toBe('2.5');
    });

    it('formats kilometres with a Greek comma and one decimal in Greek', () => {
      setAppLocale('el');
      expect(kmNumber(3.1)).toBe('3,1');
      expect(kmNumber(0.3)).toBe('0,3');
      expect(kmNumber(1)).toBe('1,0');
      expect(kmNumber(12.5)).toBe('12,5');
      expect(kmNumber(2.482)).toBe('2,5');
    });
  });
});
