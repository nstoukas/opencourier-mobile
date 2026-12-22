import React from 'react';
import { ActivityIndicator, Dimensions, StyleSheet } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { PanGestureHandler } from 'react-native-gesture-handler';
import * as Reanimated from 'react-native-reanimated';
import ButtonSwipe, { swipeWidthFor, useSwipeWidth } from './ButtonSwipe';
import { color, space } from '@app/styles/theme';

// Spec 0084 (AC-8): one swipe component, 64 high, green, 56 white knob, panel width inside 16 px
// edges, counting only when let go at 85% or more of swipeRange.
describe('ButtonSwipe (spec 0084 AC-8, spec 0018, row 217)', () => {
  const initialWindow = Dimensions.get('window');
  const initialScreen = Dimensions.get('screen');

  const setWindowSize = (width: number, height: number) => {
    const next = { width, height, scale: 2, fontScale: 1 };
    act(() => {
      Dimensions.set({ window: next, screen: next });
    });
  };

  afterEach(() => {
    act(() => {
      Dimensions.set({ window: initialWindow, screen: initialScreen });
    });
    jest.restoreAllMocks();
  });

  it('passes activeOffsetX [-10, 10] to its PanGestureHandler', () => {
    const { UNSAFE_getByType } = render(
      <ButtonSwipe
        isSwiped={false}
        onSwiped={jest.fn()}
        enabled={true}
        title="Slide to go online"
        isLoading={false}
      />,
    );

    const pan = UNSAFE_getByType(PanGestureHandler);
    expect(pan.props.activeOffsetX).toEqual([-10, 10]);
  });

  it('renders 64 minHeight, green background, 56 white knob, panel width inside 16 px edges, and maxFontSizeMultiplier 1.6 (AC-8)', () => {
    setWindowSize(390, 844);

    const { getByTestId, getByText } = render(
      <ButtonSwipe
        isSwiped={false}
        onSwiped={jest.fn()}
        enabled={true}
        title="Slide to go online"
        isLoading={false}
      />,
    );

    const containerStyle = StyleSheet.flatten(
      getByTestId('button-swipe').props.style,
    );
    expect(containerStyle.minHeight).toBe(64);
    expect(containerStyle.backgroundColor).toBe(color.success);
    // Width matches panel inside its 16 px (space['4']) horizontal edges: 390 - 32 = 358.
    expect(containerStyle.width).toBe(390 - 2 * space['4']);

    const knobStyle = StyleSheet.flatten(
      getByTestId('button-swipe-knob').props.style,
    );
    expect(knobStyle.width).toBe(56);
    expect(knobStyle.backgroundColor).toBe(color.card);

    const label = getByText('Slide to go online');
    const labelStyle = StyleSheet.flatten(label.props.style);
    expect(labelStyle.color).toBe(color['success-foreground']);
    expect(label.props.maxFontSizeMultiplier).toBe(1.6);
  });

  it('renders disabled swipe in secondary colour with muted-foreground words and disables PanGestureHandler (AC-8)', () => {
    const { getByTestId, getByText, UNSAFE_getByType } = render(
      <ButtonSwipe
        isSwiped={false}
        onSwiped={jest.fn()}
        enabled={false}
        title="Picked up"
        isLoading={false}
      />,
    );

    const containerStyle = StyleSheet.flatten(
      getByTestId('button-swipe').props.style,
    );
    expect(containerStyle.backgroundColor).toBe(color.secondary);

    const labelStyle = StyleSheet.flatten(getByText('Picked up').props.style);
    expect(labelStyle.color).toBe(color['muted-foreground']);

    expect(UNSAFE_getByType(PanGestureHandler).props.enabled).toBe(false);
  });

  it('shows ActivityIndicator instead of knob and title while isLoading is true', () => {
    const { UNSAFE_getByType, queryByTestId, queryByText } = render(
      <ButtonSwipe
        isSwiped={false}
        onSwiped={jest.fn()}
        enabled={true}
        title="Slide to go online"
        isLoading={true}
      />,
    );

    expect(UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    expect(queryByTestId('button-swipe-knob')).toBeNull();
    expect(queryByText('Slide to go online')).toBeNull();
  });

  it('Critical scenario (AC-8): swipe let go at 80% springs back, at 85% and 86% it counts, and a tap does nothing', () => {
    let capturedHandlers: any = null;
    jest
      .spyOn(Reanimated, 'useAnimatedGestureHandler')
      .mockImplementation((handlers: any) => {
        capturedHandlers = handlers;
        return handlers;
      });
    const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
    const onSwipedMock = jest.fn();

    setWindowSize(390, 844);
    const { unmount } = render(
      <ButtonSwipe
        isSwiped={false}
        onSwiped={onSwipedMock}
        enabled={true}
        title="Slide to go online"
        isLoading={false}
      />,
    );

    // buttonWidth = 390 - 32 = 358; PADDING = space['1'] = 4; KNOB_WIDTH = 56.
    // swipeRange = 358 - 8 - 56 = 294.
    const buttonWidth = 390 - 2 * space['4'];
    const swipeRange = buttonWidth - 2 * space['1'] - 56;
    const ctx = { completed: false };
    capturedHandlers.onStart({}, ctx);

    // Tap (0 translation): springs back and never counts.
    withTimingSpy.mockClear();
    onSwipedMock.mockClear();
    capturedHandlers.onActive({ translationX: 0 }, ctx);
    capturedHandlers.onEnd();
    expect(onSwipedMock).toHaveBeenCalledWith(false);
    expect(withTimingSpy).toHaveBeenCalledWith(0);

    // Released at 80% of swipeRange: springs back to 0 and calls onSwiped(false).
    withTimingSpy.mockClear();
    onSwipedMock.mockClear();
    capturedHandlers.onActive({ translationX: swipeRange * 0.8 }, ctx);
    capturedHandlers.onEnd();
    expect(onSwipedMock).toHaveBeenCalledWith(false);
    expect(withTimingSpy).toHaveBeenCalledWith(0);

    // Released at 84.9% of swipeRange: still springs back.
    withTimingSpy.mockClear();
    onSwipedMock.mockClear();
    capturedHandlers.onActive({ translationX: swipeRange * 0.849 }, ctx);
    capturedHandlers.onEnd();
    expect(onSwipedMock).toHaveBeenCalledWith(false);
    expect(withTimingSpy).toHaveBeenCalledWith(0);

    // Released at 85% of swipeRange: counts and snaps to swipeRange.
    withTimingSpy.mockClear();
    onSwipedMock.mockClear();
    capturedHandlers.onActive({ translationX: swipeRange * 0.85 }, ctx);
    capturedHandlers.onEnd();
    expect(onSwipedMock).toHaveBeenCalledWith(true);
    expect(withTimingSpy).toHaveBeenCalledWith(swipeRange);

    // Released at 86% of swipeRange: counts and snaps to swipeRange.
    withTimingSpy.mockClear();
    onSwipedMock.mockClear();
    capturedHandlers.onActive({ translationX: swipeRange * 0.86 }, ctx);
    capturedHandlers.onEnd();
    expect(onSwipedMock).toHaveBeenCalledWith(true);
    expect(withTimingSpy).toHaveBeenCalledWith(swipeRange);

    // Fast swipe jumping past swipeRange clamps to swipeRange and counts.
    withTimingSpy.mockClear();
    onSwipedMock.mockClear();
    capturedHandlers.onActive({ translationX: swipeRange + 200 }, ctx);
    capturedHandlers.onEnd();
    expect(onSwipedMock).toHaveBeenCalledWith(true);
    expect(withTimingSpy).toHaveBeenCalledWith(swipeRange);

    unmount();
  });

  describe('Live window width (row 217, spec 0084 AC-8)', () => {
    it('swipeWidthFor computes windowWidth / 1.2 for offer held buttons until row 311', () => {
      expect(swipeWidthFor(390)).toBeCloseTo(325);
      expect(swipeWidthFor(844)).toBeCloseTo(844 / 1.2);
      expect(swipeWidthFor(0)).toBe(0);
    });

    it('useSwipeWidth updates when the window changes size', () => {
      const seen: number[] = [];
      function WidthProbe() {
        seen.push(useSwipeWidth());
        return null;
      }

      setWindowSize(844, 390);
      const { unmount } = render(<WidthProbe />);
      expect(seen[seen.length - 1]).toBeCloseTo(swipeWidthFor(844));

      setWindowSize(390, 844);
      expect(seen[seen.length - 1]).toBeCloseTo(swipeWidthFor(390));

      unmount();
    });

    it('updates container width, swipeRange, and 85% threshold when the window rotates from sideways to upright', () => {
      let capturedHandlers: any = null;
      jest
        .spyOn(Reanimated, 'useAnimatedGestureHandler')
        .mockImplementation((handlers: any) => {
          capturedHandlers = handlers;
          return handlers;
        });
      const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
      const onSwipedMock = jest.fn();

      // App wakes while sideways (844 wide).
      setWindowSize(844, 390);

      const { getByTestId, unmount } = render(
        <ButtonSwipe
          isSwiped={false}
          onSwiped={onSwipedMock}
          enabled={true}
          title="Slide to Complete"
          isLoading={false}
        />,
      );

      const widthBefore = StyleSheet.flatten(
        getByTestId('button-swipe').props.style,
      ).width;
      expect(widthBefore).toBe(844 - 2 * space['4']);

      // Phone turns upright (390 wide) without restarting.
      setWindowSize(390, 844);

      const uprightWidth = 390 - 2 * space['4'];
      const widthAfter = StyleSheet.flatten(
        getByTestId('button-swipe').props.style,
      ).width;
      expect(widthAfter).toBe(uprightWidth);

      const expectedSwipeRange = uprightWidth - 2 * space['1'] - 56;
      const ctx = { completed: false };
      capturedHandlers.onStart({}, ctx);

      // 80% of the NEW range bounces back.
      withTimingSpy.mockClear();
      onSwipedMock.mockClear();
      capturedHandlers.onActive(
        { translationX: expectedSwipeRange * 0.8 },
        ctx,
      );
      capturedHandlers.onEnd();
      expect(onSwipedMock).toHaveBeenCalledWith(false);
      expect(withTimingSpy).toHaveBeenCalledWith(0);

      // 86% of the NEW range counts and snaps to the NEW swipeRange.
      withTimingSpy.mockClear();
      onSwipedMock.mockClear();
      capturedHandlers.onActive(
        { translationX: expectedSwipeRange * 0.86 },
        ctx,
      );
      capturedHandlers.onEnd();
      expect(onSwipedMock).toHaveBeenCalledWith(true);
      expect(withTimingSpy).toHaveBeenCalledWith(expectedSwipeRange);

      unmount();
    });
  });
});
