import type { MyShiftBooking } from '@app/services/shifts/shiftsApi';
import { bookingInProgress, nextBannerChange } from './shiftBanner';

// Spec 0027 (AC-8): which booking the home banner shows, and when its words next change.
describe('shiftBanner (spec 0027, AC-8)', () => {
  const booking = (
    id: string,
    startsAt: string,
    endsAt: string,
    extra: Partial<MyShiftBooking> = {},
  ): MyShiftBooking => ({
    id,
    shiftSlotId: 'slot-1',
    date: '2026-11-06',
    startsAt,
    endsAt,
    startTime: '19:00',
    endTime: '23:00',
    swapOfferedAt: null,
    dropUntil: '2026-11-06T05:00:00.000Z',
    dropUntilText: '07:00 today',
    slotRemoved: false,
    ...extra,
  });

  // 19:00 to 23:00 Athens on Friday 6 Nov 2026.
  const evening = booking(
    'evening',
    '2026-11-06T17:00:00.000Z',
    '2026-11-06T21:00:00.000Z',
  );
  // 23:00 to 02:00, touching the evening one.
  const night = booking(
    'night',
    '2026-11-06T21:00:00.000Z',
    '2026-11-07T00:00:00.000Z',
  );
  const start = Date.parse(evening.startsAt);
  const end = Date.parse(evening.endsAt);

  describe('bookingInProgress: half open [startsAt, endsAt)', () => {
    it('is the booking at its start instant', () => {
      expect(bookingInProgress([evening], start)).toBe(evening);
    });

    it('is the booking 1 ms before its end', () => {
      expect(bookingInProgress([evening], end - 1)).toBe(evening);
    });

    it('is null at the end instant: a shift ending at 23:00 is over at 23:00', () => {
      expect(bookingInProgress([evening], end)).toBeNull();
    });

    it('is null 1 ms before the start', () => {
      expect(bookingInProgress([evening], start - 1)).toBeNull();
    });

    it('hands over to the next shift at the shared instant', () => {
      expect(bookingInProgress([evening, night], end)).toBe(night);
      expect(bookingInProgress([night, evening], end - 1)).toBe(evening);
    });

    it('is null with no bookings', () => {
      expect(bookingInProgress([], start)).toBeNull();
    });
  });

  describe('nextBannerChange', () => {
    it('is the soonest start ahead', () => {
      expect(nextBannerChange([night, evening], start - 1000)).toBe(start);
    });

    it('is the end while a shift runs', () => {
      expect(nextBannerChange([evening], start)).toBe(end);
    });

    it('never answers the present instant (strictly ahead)', () => {
      expect(nextBannerChange([evening, night], end)).toBe(
        Date.parse(night.endsAt),
      );
    });

    it('is null once every start and end has passed', () => {
      expect(nextBannerChange([evening], end)).toBeNull();
      expect(nextBannerChange([], start)).toBeNull();
    });

    it('ignores a booking with an unreadable instant', () => {
      const broken = booking('broken', 'not a date', 'nor this');
      expect(nextBannerChange([broken, evening], start - 1)).toBe(start);
      expect(nextBannerChange([broken], start)).toBeNull();
    });
  });

  // Spec 0111: a closed shift does not run, so the home banner ignores it while keeping open shifts
  // and bookings from older servers that omit dateClosed.
  describe('closed dates (spec 0111)', () => {
    const closedEvening = booking(
      'closed-evening',
      evening.startsAt,
      evening.endsAt,
      { dateClosed: true },
    );
    const openEvening = booking(
      'open-evening',
      evening.startsAt,
      evening.endsAt,
      { dateClosed: false },
    );
    // Overlaps closedEvening (17:00-21:00 UTC) and ends an hour later (22:00 UTC).
    const openOverlap = booking(
      'open-overlap',
      '2026-11-06T18:00:00.000Z',
      '2026-11-06T22:00:00.000Z',
      { dateClosed: false, startTime: '20:00', endTime: '24:00' },
    );
    const openNight = booking('open-night', night.startsAt, night.endsAt, {
      dateClosed: false,
      startTime: '23:00',
      endTime: '02:00',
    });
    const overlapMoment = Date.parse('2026-11-06T18:30:00.000Z');

    it('treats a closed booking covering now as not in progress', () => {
      expect(bookingInProgress([closedEvening], start)).toBeNull();
      expect(bookingInProgress([closedEvening], overlapMoment)).toBeNull();
      expect(bookingInProgress([closedEvening], end - 1)).toBeNull();
    });

    it('returns the open booking when a closed and an open booking overlap, in either order', () => {
      expect(
        bookingInProgress([closedEvening, openOverlap], overlapMoment),
      ).toBe(openOverlap);
      expect(
        bookingInProgress([openOverlap, closedEvening], overlapMoment),
      ).toBe(openOverlap);
    });

    it('treats dateClosed: false and missing dateClosed (older server) as open in bookingInProgress', () => {
      expect(bookingInProgress([openEvening], start)).toBe(openEvening);
      // `evening` omits dateClosed, matching a saved schedule or an older server.
      expect(bookingInProgress([evening], start)).toBe(evening);
    });

    it('never returns the start or end of a closed booking as nextBannerChange', () => {
      // Before closed shift starts: its start and end are both ignored.
      expect(nextBannerChange([closedEvening], start - 1000)).toBeNull();
      // While closed shift covers now: its end is ignored too.
      expect(nextBannerChange([closedEvening], start)).toBeNull();
      expect(nextBannerChange([closedEvening], end - 1)).toBeNull();
    });

    it('skips a closed booking and still returns the open booking start or end', () => {
      // Before closedEvening starts, nextBannerChange skips it and picks openNight's start.
      expect(nextBannerChange([closedEvening, openNight], start - 1000)).toBe(
        Date.parse(openNight.startsAt),
      );
      // During both shifts, closedEvening ends at 21:00 UTC, but openOverlap ends at 22:00 UTC.
      expect(
        nextBannerChange([closedEvening, openOverlap], overlapMoment),
      ).toBe(Date.parse(openOverlap.endsAt));
    });

    it('keeps start and end for dateClosed: false and missing dateClosed (older server)', () => {
      expect(nextBannerChange([openEvening], start - 1000)).toBe(start);
      expect(nextBannerChange([openEvening], start)).toBe(end);
      // `evening` omits dateClosed.
      expect(nextBannerChange([evening], start - 1000)).toBe(start);
      expect(nextBannerChange([evening], start)).toBe(end);
    });
  });
});
