import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, radius, space, typeScale } from '@app/styles/theme';

export type BoxTone = 'green' | 'blue' | 'red';

const TONES = {
  green: { soft: 'success-soft', strong: 'success' },
  blue: { soft: 'info-soft', strong: 'info' },
  red: { soft: 'destructive-soft', strong: 'destructive' },
} as const;

type Props = {
  tone: BoxTone;
  icon: PhosphorIcon;
  title: string;
  line?: string;
  // Opens the whole line, which is then drawn on one line only.
  onPress?: () => void;
  testID?: string;
};

// Spec 0086 (AC-8, AC-9): a soft coloured box on the job's panel: the food, the wait, dispatch's answer.
export const StatusBox = ({
  tone,
  icon,
  title,
  line,
  onPress,
  testID,
}: Props) => {
  const { soft, strong } = TONES[tone];
  // Only a box a tap opens is a button; a screen reader would call the others "disabled".
  const Box: React.ElementType = onPress ? Pressable : View;
  return (
    <Box
      style={[
        styles.box,
        { backgroundColor: color[soft], borderColor: color[strong] },
      ]}
      onPress={onPress}
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={line ? `${title}. ${line}` : title}
      testID={testID}>
      <Icon icon={icon} size={20} tone={strong} />
      <View style={styles.words}>
        <Text style={styles.title}>{withRoomForAccent(title)}</Text>
        {line ? (
          <Text style={styles.line} numberOfLines={onPress ? 1 : undefined}>
            {withRoomForAccent(line)}
          </Text>
        ) : null}
      </View>
      {onPress ? <Icon icon={CaretRightIcon} size={16} /> : null}
    </Box>
  );
};

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingVertical: space['2'],
    paddingHorizontal: space['3'],
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  words: {
    flex: 1,
  },
  title: {
    ...typeScale.h4,
    color: color.foreground,
  },
  line: {
    ...typeScale['body-sm'],
    color: color.foreground,
  },
});
