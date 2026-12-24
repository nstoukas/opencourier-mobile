import { OrderStatus } from '@app/types/enums';
import { RouteLeg, RouteLegKind, RoutePoint } from '@app/types/route';
import {
  FALLBACK_CENTRE,
  FIRST_ROUTE_ASK,
  isBeforePickup,
  isOffRoute,
  legLines,
  metresBetween,
  NEW_RIDER_DAYS,
  nextRouteAsk,
  OFF_ROUTE_REFETCH_MS,
  restaurantLayerOn,
  riderLegFromHere,
  ROUTE_REFETCH_MS,
  RouteAsk,
  routeRefetchMs,
  STALE_RIDER_LEG_METRES,
  visibleLegs,
} from './routeLegs';

describe('routeLegs (spec 0018, AC-6, AC-7, AC-11)', () => {
  const origin: RoutePoint = { latitude: 39.3622, longitude: 22.9425 };

  // Calculate a point north of origin at approximately given metres
  const pointAtMetresNorth = (from: RoutePoint, metres: number): RoutePoint => {
    const latDelta = (metres / 6371000) * (180 / Math.PI);
    return {
      latitude: from.latitude + latDelta,
      longitude: from.longitude,
    };
  };

  describe('metresBetween and constants', () => {
    it('defines STALE_RIDER_LEG_METRES as 200, NEW_RIDER_DAYS as 30, and FALLBACK_CENTRE as Volos', () => {
      expect(STALE_RIDER_LEG_METRES).toBe(200);
      expect(NEW_RIDER_DAYS).toBe(30);
      expect(FALLBACK_CENTRE).toEqual({
        latitude: 39.3622,
        longitude: 22.9425,
      });
    });

    it('calculates metresBetween using the haversine formula', () => {
      expect(metresBetween(origin, origin)).toBe(0);
      const point100m = pointAtMetresNorth(origin, 100);
      expect(Math.round(metresBetween(origin, point100m))).toBe(100);
    });
  });

  describe('visibleLegs (AC-6)', () => {
    const pickupToDropoffLeg: RouteLeg = {
      kind: RouteLegKind.PickupToDropoff,
      distanceMetres: 1500,
      durationSeconds: 300,
      points: [
        { latitude: 39.365, longitude: 22.945 },
        { latitude: 39.37, longitude: 22.95 },
      ],
    };

    it('keeps PICKUP_TO_DROPOFF always, even when ownPosition is null', () => {
      expect(visibleLegs([pickupToDropoffLeg], null)).toEqual([
        pickupToDropoffLeg,
      ]);
    });

    it('drops a rider leg when own position is null', () => {
      const riderLeg: RouteLeg = {
        kind: RouteLegKind.RiderToPickup,
        distanceMetres: 500,
        durationSeconds: 120,
        points: [origin, { latitude: 39.365, longitude: 22.945 }],
      };
      expect(visibleLegs([riderLeg, pickupToDropoffLeg], null)).toEqual([
        pickupToDropoffLeg,
      ]);
    });

    it('drops a rider leg when the leg has no points', () => {
      const emptyRiderLeg: RouteLeg = {
        kind: RouteLegKind.RiderToPickup,
        distanceMetres: 500,
        durationSeconds: 120,
        points: [],
      };
      expect(visibleLegs([emptyRiderLeg, pickupToDropoffLeg], origin)).toEqual([
        pickupToDropoffLeg,
      ]);
    });

    it('keeps a rider leg when within 200 m (testing 199 m) and drops at 201 m', () => {
      const point199m = pointAtMetresNorth(origin, 199);
      const point201m = pointAtMetresNorth(origin, 201);

      // Verify exact distances
      expect(metresBetween(origin, point199m)).toBeLessThan(200);
      expect(metresBetween(origin, point201m)).toBeGreaterThan(200);

      const legAt199: RouteLeg = {
        kind: RouteLegKind.RiderToPickup,
        distanceMetres: 1000,
        durationSeconds: 200,
        points: [point199m, { latitude: 39.37, longitude: 22.95 }],
      };

      const legAt201: RouteLeg = {
        kind: RouteLegKind.RiderToPickup,
        distanceMetres: 1000,
        durationSeconds: 200,
        points: [point201m, { latitude: 39.37, longitude: 22.95 }],
      };

      expect(visibleLegs([legAt199], origin)).toEqual([legAt199]);
      expect(visibleLegs([legAt201], origin)).toEqual([]);
    });

    it('applies the 200 m rule to RIDER_TO_DROPOFF as well', () => {
      const point150m = pointAtMetresNorth(origin, 150);
      const point250m = pointAtMetresNorth(origin, 250);

      const closeRiderToDropoff: RouteLeg = {
        kind: RouteLegKind.RiderToDropoff,
        distanceMetres: 800,
        durationSeconds: 180,
        points: [point150m, { latitude: 39.38, longitude: 22.96 }],
      };

      const staleRiderToDropoff: RouteLeg = {
        kind: RouteLegKind.RiderToDropoff,
        distanceMetres: 800,
        durationSeconds: 180,
        points: [point250m, { latitude: 39.38, longitude: 22.96 }],
      };

      expect(visibleLegs([closeRiderToDropoff], origin)).toEqual([
        closeRiderToDropoff,
      ]);
      expect(visibleLegs([staleRiderToDropoff], origin)).toEqual([]);
    });
  });

  describe('legLines (AC-7)', () => {
    it('maps RIDER_TO_PICKUP to toRestaurant and PICKUP_TO_DROPOFF to toCustomer with km (one decimal) and rounded minutes (min 1)', () => {
      const legs: RouteLeg[] = [
        {
          kind: RouteLegKind.RiderToPickup,
          distanceMetres: 1234,
          durationSeconds: 240, // 4 min
          points: [origin],
        },
        {
          kind: RouteLegKind.PickupToDropoff,
          distanceMetres: 2900,
          durationSeconds: 310, // 5.16 min -> 5 min
          points: [origin],
        },
      ];

      const lines = legLines(legs);
      expect(lines.toRestaurant).toEqual({ km: '1.2', minutes: 4 });
      expect(lines.toCustomer).toEqual({ km: '2.9', minutes: 5 });
    });

    it('prefers RIDER_TO_DROPOFF over PICKUP_TO_DROPOFF for toCustomer', () => {
      const legs: RouteLeg[] = [
        {
          kind: RouteLegKind.PickupToDropoff,
          distanceMetres: 3000,
          durationSeconds: 600,
          points: [origin],
        },
        {
          kind: RouteLegKind.RiderToDropoff,
          distanceMetres: 1500,
          durationSeconds: 180,
          points: [origin],
        },
      ];

      const lines = legLines(legs);
      expect(lines.toCustomer).toEqual({ km: '1.5', minutes: 3 });
      expect(lines.toRestaurant).toBeUndefined();
    });

    it('ensures minutes is at least 1 even for short durations (0 or 20 seconds)', () => {
      const legs: RouteLeg[] = [
        {
          kind: RouteLegKind.RiderToPickup,
          distanceMetres: 50,
          durationSeconds: 20,
          points: [origin],
        },
      ];

      const lines = legLines(legs);
      expect(lines.toRestaurant).toEqual({ km: '0.1', minutes: 1 });
    });

    it('returns undefined when legs are missing', () => {
      const lines = legLines([]);
      expect(lines.toRestaurant).toBeUndefined();
      expect(lines.toCustomer).toBeUndefined();
    });
  });

  describe('restaurantLayerOn (AC-11)', () => {
    const fixedNow = new Date('2026-11-02T12:00:00Z').getTime();

    it('respects saved on/off over rider account age', () => {
      // Saved 'on' wins even if account is 100 days old
      const oldAccount = new Date(
        fixedNow - 100 * 24 * 60 * 60 * 1000,
      ).toISOString();
      expect(restaurantLayerOn('on', oldAccount, fixedNow)).toBe(true);

      // Saved 'off' wins even if account is 2 days old
      const freshAccount = new Date(
        fixedNow - 2 * 24 * 60 * 60 * 1000,
      ).toISOString();
      expect(restaurantLayerOn('off', freshAccount, fixedNow)).toBe(false);
    });

    it('defaults to on at 29 days and off at 31 days when no choice is saved', () => {
      const day29Account = new Date(
        fixedNow - 29 * 24 * 60 * 60 * 1000,
      ).toISOString();
      const day31Account = new Date(
        fixedNow - 31 * 24 * 60 * 60 * 1000,
      ).toISOString();

      expect(restaurantLayerOn(null, day29Account, fixedNow)).toBe(true);
      expect(restaurantLayerOn(null, day31Account, fixedNow)).toBe(false);
    });

    it('defaults to off when account createdAt is missing or invalid', () => {
      expect(restaurantLayerOn(null, undefined, fixedNow)).toBe(false);
      expect(restaurantLayerOn(null, 'not-a-valid-date', fixedNow)).toBe(false);
    });
  });

  describe('isBeforePickup', () => {
    it('returns true for ACCEPTED, DISPATCHED, and COURIER_ARRIVED_AT_PICKUP_LOCATION only', () => {
      expect(isBeforePickup(OrderStatus.accepted)).toBe(true);
      expect(isBeforePickup(OrderStatus.dispatched)).toBe(true);
      expect(
        isBeforePickup(OrderStatus.courier_arrived_at_pickup_location),
      ).toBe(true);

      expect(isBeforePickup(OrderStatus.picked_up)).toBe(false);
      expect(isBeforePickup(OrderStatus.on_the_way)).toBe(false);
      expect(
        isBeforePickup(OrderStatus.courier_arrived_at_dropoff_location),
      ).toBe(false);
      expect(isBeforePickup(OrderStatus.dropped_off)).toBe(false);
      expect(isBeforePickup(OrderStatus.canceled)).toBe(false);
    });
  });
});

// Row 373: a moving rider keeps the line, km and minutes. The rider is measured against the whole drawn
// road, and only the part still ahead is kept.
describe('the rider leg during a ride (row 373)', () => {
  const origin: RoutePoint = { latitude: 39.3622, longitude: 22.9425 };
  const METRES_PER_DEGREE = (6371000 * Math.PI) / 180;
  // The point so many metres north and east of the origin.
  const at = (north: number, east: number = 0): RoutePoint => ({
    latitude: origin.latitude + north / METRES_PER_DEGREE,
    longitude:
      origin.longitude +
      east / (METRES_PER_DEGREE * Math.cos((origin.latitude * Math.PI) / 180)),
  });
  const riderLeg = (
    points: RoutePoint[],
    kind: RouteLegKind = RouteLegKind.RiderToPickup,
  ): RouteLeg => ({
    kind,
    distanceMetres: 2000,
    durationSeconds: 400,
    points,
  });
  const expectNear = (point: RoutePoint, expected: RoutePoint) =>
    expect(metresBetween(point, expected)).toBeLessThan(2);

  it.each([RouteLegKind.RiderToPickup, RouteLegKind.RiderToDropoff])(
    '%s: 400 m along keeps the leg, drops the points behind and shrinks km and minutes alike',
    kind => {
      const leg = riderLeg([at(0), at(150), at(300), at(600), at(1000)], kind);
      const [ahead] = visibleLegs([leg], at(400));

      expect(ahead.kind).toBe(kind);
      expect(ahead.points).toHaveLength(3);
      expectNear(ahead.points[0], at(400));
      expect(ahead.points.slice(1)).toEqual([at(600), at(1000)]);
      // 600 of 1000 drawn metres are left: the server's own figures are cut in that proportion.
      expect(ahead.distanceMetres).toBeCloseTo(1200, 0);
      expect(ahead.durationSeconds).toBeCloseTo(240, 0);
    },
  );

  it('measures between two points that are far apart, not only to the points', () => {
    const leg = riderLeg([at(0), at(1000)]);
    const [ahead] = visibleLegs([leg], at(500));

    expectNear(ahead.points[0], at(500));
    expect(ahead.points[1]).toEqual(at(1000));
    expect(ahead.distanceMetres).toBeCloseTo(1000, 0);
    expect(ahead.durationSeconds).toBeCloseTo(200, 0);
  });

  it('does the same on a road running east, where a degree is shorter', () => {
    const leg = riderLeg([at(0, 0), at(0, 1000)]);
    const [ahead] = visibleLegs([leg], at(0, 750));

    expectNear(ahead.points[0], at(0, 750));
    expect(ahead.distanceMetres).toBeCloseTo(500, 0);
  });

  it('keeps the leg 199 m to the side of the middle of a piece, and hides it at 201 m', () => {
    const leg = riderLeg([at(0), at(1000)]);

    expect(visibleLegs([leg], at(500, 199))).toHaveLength(1);
    expect(visibleLegs([leg], at(500, -199))).toHaveLength(1);
    expect(visibleLegs([leg], at(500, 201))).toEqual([]);
    expect(visibleLegs([leg], at(1250))).toEqual([]);
  });

  it('hands back the very same leg to a rider at or behind the start', () => {
    const leg = riderLeg([at(0), at(1000)]);

    expect(riderLegFromHere(leg, at(0))).toBe(leg);
    expect(riderLegFromHere(leg, at(-150))).toBe(leg);
    expect(riderLegFromHere(leg, at(-50, 80))).toBe(leg);
  });

  it('on a road ridden out and back keeps the earlier pass, so no less than what is left is shown', () => {
    const leg = riderLeg([at(0), at(1000), at(0)]);
    const [ahead] = visibleLegs([leg], at(500));

    expect(ahead.distanceMetres).toBeCloseTo(1500, 0);
  });

  it('does not change the leg it was given', () => {
    const points = [at(0), at(500), at(1000)];
    const leg = riderLeg(points);
    visibleLegs([leg], at(700));

    expect(leg).toEqual(riderLeg([at(0), at(500), at(1000)]));
  });

  it.each([RouteLegKind.PickupToDropoff, RouteLegKind.BetweenStops])(
    '%s is never trimmed or hidden',
    kind => {
      const leg = riderLeg([at(0), at(1000)], kind);

      expect(visibleLegs([leg], at(500))[0]).toBe(leg);
      expect(visibleLegs([leg], at(500, 5000))[0]).toBe(leg);
      expect(visibleLegs([leg], null)[0]).toBe(leg);
    },
  );

  it('handles an empty, a one point and a zero length line without NaN', () => {
    expect(riderLegFromHere(riderLeg([]), at(0))).toBeNull();

    const one = riderLeg([at(0)]);
    expect(riderLegFromHere(one, at(199))).toBe(one);
    expect(riderLegFromHere(one, at(201))).toBeNull();

    const nowhere = riderLeg([at(0), at(0)]);
    const kept = riderLegFromHere(nowhere, at(100))!;
    expect(kept.distanceMetres).toBe(2000);
    expect(kept.durationSeconds).toBe(400);
    expect(riderLegFromHere(nowhere, at(500))).toBeNull();

    // A doubled point in the middle of a road.
    const doubled = riderLeg([at(0), at(500), at(500), at(1000)]);
    const ahead = riderLegFromHere(doubled, at(750))!;
    expect(ahead.distanceMetres).toBeCloseTo(500, 0);
    for (const point of ahead.points) {
      expect(Number.isFinite(point.latitude)).toBe(true);
      expect(Number.isFinite(point.longitude)).toBe(true);
    }
  });

  // The km shown when the drawn line is measured as long as the server says it is.
  const shownMetres = (points: RoutePoint[], metres: number, own: RoutePoint) =>
    riderLegFromHere({ ...riderLeg(points), distanceMetres: metres }, own)!
      .distanceMetres;
  // A few metres of error, the same on every run.
  const noise = (step: number) => ((step * 7) % 11) - 5;

  it('on a plain line shows what is left at every place along it', () => {
    for (let north = 0; north <= 1000; north += 37) {
      for (const east of [-20, -3, 0, 3, 20]) {
        const shown = shownMetres([at(0), at(1000)], 1000, at(north, east));
        expect(Math.abs(shown - (1000 - north))).toBeLessThan(2);
      }
    }
  });

  it.each([0, 8, 40, 100, 199])(
    'on a line of 10 m pieces finds the nearest place, %i m to the side',
    side => {
      const line = Array.from({ length: 101 }, (_, i) => at(i * 10));
      for (let north = 3; north < 1000; north += 41) {
        const shown = shownMetres(line, 1000, at(north, side));
        expect(Math.abs(shown - (1000 - north))).toBeLessThan(2);
      }
    },
  );

  // 600 m out and 600 m back on the same road, the two passes drawn a few metres apart.
  const outAndBack = (piece: number): RoutePoint[] => {
    const steps = 600 / piece;
    const out = Array.from({ length: steps + 1 }, (_, i) =>
      at(i * piece, noise(i)),
    );
    const back = Array.from({ length: steps }, (_, i) =>
      at(600 - (i + 1) * piece, noise(i + steps + 1)),
    );
    return [...out, ...back];
  };

  it.each([600, 100, 10])(
    'out and back in %i m pieces with a few metres of noise never shows less than what is left on the way out',
    piece => {
      const line = outAndBack(piece);
      const short: string[] = [];
      for (let north = 5; north < 600; north += 13) {
        for (const east of [-6, -3, 0, 3, 6]) {
          const left = 1200 - north;
          const shown = shownMetres(line, 1200, at(north, east));
          if (shown < left - 30) {
            short.push(
              `${north} m north, ${east} m east: ${Math.round(
                shown,
              )} shown, ${left} left`,
            );
          }
        }
      }
      expect(short).toEqual([]);
    },
  );

  it('is off the route only with a position, a rider leg, and more than 200 m between them', () => {
    const legs = [riderLeg([at(0), at(1000)])];

    expect(isOffRoute(legs, at(500))).toBe(false);
    expect(isOffRoute(legs, at(500, 199))).toBe(false);
    expect(isOffRoute(legs, at(500, 201))).toBe(true);
    expect(isOffRoute(legs, null)).toBe(false);
    expect(isOffRoute(undefined, at(500, 500))).toBe(false);
    expect(isOffRoute([], at(500, 500))).toBe(false);
    expect(
      isOffRoute(
        [riderLeg([at(0), at(1000)], RouteLegKind.BetweenStops)],
        at(500, 500),
      ),
    ).toBe(false);
  });

  it('waits 15 s from off the route until the next answer, and tries that once', () => {
    expect(ROUTE_REFETCH_MS).toBe(60000);
    expect(OFF_ROUTE_REFETCH_MS).toBe(15000);
    const next = (before: RouteAsk, answeredAt: number, off: boolean) => {
      const ask = nextRouteAsk(before, answeredAt, off);
      return { ask, ms: routeRefetchMs(ask) };
    };

    const onLine = next(FIRST_ROUTE_ASK, 1, false);
    expect(onLine.ms).toBe(60000);
    const off = next(onLine.ask, 1, true);
    expect(off.ms).toBe(15000);
    // Back and forth over the edge: the wait does not change.
    const back = next(off.ask, 1, false);
    expect(back.ms).toBe(15000);
    expect(next(back.ask, 1, true).ms).toBe(15000);
    // The new answer is off again: once a minute, however often it is worked out.
    const stillOff = next(back.ask, 2, true);
    expect(stillOff.ms).toBe(60000);
    expect(next(stillOff.ask, 2, true).ms).toBe(60000);
    // On the line, then off: soon again.
    const again = next(stillOff.ask, 2, false);
    expect(again.ms).toBe(60000);
    expect(next(again.ask, 2, true).ms).toBe(15000);
    // An answer the rider is on starts fresh, and so does a job with no answer yet.
    expect(next(off.ask, 3, false).ms).toBe(60000);
    expect(next(next(off.ask, 3, false).ask, 3, true).ms).toBe(15000);
    expect(next(stillOff.ask, 0, false).ask).toEqual({
      answeredAt: 0,
      wasOff: false,
      triedSoon: false,
    });
  });
});
