import i18n from '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order, SplitRequest } from '@app/types/types';
import { coopClock } from '@app/utilities/timeWorked';
import { jobBoxesOf } from './jobBoxes';

// Spec 0086 (AC-8, AC-9): the boxes of a job's panel as plain data.
const NOW = 1_800_000_000_000;
const PAID_FROM = NOW + 9 * 60_000;
const LEAVE_FROM = NOW + 7 * 60_000;

const t = (key: string, options?: Record<string, unknown>) =>
  i18n.t(key, options) as string;

const order = (extra: Partial<Order> = {}): Order =>
  ({
    id: 'del-1',
    status: OrderStatus.courier_arrived_at_pickup_location,
    splitRequest: null,
    removalRequest: null,
    ...extra,
  } as unknown as Order);

const clocks = (extra = {}) => ({
  readyLine: '',
  secondsWaiting: null as number | null,
  splitSeconds: null as number | null,
  now: NOW,
  ...extra,
});

const split = (
  status: SplitRequest['status'],
  extra: Partial<SplitRequest> = {},
) => ({ status, adminNote: null, finalLegs: null, ...extra } as SplitRequest);

const removal = (status: string, extra = {}) =>
  ({
    status,
    decisionNote: null,
    ...extra,
  } as unknown as Order['removalRequest']);

const boxes = (o: Order, c = clocks()) => jobBoxesOf(o, c, t);
const keys = (o: Order, c = clocks()) => boxes(o, c).map(b => [b.key, b.tone]);

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

describe('the food and wait box (AC-8)', () => {
  it('is left out when there is nothing to say', () => {
    expect(boxes(order())).toEqual([]);
  });

  it('is blue while preparing and green once the food is ready', () => {
    expect(keys(order(), clocks({ readyLine: 'Preparing, ~8 min' }))).toEqual([
      ['food', 'blue'],
    ]);
    expect(
      keys(
        order({ foodReadyAt: '2027-01-15T10:00:00Z' }),
        clocks({ readyLine: 'Ready' }),
      ),
    ).toEqual([['food', 'green']]);
  });

  it('says the ready line, then the wait with "paid from"', () => {
    const [box] = boxes(
      order({ paidFromOnPhone: PAID_FROM }),
      clocks({ readyLine: 'Preparing, ~8 min', secondsWaiting: 372 }),
    );
    expect(box.title).toBe('Preparing, ~8 min');
    expect(box.line).toBe(`Waiting 6:12 · paid from ${coopClock(PAID_FROM)}`);
  });

  it('says the wait alone under the ready line with no "paid from"', () => {
    const [box] = boxes(
      order(),
      clocks({ readyLine: 'Ready', secondsWaiting: 61 }),
    );
    expect(box.line).toBe('Waiting 1:01');
  });

  it('with no ready line the wait is the title and "Paid from" its line', () => {
    const [box] = boxes(
      order({ paidFromOnPhone: PAID_FROM }),
      clocks({ secondsWaiting: 372 }),
    );
    expect(box.title).toBe('Waiting 6:12');
    expect(box.line).toBe(`Paid from ${coopClock(PAID_FROM)}`);
    expect(boxes(order(), clocks({ secondsWaiting: 5 }))[0].line).toBe(
      undefined,
    );
  });

  it('stands only at the restaurant', () => {
    for (const status of [OrderStatus.dispatched, OrderStatus.picked_up]) {
      expect(
        boxes(
          order({ status }),
          clocks({ readyLine: 'Ready', secondsWaiting: 5 }),
        ),
      ).toEqual([]);
    }
  });
});

describe('while a split request is open: one clock only', () => {
  const open = order({
    splitRequest: split('OPEN'),
    splitLeaveFromOnPhone: LEAVE_FROM,
    paidFromOnPhone: PAID_FROM,
  } as Partial<Order>);

  it('the ready line keeps a box of its own, above the split box, with no wait clock', () => {
    const got = boxes(
      open,
      clocks({
        readyLine: 'Preparing, ~8 min',
        secondsWaiting: 372,
        splitSeconds: 185,
      }),
    );
    expect(got.map(b => [b.key, b.tone])).toEqual([
      ['food', 'blue'],
      ['split-waiting', 'blue'],
    ]);
    expect(got[0]).toEqual({
      key: 'food',
      tone: 'blue',
      title: 'Preparing, ~8 min',
    });
    expect(got[1].title).toBe('Waiting for the split · 3:05');
    expect(got[1].line).toBe(`Leave from ${coopClock(LEAVE_FROM)}`);
    expect(JSON.stringify(got)).not.toMatch(/6:12|[Pp]aid from/);
  });

  it('with no ready line the split box takes the place alone', () => {
    expect(
      keys(open, clocks({ secondsWaiting: 372, splitSeconds: 185 })),
    ).toEqual([['split-waiting', 'blue']]);
  });

  it('names no leave time once it has come, or while the phone has none', () => {
    const at = boxes(open, clocks({ splitSeconds: 600, now: LEAVE_FROM }));
    expect(at[0].line).toBeUndefined();
    const unknown = boxes(
      order({ splitRequest: split('OPEN') }),
      clocks({ splitSeconds: 10 }),
    );
    expect(unknown[0].line).toBeUndefined();
    expect(boxes(order({ splitRequest: split('OPEN') }))[0]).toEqual({
      key: 'split-waiting',
      tone: 'blue',
      title: 'Waiting for the split',
    });
  });
});

describe("dispatch's answers (AC-9)", () => {
  it('stand after the food box in the order: split refused, split confirmed, removal asked, removal refused', () => {
    expect(
      keys(
        order({
          splitRequest: split('REFUSED'),
          removalRequest: removal('OPEN'),
        }),
        clocks({ readyLine: 'Ready' }),
      ),
    ).toEqual([
      ['food', 'blue'],
      ['split-refused', 'red'],
      ['removal-waiting', 'blue'],
    ]);
    expect(
      keys(
        order({
          splitRequest: split('CONFIRMED'),
          removalRequest: removal('DECLINED'),
        }),
        clocks({ readyLine: 'Ready' }),
      ),
    ).toEqual([
      ['food', 'blue'],
      ['split-confirmed', 'green'],
      ['removal-declined', 'red'],
    ]);
  });

  it('a confirm names the box the rider keeps, from the confirmed legs, never "box 1"', () => {
    const [box] = boxes(
      order({
        splitRequest: split('CONFIRMED', {
          proposedLegs: [{ boxSize: 'LARGE' }],
          finalLegs: [{ boxSize: 'MEDIUM' }, { boxSize: 'SMALL' }],
        } as Partial<SplitRequest>),
      }),
    );
    expect(box.title).toBe('Split by dispatch: you take the Medium box');
    expect(box.title).not.toMatch(/box 1/);
    expect(boxes(order({ splitRequest: split('CONFIRMED') }))[0].title).toBe(
      'Split by dispatch: you take your box',
    );
  });

  it('the two split answers show only at the restaurant; a removal answer at every stage', () => {
    for (const status of [OrderStatus.dispatched, OrderStatus.picked_up]) {
      expect(keys(order({ status, splitRequest: split('REFUSED') }))).toEqual(
        [],
      );
      expect(keys(order({ status, splitRequest: split('CONFIRMED') }))).toEqual(
        [],
      );
      expect(keys(order({ status, removalRequest: removal('OPEN') }))).toEqual([
        ['removal-waiting', 'blue'],
      ]);
    }
  });

  it.each([
    [
      'split',
      (note: string | null, erased?: string) =>
        order({
          splitRequest: split('REFUSED', {
            adminNote: note,
            textErasedAt: erased,
          }),
        }),
      'Dispatch says it fits',
      'Dispatch says it fits',
    ],
    [
      'removal',
      (note: string | null, erased?: string) =>
        order({
          removalRequest: removal('DECLINED', {
            decisionNote: note,
            textErasedAt: erased,
          }),
        }),
      'Dispatch said no',
      'Dispatch said no to your removal request.',
    ],
  ])(
    'a refused %s: a note opens whole, an erased one says so and opens nothing',
    (_name, make, title, alone) => {
      const [kept] = boxes(make('  Turn the platter sideways  '));
      expect(kept.title).toBe(title);
      expect(kept.line).toBe('Turn the platter sideways');
      expect(kept.opens).toEqual({ title, body: 'Turn the platter sideways' });

      const [erased] = boxes(make('old words', '2027-01-01T00:00:00Z'));
      expect(erased.line).toBe('(text erased)');
      expect(erased.opens).toBeUndefined();
      expect(JSON.stringify(erased)).not.toContain('old words');

      const [none] = boxes(make(null));
      expect(none.title).toBe(alone);
      expect(none.line).toBeUndefined();
      expect(none.opens).toBeUndefined();
    },
  );
});
