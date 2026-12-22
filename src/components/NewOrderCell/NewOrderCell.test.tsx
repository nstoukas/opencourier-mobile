import React from 'react';
import { Text } from 'react-native';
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

describe('NewOrderCell (spec 0085, AC-4; spec 0019, AC-3; spec 0083; spec 0043)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  const dummyOrder: Order = {
    id: 'order-1',
    currencyCode: 'EUR',
    deliveryFee: 450,
    pickupLocation: { latitude: 39.36, longitude: 22.94 },
    dropoffLocation: { latitude: 39.37, longitude: 22.95 },
    pickupLocationFormattedAddress: 'Pickup 1',
    dropoffLocationFormattedAddress: 'Dropoff 1',
  } as unknown as Order;

  it('renders distances from route in "km" and never "mi" (AC-7)', async () => {
    const orderWithTrip: Order = {
      ...dummyOrder,
      offerTrip: {
        toPickupMetres: 1200,
        toDropoffMetres: 2900,
        minutes: 9,
      },
    };

    let component: renderer.ReactTestRenderer;
    await act(async () => {
      component = renderer.create(<NewOrderCell order={orderWithTrip} />);
    });

    const rootString = JSON.stringify(component!.toJSON());
    expect(
      component!.root.findByProps({ testID: 'offer-trip-restaurant' }).props
        .children,
    ).toBe('1.2 km to the restaurant');
    expect(
      component!.root.findByProps({ testID: 'offer-trip-customer' }).props
        .children,
    ).toBe('2.9 km to the customer');
    // The minutes and the pay are fixed above the details (spec 0085, AC-1).
    expect(rootString).not.toContain('About 9 min');
    expect(rootString).not.toMatch(/\bmi\b/);
    expect(rootString).not.toContain('miles');

    act(() => {
      component.unmount();
    });
  });

  it('shows in order: km to the restaurant, km to the customer, box size and leg, restaurant, area and street; and nothing about the customer, items or €/km (spec 0085 AC-4, spec 0019, spec 0083 AC-1, AC-10)', () => {
    const fullOrder: Order = {
      ...dummyOrder,
      totalCompensation: 550, // €5.50
      boxSize: 'MEDIUM',
      legNumber: 1,
      legCount: 2,
      pickupBusinessName: 'Pizza Roma',
      dropoffArea: 'Downtown Area',
      dropoffLocation: {
        latitude: 39.37,
        longitude: 22.95,
        street: 'Κωνσταντά',
        houseNumber: '112',
      },
      dropoffName: 'Secret Customer',
      dropoffPhoneNumber: '+306912345678',
      dropoffFloor: '4th floor',
      dropoffDoorbell: 'Papadopoulos',
      pickupLocationFormattedAddress: '123 Restaurant Street',
      dropoffLocationFormattedAddress: '456 Formatted Address Avenue',
      orderItems: [
        { name: 'Secret Pizza Item', quantity: 2, price: 1000 },
      ] as any,
      offerTrip: {
        toPickupMetres: 1234,
        toDropoffMetres: 2850,
        minutes: 9,
      },
    } as unknown as Order;

    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(<NewOrderCell order={fullOrder} />);
    });

    const rootJson = JSON.stringify(component!.toJSON());

    const inOrder = [
      '1.2 km to the restaurant',
      '2.9 km to the customer',
      'Medium order · Leg 1 of 2',
      'Pizza Roma',
      'Downtown Area, Κωνσταντά 112',
    ].map(words => rootJson.indexOf(words));
    expect(inOrder).not.toContain(-1);
    expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));

    // AC-1: a long name or street wraps and is never cut.
    for (const testID of ['offer-restaurant', 'offer-dropoff-area']) {
      expect(
        component!.root.findAllByProps({ testID })[0]!.props.numberOfLines,
      ).toBeUndefined();
    }

    // 3. Does NOT show (AC-10):
    // Customer name, phone, floor, doorbell
    expect(rootJson).not.toContain('Secret Customer');
    expect(rootJson).not.toContain('+306912345678');
    expect(rootJson).not.toContain('4th floor');
    expect(rootJson).not.toContain('Papadopoulos');
    // Any order item
    expect(rootJson).not.toContain('Secret Pizza Item');
    // The pay, the time and the minutes stand in the fixed top, not here.
    expect(rootJson).not.toContain('€5.50');
    expect(rootJson).not.toContain('About 9 min');
    // Formatted addresses
    expect(rootJson).not.toContain('123 Restaurant Street');
    expect(rootJson).not.toContain('456 Formatted Address Avenue');
    // Copy buttons
    expect(rootJson).not.toContain('copy');
    expect(rootJson).not.toContain('Copy');
    // "€/km" or "/km"
    expect(rootJson).not.toContain('€/km');
    expect(rootJson).not.toContain('/km');
    // "mi" or "miles"
    expect(rootJson).not.toMatch(/\bmi\b/);
    expect(rootJson).not.toContain('miles');

    act(() => {
      component.unmount();
    });
  });

  describe('drop off area and street line (spec 0083, AC-1 to AC-4, AC-10)', () => {
    it('shows area alone when street is empty, street alone when area is empty, and omits the line when both are empty (AC-3)', () => {
      const renderPlace = (order: Order) => {
        let component: renderer.ReactTestRenderer;
        act(() => {
          component = renderer.create(<NewOrderCell order={order} />);
        });
        const nodes = component!.root.findAllByProps({
          testID: 'offer-dropoff-area',
        });
        const text = nodes.length > 0 ? nodes[0].props.children : null;
        act(() => {
          component.unmount();
        });
        return text;
      };

      // Area alone (no street)
      expect(
        renderPlace({
          ...dummyOrder,
          dropoffArea: 'Κέντρο',
          dropoffLocation: { latitude: 39.37, longitude: 22.95 } as any,
        }),
      ).toBe('Κέντρο');

      // Street alone (no area)
      expect(
        renderPlace({
          ...dummyOrder,
          dropoffArea: '',
          dropoffLocation: {
            latitude: 39.37,
            longitude: 22.95,
            street: 'Κωνσταντά',
            houseNumber: '112',
          } as any,
        }),
      ).toBe('Κωνσταντά 112');

      // Neither area nor street (missing location) -> line left out
      expect(
        renderPlace({
          ...dummyOrder,
          dropoffArea: undefined,
          dropoffLocation: undefined as any,
        }),
      ).toBeNull();

      // Only whitespace -> line left out
      expect(
        renderPlace({
          ...dummyOrder,
          dropoffArea: '   ',
          dropoffLocation: {
            latitude: 39.37,
            longitude: 22.95,
            street: ' \n ',
            houseNumber: ' ',
          } as any,
        }),
      ).toBeNull();
    });

    it('keeps a repeated number and collapses line breaks while keeping Greek street verbatim beside a Latin area (AC-2, AC-4)', () => {
      const order: Order = {
        ...dummyOrder,
        dropoffArea: 'Center',
        dropoffLocation: {
          latitude: 39.37,
          longitude: 22.95,
          street: 'Ιάσονος  50\n',
          houseNumber: '50',
        },
      } as unknown as Order;

      let component: renderer.ReactTestRenderer;
      act(() => {
        component = renderer.create(<NewOrderCell order={order} />);
      });

      const node = component!.root.findByProps({
        testID: 'offer-dropoff-area',
      });
      expect(node.props.children).toBe('Center, Ιάσονος 50 50');

      act(() => {
        component.unmount();
      });
    });
  });

  it('leaves out dropoffArea when empty or undefined (spec 0019, AC-3)', () => {
    const orderWithoutArea: Order = {
      ...dummyOrder,
      pickupBusinessName: 'Pizza Roma',
      dropoffArea: undefined,
    } as unknown as Order;

    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(<NewOrderCell order={orderWithoutArea} />);
    });

    const areaNodes = component!.root.findAllByProps({
      testID: 'offer-dropoff-area',
    });
    expect(areaNodes).toHaveLength(0);

    act(() => {
      component.unmount();
    });
  });

  describe('Offer card box size (spec 0043, AC-7)', () => {
    it.each([
      ['SMALL', 'Small order'],
      ['MEDIUM', 'Medium order'],
      ['LARGE', 'Large order'],
    ] as const)(
      'shows the size line for %s as "%s"',
      (boxSize, expectedText) => {
        let component: renderer.ReactTestRenderer;
        act(() => {
          component = renderer.create(
            <NewOrderCell order={{ ...dummyOrder, boxSize }} />,
          );
        });

        const sizeNode = component!.root.findByProps({
          testID: 'offer-box-size',
        });
        expect(sizeNode.props.children).toBe(expectedText);

        act(() => {
          component.unmount();
        });
      },
    );

    it('shows no size line when the offer has no size, null, or an unknown size', () => {
      for (const boxSize of [undefined, null, 'HUGE' as any]) {
        let component: renderer.ReactTestRenderer;
        act(() => {
          component = renderer.create(
            <NewOrderCell order={{ ...dummyOrder, boxSize }} />,
          );
        });

        const sizeNodes = component!.root.findAllByProps({
          testID: 'offer-box-size',
        });
        expect(sizeNodes).toHaveLength(0);

        act(() => {
          component.unmount();
        });
      }
    });

    it('shows no box gauge or fill and shows no percentage on the offer card', () => {
      for (const boxSize of ['SMALL', 'MEDIUM', 'LARGE', undefined] as const) {
        let component: renderer.ReactTestRenderer;
        act(() => {
          component = renderer.create(
            <NewOrderCell order={{ ...dummyOrder, boxSize }} />,
          );
        });

        // No gauge or fill testIDs
        expect(
          component!.root.findAllByProps({ testID: 'box-gauge' }),
        ).toHaveLength(0);
        expect(
          component!.root.findAllByProps({ testID: 'box-fill' }),
        ).toHaveLength(0);

        // No percentage character anywhere in rendered texts
        const textNodes = component!.root.findAllByType(Text);
        for (const node of textNodes) {
          const content = Array.isArray(node.props.children)
            ? node.props.children.join('')
            : String(node.props.children ?? '');
          expect(content).not.toContain('%');
        }

        act(() => {
          component.unmount();
        });
      }
    });
  });

  it('leaves out each unknown distance on its own (spec 0085, AC-4)', () => {
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <NewOrderCell
          order={{
            ...dummyOrder,
            offerTrip: {
              toPickupMetres: null,
              toDropoffMetres: 2900,
              minutes: null,
            },
          }}
        />,
      );
    });

    expect(
      component!.root.findAllByProps({ testID: 'offer-trip-restaurant' }),
    ).toHaveLength(0);
    expect(
      component!.root.findByProps({ testID: 'offer-trip-customer' }).props
        .children,
    ).toBe('2.9 km to the customer');

    act(() => {
      component.unmount();
    });
  });
});
