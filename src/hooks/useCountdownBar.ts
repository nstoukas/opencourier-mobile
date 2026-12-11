import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing } from 'react-native';

// The width of an offer's countdown bar (scope row 60).
//
// The bar fills up as the offer's time runs out: it starts at the share of
// time already gone and grows to `fullWidth` over the time that is left. The
// animation starts once, when the offer's row appears, and is stopped when the
// row goes away. Before this, the animation restarted on every render.
//
// Row 217: what runs is the share of the bar filled, from 0 to 1, and the width
// is that share times `fullWidth` as it is now. So if the window's width
// changes partway, the bar follows it without starting the countdown again.
export const useCountdownBar = (
  millisRemaining: number,
  totalMillis: number,
  fullWidth: number,
): Animated.AnimatedMultiplication<number> => {
  const remaining = Math.min(Math.max(millisRemaining, 0), totalMillis);
  const elapsedShare = totalMillis > 0 ? 1 - remaining / totalMillis : 1;

  // `useRef(...).current` gives the same Animated.Value on every render.
  const share = useRef(new Animated.Value(elapsedShare)).current;

  useEffect(() => {
    const animation = Animated.timing(share, {
      toValue: 1,
      duration: remaining,
      // An even pace (spec 0019, AC-6): the default eases in and out, so the
      // bar showed about 31 % gone when 38 % of the time was used (row 61).
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
    // Run once per row on purpose: a re-render (a refetch, a parent update)
    // must not restart the countdown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The share times the width the caller passes now. `useMemo` keeps the same
  // object across renders and makes a new one only when the width changes.
  return useMemo(() => Animated.multiply(share, fullWidth), [share, fullWidth]);
};
