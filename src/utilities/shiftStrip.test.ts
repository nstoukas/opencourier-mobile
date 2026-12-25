import type {
  MyShiftBooking,
  ShiftOccurrence,
  ShiftSchedule,
} from '@app/services/shifts/shiftsApi';
import {
  firstDay,
  givesPlaceBack,
  placesLeft,
  shiftHours,
  shiftsOfDay,
  stripDays,
} from './shiftStrip';

// Spec 0092 (AC-3, AC-4): the 14 days, the shifts of one day and the day shown first.
const NOW = Date.parse('2026-11-02T10:00:00.000Z');

const occurrence = (over: Partial<ShiftOccurrence> = {}): ShiftOccurrence => ({
  shiftSlotId: 'slot-a',
  date: '2026-11-06',
  startsAt: '2026-11-06T17:00:00.000Z',
  endsAt: '2026-11-06T21:00:00.000Z',
  startTime: '19:00',
  endTime: '23:00',
  riderCap: 3,
  placesTaken: 0,
  myBookingId: null,
  openSwap: null,
  ...over,
});

const booking = (over: Partial<MyShiftBooking> = {}): MyShiftBooking => ({
  id: 'mine-1',
  shiftSlotId: 'slot-a',
  date: '2026-11-06',
  startsAt: '2026-11-06T17:00:00.000Z',
  endsAt: '2026-11-06T21:00:00.000Z',
  startTime: '19:00',
  endTime: '23:00',
  swapOfferedAt: null,
  dropUntil: '2026-11-06T05:00:00.000Z',
  dropUntilText: '07:00 today',
  slotRemoved: false,
  ...over,
});

const schedule = (
  occurrences: ShiftOccurrence[] = [],
  myBookings: MyShiftBooking[] = [],
  clockOffsetMs = 0,
): ShiftSchedule => ({
  serverNow: '',
  occurrences,
  myBookings,
  clockOffsetMs,
});

describe('stripDays (AC-3)', () => {
  const days = (iso: string, offset = 0) =>
    stripDays({ clockOffsetMs: offset }, Date.parse(iso));

  it('is the 14 days from today, across the end of a month', () => {
    expect(days('2026-11-25T10:00:00Z')).toEqual([
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
    ]);
  });

  it.each([
    // Greece leaves summer time on 25 October 2026 and enters it on 28 March 2027.
    ['2026-10-24T20:30:00Z', '2026-10-24', '2026-11-06'],
    ['2026-10-24T21:30:00Z', '2026-10-25', '2026-11-07'],
    ['2027-03-27T22:30:00Z', '2027-03-28', '2027-04-10'],
  ])(
    'across a clock change, from %s: %s to %s, each day once',
    (iso, first, last) => {
      const list = days(iso);
      expect(list).toHaveLength(14);
      expect(new Set(list).size).toBe(14);
      expect([list[0], list[13]]).toEqual([first, last]);
    },
  );

  it("starts at the server's day when the phone's clock is days wrong", () => {
    const phone = Date.parse('2026-01-01T10:00:00Z');
    const list = stripDays({ clockOffsetMs: NOW - phone }, phone);
    expect(list[0]).toBe('2026-11-02');
  });

  it("takes the server's day near midnight, not the phone's", () => {
    // The phone says 23:50 in Athens, the server is 20 minutes ahead.
    expect(days('2026-11-02T21:50:00Z', 20 * 60_000)[0]).toBe('2026-11-03');
  });
});

describe('shiftsOfDay (AC-4)', () => {
  it('gives only that day, earliest first', () => {
    const list = shiftsOfDay(
      schedule([
        occurrence({
          shiftSlotId: 'late',
          startsAt: '2026-11-06T19:00:00.000Z',
        }),
        occurrence({ shiftSlotId: 'other', date: '2026-11-07' }),
        occurrence({
          shiftSlotId: 'early',
          startsAt: '2026-11-06T08:00:00.000Z',
        }),
      ]),
      '2026-11-06',
      NOW,
    );
    expect(list.map(item => item.shiftSlotId)).toEqual(['early', 'late']);
  });

  it("puts back the rider's own booking that the server no longer lists", () => {
    const list = shiftsOfDay(schedule([], [booking()]), '2026-11-06', NOW);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      shiftSlotId: 'slot-a',
      date: '2026-11-06',
      startTime: '19:00',
      endTime: '23:00',
      myBookingId: 'mine-1',
      openSwap: null,
    });
  });

  it('keeps it even after it has started', () => {
    const later = Date.parse('2026-11-06T18:00:00Z');
    expect(
      shiftsOfDay(schedule([], [booking()]), '2026-11-06', later),
    ).toHaveLength(1);
  });

  it('does not show a listed booking twice', () => {
    expect(
      shiftsOfDay(
        schedule([occurrence({ myBookingId: 'mine-1' })], [booking()]),
        '2026-11-06',
        NOW,
      ),
    ).toHaveLength(1);
  });

  it('leaves out a shift of a saved schedule that has started, by the server clock', () => {
    const saved = [occurrence()];
    const before = Date.parse('2026-11-06T16:59:00Z');
    expect(shiftsOfDay(schedule(saved), '2026-11-06', before)).toHaveLength(1);
    // The phone is two minutes behind: the shift has started.
    expect(
      shiftsOfDay(schedule(saved, [], 2 * 60_000), '2026-11-06', before),
    ).toEqual([]);
    // A started one with a swap cannot be taken either.
    expect(
      shiftsOfDay(
        schedule([occurrence({ openSwap: { bookingId: 'swap-9' } })]),
        '2026-11-06',
        Date.parse('2026-11-06T17:00:00Z'),
      ),
    ).toEqual([]);
  });

  // Spec 0111: a booking put back on a day carries its closed state and note.
  it('carries closed and note from dateClosed and dateNote onto a put-back booking', () => {
    const closedList = shiftsOfDay(
      schedule([], [booking({ dateClosed: true, dateNote: 'Public holiday' })]),
      '2026-11-06',
      NOW,
    );
    expect(closedList).toHaveLength(1);
    expect(closedList[0]).toMatchObject({
      myBookingId: 'mine-1',
      closed: true,
      note: 'Public holiday',
    });

    const openWithNote = shiftsOfDay(
      schedule([], [booking({ dateClosed: false, dateNote: 'Extra cover' })]),
      '2026-11-06',
      NOW,
    );
    expect(openWithNote[0]).toMatchObject({
      closed: false,
      note: 'Extra cover',
    });
  });

  it('leaves closed and note undefined on a put-back booking from old data', () => {
    const list = shiftsOfDay(schedule([], [booking()]), '2026-11-06', NOW);
    expect(list).toHaveLength(1);
    expect(list[0].closed).toBeUndefined();
    expect(list[0].note).toBeUndefined();
  });
});

describe('firstDay (AC-3)', () => {
  const first = (s: ShiftSchedule) => firstDay(stripDays(s, NOW), s, NOW);

  it('is the first day with a free place', () => {
    expect(
      first(
        schedule([
          occurrence({ date: '2026-11-04', placesTaken: 3 }),
          occurrence({ date: '2026-11-06' }),
          occurrence({ date: '2026-11-05', myBookingId: 'mine-1' }),
        ]),
      ),
    ).toBe('2026-11-06');
  });

  it('is the first day with a swap to take, though it is full', () => {
    expect(
      first(
        schedule([
          occurrence({
            date: '2026-11-04',
            placesTaken: 3,
            openSwap: { bookingId: 'swap-9' },
          }),
          occurrence({ date: '2026-11-06' }),
        ]),
      ),
    ).toBe('2026-11-04');
  });

  it('is today when there is nothing to book or take', () => {
    expect(first(schedule([occurrence({ placesTaken: 3 })]))).toBe(
      '2026-11-02',
    );
    expect(first(schedule())).toBe('2026-11-02');
  });

  // Spec 0111: a closed shift cannot be booked or taken, even if its cap or swap says otherwise.
  describe('closed dates (spec 0111)', () => {
    it.each([
      ['closed with 0 cap', { riderCap: 0, placesTaken: 0, closed: true }],
      [
        'closed with free places',
        { riderCap: 3, placesTaken: 0, closed: true },
      ],
      [
        'closed with an open swap',
        {
          riderCap: 3,
          placesTaken: 3,
          openSwap: { bookingId: 'swap-9' },
          closed: true,
        },
      ],
    ])('skips a day whose only shift is %s', (_label, closedOver) => {
      expect(
        first(
          schedule([
            occurrence({ date: '2026-11-04', ...closedOver }),
            occurrence({ date: '2026-11-06' }),
          ]),
        ),
      ).toBe('2026-11-06');
    });

    it('falls back to today when every shift is closed', () => {
      expect(
        first(
          schedule([
            occurrence({
              date: '2026-11-04',
              riderCap: 3,
              placesTaken: 0,
              closed: true,
            }),
            occurrence({
              date: '2026-11-06',
              openSwap: { bookingId: 'swap-9' },
              closed: true,
            }),
          ]),
        ),
      ).toBe('2026-11-02');
    });

    it('still chooses a day that has one closed shift and one free open shift', () => {
      expect(
        first(
          schedule([
            occurrence({
              shiftSlotId: 'slot-closed',
              date: '2026-11-04',
              closed: true,
            }),
            occurrence({
              shiftSlotId: 'slot-open',
              date: '2026-11-04',
              closed: false,
            }),
            occurrence({ shiftSlotId: 'slot-later', date: '2026-11-06' }),
          ]),
        ),
      ).toBe('2026-11-04');
    });
  });
});

describe('the words of a shift', () => {
  it('hours never break from each other', () => {
    expect(shiftHours({ startTime: '17:00', endTime: '23:00' })).toBe(
      '17:00\u00a0–\u00a023:00',
    );
  });

  it('places left can go below nothing when the cap was lowered', () => {
    expect(placesLeft(occurrence({ riderCap: 2, placesTaken: 3 }))).toBe(-1);
  });
});

// Spec 0111 (AC-16, AC-21): whether dropping a booking puts a bookable place back on the schedule.
describe('givesPlaceBack (spec 0111, AC-16, AC-21)', () => {
  it.each([
    ['fewer booked than the limit (1 of 2)', { riderCap: 2, placesTaken: 1 }],
    ['exactly full (2 booked, limit 2)', { riderCap: 2, placesTaken: 2 }],
  ])('is true when %s', (_label, counts) => {
    expect(
      givesPlaceBack(booking(), [
        occurrence({ myBookingId: 'mine-1', ...counts }),
      ]),
    ).toBe(true);
  });

  // With 4 or 3 booked for a limit of 2, dropping leaves 3 or 2 riders — still full, so no place opens.
  it.each([
    ['4 booked, limit 2', { riderCap: 2, placesTaken: 4 }],
    ['3 booked, limit 2', { riderCap: 2, placesTaken: 3 }],
  ])(
    'is false when more riders are booked than the date takes (%s)',
    (_label, counts) => {
      expect(
        givesPlaceBack(booking(), [
          occurrence({ myBookingId: 'mine-1', ...counts }),
        ]),
      ).toBe(false);
    },
  );

  it('is false when the date is closed, even if the occurrence is under its limit', () => {
    expect(
      givesPlaceBack(booking({ dateClosed: true }), [
        occurrence({ myBookingId: 'mine-1', riderCap: 3, placesTaken: 1 }),
      ]),
    ).toBe(false);
    expect(givesPlaceBack(booking({ dateClosed: true }), [])).toBe(false);
  });

  it('is false when the weekly slot was removed, even if the occurrence is under its limit', () => {
    expect(
      givesPlaceBack(booking({ slotRemoved: true }), [
        occurrence({ myBookingId: 'mine-1', riderCap: 3, placesTaken: 1 }),
      ]),
    ).toBe(false);
    expect(givesPlaceBack(booking({ slotRemoved: true }), [])).toBe(false);
  });

  it('ignores another shift that is over its limit', () => {
    const otherOverLimit = occurrence({
      shiftSlotId: 'slot-other',
      myBookingId: 'other-booking',
      riderCap: 2,
      placesTaken: 4,
    });
    const unownedOverLimit = occurrence({
      shiftSlotId: 'slot-other-2',
      myBookingId: null,
      riderCap: 2,
      placesTaken: 4,
    });
    const mineAtLimit = occurrence({
      myBookingId: 'mine-1',
      riderCap: 2,
      placesTaken: 2,
    });

    expect(
      givesPlaceBack(booking(), [
        otherOverLimit,
        unownedOverLimit,
        mineAtLimit,
      ]),
    ).toBe(true);
    // Even if this booking is missing from a saved schedule, another over-limit shift does not affect it.
    expect(givesPlaceBack(booking(), [otherOverLimit, unownedOverLimit])).toBe(
      true,
    );
  });

  it('is true when a saved schedule does not list this shift among its occurrences', () => {
    expect(givesPlaceBack(booking(), [])).toBe(true);
    expect(
      givesPlaceBack(booking(), [
        occurrence({ shiftSlotId: 'slot-other', myBookingId: null }),
      ]),
    ).toBe(true);
  });
});
