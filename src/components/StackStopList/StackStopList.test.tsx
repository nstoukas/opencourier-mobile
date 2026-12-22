import React from 'react';
import { StyleSheet } from 'react-native';
import { act, render, within } from '@testing-library/react-native';
import { Icon } from '@app/components/Icon/Icon';
import { HouseLineIcon } from 'phosphor-react-native/src/icons/HouseLine';
import { StorefrontIcon } from 'phosphor-react-native/src/icons/Storefront';
import i18n from '@app/localization/i18n';
import { StackStopList } from './StackStopList';
import { Order, StackStop } from '@app/types/types';
import { OrderStatus } from '@app/types/enums';

describe('StackStopList (spec 0048, row 80, AC-10; spec 0083, AC-3, AC-5)', () => {
  const stops: StackStop[] = [
    { deliveryId: 'order-1', stop: 'PICKUP' },
    { deliveryId: 'order-2', stop: 'PICKUP' },
    { deliveryId: 'order-1', stop: 'DROPOFF' },
    { deliveryId: 'order-2', stop: 'DROPOFF' },
  ];

  const order1: Order = {
    id: 'order-1',
    status: OrderStatus.dispatched,
    pickupBusinessName: 'Pizza Roma',
    dropoffArea: 'Center',
    dropoffLocation: { street: 'Κωνσταντά', houseNumber: '112' } as any,
  } as Order;

  const order2: Order = {
    id: 'order-2',
    status: OrderStatus.dispatched,
    pickupBusinessName: 'Souvlaki Bar',
    dropoffArea: 'Port Area',
    dropoffLocation: { street: 'Iasonos', houseNumber: '50' } as any,
  } as Order;

  afterEach(async () => {
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  it('renders all four stops in order with area and street on an offered pair (AC-5)', () => {
    const { getByTestId, getByText, queryByLabelText } = render(
      <StackStopList stops={stops} orders={[order1, order2]} isOffer={true} />,
    );

    expect(getByTestId('stack-stop-1')).toBeTruthy();
    expect(getByTestId('stack-stop-2')).toBeTruthy();
    expect(getByTestId('stack-stop-3')).toBeTruthy();
    expect(getByTestId('stack-stop-4')).toBeTruthy();

    // Pickup rows keep the restaurant name; drop off rows show area and street (AC-5).
    expect(getByText('Pick up · Pizza Roma')).toBeTruthy();
    expect(getByText('Pick up · Souvlaki Bar')).toBeTruthy();
    expect(getByText('Drop off · Center, Κωνσταντά 112')).toBeTruthy();
    expect(getByText('Drop off · Port Area, Iasonos 50')).toBeTruthy();

    // On an offer: no stops are ticked done
    expect(queryByLabelText('Stop 1, done')).toBeNull();
    expect(queryByLabelText('Stop 2, done')).toBeNull();
    expect(queryByLabelText('Stop 3, done')).toBeNull();
    expect(queryByLabelText('Stop 4, done')).toBeNull();
  });

  it('on a held pair: shows area and street for every drop off, marks finished stops as done, and highlights the next stop (AC-5)', () => {
    // order1 is picked up (stop 1 is done). Stop 2 (order2 pickup) is next!
    const jobOrder1: Order = { ...order1, status: OrderStatus.picked_up };
    const jobOrder2: Order = { ...order2, status: OrderStatus.dispatched };

    const { getByLabelText, getByText } = render(
      <StackStopList
        stops={stops}
        orders={[jobOrder1, jobOrder2]}
        isOffer={false}
      />,
    );

    // Stop 1 is done
    expect(getByLabelText('Stop 1, done')).toBeTruthy();
    // Stop 2 is next (not done)
    expect(getByLabelText('Stop 2')).toBeTruthy();

    // Held pair drop offs show the same area and street as an offer (AC-5).
    expect(getByText('Drop off · Center, Κωνσταντά 112')).toBeTruthy();
    expect(getByText('Drop off · Port Area, Iasonos 50')).toBeTruthy();
  });

  it('on an offer: shows street alone when dropoffArea is missing, and area alone when street is missing (spec 0083, AC-3, AC-5)', () => {
    // Rewritten from the old spec 0019 test that hid the street on an offer.
    const streetOnlyOrder: Order = {
      id: 'order-1',
      status: OrderStatus.dispatched,
      pickupName: 'Fallback Pickup',
      dropoffArea: '',
      dropoffLocation: { street: 'Main St', houseNumber: '123' } as any,
    } as Order;
    const areaOnlyOrder: Order = {
      id: 'order-2',
      status: OrderStatus.dispatched,
      pickupBusinessName: 'Souvlaki Bar',
      dropoffArea: 'Port Area',
      dropoffLocation: { street: '', houseNumber: '' } as any,
    } as Order;

    const { getByText } = render(
      <StackStopList
        stops={stops}
        orders={[streetOnlyOrder, areaOnlyOrder]}
        isOffer={true}
      />,
    );

    // Pickup business name missing falls back to pickupName
    expect(getByText('Pick up · Fallback Pickup')).toBeTruthy();
    // Missing area -> street alone (no leading comma)
    expect(getByText('Drop off · Main St 123')).toBeTruthy();
    // Missing street -> area alone (no trailing comma or extra words)
    expect(getByText('Drop off · Port Area')).toBeTruthy();
  });

  it('on a held pair: shows street alone when dropoffArea is missing', () => {
    const streetOnlyOrder: Order = {
      id: 'order-1',
      status: OrderStatus.dispatched,
      pickupName: 'Fallback Pickup',
      dropoffLocation: { street: 'Main St 123' } as any,
    } as Order;

    const { getByText } = render(
      <StackStopList
        stops={stops}
        orders={[streetOnlyOrder, order2]}
        isOffer={false}
      />,
    );

    expect(getByText('Pick up · Fallback Pickup')).toBeTruthy();
    expect(getByText('Drop off · Main St 123')).toBeTruthy();
  });

  it('says only "Drop off" with no trailing dot when neither area nor street is present, in English and Greek (spec 0083, AC-3)', async () => {
    const emptyDropoffOrder: Order = {
      id: 'order-1',
      status: OrderStatus.dispatched,
      pickupBusinessName: 'Pizza Roma',
      dropoffArea: '   ',
      dropoffLocation: { street: ' \n ', houseNumber: '' } as any,
    } as Order;
    const missingLocationOrder: Order = {
      id: 'order-2',
      status: OrderStatus.dispatched,
      pickupBusinessName: 'Souvlaki Bar',
      dropoffArea: undefined,
      dropoffLocation: undefined,
    } as unknown as Order;

    const { getAllByText, queryByText, rerender } = render(
      <StackStopList
        stops={stops}
        orders={[emptyDropoffOrder, missingLocationOrder]}
        isOffer={true}
      />,
    );

    expect(getAllByText('Drop off')).toHaveLength(2);
    expect(queryByText('Drop off · ')).toBeNull();
    expect(queryByText('Drop off ·')).toBeNull();

    await act(async () => {
      await i18n.changeLanguage('el');
    });
    rerender(
      <StackStopList
        stops={stops}
        orders={[emptyDropoffOrder, missingLocationOrder]}
        isOffer={true}
      />,
    );

    expect(getAllByText('Παράδοση')).toHaveLength(2);
    expect(queryByText('Παράδοση · ')).toBeNull();
    expect(queryByText('Παράδοση ·')).toBeNull();
  });

  it('lets a long restaurant name and a street both wrap, never cut (spec 0083, AC-5; spec 0085, AC-14)', () => {
    const { getByText } = render(
      <StackStopList stops={stops} orders={[order1, order2]} isOffer={true} />,
    );

    const pickup1 = getByText('Pick up · Pizza Roma');
    const pickup2 = getByText('Pick up · Souvlaki Bar');
    const dropoff1 = getByText('Drop off · Center, Κωνσταντά 112');
    const dropoff2 = getByText('Drop off · Port Area, Iasonos 50');

    expect(pickup1.type).toBe('Text');
    expect(pickup1.props.numberOfLines).toBeUndefined();
    expect(pickup2.props.numberOfLines).toBeUndefined();
    expect(dropoff1.props.numberOfLines).toBeUndefined();
    expect(dropoff2.props.numberOfLines).toBeUndefined();
    // Drop off text can shrink inside its flex row so long streets wrap instead of overflowing.
    expect(StyleSheet.flatten(pickup1.props.style).flexShrink).toBe(1);
    expect(StyleSheet.flatten(dropoff1.props.style).flexShrink).toBe(1);
    expect(StyleSheet.flatten(dropoff2.props.style).flexShrink).toBe(1);
  });

  it('draws a shop for a pick up and a house for a drop off, by a 28 round number, with no km (spec 0085, AC-7)', () => {
    const screen = render(
      <StackStopList stops={stops} orders={[order1, order2]} isOffer={true} />,
    );

    const iconsOf = (row: number) =>
      within(screen.getByTestId(`stack-stop-${row}`))
        .UNSAFE_getAllByType(Icon)
        .map(icon => icon.props.icon);
    stops.forEach((stop, index) => {
      expect(iconsOf(index + 1)).toEqual([
        stop.stop === 'PICKUP' ? StorefrontIcon : HouseLineIcon,
      ]);
    });
    let circle = screen.getByText('1').parent!;
    while (StyleSheet.flatten(circle.props.style)?.width === undefined) {
      circle = circle.parent!;
    }
    expect(StyleSheet.flatten(circle.props.style)).toMatchObject({
      width: 28,
      height: 28,
    });
    expect(JSON.stringify(screen.toJSON())).not.toContain('km');
  });

  it.each([
    ['offered pair', true, false],
    ['add-on offer', true, true],
    ['held pair', false, false],
  ])(
    'never shows customer name, phone, floor or doorbell on a %s (spec 0083, AC-10)',
    (_label, isOffer, addOn) => {
      const orderWithDetails1: Order = {
        ...order1,
        dropoffName: 'Maria Papadopoulou',
        dropoffPhoneNumber: '+306912345678',
        dropoffFloor: '3rd',
        dropoffDoorbell: 'Papadopoulou Bell',
      } as Order;
      const orderWithDetails2: Order = {
        ...order2,
        dropoffName: 'Nikos Georgiou',
        dropoffPhoneNumber: '+306987654321',
        dropoffFloor: '2nd',
        dropoffDoorbell: 'Georgiou Bell',
      } as Order;

      const { getByText, toJSON } = render(
        <StackStopList
          stops={stops}
          orders={[orderWithDetails1, orderWithDetails2]}
          isOffer={isOffer}
          addOn={addOn}
        />,
      );

      expect(getByText('Drop off · Center, Κωνσταντά 112')).toBeTruthy();
      expect(getByText('Drop off · Port Area, Iasonos 50')).toBeTruthy();

      const rendered = JSON.stringify(toJSON());
      expect(rendered).not.toContain('Maria');
      expect(rendered).not.toContain('Papadopoulou');
      expect(rendered).not.toContain('+306912345678');
      expect(rendered).not.toContain('3rd');
      expect(rendered).not.toContain('Papadopoulou Bell');
      expect(rendered).not.toContain('Nikos');
      expect(rendered).not.toContain('Georgiou');
      expect(rendered).not.toContain('+306987654321');
      expect(rendered).not.toContain('2nd');
      expect(rendered).not.toContain('Georgiou Bell');
    },
  );

  describe('on an add-on offer (spec 0048, row 81, decision 81.12; spec 0083, AC-5)', () => {
    // order1 is the rider's held job, order2 is the new offered add-on
    const heldJob: Order = {
      id: 'order-1',
      status: OrderStatus.picked_up,
      pickupBusinessName: 'Pizza Roma',
      dropoffArea: '',
      dropoffLocation: { street: 'Iolkou', houseNumber: '5' } as any,
    } as Order;

    const addOnOffer: Order = {
      id: 'order-2',
      status: OrderStatus.dispatched,
      addOn: true,
      pickupBusinessName: 'Souvlaki Bar',
      dropoffArea: '',
      dropoffLocation: { street: 'Konstanta', houseNumber: '42' } as any,
    } as Order;

    it('ticks stops that are finished on the held job, but leaves offered order stops unticked', () => {
      const { getByLabelText, queryByLabelText } = render(
        <StackStopList
          stops={stops}
          orders={[heldJob, addOnOffer]}
          isOffer={true}
          addOn={true}
        />,
      );

      // Stop 1 (heldJob PICKUP) is done because heldJob is picked_up
      expect(getByLabelText('Stop 1, done')).toBeTruthy();

      // Stop 2 (addOnOffer PICKUP) is NOT done because addOnOffer is an offer
      expect(queryByLabelText('Stop 2, done')).toBeNull();

      // Stop 3 (heldJob DROPOFF) is NOT done
      expect(queryByLabelText('Stop 3, done')).toBeNull();

      // Stop 4 (addOnOffer DROPOFF) is NOT done
      expect(queryByLabelText('Stop 4, done')).toBeNull();
    });

    it('shows the street for both the held job and the offered add-on when dropoffArea is missing (spec 0083, AC-5)', () => {
      // Rewritten from the old spec 0019 test that hid the add-on's street.
      const { getByText } = render(
        <StackStopList
          stops={stops}
          orders={[heldJob, addOnOffer]}
          isOffer={true}
          addOn={true}
        />,
      );

      expect(getByText('Drop off · Iolkou 5')).toBeTruthy();
      expect(getByText('Drop off · Konstanta 42')).toBeTruthy();
    });

    it('shows area and street for both the held job and the offered add-on when both are present (spec 0083, AC-5)', () => {
      // Rewritten from the old spec 0019 test that showed only dropoffArea.
      const heldWithArea: Order = {
        ...heldJob,
        dropoffArea: 'Port Area',
      };
      const addOnWithArea: Order = {
        ...addOnOffer,
        dropoffArea: 'Center',
      };

      const { getByText } = render(
        <StackStopList
          stops={stops}
          orders={[heldWithArea, addOnWithArea]}
          isOffer={true}
          addOn={true}
        />,
      );

      expect(getByText('Drop off · Port Area, Iolkou 5')).toBeTruthy();
      expect(getByText('Drop off · Center, Konstanta 42')).toBeTruthy();
    });
  });
});
