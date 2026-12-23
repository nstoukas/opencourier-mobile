import React, { FunctionComponent, useEffect } from 'react';
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { PanGestureHandler } from 'react-native-gesture-handler';
import Animated, {
  Extrapolate,
  interpolate,
  runOnJS,
  useAnimatedGestureHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { CaretDoubleRightIcon } from 'phosphor-react-native/src/icons/CaretDoubleRight';
import { color, radius, space, typeScale } from '@app/styles/theme';
import { Icon } from '@app/components/Icon/Icon';

// Spec 0084 (AC-8). Kept here because the native theme has no size of its own for the swipe.
const SWIPE_HEIGHT = 64;
const KNOB_WIDTH = 56;
const PADDING = space['1'];
// How much of the knob's travel must be done for the swipe to count.
const SWIPE_DONE_SHARE = 0.85;

interface Props {
  isSwiped: boolean;
  onSwiped: (newState: boolean) => void;
  enabled: boolean;
  title: string;
  isLoading: boolean;
  style?: StyleProp<ViewStyle>;
  // What the knob shows; arrows pointing the way when left out.
  icon?: PhosphorIcon;
}

const ButtonSwipe: FunctionComponent<Props> = ({
  isSwiped,
  onSwiped,
  enabled,
  isLoading,
  title,
  style = {},
  icon = CaretDoubleRightIcon,
}: Props) => {
  // As wide as the panel it sits in, inside its 16 px edges.
  const buttonWidth = useWindowDimensions().width - 2 * space['4'];
  const swipeRange = buttonWidth - 2 * PADDING - KNOB_WIDTH;
  const doneAt = swipeRange * SWIPE_DONE_SHARE;
  // The knob's place is not moved when the width changes: a resize while it rests at the
  // end or is in hand draws it past the edge until the parent's `key` remounts the swipe.
  // Accepted (row 217 review): rare on a portrait only app, and short.
  const X = useSharedValue(0);

  useEffect(() => {
    if (!isSwiped) {
      X.value = withTiming(0);
    }
  }, [isSwiped]);

  const animatedGestureHandler = useAnimatedGestureHandler({
    onStart: (_, ctx: { completed: boolean }) => {
      ctx.completed = isSwiped;
    },
    onActive: (e, ctx) => {
      const moved = ctx.completed
        ? swipeRange + e.translationX
        : e.translationX;
      // A quick swipe can jump past the end between two readings; the knob then rests at the end
      // instead of staying where it was, short of the finish.
      X.value = Math.min(Math.max(moved, 0), swipeRange);
    },
    onEnd: () => {
      if (X.value < doneAt) {
        X.value = withTiming(0);
        runOnJS(onSwiped)(false);
      } else {
        X.value = withTiming(swipeRange);
        runOnJS(onSwiped)(true);
      }
    },
  });

  const AnimatedStyles = {
    swipeable: useAnimatedStyle(() => {
      return {
        transform: [{ translateX: X.value }],
      };
    }),
    swipeText: useAnimatedStyle(() => {
      return {
        // Gone by half way, and moving with the knob, so the knob never
        // passes over visible words (operator, 23 Nov).
        opacity: interpolate(
          X.value,
          [0, swipeRange / 2],
          [1, 0],
          Extrapolate.CLAMP,
        ),
        transform: [{ translateX: X.value }],
      };
    }),
  };

  return (
    <View
      style={[
        styles.container,
        { width: buttonWidth },
        !enabled && styles.containerOff,
        style,
      ]}
      // A screen reader cannot drag: its double tap does the step at once, a deliberate choice already
      // (spec 0086, AC-3).
      accessible
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !enabled, busy: isLoading }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={event => {
        if (
          event.nativeEvent.actionName === 'activate' &&
          enabled &&
          !isLoading
        ) {
          onSwiped(true);
        }
      }}
      testID="button-swipe">
      {isLoading ? (
        <ActivityIndicator
          size="small"
          color={color[enabled ? 'success-foreground' : 'muted-foreground']}
        />
      ) : (
        <>
          {/* activeOffsetX: the swipe claims a drag once it has moved 10 px
              sideways, before a scrolling card around it can take it (spec 0018). */}
          <PanGestureHandler
            onGestureEvent={animatedGestureHandler}
            activeOffsetX={[-10, 10]}
            enabled={enabled}>
            <Animated.View
              style={[styles.knob, AnimatedStyles.swipeable]}
              testID="button-swipe-knob">
              <Icon
                icon={icon}
                size={28}
                tone={enabled ? 'foreground' : 'muted-foreground'}
              />
            </Animated.View>
          </PanGestureHandler>
          {/* Centred on the whole button, with the knob's room kept free on both
              sides. A long label wraps and the button grows, so it is never cut. */}
          <Animated.Text
            // The one word labels ("Παραλήφθηκε") would break in the middle past this, on a narrow
            // phone. At 1.6 they are still 32 px (seen on the emulator, 360 wide).
            maxFontSizeMultiplier={1.6}
            style={[
              styles.title,
              !enabled && styles.titleOff,
              AnimatedStyles.swipeText,
            ]}>
            {title}
          </Animated.Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    minHeight: SWIPE_HEIGHT,
    paddingVertical: space['2'],
    paddingHorizontal: KNOB_WIDTH + 2 * PADDING,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    borderRadius: radius.full,
    backgroundColor: color.success,
    // The words slide right with the knob; whatever passes the edge is hidden.
    overflow: 'hidden',
  },
  containerOff: {
    backgroundColor: color.secondary,
  },
  // `top` and `bottom` together stretch the knob to the button's height.
  knob: {
    position: 'absolute',
    left: PADDING,
    top: PADDING,
    bottom: PADDING,
    width: KNOB_WIDTH,
    zIndex: 1,
    borderRadius: radius.full,
    backgroundColor: color.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typeScale.h3,
    lineHeight: 24,
    textAlign: 'center',
    color: color['success-foreground'],
  },
  titleOff: {
    color: color['muted-foreground'],
  },
});

export default ButtonSwipe;
