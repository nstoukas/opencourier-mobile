import React from 'react';
import fs from 'fs';
import path from 'path';
import {
  AppState,
  AppStateStatus,
  Dimensions,
  Platform,
  StyleSheet,
} from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import MapView, { Marker } from 'react-native-maps';
import '@app/localization/i18n';
import { TRACK_FOR_MS } from '@app/hooks/useTrackOnce';
import { color } from '@app/styles/theme';
import { mapStyle } from '@app/styles/mapStyle';
import { RouteMap, stopPins } from './RouteMap';
import {
  PickupPoint,
  RouteLeg,
  RouteLegKind,
  RoutePoint,
} from '@app/types/route';

let mockMapReadyAutoFire = true;

jest.mock('react-native-maps', () => {
  const mockReact = require('react');
  const { View } = require('react-native');
  const MockMapView: any = mockReact.forwardRef((props: any, ref: any) => {
    mockReact.useImperativeHandle(ref, () => ({
      fitToCoordinates: MockMapView.fitToCoordinates,
      animateToRegion: MockMapView.animateToRegion,
    }));
    const { onMapReady } = props;
    mockReact.useEffect(() => {
      if (mockMapReadyAutoFire) {
        onMapReady?.();
      }
    }, [onMapReady]);
    return mockReact.createElement(View, props);
  });
  (MockMapView as any).fitToCoordinates = jest.fn();
  (MockMapView as any).animateToRegion = jest.fn();
  const MockMarker: any = (props: any) => {
    mockReact.useEffect(() => {
      MockMarker.onMount(props.testID);
      return () => MockMarker.onUnmount(props.testID);
      // Empty deps: only record mount and unmount to detect when React replaces a marker.
    }, []);
    return mockReact.createElement(View, props);
  };
  MockMarker.onMount = jest.fn();
  MockMarker.onUnmount = jest.fn();
  const MockPolyline = (props: any) => mockReact.createElement(View, props);
  const MockCallout = (props: any) => mockReact.createElement(View, props);
  return {
    __esModule: true,
    default: MockMapView,
    Marker: MockMarker,
    Polyline: MockPolyline,
    Callout: MockCallout,
  };
});

describe('RouteMap (spec 0018, AC-5, AC-6, AC-11)', () => {
  const mockFitToCoordinates = (MapView as any).fitToCoordinates;
  const mockAnimateToRegion = (MapView as any).animateToRegion;
  const mockMarkerOnMount = (Marker as any).onMount as jest.Mock;
  const mockMarkerOnUnmount = (Marker as any).onUnmount as jest.Mock;

  const ownPos: RoutePoint = { latitude: 39.3622, longitude: 22.9425 };
  const pickupPos: RoutePoint = { latitude: 39.365, longitude: 22.945 };
  const dropoffPos: RoutePoint = { latitude: 39.37, longitude: 22.95 };

  const sampleLegs: RouteLeg[] = [
    {
      kind: RouteLegKind.RiderToPickup,
      distanceMetres: 800,
      durationSeconds: 120,
      points: [ownPos, pickupPos],
    },
    {
      kind: RouteLegKind.PickupToDropoff,
      distanceMetres: 1200,
      durationSeconds: 200,
      points: [pickupPos, dropoffPos],
    },
  ];

  const pickupPoints: PickupPoint[] = [
    {
      id: 'rest-1',
      name: 'Souvlaki Palace',
      latitude: 39.363,
      longitude: 22.943,
    },
    { id: 'rest-2', name: 'Pizza Roma', latitude: 39.367, longitude: 22.947 },
  ];

  beforeEach(() => {
    mockMapReadyAutoFire = true;
    jest.clearAllMocks();
  });

  it('draws a Polyline per leg with route-leg-<KIND> testID, pickup and dropoff pins, and showsUserLocation is false', () => {
    const { getByTestId, UNSAFE_getByType } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={sampleLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={pickupPoints}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={100}
      />,
    );

    // showsUserLocation is false
    const mapView = UNSAFE_getByType(MapView);
    expect(mapView.props.showsUserLocation).toBe(false);

    // Polylines
    expect(getByTestId(`route-leg-${RouteLegKind.RiderToPickup}`)).toBeTruthy();
    expect(
      getByTestId(`route-leg-${RouteLegKind.PickupToDropoff}`),
    ).toBeTruthy();

    // Pins
    expect(getByTestId('pickup-pin')).toBeTruthy();
    expect(getByTestId('dropoff-pin')).toBeTruthy();
    expect(getByTestId('rider-marker')).toBeTruthy();
  });

  it('spec 0048 (AC-10): draws numbered stop pins and hides pickup/dropoff pins when stops are present', () => {
    const stops = [
      {
        number: 1,
        deliveryId: 'deliv-1',
        stop: 'PICKUP' as const,
        latitude: 39.362,
        longitude: 22.942,
        done: true,
      },
      {
        number: 2,
        deliveryId: 'deliv-2',
        stop: 'PICKUP' as const,
        latitude: 39.365,
        longitude: 22.945,
        done: false,
      },
    ];

    const { getByTestId, queryByTestId } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        pickup={pickupPos}
        dropoff={dropoffPos}
        stops={stops}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={100}
      />,
    );

    // Numbered stop pins exist
    expect(getByTestId('stack-stop-pin-1')).toBeTruthy();
    expect(getByTestId('stack-stop-pin-2')).toBeTruthy();

    // Default single job pickup and dropoff pins are NOT rendered when stops exist
    expect(queryByTestId('pickup-pin')).toBeNull();
    expect(queryByTestId('dropoff-pin')).toBeNull();
  });

  it('draws rider marker only when ownPosition is provided', () => {
    const { queryByTestId, rerender } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    expect(queryByTestId('rider-marker')).toBeNull();

    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    expect(queryByTestId('rider-marker')).toBeTruthy();
  });

  it('draws restaurant pins only when restaurantLayerOn is true', () => {
    const { queryByTestId, getByTestId, rerender } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={pickupPoints}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    expect(queryByTestId('restaurant-pin-rest-1')).toBeNull();
    expect(queryByTestId('restaurant-pin-rest-2')).toBeNull();

    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        ownPosition={ownPos}
        restaurantLayerOn={true}
        pickupPoints={pickupPoints}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    expect(getByTestId('restaurant-pin-rest-1')).toBeTruthy();
    expect(getByTestId('restaurant-pin-rest-2')).toBeTruthy();
  });

  it('does not fit before onMapReady is called, and fits after onMapReady is called', () => {
    mockMapReadyAutoFire = false;
    const { UNSAFE_getByType } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={sampleLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={100}
      />,
    );

    expect(mockFitToCoordinates).not.toHaveBeenCalled();

    const mapView = UNSAFE_getByType(MapView);
    act(() => {
      mapView.props.onMapReady();
    });

    expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
  });

  it('with a job, fits again when legs first become non empty, when bottomInset first becomes > 0, and when own position first appears, but NOT again when only legs contents change for the same fitKey', () => {
    jest.useFakeTimers();
    const { rerender } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={0}
      />,
    );

    // 1. Initial fit runs on mount
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);

    // 2. bottomInset first becomes above 0: fit runs again. The card is long
    // settled, so only the "first known" rule is at work.
    act(() => {
      jest.advanceTimersByTime(1100);
    });
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={100}
      />,
    );
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(2);

    // Changes to bottomInset while already > 0 do NOT refit, once the new
    // card has had its second to settle (spec 0085).
    act(() => {
      jest.advanceTimersByTime(1100);
    });
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={120}
      />,
    );
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(2);

    // 3. legs first become non empty: fit runs again
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={sampleLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={120}
      />,
    );
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(3);

    // When only legs contents change for the same fitKey: does NOT fit again
    const updatedLegs: RouteLeg[] = [
      {
        ...sampleLegs[0],
        durationSeconds: 99,
      },
    ];
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={updatedLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={120}
      />,
    );
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(3);

    // 4. own position first appears: fit runs again
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={updatedLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={120}
      />,
    );
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(4);

    // When position coordinates update: does NOT fit again
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={updatedLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={{ latitude: 39.3623, longitude: 22.9426 }}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={120}
      />,
    );
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(4);

    // When fitKey changes (e.g. status transition to PICKED_UP), fit runs again
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={updatedLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={{ latitude: 39.3623, longitude: 22.9426 }}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-PICKED_UP"
        bottomInset={120}
      />,
    );
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(5);
    jest.useRealTimers();
  });

  describe('a new card settling (spec 0085)', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const map = (fitKey: string, bottomInset: number) => (
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={sampleLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey={fitKey}
        bottomInset={bottomInset}
      />
    );
    const wait = (millis: number) => {
      act(() => {
        jest.advanceTimersByTime(millis);
      });
    };
    const bottomOfLastFit = () =>
      mockFitToCoordinates.mock.calls.at(-1)![1].edgePadding.bottom;

    it('fits again when the new card is measured within 1 s of the new fitKey', () => {
      const { rerender } = render(map('offer-1', 200));
      wait(5000);
      const bottomForShortCard = bottomOfLastFit();

      rerender(map('offer-2', 200));
      mockFitToCoordinates.mockClear();
      wait(900);
      rerender(map('offer-2', 420));

      expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
      // With the room the taller card needs.
      expect(bottomOfLastFit()).toBeGreaterThan(bottomForShortCard);
    });

    it('does not fit again when the height changes later', () => {
      const { rerender } = render(map('offer-1', 200));
      wait(5000);

      rerender(map('offer-2', 200));
      mockFitToCoordinates.mockClear();
      wait(1100);
      rerender(map('offer-2', 420));

      expect(mockFitToCoordinates).not.toHaveBeenCalled();
    });
  });

  it('with no job and no own position, fits pickup points once they arrive', () => {
    const { rerender } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        pickup={undefined}
        dropoff={undefined}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    // Initial mount with no job and no own position falls back to animateToRegion
    expect(mockFitToCoordinates).not.toHaveBeenCalled();
    expect(mockAnimateToRegion).toHaveBeenCalledWith(
      expect.objectContaining({ latitude: 39.3622, longitude: 22.9425 }),
    );

    // Pickup points arrive: fits them
    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        pickup={undefined}
        dropoff={undefined}
        ownPosition={null}
        restaurantLayerOn={false}
        pickupPoints={pickupPoints}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
    expect(mockFitToCoordinates).toHaveBeenCalledWith(
      pickupPoints,
      expect.objectContaining({ animated: true }),
    );
  });

  it('map buttons bottom follows bottomInset', () => {
    const { getByTestId, rerender } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    const findButtonsContainer = (root: any) => {
      let node = root;
      while (
        node &&
        (!node.props?.style ||
          !Array.isArray(node.props.style) ||
          !node.props.style.some(
            (s: any) => s && typeof s === 'object' && 'bottom' in s,
          ))
      ) {
        node = node.parent;
      }
      return node;
    };

    const container0 = findButtonsContainer(getByTestId('map-layers-button'));
    expect(container0?.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ bottom: 16 })]),
    );

    rerender(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="none-"
        bottomInset={120}
      />,
    );

    const container120 = findButtonsContainer(getByTestId('map-layers-button'));
    expect(container120?.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ bottom: 136 })]),
    );
  });

  it('recentre button runs frame again', () => {
    const { getByTestId } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={sampleLegs}
        pickup={pickupPos}
        dropoff={dropoffPos}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={jest.fn()}
        fitKey="order-1-ACCEPTED"
        bottomInset={100}
      />,
    );

    expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId('map-recentre-button'));
    expect(mockFitToCoordinates).toHaveBeenCalledTimes(2);
  });

  it('layers button calls onToggleRestaurantLayer', () => {
    const onToggleMock = jest.fn();

    const { getByTestId } = render(
      <RouteMap
        inFront={true}
        mapHeight={Dimensions.get('window').height}
        legs={[]}
        ownPosition={ownPos}
        restaurantLayerOn={false}
        pickupPoints={[]}
        onToggleRestaurantLayer={onToggleMock}
        fitKey="none-"
        bottomInset={0}
      />,
    );

    fireEvent.press(getByTestId('map-layers-button'));
    expect(onToggleMock).toHaveBeenCalledTimes(1);
  });

  describe('marker tracking and memory leak prevention (row 125, decisions 125.1-125.5, OR.12)', () => {
    let appStateListeners: Array<(state: AppStateStatus) => void> = [];

    beforeEach(() => {
      jest.useFakeTimers();
      appStateListeners = [];
      AppState.currentState = 'active';

      jest
        .spyOn(AppState, 'addEventListener')
        .mockImplementation((event: string, listener: any) => {
          if (event === 'change') {
            appStateListeners.push(listener);
          }
          return {
            remove: () => {
              appStateListeners = appStateListeners.filter(l => l !== listener);
            },
          } as any;
        });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('single job: every pin (pickup, dropoff, rider) has tracksViewChanges true when first drawn and false after TRACK_FOR_MS', () => {
      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      // 1. When first drawn, all pins have tracksViewChanges true
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(true);
      expect(getByTestId('dropoff-pin').props.tracksViewChanges).toBe(true);
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(true);

      // 2. Advance time by TRACK_FOR_MS
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });

      // 3. After TRACK_FOR_MS, all pins have tracksViewChanges false
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(false);
      expect(getByTestId('dropoff-pin').props.tracksViewChanges).toBe(false);
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
    });

    it('two order stack: every stop pin and rider marker has tracksViewChanges true when first drawn and false after TRACK_FOR_MS', () => {
      const stops = [
        {
          number: 1,
          deliveryId: 'deliv-1',
          stop: 'PICKUP' as const,
          latitude: 39.362,
          longitude: 22.942,
          done: false,
        },
        {
          number: 2,
          deliveryId: 'deliv-2',
          stop: 'PICKUP' as const,
          latitude: 39.365,
          longitude: 22.945,
          done: false,
        },
      ];

      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          stops={stops}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="stack-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      // First drawn: true
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        true,
      );
      expect(getByTestId('stack-stop-pin-2').props.tracksViewChanges).toBe(
        true,
      );
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(true);

      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });

      // After TRACK_FOR_MS: false
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('stack-stop-pin-2').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
    });

    it('restaurant layer: every restaurant pin has tracksViewChanges true when first drawn and false after TRACK_FOR_MS', () => {
      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={true}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-"
          bottomInset={0}
        />,
      );

      // First drawn: true
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        true,
      );
      expect(getByTestId('restaurant-pin-rest-2').props.tracksViewChanges).toBe(
        true,
      );

      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });

      // After TRACK_FOR_MS: false
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('restaurant-pin-rest-2').props.tracksViewChanges).toBe(
        false,
      );
    });

    it('a stack stop that turns done tracks again briefly then stops', () => {
      const stopsTodo = [
        {
          number: 1,
          deliveryId: 'deliv-1',
          stop: 'PICKUP' as const,
          latitude: 39.362,
          longitude: 22.942,
          done: false,
        },
        {
          number: 2,
          deliveryId: 'deliv-2',
          stop: 'PICKUP' as const,
          latitude: 39.365,
          longitude: 22.945,
          done: false,
        },
      ];

      const { getByTestId, rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          stops={stopsTodo}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="stack-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      // Stop tracking after initial render
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('stack-stop-pin-2').props.tracksViewChanges).toBe(
        false,
      );

      // Stop 1 turns done
      const stopsDone = [{ ...stopsTodo[0], done: true }, stopsTodo[1]];

      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          stops={stopsDone}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="stack-1-PICKED_UP"
          bottomInset={100}
        />,
      );

      // Stop 1's lookKey changed (1-done): tracks again briefly
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        true,
      );
      // Stop 2 did not change: stays non-tracking
      expect(getByTestId('stack-stop-pin-2').props.tracksViewChanges).toBe(
        false,
      );

      // After TRACK_FOR_MS, stop 1 stops tracking again
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        false,
      );
    });

    it('the rider dot moving does not turn tracking back on', () => {
      const { getByTestId, rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);

      // Rider dot moves to new coordinates
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={{ latitude: 39.364, longitude: 22.944 }}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      // lookKey ("rider") has not changed: tracking remains false
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
    });

    it('the app going to the background stops tracking at once and coming back tracks briefly then stops (AppState)', () => {
      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      // Currently tracking right after mount
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(true);
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(true);

      // App goes to background before TRACK_FOR_MS expires
      AppState.currentState = 'background';
      act(() => {
        appStateListeners.forEach(listener => listener('background'));
      });

      // Tracking stops at once on background
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(false);
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);

      // App returns to active (foreground)
      AppState.currentState = 'active';
      act(() => {
        appStateListeners.forEach(listener => listener('active'));
      });

      // Coming back tracks briefly
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(true);
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(true);

      // After TRACK_FOR_MS, stops tracking
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(false);
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
    });

    it('after the first full second in front, returning from background does not re-track the rider dot or restaurant pins, while pickup and dropoff pins do (row 435)', () => {
      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={true}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      // Every pin takes its first picture in front, then stops after the first full second.
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('restaurant-pin-rest-2').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(false);
      expect(getByTestId('dropoff-pin').props.tracksViewChanges).toBe(false);

      // App goes to the background and comes back to the front.
      AppState.currentState = 'background';
      act(() => {
        appStateListeners.forEach(listener => listener('background'));
      });
      AppState.currentState = 'active';
      act(() => {
        appStateListeners.forEach(listener => listener('active'));
      });

      // Steady pins (rider dot and restaurant pins) never re-track once their first picture finished.
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('restaurant-pin-rest-2').props.tracksViewChanges).toBe(
        false,
      );
      // Job pins (pickup and dropoff) still track again briefly on return.
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(true);
      expect(getByTestId('dropoff-pin').props.tracksViewChanges).toBe(true);

      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('pickup-pin').props.tracksViewChanges).toBe(false);
      expect(getByTestId('dropoff-pin').props.tracksViewChanges).toBe(false);
    });

    it('after the first full second in front, returning from background re-tracks a numbered stop while keeping the rider dot and restaurant pins off (row 435)', () => {
      const stops = [
        {
          number: 1,
          deliveryId: 'deliv-1',
          stop: 'PICKUP' as const,
          latitude: 39.362,
          longitude: 22.942,
          done: false,
        },
        {
          number: 2,
          deliveryId: 'deliv-2',
          stop: 'DROPOFF' as const,
          latitude: 39.37,
          longitude: 22.95,
          done: false,
        },
      ];

      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          stops={stops}
          ownPosition={ownPos}
          restaurantLayerOn={true}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="stack-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      // Finish the first full second in front.
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('stack-stop-pin-2').props.tracksViewChanges).toBe(
        false,
      );

      // App goes to the background and comes back to the front.
      AppState.currentState = 'background';
      act(() => {
        appStateListeners.forEach(listener => listener('background'));
      });
      AppState.currentState = 'active';
      act(() => {
        appStateListeners.forEach(listener => listener('active'));
      });

      // Rider dot and restaurant pins stay off; numbered stops track briefly again.
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('restaurant-pin-rest-2').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        true,
      );
      expect(getByTestId('stack-stop-pin-2').props.tracksViewChanges).toBe(
        true,
      );

      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('stack-stop-pin-1').props.tracksViewChanges).toBe(
        false,
      );
      expect(getByTestId('stack-stop-pin-2').props.tracksViewChanges).toBe(
        false,
      );
    });

    it('if backgrounded before the first full second finishes, the rider dot and restaurant pins still track on return until they get a full second (row 435)', () => {
      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={true}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-"
          bottomInset={0}
        />,
      );

      // Leave halfway through the first second, before the first picture is guaranteed drawn.
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS / 2);
      });
      AppState.currentState = 'background';
      act(() => {
        appStateListeners.forEach(listener => listener('background'));
      });
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );

      // Return to front: they track again because the first full second never completed.
      AppState.currentState = 'active';
      act(() => {
        appStateListeners.forEach(listener => listener('active'));
      });
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(true);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        true,
      );

      // Now let the full second finish in front.
      act(() => {
        jest.advanceTimersByTime(TRACK_FOR_MS);
      });
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );

      // A later background/active cycle no longer re-tracks them.
      AppState.currentState = 'background';
      act(() => {
        appStateListeners.forEach(listener => listener('background'));
      });
      AppState.currentState = 'active';
      act(() => {
        appStateListeners.forEach(listener => listener('active'));
      });
      expect(getByTestId('rider-marker').props.tracksViewChanges).toBe(false);
      expect(getByTestId('restaurant-pin-rest-1').props.tracksViewChanges).toBe(
        false,
      );
    });

    it('fails if a bare react-native-maps Marker (always tracking) is used in RouteMap', () => {
      const routeMapSource = fs.readFileSync(
        path.resolve(__dirname, 'RouteMap.tsx'),
        'utf-8',
      );

      // 1. Must not import Marker from react-native-maps
      const markerImportMatch = routeMapSource.match(
        /import\s+[^;]*\bMarker\b[^;]*from\s*['"]react-native-maps['"]/,
      );
      expect(markerImportMatch).toBeNull();

      // 2. Must not use bare <Marker in JSX (all markers must use StillMarker)
      const bareMarkerJsxMatch = routeMapSource.match(/<Marker[\s/>]/);
      expect(bareMarkerJsxMatch).toBeNull();
    });
  });

  describe('map fit top slot padding (row 215)', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('job fit: keeps the 96 dp top floor when topInset is omitted, 0, or short, and follows topInset + 48 when taller', () => {
      // Omitted topInset -> 96 dp floor, right/left 48, bottom = bottomInset + 48
      const { rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 96, right: 48, bottom: 148, left: 48 },
          animated: true,
        }),
      );

      // Explicit topInset={0} on a new fitKey -> still 96 dp floor
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-2-ACCEPTED"
          bottomInset={100}
          topInset={0}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 96, right: 48, bottom: 148, left: 48 },
        }),
      );

      // Short topInset={30} (30 + 48 = 78 < 96) -> still clamped to 96 dp floor
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-3-ACCEPTED"
          bottomInset={100}
          topInset={30}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 96, right: 48, bottom: 148, left: 48 },
        }),
      );

      // Measured topInset={118} -> top padding becomes 118 + 48 = 166
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-4-ACCEPTED"
          bottomInset={100}
          topInset={118}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 166, right: 48, bottom: 148, left: 48 },
        }),
      );
    });

    it('restaurants fit (no job, no own position): uses the same 96 dp floor and follows topInset + 48', () => {
      const { rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          ownPosition={null}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-1"
          bottomInset={100}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        pickupPoints,
        expect.objectContaining({
          edgePadding: { top: 96, right: 48, bottom: 148, left: 48 },
          animated: true,
        }),
      );

      // Short topInset={30} keeps 96 dp floor
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          ownPosition={null}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-2"
          bottomInset={100}
          topInset={30}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        pickupPoints,
        expect.objectContaining({
          edgePadding: { top: 96, right: 48, bottom: 148, left: 48 },
        }),
      );

      // Measured topInset={118} -> top padding becomes 166
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          ownPosition={null}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-3"
          bottomInset={100}
          topInset={118}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        pickupPoints,
        expect.objectContaining({
          edgePadding: { top: 166, right: 48, bottom: 148, left: 48 },
        }),
      );
    });

    it('refits once when topInset first becomes known (0 -> >0), does NOT refit on later height changes, and recentre uses the latest height', () => {
      const { rerender, getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
          topInset={0}
        />,
      );

      // Initial fit before top slot is measured uses the 96 dp floor
      expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 96, right: 48, bottom: 148, left: 48 },
        }),
      );

      // Past the moment in which a new card's height still fits (spec 0085). Jest runs as an iPhone,
      // where a later height change never fits (spec 0088, AC-15).
      jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000);

      // topInset first becomes > 0: refits once with 118 + 48 = 166
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
          topInset={118}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenCalledTimes(2);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 166, right: 48, bottom: 148, left: 48 },
        }),
      );

      // A banner arrives later (118 -> 180): must NOT refit, keeping the rider's zoom
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
          topInset={180}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenCalledTimes(2);

      // Tapping recentre picks up the current taller topInset (180 + 48 = 228)
      fireEvent.press(getByTestId('map-recentre-button'));
      expect(mockFitToCoordinates).toHaveBeenCalledTimes(3);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 228, right: 48, bottom: 148, left: 48 },
        }),
      );
    });

    it('restaurants fit also refits once when topInset first becomes known and ignores later height changes', () => {
      const { rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          ownPosition={null}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-"
          bottomInset={100}
          topInset={0}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        pickupPoints,
        expect.objectContaining({
          edgePadding: { top: 96, right: 48, bottom: 148, left: 48 },
        }),
      );

      // Past the moment in which a new card's height still fits (spec 0085). Jest runs as an iPhone,
      // where a later height change never fits (spec 0088, AC-15).
      jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 5000);

      // First measurement arrives: refits once with 166
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          ownPosition={null}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-"
          bottomInset={100}
          topInset={118}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenCalledTimes(2);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        pickupPoints,
        expect.objectContaining({
          edgePadding: { top: 166, right: 48, bottom: 148, left: 48 },
        }),
      );

      // Later banner makes top slot taller: does NOT refit
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          ownPosition={null}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-"
          bottomInset={100}
          topInset={180}
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenCalledTimes(2);
    });

    it('shrinks padding to leave at least the 120 dp band in landscape (~411 dp height) for both job and restaurants fits', () => {
      // Simulate a sideways phone screen (height 411 dp) via Dimensions, which backs useWindowDimensions
      const originalGet = Dimensions.get.bind(Dimensions);
      jest
        .spyOn(Dimensions, 'get')
        .mockImplementation(dim =>
          dim === 'window'
            ? { width: 915, height: 411, scale: 2.625, fontScale: 1 }
            : originalGet(dim),
        );

      const { rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-landscape-ACCEPTED"
          bottomInset={310}
          topInset={118}
        />,
      );

      const jobPadding = mockFitToCoordinates.mock.calls[0][1].edgePadding;
      expect(jobPadding).toEqual({ top: 61, right: 48, bottom: 229, left: 48 });
      expect(411 - jobPadding.top - jobPadding.bottom).toBeGreaterThanOrEqual(
        120,
      );

      // Same band rule holds for the restaurants fit
      mockFitToCoordinates.mockClear();
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          ownPosition={null}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none-landscape"
          bottomInset={310}
          topInset={118}
        />,
      );

      const restPadding = mockFitToCoordinates.mock.calls[0][1].edgePadding;
      expect(restPadding).toEqual({
        top: 61,
        right: 48,
        bottom: 229,
        left: 48,
      });
      expect(411 - restPadding.top - restPadding.bottom).toBeGreaterThanOrEqual(
        120,
      );
    });
  });

  describe('dropoff street label on the map (spec 0083, AC-6, AC-7)', () => {
    it('draws DropoffLabel with the street under the dropoff pin and widens fitPadding (88 sides, +48 bottom) for one order', () => {
      const { getByTestId, getByText } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          dropoffLabel="Κωνσταντά 112"
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
          topInset={118}
        />,
      );

      const labelMarker = getByTestId('dropoff-label');
      expect(labelMarker.props.coordinate).toEqual(dropoffPos);
      expect(labelMarker.props.anchor).toEqual({ x: 0.5, y: 0 });
      expect(labelMarker.props.zIndex).toBe(-1);

      const labelText = getByText('Κωνσταντά 112');
      expect(labelText.props.numberOfLines).toBeUndefined();

      // fitPadding with label: sides 88, bottom = 100 + 48 + 48 = 196.
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 166, right: 88, bottom: 196, left: 88 },
        }),
      );
    });

    it('draws no label and keeps normal fitPadding when dropoffLabel is empty or omitted (AC-6)', () => {
      const { queryByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          dropoffLabel=""
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-ACCEPTED"
          bottomInset={100}
          topInset={118}
        />,
      );

      expect(queryByTestId('dropoff-label')).toBeNull();
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 166, right: 48, bottom: 148, left: 48 },
        }),
      );
    });

    it('draws no label when dropoff is absent (e.g. after delivery is dropped off) even if dropoffLabel has text (AC-6)', () => {
      const { queryByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={undefined}
          dropoff={undefined}
          dropoffLabel="Κωνσταντά 112"
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={pickupPoints}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-DROPPED_OFF"
          bottomInset={100}
          topInset={118}
        />,
      );

      expect(queryByTestId('dropoff-pin')).toBeNull();
      expect(queryByTestId('dropoff-label')).toBeNull();
    });

    it('draws no label and keeps normal fitPadding when numbered stops are present for two orders (AC-7)', () => {
      const stops = [
        {
          number: 1,
          deliveryId: 'deliv-1',
          stop: 'PICKUP' as const,
          latitude: 39.362,
          longitude: 22.942,
          done: false,
        },
        {
          number: 2,
          deliveryId: 'deliv-2',
          stop: 'DROPOFF' as const,
          latitude: 39.37,
          longitude: 22.95,
          done: false,
        },
      ];

      const { queryByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          pickup={pickupPos}
          dropoff={dropoffPos}
          dropoffLabel="Κωνσταντά 112"
          stops={stops}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="stack-1-ACCEPTED"
          bottomInset={100}
          topInset={118}
        />,
      );

      expect(queryByTestId('dropoff-label')).toBeNull();
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 166, right: 48, bottom: 148, left: 48 },
        }),
      );
    });

    it('tracks view changes on dropoff-label briefly when first drawn and stops after TRACK_FOR_MS', () => {
      jest.useFakeTimers();
      let unmount: (() => void) | undefined;
      try {
        const rendered = render(
          <RouteMap
            inFront={true}
            mapHeight={Dimensions.get('window').height}
            legs={sampleLegs}
            pickup={pickupPos}
            dropoff={dropoffPos}
            dropoffLabel="Κωνσταντά 112"
            ownPosition={ownPos}
            restaurantLayerOn={false}
            pickupPoints={[]}
            onToggleRestaurantLayer={jest.fn()}
            fitKey="order-1-ACCEPTED"
            bottomInset={100}
          />,
        );
        unmount = rendered.unmount;

        expect(
          rendered.getByTestId('dropoff-label').props.tracksViewChanges,
        ).toBe(true);

        act(() => {
          jest.advanceTimersByTime(TRACK_FOR_MS);
        });

        expect(
          rendered.getByTestId('dropoff-label').props.tracksViewChanges,
        ).toBe(false);
      } finally {
        unmount?.();
        jest.clearAllTimers();
        jest.useRealTimers();
      }
    });

    it('refits once with wider label padding when dropoffLabel goes from empty to a street under the same fitKey, and does not refit on a second rerender with the same label', () => {
      const baseProps = {
        legs: sampleLegs,
        pickup: pickupPos,
        dropoff: dropoffPos,
        ownPosition: ownPos,
        restaurantLayerOn: false,
        pickupPoints: [],
        onToggleRestaurantLayer: jest.fn(),
        fitKey: 'order-1-ACCEPTED',
        bottomInset: 100,
        topInset: 118,
      };

      const { rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={1334}
          {...baseProps}
          dropoffLabel=""
        />,
      );

      expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 166, right: 48, bottom: 148, left: 48 },
        }),
      );

      mockFitToCoordinates.mockClear();
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={1334}
          {...baseProps}
          dropoffLabel="Κωνσταντά 112"
        />,
      );

      // Label appeared on the same fitKey: refits once with the label's wider padding.
      expect(mockFitToCoordinates).toHaveBeenCalledTimes(1);
      expect(mockFitToCoordinates).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({
          edgePadding: { top: 166, right: 88, bottom: 196, left: 88 },
        }),
      );

      mockFitToCoordinates.mockClear();
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={1334}
          {...baseProps}
          dropoffLabel="Κωνσταντά 112"
        />,
      );

      // Second rerender with the same label does not fit again.
      expect(mockFitToCoordinates).not.toHaveBeenCalled();
    });

    it('unmounts the old label marker and mounts a new one when the street changes', () => {
      const baseProps = {
        legs: sampleLegs,
        pickup: pickupPos,
        dropoff: dropoffPos,
        ownPosition: ownPos,
        restaurantLayerOn: false,
        pickupPoints: [],
        onToggleRestaurantLayer: jest.fn(),
        fitKey: 'order-1-ACCEPTED',
        bottomInset: 100,
      };

      const { rerender, getByText } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          {...baseProps}
          dropoffLabel="Κωνσταντά 112"
        />,
      );

      expect(getByText('Κωνσταντά 112')).toBeTruthy();
      expect(mockMarkerOnMount).toHaveBeenCalledWith('dropoff-label');
      expect(mockMarkerOnUnmount).not.toHaveBeenCalledWith('dropoff-label');

      mockMarkerOnMount.mockClear();
      mockMarkerOnUnmount.mockClear();

      // Same street keeps the existing marker mounted.
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={1334}
          {...baseProps}
          dropoffLabel="Κωνσταντά 112"
        />,
      );
      expect(mockMarkerOnUnmount).not.toHaveBeenCalledWith('dropoff-label');
      expect(mockMarkerOnMount).not.toHaveBeenCalledWith('dropoff-label');

      // A new street unmounts the old marker and creates a new one so Android
      // does not resize the old bitmap.
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={1334}
          {...baseProps}
          dropoffLabel="Ιάσονος 50"
        />,
      );
      expect(mockMarkerOnUnmount).toHaveBeenCalledWith('dropoff-label');
      expect(mockMarkerOnMount).toHaveBeenCalledWith('dropoff-label');
      expect(getByText('Ιάσονος 50')).toBeTruthy();
    });
  });

  // Spec 0084 (AC-1, AC-11): Android-only customMapStyle, route line widths/colours, and map button hiding.
  describe('Spec 0084 (AC-1, AC-11): grey map style, route widths, and map button room', () => {
    const originalPlatform = Platform.OS;
    const initialWindow = Dimensions.get('window');
    const initialScreen = Dimensions.get('screen');

    afterEach(() => {
      Platform.OS = originalPlatform;
      act(() => {
        Dimensions.set({ window: initialWindow, screen: initialScreen });
      });
    });

    it('passes customMapStyle={mapStyle} on Android and leaves it undefined on iOS (AC-1)', () => {
      Platform.OS = 'android';
      const androidView = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none"
          bottomInset={100}
        />,
      );
      expect(androidView.UNSAFE_getByType(MapView).props.customMapStyle).toBe(
        mapStyle,
      );
      androidView.unmount();

      Platform.OS = 'ios';
      const iosView = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none"
          bottomInset={100}
        />,
      );
      expect(
        iosView.UNSAFE_getByType(MapView).props.customMapStyle,
      ).toBeUndefined();
      iosView.unmount();
    });

    it('draws the ridden leg in route colour at width 6 and the later leg in muted-foreground at width 4 (AC-1)', () => {
      const { getByTestId } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={sampleLegs}
          pickup={pickupPos}
          dropoff={dropoffPos}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="order-1-DISPATCHED"
          bottomInset={100}
        />,
      );

      const riderLeg = getByTestId(`route-leg-${RouteLegKind.RiderToPickup}`);
      expect(riderLeg.props.strokeWidth).toBe(6);
      expect(riderLeg.props.strokeColor).toBe(color.route);

      const laterLeg = getByTestId(`route-leg-${RouteLegKind.PickupToDropoff}`);
      expect(laterLeg.props.strokeWidth).toBe(4);
      expect(laterLeg.props.strokeColor).toBe(color['muted-foreground']);
    });

    it('keeps Show restaurants and Recenter 48x48 when free map height fits them, and hides both when shorter than the two buttons (AC-11)', () => {
      // Window 800 high. MAP_BUTTONS_HEIGHT = 2 * 48 + 8 + 2 * 16 = 136.
      act(() => {
        Dimensions.set({
          window: { width: 390, height: 800, scale: 2, fontScale: 1 },
          screen: { width: 390, height: 800, scale: 2, fontScale: 1 },
        });
      });

      // Free height = 800 - 200 - 464 = 136 -> buttons shown, 48x48 each.
      const { getByTestId, queryByTestId, rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none"
          topInset={200}
          bottomInset={464}
        />,
      );

      const layersBtn = getByTestId('map-layers-button');
      const recentreBtn = getByTestId('map-recentre-button');
      expect(StyleSheet.flatten(layersBtn.props.style).width).toBe(48);
      expect(StyleSheet.flatten(layersBtn.props.style).height).toBe(48);
      expect(StyleSheet.flatten(recentreBtn.props.style).width).toBe(48);
      expect(StyleSheet.flatten(recentreBtn.props.style).height).toBe(48);

      // Free height = 800 - 200 - 465 = 135 (< 136) -> both hide so they never lie under a notice.
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none"
          topInset={200}
          bottomInset={465}
        />,
      );

      expect(queryByTestId('map-layers-button')).toBeNull();
      expect(queryByTestId('map-recentre-button')).toBeNull();
    });

    it('hides both map buttons when buttonsHidden is true even with plenty of free map room', () => {
      act(() => {
        Dimensions.set({
          window: { width: 390, height: 800, scale: 2, fontScale: 1 },
          screen: { width: 390, height: 800, scale: 2, fontScale: 1 },
        });
      });

      // Free height = 800 - 100 - 200 = 500 (>= 136): buttons show when buttonsHidden is false.
      const { getByTestId, queryByTestId, rerender } = render(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none"
          topInset={100}
          bottomInset={200}
          buttonsHidden={false}
        />,
      );

      expect(getByTestId('map-layers-button')).toBeTruthy();
      expect(getByTestId('map-recentre-button')).toBeTruthy();

      // With buttonsHidden={true}, both map buttons hide so they never sit under the opened notice list.
      rerender(
        <RouteMap
          inFront={true}
          mapHeight={Dimensions.get('window').height}
          legs={[]}
          ownPosition={ownPos}
          restaurantLayerOn={false}
          pickupPoints={[]}
          onToggleRestaurantLayer={jest.fn()}
          fitKey="none"
          topInset={100}
          bottomInset={200}
          buttonsHidden={true}
        />,
      );

      expect(queryByTestId('map-layers-button')).toBeNull();
      expect(queryByTestId('map-recentre-button')).toBeNull();
    });
  });
});

// Row 403: two orders from one place used to draw two pins on one spot, so one hid the other.
describe('stops at one place share one pin (row 403)', () => {
  const stop = (
    number: number,
    done: boolean,
    latitude: number = 39.362,
    longitude: number = 22.942,
  ) => ({
    number,
    deliveryId: `deliv-${number}`,
    stop: 'PICKUP' as const,
    latitude,
    longitude,
    done,
  });
  const map = (stops: ReturnType<typeof stop>[]) => (
    <RouteMap
      inFront={true}
      mapHeight={Dimensions.get('window').height}
      legs={[]}
      stops={stops}
      ownPosition={null}
      restaurantLayerOn={false}
      pickupPoints={[]}
      onToggleRestaurantLayer={jest.fn()}
      fitKey="stack-1-ACCEPTED"
      bottomInset={100}
    />
  );
  const shown = (stops: ReturnType<typeof stop>[]) =>
    stopPins(stops).map(pin => [pin.words, pin.done]);

  it('both to do: "1, 2"; 1 done: "2"; both done: both numbers, grey', () => {
    expect(shown([stop(1, false), stop(2, false)])).toEqual([['1, 2', false]]);
    expect(shown([stop(1, true), stop(2, false)])).toEqual([['2', false]]);
    expect(shown([stop(1, true), stop(2, true)])).toEqual([['1, 2', true]]);
  });

  it('places that differ keep a pin each; the same place to about a metre is one', () => {
    expect(shown([stop(1, false), stop(2, false, 39.365)])).toEqual([
      ['1', false],
      ['2', false],
    ]);
    expect(shown([stop(1, false), stop(2, false, 39.362, 22.945)])).toEqual([
      ['1', false],
      ['2', false],
    ]);
    expect(shown([stop(1, false), stop(2, false, 39.3620001)])).toHaveLength(1);
  });

  it('draws one marker with both numbers, then the one still to do', () => {
    const view = render(map([stop(1, false), stop(2, false)]));
    expect(view.getAllByTestId(/^stack-stop-pin-/)).toHaveLength(1);
    expect(view.getByText('1, 2')).toBeTruthy();

    view.rerender(map([stop(1, true), stop(2, false)]));
    expect(view.getAllByTestId(/^stack-stop-pin-/)).toHaveLength(1);
    expect(view.getByText('2')).toBeTruthy();
    expect(view.queryByText('1, 2')).toBeNull();
  });
});
