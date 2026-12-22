import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order } from '@app/types/types';
import { clearPickedUpTimes, setPickedUpAt } from '@app/services/pickupTimes';
import { InProgressCell, canMoveDropoffPin } from './InProgressCell';
import { coopClock } from '@app/utilities/timeWorked';

describe('InProgressCell (spec 0021, AC-6 to AC-8, AC-14, spec 0016)', () => {
  const baseOrder: Order = {
    id: 'c3924f7e-98b3-4f9e-a89a-0123456789ab',
    status: OrderStatus.dispatched,
    pickupBusinessName: 'Souvlaki Bar',
    pickupLocationFormattedAddress: 'Iasonos 12, Volos',
    pickupPhoneNumber: '+302421011111',
    dropoffName: 'Maria Papadopoulou',
    dropoffLocationFormattedAddress: 'Dimitriadis 45, Volos',
    dropoffPhoneNumber: '+306912345678',
    dropoffFloor: '3',
    dropoffDoorbell: 'Papadopoulou',
    orderItems: [{ name: 'Pita Souvlaki', quantity: 2 }],
  } as unknown as Order;

  const noopProps = {
    onCallRestaurant: jest.fn(),
    onCallCustomer: jest.fn(),
    onTextCustomer: jest.fn(),
    onNavigate: jest.fn(),
    onMovePin: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    clearPickedUpTimes();
  });

  afterEach(() => {
    clearPickedUpTimes();
  });

  describe('canMoveDropoffPin helper (spec 0016)', () => {
    it('returns true only when status is courier_arrived_at_dropoff_location and pin has not been corrected', () => {
      const order = {
        ...baseOrder,
        status: OrderStatus.courier_arrived_at_dropoff_location,
        dropoffPointCorrectedAt: undefined,
      } as unknown as Order;

      expect(canMoveDropoffPin(order)).toBe(true);
    });

    it('returns false when dropoffPointCorrectedAt is already set', () => {
      const order = {
        ...baseOrder,
        status: OrderStatus.courier_arrived_at_dropoff_location,
        dropoffPointCorrectedAt: '2026-11-02T12:00:00Z',
      } as unknown as Order;

      expect(canMoveDropoffPin(order)).toBe(false);
    });

    it('returns false for any status other than courier_arrived_at_dropoff_location', () => {
      const statuses = [
        OrderStatus.accepted,
        OrderStatus.dispatched,
        OrderStatus.courier_arrived_at_pickup_location,
        OrderStatus.picked_up,
        OrderStatus.on_the_way,
        OrderStatus.dropped_off,
        OrderStatus.canceled,
      ];

      for (const status of statuses) {
        expect(
          canMoveDropoffPin({ ...baseOrder, status } as unknown as Order),
        ).toBe(false);
      }
    });
  });

  describe('Pickup stage (AC-6, AC-7)', () => {
    it('renders pickup hero with order code, first name, restaurant details, and icons', () => {
      const onCallRestaurant = jest.fn();
      const onNavigate = jest.fn();

      const { getByTestId, getByText } = render(
        <InProgressCell
          order={baseOrder}
          {...noopProps}
          onCallRestaurant={onCallRestaurant}
          onNavigate={onNavigate}
        />,
      );

      // Card stage
      expect(getByTestId('job-card-pickup')).toBeTruthy();

      // AC-7: Order code is '#'+last 6 of delivery id
      expect(getByTestId('job-order-code')).toBeTruthy();
      expect(getByTestId('job-order-code').props.children).toBe('#6789ab');

      // First name: 'for Maria'
      expect(getByTestId('job-first-name')).toBeTruthy();
      expect(getByTestId('job-first-name').props.children).toBe(
        i18n.t('translations:order_for', { name: 'Maria' }),
      );

      // Restaurant name and address
      expect(getByText(/Souvlaki Bar · Iasonos 12, Volos/)).toBeTruthy();

      // Call restaurant icon button
      const callButton = getByTestId('job-call-restaurant');
      expect(callButton).toBeTruthy();
      fireEvent.press(callButton);
      expect(onCallRestaurant).toHaveBeenCalledWith(baseOrder);

      // Navigate icon button
      const navButton = getByTestId('job-navigate');
      expect(navButton).toBeTruthy();
      fireEvent.press(navButton);
      expect(onNavigate).toHaveBeenCalledWith(baseOrder);

      // Items line
      expect(getByTestId('job-items-line')).toBeTruthy();
    });

    it('hides customer first name during the free hand back window (AC-7, decision 71.10)', () => {
      const orderInWindow = {
        ...baseOrder,
        status: OrderStatus.dispatched,
        handBackUntilOnPhone: Date.now() + 60_000,
      } as unknown as Order;

      const { queryByTestId, getByTestId } = render(
        <InProgressCell order={orderInWindow} {...noopProps} />,
      );

      expect(getByTestId('job-order-code')).toBeTruthy();
      expect(queryByTestId('job-first-name')).toBeNull();
    });

    it('omits "for <name>" label when dropoffName is absent', () => {
      const orderWithoutName = {
        ...baseOrder,
        dropoffName: undefined,
      } as unknown as Order;

      const { queryByTestId, getByTestId } = render(
        <InProgressCell order={orderWithoutName} {...noopProps} />,
      );

      expect(getByTestId('job-order-code')).toBeTruthy();
      expect(queryByTestId('job-first-name')).toBeNull();
    });

    it('omits items line when orderItems is absent or null', () => {
      const orderWithoutItems = {
        ...baseOrder,
        orderItems: undefined,
      } as unknown as Order;

      const { queryByTestId: query1 } = render(
        <InProgressCell order={orderWithoutItems} {...noopProps} />,
      );
      expect(query1('job-items-line')).toBeNull();

      const orderWithNullItems = {
        ...baseOrder,
        orderItems: null,
      } as unknown as Order;

      const { queryByTestId: query2 } = render(
        <InProgressCell order={orderWithNullItems} {...noopProps} />,
      );
      expect(query2('job-items-line')).toBeNull();
    });

    it('hides call restaurant button when pickupPhoneNumber is absent', () => {
      const orderWithoutPhone = {
        ...baseOrder,
        pickupPhoneNumber: undefined,
      } as unknown as Order;

      const { queryByTestId } = render(
        <InProgressCell order={orderWithoutPhone} {...noopProps} />,
      );

      expect(queryByTestId('job-call-restaurant')).toBeNull();
    });
  });

  describe('Dropoff stage (AC-6, AC-8)', () => {
    const dropoffOrder: Order = {
      ...baseOrder,
      status: OrderStatus.picked_up,
      pickupReadyAt: '2026-11-02T12:41:00Z',
    } as unknown as Order;

    it('renders dropoff hero with customer full name, address, floor, doorbell, and icons', () => {
      const onCallCustomer = jest.fn();
      const onTextCustomer = jest.fn();
      const onNavigate = jest.fn();

      const swipeTime = new Date('2026-11-02T12:41:00Z').getTime();
      setPickedUpAt(dropoffOrder.id, swipeTime);

      const { getByTestId, getByText } = render(
        <InProgressCell
          order={dropoffOrder}
          {...noopProps}
          onCallCustomer={onCallCustomer}
          onTextCustomer={onTextCustomer}
          onNavigate={onNavigate}
        />,
      );

      expect(getByTestId('job-card-dropoff')).toBeTruthy();

      // AC-8: Full customer name
      expect(getByTestId('job-customer-name')).toBeTruthy();
      expect(getByText('Maria Papadopoulou')).toBeTruthy();

      // Address
      expect(getByText('Dimitriadis 45, Volos')).toBeTruthy();

      // Floor and doorbell
      expect(getByTestId('job-floor-bell')).toBeTruthy();

      // Call customer
      const callCustomerButton = getByTestId('job-call-customer');
      expect(callCustomerButton).toBeTruthy();
      fireEvent.press(callCustomerButton);
      expect(onCallCustomer).toHaveBeenCalledWith(dropoffOrder);

      // Text customer
      const textCustomerButton = getByTestId('job-text-customer');
      expect(textCustomerButton).toBeTruthy();
      fireEvent.press(textCustomerButton);
      expect(onTextCustomer).toHaveBeenCalledWith(dropoffOrder);

      // Navigate
      const navButton = getByTestId('job-navigate');
      expect(navButton).toBeTruthy();
      fireEvent.press(navButton);
      expect(onNavigate).toHaveBeenCalledWith(dropoffOrder);

      // Restaurant line with picked up swipe time (24-hour clock on Athens time, spec 0054 AC-3)
      const formattedSwipeTime = coopClock(swipeTime);
      const expectedText = i18n.t('translations:picked_up_at', {
        restaurant: 'Souvlaki Bar',
        time: formattedSwipeTime,
      });
      expect(getByTestId('job-restaurant-line')).toBeTruthy();
      expect(getByText(expectedText)).toBeTruthy();
    });

    it('omits customer name element when dropoffName is absent', () => {
      const orderWithoutName = {
        ...dropoffOrder,
        dropoffName: undefined,
      } as unknown as Order;

      const { queryByTestId, getByText } = render(
        <InProgressCell order={orderWithoutName} {...noopProps} />,
      );

      // Row 142: dropoffName is optional; no empty or placeholder name element is rendered
      expect(queryByTestId('job-customer-name')).toBeNull();

      // Address is still rendered
      expect(getByText('Dimitriadis 45, Volos')).toBeTruthy();
    });

    it('shows the swipe time from pickupTimes, never pickupReadyAt (which may be hours ago)', () => {
      // pickupReadyAt is 3 hours ago: 09:41
      const threeHoursAgo = new Date('2026-11-02T09:41:00Z').toISOString();
      const swipeTime = new Date('2026-11-02T12:41:00Z').getTime();

      const orderWithStaleReadyAt: Order = {
        ...dropoffOrder,
        pickupReadyAt: threeHoursAgo,
      } as unknown as Order;

      setPickedUpAt(orderWithStaleReadyAt.id, swipeTime);

      const formattedSwipeTime = coopClock(swipeTime);
      const formattedReadyAt = coopClock(Date.parse(threeHoursAgo));

      const { getByTestId, getByText, queryByText } = render(
        <InProgressCell order={orderWithStaleReadyAt} {...noopProps} />,
      );

      const expectedText = i18n.t('translations:picked_up_at', {
        restaurant: 'Souvlaki Bar',
        time: formattedSwipeTime,
      });

      expect(getByTestId('job-restaurant-line')).toBeTruthy();
      expect(getByText(expectedText)).toBeTruthy();
      expect(queryByText(new RegExp(formattedReadyAt))).toBeNull();
    });

    it('with pickupReadyAt set and no recorded swipe time (e.g. after restart), shows restaurant name only', () => {
      // pickupReadyAt is set on the order
      const orderWithReadyAt: Order = {
        ...dropoffOrder,
        pickupReadyAt: '2026-11-02T12:41:00Z',
      } as unknown as Order;

      // No recorded time in pickupTimes
      clearPickedUpTimes();

      const { getByTestId, getByText, queryByText } = render(
        <InProgressCell order={orderWithReadyAt} {...noopProps} />,
      );

      expect(getByTestId('job-restaurant-line')).toBeTruthy();
      expect(getByText('Souvlaki Bar')).toBeTruthy();
      expect(queryByText(/picked up/i)).toBeNull();
    });

    it('renders "Pin wrong? Set it where I stand" button when at dropoff and not corrected', () => {
      const onMovePin = jest.fn();
      const arrivedDropoffOrder = {
        ...dropoffOrder,
        status: OrderStatus.courier_arrived_at_dropoff_location,
        dropoffPointCorrectedAt: undefined,
      } as unknown as Order;

      const { getByText } = render(
        <InProgressCell
          order={arrivedDropoffOrder}
          {...noopProps}
          onMovePin={onMovePin}
        />,
      );

      const pinButton = getByText(i18n.t('translations:pin_wrong_button'));
      expect(pinButton).toBeTruthy();

      fireEvent.press(pinButton);
      expect(onMovePin).toHaveBeenCalledWith(arrivedDropoffOrder);
    });

    it('hides customer contact buttons when dropoffPhoneNumber is missing', () => {
      const orderWithoutPhone = {
        ...dropoffOrder,
        dropoffPhoneNumber: undefined,
      } as unknown as Order;

      const { queryByTestId } = render(
        <InProgressCell order={orderWithoutPhone} {...noopProps} />,
      );

      expect(queryByTestId('job-call-customer')).toBeNull();
      expect(queryByTestId('job-text-customer')).toBeNull();
    });
  });

  describe('When job is over (decision 72.5)', () => {
    it('hides call and text buttons when status is dropped_off or canceled', () => {
      for (const status of [OrderStatus.dropped_off, OrderStatus.canceled]) {
        const finishedOrder = {
          ...baseOrder,
          status,
        } as unknown as Order;

        const { queryByTestId } = render(
          <InProgressCell order={finishedOrder} {...noopProps} />,
        );

        expect(queryByTestId('job-call-restaurant')).toBeNull();
        expect(queryByTestId('job-call-customer')).toBeNull();
        expect(queryByTestId('job-text-customer')).toBeNull();
        expect(queryByTestId('job-navigate')).toBeNull();
      }
    });
  });

  describe('Route unavailable message (spec 0018, AC-6)', () => {
    it('displays route not available message when routeUnavailable is true and no leg figures', () => {
      const { getByTestId } = render(
        <InProgressCell
          order={baseOrder}
          {...noopProps}
          routeUnavailable={true}
        />,
      );

      expect(getByTestId('route-unavailable')).toBeTruthy();
      expect(getByTestId('route-unavailable').props.children).toBe(
        i18n.t('translations:route_not_available'),
      );
    });

    it('does not display route not available when legs are present', () => {
      const { queryByTestId } = render(
        <InProgressCell
          order={baseOrder}
          {...noopProps}
          routeUnavailable={true}
          toRestaurant={{ km: '1.0', minutes: 3 }}
        />,
      );

      expect(queryByTestId('route-unavailable')).toBeNull();
    });
  });

  describe('Job card box size (spec 0043 AC-7, decision 9.8)', () => {
    it.each([
      OrderStatus.accepted,
      OrderStatus.dispatched,
      OrderStatus.courier_arrived_at_pickup_location,
    ])(
      'shows the size line for each size at the restaurant (pickup stage: %s)',
      status => {
        const sizes = [
          ['SMALL', 'Small order'],
          ['MEDIUM', 'Medium order'],
          ['LARGE', 'Large order'],
        ] as const;

        for (const [boxSize, expectedText] of sizes) {
          const order = {
            ...baseOrder,
            status,
            boxSize,
          } as unknown as Order;

          const { getByTestId, unmount } = render(
            <InProgressCell order={order} {...noopProps} />,
          );

          const node = getByTestId('job-box-size');
          expect(node).toBeTruthy();
          expect(node.props.children).toBe(expectedText);

          unmount();
        }
      },
    );

    it('shows no size line at pickup when order has no size, null, or an unknown size', () => {
      for (const boxSize of [undefined, null, 'HUGE' as any]) {
        const order = {
          ...baseOrder,
          status: OrderStatus.dispatched,
          boxSize,
        } as unknown as Order;

        const { queryByTestId, unmount } = render(
          <InProgressCell order={order} {...noopProps} />,
        );

        expect(queryByTestId('job-box-size')).toBeNull();
        unmount();
      }
    });

    it.each([
      OrderStatus.picked_up,
      OrderStatus.on_the_way,
      OrderStatus.courier_arrived_at_dropoff_location,
    ])(
      'does not show the size line after pickup (drop off stage: %s), even for a Large order',
      status => {
        const order = {
          ...baseOrder,
          status,
          boxSize: 'LARGE',
        } as unknown as Order;

        const { queryByTestId, queryByText, unmount } = render(
          <InProgressCell order={order} {...noopProps} />,
        );

        // Decision 9.8: after pickup the food is already in the box
        expect(queryByTestId('job-box-size')).toBeNull();
        expect(queryByText('Large order')).toBeNull();
        unmount();
      },
    );
  });

  // Spec 0082 (AC-7, row 306): round outline action buttons on the job card have a 2 px input edge.
  describe('round job card button edges (spec 0082, AC-7)', () => {
    it('gives pickup round buttons (call restaurant, navigate) a 2 px input (#8f8d88) edge', () => {
      const { getByTestId } = render(
        <InProgressCell order={baseOrder} {...noopProps} />,
      );

      for (const testID of ['job-call-restaurant', 'job-navigate']) {
        const flatStyle = StyleSheet.flatten(getByTestId(testID).props.style);
        expect(flatStyle.borderWidth).toBe(2);
        expect(flatStyle.borderColor).toBe('#8f8d88');
      }
    });

    it('gives dropoff round buttons (call customer, text customer, navigate, call restaurant) a 2 px input (#8f8d88) edge', () => {
      const dropoffOrder = {
        ...baseOrder,
        status: OrderStatus.on_the_way,
      } as unknown as Order;
      const { getByTestId } = render(
        <InProgressCell order={dropoffOrder} {...noopProps} />,
      );

      for (const testID of [
        'job-call-customer',
        'job-text-customer',
        'job-navigate',
        'job-call-restaurant',
      ]) {
        const flatStyle = StyleSheet.flatten(getByTestId(testID).props.style);
        expect(flatStyle.borderWidth).toBe(2);
        expect(flatStyle.borderColor).toBe('#8f8d88');
      }
    });
  });

  describe('Drop off place line during the hand back minute (spec 0083, AC-8, AC-10)', () => {
    const orderWithPlace: Order = {
      ...baseOrder,
      status: OrderStatus.dispatched,
      dropoffArea: 'Center',
      dropoffLocation: {
        street: 'Κωνσταντά',
        houseNumber: '112',
      },
      dropoffName: 'Maria Papadopoulou',
      dropoffPhoneNumber: '+306912345678',
      dropoffFloor: '3rd',
      dropoffDoorbell: 'Papadopoulou Bell',
    } as unknown as Order;

    afterEach(async () => {
      if (i18n.language !== 'en') {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it('shows "Drop off: <area>, <street>" with no line limit inside the hand back minute, and hides customer name, phone, floor and doorbell (AC-8, AC-10)', async () => {
      const orderInWindow: Order = {
        ...orderWithPlace,
        handBackUntilOnPhone: Date.now() + 60_000,
      };

      const { getByTestId, queryByTestId, toJSON, rerender } = render(
        <InProgressCell order={orderInWindow} {...noopProps} />,
      );

      const line = getByTestId('job-dropoff-place');
      expect(line.props.children).toBe('Drop off: Center, Κωνσταντά 112');
      // Never cut short.
      expect(line.props.numberOfLines).toBeUndefined();

      // AC-10: customer name, phone, floor and doorbell are absent inside the minute.
      expect(queryByTestId('job-first-name')).toBeNull();
      const rendered = JSON.stringify(toJSON());
      expect(rendered).not.toContain('Maria');
      expect(rendered).not.toContain('Papadopoulou');
      expect(rendered).not.toContain('+306912345678');
      expect(rendered).not.toContain('3rd');
      expect(rendered).not.toContain('Papadopoulou Bell');

      // Greek wording matches spec AC-8.
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      rerender(
        <InProgressCell
          order={{ ...orderInWindow, dropoffArea: 'Κέντρο' }}
          {...noopProps}
        />,
      );
      expect(getByTestId('job-dropoff-place').props.children).toBe(
        'Παράδοση: Κέντρο, Κωνσταντά 112',
      );
    });

    it('hides the drop off line and reveals the customer first name once the hand back minute ends (AC-8)', () => {
      const expiredOrder: Order = {
        ...orderWithPlace,
        handBackUntilOnPhone: Date.now() - 1_000,
      };

      const { queryByTestId, getByTestId } = render(
        <InProgressCell order={expiredOrder} {...noopProps} />,
      );

      expect(queryByTestId('job-dropoff-place')).toBeNull();
      expect(getByTestId('job-first-name').props.children).toBe('for Maria');
    });

    it('removes the drop off line and reveals the customer first name on an open card once the hand back minute ends (AC-8)', () => {
      // Fake timers freeze Date.now() and setInterval so we can move the clock forward.
      jest.useFakeTimers();
      try {
        const orderInWindow: Order = {
          ...orderWithPlace,
          handBackUntilOnPhone: Date.now() + 5_000,
        };

        const { getByTestId, queryByTestId, unmount } = render(
          <InProgressCell order={orderInWindow} {...noopProps} />,
        );

        expect(getByTestId('job-dropoff-place').props.children).toBe(
          'Drop off: Center, Κωνσταντά 112',
        );
        expect(queryByTestId('job-first-name')).toBeNull();

        // Advance the clock past the end of the minute without re-rendering from outside.
        act(() => {
          jest.advanceTimersByTime(6_000);
        });

        expect(queryByTestId('job-dropoff-place')).toBeNull();
        expect(getByTestId('job-first-name').props.children).toBe('for Maria');
        unmount();
      } finally {
        jest.useRealTimers();
      }
    });

    it('hides the drop off line and reveals the customer first name once the rider has arrived at the restaurant, even inside the minute (AC-8)', () => {
      const arrivedOrder: Order = {
        ...orderWithPlace,
        status: OrderStatus.courier_arrived_at_pickup_location,
        handBackUntilOnPhone: Date.now() + 60_000,
      };

      const { queryByTestId, getByTestId } = render(
        <InProgressCell order={arrivedOrder} {...noopProps} />,
      );

      expect(queryByTestId('job-dropoff-place')).toBeNull();
      expect(getByTestId('job-first-name').props.children).toBe('for Maria');
    });

    it('leaves the drop off line out when isOneOfTwo is true inside the hand back minute (AC-8)', () => {
      const orderInWindow: Order = {
        ...orderWithPlace,
        handBackUntilOnPhone: Date.now() + 60_000,
      };

      const { queryByTestId } = render(
        <InProgressCell
          order={orderInWindow}
          {...noopProps}
          isOneOfTwo={true}
        />,
      );

      expect(queryByTestId('job-dropoff-place')).toBeNull();
      // Customer name is still hidden during the minute.
      expect(queryByTestId('job-first-name')).toBeNull();
    });

    it('omits the drop off line when both area and street are missing even inside the minute (AC-3, AC-8)', () => {
      const noPlaceOrder: Order = {
        ...orderWithPlace,
        dropoffArea: '',
        dropoffLocation: undefined as unknown as Order['dropoffLocation'],
        handBackUntilOnPhone: Date.now() + 60_000,
      };

      const { queryByTestId } = render(
        <InProgressCell order={noPlaceOrder} {...noopProps} />,
      );

      expect(queryByTestId('job-dropoff-place')).toBeNull();
    });
  });
});
