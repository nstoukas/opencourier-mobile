import React from 'react';
import { Animated, Dimensions, StyleSheet, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { Order } from '@app/types/types';
import '@app/localization/i18n';
import { OfferAnswers } from '../OfferAnswers/OfferAnswers';
import { NewOrderCell } from './NewOrderCell';
import { Paralelogram } from '../Paralelogram/Paralelogram';
import { control } from '@app/styles/theme';

jest.mock('@app/hooks/useUser', () => () => ({
  user: {
    id: 'courier-1',
    currentLocation: { latitude: 39.36, longitude: 22.94 },
  },
}));

describe('NewOrderCell (spec 0002, spec 0018, spec 0019, AC-3, AC-5, AC-7, AC-8, AC-9)', () => {
  let consoleErrorSpy: jest.SpyInstance;
  const keyWarnings: unknown[][] = [];

  beforeAll(() => {
    consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation((...args) => {
        if (
          args.some(
            arg => typeof arg === 'string' && arg.includes('unique "key" prop'),
          )
        ) {
          keyWarnings.push(args);
        }
      });
  });

  afterAll(() => {
    consoleErrorSpy.mockRestore();
  });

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

  it('draws no bar and shows "Waiting less than 1 min" when offer has no deadline and waited < 1 min', () => {
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <NewOrderCell
          order={dummyOrder}
          autoAcceptOrders={false}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={null} // Expiry off: no deadline
          totalMillis={null}
          millisWaited={25000} // 25 seconds
        />,
      );
    });

    const paralelograms = component!.root.findAllByType(Paralelogram);
    expect(paralelograms).toHaveLength(0);

    const waitingNode = component!.root.findByProps({
      testID: 'offer-waiting',
    });
    expect(waitingNode.props.children).toBe('Waiting less than 1 min');

    act(() => {
      component.unmount();
    });
  });

  it('draws no bar and shows "Waiting 3 min" when waited time is 3 minutes', () => {
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <NewOrderCell
          order={dummyOrder}
          autoAcceptOrders={false}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={null}
          totalMillis={null}
          millisWaited={180000} // 3 minutes
        />,
      );
    });

    const paralelograms = component!.root.findAllByType(Paralelogram);
    expect(paralelograms).toHaveLength(0);

    const waitingNode = component!.root.findByProps({
      testID: 'offer-waiting',
    });
    expect(waitingNode.props.children).toBe('Waiting 3 min');

    act(() => {
      component.unmount();
    });
  });

  it('draws countdown bar and hides waiting line when offer has a deadline', () => {
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <NewOrderCell
          order={dummyOrder}
          autoAcceptOrders={false}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={30000} // 30s left
          totalMillis={60000} // 60s total
          millisWaited={30000}
        />,
      );
    });

    const paralelograms = component!.root.findAllByType(Paralelogram);
    expect(paralelograms.length).toBeGreaterThan(0);

    const waitingNodes = component!.root.findAllByProps({
      testID: 'offer-waiting',
    });
    expect(waitingNodes).toHaveLength(0);

    act(() => {
      component.unmount();
    });
  });

  it('hides countdown bar when autoAcceptOrders is true even when offer has a deadline (decision 130.3)', () => {
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <NewOrderCell
          order={dummyOrder}
          autoAcceptOrders={true}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={30000}
          totalMillis={60000}
          millisWaited={30000}
        />,
      );
    });

    const paralelograms = component!.root.findAllByType(Paralelogram);
    expect(paralelograms).toHaveLength(0);

    act(() => {
      component.unmount();
    });
  });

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
      component = renderer.create(
        <NewOrderCell
          order={orderWithTrip}
          autoAcceptOrders={false}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={null}
          totalMillis={null}
          millisWaited={1000}
        />,
      );
    });

    const rootString = JSON.stringify(component!.toJSON());
    expect(rootString).toContain(
      '1.2 km to the restaurant · 2.9 km to the customer',
    );
    expect(rootString).toContain('About 9 min');
    expect(rootString).not.toMatch(/\bmi\b/);
    expect(rootString).not.toContain('miles');

    act(() => {
      component.unmount();
    });
  });

  it('shows in order: total, waiting line, distances, minutes, restaurant name, dropoff area and street; and hides customer name, phone, floor, doorbell, items, formatted addresses, copy button, €/km, mi (spec 0019 AC-3, spec 0083 AC-1, AC-10)', () => {
    const fullOrder: Order = {
      ...dummyOrder,
      totalCompensation: 550, // €5.50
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
      component = renderer.create(
        <NewOrderCell
          order={fullOrder}
          autoAcceptOrders={false}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={null}
          totalMillis={null}
          millisWaited={25000}
        />,
      );
    });

    const rootJson = JSON.stringify(component!.toJSON());

    // 1. Shows exactly in this order:
    // Total (€5.50) -> Waiting line -> Distances -> Minutes -> Restaurant name -> Dropoff area and street
    const totalIndex = rootJson.indexOf('€5.50');
    const waitingIndex = rootJson.indexOf('Waiting less than 1 min');
    const distancesIndex = rootJson.indexOf(
      '1.2 km to the restaurant · 2.9 km to the customer',
    );
    const minutesIndex = rootJson.indexOf('About 9 min');
    const restaurantIndex = rootJson.indexOf('Pizza Roma');
    const placeIndex = rootJson.indexOf('Downtown Area, Κωνσταντά 112');

    expect(totalIndex).toBeGreaterThan(-1);
    expect(waitingIndex).toBeGreaterThan(totalIndex);
    expect(distancesIndex).toBeGreaterThan(waitingIndex);
    expect(minutesIndex).toBeGreaterThan(distancesIndex);
    expect(restaurantIndex).toBeGreaterThan(minutesIndex);
    expect(placeIndex).toBeGreaterThan(restaurantIndex);

    // 2. Also assert by testIDs
    expect(
      component!.root.findByProps({ testID: 'offer-waiting' }).props.children,
    ).toBe('Waiting less than 1 min');
    expect(
      component!.root.findByProps({ testID: 'offer-trip-distances' }).props
        .children,
    ).toBe('1.2 km to the restaurant · 2.9 km to the customer');
    expect(
      component!.root.findByProps({ testID: 'offer-trip-minutes' }).props
        .children,
    ).toBe('About 9 min');
    expect(
      component!.root.findByProps({ testID: 'offer-restaurant' }).props
        .children,
    ).toBe('Pizza Roma');
    const dropoffNode = component!.root.findByProps({
      testID: 'offer-dropoff-area',
    });
    expect(dropoffNode.props.children).toBe('Downtown Area, Κωνσταντά 112');
    // AC-1: a long line wraps and is never cut.
    expect(dropoffNode.props.numberOfLines).toBeUndefined();

    // 3. Does NOT show (AC-10):
    // Customer name, phone, floor, doorbell
    expect(rootJson).not.toContain('Secret Customer');
    expect(rootJson).not.toContain('+306912345678');
    expect(rootJson).not.toContain('4th floor');
    expect(rootJson).not.toContain('Papadopoulos');
    // Any order item
    expect(rootJson).not.toContain('Secret Pizza Item');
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
          component = renderer.create(
            <NewOrderCell
              order={order}
              autoAcceptOrders={false}
              onAccept={jest.fn()}
              onDecline={jest.fn()}
              millisRemaining={null}
              totalMillis={null}
              millisWaited={1000}
            />,
          );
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
        component = renderer.create(
          <NewOrderCell
            order={order}
            autoAcceptOrders={false}
            onAccept={jest.fn()}
            onDecline={jest.fn()}
            millisRemaining={null}
            totalMillis={null}
            millisWaited={1000}
          />,
        );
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
      component = renderer.create(
        <NewOrderCell
          order={orderWithoutArea}
          autoAcceptOrders={false}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={null}
          totalMillis={null}
          millisWaited={1000}
        />,
      );
    });

    const areaNodes = component!.root.findAllByProps({
      testID: 'offer-dropoff-area',
    });
    expect(areaNodes).toHaveLength(0);

    act(() => {
      component.unmount();
    });
  });

  it('renders OfferAnswers with Accept (100 tall, flex 2) and Decline (100 tall, flex 1) and calls onAccept / onDecline with order (Clause 1, 2, 5)', () => {
    const onAcceptMock = jest.fn();
    const onDeclineMock = jest.fn();

    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <NewOrderCell
          order={dummyOrder}
          autoAcceptOrders={false}
          onAccept={onAcceptMock}
          onDecline={onDeclineMock}
        />,
      );
    });

    const offerAnswers = component!.root.findByType(OfferAnswers);
    expect(offerAnswers.props.acceptLabel).toBe('Accept');
    expect(offerAnswers.props.acceptHint).toBe('Hold to take this order');

    const acceptBtn = component!.root.findByProps({ testID: 'offer-accept' });
    const acceptStyle = StyleSheet.flatten(acceptBtn.props.style);
    expect(acceptStyle.height).toBe(control.offer);
    expect(acceptStyle.height).toBe(100);
    expect(acceptStyle.flex).toBe(2);

    const declineBtn = component!.root.findByProps({ testID: 'offer-decline' });
    const declineStyle = StyleSheet.flatten(declineBtn.props.style);
    expect(declineStyle.height).toBe(control.offer);
    expect(declineStyle.height).toBe(100);
    expect(declineStyle.flex).toBe(1);

    // Holding or activating Accept calls onAccept with order
    act(() => {
      acceptBtn.props.onHeld();
    });
    expect(onAcceptMock).toHaveBeenCalledTimes(1);
    expect(onAcceptMock).toHaveBeenCalledWith(dummyOrder);

    // Holding or activating Decline calls onDecline with order
    act(() => {
      declineBtn.props.onHeld();
    });
    expect(onDeclineMock).toHaveBeenCalledTimes(1);
    expect(onDeclineMock).toHaveBeenCalledWith(dummyOrder);

    act(() => {
      component.unmount();
    });
  });

  it('countdown bar Paralelograms carry React keys and do not log key warning (Row 66, Clause 6)', () => {
    let component: renderer.ReactTestRenderer;
    act(() => {
      component = renderer.create(
        <NewOrderCell
          order={dummyOrder}
          autoAcceptOrders={false}
          onAccept={jest.fn()}
          onDecline={jest.fn()}
          millisRemaining={30000}
          totalMillis={60000}
          millisWaited={30000}
        />,
      );
    });

    expect(keyWarnings).toHaveLength(0);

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
            <NewOrderCell
              order={{ ...dummyOrder, boxSize }}
              autoAcceptOrders={false}
              onAccept={jest.fn()}
              onDecline={jest.fn()}
            />,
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
            <NewOrderCell
              order={{ ...dummyOrder, boxSize }}
              autoAcceptOrders={false}
              onAccept={jest.fn()}
              onDecline={jest.fn()}
            />,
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
            <NewOrderCell
              order={{ ...dummyOrder, boxSize }}
              autoAcceptOrders={false}
              onAccept={jest.fn()}
              onDecline={jest.fn()}
            />,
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

  describe('OfferAnswers and answersBelow prop (Clause 6)', () => {
    it('renders OfferAnswers when answersBelow is false or omitted', () => {
      let component: renderer.ReactTestRenderer;
      act(() => {
        component = renderer.create(
          <NewOrderCell
            order={dummyOrder}
            autoAcceptOrders={false}
            onAccept={jest.fn()}
            onDecline={jest.fn()}
          />,
        );
      });

      const offerAnswers = component!.root.findAllByType(OfferAnswers);
      expect(offerAnswers).toHaveLength(1);

      act(() => {
        component.unmount();
      });
    });

    it('leaves OfferAnswers out when answersBelow is true', () => {
      let component: renderer.ReactTestRenderer;
      act(() => {
        component = renderer.create(
          <NewOrderCell
            order={dummyOrder}
            autoAcceptOrders={false}
            onAccept={jest.fn()}
            onDecline={jest.fn()}
            answersBelow={true}
          />,
        );
      });

      const offerAnswers = component!.root.findAllByType(OfferAnswers);
      expect(offerAnswers).toHaveLength(0);

      act(() => {
        component.unmount();
      });
    });
  });

  describe('Row 217: live countdown bar width and stripe count', () => {
    const initialWindow = Dimensions.get('window');
    const initialScreen = Dimensions.get('screen');

    afterEach(() => {
      act(() => {
        Dimensions.set({ window: initialWindow, screen: initialScreen });
      });
      jest.restoreAllMocks();
    });

    const setWindowSize = (width: number, height: number) => {
      const next = { width, height, scale: 2, fontScale: 1 };
      act(() => {
        Dimensions.set({ window: next, screen: next });
      });
    };

    // Reads either a plain number or an Animated node's current value.
    const readWidth = (width: unknown): number =>
      typeof width === 'number'
        ? width
        : (width as { __getValue: () => number }).__getValue();

    it('updates countdown bar width and stripe count on live resize without restarting the animation', () => {
      const timingSpy = jest.spyOn(Animated, 'timing');
      // Start sideways (844 wide -> bar fullWidth 790, stripes floor(844 / 16) = 52).
      setWindowSize(844, 390);

      let component: renderer.ReactTestRenderer;
      act(() => {
        component = renderer.create(
          <NewOrderCell
            order={dummyOrder}
            autoAcceptOrders={false}
            onAccept={jest.fn()}
            onDecline={jest.fn()}
            millisRemaining={30000} // 50% elapsed of 60s
            totalMillis={60000}
            millisWaited={30000}
          />,
        );
      });

      const readBarState = () => {
        const stripes = component!.root.findAllByType(Paralelogram);
        // The progress Animated.View sits beside the Paralelogram stripes inside containerLoader.
        const progressBar = stripes[0].parent!.findByType(Animated.View);
        const flatStyle = StyleSheet.flatten(progressBar.props.style);
        return {
          stripeCount: stripes.length,
          barWidth: readWidth(flatStyle.width),
        };
      };

      expect(readBarState().stripeCount).toBe(Math.floor(844 / 16));
      expect(readBarState().barWidth).toBeCloseTo(0.5 * (844 - 54));
      expect(timingSpy).toHaveBeenCalledTimes(1);

      // Rotate upright (390 wide -> bar fullWidth 336, stripes floor(390 / 16) = 24).
      setWindowSize(390, 844);

      expect(readBarState().stripeCount).toBe(Math.floor(390 / 16));
      expect(readBarState().barWidth).toBeCloseTo(0.5 * (390 - 54));
      // Resizing must not restart the countdown animation.
      expect(timingSpy).toHaveBeenCalledTimes(1);

      act(() => {
        component.unmount();
      });
    });
  });
});
