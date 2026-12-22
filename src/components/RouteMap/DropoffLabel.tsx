import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, control, radius, space, typeScale } from '@app/styles/theme';
import { RoutePoint } from '@app/types/route';
import { StillMarker } from '@app/components/RouteMap/StillMarker';

type Props = {
  // The customer's door, the same point as the pin above the label.
  coordinate: RoutePoint;
  // The street and number (spec 0083, AC-2); never empty.
  text: string;
};

// Spec 0083 (AC-6): the customer's street, under the drop off pin. A marker of
// its own, so the pin's picture keeps its size and stays on the real door.
export const DropoffLabel = ({ coordinate, text }: Props) => {
  // The label's height once drawn, needed only by Apple's map (below).
  const [height, setHeight] = useState(0);
  return (
    <StillMarker
      lookKey={text}
      coordinate={coordinate}
      testID="dropoff-label"
      // Google's map: the middle of the label's top edge hangs from the point.
      anchor={{ x: 0.5, y: 0 }}
      // Apple's map ignores `anchor` and centres a marker on its point, so the
      // label is pushed down by half its own height plus half the pin's.
      centerOffset={{ x: 0, y: height / 2 + control.lg / 2 }}
      // Below the pins (0), so the text never covers one.
      zIndex={-1}>
      <View
        style={styles.label}
        onLayout={event => setHeight(event.nativeEvent.layout.height)}>
        {/* No line limit: after the hand back minute this is the only place
            that shows the street until pickup, so it is never cut. */}
        <Text style={styles.text} maxFontSizeMultiplier={1.3}>
          {text}
        </Text>
      </View>
    </StillMarker>
  );
};

const styles = StyleSheet.create({
  label: {
    maxWidth: 160,
    backgroundColor: color.card,
    borderRadius: radius.md,
    paddingHorizontal: space['2'],
    paddingVertical: space['1'],
  },
  text: {
    ...typeScale.caption,
    color: color.foreground,
    textAlign: 'center',
  },
});
