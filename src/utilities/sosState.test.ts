import { SosState, sosStateOf } from './sosState';

// Spec 0093 (AC-1, AC-2): which one thing the SOS screen says.
type Facts = Parameters<typeof sosStateOf>[0];

// Every fact in its quietest, best value: alerted, location on, position found, nothing waiting.
const fine: Facts = {
  closedByCoop: false,
  alerted: true,
  noSignal: false,
  mustRetry: false,
  pointsWaiting: false,
  hasLocation: true,
  hasFix: true,
};
const NAMES = Object.keys(fine) as (keyof Facts)[];

// All 128 ways the seven facts can stand.
const everyCombination: Facts[] = Array.from({ length: 128 }, (_, n) =>
  NAMES.reduce(
    // One binary digit of `n` for each fact.
    (facts, name, bit) => ({
      ...facts,
      [name]: Math.floor(n / 2 ** bit) % 2 === 1,
    }),
    {} as Facts,
  ),
);

describe('sosStateOf (spec 0093, AC-1)', () => {
  it.each<[SosState, Partial<Facts>]>([
    ['closedByCoop', { closedByCoop: true }],
    ['noSignal', { alerted: false, noSignal: true }],
    ['alerting', { alerted: false }],
    ['alertedNoLocation', { hasLocation: false }],
    ['alertedWaiting', { pointsWaiting: true, noSignal: true }],
    ['alertedWaiting', { pointsWaiting: true, mustRetry: true }],
    ['alertedFinding', { hasFix: false }],
    ['alerted', {}],
  ])('%s: %j', (state, change) => {
    expect(sosStateOf({ ...fine, ...change })).toBe(state);
  });

  it('a start that must be tried again, with an answer, is still "Alerting", not "No signal"', () => {
    expect(sosStateOf({ ...fine, alerted: false, mustRetry: true })).toBe(
      'alerting',
    );
  });

  it('positions that wait with a last send that went fine, or a failed send with nothing waiting, say "shared"', () => {
    expect(sosStateOf({ ...fine, pointsWaiting: true })).toBe('alerted');
    expect(sosStateOf({ ...fine, noSignal: true })).toBe('alerted');
    expect(sosStateOf({ ...fine, mustRetry: true })).toBe('alerted');
  });

  it('the first that is true wins, in the order of the spec', () => {
    const worst: Facts = {
      closedByCoop: true,
      alerted: false,
      noSignal: true,
      mustRetry: true,
      pointsWaiting: true,
      hasLocation: false,
      hasFix: false,
    };
    expect(sosStateOf(worst)).toBe('closedByCoop');
    expect(sosStateOf({ ...worst, closedByCoop: false })).toBe('noSignal');
    expect(sosStateOf({ ...worst, closedByCoop: false, noSignal: false })).toBe(
      'alerting',
    );
    expect(sosStateOf({ ...worst, closedByCoop: false, alerted: true })).toBe(
      'alertedNoLocation',
    );
    expect(
      sosStateOf({
        ...worst,
        closedByCoop: false,
        alerted: true,
        hasLocation: true,
      }),
    ).toBe('alertedWaiting');
    expect(
      sosStateOf({
        ...worst,
        closedByCoop: false,
        alerted: true,
        hasLocation: true,
        pointsWaiting: false,
      }),
    ).toBe('alertedFinding');
  });

  it('"alerted" (position shared) never comes out with no location, no position found, waiting points, no start or a closed SOS', () => {
    expect(everyCombination).toHaveLength(128);
    const shared = everyCombination.filter(f => sosStateOf(f) === 'alerted');
    // Not vacuous: some combinations do say it.
    expect(shared.length).toBeGreaterThan(0);
    for (const f of shared) {
      expect(f.closedByCoop).toBe(false);
      expect(f.alerted).toBe(true);
      expect(f.hasLocation).toBe(true);
      expect(f.hasFix).toBe(true);
      expect(f.pointsWaiting && (f.noSignal || f.mustRetry)).toBe(false);
    }
  });
});
