import { Note, Order } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import { ArrivalStage } from './arrival';

// The one stop job card (spec 0021, AC-6 to AC-9, AC-14): what it shows,
// worked out here as plain functions with no React, so each rule can be
// tested on its own.

// The order code the rider shows the restaurant: the last 6 characters of
// the delivery id, the same rule as adminweb's `shortId` and request-web's
// status page, so all three read the same code (AC-7, AC-10).
export const orderCodeOf = (deliveryId: string): string => deliveryId.slice(-6);

// The customer's first name, the bag's label at the restaurant (AC-7): the
// first word of the name the restaurant typed. '' when there is none.
export const firstNameOf = (name: string | null | undefined): string =>
  name?.trim().split(/\s+/)[0] ?? '';

// Who wrote a note, as the notes sheet groups them (AC-14).
export type NoteAuthor = 'door' | 'customer' | 'restaurant' | 'riders';

// A riders' note also carries the note itself (spec 0053), for its upvote, flag, edit and delete.
export type JobNote = { author: NoteAuthor; text: string; addressNote?: Note };

// The value of `deliverableAction` that asks the rider to leave the order.
// Meeting at the door is the normal case and is never shown.
export const LEAVE_AT_DOOR = 'LEAVE_AT_DOOR';

const clean = (text: string | null | undefined): string => text?.trim() ?? '';

// Row 235: the line the restaurant app puts first in `dropoffNotes` for admin,
// "Floor: 3 · Doorbell: Papadopoulou" (request-web's `composeAdminNote`),
// made again from this order's own floor and doorbell. '' when both are empty.
// ⚠ A hand copy of `composeAdminNote` in opencourier-request-web
// (src/modules/manual-request/utils/orderForm.ts): a change to the wording,
// the " · " or the order there must be made here too, in the same row, and
// in the backend's `floorLineOf` (src/domains/delivery/dropoff-notes.ts), or
// the English line comes back as the customer's note.
const adminFloorLine = (order: Order): string => {
  const floor = clean(order.dropoffFloor);
  const doorbell = clean(order.dropoffDoorbell);
  return [
    floor ? `Floor: ${floor}` : '',
    doorbell ? `Doorbell: ${doorbell}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
};

// Row 235: the customer's own words in `dropoffNotes`, or ''. The restaurant
// app stores its note there too, behind that English floor and doorbell line,
// while the rider already reads floor and doorbell in the address and the
// restaurant's note as the restaurant's (`dropoffSellerNotes`). So the line
// comes off, and what is left is dropped when it is the restaurant's note
// again, whole or cut short to fit behind the line. A note sent some other
// way (an ordering platform's customer note) stays as it is.
export const customerNoteOf = (order: Order): string => {
  const stored = clean(order.dropoffNotes);
  const line = adminFloorLine(order);
  const restaurantNote = clean(order.dropoffSellerNotes);
  // Row 266: the first line comes off only when it is exactly this order's
  // own line, which the rider reads in the address. A line that differs (the
  // restaurant corrected the floor by hand) is the restaurant's words: the
  // backend copies it into `dropoffSellerNotes`, so the rider reads it there,
  // and it is not said twice here. Without a floor or doorbell (`line` is '')
  // the text stays whole, as that line is then the only place the floor is
  // said. The backend uses the same rule (src/domains/delivery/dropoff-notes.ts).
  if (line) {
    const breakAt = stored.indexOf('\n');
    const firstLine = breakAt === -1 ? stored : stored.slice(0, breakAt);
    if (firstLine === line) {
      const rest = breakAt === -1 ? '' : stored.slice(breakAt + 1).trim();
      return restaurantNote.startsWith(rest) ? '' : rest;
    }
  }
  return stored === restaurantNote ? '' : stored;
};

// Every note for the stop the card shows, in the order the one line picks its
// first: leave at door, then the customer's own, then the restaurant's, then
// other riders' notes on that place (AC-14). Empty texts are left out.
export const notesFor = (order: Order, stage: ArrivalStage): JobNote[] => {
  const notes: JobNote[] = [];
  const add = (
    author: NoteAuthor,
    text: string | null | undefined,
    addressNote?: Note,
  ) => {
    const value = clean(text);
    if (value) {
      notes.push(
        addressNote
          ? { author, text: value, addressNote }
          : { author, text: value },
      );
    }
  };
  if (stage === 'pickup') {
    add('restaurant', order.pickupNotes);
    (order.pickupLocationNotes ?? []).forEach(note =>
      add('riders', note.note, note),
    );
    return notes;
  }
  if (order.deliverableAction === LEAVE_AT_DOOR) {
    // The text is filled in by the screen (it is translated); an author of
    // 'door' with no text would be dropped, so it carries a marker.
    notes.push({ author: 'door', text: LEAVE_AT_DOOR });
  }
  // Row 235: said once, and never with admin's English floor line.
  add('customer', customerNoteOf(order));
  (order.customerNotes ?? []).forEach(text => add('customer', text));
  add('restaurant', order.dropoffSellerNotes);
  (order.dropOffLocationNotes ?? []).forEach(note =>
    add('riders', note.note, note),
  );
  return notes;
};

// The stop the card shows (AC-6): the restaurant until the pickup, the
// customer after. `status` is the status the screen shows.
export const cardStageOf = (status: string): ArrivalStage =>
  // Typed as plain strings so `includes(status)` accepts any status text.
  (
    [
      OrderStatus.accepted,
      OrderStatus.dispatched,
      OrderStatus.courier_arrived_at_pickup_location,
    ] as string[]
  ).includes(status)
    ? 'pickup'
    : 'dropoff';

// Spec 0016 (AC-8): the pin can be moved while the shown status is "arrived at drop off" (the rider stands
// at the door), once per delivery.
export const canMoveDropoffPin = (order: Order): boolean =>
  order.status === OrderStatus.courier_arrived_at_dropoff_location &&
  !order.dropoffPointCorrectedAt;
