import React, { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { readyLine } from '@app/utilities/readySignals';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, typeScale } from '@app/styles/theme';

// How often the minutes are worked out again (spec 0023, AC-7).
export const READY_LINE_TICK_MS = 30 * 1000;

type Props = {
  foodReadyAt?: string | null;
  readyAtOnPhone?: number | null;
};

// Spec 0023 (AC-7): "Preparing, ~8 min", "Preparing, due now" or "Ready", redrawn every 30 s while it
// counts. '' when the order has no ready time.
export const useReadyLine = ({
  foodReadyAt,
  readyAtOnPhone,
}: Props): string => {
  const { t } = useTranslation();
  // A counter the timer bumps to redraw; the time itself is read on every draw, so a new ready time
  // (the refetch after a delay) or a return to the app never shows a minute up to 30 s old (row 21
  // review).
  const [, setTick] = useState(0);

  useEffect(() => {
    // Nothing to count down once the food is ready, or for an order with no ready time.
    if (
      foodReadyAt ||
      readyAtOnPhone === null ||
      readyAtOnPhone === undefined
    ) {
      return;
    }
    const timer = setInterval(
      () => setTick(tick => tick + 1),
      READY_LINE_TICK_MS,
    );
    return () => clearInterval(timer);
  }, [foodReadyAt, readyAtOnPhone]);

  return readyLine({ foodReadyAt, readyAtOnPhone }, Date.now(), t);
};

// The line on the way to the restaurant. Its own component, so the rest of the panel does not redraw
// with it. At the restaurant the same words stand in a box (`JobBoxes`, spec 0086).
export const ReadyLine = (props: Props) => {
  const line = useReadyLine(props);
  if (line === '') {
    return null;
  }
  return (
    <Text
      style={[styles.line, props.foodReadyAt ? styles.ready : null]}
      testID="job-ready-line">
      {/* Row 237: «Έτοιμο» starts with a capital whose accent Android cut. */}
      {withRoomForAccent(line)}
    </Text>
  );
};

const styles = StyleSheet.create({
  line: {
    ...typeScale.body,
    fontWeight: '600',
    color: color.foreground,
  },
  ready: {
    color: color.success,
  },
});
