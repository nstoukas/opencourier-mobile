import React, { useEffect } from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, radius, space, typeScale } from '@app/styles/theme';

type BoxTone = 'green' | 'blue' | 'red' | 'yellow';

const TONES = {
  green: { soft: 'success-soft', edge: 'success', icon: 'success' },
  blue: { soft: 'info-soft', edge: 'info', icon: 'info' },
  // The yellow itself is too pale for an icon.
  yellow: { soft: 'warning-soft', edge: 'warning', icon: 'warning-foreground' },
  red: { soft: 'destructive-soft', edge: 'destructive', icon: 'destructive' },
} as const;

type Props = {
  tone: BoxTone;
  icon: PhosphorIcon;
  title: string;
  line?: string;
  // Opens the whole line, which is then drawn on one line only.
  onPress?: () => void;
  // Something failed: the words are red too.
  redWords?: boolean;
  // Read out by a screen reader when it appears or changes.
  announce?: boolean;
  testID?: string;
};

// Spec 0086 (AC-8, AC-9): a soft coloured box on the job's panel: the food, the wait, dispatch's answer.
export const StatusBox = ({
  tone,
  icon,
  title,
  line,
  onPress,
  redWords = false,
  announce = false,
  testID,
}: Props) => {
  const look = TONES[tone];
  const words = line ? `${title}. ${line}` : title;
  const tint = color[redWords ? 'destructive' : 'foreground'];
  // An iPhone has no live region: there the app says it itself.
  useEffect(() => {
    if (announce && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(words);
    }
  }, [announce, words]);
  // Only a box a tap opens is a button; a screen reader would call the others "disabled".
  const Box: React.ElementType = onPress ? Pressable : View;
  return (
    <Box
      style={[
        styles.box,
        { backgroundColor: color[look.soft], borderColor: color[look.edge] },
      ]}
      onPress={onPress}
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={words}
      accessibilityLiveRegion={announce ? 'polite' : undefined}
      testID={testID}>
      <Icon icon={icon} size={20} tone={look.icon} />
      <View style={styles.words}>
        <Text style={[styles.title, { color: tint }]}>
          {withRoomForAccent(title)}
        </Text>
        {line ? (
          <Text
            style={[styles.line, { color: tint }]}
            numberOfLines={onPress ? 1 : undefined}>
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
  },
  line: {
    ...typeScale['body-sm'],
  },
});
