import React from 'react';
import { Animated, StyleSheet, Text, Vibration } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { HoldButton } from './HoldButton';
import { color, radius } from '@app/styles/theme';

describe('HoldButton (row 135, Clauses 2, 3, 4, 5)', () => {
  let vibrateSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    vibrateSpy = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.useRealTimers();
    vibrateSpy.mockRestore();
  });

  describe('Hold timing and completion (Clause 2, 3)', () => {
    it('fires onHeld and buzzes once (40 ms) after full 200 ms hold, never before', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={200}
          onHeld={onHeld}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept"
          accessibilityHint="Hold to accept"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');

      fireEvent(button, 'pressIn');

      // Advance to 199 ms -> not called yet, no vibration
      act(() => {
        jest.advanceTimersByTime(199);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();

      // Advance 1 ms to reach 200 ms -> called once, buzzed 40 ms
      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(onHeld).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledWith(40);

      // Keeping finger down longer does not fire again
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(onHeld).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledTimes(1);
    });

    it('fires onHeld and buzzes once (40 ms) after full 1000 ms hold, never before', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={1000}
          onHeld={onHeld}
          icon={XIcon}
          label="Decline"
          tone="destructive"
          accessibilityLabel="Decline"
          accessibilityHint="Hold for 1 second to decline"
          testID="hold-decline"
        />,
      );
      const button = getByTestId('hold-decline');

      fireEvent(button, 'pressIn');

      // Advance to 999 ms -> not called yet, no vibration
      act(() => {
        jest.advanceTimersByTime(999);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();

      // Advance 1 ms to reach 1000 ms -> called once, buzzed 40 ms
      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(onHeld).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledWith(40);

      // Keeping finger down longer does not fire again
      act(() => {
        jest.advanceTimersByTime(3000);
      });
      expect(onHeld).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Short press and cancellation (Clause 2, 3)', () => {
    it('release at 190 ms for a 200 ms hold does nothing, now or later', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={200}
          onHeld={onHeld}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept"
          accessibilityHint="Hold to accept"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');

      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(190);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();

      // Release before 200 ms
      fireEvent(button, 'pressOut');

      // Advance well past 200 ms -> never called now or later
      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();
    });

    it('release at 990 ms for a 1000 ms hold does nothing, now or later', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={1000}
          onHeld={onHeld}
          icon={XIcon}
          label="Decline"
          tone="destructive"
          accessibilityLabel="Decline"
          accessibilityHint="Hold for 1 second to decline"
          testID="hold-decline"
        />,
      );
      const button = getByTestId('hold-decline');

      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(990);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();

      // Release before 1000 ms
      fireEvent(button, 'pressOut');

      // Advance past 1000 ms -> never called now or later
      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();
    });

    it('quick tap (50 ms) does nothing and does not buzz', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={200}
          onHeld={onHeld}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept"
          accessibilityHint="Hold to accept"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');

      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(50);
      });
      fireEvent(button, 'pressOut');

      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();
    });
  });

  describe('Refused accept and reset (Clause 4)', () => {
    it('after a completed hold the button is ready again: second full hold fires again', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={200}
          onHeld={onHeld}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept"
          accessibilityHint="Hold to accept"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');

      // First hold completes
      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(200);
      });
      expect(onHeld).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledTimes(1);

      fireEvent(button, 'pressOut');

      // Second hold begins and completes (e.g. refused by server or re-offered)
      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(199);
      });
      expect(onHeld).toHaveBeenCalledTimes(1);

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(onHeld).toHaveBeenCalledTimes(2);
      expect(vibrateSpy).toHaveBeenCalledTimes(2);
    });

    it('unmounting mid hold never fires onHeld or buzzes', () => {
      const onHeld = jest.fn();
      const { getByTestId, unmount } = render(
        <HoldButton
          holdMs={200}
          onHeld={onHeld}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept"
          accessibilityHint="Hold to accept"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');

      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(100);
      });

      // Unmount before 200 ms
      unmount();

      act(() => {
        jest.advanceTimersByTime(5000);
      });
      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();
    });
  });

  describe('Screen reader accessibility and activate action (Clause 5)', () => {
    it('sets accessibilityRole="button", accessibilityLabel, and accessibilityHint', () => {
      const { getByTestId } = render(
        <HoldButton
          holdMs={200}
          onHeld={jest.fn()}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept this order"
          accessibilityHint="Hold to take this order"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');

      expect(button.props.accessibilityRole).toBe('button');
      expect(button.props.accessibilityLabel).toBe('Accept this order');
      expect(button.props.accessibilityHint).toBe('Hold to take this order');
      expect(button.props.accessibilityActions).toEqual([{ name: 'activate' }]);
    });

    it('screen reader "activate" action fires at once and buzzes, without waiting for hold timer', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={1000}
          onHeld={onHeld}
          icon={XIcon}
          label="Decline"
          tone="destructive"
          accessibilityLabel="Decline"
          accessibilityHint="Hold for 1 second to decline"
          testID="hold-decline"
        />,
      );
      const button = getByTestId('hold-decline');

      // TalkBack / VoiceOver double tap triggers "activate"
      fireEvent(button, 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      });

      // Fires immediately without advancing any timer
      expect(onHeld).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledTimes(1);
      expect(vibrateSpy).toHaveBeenCalledWith(40);
    });

    it('non-activate accessibility action does not fire onHeld', () => {
      const onHeld = jest.fn();
      const { getByTestId } = render(
        <HoldButton
          holdMs={200}
          onHeld={onHeld}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept"
          accessibilityHint="Hold to accept"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');

      fireEvent(button, 'accessibilityAction', {
        nativeEvent: { actionName: 'magicTap' },
      });

      expect(onHeld).not.toHaveBeenCalled();
      expect(vibrateSpy).not.toHaveBeenCalled();
    });
  });

  describe('Styling and fill layout (Clause 1, 3)', () => {
    it('applies color tokens based on tone and renders label and fill view', () => {
      const { getByTestId, getByText } = render(
        <HoldButton
          holdMs={200}
          onHeld={jest.fn()}
          icon={CheckIcon}
          label="Accept"
          tone="success"
          accessibilityLabel="Accept"
          accessibilityHint="Hold to accept"
          testID="hold-accept"
        />,
      );
      const button = getByTestId('hold-accept');
      const flatStyle = StyleSheet.flatten(button.props.style);
      expect(flatStyle.backgroundColor).toBe(color.success);
      expect(flatStyle.borderRadius).toBe(radius.xl);
      expect(flatStyle.overflow).toBe('hidden');

      expect(getByText('Accept')).toBeTruthy();
      expect(getByTestId('hold-accept-fill')).toBeTruthy();

      // Trigger layout to ensure onLayout runs without error
      fireEvent(button, 'layout', {
        nativeEvent: { layout: { width: 220, height: 100 } },
      });
    });

    it('applies destructive color token for tone="destructive"', () => {
      const { getByTestId } = render(
        <HoldButton
          holdMs={1000}
          onHeld={jest.fn()}
          icon={XIcon}
          label="Decline"
          tone="destructive"
          accessibilityLabel="Decline"
          accessibilityHint="Hold for 1 second to decline"
          testID="hold-decline"
        />,
      );
      const button = getByTestId('hold-decline');
      const flatStyle = StyleSheet.flatten(button.props.style);
      expect(flatStyle.backgroundColor).toBe(color.destructive);
    });
  });

  // Row 287: at Android's largest letters (2.0) "Απόρριψη" did not fit the narrow Decline and was cut
  // to "Απόρρι". The label stays on one line and may shrink to half, which at 2.0 is its normal size.
  describe('a long word at the largest letters (row 287)', () => {
    it('keeps the label on one line and lets it shrink to half its size, so the whole word is drawn', () => {
      const { UNSAFE_getAllByType } = render(
        <HoldButton
          holdMs={1000}
          onHeld={jest.fn()}
          icon={XIcon}
          label="Απόρριψη"
          tone="destructive"
          accessibilityLabel="Απόρριψη"
          accessibilityHint="Hold to decline"
          testID="hold-decline"
        />,
      );
      const label = UNSAFE_getAllByType(Text).find(
        node => node.props.children === 'Απόρριψη',
      )!;
      expect(label).toBeTruthy();
      expect(label.props.numberOfLines).toBe(1);
      expect(label.props.adjustsFontSizeToFit).toBe(true);
      // 0.7 (before) left the word cut at 2.0; half or less draws it whole.
      expect(label.props.minimumFontScale).toBeGreaterThan(0);
      expect(label.props.minimumFontScale).toBeLessThanOrEqual(0.5);
    });
  });

  // Spec 0088 (AC-2): the offer's answers take the tabs' place, so for half a second a tap does nothing.
  describe('the dead time (spec 0088, AC-2)', () => {
    let onHeld: jest.Mock;
    beforeEach(() => {
      onHeld = jest.fn();
    });

    const button = (holdMs: number, deadMs?: number) => (
      <HoldButton
        holdMs={holdMs}
        deadMs={deadMs}
        onHeld={onHeld}
        icon={CheckIcon}
        label="Answer"
        tone="success"
        accessibilityLabel="Answer"
        accessibilityHint="Hold"
        testID="hold"
      />
    );
    const wait = (ms: number) =>
      act(() => {
        jest.advanceTimersByTime(ms);
      });
    const activate = (view: ReturnType<typeof render>) =>
      fireEvent(view.getByTestId('hold'), 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      });

    it.each([
      ['Accept', 200, 0, 700],
      ['Accept', 200, 300, 700],
      ['Accept', 200, 499, 700],
      ['Decline', 1000, 0, 1500],
      ['Decline', 1000, 300, 1500],
      ['Decline', 1000, 499, 1500],
    ])(
      '%s (%i ms) held from %i ms after appearing fires at %i ms, not before',
      (_name, holdMs, from, firesAt) => {
        const view = render(button(holdMs, 500));
        wait(from);
        fireEvent(view.getByTestId('hold'), 'pressIn');
        wait(firesAt - from - 1);
        expect(onHeld).not.toHaveBeenCalled();
        wait(1);
        expect(onHeld).toHaveBeenCalledTimes(1);
        wait(5000);
        expect(onHeld).toHaveBeenCalledTimes(1);
      },
    );

    it.each([
      [200, 0, 100],
      [200, 200, 499],
      [1000, 100, 499],
    ])(
      'with a %i ms hold, a finger down at %i and up at %i ms never fires',
      (holdMs, from, to) => {
        const view = render(button(holdMs, 500));
        wait(from);
        fireEvent(view.getByTestId('hold'), 'pressIn');
        wait(to - from);
        fireEvent(view.getByTestId('hold'), 'pressOut');
        wait(5000);
        expect(onHeld).not.toHaveBeenCalled();
      },
    );

    it('letting go during the hold that followed the wait does not fire either', () => {
      const view = render(button(1000, 500));
      fireEvent(view.getByTestId('hold'), 'pressIn');
      wait(1400);
      fireEvent(view.getByTestId('hold'), 'pressOut');
      wait(5000);
      expect(onHeld).not.toHaveBeenCalled();
    });

    it('never fires when the button goes away while the finger waits', () => {
      const view = render(button(200, 500));
      fireEvent(view.getByTestId('hold'), 'pressIn');
      wait(300);
      view.unmount();
      // Nothing left behind that would start a hold on a button that is gone.
      expect(jest.getTimerCount()).toBe(0);
      wait(5000);
      expect(onHeld).not.toHaveBeenCalled();
    });

    it("a screen reader's activate does nothing inside the dead time, then or later, and answers at once after it", () => {
      const view = render(button(1000, 500));
      activate(view);
      wait(499);
      activate(view);
      expect(onHeld).not.toHaveBeenCalled();
      wait(1);
      expect(onHeld).not.toHaveBeenCalled();
      activate(view);
      expect(onHeld).toHaveBeenCalledTimes(1);
    });

    it('without a dead time the hold starts at once, and activate answers at once', () => {
      const view = render(button(200));
      fireEvent(view.getByTestId('hold'), 'pressIn');
      wait(199);
      expect(onHeld).not.toHaveBeenCalled();
      wait(1);
      expect(onHeld).toHaveBeenCalledTimes(1);

      onHeld.mockClear();
      activate(render(button(200)));
      expect(onHeld).toHaveBeenCalledTimes(1);
    });
  });

  // Row 435: fill slides on the native driver; timer (not animation end) decides onHeld.
  describe('native-driver fill and timer-driven completion (row 435)', () => {
    const acceptButton = (onHeld: jest.Mock) => (
      <HoldButton
        holdMs={200}
        onHeld={onHeld}
        icon={CheckIcon}
        label="Accept"
        tone="success"
        accessibilityLabel="Accept"
        accessibilityHint="Hold to accept"
        testID="hold-accept"
      />
    );

    it('fill has width 0 before layout and slides across the measured width after layout', () => {
      const { getByTestId } = render(acceptButton(jest.fn()));
      const button = getByTestId('hold-accept');
      const fill = getByTestId('hold-accept-fill');

      // Before layout, width is 0 so nothing peeks out.
      expect(StyleSheet.flatten(fill.props.style).width).toBe(0);

      fireEvent(button, 'layout', {
        nativeEvent: { layout: { width: 220, height: 100 } },
      });

      const afterLayout = StyleSheet.flatten(fill.props.style);
      expect(afterLayout.width).toBe(220);
      expect(afterLayout.transform).toEqual([{ translateX: -220 }]);
    });

    it('both the fill and empty animations ask for useNativeDriver: true', () => {
      const timing = jest.spyOn(Animated, 'timing');
      const { getByTestId } = render(acceptButton(jest.fn()));
      const button = getByTestId('hold-accept');

      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(100);
      });
      fireEvent(button, 'pressOut');

      // pressIn starts a cancel-empty (toValue: 0) and a fill (toValue: 1); pressOut starts an empty (toValue: 0).
      const configs = timing.mock.calls.map(call => call[1]);
      const fillCalls = configs.filter(c => c.toValue === 1);
      const emptyCalls = configs.filter(c => c.toValue === 0);

      expect(fillCalls.length).toBeGreaterThanOrEqual(1);
      expect(emptyCalls.length).toBeGreaterThanOrEqual(1);
      for (const config of configs) {
        expect(config.useNativeDriver).toBe(true);
      }
      timing.mockRestore();
    });

    it('timer decides onHeld even if the animation never reports completion', () => {
      // Stub Animated.timing so its start callback never fires: timer must still fire onHeld at 200 ms.
      const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
        start: jest.fn(),
        stop: jest.fn(),
        reset: jest.fn(),
      } as any);

      const onHeld = jest.fn();
      const { getByTestId } = render(acceptButton(onHeld));
      const button = getByTestId('hold-accept');

      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(199);
      });
      expect(onHeld).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(onHeld).toHaveBeenCalledTimes(1);

      timing.mockRestore();
    });

    it('an animation that finishes immediately does not fire onHeld early or after a release', () => {
      // Stub Animated.timing so start immediately calls its callback with finished: true.
      const timing = jest.spyOn(Animated, 'timing').mockReturnValue({
        start: jest.fn((cb?: (result: { finished: boolean }) => void) =>
          cb?.({ finished: true }),
        ),
        stop: jest.fn(),
        reset: jest.fn(),
      } as any);

      const onHeld = jest.fn();
      const { getByTestId } = render(acceptButton(onHeld));
      const button = getByTestId('hold-accept');

      fireEvent(button, 'pressIn');
      // Must not have fired immediately from the animation callback.
      expect(onHeld).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(100);
      });
      expect(onHeld).not.toHaveBeenCalled();

      // Releasing before 200 ms cancels the hold completely.
      fireEvent(button, 'pressOut');
      act(() => {
        jest.advanceTimersByTime(1000);
      });
      expect(onHeld).not.toHaveBeenCalled();

      timing.mockRestore();
    });
  });
});
