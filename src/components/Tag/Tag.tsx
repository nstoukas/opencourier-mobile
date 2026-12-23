import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, radius, space, typeScale } from '@app/styles/theme';

type Tone = 'quiet' | 'green' | 'yellow';

// A state in a word or two, in a small pill. The words say it; the colour only helps.
export const Tag = ({
  text,
  tone = 'quiet',
  header = false,
}: {
  text: string;
  tone?: Tone;
  // It is the title of what follows.
  header?: boolean;
}) => (
  <Text
    style={[styles.tag, styles[tone]]}
    accessibilityRole={header ? 'header' : undefined}>
    {withRoomForAccent(text)}
  </Text>
);

const styles = StyleSheet.create({
  tag: {
    ...typeScale['body-sm'],
    color: color.foreground,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius.full,
    overflow: 'hidden',
    paddingHorizontal: space['3'],
    paddingVertical: space['0.5'],
  },
  quiet: {
    backgroundColor: color.secondary,
    borderColor: color.secondary,
  },
  green: {
    backgroundColor: color['success-soft'],
    borderColor: color.success,
  },
  yellow: {
    backgroundColor: color['warning-soft'],
    borderColor: color.warning,
  },
});
