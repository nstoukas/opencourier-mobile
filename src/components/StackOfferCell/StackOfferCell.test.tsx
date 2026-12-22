// Spec 0085 (AC-5), spec 0048 (AC-10): the details of two orders offered together. The total and each
// order's pay are in the fixed top (utilities/offerPay.test.tsx).
import React from 'react';
import { render } from '@testing-library/react-native';
import '@app/localization/i18n';
import { StackOfferCell } from './StackOfferCell';
import { StackStopList } from '../StackStopList/StackStopList';
import { Order, StackStop } from '@app/types/types';

describe('StackOfferCell (spec 0085, AC-5)', () => {
  const stops: StackStop[] = [
    { deliveryId: 'order-1', stop: 'PICKUP' },
    { deliveryId: 'order-2', stop: 'PICKUP' },
    { deliveryId: 'order-1', stop: 'DROPOFF' },
    { deliveryId: 'order-2', stop: 'DROPOFF' },
  ];

  const order1: Order = {
    id: 'order-1',
    currencyCode: 'EUR',
    totalCompensation: 537,
    boxSize: 'MEDIUM',
    pickupBusinessName: 'Pizza Roma',
    dropoffArea: 'Iasonos',
    dropoffName: 'Secret Customer',
    dropoffPhoneNumber: '+306912345678',
    dropoffFloor: '4th floor',
    dropoffDoorbell: 'Bellname',
  } as Order;

  const order2: Order = {
    id: 'order-2',
    currencyCode: 'EUR',
    totalCompensation: 435,
    boxSize: 'SMALL',
    pickupBusinessName: 'Souvlaki Bar',
    dropoffArea: 'Port Area',
  } as Order;

  const draw = (
    extra: Partial<React.ComponentProps<typeof StackOfferCell>> = {},
  ) =>
    render(
      <StackOfferCell
        order={order1}
        partner={order2}
        stops={stops}
        {...extra}
      />,
    );

  it('says two orders together, the whole ride, both sizes, then the four stops', () => {
    const screen = draw({ ride: { km: '3.5', minutes: 7 } });

    const json = JSON.stringify(screen.toJSON());
    const inOrder = [
      'Two orders together',
      '3.5 km in all · About 7 min',
      'Medium order · Small order',
      'Pick up · Pizza Roma',
      'Drop off · Port Area',
    ].map(words => json.indexOf(words));
    expect(inOrder).not.toContain(-1);
    expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));
    expect(screen.UNSAFE_getByType(StackStopList).props).toMatchObject({
      stops,
      isOffer: true,
    });
  });

  it("names the sizes in the order of the stops, whichever order is the card's own", () => {
    const screen = draw({ order: order2, partner: order1 });

    expect(screen.getByTestId('offer-box-size').props.children).toBe(
      'Medium order · Small order',
    );
  });

  it('leaves out the ride when it is not known', () => {
    expect(draw().queryByTestId('stack-offer-ride')).toBeNull();
  });

  it.each([
    ['the first', { order: { ...order1, boxSize: undefined } as Order }],
    ['the second', { partner: { ...order2, boxSize: undefined } as Order }],
  ])('shows no size when %s is unknown', (_name, extra) => {
    expect(draw(extra).queryByTestId('offer-box-size')).toBeNull();
  });

  it('shows no pay, no €/km, and nothing about the customer', () => {
    const json = JSON.stringify(draw().toJSON());

    for (const hidden of [
      '€',
      '/km',
      'Secret Customer',
      '+306912345678',
      '4th floor',
      'Bellname',
    ]) {
      expect(json).not.toContain(hidden);
    }
  });
});
