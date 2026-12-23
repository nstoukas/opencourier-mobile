import React from 'react';
import { Modal, StyleSheet } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';
import { OrderStatus } from '@app/types/enums';
import { Order, SplitRequest } from '@app/types/types';
import {
  JobActionProps,
  useJobActionRows,
} from '@app/components/JobFooter/useJobActions';
import { JobActionsButton } from './JobActionsButton';

const mockImHere = jest.fn();

jest.mock('@app/hooks/useOrder', () => () => ({
  imHere: (...args: any[]) => mockImHere(...args),
  pickedUp: jest.fn().mockResolvedValue(true),
  delivered: jest.fn().mockResolvedValue(true),
}));

// The ⋯ button as the panel draws it: the rows come from the job's own hook.
const JobMore = (props: JobActionProps) => (
  <JobActionsButton
    actions={useJobActionRows({ ...props, navigateShown: true })}
  />
);

// Row 138 and spec 0086 (AC-13): one ⋯ button opens a sheet with one row per action; a red dot
// on the ⋯ says only that a chat message is unread. Timed actions are not in here (AC-10).
describe('JobActionsButton (row 138, spec 0086)', () => {
  // The phone's clock in these tests.
  const NOW = 1_800_000_000_000;

  const job = (overrides: Partial<Order> = {}): Order =>
    ({
      id: 'del-button-1',
      status: OrderStatus.dispatched,
      pickupBusinessName: 'Acropolis Grill',
      removalRequest: null,
      splitRequest: null,
      ...overrides,
    } as unknown as Order);

  const draw = (order: Order, props: Partial<JobActionProps> = {}) =>
    render(<JobMore order={order} onReportIssue={jest.fn()} {...props} />);

  type View = ReturnType<typeof draw>;

  const openSheet = (view: View) =>
    fireEvent.press(view.getByTestId('job-actions-button'));

  // The keys of the buttons in the sheet, top to bottom ("here", "chat", …).
  const keysInSheet = (view: View): string[] =>
    within(view.getByTestId('job-actions-sheet'))
      .getAllByTestId(/^job-action-[a-z-]+$/)
      .map(row => String(row.props.testID).replace('job-action-', ''))
      .filter(key => !key.endsWith('-dot'));

  // Taps a row of the sheet.
  const choose = (view: View, key: string) =>
    fireEvent.press(view.getByTestId(`job-action-${key}`));

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    mockImHere.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('the ⋯ button', () => {
    it('is drawn when the job has actions, with the sheet closed', () => {
      const view = draw(job());
      expect(view.getByTestId('job-actions-button')).toBeTruthy();
      expect(view.queryByTestId('job-actions-sheet')).toBeNull();
      // No action is on the card itself: they are all behind the button.
      expect(view.queryByTestId(/^job-action-/)).toBeNull();
      expect(view.queryByText(i18n.t('translations:report_issue'))).toBeNull();
    });

    it.each([OrderStatus.dropped_off, OrderStatus.canceled])(
      'is not drawn at all when there are no actions (%s)',
      status => {
        const view = draw(job({ status }), {
          onCallDispatch: jest.fn(),
          onOpenChat: jest.fn(),
          chatUnseen: false,
        });
        expect(view.queryByTestId('job-actions-button')).toBeNull();
        expect(view.queryByTestId('job-actions-sheet')).toBeNull();
        expect(view.toJSON()).toBeNull();
      },
    );

    it('a screen reader hears a button named "Job actions"', () => {
      const view = draw(job());
      const button = view.getByTestId('job-actions-button');
      expect(button.props.accessibilityRole).toBe('button');
      expect(button.props.accessibilityLabel).toBe('Job actions');
      expect(
        view.getByLabelText(i18n.t('translations:job_actions_button')),
      ).toBeTruthy();
    });

    // Spec 0082 (AC-7, row 306): round outline button has a 2 px edge in the input colour (#8f8d88).
    it('renders the actions button with a 2 px input (#8f8d88) edge', () => {
      const view = draw(job());
      const flatStyle = StyleSheet.flatten(
        view.getByTestId('job-actions-button').props.style,
      );
      expect(flatStyle.borderWidth).toBe(2);
      expect(flatStyle.borderColor).toBe('#8f8d88');
    });

    it('with the dot for an unread chat only, a screen reader hears that a message is unread', () => {
      const view = draw(job(), { onOpenChat: jest.fn(), chatUnseen: true });
      expect(view.getByTestId('job-actions-button-dot')).toBeTruthy();
      const button = view.getByTestId('job-actions-button');
      expect(button.props.accessibilityRole).toBe('button');
      expect(button.props.accessibilityLabel).toBe(
        'Job actions, a message is unread',
      );
      expect(button.props.accessibilityLabel).toBe(
        i18n.t('translations:job_actions_button_unread'),
      );
    });

    it('both languages have the three keys, each with its own words', () => {
      const keys = [
        'job_actions_button',
        'job_actions_button_unread',
        'job_actions_title',
      ] as const;
      for (const key of keys) {
        expect(en[key].trim()).not.toBe('');
        // Greek words, not the English ones copied over.
        expect(el[key]).toMatch(/[Ͱ-Ͽ]/);
      }
      for (const words of [en, el]) {
        expect(
          words.job_actions_button_unread.startsWith(words.job_actions_button),
        ).toBe(true);
        expect(words.job_actions_button_unread).not.toBe(
          words.job_actions_button,
        );
      }
    });

    it('the words for a timed action on the button are gone from both languages (spec 0086)', () => {
      for (const words of [en, el]) {
        expect(Object.keys(words)).not.toContain('job_actions_button_timed');
        expect(Object.keys(words)).not.toContain(
          'job_actions_button_attention',
        );
      }
    });
  });

  describe('the dot on the ⋯ button', () => {
    // Spec 0086 (AC-13): the timed actions have buttons of their own now, so no dot for them.
    it.each([
      [
        'the hand back',
        { handBackUntilOnPhone: NOW + 45_000 },
        { onHandBack: jest.fn() },
      ],
      [
        'leaving a late restaurant',
        {
          status: OrderStatus.courier_arrived_at_pickup_location,
          leaveFromOnPhone: NOW - 1000,
        },
        { onLeaveWait: jest.fn() },
      ],
      [
        'leaving an unsplit order',
        {
          status: OrderStatus.courier_arrived_at_pickup_location,
          splitRequest: { status: 'OPEN' } as SplitRequest,
          splitLeaveFromOnPhone: NOW - 1000,
        },
        { onLeaveSplit: jest.fn() },
      ],
    ] as const)(
      'does not show for %s, which is not in the sheet either',
      (_name, overrides, props) => {
        const view = draw(job(overrides as Partial<Order>), props);
        expect(view.queryByTestId('job-actions-button-dot')).toBeNull();
        openSheet(view);
        for (const key of keysInSheet(view)) {
          expect(['hand-back', 'leave-wait', 'leave-split']).not.toContain(key);
        }
      },
    );

    it('shows while the chat is unread, and not once it is read', () => {
      const unread = draw(job(), { onOpenChat: jest.fn(), chatUnseen: true });
      expect(unread.getByTestId('job-actions-button-dot')).toBeTruthy();
      unread.unmount();

      const read = draw(job(), { onOpenChat: jest.fn(), chatUnseen: false });
      expect(read.queryByTestId('job-actions-button-dot')).toBeNull();
    });

    it('does not show for the everyday actions, at any step', () => {
      for (const status of [
        OrderStatus.accepted,
        OrderStatus.dispatched,
        OrderStatus.courier_arrived_at_pickup_location,
        OrderStatus.picked_up,
        OrderStatus.on_the_way,
        OrderStatus.courier_arrived_at_dropoff_location,
      ]) {
        const view = draw(job({ status }), {
          onReportProduct: jest.fn(),
          onCallDispatch: jest.fn(),
          onHandBack: jest.fn(),
          onLeaveWait: jest.fn(),
          onRequestRemoval: jest.fn(),
          onWithdrawRemoval: jest.fn(),
          onRequestSplit: jest.fn(),
          onLeaveSplit: jest.fn(),
          onOpenChat: jest.fn(),
        });
        expect(view.getByTestId('job-actions-button')).toBeTruthy();
        expect(view.queryByTestId('job-actions-button-dot')).toBeNull();
        view.unmount();
      }
    });
  });

  describe('the sheet', () => {
    const everything = () => ({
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
    });

    it('opens on a tap, titled "Actions"', () => {
      const view = draw(job());
      openSheet(view);

      const sheet = view.getByTestId('job-actions-sheet');
      expect(
        within(sheet).getByText(i18n.t('translations:job_actions_title')),
      ).toBeTruthy();
      expect(en.job_actions_title).toBe('Actions');
    });

    it('lists exactly the actions of the step, as buttons with their words', () => {
      const view = draw(job({ handBackUntilOnPhone: NOW + 49_000 }), {
        ...everything(),
      });
      openSheet(view);

      expect(keysInSheet(view)).toEqual(['here', 'dispatch', 'chat', 'report']);
      const sheet = within(view.getByTestId('job-actions-sheet'));
      expect(sheet.getByText("I'm here")).toBeTruthy();
      expect(sheet.queryByText(/Hand back/)).toBeNull();
      expect(sheet.getByText('Call dispatch')).toBeTruthy();
      expect(sheet.getByText('Chat')).toBeTruthy();
      expect(sheet.getByText('Report Issue')).toBeTruthy();
    });

    it('at the customer there is no Έφτασα in it', () => {
      for (const status of [
        OrderStatus.picked_up,
        OrderStatus.courier_arrived_at_dropoff_location,
      ]) {
        const view = draw(job({ status }), everything());
        openSheet(view);

        expect(keysInSheet(view)).not.toContain('here');
        expect(view.queryByText(i18n.t('translations:im_here'))).toBeNull();
        view.unmount();
      }
    });

    // The pressable inside a sheet row: the thing a screen reader lands on.
    const pressableOf = (view: View, key: string) =>
      view.getByTestId(`job-action-${key}`);

    it('the chat button carries the unread dot only while the chat is unread', () => {
      const unread = draw(job(), { onOpenChat: jest.fn(), chatUnseen: true });
      openSheet(unread);
      expect(unread.getByTestId('job-action-chat-dot')).toBeTruthy();
      unread.unmount();

      const read = draw(job(), { onOpenChat: jest.fn(), chatUnseen: false });
      openSheet(read);
      expect(read.getByTestId('job-action-chat')).toBeTruthy();
      expect(read.queryByTestId('job-action-chat-dot')).toBeNull();
    });

    // Row 138 review: "unread" is part of the chat button's own name, not a separate thing
    // a screen reader may or may not land on.
    it('while the chat is unread, a screen reader hears "Chat. New message" on the chat button itself', () => {
      const onOpenChat = jest.fn();
      const order = job();
      const view = draw(order, { onOpenChat, chatUnseen: true });
      openSheet(view);

      const chat = pressableOf(view, 'chat');
      expect(chat.props.accessibilityRole).toBe('button');
      expect(chat.props.accessibilityLabel).toBe('Chat. New message');
      expect(chat.props.accessibilityLabel).toBe(
        `${i18n.t('translations:chat')}. ${i18n.t('translations:chat_unread')}`,
      );
      // The dot is only a mark: the unread words are said once, by the button.
      expect(
        view.getByTestId('job-action-chat-dot').props.accessibilityLabel,
      ).toBeUndefined();
      expect(
        view.queryAllByLabelText(i18n.t('translations:chat_unread')),
      ).toHaveLength(0);
      // It is also the row's second line (AC-13).
      expect(view.getByText(i18n.t('translations:chat_unread'))).toBeTruthy();

      // The thing with that name is the thing that opens the chat.
      fireEvent.press(view.getByLabelText('Chat. New message'));
      expect(onOpenChat).toHaveBeenCalledTimes(1);
      expect(onOpenChat).toHaveBeenCalledWith(order);
    });

    it('with the chat read, the chat button is named by its word alone', () => {
      const view = draw(job(), { onOpenChat: jest.fn(), chatUnseen: false });
      openSheet(view);

      const chat = pressableOf(view, 'chat');
      expect(chat.props.accessibilityRole).toBe('button');
      expect(chat.props.accessibilityLabel).toBe('Chat');
      expect(view.queryByLabelText(/New message/)).toBeNull();
      expect(view.getByRole('button', { name: 'Chat' })).toBeTruthy();
    });

    it('every choice in the sheet is a button named by its own words, the unread chat included', () => {
      const view = draw(job({ handBackUntilOnPhone: NOW + 49_000 }), {
        ...everything(),
        chatUnseen: true,
      });
      openSheet(view);

      const keys = keysInSheet(view);
      expect(keys).toEqual(['here', 'dispatch', 'chat', 'report']);
      for (const key of keys) {
        expect(pressableOf(view, key).props.accessibilityRole).toBe('button');
      }
      for (const name of [
        "I'm here. If it was not noted by itself",
        'Call dispatch',
        'Chat. New message',
        'Report Issue',
      ]) {
        expect(view.getByRole('button', { name })).toBeTruthy();
      }
    });

    it('every row is at least 56 high to touch (AC-13)', () => {
      const view = draw(job(), everything());
      openSheet(view);
      for (const key of keysInSheet(view)) {
        const style = StyleSheet.flatten(pressableOf(view, key).props.style);
        expect(style.minHeight).toBeGreaterThanOrEqual(56);
      }
    });

    it.each([
      ['dispatch', 'onCallDispatch', OrderStatus.dispatched, false],
      ['chat', 'onOpenChat', OrderStatus.dispatched, true],
      ['request-removal', 'onRequestRemoval', OrderStatus.picked_up, true],
      [
        'request-split',
        'onRequestSplit',
        OrderStatus.courier_arrived_at_pickup_location,
        true,
      ],
      [
        'report-product',
        'onReportProduct',
        OrderStatus.courier_arrived_at_dropoff_location,
        true,
      ],
      ['report', 'onReportIssue', OrderStatus.on_the_way, true],
    ] as const)(
      'choosing %s runs %s once and closes the sheet',
      (key, handler, status, withOrder) => {
        const handlers = everything();
        const order = job({
          status,
          handBackUntilOnPhone: NOW - 60_000,
          leaveFromOnPhone: NOW - 1000,
        });
        const view = draw(order, handlers);
        openSheet(view);

        choose(view, key);

        expect(handlers[handler]).toHaveBeenCalledTimes(1);
        if (withOrder) {
          expect(handlers[handler]).toHaveBeenCalledWith(order);
        }
        // Only the chosen action ran.
        for (const [name, other] of Object.entries(handlers)) {
          if (name !== handler) {
            expect(other).not.toHaveBeenCalled();
          }
        }
        expect(view.queryByTestId('job-actions-sheet')).toBeNull();
        // The button is still there to open it again.
        expect(view.getByTestId('job-actions-button')).toBeTruthy();
      },
    );

    it('choosing Έφτασα records the arrival for this order and closes the sheet', () => {
      const order = job();
      const view = draw(order);
      openSheet(view);

      choose(view, 'here');

      expect(mockImHere).toHaveBeenCalledTimes(1);
      expect(mockImHere).toHaveBeenCalledWith(order);
      expect(view.queryByTestId('job-actions-sheet')).toBeNull();
    });

    it('choosing Withdraw takes back the open request and closes the sheet', () => {
      const handlers = everything();
      const order = job({
        removalRequest: { id: 'req-1', status: 'OPEN' },
      } as Partial<Order>);
      const view = draw(order, handlers);
      openSheet(view);
      expect(keysInSheet(view)).not.toContain('request-removal');

      choose(view, 'withdraw-removal');

      expect(handlers.onWithdrawRemoval).toHaveBeenCalledTimes(1);
      expect(handlers.onWithdrawRemoval).toHaveBeenCalledWith(order);
      expect(handlers.onRequestRemoval).not.toHaveBeenCalled();
      expect(view.queryByTestId('job-actions-sheet')).toBeNull();
    });

    it('closes on Android’s Back without running anything', () => {
      const handlers = everything();
      const view = draw(job(), handlers);
      openSheet(view);

      act(() => {
        // Android's Back reaches a Modal as onRequestClose.
        view.UNSAFE_getByType(Modal).props.onRequestClose();
      });

      expect(view.queryByTestId('job-actions-sheet')).toBeNull();
      for (const handler of Object.values(handlers)) {
        expect(handler).not.toHaveBeenCalled();
      }
      expect(mockImHere).not.toHaveBeenCalled();
    });

    it('closes on the ✕ and on a tap outside, without running anything', () => {
      const handlers = everything();
      const view = draw(job(), handlers);

      // Two things are named "Close": the dimmed area behind the sheet, then the ✕.
      for (const index of [0, 1]) {
        openSheet(view);
        const closers = view.getAllByLabelText(i18n.t('translations:close'));
        expect(closers).toHaveLength(2);
        fireEvent.press(closers[index]);
        expect(view.queryByTestId('job-actions-sheet')).toBeNull();
      }

      for (const handler of Object.values(handlers)) {
        expect(handler).not.toHaveBeenCalled();
      }
    });

    it('opens again after a choice, with the same list', () => {
      const view = draw(job(), everything());
      openSheet(view);
      const first = keysInSheet(view);
      choose(view, 'chat');
      expect(view.queryByTestId('job-actions-sheet')).toBeNull();

      openSheet(view);
      expect(keysInSheet(view)).toEqual(first);
    });

    // Row 138 review: the job can end under an open sheet. If its actions come back for the
    // same card (the server refused the step), the sheet must wait for a tap.
    describe('when the actions run out under an open sheet', () => {
      // The same mounted button, drawn again for the job as it is now.
      const drawAgain = (
        view: View,
        order: Order,
        handlers: ReturnType<typeof everything>,
      ) => view.rerender(<JobMore order={order} {...handlers} />);

      it.each([OrderStatus.dropped_off, OrderStatus.canceled])(
        'it goes with the button (%s), and does not open by itself when the actions return',
        status => {
          const handlers = everything();
          const view = draw(job(), handlers);
          openSheet(view);
          expect(view.getByTestId('job-actions-sheet')).toBeTruthy();

          drawAgain(view, job({ status }), handlers);
          expect(view.queryByTestId('job-actions-button')).toBeNull();
          expect(view.queryByTestId('job-actions-sheet')).toBeNull();

          drawAgain(view, job({ status: OrderStatus.on_the_way }), handlers);
          expect(view.getByTestId('job-actions-button')).toBeTruthy();
          expect(view.queryByTestId('job-actions-sheet')).toBeNull();
          expect(view.queryByTestId(/^job-action-[a-z-]+$/)).toBeNull();

          // A tap still opens it, with the returned step's actions.
          openSheet(view);
          expect(keysInSheet(view)).toEqual([
            'dispatch',
            'chat',
            'request-removal',
            'report',
          ]);
          for (const handler of Object.values(handlers)) {
            expect(handler).not.toHaveBeenCalled();
          }
        },
      );

      it('a sheet that was closed stays closed through the same round trip', () => {
        const handlers = everything();
        const view = draw(job(), handlers);

        drawAgain(view, job({ status: OrderStatus.dropped_off }), handlers);
        drawAgain(view, job(), handlers);

        expect(view.getByTestId('job-actions-button')).toBeTruthy();
        expect(view.queryByTestId('job-actions-sheet')).toBeNull();
      });

      it('a change of step that keeps some actions leaves the open sheet open', () => {
        const handlers = everything();
        const view = draw(job(), handlers);
        openSheet(view);

        drawAgain(view, job({ status: OrderStatus.picked_up }), handlers);

        expect(view.getByTestId('job-actions-sheet')).toBeTruthy();
        expect(keysInSheet(view)).not.toContain('here');
        expect(keysInSheet(view)).toContain('report');
      });
    });
  });
});
