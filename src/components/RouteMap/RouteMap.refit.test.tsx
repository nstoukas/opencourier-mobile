import React from 'react';
import { Platform } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import MapView from 'react-native-maps';
import '@app/localization/i18n';
import { RouteLeg, RouteLegKind } from '@app/types/route';
import { RouteMap } from './RouteMap';

// Spec 0088 (AC-15): when the map fits the route again because a height changed, and when it must not.

const fit = (MapView as any).fitToCoordinates as jest.Mock;
const animate = (MapView as any).animateToRegion as jest.Mock;
const fits = () => fit.mock.calls.length;

const pickup = { latitude: 39.362, longitude: 22.942 };
const dropoff = { latitude: 39.37, longitude: 22.955 };
const legs: RouteLeg[] = [
  {
    kind: RouteLegKind.PickupToDropoff,
    distanceMetres: 1200,
    durationSeconds: 200,
    points: [pickup, dropoff],
  },
];

type Props = React.ComponentProps<typeof RouteMap>;
const withOrder: Props = {
  legs: [],
  pickup,
  dropoff,
  ownPosition: null,
  restaurantLayerOn: false,
  pickupPoints: [],
  onToggleRestaurantLayer: jest.fn(),
  fitKey: 'order-1-ACCEPTED',
  inFront: true,
  mapHeight: 800,
  bottomInset: 200,
  topInset: 80,
};

let now = 0;
const platform = Platform.OS;

// Draws the map with an order, and lets the moment of the new card pass.
const draw = (start: Partial<Props> = {}) => {
  let props: Props = { ...withOrder, ...start };
  const view = render(<RouteMap {...props} />);
  const set = (next: Partial<Props>) => {
    props = { ...props, ...next };
    view.rerender(<RouteMap {...props} />);
  };
  return set;
};
const settle = () => {
  now += 5000;
};
const moved = (isGesture: boolean | undefined) =>
  act(() => {
    screen
      .UNSAFE_getByType(MapView)
      .props.onRegionChangeComplete(
        { ...pickup, latitudeDelta: 0.1, longitudeDelta: 0.1 },
        isGesture === undefined ? undefined : { isGesture },
      );
  });

beforeEach(() => {
  jest.clearAllMocks();
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  Platform.OS = 'android';
});

afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  Platform.OS = platform;
});

const changes: [string, Partial<Props>][] = [
  ['the panel', { bottomInset: 320 }],
  ['the notices', { topInset: 170 }],
  ['the tabs', { mapHeight: 744 }],
];

describe('a height changes with an order on screen (Android)', () => {
  it.each(changes)('fits again when %s change height', (_what, change) => {
    const set = draw();
    settle();
    const before = fits();
    set(change);
    expect(fits()).toBe(before + 1);
  });

  it('fits with the new heights', () => {
    const set = draw();
    settle();
    set({ mapHeight: 744, bottomInset: 300 });
    expect(fit).toHaveBeenLastCalledWith(expect.any(Array), {
      edgePadding: { top: 128, right: 48, bottom: 348, left: 48 },
      animated: true,
    });
  });

  it.each(changes)(
    'does not fit when %s change height after the rider moved the map by hand',
    (_what, change) => {
      const set = draw();
      settle();
      moved(true);
      const before = fits();
      set(change);
      expect(fits()).toBe(before);
    },
  );

  it.each([false, undefined])(
    'a move by the app (isGesture %s) does not count',
    isGesture => {
      const set = draw();
      settle();
      moved(isGesture);
      const before = fits();
      set({ bottomInset: 320 });
      expect(fits()).toBe(before + 1);
    },
  );

  it('the recentre button starts over', () => {
    const set = draw();
    settle();
    moved(true);
    fireEvent.press(screen.getByTestId('map-recentre-button'));
    const before = fits();
    set({ bottomInset: 320 });
    expect(fits()).toBe(before + 1);
  });

  it.each([
    ['a new order', { fitKey: 'order-2-ACCEPTED' }],
    ['a new stage', { fitKey: 'order-1-PICKED_UP' }],
    ['a route first known', { legs }],
    [
      'a position first known',
      { ownPosition: { latitude: 39.36, longitude: 22.94 } },
    ],
    ['a street first known', { dropoffLabel: 'Ιάσονος 50' }],
  ])('%s fits and starts over', (_what, change) => {
    const set = draw();
    settle();
    moved(true);
    const before = fits();
    set(change);
    expect(fits()).toBeGreaterThan(before);
    settle();
    const after = fits();
    set({ bottomInset: 320 });
    expect(fits()).toBe(after + 1);
  });

  it('a height alone never fits the restaurants again when there is no order', () => {
    const set = draw({
      pickup: undefined,
      dropoff: undefined,
      pickupPoints: [
        { id: 'r1', name: 'A', ...pickup },
        { id: 'r2', name: 'B', ...dropoff },
      ],
      fitKey: 'none-',
    });
    settle();
    const before = fits() + animate.mock.calls.length;
    set({ bottomInset: 320 });
    set({ mapHeight: 744, topInset: 170 });
    expect(fits() + animate.mock.calls.length).toBe(before);
  });
});

// An iPhone's map cannot tell a finger from the app (row 85).
describe('a height changes on an iPhone', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  it.each(changes)(
    'fits when %s change within a second of a new card',
    (_w, change) => {
      const set = draw();
      now += 999;
      const before = fits();
      set(change);
      expect(fits()).toBe(before + 1);
    },
  );

  it.each(changes)(
    'leaves the map alone when %s change after it',
    (_w, change) => {
      const set = draw();
      now += 1000;
      const before = fits();
      set(change);
      expect(fits()).toBe(before);
    },
  );
});

describe('a fit while another screen covers Home', () => {
  it.each([
    ['the order changed', { fitKey: 'order-2-ACCEPTED' }],
    ['the stage changed', { fitKey: 'order-1-PICKED_UP' }],
  ])('runs again on coming back, if %s', (_what, change) => {
    const set = draw();
    settle();
    set({ inFront: false });
    set(change);
    settle();
    const before = fits();
    set({ inFront: true });
    expect(fits()).toBe(before + 1);

    // Once only.
    set({ inFront: false });
    set({ inFront: true });
    expect(fits()).toBe(before + 1);
  });

  it('nothing runs on coming back when nothing changed, so a hand move is kept', () => {
    const set = draw();
    settle();
    moved(true);
    const before = fits();
    set({ inFront: false });
    set({ inFront: true });
    expect(fits()).toBe(before);
  });
});
