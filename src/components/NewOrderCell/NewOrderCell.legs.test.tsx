// Spec 0046 (row 10, AC-7): the offer card says "Leg 1 of 2" when the order goes as
// several deliveries, and nothing for a single delivery.
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Order } from '@app/types/types';
import '@app/localization/i18n';
import { NewOrderCell } from './NewOrderCell';

jest.mock('@app/hooks/useUser', () => () => ({
  user: {
    id: 'courier-1',
    currentLocation: { latitude: 39.36, longitude: 22.94 },
  },
}));

describe('NewOrderCell leg line (spec 0046, AC-7)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  const offer: Order = {
    id: 'order-1',
    currencyCode: 'EUR',
    deliveryFee: 450,
    pickupLocation: { latitude: 39.36, longitude: 22.94 },
    dropoffLocation: { latitude: 39.37, longitude: 22.95 },
    pickupLocationFormattedAddress: 'Pickup 1',
    dropoffLocationFormattedAddress: 'Dropoff 1',
    boxSize: 'LARGE',
  } as unknown as Order;

  // The leg stands on the box size's line (spec 0085, AC-4).
  const loadLineOf = (order: Order): string | null => {
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(<NewOrderCell order={order} />);
    });
    const [node] = component!.root.findAllByProps({ testID: 'offer-box-size' });
    const line = node ? (node.props.children as string) : null;
    act(() => {
      component.unmount();
    });
    return line;
  };

  it.each([
    [1, 2, 'Large order · Leg 1 of 2'],
    [2, 2, 'Large order · Leg 2 of 2'],
    [3, 4, 'Large order · Leg 3 of 4'],
  ])(
    'leg %i of %i shows "%s" before the rider answers',
    (legNumber, legCount, expected) => {
      expect(loadLineOf({ ...offer, legNumber, legCount } as Order)).toBe(
        expected,
      );
    },
  );

  it('shows the leg alone when the size is unknown, with no lone dot', () => {
    expect(
      loadLineOf({
        ...offer,
        boxSize: undefined,
        legNumber: 1,
        legCount: 2,
      } as Order),
    ).toBe('Leg 1 of 2');
  });

  it('shows no leg for a single delivery, or from a server that sends no legs', () => {
    for (const labels of [
      { legNumber: null, legCount: null },
      {},
      { legNumber: 1, legCount: null },
    ]) {
      expect(loadLineOf({ ...offer, ...labels } as Order)).toBe('Large order');
    }
  });
});
