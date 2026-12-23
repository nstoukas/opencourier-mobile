import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChoiceRow } from '@app/components/ChoiceRow/ChoiceRow';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, space, typeScale } from '@app/styles/theme';

// `<T extends string>`: the caller's own set of codes, so `onChoose` gives back one of them and not any text.
type Props<T extends string> = {
  question: string;
  choices: { value: T; title: string; line?: string; testID?: string }[];
  chosen: T | null;
  onChoose: (value: T) => void;
  // While the form is on its way.
  disabled?: boolean;
};

// Spec 0091 (AC-2): one question of a form and its choices, in a page with `FormPage`'s side room.
export const ChoiceGroup = <T extends string>({
  question,
  choices,
  chosen,
  onChoose,
  disabled,
}: Props<T>) => (
  <View accessibilityRole="radiogroup" accessibilityLabel={question}>
    <Text style={styles.question} accessibilityRole="header">
      {withRoomForAccent(question)}
    </Text>
    <View style={styles.rows}>
      {choices.map(({ value, title, line, testID }) => (
        <ChoiceRow
          key={value}
          title={title}
          line={line}
          chosen={chosen === value}
          onChoose={() => onChoose(value)}
          disabled={disabled}
          testID={testID}
        />
      ))}
    </View>
  </View>
);

const styles = StyleSheet.create({
  question: {
    ...typeScale.h4,
    color: color.foreground,
  },
  // The lines under the rows run from edge to edge of the page.
  rows: {
    marginHorizontal: -space['4'],
  },
});
