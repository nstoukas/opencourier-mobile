import React from 'react';
import { Text } from 'react-native';
import { render, act, fireEvent, cleanup } from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { OrderStatus } from '@app/types/enums';
import { Order, SplitRequest } from '@app/types/types';
import ButtonSwipe from '@app/components/ButtonSwipe/ButtonSwipe';
import { BagIcon } from 'phosphor-react-native/src/icons/Bag';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { JobFooter } from './JobFooter';

const mockImHere = jest.fn();
const mockPickedUp = jest.fn();
const mockDelivered = jest.fn();

jest.mock('@app/hooks/useOrder', () => () => ({
  imHere: (...args: any[]) => mockImHere(...args),
  pickedUp: (...args: any[]) => mockPickedUp(...args),
  delivered: (...args: any[]) => mockDelivered(...args),
}));

describe('JobFooter (spec 0021, AC-3, AC-5, AC-9, AC-12)', () => {
  const baseOrder: Order = {
    id: 'del-footer-1',
    status: OrderStatus.dispatched,
    pickupBusinessName: 'Acropolis Grill',
  } as unknown as Order;

  beforeEach(() => {
    jest.clearAllMocks();
    mockImHere.mockResolvedValue(true);
    mockPickedUp.mockResolvedValue(true);
    mockDelivered.mockResolvedValue(true);
  });

  const footer = (order: Order, extra: Record<string, unknown> = {}) => (
    <JobFooter order={order} onReportIssue={jest.fn()} {...extra} />
  );
  const doubleTap = (view: ReturnType<typeof render>) =>
    fireEvent(view.getByTestId('button-swipe'), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });

  it('renders footer container with testID job-footer', () => {
    const { getByTestId } = render(
      <JobFooter order={baseOrder} onReportIssue={jest.fn()} />,
    );
    expect(getByTestId('job-footer')).toBeTruthy();
  });

  describe('Swipe actions: Picked up and Delivered (AC-5, AC-9)', () => {
    it('at pickup stage renders swipe with Picked up title and swiping calls pickedUp', async () => {
      const { UNSAFE_getByType } = render(
        <JobFooter
          order={{ ...baseOrder, status: OrderStatus.dispatched }}
          onReportIssue={jest.fn()}
        />,
      );

      const swipe = UNSAFE_getByType(ButtonSwipe);
      expect(swipe.props.title).toBe(i18n.t('translations:swipe_picked_up'));

      await act(async () => {
        swipe.props.onSwiped(true);
      });

      expect(mockPickedUp).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'del-footer-1' }),
      );
    });

    it('at dropoff stage renders swipe with Delivered title and swiping calls delivered', async () => {
      const { UNSAFE_getByType } = render(
        <JobFooter
          order={{ ...baseOrder, status: OrderStatus.picked_up }}
          onReportIssue={jest.fn()}
        />,
      );

      const swipe = UNSAFE_getByType(ButtonSwipe);
      expect(swipe.props.title).toBe(i18n.t('translations:swipe_delivered'));

      await act(async () => {
        swipe.props.onSwiped(true);
      });

      expect(mockDelivered).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'del-footer-1' }),
      );
    });

    it('disables swipe while leavingWait is true and enables when false or omitted', () => {
      // 1. leavingWait is true -> swipe is disabled
      const { UNSAFE_getByType, rerender } = render(
        <JobFooter
          order={{ ...baseOrder, status: OrderStatus.dispatched }}
          leavingWait={true}
          onReportIssue={jest.fn()}
        />,
      );

      const swipeDisabled = UNSAFE_getByType(ButtonSwipe);
      expect(swipeDisabled.props.enabled).toBe(false);

      // 2. leavingWait is false -> swipe is enabled
      rerender(
        <JobFooter
          order={{ ...baseOrder, status: OrderStatus.dispatched }}
          leavingWait={false}
          onReportIssue={jest.fn()}
        />,
      );
      const swipeEnabled = UNSAFE_getByType(ButtonSwipe);
      expect(swipeEnabled.props.enabled).toBe(true);

      // 3. leavingWait is omitted -> swipe defaults to enabled
      rerender(
        <JobFooter
          order={{ ...baseOrder, status: OrderStatus.dispatched }}
          onReportIssue={jest.fn()}
        />,
      );
      const swipeDefault = UNSAFE_getByType(ButtonSwipe);
      expect(swipeDefault.props.enabled).toBe(true);
    });
  });

  describe('When job is over (row 72, AC-9)', () => {
    it.each([OrderStatus.dropped_off, OrderStatus.canceled])(
      'hides the swipe when status is %s',
      status => {
        const { UNSAFE_queryByType, getByTestId } = render(
          <JobFooter
            order={{ ...baseOrder, status }}
            onReportIssue={jest.fn()}
          />,
        );

        expect(getByTestId('job-footer')).toBeTruthy();
        expect(UNSAFE_queryByType(ButtonSwipe)).toBeNull();
      },
    );
  });

  describe('Waiting to send indicator', () => {
    it('shows waiting to send message when order.waitingToSend is true', () => {
      const { getByText } = render(
        <JobFooter
          order={{ ...baseOrder, waitingToSend: true }}
          onReportIssue={jest.fn()}
        />,
      );

      expect(getByText(i18n.t('translations:waiting_to_send'))).toBeTruthy();
    });

    it('shows delivered waiting to send when dropped_off and waitingToSend is true', () => {
      const { getByText } = render(
        <JobFooter
          order={{
            ...baseOrder,
            status: OrderStatus.dropped_off,
            waitingToSend: true,
          }}
          onReportIssue={jest.fn()}
        />,
      );

      expect(
        getByText(i18n.t('translations:delivered_waiting_to_send')),
      ).toBeTruthy();
    });
  });

  describe('the swipe is there in every state of a held job (spec 0086, AC-2)', () => {
    it.each([
      [OrderStatus.accepted, 'swipe_picked_up'],
      [OrderStatus.dispatched, 'swipe_picked_up'],
      [OrderStatus.courier_arrived_at_pickup_location, 'swipe_picked_up'],
      [OrderStatus.picked_up, 'swipe_delivered'],
      [OrderStatus.on_the_way, 'swipe_delivered'],
      [OrderStatus.courier_arrived_at_dropoff_location, 'swipe_delivered'],
    ])('%s: on, with its word and its icon on the knob', (status, key) => {
      const view = render(footer({ ...baseOrder, status }));
      const swipe = view.UNSAFE_getByType(ButtonSwipe);
      expect(swipe.props.title).toBe(i18n.t(`translations:${key}`));
      expect(swipe.props.enabled).toBe(true);
      expect(swipe.props.icon).toBe(
        key === 'swipe_picked_up' ? BagIcon : CheckIcon,
      );
    });

    it('is off while a split request is open, and on again once it is answered', () => {
      const atRestaurant = (status: SplitRequest['status']) => ({
        ...baseOrder,
        status: OrderStatus.courier_arrived_at_pickup_location,
        splitRequest: { status } as SplitRequest,
      });
      const view = render(footer(atRestaurant('OPEN')));
      expect(view.UNSAFE_getByType(ButtonSwipe).props.enabled).toBe(false);
      for (const status of ['REFUSED', 'CONFIRMED'] as const) {
        view.rerender(footer(atRestaurant(status)));
        expect(view.UNSAFE_getByType(ButtonSwipe).props.enabled).toBe(true);
      }
    });

    it('an open removal request changes nothing about it', () => {
      const view = render(
        footer({
          ...baseOrder,
          removalRequest: { status: 'OPEN' },
        } as unknown as Order),
      );
      expect(view.UNSAFE_getByType(ButtonSwipe).props.enabled).toBe(true);
    });
  });

  describe('a screen reader (spec 0086, AC-3)', () => {
    it('hears a button with the word, and two double taps queue the step once', async () => {
      let finish!: (value: boolean) => void;
      mockDelivered.mockReturnValue(
        new Promise<boolean>(resolve => {
          finish = resolve;
        }),
      );
      const view = render(
        footer({ ...baseOrder, status: OrderStatus.picked_up }),
      );
      const swipe = view.getByTestId('button-swipe');
      expect(swipe.props.accessibilityRole).toBe('button');
      expect(swipe.props.accessibilityLabel).toBe('Delivered');
      expect(swipe.props.accessibilityActions).toEqual([{ name: 'activate' }]);

      doubleTap(view);
      doubleTap(view);
      expect(mockDelivered).toHaveBeenCalledTimes(1);

      await act(async () => {
        finish(true);
      });
      // Once the first is queued, a later double tap is a new try.
      doubleTap(view);
      expect(mockDelivered).toHaveBeenCalledTimes(2);
      await act(async () => {
        finish(true);
      });
    });

    it('off: says so and does nothing', () => {
      const view = render(footer(baseOrder, { leavingWait: true }));
      expect(
        view.getByTestId('button-swipe').props.accessibilityState.disabled,
      ).toBe(true);
      doubleTap(view);
      expect(mockPickedUp).not.toHaveBeenCalled();
    });
  });

  // Spec 0086 (AC-10): the footer holds "waiting to send", the timed buttons and the swipe, nothing else.
  describe('what the footer draws', () => {
    const NOW = 1_800_000_000_000;

    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(NOW);
    });

    afterEach(() => {
      cleanup();
      jest.useRealTimers();
    });

    it('with no timed action and nothing waiting, the only words are the swipe’s', () => {
      for (const status of [
        OrderStatus.dispatched,
        OrderStatus.courier_arrived_at_pickup_location,
        OrderStatus.picked_up,
        OrderStatus.courier_arrived_at_dropoff_location,
      ]) {
        const view = render(
          footer(
            {
              ...baseOrder,
              status,
              arrivedAtOnPhone: NOW - 60_000,
              removalRequest: { status: 'OPEN' },
            } as unknown as Order,
            {
              onCallDispatch: jest.fn(),
              onOpenChat: jest.fn(),
              chatUnseen: true,
              onRequestRemoval: jest.fn(),
              onWithdrawRemoval: jest.fn(),
              onRequestSplit: jest.fn(),
              onHandBack: jest.fn(),
              onLeaveWait: jest.fn(),
              onLeaveSplit: jest.fn(),
            },
          ),
        );
        const words = view
          .UNSAFE_getAllByType(Text)
          .map(text => text.props.children);
        expect(words).toEqual([view.UNSAFE_getByType(ButtonSwipe).props.title]);
        view.unmount();
      }
    });
  });
});
