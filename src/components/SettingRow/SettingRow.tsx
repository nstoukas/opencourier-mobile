import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
// `import type`: a TypeScript type only, removed when the app is built.
import type { Icon as PhosphorIcon } from 'phosphor-react-native';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { Icon } from '@app/components/Icon/Icon';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { color, control, radius, space, typeScale } from '@app/styles/theme';

type Props = {
  icon: PhosphorIcon;
  title: string;
  // A second, quieter line.
  line?: string;
  onPress: () => void;
  // Said aloud for the red dot; no text, no dot.
  unread?: string;
  // Given, the whole row is a switch and shows no arrow.
  switchedOn?: boolean;
  // Log out: red, and no arrow, since it opens no screen.
  destructive?: boolean;
  // Nothing to do now: no user yet, or a save on its way.
  disabled?: boolean;
  testID?: string;
};

// One row of a list of things to open or switch: More, Settings, Account (specs 0088 and 0089).
export const SettingRow = ({
  icon,
  title,
  line,
  onPress,
  unread,
  switchedOn,
  destructive = false,
  disabled = false,
  testID,
}: Props) => {
  const isSwitch = switchedOn !== undefined;
  const tone = destructive ? 'destructive' : 'foreground';
  return (
    <Pressable
      style={styles.row}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={isSwitch ? 'switch' : 'button'}
      accessibilityState={{
        disabled,
        ...(isSwitch ? { checked: switchedOn } : {}),
      }}
      accessibilityLabel={[title, line, unread].filter(Boolean).join(', ')}
      testID={testID}>
      <Icon icon={icon} tone={tone} />
      <View style={styles.words}>
        <Text style={[styles.title, { color: color[tone] }]}>
          {withRoomForAccent(title)}
        </Text>
        {line ? (
          <Text style={styles.line}>{withRoomForAccent(line)}</Text>
        ) : null}
      </View>
      {unread ? (
        <View style={styles.dot} testID={testID && `${testID}-dot`} />
      ) : null}
      {isSwitch ? (
        // The row is the control; the switch only shows its state.
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants">
          <Switch value={switchedOn} disabled={disabled} />
        </View>
      ) : null}
      {!isSwitch && !destructive ? (
        <Icon icon={CaretRightIcon} size={20} tone="muted-foreground" />
      ) : null}
    </Pressable>
  );
};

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
  },
  line: {
    ...typeScale['body-sm'],
    color: color['muted-foreground'],
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
    backgroundColor: color.destructive,
  },
});
