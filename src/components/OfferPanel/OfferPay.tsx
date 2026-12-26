import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, space, typeScale } from '@app/styles/theme';

type Props = {
  // Said above the pay: "One more order on the way".
  title?: string;
  pay: string;
  // Beside the pay, or under it when both don't fit: the minutes, each order's pay, what it adds.
  beside?: string;
  // What a screen reader says for `beside`, when the short text is not enough.
  besideLabel?: string;
  // Under the pay: "Includes harsh weather €0.60", the part of it that is supplement.
  weather?: string;
};

// Spec 0085: the pay, the largest text of an offer, fixed above the details.
export const OfferPay = ({
  title,
  pay,
  beside,
  besideLabel,
  weather,
}: Props) => (
  <View testID="offer-pay">
    {title ? <Text style={styles.title}>{title}</Text> : null}
    <View style={styles.row}>
      <Text
        style={styles.pay}
        maxFontSizeMultiplier={1.6}
        testID="offer-pay-amount">
        {pay}
      </Text>
      {beside ? (
        <Text
          style={styles.beside}
          maxFontSizeMultiplier={1.6}
          accessibilityLabel={besideLabel}
          testID="offer-pay-beside">
          {beside}
        </Text>
      ) : null}
    </View>
    {weather ? (
      <Text style={styles.title} testID="offer-pay-weather">
        {weather}
      </Text>
    ) : null}
  </View>
);

const styles = StyleSheet.create({
  title: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: space['3'],
  },
  pay: {
    ...typeScale.amount,
    fontVariant: ['tabular-nums'],
    color: color.foreground,
  },
  beside: {
    ...typeScale.h4,
    flexShrink: 1,
    color: color.foreground,
  },
});
