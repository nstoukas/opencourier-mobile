import { OrderStatus } from '@app/types/enums';
import { Order } from '@app/types/types';
import { customerNoteOf, notesFor } from './jobCard';

// Row 235 (mobile half): the rider sees the customer's note and the
// restaurant's note once each, labelled right, with no English admin text.
//
// The restaurant app (request-web's `composeAdminNote`) stores in
// `dropoffNotes` an English "Floor: · Doorbell:" line for admin, then the
// restaurant's note; the same note alone goes in `dropoffSellerNotes`.
// The four strings below are the ones request-web's `orderForm.test.ts` pins
// `composeAdminNote` with (review ruling: both ends share the test strings),
// so a change to the wording on either side shows up as a red test.
const SHAPE_1_LINE_ONLY = 'Floor: 3 · Doorbell: Papadopoulou';
const SHAPE_2_LINE_AND_NOTE = 'Floor: 3 · Doorbell: Papadopoulou\nRing twice';
const FLOOR_ONLY = 'Floor: 3\nRing twice';
const DOORBELL_ONLY = 'Doorbell: Papadopoulou\nRing twice';

const RESTAURANT_NOTE = 'Ring twice';

// An order as the courier API sends it while the rider holds the job.
const orderWith = (fields: Partial<Order>): Order =>
  ({
    id: 'del-235',
    status: OrderStatus.picked_up,
    pickupBusinessName: 'Volos Test Kitchen',
    ...fields,
  } as unknown as Order);

// The test round's order (row 214, area 4 F5): floor 3, doorbell
// Papadopoulou, and the restaurant's "Ring twice".
const testRoundOrder = orderWith({
  dropoffFloor: '3',
  dropoffDoorbell: 'Papadopoulou',
  dropoffNotes: SHAPE_2_LINE_AND_NOTE,
  dropoffSellerNotes: RESTAURANT_NOTE,
});

// A plain copy of request-web's 255 character cut (`composeAdminNote`): the
// note is shortened to fit behind the line and its line break.
const ADMIN_NOTE_MAX = 255;
const storedBehindLine = (line: string, note: string): string =>
  `${line}\n${Array.from(note)
    .slice(0, ADMIN_NOTE_MAX - Array.from(line).length - 1)
    .join('')}`;

describe('notes said once (row 235)', () => {
  describe('1. the test round order: the restaurant note once, as the restaurant’s', () => {
    it('customerNoteOf gives no customer note for line, break and the restaurant note (shape 2)', () => {
      expect(customerNoteOf(testRoundOrder)).toBe('');
    });

    it('notesFor at the drop off gives exactly one note, the restaurant’s, and none as the customer’s', () => {
      expect(notesFor(testRoundOrder, 'dropoff')).toEqual([
        { author: 'restaurant', text: RESTAURANT_NOTE },
      ]);
    });

    it('no note at the drop off carries the English admin words', () => {
      const texts = notesFor(testRoundOrder, 'dropoff').map(note => note.text);
      expect(texts.join('\n')).not.toMatch(/Floor:|Doorbell:/);
    });
  });

  describe('2. the line alone (shape 1) is never shown', () => {
    it('gives no customer note when dropoffNotes is only the floor and doorbell line', () => {
      const order = orderWith({
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: SHAPE_1_LINE_ONLY,
        dropoffSellerNotes: '',
      });
      expect(customerNoteOf(order)).toBe('');
      expect(notesFor(order, 'dropoff')).toEqual([]);
    });

    it('also when the restaurant note is null (an older order)', () => {
      const order = orderWith({
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: SHAPE_1_LINE_ONLY,
        dropoffSellerNotes: null,
      });
      expect(customerNoteOf(order)).toBe('');
      expect(notesFor(order, 'dropoff')).toEqual([]);
    });
  });

  describe('3. the line is rebuilt as composeAdminNote builds it (hand copy, shared strings)', () => {
    it('takes off a floor only line', () => {
      const order = orderWith({
        dropoffFloor: '3',
        dropoffDoorbell: '',
        dropoffNotes: FLOOR_ONLY,
        dropoffSellerNotes: RESTAURANT_NOTE,
      });
      expect(customerNoteOf(order)).toBe('');
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'restaurant', text: RESTAURANT_NOTE },
      ]);
    });

    it('takes off a doorbell only line', () => {
      const order = orderWith({
        dropoffFloor: null,
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: DOORBELL_ONLY,
        dropoffSellerNotes: RESTAURANT_NOTE,
      });
      expect(customerNoteOf(order)).toBe('');
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'restaurant', text: RESTAURANT_NOTE },
      ]);
    });

    it('trims floor and doorbell as composeAdminNote does', () => {
      const order = orderWith({
        dropoffFloor: '  3 ',
        dropoffDoorbell: ' Papadopoulou  ',
        dropoffNotes: SHAPE_2_LINE_AND_NOTE,
        dropoffSellerNotes: RESTAURANT_NOTE,
      });
      expect(customerNoteOf(order)).toBe('');
    });

    it('a customer’s own note behind each shared line comes out without the line', () => {
      const own = 'Call when outside';
      const cases: Array<[Partial<Order>, string]> = [
        [
          { dropoffFloor: '3', dropoffDoorbell: 'Papadopoulou' },
          SHAPE_1_LINE_ONLY,
        ],
        [{ dropoffFloor: '3', dropoffDoorbell: '' }, 'Floor: 3'],
        [
          { dropoffFloor: '', dropoffDoorbell: 'Papadopoulou' },
          'Doorbell: Papadopoulou',
        ],
      ];
      for (const [fields, line] of cases) {
        const order = orderWith({
          ...fields,
          dropoffNotes: `${line}\n${own}`,
          dropoffSellerNotes: RESTAURANT_NOTE,
        });
        expect(customerNoteOf(order)).toBe(own);
      }
    });
  });

  describe('4. a restaurant note cut short to fit behind the line is still the restaurant’s', () => {
    it('drops the cut copy of a 240 character restaurant note', () => {
      const longNote = `${'Ring the second bell, '.repeat(10)}${'x'.repeat(
        20,
      )}`;
      expect(Array.from(longNote).length).toBe(240);
      const order = orderWith({
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: storedBehindLine(SHAPE_1_LINE_ONLY, longNote),
        dropoffSellerNotes: longNote,
      });
      // The stored copy really was cut (so equality alone would not match).
      expect(order.dropoffNotes!.length).toBe(ADMIN_NOTE_MAX);
      expect(customerNoteOf(order)).toBe('');
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'restaurant', text: longNote },
      ]);
    });

    it('drops a cut that ends on a space', () => {
      const longNote = `${'a'.repeat(220)} ${'b'.repeat(19)}`;
      const order = orderWith({
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: storedBehindLine(SHAPE_1_LINE_ONLY, longNote),
        dropoffSellerNotes: longNote,
      });
      expect(customerNoteOf(order)).toBe('');
    });
  });

  describe('5. no floor and no doorbell: the note sent twice shows once', () => {
    it('gives no customer note when dropoffNotes is exactly the restaurant note', () => {
      const order = orderWith({
        dropoffFloor: null,
        dropoffDoorbell: null,
        dropoffNotes: RESTAURANT_NOTE,
        dropoffSellerNotes: RESTAURANT_NOTE,
      });
      expect(customerNoteOf(order)).toBe('');
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'restaurant', text: RESTAURANT_NOTE },
      ]);
    });

    it('compares the two after trimming', () => {
      const order = orderWith({
        dropoffNotes: `  ${RESTAURANT_NOTE}\n`,
        dropoffSellerNotes: ` ${RESTAURANT_NOTE} `,
      });
      expect(customerNoteOf(order)).toBe('');
    });
  });

  describe('6. the customer’s own note stays, once, as the customer’s', () => {
    it('keeps a different note behind the line, without the line, labelled customer', () => {
      const order = orderWith({
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: `${SHAPE_1_LINE_ONLY}\nLeave it with the concierge`,
        dropoffSellerNotes: RESTAURANT_NOTE,
      });
      expect(customerNoteOf(order)).toBe('Leave it with the concierge');
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'customer', text: 'Leave it with the concierge' },
        { author: 'restaurant', text: RESTAURANT_NOTE },
      ]);
    });

    it('keeps a note behind the line when the restaurant wrote none', () => {
      const order = orderWith({
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: `${SHAPE_1_LINE_ONLY}\nCall when outside`,
        dropoffSellerNotes: null,
      });
      expect(customerNoteOf(order)).toBe('Call when outside');
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'customer', text: 'Call when outside' },
      ]);
    });

    it('keeps a platform’s customer note with no line as it is', () => {
      const order = orderWith({
        dropoffNotes: 'Third door on the left',
        dropoffSellerNotes: RESTAURANT_NOTE,
      });
      expect(customerNoteOf(order)).toBe('Third door on the left');
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'customer', text: 'Third door on the left' },
        { author: 'restaurant', text: RESTAURANT_NOTE },
      ]);
    });

    it('keeps a platform’s customer note when the restaurant wrote none', () => {
      const order = orderWith({
        dropoffNotes: 'Third door on the left',
        dropoffSellerNotes: null,
      });
      expect(customerNoteOf(order)).toBe('Third door on the left');
    });
  });

  describe('7. the rest of the drop off list is unchanged', () => {
    it('still shows customerNotes entries, leave at door and riders’ notes in their places', () => {
      const order = orderWith({
        deliverableAction: 'LEAVE_AT_DOOR',
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes: SHAPE_2_LINE_AND_NOTE,
        dropoffSellerNotes: RESTAURANT_NOTE,
        customerNotes: ['No onions please'],
        dropOffLocationNotes: [{ note: 'Lift is broken' }],
      } as unknown as Partial<Order>);
      expect(notesFor(order, 'dropoff')).toEqual([
        { author: 'door', text: 'LEAVE_AT_DOOR' },
        { author: 'customer', text: 'No onions please' },
        { author: 'restaurant', text: RESTAURANT_NOTE },
        {
          author: 'riders',
          text: 'Lift is broken',
          addressNote: { note: 'Lift is broken' },
        },
      ]);
    });
  });
});
