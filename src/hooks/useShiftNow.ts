import { useEffect, useState } from 'react';
import { useShifts } from '@app/hooks/useShifts';
import {
  bookingInProgress,
  nextBannerChange,
} from '@app/utilities/shiftBanner';

// `endTime` is the server's text, never the phone's own formatting. `key` changes with each shift
// start or end, so a dismissed notice comes back then (spec 0084, AC-17).
type ShiftNow = { key: string; endTime: string | null };

// Spec 0027 (AC-8): on shift until when, or free. Null with shifts off, or not read yet: nothing is said
// rather than a "free" that may be wrong (row 78 review). It draws again at the next shift start or end
// on its own (a timer to that moment, on the server's clock), not by polling.
export const useShiftNow = (inFront: boolean): ShiftNow | null => {
  const { data, shiftsOn } = useShifts(inFront);
  const [, setTick] = useState(0);
  const bookings = data?.myBookings ?? [];
  const clockOffsetMs = data?.clockOffsetMs ?? 0;
  const serverNow = Date.now() + clockOffsetMs;
  const current = bookingInProgress(bookings, serverNow);
  const nextChange = nextBannerChange(bookings, serverNow);

  useEffect(() => {
    if (nextChange === null) {
      return;
    }
    // setTimeout takes at most about 24.8 days; a shift is never further than 14 days ahead.
    const timer = setTimeout(
      () => setTick(tick => tick + 1),
      nextChange - (Date.now() + clockOffsetMs) + 50,
    );
    return () => clearTimeout(timer);
  }, [nextChange, clockOffsetMs]);

  if (!shiftsOn || !data) {
    return null;
  }
  return current
    ? { key: `on-${current.endsAt}`, endTime: current.endTime }
    : { key: `free-${nextChange ?? 'none'}`, endTime: null };
};
