import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  within,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order, SplitRequest } from '@app/types/types';
import { Button } from '@app/components/Button/Button';
import ButtonSwipe from '@app/components/ButtonSwipe/ButtonSwipe';
import { JobFooter } from '@app/components/JobFooter/JobFooter';
import { JobActionProps } from '@app/components/JobFooter/useJobActions';
import { InProgressCell } from './InProgressCell';

jest.mock('@app/hooks/useOrder', () => () => ({
  imHere: jest.fn(() => Promise.resolve(true)),
  pickedUp: jest.fn(() => Promise.resolve(true)),
  delivered: jest.fn(() => Promise.resolve(true)),
}));

// Spec 0086 (AC-10, AC-14): the panel and its pinned footer as Home draws them, with every handler
// Home gives. Everything the old card reached is a button on the panel, a timed button above the
// swipe or a row of ⋯, and never two of those.
const NOW = 1_800_000_000_000;

const job = (overrides: Partial<Order> = {}): Order =>
  ({
    id: 'c3924f7e-98b3-4f9e-a89a-0123456789ab',
    status: OrderStatus.dispatched,
    pickupBusinessName: 'Souvlaki Bar',
    pickupLocationFormattedAddress: 'Iasonos 12, Volos',
    pickupPhoneNumber: '+302421011111',
    dropoffName: 'Maria Papadopoulou',
    dropoffLocationFormattedAddress: 'Dimitriadis 45, Volos',
    dropoffPhoneNumber: '+306912345678',
    orderItems: [{ name: 'Pita', quantity: 2 }],
    removalRequest: null,
    splitRequest: null,
    ...overrides,
  } as unknown as Order);

const handlers = {
  onNavigate: jest.fn(),
  onCallRestaurant: jest.fn(),
  onMovePin: jest.fn(),
  onReportIssue: jest.fn(),
  onReportProduct: jest.fn(),
  onCallDispatch: jest.fn(),
  onHandBack: jest.fn(),
  onLeaveWait: jest.fn(),
  onRequestRemoval: jest.fn(),
  onWithdrawRemoval: jest.fn(),
  onRequestSplit: jest.fn(),
  onLeaveSplit: jest.fn(),
  onOpenChat: jest.fn(),
};

const Screen = (props: JobActionProps) => (
  <>
    <InProgressCell
      order={props.order}
      jobActions={props}
      onCallCustomer={jest.fn()}
      onTextCustomer={jest.fn()}
    />
    <JobFooter {...props} />
  </>
);

const draw = (order: Order, extra: Partial<JobActionProps> = {}) =>
  render(<Screen order={order} {...handlers} {...extra} />);
type View = ReturnType<typeof draw>;

// The buttons on the panel itself (the footer's are the timed ones).
const panelButtons = (view: View): string[] =>
  within(view.getByTestId(/^job-card-/))
    .UNSAFE_queryAllByType(Button)
    .map(button => button.props.title);
const timedButtons = (view: View): string[] =>
  within(view.getByTestId('job-footer'))
    .queryAllByTestId(/^job-action-/)
    // The test id is on the plain view around the button.
    .filter(node => typeof node.type === 'string')
    .map(node => String(node.props.testID).replace('job-action-', ''));
const rows = (view: View): string[] => {
  fireEvent.press(view.getByTestId('job-actions-button'));
  return within(view.getByTestId('job-actions-sheet'))
    .getAllByTestId(/^job-action-[a-z-]+$/)
    .filter(node => typeof node.type === 'string')
    .map(node => String(node.props.testID).replace('job-action-', ''))
    .filter(key => !key.endsWith('-dot'));
};
const swipeTitle = (view: View) =>
  view.UNSAFE_getByType(ButtonSwipe).props.title;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  await i18n.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

describe('every action of each stage is in reach, once (AC-14)', () => {
  it.each([
    [
      'on the way to the restaurant',
      OrderStatus.dispatched,
      ['Navigate'],
      [
        'here',
        'items',
        'call-restaurant',
        'dispatch',
        'chat',
        'request-removal',
        'report',
      ],
      'Picked up',
    ],
    [
      'at the restaurant',
      OrderStatus.courier_arrived_at_pickup_location,
      ['1 item'],
      [
        'navigate',
        'call-restaurant',
        'dispatch',
        'chat',
        'request-removal',
        'request-split',
        'report',
      ],
      'Picked up',
    ],
    [
      'after the pickup',
      OrderStatus.picked_up,
      ['Navigate', 'Call', 'Message'],
      ['call-restaurant', 'dispatch', 'chat', 'request-removal', 'report'],
      'Delivered',
    ],
    [
      'on the way to the customer',
      OrderStatus.on_the_way,
      ['Navigate', 'Call', 'Message'],
      ['call-restaurant', 'dispatch', 'chat', 'request-removal', 'report'],
      'Delivered',
    ],
    [
      'at the door',
      OrderStatus.courier_arrived_at_dropoff_location,
      ['Call', 'Message'],
      [
        'navigate',
        'call-restaurant',
        'dispatch',
        'chat',
        'request-removal',
        'move-pin',
        'report-product',
        'report',
      ],
      'Delivered',
    ],
  ] as const)('%s', (_name, status, panel, sheet, swipe) => {
    const view = draw(job({ status }));
    expect(panelButtons(view)).toEqual(panel);
    expect(timedButtons(view)).toEqual([]);
    expect(swipeTitle(view)).toBe(swipe);
    expect(rows(view)).toEqual(sheet);
  });
});

describe('actions open only for a while (AC-10)', () => {
  it.each([
    ['hand-back', { handBackUntilOnPhone: NOW + 45_000 }],
    [
      'leave-wait',
      {
        status: OrderStatus.courier_arrived_at_pickup_location,
        leaveFromOnPhone: NOW - 1000,
      },
    ],
    [
      'leave-split',
      {
        status: OrderStatus.courier_arrived_at_pickup_location,
        splitRequest: { status: 'OPEN' } as SplitRequest,
        splitLeaveFromOnPhone: NOW - 1000,
      },
    ],
  ] as const)(
    '%s is a button above the swipe and not a row of ⋯',
    (key, extra) => {
      const view = draw(job(extra as Partial<Order>));
      expect(timedButtons(view)).toEqual([key]);
      expect(rows(view)).not.toContain(key);
      expect(view.queryByTestId('job-actions-button-dot')).toBeNull();
    },
  );

  it.each([
    [
      'hand-back',
      { handBackUntilOnPhone: NOW + 45_000 },
      { handingBack: true },
      'onHandBack',
    ],
    [
      'leave-wait',
      {
        status: OrderStatus.courier_arrived_at_pickup_location,
        leaveFromOnPhone: NOW - 1000,
      },
      { leavingWait: true },
      'onLeaveWait',
    ],
    [
      'leave-split',
      {
        status: OrderStatus.courier_arrived_at_pickup_location,
        splitRequest: { status: 'OPEN' } as SplitRequest,
        splitLeaveFromOnPhone: NOW - 1000,
      },
      { splitBusy: true },
      'onLeaveSplit',
    ],
  ] as const)(
    '%s is drawn but off while its send is on its way',
    (key, extra, busy, handler) => {
      const off = draw(job(extra as Partial<Order>), busy);
      const offButton = within(off.getByTestId(`job-action-${key}`));
      expect(offButton.UNSAFE_getByType(Button).props.disabled).toBe(true);
      fireEvent.press(offButton.getByRole('button'));
      expect(handlers[handler]).not.toHaveBeenCalled();
      cleanup();

      const on = draw(job(extra as Partial<Order>));
      fireEvent.press(
        within(on.getByTestId(`job-action-${key}`)).getByRole('button'),
      );
      expect(handlers[handler]).toHaveBeenCalledTimes(1);
    },
  );

  it('the split Leave has red words, the others do not', () => {
    const view = draw(
      job({
        status: OrderStatus.courier_arrived_at_pickup_location,
        splitRequest: { status: 'OPEN' } as SplitRequest,
        splitLeaveFromOnPhone: NOW - 1000,
      }),
    );
    const words = within(view.getByTestId('job-action-leave-split')).getByText(
      'Leave',
    );
    const colors = [words.props.style].flat(3).map((s: any) => s?.color);
    expect(colors[colors.length - 1]).toBe(
      require('@app/styles/theme').color.destructive,
    );
  });

  it('the hand back button counts down and goes by itself, and Request removal takes its place in ⋯', () => {
    const view = draw(job({ handBackUntilOnPhone: NOW + 3000 }));
    expect(view.getByText('Hand back · 3 s')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(view.getByText('Hand back · 2 s')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(timedButtons(view)).toEqual([]);
    expect(rows(view)).toContain('request-removal');
  });

  it('Leave appears by itself when the wait is over', () => {
    const view = draw(
      job({
        status: OrderStatus.courier_arrived_at_pickup_location,
        arrivedAtOnPhone: NOW,
        leaveFromOnPhone: NOW + 15 * 60_000,
      }),
    );
    expect(timedButtons(view)).toEqual([]);
    act(() => {
      jest.advanceTimersByTime(15 * 60_000);
    });
    expect(timedButtons(view)).toEqual(['leave-wait']);
  });
});

describe('a job that is over (AC-2, AC-12)', () => {
  it.each([OrderStatus.dropped_off, OrderStatus.canceled])(
    'has no button, no ⋯ and no swipe (%s)',
    status => {
      const view = draw(
        job({
          status,
          handBackUntilOnPhone: NOW + 45_000,
          leaveFromOnPhone: NOW - 1000,
        }),
      );
      expect(view.UNSAFE_queryAllByType(Button)).toHaveLength(0);
      expect(view.queryByTestId('job-actions-button')).toBeNull();
      expect(view.queryByTestId('button-swipe')).toBeNull();
    },
  );
});
