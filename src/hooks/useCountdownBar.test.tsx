import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Animated, Easing } from 'react-native';
import { useCountdownBar } from './useCountdownBar';

// React Native's Animated nodes expose their current computed number through
// __getValue(), which is internal and omitted from the public TS type.
function readAnimatedWidth(
  anim: Animated.AnimatedMultiplication<number> | undefined,
): number {
  expect(anim).toBeDefined();
  return (anim as unknown as { __getValue: () => number }).__getValue();
}

function BarTestHost({
  millisRemaining,
  totalMillis,
  fullWidth,
  onValue,
}: {
  millisRemaining: number;
  totalMillis: number;
  fullWidth: number;
  onValue?: (val: Animated.AnimatedMultiplication<number>) => void;
}) {
  const anim = useCountdownBar(millisRemaining, totalMillis, fullWidth);
  onValue?.(anim);
  return null;
}

describe('useCountdownBar (row 60, spec 0019 AC-6, row 217)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('starts at the elapsed share of the current width and ends at fullWidth', () => {
    let animVal: Animated.AnimatedMultiplication<number> | undefined;
    let tree: renderer.ReactTestRenderer;

    act(() => {
      // Total 60000ms, 45000ms remaining => 25% elapsed of 200px = 50px
      tree = renderer.create(
        <BarTestHost
          millisRemaining={45000}
          totalMillis={60000}
          fullWidth={200}
          onValue={val => {
            animVal = val;
          }}
        />,
      );
    });

    expect(readAnimatedWidth(animVal)).toBeCloseTo(50);

    // Advance past the remaining 45s so the animation finishes at 100% of fullWidth.
    act(() => {
      jest.advanceTimersByTime(45500);
    });
    expect(readAnimatedWidth(animVal)).toBeCloseTo(200);

    act(() => {
      tree.unmount();
    });
  });

  it('follows a new fullWidth on re-render without restarting the animation (row 217)', () => {
    const timingSpy = jest.spyOn(Animated, 'timing');
    let animVal: Animated.AnimatedMultiplication<number> | undefined;
    let tree: renderer.ReactTestRenderer;

    act(() => {
      // 45s left of 60s => 25% elapsed of sideways bar width 790px = 197.5px
      tree = renderer.create(
        <BarTestHost
          millisRemaining={45000}
          totalMillis={60000}
          fullWidth={790}
          onValue={val => {
            animVal = val;
          }}
        />,
      );
    });

    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(readAnimatedWidth(animVal)).toBeCloseTo(790 * 0.25);

    // Window rotates to portrait while the offer is still on screen (bar width -> 336px).
    act(() => {
      tree.update(
        <BarTestHost
          millisRemaining={45000}
          totalMillis={60000}
          fullWidth={336}
          onValue={val => {
            animVal = val;
          }}
        />,
      );
    });

    // Animation did NOT restart, and the bar immediately shows 25% of the NEW width.
    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(readAnimatedWidth(animVal)).toBeCloseTo(336 * 0.25);

    // When the countdown finishes, the bar ends at the NEW width (336), not the old one (790).
    act(() => {
      jest.advanceTimersByTime(45500);
    });
    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(readAnimatedWidth(animVal)).toBeCloseTo(336);

    act(() => {
      tree.unmount();
    });
  });

  it('keeps the same AnimatedMultiplication object across re-renders when fullWidth is unchanged, and updates when fullWidth changes', () => {
    let animVal1: Animated.AnimatedMultiplication<number> | undefined;
    let animVal2: Animated.AnimatedMultiplication<number> | undefined;
    let animVal3: Animated.AnimatedMultiplication<number> | undefined;

    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BarTestHost
          millisRemaining={60000}
          totalMillis={60000}
          fullWidth={200}
          onValue={val => {
            animVal1 = val;
          }}
        />,
      );
    });

    // Re-render with new remaining time but the same fullWidth -> memoised object stays identical.
    act(() => {
      tree.update(
        <BarTestHost
          millisRemaining={30000}
          totalMillis={60000}
          fullWidth={200}
          onValue={val => {
            animVal2 = val;
          }}
        />,
      );
    });
    expect(animVal1).toBe(animVal2);

    // Re-render with a new fullWidth -> returns a new AnimatedMultiplication for the new width.
    act(() => {
      tree.update(
        <BarTestHost
          millisRemaining={30000}
          totalMillis={60000}
          fullWidth={320}
          onValue={val => {
            animVal3 = val;
          }}
        />,
      );
    });
    expect(animVal3).not.toBe(animVal2);

    act(() => {
      tree.unmount();
    });
  });

  it('starts the share animation once (toValue: 1) and does not restart across re-renders', () => {
    const timingSpy = jest.spyOn(Animated, 'timing');

    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BarTestHost
          millisRemaining={45000}
          totalMillis={60000}
          fullWidth={200}
        />,
      );
    });

    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: 1,
        duration: 45000,
        useNativeDriver: false,
      }),
    );

    // Re-render several times with new props (e.g. refetch updates millisRemaining)
    act(() => {
      tree.update(
        <BarTestHost
          millisRemaining={30000}
          totalMillis={60000}
          fullWidth={200}
        />,
      );
    });
    act(() => {
      tree.update(
        <BarTestHost
          millisRemaining={15000}
          totalMillis={60000}
          fullWidth={350}
        />,
      );
    });

    // Animation must NOT restart on redraws or width changes.
    expect(timingSpy).toHaveBeenCalledTimes(1);

    act(() => {
      tree.unmount();
    });
  });

  it('stops the running animation when unmounted', () => {
    const stopSpy = jest.fn();
    const startSpy = jest.fn();
    jest.spyOn(Animated, 'timing').mockReturnValue({
      start: startSpy,
      stop: stopSpy,
      reset: jest.fn(),
    });

    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BarTestHost
          millisRemaining={45000}
          totalMillis={60000}
          fullWidth={200}
        />,
      );
    });

    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(stopSpy).not.toHaveBeenCalled();

    act(() => {
      tree.unmount();
    });

    expect(stopSpy).toHaveBeenCalledTimes(1);
  });

  it('clamps negative millisRemaining to 0 (starts at fullWidth with 0 ms duration)', () => {
    const timingSpy = jest.spyOn(Animated, 'timing');
    let animVal: Animated.AnimatedMultiplication<number> | undefined;

    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BarTestHost
          millisRemaining={-5000}
          totalMillis={60000}
          fullWidth={200}
          onValue={val => {
            animVal = val;
          }}
        />,
      );
    });

    // Negative remaining => 0 remaining => 100% elapsed = 200px
    expect(readAnimatedWidth(animVal)).toBeCloseTo(200);
    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: 1,
        duration: 0,
      }),
    );

    act(() => {
      tree.unmount();
    });
  });

  it('clamps millisRemaining above totalMillis to totalMillis (starts at 0 with full duration)', () => {
    const timingSpy = jest.spyOn(Animated, 'timing');
    let animVal: Animated.AnimatedMultiplication<number> | undefined;

    let tree: renderer.ReactTestRenderer;
    act(() => {
      // 75000 remaining with total 60000 -> clamped to 60000 (0% elapsed)
      tree = renderer.create(
        <BarTestHost
          millisRemaining={75000}
          totalMillis={60000}
          fullWidth={200}
          onValue={val => {
            animVal = val;
          }}
        />,
      );
    });

    expect(readAnimatedWidth(animVal)).toBeCloseTo(0);
    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: 1,
        duration: 60000,
      }),
    );

    act(() => {
      tree.unmount();
    });
  });

  it('handles totalMillis of 0 safely without NaN (starts at fullWidth with 0 ms duration)', () => {
    const timingSpy = jest.spyOn(Animated, 'timing');
    let animVal: Animated.AnimatedMultiplication<number> | undefined;

    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BarTestHost
          millisRemaining={0}
          totalMillis={0}
          fullWidth={200}
          onValue={val => {
            animVal = val;
          }}
        />,
      );
    });

    expect(readAnimatedWidth(animVal)).toBeCloseTo(200);
    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        toValue: 1,
        duration: 0,
      }),
    );

    act(() => {
      tree.unmount();
    });
  });

  it('passes Easing.linear to Animated.timing for an even countdown pace (Pin 5, spec 0019, AC-6)', () => {
    const timingSpy = jest.spyOn(Animated, 'timing');

    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <BarTestHost
          millisRemaining={45000}
          totalMillis={60000}
          fullWidth={200}
        />,
      );
    });

    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect(timingSpy).toHaveBeenCalledWith(
      expect.any(Animated.Value),
      expect.objectContaining({
        easing: Easing.linear,
      }),
    );

    act(() => {
      tree.unmount();
    });
  });
});
