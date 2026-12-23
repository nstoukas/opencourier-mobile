// Spec 0046 (row 10, AC-7): the job card says "Leg 1 of 2" at every step, so the rider
// knows at the door too that a colleague brings the rest.
import React from 'react';
import { render } from '@testing-library/react-native';
import '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order } from '@app/types/types';
import { clearPickedUpTimes } from '@app/services/pickupTimes';
import { InProgressCell as Panel } from './InProgressCell';

jest.mock('@app/hooks/useOrder', () => () => ({ imHere: jest.fn() }));

// The panel takes the job's handlers in one object (spec 0086); these tests name them one by one.
const InProgressCell = ({
  order,
  onCallCustomer = jest.fn(),
  onTextCustomer = jest.fn(),
  addressNotesFor,
  ...handlers
}: Record<string, any>) => (
  <Panel
    order={order}
    onCallCustomer={onCallCustomer}
    onTextCustomer={onTextCustomer}
    addressNotesFor={addressNotesFor}
    jobActions={{ order, onReportIssue: jest.fn(), ...handlers }}
  />
);

describe('InProgressCell leg line (spec 0046, AC-7)', () => {
  const job: Order = {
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

  const handlers = {
    onCallRestaurant: jest.fn(),
    onCallCustomer: jest.fn(),
    onTextCustomer: jest.fn(),
    onNavigate: jest.fn(),
    onMovePin: jest.fn(),
  };

  // Every step a rider holds the job at, from the accept to the customer's door.
  const HELD_STEPS = [
    OrderStatus.accepted,
    OrderStatus.dispatched,
    OrderStatus.courier_arrived_at_pickup_location,
    OrderStatus.picked_up,
    OrderStatus.on_the_way,
    OrderStatus.courier_arrived_at_dropoff_location,
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    clearPickedUpTimes();
  });

  afterEach(() => {
    clearPickedUpTimes();
  });

  // After the pickup the leg has a line of its own; before it, it ends the line with the box size
  // (spec 0086, AC-4 to AC-6).
  it.each(HELD_STEPS)('shows "Leg 2 of 3" once at %s', status => {
    const { getAllByText, unmount } = render(
      <InProgressCell
        order={{ ...job, status, legNumber: 2, legCount: 3 } as Order}
        {...handlers}
      />,
    );

    expect(getAllByText(/Leg 2 of 3/)).toHaveLength(1);
    unmount();
  });

  it.each(HELD_STEPS)(
    'shows no leg line for a single delivery at %s',
    status => {
      const { queryByText, unmount } = render(
        <InProgressCell
          order={{ ...job, status, legNumber: null, legCount: null } as Order}
          {...handlers}
        />,
      );

      expect(queryByText(/Leg \d/)).toBeNull();
      unmount();
    },
  );

  it('shows no leg line from a server that sends no legs', () => {
    const { queryByText } = render(
      <InProgressCell order={job} {...handlers} />,
    );

    expect(queryByText(/Leg \d/)).toBeNull();
  });
});
