// Spec 0085 (AC-6), spec 0048 (AC-10, row 81): the details of one more order on the way. Its pay and what
// it adds are in the fixed top (utilities/offerPay.test.tsx).
import React from 'react';
import { render } from '@testing-library/react-native';
import '@app/localization/i18n';
import { AddOnOfferCell } from './AddOnOfferCell';
import { Order, StackStop } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';
import { StackStopList } from '../StackStopList/StackStopList';

describe('AddOnOfferCell (spec 0085, AC-6)', () => {
  const stops: StackStop[] = [
    { deliveryId: 'job-1', stop: 'PICKUP' },
    { deliveryId: 'addon-1', stop: 'PICKUP' },
    { deliveryId: 'job-1', stop: 'DROPOFF' },
    { deliveryId: 'addon-1', stop: 'DROPOFF' },
  ];

  const heldJob: Order = {
    id: 'job-1',
    status: OrderStatus.picked_up,
    currencyCode: 'EUR',
    totalCompensation: 471,
    pickupBusinessName: 'Pizza Roma',
    dropoffArea: 'Iasonos',
  } as Order;

  const addOnOrder: Order = {
    id: 'addon-1',
    currencyCode: 'EUR',
    totalCompensation: 325,
    boxSize: 'SMALL',
    extraKm: 2.1,
    extraMinutes: 7,
    addOn: true,
    pickupBusinessName: 'Souvlaki Bar',
    dropoffArea: 'Port Area',
    dropoffName: 'Secret Customer',
    dropoffPhoneNumber: '+306912345678',
    dropoffFloor: '4th floor',
    dropoffDoorbell: 'Bellname',
  } as Order;

  const draw = (
    extra: Partial<React.ComponentProps<typeof AddOnOfferCell>> = {},
  ) =>
    render(
      <AddOnOfferCell
        order={addOnOrder}
        job={heldJob}
        stops={stops}
        calm={false}
        {...extra}
      />,
    );

  it('says the total with the current job, each paid in full (binding value 3)', () => {
    expect(draw().getByTestId('add-on-offer-total').props.children).toBe(
      '€7.96 with your current job · each paid in full',
    );
  });

  it('shows its box size, and none when unknown', () => {
    expect(draw().getByTestId('offer-box-size').props.children).toBe(
      'Small order',
    );
    expect(
      draw({
        order: { ...addOnOrder, boxSize: undefined } as Order,
      }).queryByTestId('offer-box-size'),
    ).toBeNull();
  });

  it('shows the stops of both orders, the done ones ticked', () => {
    const screen = draw();

    expect(screen.UNSAFE_getByType(StackStopList).props).toMatchObject({
      stops,
      isOffer: true,
      addOn: true,
    });
    expect(screen.getByLabelText('Stop 1, done')).toBeTruthy();
    expect(screen.queryByLabelText('Stop 2, done')).toBeNull();
  });

  it('asks a rider who carries food to answer only when stopped', () => {
    expect(
      draw({ calm: true }).getByTestId('add-on-offer-stopped').props.children,
    ).toBe('Answer only when you are stopped');
    expect(
      draw({ calm: false }).queryByTestId('add-on-offer-stopped'),
    ).toBeNull();
  });

  it('says it first, above the total, the size and the stops', () => {
    const json = JSON.stringify(draw({ calm: true }).toJSON());

    const inOrder = [
      'Answer only when you are stopped',
      'with your current job',
      'Small order',
      'Pick up · Pizza Roma',
    ].map(words => json.indexOf(words));
    expect(inOrder).not.toContain(-1);
    expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));
  });

  it('without the job yet, leaves out the total and the stops but keeps the rest', () => {
    const screen = draw({ job: undefined, stops: [], calm: true });

    expect(screen.queryByTestId('add-on-offer-total')).toBeNull();
    expect(screen.UNSAFE_queryByType(StackStopList)).toBeNull();
    expect(screen.getByTestId('add-on-offer-stopped')).toBeTruthy();
    expect(screen.getByTestId('offer-box-size')).toBeTruthy();
  });

  it('leaves out the stops when there are none, even with the job', () => {
    expect(draw({ stops: [] }).UNSAFE_queryByType(StackStopList)).toBeNull();
  });

  it.each([null, undefined])(
    'leaves out the total when either pay is %s, never counting it as 0',
    pay => {
      const jobUnknown = { ...heldJob, totalCompensation: pay } as Order;
      const offerUnknown = { ...addOnOrder, totalCompensation: pay } as Order;

      expect(
        draw({ job: jobUnknown }).queryByTestId('add-on-offer-total'),
      ).toBeNull();
      expect(
        draw({ order: offerUnknown }).queryByTestId('add-on-offer-total'),
      ).toBeNull();
    },
  );

  it('shows nothing about the customer', () => {
    const json = JSON.stringify(draw().toJSON());

    for (const hidden of [
      'Secret Customer',
      '+306912345678',
      '4th floor',
      'Bellname',
      '/km',
    ]) {
      expect(json).not.toContain(hidden);
    }
  });
});
