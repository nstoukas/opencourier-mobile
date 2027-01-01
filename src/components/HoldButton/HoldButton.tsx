import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  Vibration,
  ViewStyle,
  useWindowDimensions,
} from 'react-native';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { Icon } from '@app/components/Icon/Icon';
import { useHoldTimer } from '@app/hooks/useHoldTimer';
import { color, radius, space, typeScale, withAlpha } from '@app/styles/theme';

// How long the one buzz lasts when a hold completes, in milliseconds.
const BUZZ_MS = 40;

type Props = {
  // How long the rider must keep pressing before `onHeld` runs.
  holdMs: number;
  // Called once, when a hold reaches `holdMs`. Never on a shorter press.
  onHeld: () => void;
  // The glyph drawn white in the centre: a tick, an X.
  icon: PhosphorIcon;
  // A short word under the glyph ("Accept", "Decline"), so a new rider knows
  // what the button does before pressing it (operator, 23 Nov).
  label: string;
  // A smaller word under the label ("Hold"), for the eye only: a screen reader has its own hint.
  hint?: string;
  // The button's colour, a design system name (spec 0007): success or destructive.
  tone: 'success' | 'destructive';
  // What a screen reader says the button is, and how to use it.
  accessibilityLabel: string;
  accessibilityHint: string;
  // For this long after the button appeared a tap does nothing, and a finger that stays down starts its
  // hold only at the end of it (spec 0088, AC-2).
  deadMs?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

// A coloured button that answers only to a hold (row 135, operator 23 Nov).
// Pressing it starts a lighter fill sweeping from left to right; letting go
// before the fill is full does nothing and the fill empties. When the hold
// completes, the phone buzzes once and `onHeld` runs. Same idea as the SOS
// button (spec 0022): the timer decides, the fill only shows progress.
export const HoldButton = ({
  holdMs,
  onHeld,
  icon,
  label,
  hint,
  tone,
  accessibilityLabel,
  accessibilityHint,
  deadMs = 0,
  testID,
  style,
}: Props) => {
  // The button's drawn width: the fill is as wide, and slides in from the left.
  const [width, setWidth] = useState(0);
  // With large letters only the word stays, so it fits (spec 0085, AC-8).
  const wordOnly = useWindowDimensions().fontScale > 1.3;

  const fire = () => {
    Vibration.vibrate(BUZZ_MS);
    onHeld();
  };
  // The hold itself (row 136): the timer decides, `progress` drives the fill, a release before the
  // time does nothing, and leaving the screen mid hold never fires. After a hold the fill is empty
  // again, so an answer the server refuses leaves the button ready for another try.
  const { progress, begin, release } = useHoldTimer(holdMs, fire, true);

  const [appearedAt] = useState(() => Date.now());
  const deadLeft = () => appearedAt + deadMs - Date.now();
  // Waits for the dead time to end while the finger is already down.
  const waiting = useRef<ReturnType<typeof setTimeout>>();
  const pressIn = () => {
    const left = deadLeft();
    if (left <= 0) {
      begin();
    } else {
      waiting.current = setTimeout(begin, left);
    }
  };
  const pressOut = () => {
    clearTimeout(waiting.current);
    release();
  };
  // A button that is gone never starts a hold.
  useEffect(() => () => clearTimeout(waiting.current), []);

  // White (the tone's own foreground), so the tick and X stay white too.
  const foreground =
    tone === 'success' ? 'success-foreground' : 'destructive-foreground';

  const fillLeft = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, 0],
  });

  return (
    <Pressable
      onPressIn={pressIn}
      // Released before the hold time: nothing happens.
      onPressOut={pressOut}
      onLayout={(event: LayoutChangeEvent) =>
        setWidth(event.nativeEvent.layout.width)
      }
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      // A screen reader's double tap is already a deliberate choice, and it
      // cannot hold: its "activate" answers at once, so the offer can still
      // be answered with TalkBack or VoiceOver. The dead time holds for it too.
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'activate' && deadLeft() <= 0) {
          fire();
        }
      }}
      testID={testID}
      style={[styles.button, { backgroundColor: color[tone] }, style]}>
      <Animated.View
        pointerEvents="none"
        testID={testID ? `${testID}-fill` : undefined}
        style={[
          styles.fill,
          {
            width,
            transform: [{ translateX: fillLeft }],
            backgroundColor: withAlpha(color[foreground], 0.3),
          },
        ]}
      />
      {!wordOnly && (
        <Icon icon={icon} size={32} weight="bold" tone={foreground} />
      )}
      <Text
        style={[styles.label, { color: color[foreground] }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        // Half: at Android's largest letters (2.0) that is the word's normal size, so "Απόρριψη" is
        // still drawn whole in the narrow Decline (row 287).
        minimumFontScale={0.5}>
        {label}
      </Text>
      {hint && !wordOnly ? (
        <Text style={[styles.hint, { color: color[foreground] }]}>{hint}</Text>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    borderRadius: radius.xl,
    justifyContent: 'center',
    alignItems: 'center',
    // Keeps the fill inside the rounded corners.
    overflow: 'hidden',
  },
  label: {
    ...typeScale['button-lg'],
    marginTop: space['1'],
    paddingHorizontal: space['2'],
  },
  hint: {
    ...typeScale.caption,
  },
  // The lighter sweep over the button's colour.
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
  },
});
