import {
  MyShiftBooking,
  ShiftOccurrence,
  ShiftSchedule,
} from '@app/services/shifts/shiftsApi';
import { addDays, coopDate } from '@app/utilities/timeWorked';

const DAYS = 14;

// "17:00 – 23:00", which never breaks over two lines.
export const shiftHours = (shift: {
  startTime: string;
  endTime: string;
}): string => `${shift.startTime}\u00a0–\u00a0${shift.endTime}`;

export const placesLeft = (occurrence: ShiftOccurrence): number =>
  occurrence.riderCap - occurrence.placesTaken;

// Whether dropping this booking puts a place back on the schedule. Not when the co-op closed the date, when the weekly
// slot was removed, or while more riders are booked than the date now takes.
export const givesPlaceBack = (
  booking: MyShiftBooking,
  occurrences: ShiftOccurrence[],
): boolean =>
  !booking.dateClosed &&
  !booking.slotRemoved &&
  !occurrences.some(
    occurrence =>
      occurrence.myBookingId === booking.id && placesLeft(occurrence) < 0,
  );

// Something this rider can press a button for.
const canTake = (occurrence: ShiftOccurrence): boolean =>
  !occurrence.myBookingId &&
  !occurrence.closed &&
  (!!occurrence.openSwap || placesLeft(occurrence) > 0);

type Read = Pick<ShiftSchedule, 'occurrences' | 'myBookings' | 'clockOffsetMs'>;

// Spec 0092 (AC-3): the 14 days from today by the server's clock, whatever the phone's own clock or the age of a
// schedule saved on the phone.
export const stripDays = (
  { clockOffsetMs }: Pick<ShiftSchedule, 'clockOffsetMs'>,
  now: number,
): string[] => {
  const today = coopDate(now + clockOffsetMs);
  return Array.from({ length: DAYS }, (_, index) => addDays(today, index));
};

// Spec 0092 (AC-4): the shifts of one day, earliest first. The server leaves out a shift that has started and one
// whose slot was removed, but not the rider's own booking of it: that one is put back, or the day would seem free.
// A saved schedule may still hold a shift that has started since: it can no longer be booked.
export const shiftsOfDay = (
  { occurrences, myBookings, clockOffsetMs }: Read,
  date: string,
  now: number,
): ShiftOccurrence[] => {
  const listed = occurrences.filter(
    occurrence =>
      occurrence.date === date &&
      (!!occurrence.myBookingId ||
        Date.parse(occurrence.startsAt) > now + clockOffsetMs),
  );
  const missing = myBookings
    .filter(
      booking =>
        booking.date === date &&
        !listed.some(({ myBookingId }) => myBookingId === booking.id),
    )
    .map(booking => ({
      shiftSlotId: booking.shiftSlotId,
      date,
      startsAt: booking.startsAt,
      endsAt: booking.endsAt,
      startTime: booking.startTime,
      endTime: booking.endTime,
      riderCap: 0,
      placesTaken: 0,
      myBookingId: booking.id,
      openSwap: null,
      closed: booking.dateClosed,
      note: booking.dateNote,
    }));
  return [...listed, ...missing].sort(
    (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
  );
};

// The day shown first: the first one with something to book or take, else today.
export const firstDay = (days: string[], schedule: Read, now: number): string =>
  days.find(day => shiftsOfDay(schedule, day, now).some(canTake)) ?? days[0];
