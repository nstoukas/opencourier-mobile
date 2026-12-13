import path from 'path';
import { OrderStatus } from '@app/types/enums';
import { Order } from '@app/types/types';
import {
  assertBackendFilesPresent,
  resolveBackendLocation,
  warnBackendAbsentOnce,
} from '../testing/backendCopies';
import { customerNoteOf, notesFor } from './jobCard';

// Babel runtime helper mock: Jest compiles the backend's file with this app's Babel config, and the
// output asks for this helper, which cannot be found from the backend's folder. Its body is the real
// helper's (the same mock as backendCopiesParity.test.ts).
jest.mock(
  '@babel/runtime/helpers/interopRequireDefault',
  () => (obj: any) => obj && obj.__esModule ? obj : { default: obj },
  { virtual: true },
);

// Row 266, end to end: a restaurant's edit goes through the backend's own rule
// (`sellerNoteAfterEdit` in src/domains/delivery/dropoff-notes.ts, loaded from
// the backend folder beside this app, under the shared skip rules), and the
// order it leaves is drawn by this app's `notesFor`, as the courier API would
// send it. So the test follows the path the app really takes: the edited note
// must reach the rider's card, and the two copies of admin's floor and
// doorbell line (the backend's `floorLineOf`, this app's `adminFloorLine`)
// must agree.
//
// The shared strings of row 235 (request-web's `orderForm.test.ts` pins
// `composeAdminNote` with them; jobCard.notesSaidOnce.test.ts uses them too).
const SHAPE_1_LINE_ONLY = 'Floor: 3 · Doorbell: Papadopoulou';
const SHAPE_2_LINE_AND_NOTE = 'Floor: 3 · Doorbell: Papadopoulou\nRing twice';
const FLOOR_ONLY = 'Floor: 3\nRing twice';
const DOORBELL_ONLY = 'Doorbell: Papadopoulou\nRing twice';
const RESTAURANT_NOTE = 'Ring twice';
const EDITED_NOTE = 'Ring once';

const location = resolveBackendLocation();
const dropoffNotesPath = path.join(
  location.backendDir,
  'src/domains/delivery/dropoff-notes.ts',
);

type BackendDropoffNotes = {
  noteBehindFloorLine: (
    notes: string | null | undefined,
    order: { dropoffFloor: string | null; dropoffDoorbell: string | null },
  ) => { note: string; hadLine: boolean };
  sellerNoteAfterEdit: (
    order: {
      dropoffNotes: string | null;
      dropoffSellerNotes: string | null;
      dropoffFloor: string | null;
      dropoffDoorbell: string | null;
    },
    sentDropoffNotes: string | undefined,
  ) => string | undefined;
};

const loadBackend = (): BackendDropoffNotes => {
  assertBackendFilesPresent(location, [
    {
      missingMessage: 'Backend drop off notes file missing: dropoff-notes.ts',
      filePath: dropoffNotesPath,
    },
  ]);
  return require(dropoffNotesPath);
};

// An order as the courier API sends it while the rider holds the job.
const orderWith = (fields: Partial<Order>): Order =>
  ({
    id: 'del-266',
    status: OrderStatus.picked_up,
    pickupBusinessName: 'Volos Test Kitchen',
    ...fields,
  } as unknown as Order);

const noteFields = (order: Order) => ({
  dropoffNotes: order.dropoffNotes ?? null,
  dropoffSellerNotes: order.dropoffSellerNotes ?? null,
  dropoffFloor: order.dropoffFloor ?? null,
  dropoffDoorbell: order.dropoffDoorbell ?? null,
});

// What the partner service writes for an edit that sends `sent` as the note:
// `dropoffNotes` as sent, and the rider's copy from `sellerNoteAfterEdit`
// (undefined leaves the column as it was).
const restaurantEdits = (
  backend: BackendDropoffNotes,
  order: Order,
  sent: string,
): Order => {
  const seller = backend.sellerNoteAfterEdit(noteFields(order), sent);
  return {
    ...order,
    dropoffNotes: sent,
    dropoffSellerNotes:
      seller === undefined ? order.dropoffSellerNotes : seller,
  } as Order;
};

const lineOf = (shared: string): string => shared.split('\n')[0];

// Each shared string with the order fields that make its line.
const SHARED_SHAPES: Array<[string, string, Partial<Order>]> = [
  [
    'floor and doorbell',
    SHAPE_2_LINE_AND_NOTE,
    { dropoffFloor: '3', dropoffDoorbell: 'Papadopoulou' },
  ],
  ['floor only', FLOOR_ONLY, { dropoffFloor: '3', dropoffDoorbell: null }],
  [
    'doorbell only',
    DOORBELL_ONLY,
    { dropoffFloor: null, dropoffDoorbell: 'Papadopoulou' },
  ],
];

const shownAtDropoff = (order: Order): string =>
  notesFor(order, 'dropoff')
    .map(note => note.text)
    .join('\n');

const timesIn = (text: string, part: string): number =>
  text.split(part).length - 1;

if (location.shouldSkip) {
  warnBackendAbsentOnce(location.backendDir, 'row 266 drop off note checks');
}
const itBackend = location.shouldSkip ? it.skip : it;

describe('an edited note reaches the rider, through the backend’s edit (row 266)', () => {
  describe('1. the restaurant edits the note behind the line: the card shows the edited note once, as the restaurant’s', () => {
    for (const [name, shared, fields] of SHARED_SHAPES) {
      itBackend(
        `${name}: the edited note, never the old one, no English line`,
        () => {
          const backend = loadBackend();
          // As request-web created it: the line and the note, and the note
          // alone in the rider's copy.
          const created = orderWith({
            ...fields,
            dropoffNotes: shared,
            dropoffSellerNotes: RESTAURANT_NOTE,
          });
          const edited = restaurantEdits(
            backend,
            created,
            `${lineOf(shared)}\n${EDITED_NOTE}`,
          );
          expect(notesFor(edited, 'dropoff')).toEqual([
            { author: 'restaurant', text: EDITED_NOTE },
          ]);
          expect(shownAtDropoff(edited)).not.toContain(RESTAURANT_NOTE);
          expect(shownAtDropoff(edited)).not.toMatch(/Floor:|Doorbell:/);
        },
      );
    }

    itBackend(
      'a restaurant system that keeps its note apart: the edited note reaches the rider as the customer’s',
      () => {
        const backend = loadBackend();
        const created = orderWith({
          dropoffFloor: '3',
          dropoffDoorbell: 'Papadopoulou',
          dropoffNotes: `${SHAPE_1_LINE_ONLY}\nCall me`,
          dropoffSellerNotes: 'Leave at desk',
        });
        const edited = restaurantEdits(
          backend,
          created,
          `${SHAPE_1_LINE_ONLY}\nCall me on arrival`,
        );
        expect(notesFor(edited, 'dropoff')).toEqual([
          { author: 'customer', text: 'Call me on arrival' },
          { author: 'restaurant', text: 'Leave at desk' },
        ]);
      },
    );
  });

  describe('2. a floor corrected by hand reaches the rider as written, once (review ruling)', () => {
    itBackend(
      '"Floor: 4" on an order with floor 3 shows once, as the restaurant’s, with its note once',
      () => {
        const backend = loadBackend();
        const created = orderWith({
          dropoffFloor: '3',
          dropoffDoorbell: 'Papadopoulou',
          dropoffNotes: SHAPE_2_LINE_AND_NOTE,
          dropoffSellerNotes: RESTAURANT_NOTE,
        });
        const corrected = 'Floor: 4 · Doorbell: Papadopoulou\nRing twice';
        const edited = restaurantEdits(backend, created, corrected);
        expect(notesFor(edited, 'dropoff')).toEqual([
          { author: 'restaurant', text: corrected },
        ]);
        expect(timesIn(shownAtDropoff(edited), 'Floor: 4')).toBe(1);
        expect(timesIn(shownAtDropoff(edited), RESTAURANT_NOTE)).toBe(1);
      },
    );
  });

  describe('3. the rider’s copy takes the edited note in full (review ruling, Minor)', () => {
    // A note too long to fit whole behind the line in the 255 column, cut at
    // create as request-web's `composeAdminNote` cuts it.
    const longNote = `${'Ring the second bell, '.repeat(10)}${'x'.repeat(20)}`;
    const roomBehindLine = 255 - Array.from(SHAPE_1_LINE_ONLY).length - 1;
    const cut = Array.from(longNote).slice(0, roomBehindLine).join('');
    const created = orderWith({
      dropoffFloor: '3',
      dropoffDoorbell: 'Papadopoulou',
      dropoffNotes: `${SHAPE_1_LINE_ONLY}\n${cut}`,
      dropoffSellerNotes: longNote,
    });

    itBackend(
      'an edit of the note shows the whole edited note, not cut',
      () => {
        const backend = loadBackend();
        const editedNote = `Ring ONCE${cut.slice('Ring the'.length)}`;
        expect(Array.from(editedNote).length).toBeGreaterThan(200);
        const edited = restaurantEdits(
          backend,
          created,
          `${SHAPE_1_LINE_ONLY}\n${editedNote}`,
        );
        expect(notesFor(edited, 'dropoff')).toEqual([
          { author: 'restaurant', text: editedNote },
        ]);
      },
    );

    itBackend(
      'an edit that sends the note back as it was keeps the rider’s full note',
      () => {
        const backend = loadBackend();
        const edited = restaurantEdits(
          backend,
          created,
          `${SHAPE_1_LINE_ONLY}\n${cut}`,
        );
        expect(notesFor(edited, 'dropoff')).toEqual([
          { author: 'restaurant', text: longNote },
        ]);
      },
    );
  });

  describe('4. the backend and the app take off the same line (the hand copies agree)', () => {
    const cases: Array<[string, Partial<Order>, string]> = [
      [
        'shape 1',
        { dropoffFloor: '3', dropoffDoorbell: 'Papadopoulou' },
        SHAPE_1_LINE_ONLY,
      ],
      [
        'shape 2',
        { dropoffFloor: '3', dropoffDoorbell: 'Papadopoulou' },
        SHAPE_2_LINE_AND_NOTE,
      ],
      ['floor only', { dropoffFloor: '3', dropoffDoorbell: '' }, FLOOR_ONLY],
      [
        'doorbell only',
        { dropoffFloor: null, dropoffDoorbell: 'Papadopoulou' },
        DOORBELL_ONLY,
      ],
      [
        'floor and doorbell trimmed',
        { dropoffFloor: '  3 ', dropoffDoorbell: ' Papadopoulou  ' },
        SHAPE_2_LINE_AND_NOTE,
      ],
      [
        'a corrected floor',
        { dropoffFloor: '3', dropoffDoorbell: 'Papadopoulou' },
        'Floor: 4 · Doorbell: Papadopoulou\nRing twice',
      ],
      [
        'a doorbell added by hand',
        { dropoffFloor: '3', dropoffDoorbell: null },
        'Floor: 3 · Doorbell: Nikolaou\nRing twice',
      ],
      [
        'a note starting "Doorbell: "',
        { dropoffFloor: '3', dropoffDoorbell: 'Papadopoulou' },
        'Doorbell: broken, please knock',
      ],
      [
        'no floor or doorbell',
        { dropoffFloor: null, dropoffDoorbell: null },
        'Floor: 2\nRing',
      ],
    ];

    for (const [name, fields, text] of cases) {
      itBackend(`${name}: same note left on both sides`, () => {
        const backend = loadBackend();
        const order = orderWith({
          ...fields,
          dropoffNotes: text,
          dropoffSellerNotes: '',
        });
        // With no rider's copy, the app's customer note is the text behind
        // its line, the same as the backend's note behind its line.
        expect(customerNoteOf(order)).toBe(
          backend.noteBehindFloorLine(text, noteFields(order)).note,
        );
      });
    }

    itBackend(
      'the shared strings are this order’s own line on the backend too',
      () => {
        const backend = loadBackend();
        for (const [, shared, fields] of SHARED_SHAPES) {
          const order = orderWith(fields);
          expect(
            backend.noteBehindFloorLine(shared, noteFields(order)),
          ).toEqual({
            note: RESTAURANT_NOTE,
            hadLine: true,
          });
        }
      },
    );
  });
});
