import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Callout, Polyline } from 'react-native-maps';
import { useTranslation } from 'react-i18next';
import {
  color,
  control,
  radius,
  shadow,
  space,
  typeScale,
  withAlpha,
} from '@app/styles/theme';
import { mapStyle } from '@app/styles/mapStyle';
import { Icon } from '@app/components/Icon/Icon';
import { StackIcon } from 'phosphor-react-native/src/icons/Stack';
import { CrosshairIcon } from 'phosphor-react-native/src/icons/Crosshair';
import { StorefrontIcon } from 'phosphor-react-native/src/icons/Storefront';
import { HouseLineIcon } from 'phosphor-react-native/src/icons/HouseLine';
import { PickupPoint, RouteLeg, RoutePoint, RouteStop } from '@app/types/route';
import { FALLBACK_CENTRE, isRiderLeg } from '@app/utilities/routeLegs';
import { StillMarker } from '@app/components/RouteMap/StillMarker';
import { DropoffLabel } from '@app/components/RouteMap/DropoffLabel';
import { fitPadding } from '@app/components/RouteMap/fitPadding';

// How long after a new card its height still counts as that card settling.
const CARD_SETTLES_MS = 1000;

type Props = {
  // The legs to draw, already filtered by `visibleLegs` (spec 0018, AC-6).
  legs: RouteLeg[];
  // The pins of the offer or job in the card; none when the card has nothing.
  pickup?: RoutePoint;
  dropoff?: RoutePoint;
  // Spec 0083 (AC-6): the street shown under the drop off pin. Left out or empty
  // for no label, and always for two orders (AC-7).
  dropoffLabel?: string;
  // Spec 0048 (AC-10): a stack's stops, pinned with their numbers 1 to 4 in
  // place of the two pins above. Empty or left out for a single order.
  stops?: RouteStop[];
  // The phone's own newest position (AC-5); never the server's copy.
  ownPosition: RoutePoint | null;
  // The restaurant layer (AC-11).
  restaurantLayerOn: boolean;
  pickupPoints: PickupPoint[];
  onToggleRestaurantLayer: () => void;
  // Changes when the view should fit again: the delivery id and its server
  // status. Later refetches of the same key only swap the lines (AC-6).
  fitKey: string;
  // Whether Home is the screen in front. A map that is not may drop a fit, so it fits again on return.
  inFront: boolean;
  // The map's own height: the screen above the tabs (spec 0088, AC-14).
  mapHeight: number;
  // Room the bottom card takes, so the fit keeps the route above it.
  bottomInset: number;
  // Room the top slot takes (the bar and its notices), so the fit keeps the
  // pins below it. Left out or 0 until it is measured: the fit then keeps the
  // fixed top margin it always had.
  topInset?: number;
  // True while the opened notice list lies over the map: the two map buttons hide.
  buttonsHidden?: boolean;
};

// One empty list for every single order.
const NO_STOPS: RouteStop[] = [];

// Spec 0084 (AC-1): the leg ridden now, and the one after it.
const ROUTE_WIDTH = 6;
const ROUTE_NEXT_WIDTH = 4;
// The two map buttons, one over the other, with the gap between them and above the panel.
const MAP_BUTTONS_HEIGHT = 2 * control.xl + space['2'] + 2 * space['4'];

type StopPin = { place: string; words: string; done: boolean; at: RouteStop };

// Row 403: stops at one place (two orders from one restaurant) share one pin, or the second would hide the
// first. It shows the numbers still to do ("1, 2"), and all of them, greyed, once every one is done.
export const stopPins = (stops: RouteStop[]): StopPin[] => {
  // Five decimals of a degree is about a metre. A `Map` keeps the places in the order they were added.
  const byPlace = new Map<string, RouteStop[]>();
  stops.forEach(stop => {
    const place = `${stop.latitude.toFixed(5)},${stop.longitude.toFixed(5)}`;
    byPlace.set(place, [...(byPlace.get(place) ?? []), stop]);
  });
  // `[...map]` turns the Map into a list of [key, value] pairs.
  return [...byPlace].map(([place, here]) => {
    const toDo = here.filter(stop => !stop.done);
    const shown = toDo.length > 0 ? toDo : here;
    return {
      place,
      words: shown.map(stop => stop.number).join(', '),
      done: toDo.length === 0,
      at: shown[0],
    };
  });
};

const ZOOMED_IN = { latitudeDelta: 0.02, longitudeDelta: 0.02 };

// Spec 0018: the full screen map behind home. It draws the rider (from the
// phone), the restaurant and customer pins, each route leg, and, when on, a
// pin per restaurant. It never asks a routing server: the legs come in as props.
export const RouteMap = ({
  legs,
  pickup,
  dropoff,
  dropoffLabel = '',
  stops = NO_STOPS,
  ownPosition,
  restaurantLayerOn,
  pickupPoints,
  onToggleRestaurantLayer,
  fitKey,
  inFront,
  mapHeight,
  bottomInset,
  topInset = 0,
  buttonsHidden = false,
}: Props) => {
  const { t } = useTranslation();
  // `useRef` holds the map itself, so the fit and recentre can move it.
  const mapRef = useRef<MapView>(null);

  // The label hangs from the drop off pin, so it is there only when the pin is.
  const hasLabel =
    dropoffLabel !== '' && dropoff !== undefined && stops.length === 0;

  // Everything worth having in view, in priority order of what exists. Asked for only when the map is fitted.
  const fitPoints = (): RoutePoint[] => {
    const points: RoutePoint[] = [];
    if (ownPosition) {
      points.push(ownPosition);
    }
    if (pickup) {
      points.push(pickup);
    }
    if (dropoff) {
      points.push(dropoff);
    }
    stops.forEach(stop => points.push(stop));
    // concat, not push(...): a long line would be too many arguments for one call.
    return legs.reduce((all, leg) => all.concat(leg.points), points);
  };

  // With an offer or job: everything on it. With nothing: the rider, then the
  // restaurants, then Volos (AC-5).
  const hasJob =
    pickup !== undefined || dropoff !== undefined || stops.length > 0;

  // The rider moved the map by hand since the last fit (spec 0088, AC-15).
  const movedByHand = useRef(false);
  // A fit ran while another screen covered the map.
  const fittedUnseen = useRef(false);

  const frame = () => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    movedByHand.current = false;
    fittedUnseen.current = !inFront;
    // The room each fit leaves around the points: clear of the top slot and
    // the card, but always leaving a band of map to fit into (row 215).
    const edgePadding = fitPadding(mapHeight, topInset, bottomInset, hasLabel);
    const points = hasJob ? fitPoints() : [];
    if (points.length > 1) {
      map.fitToCoordinates(points, { edgePadding, animated: true });
      return;
    }
    if (ownPosition) {
      map.animateToRegion({ ...ownPosition, ...ZOOMED_IN });
      return;
    }
    if (pickupPoints.length > 1) {
      map.fitToCoordinates(pickupPoints, { edgePadding, animated: true });
      return;
    }
    map.animateToRegion({ ...FALLBACK_CENTRE, ...ZOOMED_IN });
  };

  // Fit once per delivery and status, so a rider who zoomed keeps the zoom
  // through the minute refetches, and again only when something the fit needs
  // first becomes available for this key: the map itself (Android ignores a
  // fit before it is ready), the card's height, the top slot's height, the
  // route's lines, the rider's own position, the street label (spec 0083: it
  // needs more room), or (with no job) the restaurants (Fable's review). Each of
  // these is checked as "known yet or not", so the fit runs a few times at most
  // per delivery and status; a later change in a height has its own rule (below).
  const [mapReady, setMapReady] = useState(false);
  const hasOwnPosition = ownPosition !== null;
  const hasLegs = legs.length > 0;
  const insetKnown = bottomInset > 0;
  const topInsetKnown = topInset > 0;
  const hasPickupPoints = pickupPoints.length > 0;
  useEffect(() => {
    if (mapReady) {
      frame();
    }
    // `frame` reads the latest props; only these changes should move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    fitKey,
    mapReady,
    hasOwnPosition,
    hasLegs,
    insetKnown,
    topInsetKnown,
    hasPickupPoints,
    hasLabel,
  ]);

  // Row 311: the fit above runs before the new card is measured, so it leaves the room the old card
  // needed. A height that arrives within a moment of a new card fits again. A later one does too, while
  // an order is on screen and the rider has not moved the map by hand (spec 0088, AC-15). Only Google's
  // map can say who moved it, so on an iPhone a later height leaves the map alone.
  const newCardAt = useRef(0);
  useEffect(() => {
    newCardAt.current = Date.now();
  }, [fitKey]);
  useEffect(() => {
    const cardIsNew = Date.now() - newCardAt.current < CARD_SETTLES_MS;
    const free = Platform.OS === 'android' && hasJob && !movedByHand.current;
    if (mapReady && (cardIsNew || free)) {
      frame();
    }
    // As above: only a new height should move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bottomInset, topInset, mapHeight]);

  useEffect(() => {
    if (mapReady && inFront && fittedUnseen.current) {
      frame();
    }
    // Only coming back to the front counts here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inFront]);

  return (
    <View style={StyleSheet.absoluteFill} testID="route-map">
      {/* Row 125: every pin is a StillMarker, which redraws its picture only for
          a moment after it appears or its `lookKey` changes. A pin left redrawing
          all the time ran the app out of memory on Android in about 25 minutes.
          The short redraw at the start still covers what the old comment here
          warned about: a picture taken before the pin was drawn shows nothing. */}
      <MapView
        ref={mapRef}
        onMapReady={() => setMapReady(true)}
        onRegionChangeComplete={(_region, details) => {
          if (details?.isGesture) {
            movedByHand.current = true;
          }
        }}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...(ownPosition ?? FALLBACK_CENTRE), ...ZOOMED_IN }}
        // The rider is drawn below from the phone's own fix; the map's own
        // location dot would start a second location reader (row 67).
        showsUserLocation={false}
        // The grey map (spec 0084, AC-1). Google's rules, so Android only.
        customMapStyle={Platform.OS === 'android' ? mapStyle : undefined}
        toolbarEnabled={false}>
        {legs.map((leg, index) => (
          <Polyline
            // A stack has several legs of one kind; the place in the list keeps keys apart.
            key={`${leg.kind}-${leg.toStopNumber ?? index}`}
            testID={`route-leg-${leg.kind}`}
            coordinates={leg.points}
            strokeWidth={isRiderLeg(leg) ? ROUTE_WIDTH : ROUTE_NEXT_WIDTH}
            lineCap="round"
            strokeColor={
              isRiderLeg(leg) ? color.route : color['muted-foreground']
            }
          />
        ))}
        {restaurantLayerOn &&
          pickupPoints.map(point => (
            <StillMarker
              key={point.id}
              // Every restaurant pin looks the same and never changes; the name is in the callout.
              lookKey="restaurant"
              neverChanges
              testID={`restaurant-pin-${point.id}`}
              coordinate={point}>
              <View style={styles.restaurantPin}>
                <Icon icon={StorefrontIcon} size={14} tone="muted-foreground" />
              </View>
              <Callout>
                <Text style={styles.callout}>{point.name}</Text>
              </Callout>
            </StillMarker>
          ))}
        {stopPins(stops).map(pin => (
          <StillMarker
            // New words make a new marker: "1, 2" is wider than "2", and Android would otherwise
            // stretch the old picture.
            key={`${pin.place}-${pin.words}`}
            // The pin turns grey once done: that redraws it.
            lookKey={`${pin.words}-${pin.done ? 'done' : 'todo'}`}
            coordinate={pin.at}
            testID={`stack-stop-pin-${pin.at.number}`}
            anchor={{ x: 0.5, y: 0.5 }}>
            <View style={[styles.stopPin, pin.done && styles.stopPinDone]}>
              <Text
                style={[
                  styles.stopPinText,
                  pin.done && styles.stopPinTextDone,
                ]}>
                {pin.words}
              </Text>
            </View>
          </StillMarker>
        ))}
        {pickup && stops.length === 0 && (
          <StillMarker lookKey="pickup" coordinate={pickup} testID="pickup-pin">
            <View style={styles.jobPin}>
              <Icon
                icon={StorefrontIcon}
                weight="fill"
                size={20}
                tone="primary-foreground"
              />
            </View>
          </StillMarker>
        )}
        {dropoff && stops.length === 0 && (
          <StillMarker
            lookKey="dropoff"
            coordinate={dropoff}
            testID="dropoff-pin">
            <View style={styles.jobPin}>
              <Icon
                icon={HouseLineIcon}
                weight="fill"
                size={20}
                tone="primary-foreground"
              />
            </View>
          </StillMarker>
        )}
        {hasLabel && (
          <DropoffLabel
            // A new street makes a new marker; Android would otherwise resize
            // the old picture.
            key={`dropoff-label-${dropoffLabel}`}
            coordinate={dropoff}
            text={dropoffLabel}
          />
        )}
        {ownPosition && (
          <StillMarker
            // The dot moves with each fix but never changes its look: no redraw needed.
            lookKey="rider"
            neverChanges
            coordinate={ownPosition}
            testID="rider-marker"
            anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.riderOuter}>
              <View style={styles.riderInner} />
            </View>
          </StillMarker>
        )}
      </MapView>
      {/* Just above the panel. Hidden when the map left between the notices and the panel is too
          short for them, so they never lie under a notice (spec 0084, AC-11). */}
      {!buttonsHidden &&
        mapHeight - topInset - bottomInset >= MAP_BUTTONS_HEIGHT && (
          <View
            style={[styles.mapButtons, { bottom: bottomInset + space['4'] }]}>
            <TouchableOpacity
              testID="map-layers-button"
              accessibilityRole="switch"
              accessibilityState={{ checked: restaurantLayerOn }}
              accessibilityLabel={t('translations:map_restaurant_layer')}
              style={[
                styles.mapButton,
                restaurantLayerOn && styles.mapButtonOn,
              ]}
              onPress={onToggleRestaurantLayer}>
              <Icon
                icon={StackIcon}
                weight={restaurantLayerOn ? 'fill' : 'regular'}
                tone={restaurantLayerOn ? 'primary-foreground' : 'foreground'}
              />
            </TouchableOpacity>
            <TouchableOpacity
              testID="map-recentre-button"
              accessibilityRole="button"
              accessibilityLabel={t('translations:map_recentre')}
              style={styles.mapButton}
              onPress={frame}>
              <Icon icon={CrosshairIcon} />
            </TouchableOpacity>
          </View>
        )}
    </View>
  );
};

const styles = StyleSheet.create({
  mapButtons: {
    position: 'absolute',
    right: space['4'],
    gap: space['2'],
  },
  mapButton: {
    width: control.xl,
    height: control.xl,
    borderRadius: radius.full,
    backgroundColor: color.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.md,
  },
  mapButtonOn: {
    backgroundColor: color.primary,
  },
  restaurantPin: {
    width: control.sm,
    height: control.sm,
    borderRadius: radius.full,
    backgroundColor: color.card,
    borderWidth: 1,
    borderColor: color.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jobPin: {
    width: control.lg,
    height: control.lg,
    borderRadius: radius.full,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.md,
  },
  // Spec 0048: a stack's numbered stop, the same size as a job pin, wider with two numbers in it.
  stopPin: {
    minWidth: control.lg,
    paddingHorizontal: space['2'],
    height: control.lg,
    borderRadius: radius.full,
    backgroundColor: color.primary,
    borderWidth: 2,
    borderColor: color.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.md,
  },
  stopPinDone: {
    backgroundColor: color.muted,
  },
  stopPinText: {
    ...typeScale.label,
    color: color['primary-foreground'],
  },
  stopPinTextDone: {
    color: color['muted-foreground'],
  },
  riderOuter: {
    width: control.xs,
    height: control.xs,
    borderRadius: radius.full,
    backgroundColor: withAlpha(color.route, 0.25),
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderInner: {
    width: space['3'],
    height: space['3'],
    borderRadius: radius.full,
    backgroundColor: color.route,
    borderWidth: 2,
    borderColor: color.card,
  },
  callout: {
    ...typeScale['body-sm'],
    color: color.foreground,
    padding: space['2'],
  },
});
