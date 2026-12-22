import { Location, Order } from '@app/types/types';

// Spec 0083 (AC-2): one tidy line. A line break or several spaces in a row
// become one space and the ends are trimmed; nothing else is changed.
// (`\s+` in a regular expression means "one or more of any white space".)
const oneLine = (text: string | null | undefined): string =>
  (text ?? '').replace(/\s+/g, ' ').trim();

// The street as the restaurant typed it, with the house number when it came in
// its own field. A number held in both shows twice ("Iasonos 50 50"): twice is
// better than missing, the same rule as the backend's `streetLine` (row 279).
// '' when there is no street, or no location at all (an older saved job list).
export const streetLineOf = (
  // `Pick` takes just these two fields, so any object that has them fits.
  location: Pick<Location, 'street' | 'houseNumber'> | null | undefined,
): string =>
  [oneLine(location?.street), oneLine(location?.houseNumber)]
    .filter(Boolean)
    .join(' ');

// Spec 0083 (AC-1, AC-3): where an order goes, "Κέντρο, Κωνσταντά 112". The
// area comes from the server in the rider's language, the street stays as
// typed; a missing part is left out, and '' means neither is known.
// For the rider's own screens only: a push, a notification and the full screen
// alert show the area alone (AC-9), because anyone can read a lock screen.
export const dropoffPlaceOf = (
  order: Pick<Order, 'dropoffArea'> & {
    dropoffLocation?: Pick<Location, 'street' | 'houseNumber'> | null;
  },
): string =>
  [oneLine(order.dropoffArea), streetLineOf(order.dropoffLocation)]
    .filter(Boolean)
    .join(', ');
