import React from 'react';
import fs from 'fs';
import path from 'path';
import { Dimensions, StyleSheet } from 'react-native';
import {
  render,
  fireEvent,
  act,
  cleanup,
  within,
} from '@testing-library/react-native';
import { Icon } from '@app/components/Icon/Icon';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';
import { OfferAnswers, ACCEPT_HOLD_MS, DECLINE_HOLD_MS } from './OfferAnswers';
import { Order } from '@app/types/types';
import { HoldButton } from '../HoldButton/HoldButton';
import { color, control, space } from '@app/styles/theme';

describe('OfferAnswers (row 135, Clauses 1, 2, 5, 7)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const dummyOrder: Order = {
    id: 'offer-ans-1',
    currencyCode: 'EUR',
    deliveryFee: 500,
  } as unknown as Order;

  describe('Clause 1: Layout, colors, labels, icons, flex and height', () => {
    it('shows Decline on left (red, 100 tall, flex 1) and Accept on right (green, 100 tall, flex 2)', () => {
      const onAccept = jest.fn();
      const onDecline = jest.fn();
      const { getByTestId, UNSAFE_getAllByType } = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={onAccept}
          onDecline={onDecline}
        />,
      );

      // A row with 8 between, as wide as the panel inside its 16 edges (spec 0085, AC-8)
      const answersContainer = getByTestId('offer-answers');
      const rowContainer = answersContainer.props.children;
      const rowStyle = StyleSheet.flatten(rowContainer.props.style);
      expect(rowStyle.flexDirection).toBe('row');
      expect(rowStyle.width).toBeUndefined();
      expect(rowStyle.gap).toBe(space['2']);
      expect(space['2']).toBe(8);
      const footerStyle = StyleSheet.flatten(answersContainer.props.style);
      expect(footerStyle.paddingHorizontal).toBe(16);

      // Two HoldButtons in the row
      const holdButtons = UNSAFE_getAllByType(HoldButton);
      expect(holdButtons).toHaveLength(2);

      // First child is Decline (on the left)
      const declineButton = holdButtons[0];
      const declineProps = declineButton.props;
      expect(declineProps.testID).toBe('offer-decline');
      expect(declineProps.tone).toBe('destructive');
      expect(declineProps.label).toBe(i18n.t('translations:decline'));
      const declineStyle = StyleSheet.flatten(declineProps.style);
      expect(declineStyle.flex).toBe(1);
      expect(declineStyle.height).toBe(control.offer);
      expect(declineStyle.height).toBe(100);

      // Second child is Accept (on the right, about two thirds: flex 2)
      const acceptButton = holdButtons[1];
      const acceptProps = acceptButton.props;
      expect(acceptProps.testID).toBe('offer-accept');
      expect(acceptProps.tone).toBe('success');
      expect(acceptProps.label).toBe('Accept');
      const acceptStyle = StyleSheet.flatten(acceptProps.style);
      expect(acceptStyle.flex).toBe(2);
      expect(acceptStyle.height).toBe(control.offer);
      expect(acceptStyle.height).toBe(100);
    });

    it('has the top line and padding of the pinned footer (spec 0085, AC-8)', () => {
      const { getByTestId } = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={jest.fn()}
          onDecline={jest.fn()}
        />,
      );

      const flatStyle = StyleSheet.flatten(
        getByTestId('offer-answers').props.style,
      );
      expect(flatStyle.borderTopWidth).toBe(1);
      expect(flatStyle.borderTopColor).toBe(color.border);
      expect(flatStyle.paddingTop).toBe(space['3']);
    });
  });

  describe('Clause 2: Hold times are not swapped (Accept = 200 ms, Decline = 1000 ms)', () => {
    it('constants define ACCEPT_HOLD_MS = 200 and DECLINE_HOLD_MS = 1000', () => {
      expect(ACCEPT_HOLD_MS).toBe(200);
      expect(DECLINE_HOLD_MS).toBe(1000);
    });

    it('Accept fires only after 200 ms hold and Decline only after 1000 ms hold', () => {
      const onAccept = jest.fn();
      const onDecline = jest.fn();
      const { getByTestId } = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={onAccept}
          onDecline={onDecline}
        />,
      );

      const acceptBtn = getByTestId('offer-accept');
      const declineBtn = getByTestId('offer-decline');
      // Past the half second in which a touch does nothing (spec 0088, AC-2).
      act(() => {
        jest.advanceTimersByTime(500);
      });

      // 1. Accept button:
      fireEvent(acceptBtn, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(190);
      });
      expect(onAccept).not.toHaveBeenCalled();

      // Complete 200 ms hold
      act(() => {
        jest.advanceTimersByTime(10);
      });
      expect(onAccept).toHaveBeenCalledTimes(1);
      expect(onAccept).toHaveBeenCalledWith(dummyOrder);
      fireEvent(acceptBtn, 'pressOut');

      // 2. Decline button: 200 ms does NOT trigger decline
      fireEvent(declineBtn, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(200);
      });
      expect(onDecline).not.toHaveBeenCalled();

      // 990 ms does not trigger decline
      act(() => {
        jest.advanceTimersByTime(790);
      });
      expect(onDecline).not.toHaveBeenCalled();

      // Complete 1000 ms hold
      act(() => {
        jest.advanceTimersByTime(10);
      });
      expect(onDecline).toHaveBeenCalledTimes(1);
      expect(onDecline).toHaveBeenCalledWith(dummyOrder);
      fireEvent(declineBtn, 'pressOut');
    });

    it('early release cancels hold for both buttons', () => {
      const onAccept = jest.fn();
      const onDecline = jest.fn();
      const { getByTestId } = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={onAccept}
          onDecline={onDecline}
        />,
      );

      const acceptBtn = getByTestId('offer-accept');
      const declineBtn = getByTestId('offer-decline');
      // Past the dead half second, so only the early release stops the answer.
      act(() => {
        jest.advanceTimersByTime(500);
      });

      // Accept early release
      fireEvent(acceptBtn, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(190);
      });
      fireEvent(acceptBtn, 'pressOut');
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(onAccept).not.toHaveBeenCalled();

      // Decline early release
      fireEvent(declineBtn, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(990);
      });
      fireEvent(declineBtn, 'pressOut');
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(onDecline).not.toHaveBeenCalled();
    });
  });

  describe('a touch in the first half second does nothing (spec 0088, AC-2)', () => {
    const drawBoth = () => {
      const onAccept = jest.fn();
      const onDecline = jest.fn();
      const view = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={onAccept}
          onDecline={onDecline}
        />,
      );
      return { view, onAccept, onDecline };
    };
    const wait = (ms: number) =>
      act(() => {
        jest.advanceTimersByTime(ms);
      });

    // A short tap: it starts and ends inside the half second.
    it.each([
      [0, 300],
      [200, 450],
      [450, 499],
    ])(
      'a tap from %i ms to %i ms after the answers appear answers nothing, then or later',
      (from, to) => {
        const { view, onAccept, onDecline } = drawBoth();
        wait(from);
        fireEvent(view.getByTestId('offer-accept'), 'pressIn');
        fireEvent(view.getByTestId('offer-decline'), 'pressIn');
        wait(to - from);
        fireEvent(view.getByTestId('offer-accept'), 'pressOut');
        fireEvent(view.getByTestId('offer-decline'), 'pressOut');
        wait(5000);
        expect(onAccept).not.toHaveBeenCalled();
        expect(onDecline).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['offer-accept', 700],
      ['offer-decline', 1500],
    ])(
      'a finger held on %s from the start answers %i ms after the answers appear',
      (testID, firesAt) => {
        const { view, onAccept, onDecline } = drawBoth();
        const answered = testID === 'offer-accept' ? onAccept : onDecline;
        fireEvent(view.getByTestId(testID), 'pressIn');
        wait(firesAt - 1);
        expect(answered).not.toHaveBeenCalled();
        wait(1);
        expect(answered).toHaveBeenCalledTimes(1);
      },
    );

    it("a screen reader's activate inside the half second answers nothing", () => {
      const { view, onAccept, onDecline } = drawBoth();
      wait(499);
      for (const id of ['offer-accept', 'offer-decline']) {
        fireEvent(view.getByTestId(id), 'accessibilityAction', {
          nativeEvent: { actionName: 'activate' },
        });
      }
      expect(onAccept).not.toHaveBeenCalled();
      expect(onDecline).not.toHaveBeenCalled();
    });

    it('a hold that starts at 500 ms answers, also after an ignored one', () => {
      const { view, onAccept, onDecline } = drawBoth();
      const accept = view.getByTestId('offer-accept');
      fireEvent(accept, 'pressIn');
      wait(100);
      fireEvent(accept, 'pressOut');
      wait(400);
      fireEvent(accept, 'pressIn');
      wait(ACCEPT_HOLD_MS);
      expect(onAccept).toHaveBeenCalledTimes(1);
      fireEvent(view.getByTestId('offer-decline'), 'pressIn');
      wait(DECLINE_HOLD_MS);
      expect(onDecline).toHaveBeenCalledTimes(1);
    });
  });

  describe('Clause 5: Screen reader accessibility and activate action', () => {
    it('sets proper accessibilityLabel and accessibilityHint on both buttons', () => {
      const { getByTestId } = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={jest.fn()}
          onDecline={jest.fn()}
        />,
      );

      const declineBtn = getByTestId('offer-decline');
      expect(declineBtn.props.accessibilityLabel).toBe(
        i18n.t('translations:decline'),
      );
      expect(declineBtn.props.accessibilityHint).toBe(
        i18n.t('translations:decline_hold_hint'),
      );

      const acceptBtn = getByTestId('offer-accept');
      expect(acceptBtn.props.accessibilityLabel).toBe('Accept');
      expect(acceptBtn.props.accessibilityHint).toBe('Hold to take this order');
    });

    it('screen reader "activate" action needs no hold for Decline and Accept', () => {
      const onAccept = jest.fn();
      const onDecline = jest.fn();
      const { getByTestId } = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={onAccept}
          onDecline={onDecline}
        />,
      );

      const declineBtn = getByTestId('offer-decline');
      const acceptBtn = getByTestId('offer-accept');

      // Past the answers' dead half second (spec 0088, AC-2).
      act(() => {
        jest.advanceTimersByTime(500);
      });

      // TalkBack double tap on Decline
      fireEvent(declineBtn, 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      });
      expect(onDecline).toHaveBeenCalledTimes(1);
      expect(onDecline).toHaveBeenCalledWith(dummyOrder);

      // TalkBack double tap on Accept
      fireEvent(acceptBtn, 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      });
      expect(onAccept).toHaveBeenCalledTimes(1);
      expect(onAccept).toHaveBeenCalledWith(dummyOrder);
    });
  });

  describe('Clause 7: Old ButtonOrder and removed strings are gone', () => {
    it('ButtonOrder file has been deleted', () => {
      const buttonOrderPath = path.resolve(
        __dirname,
        '../ButtonOrder/ButtonOrder.tsx',
      );
      expect(fs.existsSync(buttonOrderPath)).toBe(false);
    });

    it('deleted swipe and instant strings are gone from en and el translations', () => {
      const removedKeys = [
        'accept_now',
        'decline_now',
        'slide_to_accept',
        'stack_offer_slide',
        'add_on_offer_slide',
        // Spec 0085: the failed answer is said on the card now.
        'accept_failed_title',
        'decline_failed_title',
        'offer_alert_time_left',
      ];

      for (const key of removedKeys) {
        expect((en as any)[key]).toBeUndefined();
        expect((el as any)[key]).toBeUndefined();
      }
    });

    it('new hold hint strings are present in both en and el translations', () => {
      const newKeys = [
        'accept_hold_hint',
        'decline_hold_hint',
        'stack_offer_hold_hint',
        'add_on_offer_hold_hint',
        'offer_ends_in_seconds',
        'offer_ends_in_minutes',
        'accept_hold_word',
        'offer_answer_not_sent',
        'offer_answer_hold_again',
        'offer_answer_not_accepted',
        'offer_auto_accept_failed',
        'offer_auto_accept_by_hand',
        'offer_alert_new',
      ];

      for (const key of newKeys) {
        expect(typeof (en as any)[key]).toBe('string');
        expect((en as any)[key].trim().length).toBeGreaterThan(0);
        expect(typeof (el as any)[key]).toBe('string');
        expect((el as any)[key].trim().length).toBeGreaterThan(0);
      }
    });
  });

  describe('spec 0085, AC-8: "Hold", letter size, and a plain tap', () => {
    const initialWindow = Dimensions.get('window');
    const initialScreen = Dimensions.get('screen');

    const setFontScale = (fontScale: number) => {
      const next = { width: 360, height: 640, scale: 2, fontScale };
      act(() => {
        Dimensions.set({ window: next, screen: next });
      });
    };

    afterEach(async () => {
      cleanup();
      act(() => {
        Dimensions.set({ window: initialWindow, screen: initialScreen });
      });
      await i18n.changeLanguage('en');
    });

    const draw = () => {
      const onAccept = jest.fn();
      const onDecline = jest.fn();
      const screen = render(
        <OfferAnswers
          order={dummyOrder}
          acceptLabel="Accept"
          acceptHint="Hold to take this order"
          onAccept={onAccept}
          onDecline={onDecline}
        />,
      );
      return { screen, onAccept, onDecline };
    };

    it('says "Hold" under Accept only', () => {
      setFontScale(1);
      const { screen } = draw();

      expect(screen.getAllByText('Hold')).toHaveLength(1);
      expect(
        within(screen.getByTestId('offer-accept')).getByText('Hold'),
      ).toBeTruthy();
    });

    it('says it in Greek', async () => {
      setFontScale(1);
      await i18n.changeLanguage('el');

      expect(draw().screen.getByText('Κρατήστε')).toBeTruthy();
    });

    it('keeps the icons and "Hold" at a letter size of 1.3', () => {
      setFontScale(1.3);
      const { screen } = draw();

      expect(screen.UNSAFE_queryAllByType(Icon)).toHaveLength(2);
      expect(screen.getByText('Hold')).toBeTruthy();
    });

    it('leaves out the icons and "Hold" past 1.3, keeping the words, live', () => {
      setFontScale(1);
      const { screen } = draw();

      setFontScale(1.31);

      expect(screen.UNSAFE_queryAllByType(Icon)).toHaveLength(0);
      expect(screen.queryByText('Hold')).toBeNull();
      expect(screen.getByText('Accept')).toBeTruthy();
      expect(screen.getByText(i18n.t('translations:decline'))).toBeTruthy();
    });

    it('does nothing on a tap', () => {
      const { screen, onAccept, onDecline } = draw();
      act(() => {
        jest.advanceTimersByTime(500);
      });

      for (const id of ['offer-accept', 'offer-decline']) {
        const button = screen.getByTestId(id);
        fireEvent(button, 'pressIn');
        fireEvent(button, 'pressOut');
        fireEvent.press(button);
      }
      act(() => {
        jest.advanceTimersByTime(5000);
      });

      expect(onAccept).not.toHaveBeenCalled();
      expect(onDecline).not.toHaveBeenCalled();
    });
  });
});
