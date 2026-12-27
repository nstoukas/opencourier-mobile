import moment from 'moment';
import { coopClock, coopDate } from '@app/utilities/timeWorked';

// Row 237 (test round F14): dates the rider reads, in the app's language and on the co-op's clock
// (Europe/Athens), never the raw "2026-11" or "2026-11-28" the server sends. Month and day names come
// from moment's locale, which `setAppLocale` (locale.ts) switches with the app's language.

/** A statement month, "2026-11", as "Νοέμβριος 2026" or "November 2026"; anything else as it came. */
export const monthLabel = (month: string): string => {
  const parsed = moment(month, 'YYYY-MM', true);
  return parsed.isValid() ? parsed.format('MMMM YYYY') : month;
};

/**
 * A text that starts with a statement month, such as "2026-10 PDF" in the account record, with the month
 * worded: "Οκτώβριος 2026 PDF". Anything else as it came.
 */
export const withMonthLabel = (text: string): string => {
  const match = /^(\d{4}-\d{2})(\b.*)$/.exec(text);
  return match ? `${monthLabel(match[1])}${match[2]}` : text;
};

/** A moment as "28 Νοεμβρίου 2026, 14:05" or "28 November 2026, 14:05", on the co-op's clock. */
export const coopDayAndClock = (ms: number): string =>
  `${moment(coopDate(ms), 'YYYY-MM-DD').format('D MMMM YYYY')}, ${coopClock(
    ms,
  )}`;

/** The day of a moment as "20/12", and "20/12/2025" for another year, on the co-op's clock. */
export const coopDayOf = (ms: number): string => {
  const [year, month, day] = coopDate(ms).split('-');
  const thisYear = coopDate(Date.now()).startsWith(`${year}-`);
  return thisYear ? `${day}/${month}` : `${day}/${month}/${year}`;
};

/** A day, "2026-12-22", as "Τρίτη 22 Δεκ" or "Tuesday 22 Dec". */
export const dayLabel = (date: string): string =>
  moment(date, 'YYYY-MM-DD').format('dddd D MMM');

/** A day, "2026-12-22", as "22 Δεκ" or "22 Dec". */
export const shortDayLabel = (date: string): string =>
  moment(date, 'YYYY-MM-DD').format('D MMM');
