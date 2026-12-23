import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import {
  borderWidth,
  color,
  control,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';

type Props = {
  title: string;
  chosen: boolean;
  onChoose: () => void;
  testID?: string;
};

// Spec 0089 (AC-3): one of a few choices. The whole row chooses at once, with no Save.
export const ChoiceRow = ({ title, chosen, onChoose, testID }: Props) => (
  <Pressable
    style={styles.row}
    onPress={onChoose}
    accessibilityRole="radio"
    accessibilityState={{ checked: chosen }}
    accessibilityLabel={title}
    testID={testID}>
    <View style={[styles.mark, chosen && styles.markChosen]}>
      {chosen ? <View style={styles.dot} /> : null}
    </View>
    <Text style={styles.title}>{withRoomForAccent(title)}</Text>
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
  mark: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    borderWidth: borderWidth.control,
    borderColor: color.input,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markChosen: {
    borderColor: color.foreground,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: radius.full,
    backgroundColor: color.foreground,
  },
  title: {
    ...typeScale.h4,
    color: color.foreground,
    flex: 1,
  },
});
