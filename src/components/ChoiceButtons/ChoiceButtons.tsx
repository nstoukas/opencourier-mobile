import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import {
  borderWidth,
  color,
  control,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';

type Props<T extends string> = {
  question: string;
  choices: { value: T; title: string; testID: string }[];
  chosen: T | null;
  onChoose: (value: T) => void;
  disabled?: boolean;
};

// Spec 0091 (AC-11): a few short choices side by side, or one under the other with large letters.
export const ChoiceButtons = <T extends string>({
  question,
  choices,
  chosen,
  onChoose,
  disabled = false,
}: Props<T>) => {
  const { fontScale } = useWindowDimensions();
  return (
    <View
      style={styles.group}
      accessibilityRole="radiogroup"
      accessibilityLabel={question}>
      <Text style={styles.question} accessibilityRole="header">
        {withRoomForAccent(question)}
      </Text>
      <View style={fontScale > 1.3 ? styles.column : styles.row}>
        {choices.map(({ value, title, testID }) => {
          const isChosen = chosen === value;
          return (
            <Pressable
              key={value}
              style={[
                styles.button,
                fontScale <= 1.3 && styles.share,
                isChosen && styles.chosen,
              ]}
              onPress={() => onChoose(value)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ checked: isChosen, disabled }}
              accessibilityLabel={title}
              testID={testID}>
              <Text style={[styles.title, isChosen && styles.titleChosen]}>
                {title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  group: {
    gap: space['2'],
  },
  question: {
    ...typeScale.h4,
    color: color.foreground,
  },
  row: {
    flexDirection: 'row',
    gap: space['2'],
  },
  column: {
    gap: space['2'],
  },
  share: {
    flex: 1,
  },
  button: {
    minHeight: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['2'],
    borderWidth: borderWidth.control,
    borderColor: color.input,
    borderRadius: radius.lg,
    backgroundColor: color.background,
  },
  chosen: {
    backgroundColor: color.primary,
  },
  title: {
    ...typeScale.h4,
    color: color.foreground,
    textAlign: 'center',
  },
  titleChosen: {
    color: color['primary-foreground'],
  },
});
