import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { pageStyles } from '@app/styles/page';
import { color, control, space, typeScale } from '@app/styles/theme';

type Props = {
  title: string;
  line: string;
  amount: string;
  onPress: () => void;
  testID?: string;
};

// Spec 0090 (AC-6, AC-7): one job, or one day, in a list on Earnings: what, a quieter line, and its money.
export const EarningsRow = ({
  title,
  line,
  amount,
  onPress,
  testID,
}: Props) => (
  <Pressable
    style={styles.row}
    onPress={onPress}
    accessibilityRole="button"
    testID={testID}>
    <View style={styles.words}>
      <Text style={styles.title}>{withRoomForAccent(title)}</Text>
      <Text style={pageStyles.small}>{line}</Text>
    </View>
    <Text style={styles.amount}>{amount}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  row: {
    minHeight: control.bar,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  words: {
    flex: 1,
  },
  title: {
    ...typeScale.h4,
    color: color.foreground,
  },
  amount: {
    ...typeScale.h4,
    fontVariant: ['tabular-nums'],
    color: color.foreground,
  },
});
