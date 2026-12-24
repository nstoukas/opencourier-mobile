import { OrderStatus } from '@app/types/enums';
import { RouteLeg, RouteLegKind, RoutePoint } from '@app/types/route';
import { kmNumber } from '@app/utilities/locale';

// Spec 0018's rules for drawing a route and the cards' distance lines, kept
// apart from the screens so each rule can be tested on its own.

// Further than this from the drawn road, the rider is not on it: the rider leg
// is hidden (AC-6).
export const STALE_RIDER_LEG_METRES = 200;

// The restaurant layer is on by default for this many days after a rider's
// account was made, unless the rider chose (AC-11).
export const NEW_RIDER_DAYS = 30;

// Where the map looks when it knows nothing else: central Volos (AC-5).
export const FALLBACK_CENTRE: RoutePoint = {
  latitude: 39.3622,
  longitude: 22.9425,
};

const EARTH_RADIUS_METRES = 6371000;

// Straight line metres between two points (the haversine formula). Only used
// to compare two points on the phone, never to price or pay anything.
export const metresBetween = (a: RoutePoint, b: RoutePoint): number => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) *
      Math.cos(toRadians(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.sqrt(h));
};

export const isRiderLeg = (leg: RouteLeg): boolean =>
  leg.kind === RouteLegKind.RiderToPickup ||
  leg.kind === RouteLegKind.RiderToDropoff;

// About how wrong a phone's position is in a street.
const POSITION_ERROR_METRES = 25;

// A place in metres east (x) and north (y) of the rider, who is then at (0, 0).
type FlatPoint = { x: number; y: number };

// The part of a rider leg still ahead of the rider, with its km and minutes cut in the same proportion, or
// null when no part of the line is near enough (row 373). The line is measured between its points too: two
// neighbours can be hundreds of metres apart. Over a town's distances the earth counts as flat here.
export const riderLegFromHere = (
  leg: RouteLeg,
  own: RoutePoint,
): RouteLeg | null => {
  if (leg.points.length === 0) {
    return null;
  }
  if (leg.points.length === 1) {
    return metresBetween(leg.points[0], own) <= STALE_RIDER_LEG_METRES
      ? leg
      : null;
  }

  const metresPerDegree = (EARTH_RADIUS_METRES * Math.PI) / 180;
  // A degree of longitude is shorter the further north one is.
  const metresPerDegreeEast =
    metresPerDegree * Math.cos((own.latitude * Math.PI) / 180);
  const flat: FlatPoint[] = leg.points.map(point => ({
    x: (point.longitude - own.longitude) * metresPerDegreeEast,
    y: (point.latitude - own.latitude) * metresPerDegree,
  }));

  // Per piece of the line, the place on it nearest the rider: how far along it (0 to 1), where, how many metres from
  // the rider, and the line's length up to there.
  const places: {
    metres: number;
    piece: number;
    along: number;
    x: number;
    y: number;
    behind: number;
  }[] = [];
  let whole = 0;
  for (let piece = 0; piece < flat.length - 1; piece++) {
    const from = flat[piece];
    const dx = flat[piece + 1].x - from.x;
    const dy = flat[piece + 1].y - from.y;
    const length = Math.hypot(dx, dy);
    // Where a square line from the rider meets this piece, kept between its two ends.
    const along =
      length === 0
        ? 0
        : Math.min(
            1,
            Math.max(0, -(from.x * dx + from.y * dy) / (length * length)),
          );
    const x = from.x + along * dx;
    const y = from.y + along * dy;
    places.push({
      metres: Math.hypot(x, y),
      piece,
      along,
      x,
      y,
      behind: whole + along * length,
    });
    whole += length;
  }

  const least = Math.min(...places.map(place => place.metres));
  if (least > STALE_RIDER_LEG_METRES) {
    return null;
  }
  // A road ridden out and back passes the rider twice, and the phone's position can't tell the two apart. The first
  // pass counts, so the way still to ride is never cut off: the first place the line stops coming nearer, if it is
  // about as near as the nearest of all. Nearest before a piece's end (`along < 1`) means it already moves away again.
  const nearest =
    places.find(
      (place, index) =>
        place.metres <= least + POSITION_ERROR_METRES &&
        (place.along < 1 ||
          index === places.length - 1 ||
          places[index + 1].metres >= place.metres),
    ) ?? places[0];
  // At the start or before it: all of it is still ahead.
  if (nearest.piece === 0 && nearest.along === 0) {
    return leg;
  }
  const shareAhead = whole > 0 ? (whole - nearest.behind) / whole : 1;
  return {
    ...leg,
    points: [
      {
        latitude: own.latitude + nearest.y / metresPerDegree,
        longitude: own.longitude + nearest.x / metresPerDegreeEast,
      },
      ...leg.points.slice(nearest.piece + 1),
    ],
    distanceMetres: leg.distanceMetres * shareAhead,
    durationSeconds: leg.durationSeconds * shareAhead,
  };
};

// The legs worth drawing (AC-6). A rider leg is hidden when the phone has no
// position of its own (permission refused, no fix yet), or when that position is
// more than 200 m from the drawn road. Only the part still ahead is kept.
export const visibleLegs = (
  legs: RouteLeg[],
  ownPosition: RoutePoint | null,
): RouteLeg[] => {
  const visible: RouteLeg[] = [];
  for (const leg of legs) {
    if (!isRiderLeg(leg)) {
      visible.push(leg);
      continue;
    }
    const ahead = ownPosition && riderLegFromHere(leg, ownPosition);
    if (ahead) {
      visible.push(ahead);
    }
  }
  return visible;
};

// How often a job's route is asked for (AC-6).
export const ROUTE_REFETCH_MS = 60 * 1000;
// Off the drawn road: soon, but after the phone's new position (sent every 10 s on a job) has reached the
// server, or the answer would start from the old place.
export const OFF_ROUTE_REFETCH_MS = 15 * 1000;

export const isOffRoute = (
  legs: RouteLeg[] | undefined,
  ownPosition: RoutePoint | null,
): boolean => {
  const riderLeg = legs?.find(isRiderLeg);
  return (
    ownPosition !== null &&
    riderLeg !== undefined &&
    riderLegFromHere(riderLeg, ownPosition) === null
  );
};

// What the waiting time follows: which answer is drawn, whether the rider has been off it, and whether asking soon was
// already tried and did not help.
export type RouteAsk = {
  answeredAt: number;
  wasOff: boolean;
  triedSoon: boolean;
};

export const FIRST_ROUTE_ASK: RouteAsk = {
  answeredAt: 0,
  wasOff: false,
  triedSoon: false,
};

// `wasOff` stays until the next answer: TanStack Query starts its wait again whenever the time changes, so a rider going
// back and forth over the 200 m edge would never get a new line.
export const nextRouteAsk = (
  before: RouteAsk,
  answeredAt: number,
  off: boolean,
): RouteAsk => {
  if (answeredAt !== before.answeredAt) {
    return { answeredAt, wasOff: off, triedSoon: off && before.wasOff };
  }
  if (off) {
    return { ...before, wasOff: true };
  }
  return before.triedSoon
    ? { answeredAt, wasOff: false, triedSoon: false }
    : before;
};

// Asking soon is tried once: a rider waiting far from any road gets an answer that is off again, and then once a minute
// is enough.
export const routeRefetchMs = (ask: RouteAsk): number =>
  ask.wasOff && !ask.triedSoon ? OFF_ROUTE_REFETCH_MS : ROUTE_REFETCH_MS;

// Before the food is collected the rider rides to the restaurant first.
export const isBeforePickup = (status: string): boolean =>
  status === OrderStatus.accepted ||
  status === OrderStatus.dispatched ||
  status === OrderStatus.courier_arrived_at_pickup_location;

export type LegFigures = { km: string; minutes: number };

const figuresOf = (leg: RouteLeg | undefined): LegFigures | undefined =>
  leg === undefined
    ? undefined
    : {
        // One decimal, as the rider reads it: 1234 m is "1,2" in Greek, "1.2" in English.
        km: kmNumber(leg.distanceMetres / 1000),
        // Whole minutes, never "0 min" for a short hop.
        minutes: Math.max(1, Math.round(leg.durationSeconds / 60)),
      };

// The cards' two distance lines (AC-7), from the legs that are drawn. Each is
// left out when its leg is not there.
export const legLines = (
  legs: RouteLeg[],
): { toRestaurant?: LegFigures; toCustomer?: LegFigures } => {
  const byKind = (kind: RouteLegKind) => legs.find(leg => leg.kind === kind);
  const riderToDropoff = byKind(RouteLegKind.RiderToDropoff);
  return {
    toRestaurant: figuresOf(byKind(RouteLegKind.RiderToPickup)),
    toCustomer: figuresOf(
      riderToDropoff ?? byKind(RouteLegKind.PickupToDropoff),
    ),
  };
};

// Whether the restaurant layer starts on (AC-11): the rider's saved choice
// wins; with none, it is on during the account's first 30 days.
export const restaurantLayerOn = (
  saved: 'on' | 'off' | null,
  accountCreatedAt: string | undefined,
  now: number = Date.now(),
): boolean => {
  if (saved !== null) {
    return saved === 'on';
  }
  const created = accountCreatedAt ? Date.parse(accountCreatedAt) : NaN;
  if (Number.isNaN(created)) {
    return false;
  }
  return now - created < NEW_RIDER_DAYS * 24 * 60 * 60 * 1000;
};
